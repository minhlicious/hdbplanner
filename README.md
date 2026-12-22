# HDB Planner

**Live site:** https://minhlicious.github.io/hdbplanner/

Plan an HDB flat in the browser: trace a floor plan, mark rooms, design cabinets in 3D and place furniture. Everything is stored locally in your browser (projects in localStorage, floor plan images in IndexedDB), with JSON export/import for backups, and optional sync across devices through Google sign-in.

## Features

- **2D plan:** import a floor plan image, calibrate by a known length or the flat's floor area, trace walls as lines (45° and point snapping), auto-detect walls from the image.
- **Rooms, doors and windows:** click inside a room to outline it from your lines or the image, or draw it by hand; single, double, sliding and shelter doors; casement, sliding and bay windows.
- **3D view:** orbit, pan and zoom; walls full, low or off; wall colours and floor finishes per room; sky and neighbouring blocks set to your storey; first-person **Walk** mode with doors open (O closes or opens them all).
- **Cabinets:** IKEA SG METOD, BESTÅ and PAX sized frames with fronts, interiors, corners, appliance spaces and joined worktops; they snap to walls and neighbours, and a parts list groups what to buy.
- **Furniture:** about 60 common HDB appliances and furniture (L-shaped desk and sofa with a Mirror option, fans, drying rack, altar cabinet and more), modelled in 3D and redrawn to fit any size and colour, or your own .glb models; rotation ring, wall snapping, stacking, overlap and wall-gap guides.
- **Layers:** hide, lock, rename and delete anything placed.
- **Present mode:** hides every control, and can pack the flat with horses, people and cash or drop them in as ragdolls.
- **Projects:** saved in the browser, export and import as files, optional Google Drive sync.
- **Phone, tablet and offline:** touch controls, installable to the home screen, works offline and updates itself.
- **Help:** a built-in manual, keyboard shortcut badges on buttons, and a What's new list after each update.

## What's new

After an update the app shows a **What's new** list of changes since your last visit; click the version text in the top bar (in the ⋯ menu on phones) to see it again. Entries live in [`src/changelog.ts`](src/changelog.ts). Each pull request that changes the app adds one at the top, and a check on pull requests fails if it's missing (write `[skip changelog]` in the description for changes users won't see). Rules for writing entries are in [`CLAUDE.md`](CLAUDE.md).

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
