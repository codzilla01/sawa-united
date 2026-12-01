# Vercel
The app is a long-running Node server with a SQLite file and uploads on disk. Vercel is serverless:
the filesystem is ephemeral, so data/uploads reset on cold starts and admin sessions/edits are lost.
Use it for preview only. For production use a host with a persistent disk (Hostinger Node.js, VPS, Railway/Render + disk),
or move the DB to Turso/Postgres and uploads to Vercel Blob.

Env vars to set in Vercel: SITE_URL, COOKIE_SECURE=true, TRUST_PROXY=true.
Import the GitHub repo in Vercel (Framework: Other, no build command).
