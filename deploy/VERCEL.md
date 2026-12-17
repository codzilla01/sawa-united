# Vercel (preview build)

This repository is ready to deploy on Vercel as a **preview** of the site.

## What you get
- The public site with the current content: 8 cars, 15 properties, 5 grain products, the petroleum service, the FAQ page (8 questions), all texts and settings, and the (lightened) photos.
  The starter data lives in `vercel-seed/` (a copy of the live site made on 2026-12-17).
- The site is served by `api/index.js` (one serverless function); `vercel.json` routes every request to it.
- The admin panel is **switched off** (`SAWA_DISABLE_ADMIN=1`), because Vercel's disk is temporary:
  edits would be lost on the next cold start, and without 2FA the panel would have no password.

## Deploy
1. Push this repo to GitHub (or use `vercel deploy` from this folder).
2. In Vercel: **Add New → Project →** import the repo. Framework Preset **Other**, leave Build Command and Output Directory empty. Node.js version **22.x**.
3. Environment variables (Settings → Environment Variables):
   | Name | Value |
   |---|---|
   | `SITE_URL` | your Vercel URL or domain, e.g. `https://sawa-united.vercel.app` (used for canonical links, sitemap, share tags) |
   Nothing else is required (`COOKIE_SECURE`, `TRUST_PROXY` are set by `api/index.js`).
4. Deploy.

## Limits to know
- **Not for production data.** Vercel has no persistent disk: every cold start begins again from `vercel-seed/`. Keep the real site on the Hostinger Node.js app (persistent `sawa-data` folder).
- Uploads through the admin panel are not possible here (function body limit is ~4.5 MB and the disk is temporary).
- To refresh the preview with newer content: rebuild `vercel-seed/` from the live site (data + photos) and redeploy.
- To get a real, editable site on Vercel you would have to move the database to Turso/Postgres and the photos to Vercel Blob (a code change).
