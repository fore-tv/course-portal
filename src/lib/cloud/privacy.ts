import type { RawClipRequest } from "./types";

/**
 * Demo-mode masking. Pure functions, applied on the server before anything is
 * sent to the browser.
 */

const FREE_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
]);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/**
 * "pat@gmail.com" -> "p•••@gmail.com". A work domain identifies someone as
 * well as a name does, so anything that isn't a free-mail provider loses its
 * domain too: "p•••@•••.com".
 */
export function maskEmail(email: string): string {
  const [local, domain = ""] = email.split("@");
  const tld = domain.includes(".") ? domain.slice(domain.lastIndexOf(".")) : "";
  const shownDomain = FREE_MAIL.has(domain.toLowerCase()) ? domain : `•••${tld}`;
  return `${(local[0] ?? "").toLowerCase()}•••@${shownDomain}`;
}

function aliasLetter(i: number): string {
  // A..Z, then AA, AB... — 50 requests never get near the second tier.
  let n = i;
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

const personKey = (r: Pick<RawClipRequest, "golferEmail" | "golferName">) =>
  (r.golferEmail ?? r.golferName ?? "").trim().toLowerCase();

/**
 * Stable "Golfer A / B / C" labels. Assigned oldest-first so a new request
 * gets the next letter instead of shifting everyone else's, and keyed on the
 * person so one golfer's two submissions share a label.
 */
export function golferAliases(rows: RawClipRequest[]): Map<string, string> {
  const aliases = new Map<string, string>();
  const ordered = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const row of ordered) {
    const key = personKey(row);
    if (key && !aliases.has(key)) {
      aliases.set(key, `Golfer ${aliasLetter(aliases.size)}`);
    }
  }
  return aliases;
}

export function aliasFor(
  row: Pick<RawClipRequest, "golferEmail" | "golferName">,
  aliases: Map<string, string>,
): string {
  return aliases.get(personKey(row)) ?? "Golfer";
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Remove a known golfer's name and every email address from free text —
 * event summaries say things like "Emailed the clip to pat@…".
 */
export function scrubText(
  text: string,
  person: { name: string | null; alias: string },
): string {
  let out = text.replace(EMAIL_RE, (m) => maskEmail(m));
  const name = person.name?.trim();
  if (name && name.length >= 2) {
    out = out.replace(new RegExp(`\\b${escapeRegExp(name)}\\b`, "gi"), person.alias);
  }
  return out;
}
