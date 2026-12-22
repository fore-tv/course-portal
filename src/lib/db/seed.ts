import "./load-env";
import { hash } from "bcryptjs";

/**
 * Local demo data. Wipes every table and reinserts, so it refuses to run
 * against anything but a local Postgres.
 *
 * Logins (local only):
 *   admin   admin@foretv.test      / local-demo
 *   course  gm@pinelands.test   / local-demo   (Pinelands Golf Club, course manager)
 *   course  pro@langfarm.test   / local-demo   (Lang Farm)
 */
async function seed() {
  const url = process.env.DATABASE_URL ?? "";
  if (process.env.NODE_ENV === "production" || !/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(url)) {
    throw new Error("Refusing to seed: DATABASE_URL is not a local Postgres. Seed wipes every table.");
  }

  const { db } = await import("./index");
  const { users, courses, streams, streamOverlays, accounts, sessions, verificationTokens } = await import("./schema");

  await db.delete(streamOverlays);
  await db.delete(streams);
  await db.delete(accounts);
  await db.delete(sessions);
  await db.delete(verificationTokens);
  await db.delete(users);
  await db.delete(courses);

  const [pinelands, langFarm] = await db
    .insert(courses)
    .values([
      { name: "Pinelands Golf Club", location: "Winslow, NJ" },
      { name: "Lang Farm", location: "Essex, VT" },
    ])
    .returning();

  const verified = new Date();
  await db.insert(users).values([
    { email: "admin@foretv.test", name: "ForeTV Admin", passwordHash: await hash("local-demo", 10), role: "admin", emailVerified: verified },
    {
      email: "gm@pinelands.test",
      name: "Pinelands GM",
      passwordHash: await hash("local-demo", 10),
      role: "course",
      courseId: pinelands!.id,
      courseManager: true,
      emailVerified: verified,
    },
    {
      email: "pro@langfarm.test",
      name: "Lang Farm Pro Shop",
      passwordHash: await hash("local-demo", 10),
      role: "course",
      courseId: langFarm!.id,
      emailVerified: verified,
    },
    // Invited but hasn't set a password yet.
    { email: "staff@pinelands.test", name: "Pinelands Staff", role: "course", courseId: pinelands!.id },
  ]);

  await db.insert(streams).values([
    {
      courseId: pinelands!.id,
      name: "Pinelands",
      description: "First tee camera",
      // Placeholder: paste a real DaCast player URL to see video.
      playerUrl:
        "https://iframe.dacast.com/live/demo-account/demo-channel",
      forecloudSlug: "pinelands",
    },
    { courseId: langFarm!.id, name: "Hole 9", description: "Par 3 tee box" },
  ]);

  console.log("Seeded 2 courses, 4 users, 2 streams. Logins are listed at the top of src/lib/db/seed.ts.");
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
