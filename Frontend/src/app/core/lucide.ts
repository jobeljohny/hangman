import type { LucideIconData } from '@lucide/angular';
import type { IconNode } from 'lucide';

/**
 * Icons are plain data from the `lucide` package, drawn by one component: `<svg [lucideIcon]="icons.Play">`
 * (LucideDynamicIcon from @lucide/angular).
 *
 * Don't import the per-icon components (`LucidePlay`, `svg[lucidePlay]`) from @lucide/angular: each one
 * is a compiled Angular component (~3 KB), and because the package is a single module, every icon used
 * anywhere ends up in the initial bundle. `lucide` ships one module per icon, so each icon's data
 * stays in the lazy chunk of the page that uses it.
 *
 * Keep `lucide` and `@lucide/angular` on the same version.
 */
export type AppIcon = LucideIconData;

/** Wraps `lucide` icon nodes, keyed by their export name, into data LucideDynamicIcon can draw. */
export function iconSet<const T extends Record<string, IconNode>>(nodes: T): { readonly [K in keyof T]: AppIcon } {
  const set: Record<string, AppIcon> = {};
  for (const [key, node] of Object.entries(nodes)) {
    set[key] = { name: toKebab(key), node: node as AppIcon['node'] };
  }
  return set as { readonly [K in keyof T]: AppIcon };
}

/** `ChartNoAxesColumn` -> `chart-no-axes-column`, `Gamepad2` -> `gamepad-2` (used for the `lucide-*` CSS class). */
const toKebab = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .toLowerCase();
