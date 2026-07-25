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
3. [Public links](#public-links)
4. [Tech stack](#tech-stack)
5. [Running it locally](#running-it-locally)
6. [Where photos are stored](#where-photos-are-stored)
7. [Deploying to a VPS](#deploying-to-a-vps)
8. [SSL with Certbot](#ssl-with-certbot)
9. [Day-to-day tasks](#day-to-day-tasks)
10. [Project structure](#project-structure)
11. [Security notes](#security-notes)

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

Currency: **Peruvian soles (PEN)**, formatted as `S/ 1,500.00`.
To change it, edit [`lib/format.ts`](lib/format.ts).

---

## Roles and permissions

| Role | What they can do |
|---|---|
| **Admin** | Everything: events, groups, users, members, payments, photos, polls, check-in, export |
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
| Theme | next-themes (Light / Dark / System) |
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

---

## Where photos are stored

The app supports **two modes** and picks one based on `.env` alone:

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

### If someone forgets their password

The admin goes to **Users → Edit**, types a new one and hands it over. Passwords
can't be viewed, only replaced.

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
  login/                    Sign-in screen
  admin/                    Admin dashboard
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
  polls-manager.tsx         Polls: create, open/close, share, results
  photo-uploader.tsx        Public photo upload
  packing-list-editor.tsx   Packing list
  app-shell.tsx             Header, navigation and mobile menu
lib/
  permissions.ts            PASTOR_CAN_MANAGE and role rules
  guards.ts                 Permission checks in the APIs
  page-guards.ts            Permission checks in pages
  storage.ts                Photos: disk or S3, plus real image validation
  tokens.ts                 Random tokens for the public links
  rate-limit.ts             Abuse throttling on public pages
  export.ts                 Excel generation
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
- **Public links** use 32-character cryptographically random tokens, not
  sequential ids. No public page exposes payments, member records or contacts.
- **Photo uploads:** the file is verified to actually be an image by inspecting
  its magic bytes, not the extension or content-type (both are trivially
  forged). 10 MB max, with per-IP upload throttling.
- **File paths** sanitized against `../` traversal when reading and writing
  photos.
- **One vote per browser** is a playful control, not authentication.
- **Postgres exposes no ports** externally in production.
- **Lockout protections**: nobody can change their own role, deactivate or
  delete themselves, and the app can't be left without an active admin.
- `.env` is in `.gitignore`. **Never commit it.** If `AUTH_SECRET` leaks, rotate
  it — that invalidates every open session.

---

## License

Private project for Iglesia Cristiana Jesucristo Fuente de Vida.
