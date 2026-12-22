# Fore.tv Course Portal

Where our partner golf courses sign in to see their ForeCloud stream. A
course user can:

- **Watch** the stream in the same DaCast/YouTube/HLS player their viewers use.
- **Check it's on air:** live, camera reconnecting (slate), or off outside hours, read from ForeCloud.
- **Set the hours** and force the stream on or off (course managers and admins), stored in ForeCloud.
- **See analytics:** DaCast plays per day, clicks on linked graphics, and how much of the open hours were live.
- **Manage graphics:** upload logos and sponsor graphics, place them, and put them on air. ForeCloud draws them.

ForeTV admins manage courses, their logins and their streams. Nobody signs up
on their own: an admin adds a login and it gets an email invite to set a
password.

## Roles

| Role | Sees |
|---|---|
| `admin` | Everything, under `/admin` (courses, streams, Forebox Cloud). Can open any course's view. |
| `course` | Only the streams of their own course (`users.course_id`), under `/dashboard`. |
| `course` + manager | Same, plus **Team** (invite/remove their own course's logins) and the stream's hours and on/off. Only an admin can make someone a manager (`users.course_manager`). |

Access is checked against the database on every request (`src/lib/access.ts`),
not just the session token, so removing a login or moving it to another course
takes effect immediately. A course user asking for another course's stream gets
a 404.

## Tech stack

- **Next.js** (App Router), **Tailwind CSS**, **shadcn/ui** (new-york)
- **Auth.js / NextAuth v5:** email + password, JWT sessions
- **Drizzle ORM + Postgres:** Neon in production, local Postgres in development (`src/lib/db/index.ts` picks the driver)
- **Resend** for invite and password-reset email; **Vercel Blob** for uploaded graphics

## Local development

1. `npm install`
2. Create a local database and `.env.local` (gitignored):

   ```bash
   createdb foretv_portal
   ```

   ```
   DATABASE_URL=postgresql://<you>@localhost:5432/foretv_portal
   AUTH_SECRET=<openssl rand -base64 32>
   NEXTAUTH_URL=http://localhost:3100
   ```

   With no `RESEND_API_KEY`, emails are printed to the server log instead of
   sent, and the admin screen shows the invite link to copy. With no
   `BLOB_READ_WRITE_TOKEN`, uploads go to `public/dev-uploads/`.
3. Create the tables and demo data. The seed wipes every table and refuses to
   run against anything but a local Postgres:

   ```bash
   set -a; . ./.env.local; set +a; npx drizzle-kit push
   npm run db:seed
   ```

   The demo logins are listed at the top of `src/lib/db/seed.ts`.
4. `npx next dev -p 3100`

To see ForeCloud status and the live preview locally, also set
`FORECLOUD_URL` and `FORECLOUD_CONTROL_TOKEN` (from `forecloud.sh portal` on
the droplet). Without them a stream shows the layout preview only.

## Environment (production)

```
DATABASE_URL              # Neon production branch
AUTH_SECRET               # or NEXTAUTH_SECRET
NEXTAUTH_URL              # https://sponsors.fore.tv (used in invite links)
RESEND_API_KEY            # required in production
RESEND_FROM_EMAIL         # 'Fore.tv <noreply@fore.tv>', on a domain verified in Resend
BLOB_READ_WRITE_TOKEN     # Vercel Blob, for uploaded graphics
FORECLOUD_URL             # ForeCloud droplet behind Caddy
FORECLOUD_CONTROL_TOKEN   # server-only; never expose to the browser
DACAST_API_KEY            # public plays counter and per-stream Analytics
```

Never fall back to `onboarding@resend.dev`: it only delivers to the Resend
account owner and caused a production signup outage before.

## Scripts

- `npm run dev` / `npm run build` / `npm run start`
- `npm run lint`
- `npm test`: access guard and route tests on Node.js 24, using in-memory fixtures
- `npm run db:push`: push the schema (no migration files)
- `npm run db:seed`: local demo data (local Postgres only)
- `npm run db:seed-admin`: create the admin user if missing (`ADMIN_EMAIL=... ADMIN_PASSWORD=...`)
- `npm run db:studio`: browse the data

## Code map

- `src/lib/access.ts`: who may see which stream
- `src/lib/password-tokens.ts`, `src/lib/invites.ts`: invite and reset links (only a hash is stored)
- `src/app/dashboard/streams/[id]`: the course's stream page (player, status, graphics)
- `src/app/api/streams/[id]/...`: course-scoped overlay CRUD and the ForeCloud proxy (course users get a trimmed status)
- `src/app/admin/courses`: courses, their logins and invites
- `src/app/dashboard/streams/[id]/analytics`, `src/app/admin/analytics`: analytics (`src/lib/analytics.ts`, `src/lib/dacast-stats.ts`, ForeCloud `/uptime`)
- `src/app/dashboard/team`: a course manager's own logins (`src/lib/course-users.ts` scopes what they can touch)
- `src/lib/schedule.ts`: hours/on-off validation for the ForeCloud `schedule` proxy (GET any viewer, PUT managers and admins)
- `src/app/api/public/streams/[id]/overlays`, `src/app/r/o/[overlayId]`: public graphics feed for www.fore.tv and the counted click redirect (`src/lib/overlay-clicks.ts`)
- `drizzle/course-portal/`: hand-written production migrations, run in order with `psql` before the code that needs them deploys
- `src/app/admin/cloud`: Forebox Cloud clips dashboard (admin only, local SSH tunnel; set `CLOUD_TUNNEL_HOST`)
