# Google Play listing and App content answers

Answers for the Play Console forms, matching what the app does and what the
[privacy policy](https://hangmanonline.in/privacy) says. Update this file (and the policy) when the app starts
collecting something new, e.g. if Analytics or Crashlytics is added. Release mechanics are in
[RELEASE.md](RELEASE.md).

## App details

| Field | Value |
| --- | --- |
| Package | `in.hangmanonline.app` (the `.dev` package is never uploaded) |
| App name (≤ 30) | **Hangman Online: Movie Game** (store title only; the on-device name stays *Hangman Online*, set in `app.config.ts`) |
| App or game | Game, category **Word** (tags: Word, Trivia, Puzzle) |
| Keywords to keep in the text | movie game, guess the movie, hangman, word game, movie quiz, film trivia |
| Free or paid | Free. No ads, no in-app purchases |
| Contact email | `SITE_INFO.contactEmail` in `shared/src/content/site.ts` |
| Website | https://hangmanonline.in |
| Privacy policy | https://hangmanonline.in/privacy |

**Short description (≤ 80):**

> Guess the movie title letter by letter in this fast hangman movie game.

**Full description (≤ 4000):**

> Hangman Online is a hangman movie game: the classic word game where every puzzle is a film title.
>
> Guess the movie before it's too late. A random movie title is hidden behind blanks; tap letters to reveal it
> before the gallows is complete or the 60-second clock runs out. Solve it and the next round begins. Faster
> guesses and later rounds score more, so how long a streak can you build?
>
> A MOVIE QUIZ FOR FILM FANS
> Thousands of movie titles, from all-time classics to recent releases. If you love film trivia, word games or
> classic hangman, this one is for you.
>
> FEATURES
> • Guess the movie letter by letter: six lives and 60 seconds per round
> • Streak scoring: faster solves and later rounds are worth more
> • Global leaderboard: sign in with Google and compete with movie fans worldwide
> • Stats: games played, win rate, best streak and your global rank
> • Achievements and titles to unlock as you improve
> • One account with the website, hangmanonline.in
> • Dark and light themes, sound effects and haptics (switch them off anytime)
> • Optional daily reminder
>
> Free, with no ads. Play as a guest straight away, no account needed.

## Graphics

| Asset | Spec | Source |
| --- | --- | --- |
| App icon | 512 × 512 PNG | `assets/store/play-icon.png` (rendered by `scripts/generate-icons.mjs`) |
| Feature graphic | 1024 × 500 PNG/JPEG, required | still to make: dark background `#0d0d10`, the orange mark, "HANGMAN ONLINE" in Bebas Neue |
| Phone screenshots | 2–8, 9:16, 1080 × 1920 or larger recommended | `assets/store/screenshots/` |

## App content

**Privacy policy:** https://hangmanonline.in/privacy

**Ads:** No.

**App access:** "All functionality is available without special access". Everything except saving progress works as
a guest; signing in only needs any Google account, so reviewers need no credentials.

**Content rating** (IARC questionnaire): category *Game*. No violence (the hangman is a stick-figure drawing), no
sexual content, language, drugs, gambling or horror. No user communication: the only player-visible user content is
the leaderboard username, and there's no chat or messaging. No location sharing, no digital purchases. Expected
result: Everyone / PEGI 3 or similar.

**Target audience:** 13–15, 16–17, 18+. Not under 13 (the policy says the service isn't directed at children, and
picking an under-13 group brings in the Families policy). "Appeals to children?": No.

**News app:** No. **Government app:** No. **Financial features:** None. **Health:** None.

**Account deletion:**
- In the app: Settings → Account → Delete account.
- On the web, without the app: https://hangmanonline.in/delete-account
- Deleted: profile, stats, achievements, game state and the Firebase account. Nothing is kept.

## Data safety

- Does the app collect or share user data? **Yes, collects. Shares: No.** Firebase (Google) and Cloudflare are
  service providers processing for us, which Play doesn't count as sharing.
- Encrypted in transit: **Yes** (HTTPS only).
- Users can request deletion: **Yes** (in-app and the URL above).
- Collection is **optional** for every type below: guests play without an account, and the data is collected only
  on sign-in.

| Category → type | Collected | Purpose | Notes |
| --- | --- | --- | --- |
| Personal info → Name | Yes | App functionality, Account management | First/last name prefilled from Google, editable. Never shown publicly |
| Personal info → Email address | Yes | Account management | From Google sign-in (Firebase Authentication) |
| Personal info → User IDs | Yes | App functionality, Account management | Firebase uid; the chosen username is public on the leaderboard |
| App activity → Other actions | Yes | App functionality | Gameplay: scores, rounds, streaks, achievements, game in progress |

Not collected: location, contacts, photos/videos, audio, files, calendar, messages, health, financial info, web
browsing, installed apps, device IDs, crash logs and diagnostics (no Analytics or Crashlytics in the app).

## Permissions in the release build

INTERNET, ACCESS_NETWORK_STATE, ACCESS_WIFI_STATE (offline detection), VIBRATE (haptics), WAKE_LOCK,
POST_NOTIFICATIONS and RECEIVE_BOOT_COMPLETED (optional daily reminder; notification permission asked only when the
reminder is switched on), MODIFY_AUDIO_SETTINGS (sound effects), plus Google Play services internals. None needs a
permission declaration form. Unused permissions are removed in the prod build (`BLOCKED_PERMISSIONS` in
`app.config.ts`).

## Before each submission

- `version.json` bumped (`npm run release` does it) and committed after the release.
- Release notes in `release-notes.txt` (≤ 500 characters).
- Release build tested: sign-in, a full game, every tab, the reminder.
- If what the app collects changed: update this file, the Data safety form and the privacy policy together.
