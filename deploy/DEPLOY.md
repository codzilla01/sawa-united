# Deploy on a Linux VPS (Ubuntu) — about 10 minutes

1. Install Node 22.5+ (https://nodejs.org) and Caddy (https://caddyserver.com/docs/install).
2. Upload the project to `/opt/sawa-united`. Do NOT upload your local `.env`.
3. `cp deploy/env.production .env` then edit `SITE_URL` to `https://your-domain`.
4. `sudo useradd -r sawa && sudo chown -R sawa /opt/sawa-united`
5. Admin account: either upload your local `data/` folder (keeps the existing account and content), or on the server run
   `npm run create-admin -- your_admin_name` (asks for a password, min 12 characters).
6. `sudo cp deploy/sawa.service /etc/systemd/system/ && sudo systemctl enable --now sawa`
7. Copy `deploy/Caddyfile` to `/etc/caddy/Caddyfile`, edit the domain, then `sudo systemctl reload caddy`.
   Caddy obtains the HTTPS certificate automatically once DNS points to the server.
8. Open `https://your-domain/ar/`; long-press the logo for 2 seconds to sign in.

Check: the login cookie must be sent only over HTTPS (`COOKIE_SECURE=true`), and `TRUST_PROXY=true` is only correct behind Caddy/nginx.
Backups: the admin dashboard → «النسخ الاحتياطي» creates, downloads (.tar.gz) and restores backups. An automatic backup runs every 24h and the last 14 are kept (`BACKUP_INTERVAL_HOURS`, `BACKUP_KEEP`, `BACKUP_DIR`, default `data/backups`; set `BACKUP_INTERVAL_HOURS=0` to disable). Uploads are stored once and shared between backups, so each new backup is fast. Download a full backup now and then and keep it off the server.

Managed hosting (Render, Railway, Fly.io...): start command `node server.js`, set the same variables as `env.production`, and mount a persistent disk for `data/` and `uploads/` — without one, content is lost on every restart.
