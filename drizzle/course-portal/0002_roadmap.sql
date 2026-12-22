-- Course portal roadmap: overlay links + click counts, analytics, course
-- managers (who can also set stream hours, which live in ForeCloud: no
-- schema for that here).
--
-- Run ONCE against the production Neon branch, after taking a Neon branch
-- backup, BEFORE the code that needs it deploys. Purely additive (new
-- columns with defaults or nullable, new table), so the code running now
-- keeps working after it; the new code fails without it.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f drizzle/course-portal/0002_roadmap.sql
--
-- One transaction: if any statement fails, nothing changes. Constraint and
-- index names match what drizzle-kit generates for src/lib/db/schema.ts, so a
-- later `drizzle-kit push` finds nothing to change.

BEGIN;

-- Refuse to run twice.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'overlay_clicks') THEN
    RAISE EXCEPTION 'overlay_clicks already exists: this migration has already run';
  END IF;
END $$;

-- 1. Graphics can link somewhere; clicks on them are counted (anonymously).
ALTER TABLE "stream_overlays" ADD COLUMN "link_url" text;

CREATE TABLE "overlay_clicks" (
  "id" text PRIMARY KEY NOT NULL,
  "overlay_id" text NOT NULL,
  "stream_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "src" text,
  "referrer_host" text
);
ALTER TABLE "overlay_clicks" ADD CONSTRAINT "overlay_clicks_overlay_id_stream_overlays_id_fk"
  FOREIGN KEY ("overlay_id") REFERENCES "public"."stream_overlays"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "overlay_clicks_overlay_id_created_at_idx" ON "overlay_clicks" USING btree ("overlay_id","created_at");
CREATE INDEX "overlay_clicks_stream_id_created_at_idx" ON "overlay_clicks" USING btree ("stream_id","created_at");

-- 2. Analytics: each stream's DaCast channel, and when each login last signed in.
ALTER TABLE "streams" ADD COLUMN "dacast_content_id" text;
-- Prefill from DaCast iframe player URLs (iframe.dacast.com/live/<account>/<channel>).
-- HLS .m3u8 player URLs (Pinelands) carry no id: an admin sets those in the stream form.
UPDATE "streams"
SET "dacast_content_id" = substring("player_url" from '^https://iframe\.dacast\.com/live/[A-Za-z0-9-]+/([A-Za-z0-9-]+)')
WHERE "dacast_content_id" IS NULL
  AND "player_url" ~ '^https://iframe\.dacast\.com/live/[A-Za-z0-9-]+/[A-Za-z0-9-]+';

ALTER TABLE "users" ADD COLUMN "last_login_at" timestamp with time zone;

-- 3. Course managers: course users who can invite and remove their own
-- course's logins and set its streams' hours. Nobody starts as one.
ALTER TABLE "users" ADD COLUMN "course_manager" boolean DEFAULT false NOT NULL;

COMMIT;
