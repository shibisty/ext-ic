/**
 * Theme + accessibility on <html>. A copy is mirrored in localStorage so the
 * next page load can apply it synchronously, before chrome.storage answers,
 * and the popup never flashes at the wrong size or contrast.
 */
import { applyA11y, parseA11y, defaultA11y, type A11yPrefs } from '../core/a11y';
import type { Theme } from '../core/settings';

const MIRROR_KEY = 'ic.appearance';

export interface Appearance { theme: Theme; a11y: A11yPrefs }

export function resolveTheme(theme: Theme, win: Window): 'light' | 'dark' {
  if (theme !== 'system') return theme;
  try { return win.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch { return 'light'; }
}

export function applyAppearance(doc: Document, a: Appearance): void {
  const root = doc.documentElement;
  root.setAttribute('data-theme', resolveTheme(a.theme, doc.defaultView!));
  applyA11y(root, a.a11y);
  try { localStorage.setItem(MIRROR_KEY, JSON.stringify(a)); } catch { /* storage blocked */ }
}

/** Synchronous best-effort apply from the mirror; returns false when there is none. */
export function applyMirroredAppearance(doc: Document): boolean {
  let raw: string | null = null;
  try { raw = localStorage.getItem(MIRROR_KEY); } catch { return false; }
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as Partial<Appearance>;
    const theme: Theme = parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : 'system';
    applyAppearance(doc, { theme, a11y: parseA11y(parsed.a11y, defaultA11y()) });
    return true;
  } catch {
    return false;
  }
}
