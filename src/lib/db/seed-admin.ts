import "./load-env";
import { db } from "./index";
import { users } from "./schema";
import { eq } from "drizzle-orm";
import { hash } from "bcryptjs";

/**
 * Production-safe script: creates the admin user only if it doesn't already exist.
 * Usage: DATABASE_URL="postgres://..." npx tsx src/lib/db/seed-admin.ts
 */
async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD env vars before running this script.");
    console.error("Example: ADMIN_EMAIL=\"you@example.com\" ADMIN_PASSWORD=\"YourSecurePass\" npx tsx src/lib/db/seed-admin.ts");
    process.exit(1);
  }

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));

  if (existing) {
    console.log(`Admin user (${email}) already exists — skipping.`);
    return;
  }

  const passwordHash = await hash(password, 10);

  await db.insert(users).values({
    email,
    name: "Admin",
    passwordHash,
    role: "admin",
    emailVerified: new Date(),
  });

  console.log(`Admin user created: ${email}`);
}

seedAdmin().catch((e) => {
  console.error(e);
  process.exit(1);
});
