import { en, type MessageKey, type Messages } from './locales/en';
import { ru } from './locales/ru';
import { uk } from './locales/uk';
import { de } from './locales/de';
import { fr } from './locales/fr';
import { es } from './locales/es';
import { it } from './locales/it';
import { pl } from './locales/pl';
import { ptBR } from './locales/pt-BR';
import { tr } from './locales/tr';
import { ja } from './locales/ja';
import { zhCN } from './locales/zh-CN';
import type { Lang } from './languages';

export type { MessageKey, Messages };
export { LANGS, LANG_NAMES, resolveLang, matchLang, isLang, isLangPref, type Lang, type LangPref } from './languages';

export type Params = Record<string, string | number>;
export type Translator = (key: MessageKey, params?: Params) => string;

export const DICTIONARIES: Readonly<Record<Lang, Messages>> = {
  en, ru, uk, de, fr, es, it, pl, 'pt-BR': ptBR, tr, ja, 'zh-CN': zhCN,
};

export function format(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

export function t(lang: Lang, key: MessageKey, params?: Params): string {
  const dict = DICTIONARIES[lang] ?? en;
  return format(dict[key] ?? en[key] ?? key, params);
}

export function translator(lang: Lang): Translator {
  return (key, params) => t(lang, key, params);
}

/** Fills [data-i18n], [data-i18n-title] (also aria-label) and [data-i18n-placeholder]. */
export function applyStaticI18n(root: ParentNode, lang: Lang): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(lang, el.dataset.i18n as MessageKey);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const text = t(lang, el.dataset.i18nTitle as MessageKey);
    el.title = text;
    el.setAttribute('aria-label', text);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(lang, el.dataset.i18nPlaceholder as MessageKey));
  });
}
