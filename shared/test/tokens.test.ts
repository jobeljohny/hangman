import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PALETTES, type ColorScheme } from '../src';

// The web's tokens are the source of truth; this keeps the native palette in step with them.
const scss = readFileSync(fileURLToPath(new URL('../../Frontend/src/styles/_tokens.scss', import.meta.url)), 'utf8');

/** Custom properties declared in the block that starts with `selector`, camelCased. */
function block(selector: string): Record<string, string> {
  const start = scss.indexOf(selector);
  if (start < 0) throw new Error(`selector not found: ${selector}`);
  const body = scss.slice(scss.indexOf('{', start) + 1, scss.indexOf('}', start));
  const vars: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/--([a-z-]+):\s*([^;]+);/g)) {
    vars[name!.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value!.trim();
  }
  return vars;
}

const SELECTORS: Record<ColorScheme, string> = {
  dark: ":root[data-theme='dark'] {",
  light: ":root[data-theme='light'] {",
};

describe('PALETTES', () => {
  for (const scheme of ['dark', 'light'] as const) {
    it(`matches the ${scheme} theme in _tokens.scss`, () => {
      const web = block(SELECTORS[scheme]);
      for (const [key, value] of Object.entries(PALETTES[scheme])) {
        expect(web[key], `${scheme}.${key}`).toBe(value);
      }
    });
  }
});
