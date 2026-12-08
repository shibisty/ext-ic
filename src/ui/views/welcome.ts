import { h, field, select, nextId } from '../dom';
import { openModal, type Modal } from './modal';
import { renderA11yFields } from './a11y-fields';
import { languageOptions } from './settings-page';
import type { ViewContext } from '../context';
import type { LangPref } from '../../i18n';
import type { Theme } from '../../core/settings';

export interface WelcomeHandle {
  modal: Modal;
  /** Rebuilds the text after a language change, keeping focus on the same control. */
  rerender(): void;
}

/**
 * First-run dialog: language, theme and accessibility come first, so the
 * rest of the UI (and the tour) already looks the way the user needs.
 */
export function openWelcome(ctx: ViewContext, actions: { onTour: () => void; onClose: () => void }): WelcomeHandle {
  let chosenTour = false;
  const m = openModal(ctx.t('welcomeTitle'), {
    extraClass: 'welcome-modal',
    dismissOnBackdrop: false,
    onClose: () => {
      actions.onClose();
      if (chosenTour) actions.onTour();
    },
  });
  const body = h('div', { className: 'welcome__body' });
  m.modal.appendChild(body);

  const render = () => {
    const { t, s } = ctx;
    const focusedKey = (document.activeElement as HTMLElement | null)?.dataset?.welcome;
    m.title.textContent = t('welcomeTitle');
    const intro = h('p', { className: 'welcome__intro', id: nextId('wi'), textContent: t('welcomeText') });
    m.modal.setAttribute('aria-describedby', intro.id);

    const lang = select(languageOptions(ctx), s.lang, (v) => ctx.updateSettings({ lang: v as LangPref }));
    lang.dataset.welcome = 'lang';
    const theme = select([['system', t('themeSystem')], ['light', t('themeLight')], ['dark', t('themeDark')]], s.theme,
      (v) => ctx.updateSettings({ theme: v as Theme }));
    theme.dataset.welcome = 'theme';

    const skip = h('button', { className: 'btn btn-ghost', type: 'button', textContent: t('skipTour'), on: { click: () => m.close() } });
    skip.dataset.welcome = 'skip';
    const tour = h('button', {
      className: 'btn btn-primary', type: 'button', textContent: t('startTour'),
      on: { click: () => { chosenTour = true; m.close(); } },
    });
    tour.dataset.welcome = 'tour';

    body.replaceChildren(
      intro,
      h('p', { className: 'welcome__privacy', textContent: `🔒 ${t('welcomePrivacy')}` }),
      h('div', { className: 'controls-grid controls-grid--stack' }, field(t('language'), lang), field(t('theme'), theme)),
      h('h3', { className: 'settings-section__title', textContent: t('a11ySection') }),
      renderA11yFields(s.a11y, t, (a11y) => ctx.updateSettings({ a11y })),
      h('div', { className: 'crop-actions' }, skip, tour),
    );
    const again = focusedKey ? body.querySelector<HTMLElement>(`[data-welcome="${focusedKey}"]`) : null;
    (again ?? tour).focus();
  };

  render();
  return { modal: m, rerender: render };
}
