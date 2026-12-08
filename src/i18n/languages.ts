/** Supported UI languages, their native names and how "auto" is resolved. */
export const LANGS = ['en', 'ru', 'uk', 'de', 'fr', 'es', 'it', 'pl', 'pt-BR', 'tr', 'ja', 'zh-CN'] as const;

export type Lang = (typeof LANGS)[number];
export type LangPref = Lang | 'auto';

export const LANG_NAMES: Readonly<Record<Lang, string>> = {
  en: 'English',
  ru: 'Русский',
  uk: 'Українська',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  pl: 'Polski',
  'pt-BR': 'Português (Brasil)',
  tr: 'Türkçe',
  ja: '日本語',
  'zh-CN': '简体中文',
};

/** Base-language fallbacks for locales we don't ship as such. */
const ALIASES: Readonly<Record<string, Lang>> = {
  pt: 'pt-BR',
  zh: 'zh-CN',
  be: 'ru',
};

export function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && (LANGS as readonly string[]).includes(v);
}

export function isLangPref(v: unknown): v is LangPref {
  return v === 'auto' || isLang(v);
}

/** Maps a BCP 47 tag (navigator.language) onto a shipped language. */
export function matchLang(tag: string | undefined | null): Lang {
  if (!tag) return 'en';
  const norm = tag.replace('_', '-');
  const exact = LANGS.find((l) => l.toLowerCase() === norm.toLowerCase());
  if (exact) return exact;
  const base = norm.split('-')[0]!.toLowerCase();
  if (isLang(base)) return base;
  return ALIASES[base] ?? 'en';
}

export function resolveLang(pref: LangPref, navigatorLanguages: readonly string[] | string | undefined): Lang {
  if (pref !== 'auto') return pref;
  const list = typeof navigatorLanguages === 'string' ? [navigatorLanguages] : navigatorLanguages ?? [];
  for (const tag of list) {
    const m = matchLang(tag);
    if (m !== 'en' || /^en\b/i.test(tag)) return m;
  }
  return 'en';
}
