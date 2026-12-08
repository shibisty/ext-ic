import { afterEach, describe, expect, it } from 'vitest';
import { change, file, mountApp } from '../helpers/app-harness';
import { closeTopModal } from '../../src/ui/views/modal';
import { LANGS, loadDictionary } from '../../src/i18n';

const FRESH = { onboarding: { welcomed: false, tour: 'pending' as const } };
const html = () => document.documentElement;

afterEach(() => {
  // Esc ends a running tour properly (it also removes its key listener).
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  while (closeTopModal());
});

describe('first run', () => {
  it('opens the welcome dialog only for a fresh install', async () => {
    await mountApp({ settings: FRESH });
    const dlg = document.querySelector<HTMLElement>('.welcome-modal')!;
    expect(dlg.getAttribute('role')).toBe('dialog');
    expect(document.getElementById(dlg.getAttribute('aria-labelledby')!)!.textContent).toBe('Welcome to Image Converter');
    while (closeTopModal());
    await mountApp(); // onboarded user
    expect(document.querySelector('.welcome-modal')).toBeNull();
  });

  it('accessibility choices apply at once and are saved', async () => {
    const h = await mountApp({ settings: FRESH });
    h.$<HTMLInputElement>('.welcome-modal input[data-a11y="textSize"][value="1.3"]').click();
    h.$<HTMLInputElement>('.welcome-modal input[data-a11y="contrast"]').click();
    h.$<HTMLInputElement>('.welcome-modal input[data-a11y="reduceMotion"]').click();
    expect(html().dataset.textSize).toBe('1.3');
    expect(html().dataset.contrast).toBe('high');
    expect(html().dataset.motion).toBe('reduce');
    expect(h.settings.current.a11y).toMatchObject({ textSize: 1.3, contrast: true, reduceMotion: true });
    // every switch has its hint wired as a description
    for (const input of h.$$<HTMLInputElement>('.welcome-modal input[type="checkbox"]')) {
      expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBeTruthy();
    }
  });

  it('switching the language re-renders the dialog and keeps focus on the select', async () => {
    const h = await mountApp({ settings: FRESH });
    const sel = h.$<HTMLSelectElement>('.welcome-modal [data-welcome="lang"]');
    sel.focus();
    change(sel, 'uk');
    await h.flush();
    expect(h.$('.welcome-modal h2').textContent).toBe('Ласкаво просимо до Конвертера зображень');
    expect(html().lang).toBe('uk');
    expect((document.activeElement as HTMLElement).dataset.welcome).toBe('lang');
    expect(h.$('#btn-convert-all').textContent).toBe('Конвертувати все');
  });

  it('"Skip the tour" finishes onboarding without a tour', async () => {
    const h = await mountApp({ settings: FRESH });
    h.$('[data-welcome="skip"]').click();
    await h.flush();
    expect(document.querySelector('.welcome-modal')).toBeNull();
    expect(document.querySelector('.tour')).toBeNull();
    expect(h.settings.current.onboarding).toEqual({ welcomed: true, tour: 'done' });
  });

  it('Esc counts as skip', async () => {
    const h = await mountApp({ settings: FRESH });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await h.flush();
    expect(h.settings.current.onboarding.welcomed).toBe(true);
  });

  it('"Take the tour" walks the popup steps and marks it done', async () => {
    const h = await mountApp({ settings: FRESH });
    h.$('[data-welcome="tour"]').click();
    await h.flush();
    const tour = h.app.tour!;
    expect(tour.stepIds).toEqual(['add', 'format', 'profile', 'convert', 'queue', 'tabs', 'panels', 'settings', 'engine', 'help']);
    expect(h.settings.current.onboarding).toEqual({ welcomed: true, tour: 'pending' });
    for (let i = 0; i < tour.stepIds.length; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.querySelector('.tour')).toBeNull();
    expect(h.settings.current.onboarding).toEqual({ welcomed: true, tour: 'done' });
  });

  it('in tab view the "keep it open" step is skipped (no tab/side-panel buttons there)', async () => {
    const h = await mountApp({ view: 'tab' });
    h.$('#btn-tour').click();
    expect(h.app.tour!.stepIds).not.toContain('panels');
    expect(h.app.tour!.stepIds).toHaveLength(9);
  });

  it('the ? button and Settings both start the tour; settings close first', async () => {
    const h = await mountApp();
    h.$('#btn-settings').click();
    h.$('[data-role="settings-tour"]').click();
    expect(h.$('#settings-page').classList.contains('is-open')).toBe(false);
    expect(document.querySelector('.tour__card')).toBeTruthy();
  });
});

