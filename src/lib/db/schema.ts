import {
  pgTable,
  text,
  timestamp,
  boolean,
  primaryKey,
  integer,
  index,
} from "drizzle-orm/pg-core";
import { overlayPositionEnum } from "@/lib/overlay-positions";

// Enums as text (portable to Postgres with enum type or check)
//   admin:  ForeTV staff. Sees and manages every course.
//   course: someone at a client course. Sees only their own course's streams.
export const userRoleEnum = ["admin", "course"] as const;
export type UserRole = (typeof userRoleEnum)[number];

export { overlayPositionEnum, type OverlayPosition } from "@/lib/overlay-positions";

// --- Courses: the clients. A course has its users (logins) and its streams. ---
export const courses = pgTable("courses", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  location: text("location"),
  // IANA zone for anything shown in course time (hours, clip times).
  timezone: text("timezone").notNull().default("America/New_York"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// --- Users (auth + role). Column names id, name, email, emailVerified, image match NextAuth adapter. ---
export const users = pgTable(
  "users",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name"),
    email: text("email").unique(),
    // Set when the user first sets a password from their invite link, which
    // proves they own the address.
    emailVerified: timestamp("emailVerified", { withTimezone: true }),
    image: text("image"),
    passwordHash: text("password_hash"),
    role: text("role", { enum: userRoleEnum }).notNull().default("course"),
    // Required for role "course"; null for admins.
    courseId: text("course_id").references(() => courses.id, { onDelete: "cascade" }),
    // A course user who may invite and remove their own course's logins and
    // set the stream's hours. Only admins can grant it. Meaningless for admins.
    courseManager: boolean("course_manager").notNull().default(false),
    // Last successful password sign-in. Null: never signed in since this was added.
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("users_course_id_idx").on(t.courseId)],
);

// --- Streams: one camera feed at a course ---
export const streams = pgTable(
  "streams",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // Null only for a stream not yet given to a course; courses never see those.
    courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description"),
    // What viewers watch: a DaCast or YouTube player URL, or an HLS .m3u8.
    playerUrl: text("player_url"),
    // The ForeCloud camera encoding this stream (its COURSE_SLUG), for status,
    // the live preview and instant overlay refresh. Null = not on ForeCloud.
    forecloudSlug: text("forecloud_slug").unique(),
    // The DaCast channel id, for this stream's plays on Analytics. Separate
    // from playerUrl because that can be an HLS URL with no DaCast id in it.
    dacastContentId: text("dacast_content_id"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("streams_course_id_idx").on(t.courseId)],
);

// --- Stream graphics (logos, banners) a course or an admin places on a
// stream. ForeCloud draws the enabled ones, in sort order. ---
export const streamOverlays = pgTable("stream_overlays", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  streamId: text("stream_id")
    .notNull()
    .references(() => streams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  imageUrl: text("image_url").notNull(),
  position: text("position", { enum: overlayPositionEnum })
    .notNull()
    .default("top-right"),
  // Width as a percentage of the frame; the height follows the image.
  widthPct: integer("width_pct").notNull().default(20),
  opacity: integer("opacity").notNull().default(100),
  // New graphics start off, so an upload never goes on air by surprise.
  enabled: boolean("enabled").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  // Where a click on the graphic goes (www.fore.tv's player). https only.
  // Viewers are sent through /r/o/<id>, which counts the click first.
  linkUrl: text("link_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// --- One click on a linked graphic. Anonymous on purpose: no IP, no cookie,
// only where the click came from (?src= and the referring site's host). ---
export const overlayClicks = pgTable(
  "overlay_clicks",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    overlayId: text("overlay_id")
      .notNull()
      .references(() => streamOverlays.id, { onDelete: "cascade" }),
    // Copied from the overlay so per-stream counts don't need a join.
    streamId: text("stream_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    src: text("src"),
    referrerHost: text("referrer_host"),
  },
  (t) => [
    index("overlay_clicks_overlay_id_created_at_idx").on(t.overlayId, t.createdAt),
    index("overlay_clicks_stream_id_created_at_idx").on(t.streamId, t.createdAt),
  ],
);

// --- NextAuth.js tables (Drizzle adapter expects these column names) ---
export const accounts = pgTable(
  "accounts",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    compositePk: primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  })
);

export const sessions = pgTable("sessions", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (vt) => ({
    compositePk: primaryKey({
      columns: [vt.identifier, vt.token],
    }),
  })
);

export type Course = typeof courses.$inferSelect;
export type User = typeof users.$inferSelect;
export type Stream = typeof streams.$inferSelect;
export type StreamOverlay = typeof streamOverlays.$inferSelect;
export type OverlayClick = typeof overlayClicks.$inferSelect;
