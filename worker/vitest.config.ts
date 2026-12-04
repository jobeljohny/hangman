import path from 'node:path';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, 'migrations'));
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.toml' },
        miniflare: {
          bindings: {
            GAME_SECRET: 'test-secret-do-not-use-in-prod',
            FIREBASE_PROJECT_ID: 'test-project',
            TEST_MIGRATIONS: migrations,
          },
        },
      }),
    ],
    // Mirrors the `paths` alias in tsconfig.json.
    resolve: { alias: { '@hangman/shared': path.join(import.meta.dirname, '../shared/src/index.ts') } },
    test: { setupFiles: ['./test/apply-migrations.ts'] },
  };
});
