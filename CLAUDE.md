# HDB Planner

Vite + React + three.js app, deployed to GitHub Pages from `main`. See README.md for commands.

## Keep the changelog up to date

Every pull request that changes what users see or can do must add an entry at the **top** of `CHANGELOG` in `src/changelog.ts`:

- `id`: a new short kebab-case slug, unique, never reused or renamed (the app stores it to know what a user has seen).
- `date`: the date the PR is opened, `YYYY-MM-DD`. Entries stay newest first.
- `title` and `items`: plain words for people using the planner, about what they can now do. No code names, file names or PR numbers. One to four short items.

If a PR only extends something already in the newest unreleased entry on the same branch, add to that entry's items instead.

Pure refactors, tests, CI and docs need no entry; put `[skip changelog]` in the PR description so the changelog check passes.

Also update the README's Features list and the in-app manual (`src/ui/HelpDialog.tsx`) when a feature is added or changes.

## Before pushing

Run `npx tsc -b`, `npm test` and `npm run lint`.
