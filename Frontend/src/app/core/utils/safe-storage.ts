/** localStorage that never throws (private mode, blocked storage, SSR/tests). */
// Prerendering runs in Node, which has its own (experimental, warning-emitting) localStorage: never touch it there.
const hasWindow = typeof window !== 'undefined';

export const safeStorage = {
  get(key: string): string | null {
    try {
      return hasWindow ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      if (hasWindow) localStorage.setItem(key, value);
    } catch {
      /* preference simply won't persist */
    }
  },
};
