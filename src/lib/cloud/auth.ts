import "server-only";
import { getAdmin } from "@/lib/access";

/** Same rule as every /api/admin route: a signed-in user whose role is admin in the database. */
export async function isAdmin(): Promise<boolean> {
  return Boolean(await getAdmin());
}
