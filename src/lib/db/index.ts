import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { neon } from "@neondatabase/serverless";
import pg from "pg";
import * as schema from "@/lib/db/schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

/**
 * Neon's HTTP driver in production. A plain Postgres (local dev, a Docker
 * container) gets node-postgres instead, because the Neon driver can only
 * talk to Neon's own endpoint, so without this the portal can't run against
 * anything but a cloud database. Same rule as foretv-clips/src/db/index.ts.
 */
const isLocalDatabase = /(?:localhost|127\.0\.0\.1|@postgres[:/])/.test(connectionString);

export const db = isLocalDatabase
  ? drizzlePg(new pg.Pool({ connectionString }), { schema })
  : drizzleNeon(neon(connectionString), { schema });

export * from "@/lib/db/schema";
