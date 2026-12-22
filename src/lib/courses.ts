/** Validates the admin course form. */
export type CourseInput = { name: string; location: string | null; timezone: string };

export function parseCourseInput(body: unknown): { ok: true; value: CourseInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Expected a JSON object." };
  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  if (!name) return { ok: false, error: "Course name is required." };
  const location = typeof b.location === "string" && b.location.trim() ? b.location.trim().slice(0, 200) : null;
  const timezone = typeof b.timezone === "string" && b.timezone.trim() ? b.timezone.trim() : "America/New_York";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    return { ok: false, error: `Unknown time zone "${timezone}". Use an IANA name like America/New_York.` };
  }
  return { ok: true, value: { name, location, timezone } };
}
