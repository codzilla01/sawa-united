# Deploy on Hostinger

Which Hostinger product do you have? The steps differ.

## A) Business / Cloud web hosting → "Node.js Web App"
(Hostinger supports Node 18, 20, 22 and 24 on these plans. This project needs **Node 22 or 24**: it uses the built-in SQLite.)

1. hPanel → Websites → Add website → **Node.js Apps** → upload the project as a ZIP (or connect GitHub).
   Zip the project **without** `.env`, `node_modules`, `data/` and `uploads/` (upload them separately, step 5).
2. Settings: Node version **22.x (latest) or 24**, build command empty, start command `npm start` (entry file `server.js`).
3. Environment variables (in the app's settings, not in a file):
   `SITE_URL=https://your-domain`, `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `DB_PATH=./data/sawa.db`, `UPLOAD_DIR=./uploads`
   (do not set `PORT`; Hostinger provides it).
4. Connect your domain and enable the free SSL certificate in hPanel.
5. Admin account: upload your local `data/` folder through File Manager into the app folder (keeps the `admin` account), or open the app's terminal/SSH and run `npm run create-admin -- your_admin_name`.
6. **Test persistence before adding real content:** upload one image from the dashboard, redeploy/restart the app, and confirm the image and settings are still there.
   If they disappear, the app folder is replaced on each deploy: set `DB_PATH` and `UPLOAD_DIR` to a folder outside the deployed code (for example `/home/<user>/sawa-data/sawa.db` and `/home/<user>/sawa-data/uploads`) and create those folders. If Hostinger does not offer a writable persistent location, use option B.

## B) Hostinger VPS
Follow `deploy/DEPLOY.md` (Node + Caddy with automatic HTTPS). This is the most reliable option because you control the disk.

## After going live
- Open `https://your-domain/ar/`, long-press the logo 2 seconds, sign in, change the password (Account).
- Check `https://your-domain/sitemap.xml` shows your domain (confirms `SITE_URL`).
- Back up `data/` and `uploads/` regularly.
