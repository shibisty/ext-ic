import { h, nextId } from '../dom';
import { TEXT_SIZES, type A11yPrefs, type TextSize } from '../../core/a11y';
import type { Translator } from '../../i18n';

type Flag = Exclude<keyof A11yPrefs, 'textSize'>;

const FLAGS: [Flag, 'a11yContrast' | 'a11yReduceMotion' | 'a11yFocusRing' | 'a11yLargeTargets' | 'a11yAnnounce'][] = [
  ['contrast', 'a11yContrast'],
  ['reduceMotion', 'a11yReduceMotion'],
  ['focusRing', 'a11yFocusRing'],
  ['largeTargets', 'a11yLargeTargets'],
  ['announce', 'a11yAnnounce'],
];

/**
 * The accessibility form shared by the welcome dialog and Settings:
 * text size as a radio group, every switch with a described hint.
 * Changes apply immediately through onChange.
 */
export function renderA11yFields(prefs: A11yPrefs, t: Translator, onChange: (next: A11yPrefs) => void): HTMLElement {
  const current: A11yPrefs = { ...prefs };
  const group = nextId('ts');
  const legend = h('legend', { className: 'a11y-legend', textContent: t('a11yTextSize') });
  const sizes = h('div', { className: 'segmented' },
    ...TEXT_SIZES.map((size) => {
      const input = h('input', { type: 'radio', name: group, value: String(size), checked: current.textSize === size });
      input.dataset.a11y = 'textSize';
      input.addEventListener('change', () => {
        if (!input.checked) return;
        current.textSize = size as TextSize;
        onChange({ ...current });
      });
      return h('label', { className: 'segmented__item' }, input, h('span', { textContent: `${Math.round(size * 100)}%` }));
    }));
  const sizeSet = h('fieldset', { className: 'a11y-fieldset' }, legend, sizes);

  const switches = FLAGS.map(([key, label]) => {
    const hintId = nextId('hint');
    const input = h('input', { type: 'checkbox', checked: current[key], name: `a11y-${key}` });
    input.dataset.a11y = key;
    input.setAttribute('aria-describedby', hintId);
    input.addEventListener('change', () => {
      current[key] = input.checked;
      onChange({ ...current });
    });
    return h('div', { className: 'a11y-switch' },
      h('label', { className: 'settings-checkbox' }, input, t(label)),
      h('div', { className: 'settings-hint', id: hintId, textContent: t(`${label}Hint` as Parameters<Translator>[0]) }));
  });

  return h('div', { className: 'a11y-fields' }, sizeSet, ...switches);
}
