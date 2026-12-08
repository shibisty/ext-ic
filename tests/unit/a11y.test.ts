import { beforeEach, describe, expect, it } from 'vitest';
import { a11yAttributes, applyA11y, defaultA11y, parseA11y, parseOnboarding } from '../../src/core/a11y';
import { applyAppearance, applyMirroredAppearance } from '../../src/ui/appearance';

describe('a11y prefs', () => {
  it('defaults: announce on, the rest off unless the OS asks', () => {
    expect(defaultA11y()).toEqual({ textSize: 1, contrast: false, reduceMotion: false, focusRing: false, largeTargets: false, announce: true });
    expect(defaultA11y({ moreContrast: true, reducedMotion: true })).toMatchObject({ contrast: true, reduceMotion: true });
  });

  it('parse keeps valid fields and falls back for the rest', () => {
    const base = defaultA11y();
    expect(parseA11y({ textSize: 1.3, contrast: true, focusRing: 'yes', bogus: 1 }, base)).toEqual({ ...base, textSize: 1.3, contrast: true });
    expect(parseA11y({ textSize: 2 }, base).textSize).toBe(1);
    expect(parseA11y(null, base)).toEqual(base);
  });

  it('maps to <html> attributes and the --fs variable', () => {
    const p = { ...defaultA11y(), textSize: 1.5 as const, contrast: true, reduceMotion: true, focusRing: true, largeTargets: true };
    expect(a11yAttributes(p)).toEqual({
      'data-text-size': '1.5', 'data-contrast': 'high', 'data-motion': 'reduce', 'data-focus': 'always', 'data-targets': 'large',
    });
    applyA11y(document.documentElement, p);
    expect(document.documentElement.style.getPropertyValue('--fs')).toBe('1.5');
  });

  it('onboarding: anything but an explicit pending state counts as done', () => {
    expect(parseOnboarding(undefined)).toEqual({ welcomed: true, tour: 'done' });
    expect(parseOnboarding({ welcomed: false })).toEqual({ welcomed: false, tour: 'done' });
    expect(parseOnboarding({ welcomed: false, tour: 'pending' })).toEqual({ welcomed: false, tour: 'pending' });
  });
});

describe('appearance mirror', () => {
  beforeEach(() => {
    localStorage.clear();
    for (const a of Array.from(document.documentElement.attributes)) if (a.name.startsWith('data-')) document.documentElement.removeAttribute(a.name);
  });

  it('nothing mirrored yet → no-op', () => {
    expect(applyMirroredAppearance(document)).toBe(false);
  });

  it('the next page load re-applies theme and accessibility synchronously', () => {
    applyAppearance(document, { theme: 'dark', a11y: { ...defaultA11y(), textSize: 1.15, contrast: true } });
    for (const a of Array.from(document.documentElement.attributes)) if (a.name.startsWith('data-')) document.documentElement.removeAttribute(a.name);
    expect(applyMirroredAppearance(document)).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.contrast).toBe('high');
    expect(document.documentElement.dataset.textSize).toBe('1.15');
  });

  it('a corrupt mirror is ignored', () => {
    localStorage.setItem('ic.appearance', '{oops');
    expect(applyMirroredAppearance(document)).toBe(false);
  });
});
