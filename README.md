<h1 align="center">
  <br>
  <a href="_blank"><img src="repo_assets/hangman-logo.png" alt="hangman" width="200"></a>
  <br>
  Hangman
  <br>
</h1>

<p align="center">

<img src="https://img.shields.io/badge/version-1.0.0-blue">
<img src="https://img.shields.io/badge/Angular-22.3.0-red">
<img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-orange">
<img src="https://img.shields.io/badge/Firebase-Auth-yellow">
<img src="https://img.shields.io/github/issues/jobeljohny/hangman.svg">
 
</p>

# Hangman🚀

- **Straightforward UI**: Our game's interface is as easy as making popcorn! No complicated menus or confusing buttons, just pure movie-guessing fun.
  <br>
- **Leaderboard**: Ascend to the ranks of elites as you compete with other players for the coveted title of Movie Mogul. Will your movie knowledge shine brighter than a blockbuster?
  <br>
- **stats**: Keep track of your movie-solving skills and stats. Discover your top scores, total games played, and other stats that would make even the most prestigious movie critic blush.
<hr/>
<div style="display:flex;flex-direction:column;gap:5px">
<img src="./repo_assets/h3UI.png" width="380px">
<img src="./repo_assets/h2UI.png" width="380px">
<img src="./repo_assets/h0UI.png" width="380px">
<div>

### contributors

![Your Repository's Stats](https://contrib.rocks/image?repo=jobeljohny/hangman#1)

## Architecture

| Layer    | Tech                                                        | Where       |
| -------- | ----------------------------------------------------------- | ----------- |
| Frontend | Angular 22 (standalone, signals, zoneless) + CDK, prerendered at build time | `Frontend/` |
| Auth     | Firebase Authentication (email/password + Google)           | Firebase    |
| Hosting + API | One Cloudflare Worker: static assets for the site, Hono for `/api/*` | `worker/` |
| Database | Cloudflare D1 (SQLite): users, stats, sessions, ~12k movies | `worker/migrations/` |

The site and the API share one origin (https://hangmanonline.in): the Worker serves the Angular build
as static assets and only runs code for `/api/*`, so there is no CORS and no preflight.
`/`, `/instructions` and `/leaderboard` are prerendered to HTML; `/game`, `/stats` and `/admin` render in the
browser from `index.csr.html` (see `Frontend/public/_redirects`).

The server owns every round: the client never sees the movie title until the round ends.
Guests play statelessly (encrypted `stateToken`, zero D1 writes); signed-in players get a single
`game_sessions` row. A guest who wins at least one round receives a 15-minute `claimToken` that is
credited to their stats if they sign up or log in.

## Development

```bash
# 1. API (http://localhost:8787)
cd worker
npm install
cp .dev.vars.example .dev.vars          # set GAME_SECRET
npm run db:setup:local                  # migrate + seed the 2.2k legacy titles (offline)
npm run dev

# 2. Frontend (http://localhost:4200, proxies /api to the Worker via proxy.conf.json)
cd Frontend
npm install
npm start
```

To try the production setup locally (prerendered pages + API on one origin), run `npm run build` in
`Frontend/`, then `npm run dev` in `worker/` and open http://localhost:8787.

## Deployment

```bash
cd worker
npm run deploy      # builds Frontend/ (prerender) then `wrangler deploy` (site + API)
```

Fill in the Firebase web config in `Frontend/src/environments/environment*.ts` and
`FIREBASE_PROJECT_ID` in `worker/wrangler.toml`.

- `npm test` in `worker/` runs the Vitest suite inside the Workers runtime.
- `node scripts/seed-movies.mjs` regenerates `worker/seed-sql/` from the legacy list plus ~10k
  Wikidata (CC0) films (`--existing-only` to skip Wikidata). Apply with `npm run db:seed:local`
  or `db:seed:remote`.
- The movie list is deliberately **not** in the repo (`worker/seed-sql/` and `scripts/data/` are
  gitignored) so the answers can't be read from GitHub. Keep a private backup of
  `scripts/data/legacy-movies.txt`; without it the seeder falls back to Wikidata only.

## Frontend structure

```
Frontend/src/app
├── core/        singletons: API/auth/theme/toast services, interceptors, guards, models, config
├── shared/      reusable UI: logo, spinner, toast container, state message
├── layout/      app shell (header / navigation)
└── features/    one folder per screen, lazy-loaded
    ├── auth/        login + username dialogs, validators
    ├── game/        page, data-access (state, session, timer) and presentational components
    ├── home/  leaderboard/  stats/  instructions/  admin/
```

Styling is driven by CSS custom properties in `src/styles/_tokens.scss` (dark and light themes).
