# HDB Planner

**Live site:** https://minhlicious.github.io/hdbplanner/

Plan an HDB flat in the browser: trace a floor plan, mark rooms, design cabinets in 3D and place furniture. Everything is stored locally in your browser (projects in localStorage, floor plan images in IndexedDB), with JSON export/import for backups, and optional sync across devices through Google sign-in.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests
npm run build   # production build to dist/
```

## Deploy

Pushes to `main` build and deploy to https://minhlicious.github.io/hdbplanner/ via `.github/workflows/deploy.yml`.

## Google sign-in sync (optional)

Signed-in users get their projects, floor plan images, 3D models and editor settings synced to a private app folder in their own Google Drive (`drive.appdata` scope; not visible in Drive's file list). Without a client ID the sign-in button is hidden and the app stays local-only.

One-time setup:

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project (or reuse one).
2. **APIs & Services → Library**: enable **Google Drive API**.
3. **Google Auth Platform → Branding / Audience**: set the app name and support email, choose **External**, then **Publish app** (moving to production). `drive.appdata` is a non-sensitive scope, so no Google verification is needed.
4. **Clients → Create client → Web application**. Under **Authorized JavaScript origins** add `https://minhlicious.github.io` (and `http://localhost:5173` for local dev). No redirect URI is needed.
5. Copy the client ID (`….apps.googleusercontent.com`). In the GitHub repo go to **Settings → Secrets and variables → Actions → Variables** and add `GOOGLE_CLIENT_ID` with that value, then re-run the deploy workflow.

For local dev, put `VITE_GOOGLE_CLIENT_ID=…` in `.env.local`.

Google access tokens on static sites last an hour. After that, the next save (or the **Reconnect** button) briefly opens a Google popup that closes itself.
