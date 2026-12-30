# Gaber website and administration

The public website is served at `/`. The separate dashboard lives at `/admin/`; `/admin.html` redirects there and is not linked from the public navigation.

## Run locally

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set a real administrator email and a unique password of at least 12 characters in `.env`.
4. Run `npm.cmd install`, then `npm.cmd start` from this folder.
5. Open `http://127.0.0.1:3000/admin/` and sign in with those credentials.

On the first start, the configured account is created if the database has no administrator. Changing the bootstrap values afterward does not reset an existing password; use **Account security** in the dashboard. English and Amharic are built-in languages. Additional languages can be added from the dashboard.

The SQLite database and uploaded images are stored outside the website source directory in `../gaber-private-data` by default. `DATA_DIR` can point to another persistent, private directory. Back up this directory securely: it contains participant names, contact details, and registrations. Do not serve or commit it.

## Security and deployment

- The backend, rather than the dashboard HTML, enforces administrator authentication, the `admin` role, CSRF tokens, same-origin checks, login throttling, and per-session expiration.
- The session cookie is HTTP-only and SameSite strict; production mode also marks it Secure. Set `NODE_ENV=production` only behind HTTPS.
- There is no public account creation or public admin API access. The first admin is provisioned from the server environment.
- Keep `.env`, the database, and uploaded files private. Use a persistent disk, restrict server access, and establish encrypted backups before collecting real participant data.
- This is a single-instance SQLite deployment. For multiple server instances or ephemeral hosting, use a shared database/session store and persistent media storage before scaling.
- The dashboard is not a substitute for HTTPS, server patching, backups, or operational access controls.

## Admin features

The dashboard manages challenges (including English, Amharic, and additional language text, schedules, images, and status), registrations, announcements, translations, languages, uploaded images and hero banners, public services/sectors, public contact details, and administrator password changes. The existing public service sectors are preloaded into the dashboard so they can be edited without removing the current content.

Challenge registration is accepted only while a published challenge is within its start/end window. Expired challenges are marked closed during dashboard/public challenge requests; the public countdown also updates in the browser.

## Public API

The server provides the public endpoints used by the website for languages, translations, active challenges, registrations, services, contact information, announcements, and hero banners. Missing admin-managed services, translations, and announcements retain the site's built-in content/fallback behavior.

## Tests

Run `npm.cmd test` to validate authentication, dashboard routing, CSRF enforcement, challenge localization and scheduling, and participant registration.
