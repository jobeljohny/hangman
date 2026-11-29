import { applyD1Migrations, env } from 'cloudflare:test';

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

// Small deterministic catalogue for tests.
export const TEST_TITLES = ['jaws', 'heat', 'alien', 'rocky', 'se7en', 'big fish', 'up in the air', 'frozen'];
await env.DB.batch(
  TEST_TITLES.map((t) => env.DB.prepare('INSERT OR IGNORE INTO movies (title, difficulty) VALUES (?, 1)').bind(t)),
);
