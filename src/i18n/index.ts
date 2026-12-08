/**
 * UI strings. English is bundled (it is also the fallback for anything
 * missing); every other language is a separate chunk loaded on demand, so
 * the popup only parses the dictionary it shows.
 */
import { en, type MessageKey, type Messages } from './locales/en';
import { LANGS, type Lang } from './languages';

export type { MessageKey, Messages };
export {
  LANGS, LANG_NAMES, RTL_LANGS, isRtl, resolveLang, matchLang, isLang, isLangPref, type Lang, type LangPref,
} from './languages';

export type Params = Record<string, string | number>;
export type Translator = (key: MessageKey, params?: Params) => string;

/** One lazy loader per locales/<lang>.ts (Vite turns each into its own chunk). */
const loaders = import.meta.glob<Record<string, Messages>>(['./locales/*.ts', '!./locales/en.ts']);

const loaded = new Map<Lang, Messages>([['en', en]]);

function loaderFor(lang: Lang): (() => Promise<Record<string, Messages>>) | undefined {
  return loaders[`./locales/${lang}.ts`];
}

/** Makes `lang` available to t(); resolves to false if it could not be loaded (English is used). */
export async function ensureLang(lang: Lang): Promise<boolean> {
  if (loaded.has(lang)) return true;
  const load = loaderFor(lang);
  if (!load) return false;
  try {
    const mod = await load();
    const dict = Object.values(mod).find((v) => v && typeof v === 'object');
    if (!dict) return false;
    loaded.set(lang, dict);
    return true;
  } catch {
    return false;
  }
}

/** Loads a dictionary and returns it (tests, tooling). */
export async function loadDictionary(lang: Lang): Promise<Messages> {
  await ensureLang(lang);
  return loaded.get(lang) ?? en;
}

/** Every shipped language has a dictionary file (checked by tests). */
export function hasDictionary(lang: Lang): boolean {
  return lang === 'en' || !!loaderFor(lang);
}

export function shippedLangs(): readonly Lang[] {
  return LANGS;
}

export function format(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

/** Synchronous lookup; call ensureLang(lang) first, otherwise English is used. */
export function t(lang: Lang, key: MessageKey, params?: Params): string {
  const dict = loaded.get(lang) ?? en;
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
