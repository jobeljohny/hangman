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
npm run db:setup:local                  # migrate + load a ~20-movie sample (see Movie catalogue)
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

## Movie catalogue

Every puzzle comes from the D1 `movies` table. During a round the player sees the title masked,
plus a clue: the release year and up to two genres.

| Column | Type | Rule |
| --- | --- | --- |
| `title` | text, unique | Lowercase `a-z`, `0-9` and single spaces only; 4-36 characters; not all digits; at least 3 distinct characters. Normalise punctuation and accents away before loading (e.g. `Spider-Man: No Way Home` -> `spider man no way home`). |
| `year` | integer | 4-digit release year. Optional, but the clue is missing without it. |
| `genres` | text | At most two genre names joined by `", "`, e.g. `Action, Science Fiction`. Optional. |
| `is_active` | integer | `1` = can be picked. Set `0` to retire a title without deleting it (sessions may still reference it). |
| `fame_rank` | integer | How well known the movie is, `1` = the best known. Optional: unranked movies come after the ranked ones. Gaps are fine, only the order matters. |
| `pick_no` | integer | Numbers the active movies `1..N` with no gaps (`NULL` when inactive), best known first: by `fame_rank`, then by id. The Worker picks a random number in `1..N`, so this must be renumbered after every change to which movies are active (see below). Ids stay as they are. |

The opening rounds of a solo run draw only from the best-known movies, by picking from a smaller
range of `pick_no`: rounds 1-4 from the top 400, rounds 5-10 from the top 1,600, and round 11 on
from the whole catalogue (`poolForRound` in `worker/src/game-logic.ts`). Duels follow the
same steps, squeezed into short duels: 3 rounds go top 400, top 1,600, anything; 5 rounds go
top 400 twice, top 1,600, then anything twice; 10 or more rounds go exactly like a solo run
(`duelPoolForRound`). Without `fame_rank` the order falls back to ids, so the game still works but the
opening rounds are no easier.

The real list is deliberately **not** in the repo, so the answers can't be read from GitHub. Build
it from any source you like, as long as it follows the format above. Write it as SQL batch files
in `worker/seed-sql/batch_001.sql`, `batch_002.sql`, ... (gitignored), each one an upsert that is
safe to re-run:

```sql
INSERT INTO movies (title, year, genres, fame_rank, is_active) VALUES
  ('the matrix', 1999, 'Action, Science Fiction', 12, 1),
  ('toy story', 1995, 'Animation, Comedy', 30, 1)
ON CONFLICT(title) DO UPDATE SET year = excluded.year, genres = excluded.genres,
  fame_rank = excluded.fame_rank, is_active = 1;
```

Apply the batch files with `npm run db:seed:local` or `npm run db:seed:remote` (from `worker/`).
Both renumber `pick_no` after loading. Any other tool that adds, retires or deletes movies must
run the same statement when it is done:

```sql
UPDATE movies SET pick_no = r.n
FROM (
  SELECT id, ROW_NUMBER() OVER (ORDER BY fame_rank IS NULL, fame_rank, id) AS n
  FROM movies WHERE is_active = 1
) AS r
WHERE movies.id = r.id;
```

Movies that are active but have no `pick_no` still get picked eventually, through a slow fallback
path, so a missed renumber makes picks slower and uneven rather than breaking the game.

`npm run db:setup:local` loads the small committed sample in `worker/seed-sample/sample.sql`
instead, which is enough to play locally. Keep about 500 rows per file to stay well within D1's
statement size limits.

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
