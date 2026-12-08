/**
 * Supported UI languages: the full Chrome Web Store locale list.
 * `en` is US English (the reference); `en_US` exists only as a store locale.
 */
export const LANGS = [
  'en', 'en-GB', 'am', 'ar', 'bg', 'bn', 'ca', 'cs', 'da', 'de', 'el', 'es', 'es-419', 'et', 'fa', 'fi', 'fil',
  'fr', 'gu', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'kn', 'ko', 'lt', 'lv', 'ml', 'mr', 'ms', 'nl', 'no',
  'pl', 'pt-BR', 'pt-PT', 'ro', 'ru', 'sk', 'sl', 'sr', 'sv', 'sw', 'ta', 'te', 'th', 'tr', 'uk', 'vi',
  'zh-CN', 'zh-TW',
] as const;

export type Lang = (typeof LANGS)[number];
export type LangPref = Lang | 'auto';

/** Each language under its own name (never translated). */
export const LANG_NAMES: Readonly<Record<Lang, string>> = {
  en: 'English (United States)',
  'en-GB': 'English (United Kingdom)',
  am: 'አማርኛ',
  ar: 'العربية',
  bg: 'Български',
  bn: 'বাংলা',
  ca: 'Català',
  cs: 'Čeština',
  da: 'Dansk',
  de: 'Deutsch',
  el: 'Ελληνικά',
  es: 'Español (España)',
  'es-419': 'Español (Latinoamérica)',
  et: 'Eesti',
  fa: 'فارسی',
  fi: 'Suomi',
  fil: 'Filipino',
  fr: 'Français',
  gu: 'ગુજરાતી',
  he: 'עברית',
  hi: 'हिन्दी',
  hr: 'Hrvatski',
  hu: 'Magyar',
  id: 'Bahasa Indonesia',
  it: 'Italiano',
  ja: '日本語',
  kn: 'ಕನ್ನಡ',
  ko: '한국어',
  lt: 'Lietuvių',
  lv: 'Latviešu',
  ml: 'മലയാളം',
  mr: 'मराठी',
  ms: 'Bahasa Melayu',
  nl: 'Nederlands',
  no: 'Norsk',
  pl: 'Polski',
  'pt-BR': 'Português (Brasil)',
  'pt-PT': 'Português (Portugal)',
  ro: 'Română',
  ru: 'Русский',
  sk: 'Slovenčina',
  sl: 'Slovenščina',
  sr: 'Српски',
  sv: 'Svenska',
  sw: 'Kiswahili',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  th: 'ไทย',
  tr: 'Türkçe',
  uk: 'Українська',
  vi: 'Tiếng Việt',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
};

/** Right-to-left scripts: the UI gets dir="rtl". */
export const RTL_LANGS: ReadonlySet<Lang> = new Set(['ar', 'fa', 'he']);

export function isRtl(lang: Lang): boolean {
  return RTL_LANGS.has(lang);
}

/** Legacy / alternative codes → shipped language. */
const ALIASES: Readonly<Record<string, Lang>> = {
  nb: 'no', nn: 'no', tl: 'fil', iw: 'he', in: 'id', be: 'ru', mo: 'ro', pt: 'pt-BR', zh: 'zh-CN',
};

/** English regions that use British spelling. */
const EN_GB_REGIONS = new Set(['GB', 'UK', 'AU', 'NZ', 'IE', 'ZA', 'IN', 'SG', 'HK', 'MT', 'PK', 'NG', 'KE']);
/** Chinese regions / scripts written in Traditional characters. */
const ZH_TW = /^(TW|HK|MO|HANT)$/i;

export function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && (LANGS as readonly string[]).includes(v);
}

export function isLangPref(v: unknown): v is LangPref {
  return v === 'auto' || isLang(v);
}

/** Maps a BCP 47 tag (navigator.language) onto a shipped language. */
export function matchLang(tag: string | undefined | null): Lang {
  if (!tag) return 'en';
  const parts = tag.replace(/_/g, '-').split('-');
  const base = parts[0]!.toLowerCase();
  const rest = parts.slice(1).map((p) => p.toUpperCase());
  const exact = LANGS.find((l) => l.toLowerCase() === [base, ...rest].join('-').toLowerCase());
  if (exact) return exact;
  switch (base) {
    case 'en':
      return rest.some((r) => EN_GB_REGIONS.has(r)) ? 'en-GB' : 'en';
    case 'es':
      // Spain (and Equatorial Guinea) → es; every other region → Latin American Spanish.
      return !rest.length || rest.some((r) => r === 'ES' || r === 'GQ') ? 'es' : 'es-419';
    case 'pt':
      return rest.some((r) => r === 'BR') || !rest.length ? 'pt-BR' : 'pt-PT';
    case 'zh':
      return rest.some((r) => ZH_TW.test(r)) ? 'zh-TW' : 'zh-CN';
  }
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
