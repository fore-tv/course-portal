-- Course portal migration: sponsor marketplace → course portal.
--
-- Run ONCE against the production Neon branch, after taking a Neon branch
-- backup, right before the course-portal code deploys (old code breaks after
-- this; new code needs it).
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f drizzle/course-portal/0001_course_portal.sql
--
-- One transaction: if any statement fails, nothing changes. Constraint and
-- index names match what drizzle-kit generates for src/lib/db/schema.ts, so a
-- later `drizzle-kit push` finds nothing to change.
--
-- Data:
--   kept     the admin user(s), the existing stream(s) (renamed columns), NextAuth tables
--   created  one course per distinct streams.course_name, linked to its streams
--   DELETED  sponsors, ad_slots, placements (no payments were ever taken),
--            every user with role 'sponsor', and all verification tokens
--            (old email-verification links; signup no longer exists)

BEGIN;

-- Refuse to run twice.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'courses') THEN
    RAISE EXCEPTION 'courses already exists: this migration has already run';
  END IF;
END $$;

-- 1. Courses: the clients.
CREATE TABLE "courses" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "location" text,
  "timezone" text DEFAULT 'America/New_York' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- 2. Streams belong to a course. One course per existing course_name.
INSERT INTO "courses" ("id", "name", "location")
SELECT gen_random_uuid()::text, "course_name", min("location")
FROM "streams"
GROUP BY "course_name";

ALTER TABLE "streams" ADD COLUMN "course_id" text;
UPDATE "streams" s SET "course_id" = c."id" FROM "courses" c WHERE c."name" = s."course_name";
ALTER TABLE "streams" ADD CONSTRAINT "streams_course_id_courses_id_fk"
  FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "streams_course_id_idx" ON "streams" USING btree ("course_id");

ALTER TABLE "streams" RENAME COLUMN "course_name" TO "name";
ALTER TABLE "streams" RENAME COLUMN "youtube_url" TO "player_url";
ALTER TABLE "streams" DROP COLUMN "location";
ALTER TABLE "streams" ADD COLUMN "forecloud_slug" text;
ALTER TABLE "streams" ADD CONSTRAINT "streams_forecloud_slug_unique" UNIQUE ("forecloud_slug");

-- 3. Graphics ForeCloud draws on a stream.
CREATE TABLE "stream_overlays" (
  "id" text PRIMARY KEY NOT NULL,
  "stream_id" text NOT NULL,
  "name" text NOT NULL,
  "image_url" text NOT NULL,
  "position" text DEFAULT 'top-right' NOT NULL,
  "width_pct" integer DEFAULT 20 NOT NULL,
  "opacity" integer DEFAULT 100 NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "stream_overlays" ADD CONSTRAINT "stream_overlays_stream_id_streams_id_fk"
  FOREIGN KEY ("stream_id") REFERENCES "public"."streams"("id") ON DELETE cascade ON UPDATE no action;

-- 4. Remove the sponsor marketplace.
DROP TABLE "placements";
DROP TABLE "ad_slots";
DROP TABLE "sponsors";
DELETE FROM "verification_tokens";
DELETE FROM "users" WHERE "role" = 'sponsor';   -- sessions/accounts cascade

-- 5. Users belong to a course (admins don't).
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'course';
ALTER TABLE "users" ADD COLUMN "course_id" text;
ALTER TABLE "users" ADD CONSTRAINT "users_course_id_courses_id_fk"
  FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "users_course_id_idx" ON "users" USING btree ("course_id");

-- Anything left that isn't admin would be a login with no course: stop if so.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "users" WHERE "role" <> 'admin') THEN
    RAISE EXCEPTION 'unexpected non-admin users remain; inspect before migrating';
  END IF;
END $$;

COMMIT;