describe('accessibility in Settings', () => {
  it('section, reset to OS defaults, focus moves into and back out of the page', async () => {
    const h = await mountApp({ deps: { systemPrefs: { reducedMotion: true } } });
    const gear = h.$('#btn-settings');
    gear.focus();
    gear.click();
    expect(document.activeElement).toBe(h.$('#btn-settings-back'));
    expect(h.$<HTMLElement>('.app-body').inert).toBe(true);
    expect(h.$$('#settings-page h2').map((e) => e.textContent)).toContain('Accessibility');
    h.$<HTMLInputElement>('#settings-page input[data-a11y="largeTargets"]').click();
    expect(html().dataset.targets).toBe('large');
    h.$('[data-role="a11y-reset"]').click();
    expect(h.settings.current.a11y).toMatchObject({ largeTargets: false, reduceMotion: true });
    h.$('#btn-settings-back').click();
    expect(document.activeElement).toBe(gear);
    expect(h.$<HTMLElement>('.app-body').inert).toBe(false);
  });

  it('language list: automatic + 53 languages by their own names', async () => {
    const h = await mountApp();
    h.$('#btn-settings').click();
    const opts = h.$$<HTMLOptionElement>('select[name="lang"] option');
    expect(opts.map((o) => o.value)).toEqual(['auto', ...LANGS]);
    expect(opts).toHaveLength(54);
    expect(opts.find((o) => o.value === 'ja')!.textContent).toBe('日本語');
    expect(opts.find((o) => o.value === 'ja')!.lang).toBe('ja');
  });

  it('"auto" follows the browser language', async () => {
    const h = await mountApp({ deps: { navigatorLanguages: ['es-MX'] } });
    expect(h.app.lang).toBe('es-419');
    const es419 = await loadDictionary('es-419');
    expect(h.$('#btn-add-files').textContent).toContain(es419.addFiles);
    expect(h.$('#btn-settings').getAttribute('aria-label')).toBe(es419.settings);
    expect(document.documentElement.lang).toBe('es-419');
  });

  it('screen reader announcements (and silence when turned off)', async () => {
    const h = await mountApp();
    h.app.addFiles([file('a.png'), file('b.png')]);
    await new Promise((r) => setTimeout(r, 60));
    expect(h.app.announcer.text).toBe('Images added: 2');
    await h.app.runQueue();
    await new Promise((r) => setTimeout(r, 60));
    expect(h.app.announcer.text).toBe('Finished. Converted: 2. Errors: 0.');
    h.app.updateSettings({ a11y: { ...h.app.s.a11y, announce: false } });
    h.app.addFiles([file('c.png')]);
    await new Promise((r) => setTimeout(r, 60));
    expect(h.app.announcer.text).toBe('Finished. Converted: 2. Errors: 0.');
  });

  it('tabs follow the WAI-ARIA pattern', async () => {
    const h = await mountApp();
    const tabs = h.$$<HTMLButtonElement>('#tabbar [role="tab"]');
    expect(h.$('#tabbar').getAttribute('role')).toBe('tablist');
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    tabs[0]!.focus();
    tabs[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(h.app.activeTab).toBe('log');
    expect(document.activeElement).toBe(tabs[2]);
    expect(tabs[2]!.tabIndex).toBe(0);
    expect(h.$('#panel-log').getAttribute('aria-labelledby')).toBe('tab-log');
  });

  it('labels are tied to their controls', async () => {
    const h = await mountApp();
    h.app.addFiles([file('a.png')]);
    h.$<HTMLButtonElement>('.queue-item__actions button[title="Settings for this image"]').click();
    for (const sel of h.$$<HTMLSelectElement>('.queue-item-panel select')) {
      expect(document.querySelector(`label[for="${sel.id}"]`), sel.dataset.role ?? sel.id).toBeTruthy();
    }
  });
});

describe('right-to-left languages', () => {
  afterEach(() => { document.documentElement.dir = ''; });

  it.each(['ar', 'fa', 'he'] as const)('%s switches the page to dir=rtl and back', async (lang) => {
    const h = await mountApp({ settings: { lang } });
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe(lang);
    h.app.updateSettings({ lang: 'de' });
    await h.flush();
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('tabs: ← moves forward in RTL', async () => {
    const h = await mountApp({ settings: { lang: 'ar' } });
    const tabs = h.$$<HTMLButtonElement>('#tabbar [role="tab"]');
    tabs[0]!.focus();
    tabs[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(h.app.activeTab).toBe('presets');
  });

  it('the collapsed-row marker points to where the text starts', async () => {
    const h = await mountApp({ settings: { lang: 'he' } });
    h.app.addFiles([file('a.png')]);
    expect(h.$$('.queue-item__actions button').map((b) => b.textContent)).toContain('◂');
  });
});
