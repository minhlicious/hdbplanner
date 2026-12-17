# HDB Planner

Plan an HDB flat in the browser: trace a floor plan, mark rooms, design cabinets in 3D and place furniture. Everything is stored locally in your browser (projects in localStorage, floor plan images in IndexedDB), with JSON export/import for backups.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests
npm run build   # production build to dist/
```

## Deploy

Pushes to `main` build and deploy to GitHub Pages via `.github/workflows/deploy.yml`.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
