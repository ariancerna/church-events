# Church Event Registration & Payments

A mobile-first web app for managing **events, registrations and payments** for a
church (camps, retreats, small groups, fundraisers), with role-based access,
QR check-in, a public photo gallery, live prediction polls and Excel export.

Built for **Iglesia Cristiana Jesucristo Fuente de Vida**, but the branding lives
in a single file so it can be adapted to any church.

> **Church identity** (name, tagline, app name): [`lib/branding.ts`](lib/branding.ts).
> Change it there and it updates across every screen.

### Logo and colors

| File | Where it's used |
|---|---|
| `public/corona-jfv.webp` | The crown: login screen, header and public pages |
| `app/icon.png` | Browser tab favicon |
| `app/apple-icon.png` | Icon when saving the site to an iPhone home screen |
| `public/icons/` | Icons of the installed app |

Only the crown is an image. The church name next to it is real text, taken from
[`lib/branding.ts`](lib/branding.ts), because the lettering of the full logo is
dark green and can't be read on the dark theme.

The look follows the church website, **jesucristofuentedevida.org**: same blue
and gray scales, dark theme, pill buttons and fonts (Bricolage Grotesque for
headings, Manrope for text). The colors live in
[`app/globals.css`](app/globals.css): variables at the top, shared styles
further down. Changing them restyles the whole app, light and dark. Four files
can't read those variables and repeat the color by hand: `lib/theme-color.ts`,
`app/manifest.ts`, `public/offline.html` and `lib/export.ts`.

Every screen behind the login has the same two parts: a **header** with the
title, the figures that matter there and the light/dark button, and the content
below it. [`components/page.tsx`](components/page.tsx) builds both, so a new
screen only has to fill them in. On a computer the content uses the full width:
`.list-2` splits a long list into two columns and `.card-grid` fits as many cards
as there is room for.

A few rules worth keeping:

- **One blue.** Behind the login, menu, header and content are white or light
  gray (near black in the dark theme), and blue is kept for buttons, figures and
  progress bars. Only the screens without a menu — login, public pages and the
  error page — have a blue cover (`--frame`). Never put two blue blocks side by
  side.
- **Gold is only for the crown.** It isn't a color of the interface.
- Green, amber and red always mean *paid*, *partial* and *unpaid* (or success,
  warning and error).
- Every text and background pair meets WCAG AA (4.5:1). That's why buttons start
  one shade darker than on the website, and why form fields have a darker border.

`next/font` downloads both fonts at build time and serves them from the app
itself, so visitors never make requests to Google.

**To replace the crown:** swap the files in the table above keeping the same
names and a transparent background (`app/apple-icon.png` and the maskable icon
need a solid one).

---

## Table of contents

