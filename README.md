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
| `public/logo-jfv.webp` | Full logo: login screen |
| `public/corona-jfv.webp` | Crown only: header and public pages |
| `app/icon.png` | Browser tab favicon |
| `app/apple-icon.png` | Icon when saving the site to an iPhone home screen |

The logo's text is dark green and would be unreadable on the dark theme, so in
dark mode a **white plate** is rendered behind it (see
[`components/logo.tsx`](components/logo.tsx)). The crown is gold and reads well
in both themes, which is why it's the mark used in the header.

The app's colors (green `#1b6b32` and gold `#b8912c`) are sampled from the logo
and live in a single block at the top of [`app/globals.css`](app/globals.css).
Changing those variables restyles the whole app, light and dark.

**To replace the logo:** swap the files in the table above keeping the same
names. Keep a transparent background and ~720px width for the full logo.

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
10. [Deploying to a VPS](#deploying-to-a-vps)
11. [SSL with Certbot](#ssl-with-certbot)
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
want to see.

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
| **Android** (Samsung, Xiaomi…) | An **Install app** button appears in the header. Chrome and Samsung Internet also offer it from their menu |
| **iPhone / iPad** | Safari has no automatic button, so the same header button opens step-by-step instructions: **Share → Add to Home Screen → Add**. It must be Safari — a link opened inside WhatsApp won't do |

The button hides itself once the app is installed, and on desktop browsers that
don't offer installation.

**It only works over HTTPS.** Browsers refuse to install a PWA served over plain
HTTP, so this comes alive after the [Certbot step](#ssl-with-certbot). Testing
over a LAN IP, the site works normally but can't be installed.

### What's involved

| File | Role |
|---|---|
| [`app/manifest.ts`](app/manifest.ts) | Name, colors and icons of the installed app. Reads from [`lib/branding.ts`](lib/branding.ts), so renaming the church renames the app |
| [`public/sw.js`](public/sw.js) | Service worker. Android **requires** one to offer installation |
| [`public/offline.html`](public/offline.html) | Shown when the phone loses signal — a camp regular |
| [`public/icons/`](public/icons/) | 192px, 512px and a *maskable* one (the crown on brand green, padded so Android's launcher can't crop it) |

The service worker deliberately caches **only** hashed static assets. It never
caches pages or API responses: a worker that stores logged-in pages ends up
showing stale — or someone else's — data, and it's miserable to debug. Bump
`VERSION` in `sw.js` to invalidate everything it holds.

> The icons are generated from `app/icon.png` (256×256), so the 512px one is
> upscaled and slightly soft. If you still have the original artwork in the
> `Recursos` folder, regenerate them from that for a crisper result.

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
| Database | PostgreSQL 16 |
| ORM | Prisma 6 |
| Auth | Auth.js / NextAuth v5, Credentials Provider, bcrypt (12 rounds) |
| Styling | TailwindCSS 4 |
| Icons | `lucide-react` (tree-shaken — only imported icons ship) |
| Charts | Recharts |
| QR codes | `qrcode` (generate) + `html5-qrcode` (scan with the camera) |
| Excel | `exceljs` |
| Photos | Local disk or any S3-compatible bucket (`@aws-sdk/client-s3`) |
| Image processing | `sharp` (gallery thumbnails) |
| Installable | PWA: web manifest + service worker (no libraries) |
| Theme | next-themes (Light / Dark / System) |
| Tests | Vitest (`npm test`) — no database or browser required |
| Deployment | Multi-stage Docker + compose (app + postgres + nginx + certbot) |

**Mobile:** *mobile-first* design — collapsible menu, cards instead of wide
tables, 44px minimum tap targets, numeric or telephone keyboards per field, and
no auto-zoom when focusing an input on iOS.

**Autosave:** on the leader's screen, changes save themselves ~0.7s after you
stop typing, with a *Saving… / Saved* indicator.

> **The QR scanner requires HTTPS.** Mobile browsers only grant camera access on
> secure origins (or on `localhost`). It works on the VPS as soon as you finish
> the Certbot step. If scanning isn't possible, there's always the manual button
> to mark arrival by tapping the name.

---

## Running it locally

You need **Node 20+** and **Docker Desktop**.

```bash
# 1. Dependencies
npm install

# 2. Environment variables
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
#    then edit .env: generate an AUTH_SECRET with `openssl rand -base64 32`

# 3. Database (Postgres only, in Docker)
docker compose -f docker-compose.dev.yml up -d

# 4. Create the tables
npm run db:migrate

# 5. Create the initial admin user (uses SEED_ADMIN_* from .env)
npm run db:seed

# 6. Start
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
| [`tests/validation.test.ts`](tests/validation.test.ts) | That no absurd amount, empty name, weak password or invalid role reaches the database |
| [`tests/payment-log.test.ts`](tests/payment-log.test.ts) | That every money change is recorded — and that nothing else is |
| [`tests/duplicates.test.ts`](tests/duplicates.test.ts) | That "José Pérez" and "jose perez" are detected as the same person, and that genuinely different names are not |
| [`tests/stats.test.ts`](tests/stats.test.ts) | The collected/expected/pending figures the admin makes decisions with |
| [`tests/storage.test.ts`](tests/storage.test.ts) | That an executable renamed to `.jpg` is rejected, that a file path can't escape the uploads folder, and that thumbnails really do shrink |

The session and Prisma are simulated with `vi.mock`, which is why no database is
needed. If you add a permission rule, add its case to `guards.test.ts`: that file
is the one standing between a leader and someone else's group.

---

## Where photos are stored

The app supports **two modes** and picks one based on `.env` alone:

### Thumbnails

Each upload is stored twice: the original, and a **480px WEBP thumbnail** (~50 KB)
generated with sharp. The gallery grid loads thumbnails; the original is only
downloaded when someone taps a photo to enlarge it.

This matters more than it sounds. A camp gallery with 150 photos at 3 MB each
costs a parent opening the link on mobile data around **450 MB**; with
thumbnails it's under 10 MB.

Two details worth knowing:

- **Photos uploaded before this existed** have no thumbnail. The first request
  for one generates it, saves it and serves it, so the galleries repair
  themselves as people browse. Nothing to run by hand.
- **HEIC (iPhone photos)** can't be resized by the prebuilt sharp binaries, so
  those keep showing the original. They upload and display fine.

Thumbnails are deleted along with their photo. The size lives in `THUMB_WIDTH`
in [`lib/storage.ts`](lib/storage.ts).

### Disk mode (default)

Nothing to configure. Photos go to `UPLOADS_DIR`, which in Docker is the
`uploads` volume (it survives redeploys).

**Remember to include it in your backups** — see below.

### Bucket mode (Cloudflare R2 or Backblaze B2)

Fill in **all four** variables and restart. If any is missing, it keeps using
disk.

```ini
# Cloudflare R2
S3_ENDPOINT=https://<ACCOUNT-ID>.r2.cloudflarestorage.com
S3_BUCKET=church-photos
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_REGION=auto

# Backblaze B2
# S3_ENDPOINT=https://s3.us-west-004.backblazeb2.com
# S3_REGION=us-west-004
```

Each photo remembers where it was stored, so **switching modes keeps old photos
viewable**. The bucket doesn't need to be public: the app generates signed
temporary links (1 hour).

Limit: **10 MB per photo**, formats JPG, PNG, WEBP, GIF and HEIC (iPhone). If
you raise the limit, change it in `MAX_PHOTO_BYTES`
([`lib/storage.ts`](lib/storage.ts)) **and** in `client_max_body_size` in both
files under `nginx/conf.d/`.

---

## Deploying to a VPS

Requirements: **Docker** and **Docker Compose** on the server, and a **domain**
with an `A` record pointing at the VPS IP.

```bash
# 1. Get the code onto the server
git clone <your-repo> /opt/church-app && cd /opt/church-app

# 2. Configure environment variables
cp .env.example .env
nano .env
```

In production `.env`, at minimum:

```ini
POSTGRES_USER=iglesia
POSTGRES_PASSWORD=a-long-random-password
POSTGRES_DB=iglesia

AUTH_SECRET=paste-the-output-of-openssl-rand-base64-32
AUTH_URL=https://your-domain.com
AUTH_TRUST_HOST=true

# First run only, to create the admin:
RUN_SEED=true
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_EMAIL=            # optional; lets the admin sign in with it too
SEED_ADMIN_PASSWORD=a-password-you-will-change-on-first-login
```

> Don't set `DATABASE_URL` in production: `docker-compose.yml` builds it
> automatically pointing at the `postgres` container.

```bash
# 3. Put your domain in the nginx config
nano nginx/conf.d/default.conf     # replace the server_name

# 4. Bring everything up
docker compose up -d --build
```

What happens on startup: `postgres` starts, then a one-shot container called
**`migrate`** runs `prisma migrate deploy` (and creates the admin if
`RUN_SEED=true`), and only once that succeeds does `app` start. This way the app
never runs against a half-migrated database.

**After the first run**, set `RUN_SEED=false` in `.env`.

> The two compose files use different project names (`iglesia` for production,
> `iglesia-dev` for development), so they never clash.

---

## SSL with Certbot

With the app responding over HTTP:

```bash
# 1. Issue the certificate
docker compose run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  -d your-domain.com \
  --email you@example.com --agree-tos --no-eff-email

# 2. Enable the HTTPS config
mv nginx/conf.d/ssl.conf.disabled nginx/conf.d/ssl.conf
nano nginx/conf.d/ssl.conf          # check the domain

# 3. In default.conf: uncomment the https redirect and delete its `location /`
nano nginx/conf.d/default.conf

# 4. Reload nginx
docker compose exec nginx nginx -s reload
```

Renewal is automatic: `certbot` retries every 12h and nginx reloads its config
every 12h to pick up the new certificate.

With HTTPS live, **the QR scanner can now open the phone camera**.

---

## Day-to-day tasks

```bash
# View logs
docker compose logs -f app

# Restart after changing .env
docker compose up -d

# Update the code
git pull && docker compose up -d --build
```

### Backups

```bash
# Database
docker compose exec -T postgres pg_dump -U iglesia iglesia > backup-$(date +%F).sql

# Photos (only in disk mode; with R2/B2 the provider handles it)
docker run --rm -v iglesia_uploads:/data -v "$PWD":/backup alpine \
  tar czf /backup/photos-$(date +%F).tar.gz -C /data .
```

Restore the database:

```bash
cat backup-2026-01-15.sql | docker compose exec -T postgres psql -U iglesia iglesia
```

> Take a backup **before every update**. The `pgdata` and `uploads` volumes
> survive `docker compose down`, but **not** `docker compose down -v` (that `-v`
> deletes the data).

#### Get the backups off the server

A backup sitting on the same disk as the database protects against almost
nothing. It does not cover the most likely failure: **that disk dying.** Both
are lost together.

On Windows, [`deploy/windows/backup.ps1`](deploy/windows/backup.ps1) dumps the
database, zips the photos and then copies both **off the machine**. Two ways,
pick one:

```powershell
# Run it from the project folder, wherever that is.
cd C:\iglesia-app

# A) A folder synced by a cloud client (Google Drive, OneDrive, Dropbox).
#    Simplest: the script copies there and the client uploads it.
.\deploy\windows\backup.ps1 -OffsiteDir "C:\Users\iglesia\Mi unidad\respaldos"

# B) rclone, if you'd rather not install the cloud client.
#    Works with Drive, OneDrive, Dropbox, S3, R2, B2… (`rclone config` first)
.\deploy\windows\backup.ps1 -RcloneRemote "gdrive:respaldos-iglesia"
```

The scripts in `deploy/windows/` locate the project from **their own path**, so
they work whether it lives in `C:\iglesia-app`, on your desktop, or anywhere
else — no path to pass and nothing to edit. `-AppRoot` is only needed if you
copy a script out of the project.

Run it daily from Task Scheduler. Details that matter:

- **A failed off-site copy stops the script with an error.** An off-site backup
  that quietly fails for months is exactly the trap this is meant to avoid.
- **The copy's size is verified** against the original. A half-written file in a
  synced folder is a useless backup that looks fine.
- **Missing off-site config prints a loud warning** instead of finishing with a
  cheerful "done".
- Old backups are pruned by `-RetentionDays` (default 30) **on both sides**.

> Whatever you choose, **restore it once** onto a scratch database. An untested
> backup is a guess.

### Changing your own details

Everyone — admin, pastor and leader alike — gets a **profile button in the top
bar** (their name) leading to `/perfil`, where they can change their real name,
username, email and password without going through the admin. Changing the
password asks for the current one; the role and the active flag are not on that
form and cannot be set through it.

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
docker compose run --rm -e RUN_SEED=true migrate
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
  views.tsx                 Views shared between admin and pastor
  members-manager.tsx       Members, payments and per-person progress bar
  checkin-panel.tsx         QR scanner, manual button and arrival counter
  polls-manager.tsx         Polls: create, open/close, share, results, manual votes
  photo-uploader.tsx        Public photo upload
  packing-list-editor.tsx   Packing list
  pwa.tsx                   Service worker + "Install app" button
  app-shell.tsx             Header, navigation and mobile menu
lib/
  permissions.ts            PASTOR_CAN_MANAGE and role rules
  guards.ts                 Permission checks in the APIs
  page-guards.ts            Permission checks in pages
  storage.ts                Photos: disk or S3, thumbnails, real image validation
  payment-log.ts            Writes the audit trail for every money change
  duplicates.ts             Name normalization and repeat-member detection
  tokens.ts                 Random tokens for the public links
  rate-limit.ts             Abuse throttling on public pages
  export.ts                 Excel generation
tests/                      Test suite (npm test) — see above
public/
  sw.js                     Service worker (static assets only, never data)
  offline.html              Shown when there's no signal
  icons/                    PWA icons (192, 512, maskable)
prisma/
  schema.prisma             Data model
  migrations/               Migrations (the 2nd backfills tokens without data loss)
  seed.mjs                  Initial admin creation
docker/migrate.sh           Migrations + seed (one-shot container)
nginx/conf.d/               Reverse proxy configuration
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
- **Login is throttled** per IP + identifier, so hammering one account doesn't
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
- **Rate limits key off `X-Real-IP`**, which nginx overwrites, never off the
  first entry of `X-Forwarded-For`, which the caller controls and can rotate to
  get a fresh counter every request. The limits themselves are deliberately
  generous: at a camp the whole congregation shares one NAT'd IP, so a tight
  per-IP cap locks out real people instead of stopping abuse.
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
- **Postgres exposes no ports** externally in production.
- **Lockout protections**: nobody can change their own role, deactivate or
  delete themselves, and the app can't be left without an active admin.
- `.env` is in `.gitignore`. **Never commit it.** If `AUTH_SECRET` leaks, rotate
  it — that invalidates every open session.

---

## License

Private project for Iglesia Cristiana Jesucristo Fuente de Vida.
