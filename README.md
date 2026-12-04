<h1 align="center">
  <br>
  <a href="https://hangmanonline.in" target="_blank"><img src="repo_assets/hangman-logo.png" alt="hangman" width="200"></a>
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

**🎮 Play it live: [hangmanonline.in](https://hangmanonline.in)**

Guess the movie, one letter at a time, before a very unfortunate stick figure runs out of chances. No download, no ads, and no actual stick figures were harmed in the making of this game.

- **Straightforward UI**: Easier than making popcorn. No maze of menus, just pick a letter and guess the movie. Dark and light themes included, for the night owls and the sun worshippers.
- **Guest or signed-in**: Jump in as a guest with zero commitment, and win a round to earn a short window to sign up and keep your stats. Sign in with email or Google to track everything.
- **Leaderboard**: Climb the ranks and claim the coveted title of Movie Mogul. Will your movie knowledge shine brighter than a blockbuster?
- **Stats**: Top scores, games played, win streaks and more, enough to make even the most prestigious movie critic blush (or quietly close the tab).
- **Achievements**: Unlock badges for your finest guesses and your most dramatic near-misses.

<hr/>

<table>
  <tr>
    <td align="center" width="50%"><img src="./repo_assets/homescreen.png" alt="Home screen" width="100%"><br><sub><b>Home</b>: where every great flop begins</sub></td>
    <td align="center" width="50%"><img src="./repo_assets/gameplay.png" alt="Gameplay" width="100%"><br><sub><b>Gameplay</b>: guess wisely, the stick figure is watching</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="./repo_assets/leaderboard.png" alt="Leaderboard" width="100%"><br><sub><b>Leaderboard</b>: bragging rights, quantified</sub></td>
    <td align="center" width="50%"><img src="./repo_assets/stats.png" alt="Stats" width="100%"><br><sub><b>Stats</b>: the numbers don't lie (sadly)</sub></td>
  </tr>
</table>

### contributors

![Your Repository's Stats](https://contrib.rocks/image?repo=jobeljohny/hangman#1)

## Architecture

| Layer         | Tech                                                                                                                                                         | Where                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| Frontend      | Angular 22 (standalone, signals, zoneless) + CDK, prerendered at build time                                                                                  | `Frontend/`          |
| Auth          | Firebase Authentication (email/password + Google)                                                                                                            | Firebase             |
| Hosting + API | One Cloudflare Worker: static assets for the site, Hono for `/api/*`                                                                                         | `worker/`            |
| Database      | Cloudflare D1 (SQLite): users, stats, sessions, ~12k movies                                                                                                  | `worker/migrations/` |
| Shared        | Pure TypeScript used by the web app, the Worker and the Android app: API types and client, game rules, achievements/tiers/tips, username rules, theme tokens | `shared/`            |
| Android       | Expo (React Native) app, in progress                                                                                                                         |

`shared/` is source-only: `Frontend/` and `worker/` import it as `@hangman/shared` through a tsconfig
path alias, so it has no build step and nothing to install for builds. The achievement catalog lives
there and is **append only** (an entry's position is a bit in `statistics.achievements`).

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
- `npm install && npm test` in `shared/` runs the shared tests (including a check that the native
  theme palette matches `Frontend/src/styles/_tokens.scss`).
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