1. [What it does](#what-it-does)
2. [Roles and permissions](#roles-and-permissions)
3. [Payment audit log](#payment-audit-log)
4. [Installing it as an app](#installing-it-as-an-app)
5. [Public links](#public-links)
6. [Tech stack](#tech-stack)
7. [Running it locally](#running-it-locally)
8. [Tests](#tests)
9. [Where photos are stored](#where-photos-are-stored)
10. [Deployment](#deployment)
11. [Backups](#backups)
12. [Day-to-day tasks](#day-to-day-tasks)
13. [Project structure](#project-structure)
14. [Security notes](#security-notes)

---

## What it does

A typical flow (example: **Boy Scout Camp**):

1. The **admin** creates the event with a type ("Camp"), date, per-person fee and
   a **packing list**. They share the public link with parents over WhatsApp.
2. They create the groups — "Eagles", "Wolves" — each with its **mission**, and
   assign a **leader** to each one.
3. Each **leader** logs in, sees **only their own group**, adds members and
   records who paid and how much. Every person gets a **progress bar** against
   the event fee.
4. The leader prints the group's **QR code sheet** and hands one to each member.
   On event day they **scan the QR codes with their phone camera** to mark
   arrivals; a counter shows "18/20 have arrived".
5. The leader shares the **gallery link** over WhatsApp: anyone can upload camp
   photos without needing an account.
6. The **pastor** creates polls ("Who do you think wins the camp?"), opens them
   on event day and shares the link. Everyone votes and a live scoreboard
   updates. Afterwards they close the polls and results are frozen.
7. **Admin and pastor** see the full summary and **export everything to Excel**
   for the church's records.
8. Once the event is over it gets **archived**: it leaves the main list without
   deleting any data.

Data stored per member: name, phone, emergency contact (name + phone), payment
status, amount paid, notes and check-in.
The **mission belongs to the whole group**, not to each person.

Two things happen quietly in the background:

- **Duplicate warning.** Adding someone whose name already exists anywhere in
  the event stops with a question — "«Juan Pérez» is already registered in the
  Wolves group, add anyway?" — instead of silently inflating the head count and
  the expected total. Names are compared ignoring case, accents and punctuation,
  so "José-Luis" and "jose luis" match. Two people really can share a name, so
  it is a confirmation, never a block. See [`lib/duplicates.ts`](lib/duplicates.ts).
- **Payment audit log.** Every change of money is recorded. See
  [Payment audit log](#payment-audit-log).

Currency: **Peruvian soles (PEN)**, formatted as `S/ 1,500.00`.
To change it, edit [`lib/format.ts`](lib/format.ts).

---

## Roles and permissions

| Role | What they can do |
|---|---|
| **Admin** | Everything: events, groups, users, members, payments, photos, polls, check-in, export, plus the only access to the [payment audit log](#payment-audit-log) |
| **Pastor** | Sees everything (events, groups, members, statistics, photos) and can export. **Cannot modify** payments, members, groups, users or photos. **Two exceptions:** they *can* manage **polls** and *can* mark **check-in** |
| **Leader** | Only their own group(s): add and edit members, record payments, edit their group's mission, delete photos, scan QR codes and export **their** group |

The pastor's two exceptions are deliberate: energizing the event and helping on
arrival day aren't financial administration. They live in explicitly named
functions in [`lib/permissions.ts`](lib/permissions.ts) (`canManagePolls`,
`canCheckInAnyGroup`) in case you want to remove them.

### Changing the pastor's permissions

Everything else depends on **a single constant**:

```ts
export const PASTOR_CAN_MANAGE = false; // true = pastor gets the same permissions as admin
```

Flipping it adjusts the middleware, every API endpoint and the UI at once.
Nothing else needs to change.

**One thing it does not affect:** the payment audit log stays admin-only either
way. `canViewPaymentLog` checks the role directly and ignores the constant,
because the point of that screen is that a single person reviews it.

---

## Payment audit log

**`/admin/pagos` — admin only.**

The app handles other people's money. Without a record, if an amount doesn't add
up there is no way to tell who marked whom as paid, or when. So every change of
money writes one line:

- **Who** made it (name, username and role, copied at that moment)
- **Who** it was about (member, group, event)
- **From what to what** (previous and new amount and status)
- **When**

Two rules make it trustworthy:

1. **The change and its log entry are written in the same transaction**
   ([`app/api/members/[id]/route.ts`](app/api/members/[id]/route.ts)). Either
   both are saved or neither is — a payment can never be modified without a
   trace.
2. **Names are stored by copy, not just by reference.** Deleting the member, the
   group, the event or the user who made the change leaves the line readable.

Deleting a member is always logged too: removing someone who had already paid
takes their money out of every total, which is exactly the move an audit would
want to see. Deleting a whole group or event counts as deleting everyone in it,
and writes one line per member.

The "previous" amount is read with the row locked, so two people editing the
same payment at once produce two lines that chain correctly instead of both
claiming to start from the same amount.

On screen, a payment only counts once the server confirms it: status, progress
bar and totals stay put while it says "Guardando…". If it fails, the amount goes
back to what is really saved and a "Reintentar" button appears.

Editing a phone number or fixing a spelling does **not** write a line, and
neither does resaving the same amount (`80` and `80.00` count as equal), so the
log stays readable. Nothing in the interface can edit or delete these lines.

---

## Installing it as an app

The site is a **PWA**: it installs onto a phone's home screen and opens
full-screen, with its own icon and no browser address bar. Leaders on camp day
open it like any other app.

Nothing to publish and no app store involved — it's the same website.

| Device | How |
|---|---|
| **Android** (Samsung, Xiaomi…) | An **Install app** button appears at the top. Chrome and Samsung Internet also offer it from their menu |
| **iPhone / iPad** | Safari has no automatic button, so the same button opens step-by-step instructions: **Share → Add to Home Screen → Add**. It must be Safari — a link opened inside WhatsApp won't do |

The button hides itself once the app is installed. It only shows on phones and
tablets: on a computer, Chrome and Edge offer it in the address bar.

**It only works over HTTPS.** Browsers refuse to install a PWA served over plain
HTTP, so this comes alive once the app is deployed. Testing over a LAN IP, the
site works normally but can't be installed.

### What's involved

| File | Role |
|---|---|
| [`app/manifest.ts`](app/manifest.ts) | Name, colors and icons of the installed app. Reads from [`lib/branding.ts`](lib/branding.ts), so renaming the church renames the app |
| [`public/sw.js`](public/sw.js) | Service worker. Android **requires** one to offer installation |
| [`public/offline.html`](public/offline.html) | Shown when the phone loses signal — a camp regular |
| [`public/icons/`](public/icons/) | 192px, 512px and a *maskable* one (the crown on the brand blue gradient, padded so Android's launcher can't crop it) |

The service worker deliberately caches **only** hashed static assets. It never
caches pages or API responses: a worker that stores logged-in pages ends up
showing stale — or someone else's — data, and it's miserable to debug. Bump
`VERSION` in `sw.js` to invalidate everything it holds.

> The icons were generated from the original crown artwork (659×397), so none of
> them is upscaled.

---

## Public links

Three pages work **without any account**. The only barrier is a long random
token in the URL (32 characters generated with `crypto.randomBytes`, impossible
to guess or enumerate).

| Page | Purpose | Who shares it |
|---|---|---|
| `/evento/[publicCode]` | Date, description and **packing list** | Admin/pastor, to parents |
| `/galeria/[uploadCode]` | Upload and view a group's **photos** | The leader, to their group |
| `/votar/[votingCode]` | Vote in a **poll** and watch the scoreboard | Admin/pastor, to the whole church |

None of the three exposes payments, member records or contact details. Buttons
to copy the link and share it over WhatsApp are built into the app.

**One vote per browser:** voting stores an identifier in the browser. This is a
basic, playful control — **not authentication**. Anyone can clear it or use
another phone. Don't use it for anything where the outcome really matters.

**Votes added by hand:** admin and pastor can add votes to a team from the poll
card with the `+` / `−` buttons, for people who vote by a show of hands or don't
have a phone. They're stored as real votes so the scoreboard has a single
source, but flagged `isManual` with the name of whoever added them, and `−` only
ever deletes those — a vote cast from `/votar/[votingCode]` can't be removed
this way. The panel shows how many of the total were added by hand; the public
scoreboard just shows the total.

---

## Tech stack

| Layer | What's used |
|---|---|
| Framework | Next.js 15 (App Router) + TypeScript |
| Database | PostgreSQL 16+ (Supabase in production) |
| ORM | Prisma 6 |
| Auth | Auth.js / NextAuth v5, Credentials Provider, bcrypt (12 rounds) |
| Styling | TailwindCSS 4 |
| Icons | `lucide-react` (tree-shaken — only imported icons ship) |
| Charts | Recharts, downloaded only when a chart is about to be seen |
| QR codes | `qrcode` (generate) + `html5-qrcode` (scan with the camera) |
| Excel | `exceljs` |
| Photos | Local disk, or a private S3-compatible bucket: Supabase Storage (`@aws-sdk/client-s3`) |
| Image processing | `sharp` (gallery thumbnails) |
| Installable | PWA: web manifest + service worker (no libraries) |
| Theme | next-themes (Light / Dark / System) |
| Tests | Vitest (`npm test`) — no database or browser required. `npm run test:db` adds the ones that need PostgreSQL |
| Deployment | Vercel + Supabase (see [Deployment](#deployment)) |

**Mobile:** *mobile-first* design — a bottom bar within thumb's reach (a side
menu on a computer), lists that open in place instead of wide tables, 44px
minimum tap targets, numeric or telephone keyboards per field, and no auto-zoom
when focusing an input on iOS.

**Tabs:** the event and group screens are split into tabs, and the open one is
part of the address (`?ver=llegada`), so it survives a reload and can be shared.

**Dates:** an event's date is a calendar day, with no time, and is always read
as such ([`lib/event-date.ts`](lib/event-date.ts)). Moments — a payment, an
arrival — are shown in Peru's time zone ([`lib/format.ts`](lib/format.ts)), no
matter where the server runs.

**Autosave:** on the leader's screen, changes save themselves ~0.7s after you
stop typing, with a *Saving… / Saved* indicator.

> **The QR scanner requires HTTPS.** Mobile browsers only grant camera access on
> secure origins (or on `localhost`), so it works once the app is deployed. If
> scanning isn't possible, there's always the manual button to mark arrival by
> tapping the name.

---

## Running it locally

You need **Node 20.9+** and a **PostgreSQL 16+ database used only for
development** — installed on your computer, or a separate free Supabase project.
Never point your local copy at the production database.

```bash
# 1. Dependencies
npm install

# 2. Environment variables
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
#    then edit .env: put your development database in DATABASE_URL and
#    DIRECT_URL, and generate an AUTH_SECRET with `openssl rand -base64 32`

# 3. Create the tables
npm run db:migrate

# 4. Create the initial admin user (uses SEED_ADMIN_* from .env)
npm run db:seed

# 5. Start
npm run dev
```

Open <http://localhost:3000> and sign in with `SEED_ADMIN_USERNAME` /
`SEED_ADMIN_PASSWORD`.

### Testing from a phone on the same network

```bash
npm run dev -- -H 0.0.0.0
```

Visit `http://YOUR-PC-IP:3000` from the phone (find the IP with `ipconfig`) and
update `AUTH_URL` in `.env`. Note: over plain HTTP the QR scanner won't open the
camera — use the manual button, or test it once deployed with HTTPS.

### Available scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run db:migrate` | Create/apply migrations in development |
| `npm run db:deploy` | Apply existing migrations (production) |
| `npm run db:seed` | Create the initial admin user |
| `npm run db:studio` | Browse the database in your browser |
| `npm run typecheck` | Run the TypeScript type checker |
| `npm test` | Run the test suite |
| `npm run test:watch` | Re-run tests as you edit |
| `npm run test:db` | Run the tests that need a real PostgreSQL (see [Tests](#tests)) |

---

## Tests

```bash
npm test
```

No database, no browser, no server: the suite runs anywhere in about a second,
so there is no excuse not to run it before deploying.

| File | What it protects |
|---|---|
| [`tests/guards.test.ts`](tests/guards.test.ts) | **The most important one.** That a leader can only ever reach their own group, even calling the API directly with someone else's id. Also that the pastor reads but doesn't write, and that only the admin opens the payment log |
| [`tests/permissions.test.ts`](tests/permissions.test.ts) | The full role matrix, written out by hand |
| [`tests/login.test.ts`](tests/login.test.ts) | That the attempt limit can't be bypassed by calling the Auth.js endpoint directly |
| [`tests/validation.test.ts`](tests/validation.test.ts) | That no absurd amount, empty name, weak password or invalid role reaches the database |
| [`tests/payment-log.test.ts`](tests/payment-log.test.ts) | That every money change is recorded — and that nothing else is |
| [`tests/duplicates.test.ts`](tests/duplicates.test.ts) | That "José Pérez" and "jose perez" are detected as the same person, and that genuinely different names are not |
| [`tests/stats.test.ts`](tests/stats.test.ts) | The collected/expected/pending figures the admin makes decisions with |
| [`tests/member-totals.test.ts`](tests/member-totals.test.ts) | That totals counted by the database match counting members one by one |
| [`tests/event-date.test.ts`](tests/event-date.test.ts) | That an event on the 14th never shows up as the 13th, and that the countdown changes at midnight in Peru |
| [`tests/people-timeline.test.ts`](tests/people-timeline.test.ts) | Initials, and how the payment log is grouped by day and shows each difference |
| [`tests/save-queue.test.ts`](tests/save-queue.test.ts) | That autosave never loses an amount, never lets an old one overwrite a newer one, and never fails silently |
| [`tests/members-state.test.ts`](tests/members-state.test.ts) | That a late response can't undo a newer one, and that an empty amount box is not a zero |
| [`tests/storage.test.ts`](tests/storage.test.ts) | That an executable renamed to `.jpg` is rejected, that a file path can't escape the uploads folder, and that thumbnails really do shrink |
| [`tests/storage-s3.test.ts`](tests/storage-s3.test.ts) | The bucket, with the real SDK against a fake S3 service: what Supabase requires of each request, signed links, and that a direct upload can't smuggle in a non-image, an oversized file or somebody else's photo |

The session and Prisma are simulated with `vi.mock`, which is why no database is
needed. If you add a permission rule, add its case to `guards.test.ts`: that file
is the one standing between a leader and someone else's group.

### Tests against a real database

```bash
TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:5432/iglesia_test" npm run test:db
```

These run the real queries and API routes against PostgreSQL: totals, the payment
log (including simultaneous edits and cascading deletes), check-in, polls, the
request limiter under simultaneous attempts, and that no table is readable
through the Supabase Data API.
**They delete everything in that database**, so they refuse to start unless it is
local and its name ends in `_test`. `DATABASE_URL` is ignored on purpose.

---

## Where photos are stored

On **disk** while developing and in a **private bucket** in production. The app
picks one based on the environment variables alone, and each photo remembers
where it was stored.

### On the way up

A phone photo weighs 3 to 12 MB and Vercel rejects requests over 4.5 MB, so
[`lib/photo-upload.ts`](lib/photo-upload.ts) shrinks it **in the browser** first:
JPG, 2560px on its long side, usually 1–2 MB. It also saves mobile data, and
redrawing the photo drops what the camera embeds in it, including the exact place
it was taken.

Some files can't be shrunk because the browser can't open them — mostly HEIC
outside Safari. If they are too big for a request they go **straight to the
bucket** with a signed, single-file permit that lasts 15 minutes. They land in
`pendientes/`, which is never shown to anyone; the server then downloads the
file, checks it like any other, stores it in its place and deletes the pending
copy. Abandoned uploads are cleared after a day.

Limit: **10 MB per photo** once shrunk, formats JPG, PNG, WEBP, GIF and HEIC. If
you raise it, change `MAX_PHOTO_BYTES` in both
[`lib/storage.ts`](lib/storage.ts) and
[`lib/photo-upload.ts`](lib/photo-upload.ts), and the limit of the bucket.

### Thumbnails

Each upload is stored twice: the photo, and a **480px WEBP thumbnail** (~50 KB)
generated with sharp. The gallery grid loads thumbnails; the original is only
downloaded when someone taps a photo to enlarge it.

This matters more than it sounds. A camp gallery with 150 photos at 2 MB each
would cost a parent opening the link on mobile data around **300 MB**; with
thumbnails it's under 10 MB.

Two details worth knowing:

- **Photos uploaded before this existed** have no thumbnail. The first request
  for one generates it, saves it and serves it, so the galleries repair
  themselves as people browse. Nothing to run by hand.
- **HEIC (iPhone and some Samsung photos)** can't be resized by the prebuilt
  sharp binaries, so those have no thumbnail. Only Safari can display them: other
  browsers show an icon and offer the download. It's uncommon, because iPhones
  convert to JPG when choosing a photo for a website.

Thumbnails are deleted along with their photo. The size lives in `THUMB_WIDTH`
in [`lib/storage.ts`](lib/storage.ts).

### The bucket

Any S3-compatible service works; production uses **Supabase Storage** through its
S3 endpoint. The bucket must be **private**: `/api/fotos/[id]` redirects to a
signed link that expires in 2 hours. The redirect is cached for 30 minutes, so a
busy gallery doesn't sign the same photo over and over, and deleting a photo
breaks its links at once.

---

## Deployment

The app runs on **Vercel** and the database and photos live in **Supabase**, both
in São Paulo (`gru1` and `sa-east-1`), the closest region to Peru. The two free
plans are enough for a church.

Supabase is used **only as PostgreSQL and file storage**. Sessions are still
Auth.js and every query goes through Prisma; Supabase Auth and its Data API are
not used.

### 1. Supabase

1. Create a project in the **South America (São Paulo)** region. Generate a
   database password with letters and numbers only: symbols have to be escaped
   inside the connection strings.
2. **Turn the Data API off** (Integrations → Data API). The migrations already
   block it — see [Security notes](#security-notes) — so this is a second lock.
3. In **Storage**, create a bucket named `fotos`: **private**, 10 MB per file,
   allowed types `image/*`.
4. In **Storage → S3**, enable the S3 connection and create an access key. Copy
   the endpoint and the region.
5. From the **Connect** button copy two addresses: *Transaction pooler* (port
   6543) and *Session pooler* (port 5432).

### 2. Vercel

Import the repository and add these in **Settings → Environment Variables**,
ticking **Production only**: previews of other branches must not reach the real
data. A deploy without them fails and names the ones missing; add them and deploy
again.

| Variable | Value |
|---|---|
| `DATABASE_URL` | The *Transaction pooler* address, adding `?pgbouncer=true&connection_limit=5` at the end |
| `DIRECT_URL` | The *Session pooler* address, as is. Only migrations use it |
| `AUTH_SECRET` | A new one: `openssl rand -base64 32` |
| `S3_ENDPOINT` | `https://<ref>.storage.supabase.co/storage/v1/s3` |
| `S3_REGION` | `sa-east-1` |
| `S3_BUCKET` | `fotos` |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | The access key from step 1.4 |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD` | The first admin. Delete the password from Vercel after signing in and changing it |

`AUTH_URL`, `AUTH_TRUST_HOST` and `UPLOADS_DIR` are for local use: leave them out.

[`vercel.json`](vercel.json) sets the region and
[`scripts/vercel-build.mjs`](scripts/vercel-build.mjs) does the rest: it checks
that no variable is missing, compiles, applies the pending migrations and creates
the first admin. If any step fails, the version already online stays up. From
then on, **every push to `main` deploys by itself**.

### 3. Domain

In Cloudflare, point the subdomain to Vercel as **DNS only** (gray cloud). With
the orange cloud Vercel would see Cloudflare's address instead of each visitor's,
and everybody would share the same login attempts.

### Good to know

- **Never run `prisma db push` or `prisma migrate reset` against production.** The
  first one creates tables without going through the migrations, which are what
  close them to the Data API; the second one deletes everything.
- **A new table needs `ALTER TABLE "..." ENABLE ROW LEVEL SECURITY`** in its
  migration. `npm run test:db` fails if it's missing.
- **The free Supabase plan pauses a project after about a week without
  activity.** The data is kept and it is resumed from the dashboard, but until
  then the app doesn't work.
- `pgbouncer=true` is not optional: without it, queries fail at random with
  `prepared statement already exists`.

The previous Docker and Windows Server setups were removed. They remain in the
git history if they are ever needed.

---

## Backups

[`backup.yml`](.github/workflows/backup.yml) copies the database every two days,
at 3:17 a.m. Peru time, and whenever you press **Run workflow** in the *Actions*
tab. [`scripts/backup.sh`](scripts/backup.sh) dumps it, checks that the copy can be
read and isn't empty, **encrypts it** with [age](https://age-encryption.org) and
only then hands it to GitHub, which keeps it for 30 days under that run
(*Artifacts → respaldo-cifrado*).

This repository is public, so anyone with a GitHub account can download those
files. They are useless without the private key, which only you have:

- **GitHub only gets the public key.** It encrypts and can't decrypt.
- **If you lose the private key, no backup can be opened.** Keep it in two places
  outside this computer, such as a password manager and a USB stick.

If anything goes wrong the run turns red, says why and GitHub emails you.

### Setting it up

Do this once, after the first deploy.

**1. A read-only database user.** If its password ever leaked, it couldn't change
or delete anything. In Supabase, *SQL Editor*, with a new password of letters and
numbers only (delete the snippet afterwards, it has the password in it):

```sql
create role respaldo login bypassrls password 'NEW-PASSWORD';
grant usage on schema public to respaldo;
grant select on all tables in schema public to respaldo;
grant select on all sequences in schema public to respaldo;
alter default privileges in schema public grant select on tables to respaldo;
alter default privileges in schema public grant select on sequences to respaldo;
```

`bypassrls` is needed because Row Level Security hides every row from anyone who
isn't the owner. The last two lines cover tables created later.

**2. The key pair**, on your computer:

```powershell
winget install FiloSottile.age
age-keygen -o clave-respaldo.txt
age-keygen -y clave-respaldo.txt
```

The file is the **private** key: store it safely, never in this folder or on
GitHub. The last command prints the public one, a very long line that starts with
`age1`.

**3. In GitHub**, *Settings → Secrets and variables → Actions*:

| Name | Tab | Value |
|---|---|---|
| `BACKUP_DATABASE_URL` | **Secrets** | The *Session pooler* address (port 5432) with the new user: `postgresql://respaldo.<ref>:NEW-PASSWORD@<host>.pooler.supabase.com:5432/postgres` |
| `BACKUP_PUBLIC_KEY` | **Variables** | The public key |

The *Direct connection* address doesn't work: it is IPv6 only and GitHub can't
reach it.

**4. Try it**: *Actions → Respaldo de la base → Run workflow*. Then do a restore
into a spare project. A backup nobody has ever restored is only a hope.

### Restoring

Always into a **new, empty** Supabase project, never on top of the one in use. You
need age and the PostgreSQL 17 *Command Line Tools* (or newer, if Supabase was on a
newer version). In PowerShell, from this folder, with the *Session pooler* address
of the new project:

```powershell
$db = 'postgresql://postgres.<ref>:PASSWORD@<host>.pooler.supabase.com:5432/postgres'

age --decrypt -i clave-respaldo.txt -o base.dump respaldo-2027-01-01-0817.dump.age
pg_restore --schema=public --no-owner --no-privileges --exit-on-error --single-transaction --dbname=$db base.dump
psql $db -v ON_ERROR_STOP=1 -f prisma/migrations/20261231121000_cerrar_la_data_api/migration.sql
```

The restore is all or nothing: if it fails, the project stays empty. **Don't skip
the last command**: a new project gives its public roles permissions on every table,
and that migration takes them away.

Then put the new addresses in Vercel, deploy again, repeat step 1 above in the new
project and update the GitHub secret. **Delete `base.dump`**: it is the whole
database, unencrypted.

### What it doesn't do

- **Photos aren't included**, only the database.
- **GitHub turns scheduled workflows off after 60 days without activity in the
  repository.** It emails you, and the *Actions* tab has a button to turn it on
  again. Look there every now and then.
- **It doesn't guarantee that Supabase won't pause the project.** Connecting every
  two days counts as some activity, but Supabase decides. If it is paused, the
  backup fails and you get the email.

---

## Day-to-day tasks

### Changing your own details

Everyone — admin, pastor and leader alike — has **Perfil** in the menu, leading
to `/perfil`, where they can change their real name, username, email and
password without going through the admin. The light/dark setting and signing out
are there too; the button at the top right of every screen also switches between
light and dark. Changing the password asks for the current one; the role and the
active flag are not on that form and cannot be set through it.

### If someone forgets their password

They hit **"¿Olvidaste tu contraseña?"** on the sign-in screen and leave a
request. It shows up at the top of **Users** for the admin, who recognises the
person, types a new password and hands it over — the request then closes itself.

No email is sent and no reset link is generated, on purpose: running a mail
server for a church whose admin is one message away buys a fragile moving part
and little else. The vouching is human.

Requests for a username that doesn't exist are kept too, and can be dismissed
from the same list — the sign-in screen never says whether an account exists,
because that answer is the first thing a password attack needs.

Handled requests are deleted automatically after 90 days. The cleanup runs when
a new request comes in rather than on a schedule: it's the only moment the table
grows, and a cleanup that only runs when there's something to clean can't
silently stop working. Pending requests are never deleted, however old — an
unanswered request is work to do, not clutter.

Passwords can't be viewed, only replaced.

### If the admin forgets theirs

With `SEED_ADMIN_USERNAME` pointing at a **new** username:

```bash
npm run db:seed
```

This creates another admin (the seed never overwrites an existing user's
password, which is why you need a different username).

---

## Project structure

```
app/
  manifest.ts               PWA manifest (installable app)
  login/                    Sign-in screen (username or email)
  recuperar/                PUBLIC: "I forgot my password" request form
  perfil/                   Own account: name, username, email, password
  admin/                    Admin dashboard
    pagos/                  Payment audit log (admin only)
    usuarios/registro/      Account audit log (admin only)
  pastor/                   Pastor dashboard (same views, read-only)
  lider/                    Leader dashboard (their groups only)
    grupos/[id]/qr/         Printable QR code sheet
  evento/[publicCode]/      PUBLIC: event info and packing list
  galeria/[uploadCode]/     PUBLIC: upload and view photos
  votar/[votingCode]/       PUBLIC: poll and live scoreboard
  api/                      REST endpoints — every one validates permissions server-side
components/
  views/                    Views shared between admin, pastor and leader
  page.tsx                  Header + content: the frame of every screen
  app-shell.tsx             Bottom bar (phone) and side menu (computer)
  tabs.tsx                  Tabs inside a screen, kept in the address
  modal.tsx                 Dialogs and the sheet that rises from below
  group-workspace.tsx       Totals, check-in and members over one confirmed list
  members-manager.tsx       Members, payments and per-person progress
  group-mission.tsx         The group's mission and its editor
  checkin-panel.tsx         QR scanner, manual button and arrival counter
  polls-manager.tsx         Polls: create, open/close, share, results, manual votes
  photo-uploader.tsx        Public photo upload
  packing-list-editor.tsx   Packing list
  packing-checklist.tsx     The same list for parents, with boxes to tick
  pwa.tsx                   Service worker + "Install app" button
  navigation-skeleton.tsx   Loading skeleton (and why it isn't loading.tsx)
  groups-charts.tsx         Loads the charts on demand
lib/
  permissions.ts            PASTOR_CAN_MANAGE and role rules
  guards.ts                 Permission checks in the APIs
  page-guards.ts            Permission checks in pages
  storage.ts                Photos: disk or S3, thumbnails, real image validation
  photo-upload.ts           Shrinks photos in the browser before uploading them
  gallery.ts                What both ways of uploading a photo share
  payment-log.ts            Writes the audit trail for every money change
  member-totals.ts          Group totals, added up by PostgreSQL
  save-queue.ts             Autosave queue: one request at a time per payment
  event-date.ts             Event days and countdown, free of time zone slips
  duplicates.ts             Name normalization and repeat-member detection
  tokens.ts                 Random tokens for the public links
  rate-limit.ts             Request limits, counted in PostgreSQL
  export.ts                 Excel generation
tests/                      Test suite (npm test) — see above
  db/                       The ones that need PostgreSQL (npm run test:db)
public/
  sw.js                     Service worker (static assets only, never data)
  offline.html              Shown when there's no signal
  icons/                    PWA icons (192, 512, maskable)
prisma/
  schema.prisma             Data model
  migrations/               Migrations (the 2nd backfills tokens without data loss)
  seed.mjs                  Initial admin creation
scripts/
  vercel-build.mjs          What Vercel runs on every deploy
  backup.sh                 Dumps, checks and encrypts the database
.github/workflows/
  backup.yml                Runs backup.sh every two days
```

---

## Security notes

- **Passwords** hashed with bcrypt at 12 rounds. Never stored in plain text or
  recoverable.
- **Permissions enforced server-side**, not just by hiding buttons: every
  endpoint checks who you are and which group the record belongs to. A leader
  who types another group's id by hand gets `403` from the API and `404` on the
  page — the same applies to scanning someone else's QR code or exporting.
- **Middleware** filters `/admin`, `/pastor` and `/lider` by role before
  rendering. It's the first barrier, not the only one.
- **Deactivating a user takes effect on their next request.** The session is a
  7-day JWT, so the role inside it goes stale the moment you change it. Every
  guard re-reads the user from the database instead of trusting the token
  ([`lib/session.ts`](lib/session.ts)) — otherwise "Deactivate" wouldn't lock
  anyone out until their token expired, up to a week later. The middleware
  can't do this check (it runs on the edge runtime, no database), which is
  exactly why the guards behind it are the ones that count.
  Someone removed, deactivated or given another role while signed in goes
  through [`/api/sesion`](app/api/sesion/route.ts), which clears the outdated
  cookie before showing the login. Sending them straight to `/login` would loop
  forever: the middleware still sees a session there and sends them back.
- **Login is throttled** on every way in — the form and the Auth.js endpoint
  behind it ([`lib/login-throttle.ts`](lib/login-throttle.ts)) — per IP +
  identifier, so hammering one account doesn't
  lock out everyone else sharing the church WiFi.
- **Sign in with username _or_ email.** Email is optional per user; the `@`
  decides which column to look up, and usernames can't contain one, so an email
  can never collide with somebody else's username.
- **Password reset requests don't confirm whether an account exists.** The
  screen answers the same either way — saying "no such user" would turn the form
  into a convenient way to enumerate the church's accounts.
- **"My profile" can't change your own role or active flag.** It validates
  against a separate schema from the admin's user form, and that schema simply
  doesn't declare those fields, so a hand-rolled request carrying
  `"role":"ADMIN"` is silently dropped rather than obeyed. Role changes only
  happen through the user-management endpoints, which check `canManageUsers`.
- **Changing your own password requires the current one.** Otherwise anyone who
  found an unlocked phone with a live session could take the account
  permanently, instead of only until the token expires.
- **Public links** use 32-character cryptographically random tokens, not
  sequential ids. No public page exposes payments, member records or contacts.
- **Photo uploads:** the file is verified to actually be an image by inspecting
  its magic bytes, not the extension or content-type (both are trivially
  forged). 10 MB max, with per-IP upload throttling.
- **Rate limits are counted in PostgreSQL** ([`lib/rate-limit.ts`](lib/rate-limit.ts)),
  in a single atomic statement, because on Vercel several copies of the app run at
  once and each would keep its own count in memory. What is stored is a one-way
  digest: neither IPs nor what people type in the username box can be read back.
- **They key off `X-Real-IP`**, which Vercel overwrites, never off the first entry
  of `X-Forwarded-For`, which elsewhere the caller controls and can rotate to get
  a fresh counter every request. The limits themselves are deliberately
  generous: at a camp the whole congregation shares one NAT'd IP, so a tight
  per-IP cap locks out real people instead of stopping abuse.
- **The Supabase Data API can't read anything.** It publishes the database on the
  internet for anyone holding a project key. A migration enables Row Level
  Security on every table with no policies and revokes the default permissions of
  its roles, so it stays shut even if someone turns the Data API back on. Prisma
  isn't affected because it connects as the owner of the tables.
- **File paths** sanitized against `../` traversal when reading and writing
  photos.
- **Money changes are logged** with the author, the amounts and the timestamp,
  in the same transaction as the change itself. Only the admin can read the log
  and nothing in the app can edit or delete it. See
  [Payment audit log](#payment-audit-log).
- **Account changes are logged too**, in the same way and for the same reason:
  a role change is the one edit in this app that grants access to everything
  else. Creating, editing and deleting users — plus anything anyone changes on
  their own profile — writes a line at `/admin/usuarios/registro` recording who
  did it, to whom, and what moved (role, active flag, password, which fields).
  A save that changes nothing writes nothing, so the log stays worth reading.
- **One vote per browser** is a playful control, not authentication.

Most of the above is covered by [tests](#tests) — permission isolation, path
traversal and image validation included — so a future change that breaks one of
them fails `npm test` instead of failing at the camp.
- **Security headers** (HSTS, `nosniff`, same-origin framing, referrer policy)
  are sent on every response from [`next.config.ts`](next.config.ts).
- **Lockout protections**: nobody can change their own role, deactivate or
  delete themselves, and the app can't be left without an active admin.
- `.env` is in `.gitignore`. **Never commit it.** If `AUTH_SECRET` leaks, rotate
  it — that invalidates every open session.

---

## License

Private project for Iglesia Cristiana Jesucristo Fuente de Vida.
