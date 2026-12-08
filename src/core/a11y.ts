/**
 * Accessibility preferences. Applied as data-* attributes on <html>
 * (see app.css) so every view — popup, side panel, tab — looks the same.
 */
export const TEXT_SIZES = [1, 1.15, 1.3, 1.5] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export interface A11yPrefs {
  textSize: TextSize;
  contrast: boolean;
  reduceMotion: boolean;
  focusRing: boolean;
  largeTargets: boolean;
  announce: boolean;
}

/** What the OS reports; used once to pick sensible defaults. */
export interface SystemPrefs {
  reducedMotion?: boolean;
  moreContrast?: boolean;
}

export function defaultA11y(sys: SystemPrefs = {}): A11yPrefs {
  return {
    textSize: 1,
    contrast: !!sys.moreContrast,
    reduceMotion: !!sys.reducedMotion,
    focusRing: false,
    largeTargets: false,
    announce: true,
  };
}

export function isTextSize(v: unknown): v is TextSize {
  return (TEXT_SIZES as readonly unknown[]).includes(v);
}

export function parseA11y(raw: unknown, fallback: A11yPrefs): A11yPrefs {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const r = raw as Record<string, unknown>;
  const bool = (k: keyof A11yPrefs) => (typeof r[k] === 'boolean' ? (r[k] as boolean) : (fallback[k] as boolean));
  const size = Number(r.textSize);
  return {
    textSize: isTextSize(size) ? size : fallback.textSize,
    contrast: bool('contrast'),
    reduceMotion: bool('reduceMotion'),
    focusRing: bool('focusRing'),
    largeTargets: bool('largeTargets'),
    announce: bool('announce'),
  };
}

/** The attributes app.css keys off. */
export function a11yAttributes(p: A11yPrefs): Record<string, string> {
  return {
    'data-text-size': String(p.textSize),
    'data-contrast': p.contrast ? 'high' : 'normal',
    'data-motion': p.reduceMotion ? 'reduce' : 'normal',
    'data-focus': p.focusRing ? 'always' : 'auto',
    'data-targets': p.largeTargets ? 'large' : 'normal',
  };
}

export function applyA11y(root: HTMLElement, p: A11yPrefs): void {
  for (const [k, v] of Object.entries(a11yAttributes(p))) root.setAttribute(k, v);
  root.style.setProperty('--fs', String(p.textSize));
}

/* ------------------------------------------------------------ onboarding */

export type TourState = 'pending' | 'done';

/** First-run state. Missing in storage (e.g. after an update) = already onboarded. */
export interface Onboarding {
  welcomed: boolean;
  tour: TourState;
}

export const ONBOARDED: Readonly<Onboarding> = Object.freeze({ welcomed: true, tour: 'done' });
export const FRESH_INSTALL: Readonly<Onboarding> = Object.freeze({ welcomed: false, tour: 'pending' });

export function parseOnboarding(raw: unknown): Onboarding {
  if (!raw || typeof raw !== 'object') return { ...ONBOARDED };
  const r = raw as Record<string, unknown>;
  return {
    welcomed: r.welcomed !== false,
    tour: r.tour === 'pending' ? 'pending' : 'done',
  };
}
