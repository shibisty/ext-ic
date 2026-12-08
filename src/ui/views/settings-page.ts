import { h, field, select, type SelectOption } from '../dom';
import { renderA11yFields } from './a11y-fields';
import { defaultA11y } from '../../core/a11y';
import { LANGS, LANG_NAMES, type LangPref } from '../../i18n';
import { optimFormatKey } from '../../core/optim';
import { sanitizeFolder } from '../../core/filenames';
import { renderOptimFields } from './optim-fields';
import { renderResizeFields } from './resize-fields';
import { qualityOptions } from './queue';
import type { ViewContext } from '../context';
import type { Theme, ResizeMode } from '../../core/settings';

/** "Automatic" + every language under its own name (never translated). */
export function languageOptions(ctx: ViewContext): SelectOption[] {
  return [['auto', ctx.t('langAuto')], ...LANGS.map((l): SelectOption => [l, LANG_NAMES[l]])];
}

/** Marks each language option with its own lang= so screen readers pronounce it right. */
function tagOptionLanguages(sel: HTMLSelectElement): void {
  for (const o of Array.from(sel.options)) if (o.value !== 'auto') o.lang = o.value;
}

function section(title: string, ...children: (Node | false)[]): HTMLElement {
  return h('section', { className: 'settings-section' }, h('h2', { className: 'settings-section__title', textContent: title }), ...children);
}

function checkbox(label: string, checked: boolean, onChange: (v: boolean) => void, name: string): HTMLElement {
  const input = h('input', { type: 'checkbox', checked, name, on: { change: () => onChange(input.checked) } });
  return h('label', { className: 'settings-checkbox' }, input, label);
}

export function renderSettingsPage(body: HTMLElement, ctx: ViewContext): void {
  const { t, s } = ctx;
  body.replaceChildren();

  const lang = select(languageOptions(ctx), s.lang, (v) => ctx.updateSettings({ lang: v as LangPref }));
  lang.name = 'lang';
  tagOptionLanguages(lang);
  const theme = select([['system', t('themeSystem')], ['light', t('themeLight')], ['dark', t('themeDark')]], s.theme,
    (v) => ctx.updateSettings({ theme: v as Theme }));
  theme.name = 'theme';
  body.appendChild(section(t('generalSection'), h('div', { className: 'controls-grid controls-grid--stack' }, field(t('language'), lang), field(t('theme'), theme))));

  body.appendChild(section(t('a11ySection'),
    renderA11yFields(s.a11y, t, (a11y) => ctx.updateSettings({ a11y })),
    h('div', { className: 'settings-actions' },
      h('button', {
        className: 'btn btn-ghost', type: 'button', textContent: t('a11yReset'), dataset: { role: 'a11y-reset' },
        on: { click: () => { ctx.updateSettings({ a11y: defaultA11y(ctx.systemPrefs) }); renderSettingsPage(body, ctx); } },
      }),
      h('button', {
        className: 'btn btn-primary', type: 'button', textContent: t('startTour'), dataset: { role: 'settings-tour' },
        on: { click: () => ctx.startTour() },
      })),
  ));

  const folder = h('input', { type: 'text', name: 'saveFolder', placeholder: t('saveFolderPlaceholder'), value: s.saveFolder });
  folder.addEventListener('change', () => {
    const clean = sanitizeFolder(folder.value);
    folder.value = clean;
    ctx.updateSettings({ saveFolder: clean });
  });
  body.appendChild(section(t('saveSection'),
    field(t('saveFolder'), folder),
    h('div', { className: 'settings-hint', textContent: t('saveFolderHint') }),
    checkbox(t('askSaveLocation'), s.askSaveLocation, (v) => ctx.updateSettings({ askSaveLocation: v }), 'askSaveLocation'),
    checkbox(t('autoZip'), s.autoZip, (v) => ctx.updateSettings({ autoZip: v }), 'autoZip'),
  ));

  const quality = select(qualityOptions(ctx, s.quality, false), String(s.quality), (v) => ctx.updateSettings({ quality: Number(v) }));
  quality.name = 'quality';
  const resize = renderResizeFields({ mode: s.resize.mode, w: s.resize.w, h: s.resize.h }, t, false, (m) => {
    ctx.updateSettings({ resize: { mode: m.mode as ResizeMode, w: m.w, h: m.h } });
  });
  const conv = section(`${t('conversionSection')} — ${s.format.toUpperCase()}`,
    h('div', { className: 'controls-grid' }, field(t('quality'), quality), ...resize));
  const key = optimFormatKey(s.format);
  if (key) {
    renderOptimFields(conv, s.format, s.optim[key], t, (values) => {
      ctx.updateSettings({ optim: { ...s.optim, [key]: values } });
    }, ctx.hiddenOptimFields(s.format));
  }
  body.appendChild(conv);
}
