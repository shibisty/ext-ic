import { beforeAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  LANGS, LANG_NAMES, ensureLang, format, hasDictionary, isRtl, loadDictionary, matchLang, resolveLang, t, type Lang, type Messages,
} from '../../src/i18n';
import { en } from '../../src/i18n/locales/en';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const enKeys = Object.keys(en);
const dicts = new Map<Lang, Messages>();

beforeAll(async () => {
  for (const l of LANGS) dicts.set(l, await loadDictionary(l));
});

describe('dictionaries', () => {
  it('there are 53 UI languages, each with its own dictionary file', () => {
    expect(LANGS).toHaveLength(53);
    for (const l of LANGS) expect(hasDictionary(l), l).toBe(true);
  });

  it.each(LANGS)('%s: exactly the English keys in order, non-empty, same placeholders', (lang) => {
    const dict = dicts.get(lang)! as Record<string, string>;
    expect(dict === en || lang === 'en').toBe(lang === 'en'); // really loaded, not the fallback
    expect(Object.keys(dict)).toEqual(enKeys);
    for (const key of enKeys) {
      const value = dict[key]!;
      expect(value.trim(), `${lang}.${key}`).not.toBe('');
      expect(placeholders(value), `${lang}.${key}`).toEqual(placeholders(en[key as keyof typeof en]));
    }
  });

  it('translations are really translated (long strings differ from English)', () => {
    for (const lang of LANGS.filter((l) => l !== 'en' && l !== 'en-GB')) {
      const dict = dicts.get(lang)! as Record<string, string>;
      const same = enKeys.filter((k) => en[k as keyof typeof en].length > 25 && dict[k] === en[k as keyof typeof en]);
      expect(same, lang).toEqual([]);
    }
  });

  it('regional variants are real variants, not copies', () => {
    const differs = (a: Lang, b: Lang) => enKeys.filter((k) => (dicts.get(a) as Record<string, string>)[k] !== (dicts.get(b) as Record<string, string>)[k]).length;
    expect(differs('en-GB', 'en')).toBeGreaterThanOrEqual(5); // colour, optimise, favourite…
    expect(differs('es-419', 'es')).toBeGreaterThan(30);
    expect(differs('pt-PT', 'pt-BR')).toBeGreaterThan(30);
    expect(differs('zh-TW', 'zh-CN')).toBeGreaterThan(100);
  });

  it('every language has a native name; ar, fa and he are right-to-left', () => {
    for (const l of LANGS) expect(LANG_NAMES[l]).toBeTruthy();
    expect(LANGS.filter(isRtl)).toEqual(['ar', 'fa', 'he']);
  });

  it('unknown languages fall back to English', async () => {
    expect(await ensureLang('xx' as Lang)).toBe(false);
    expect(t('xx' as Lang, 'convertAll')).toBe('Convert all');
  });
});

describe('manifest _locales', () => {
  const dir = resolve(__dirname, '../../public/_locales');
  const codes = readdirSync(dir).sort();
  const read = (c: string) => JSON.parse(readFileSync(resolve(dir, c, 'messages.json'), 'utf8')) as Record<string, { message: string }>;

  it('the full Chrome Web Store list: one folder per UI language + en_US', () => {
    expect(codes).toEqual([...LANGS.map((l) => l.replace('-', '_')), 'en_US'].sort());
    expect(codes).toHaveLength(54);
  });

  it.each(codes)('%s has all keys and fits Chrome Web Store limits', (code) => {
    const m = read(code);
    expect(Object.keys(m).sort()).toEqual(Object.keys(read('en')).sort());
    expect(m.extDescription!.message.length).toBeLessThanOrEqual(132);
    expect(m.extName!.message.length).toBeLessThanOrEqual(75);
  });

  it.each(LANGS)('%s: the tour quotes the real context-menu label', (lang) => {
    const menu = read(lang.replace('-', '_')).contextMenuConvert!.message;
    expect(dicts.get(lang)!.tourAddText).toContain(menu);
  });
});

describe('language selection', () => {
  it('matches browser tags onto shipped languages', () => {
    const cases: [string, Lang][] = [
      ['en-US', 'en'], ['en', 'en'], ['en-CA', 'en'], ['en-GB', 'en-GB'], ['en-AU', 'en-GB'], ['en_IN', 'en-GB'],
      ['es', 'es'], ['es-ES', 'es'], ['es-MX', 'es-419'], ['es-419', 'es-419'], ['es-US', 'es-419'],
      ['pt', 'pt-BR'], ['pt-BR', 'pt-BR'], ['pt-PT', 'pt-PT'], ['pt-AO', 'pt-PT'],
      ['zh', 'zh-CN'], ['zh-CN', 'zh-CN'], ['zh-SG', 'zh-CN'], ['zh-TW', 'zh-TW'], ['zh-HK', 'zh-TW'], ['zh-Hant-TW', 'zh-TW'], ['zh-Hans-CN', 'zh-CN'],
      ['nb-NO', 'no'], ['nn', 'no'], ['tl', 'fil'], ['fil-PH', 'fil'], ['iw', 'he'], ['in', 'id'], ['be-BY', 'ru'],
      ['de-AT', 'de'], ['ko-KR', 'ko'], ['ar-EG', 'ar'], ['sr-Cyrl-RS', 'sr'], ['xx', 'en'],
    ];
    for (const [tag, want] of cases) expect(matchLang(tag), tag).toBe(want);
  });

  it('"auto" walks navigator.languages and stops at the first supported one', () => {
    expect(resolveLang('auto', ['xx-YY', 'fr-CA', 'en'])).toBe('fr');
    expect(resolveLang('auto', ['en-GB', 'ru'])).toBe('en-GB');
    expect(resolveLang('auto', ['yy'])).toBe('en');
    expect(resolveLang('auto', 'ja-JP')).toBe('ja');
    expect(resolveLang('pl', ['ja'])).toBe('pl');
  });

  it('fills placeholders and leaves unknown ones', async () => {
    await ensureLang('de');
    await ensureLang('zh-CN');
    expect(format('{a} of {b} {c}', { a: 1, b: 2 })).toBe('1 of 2 {c}');
    expect(t('de', 'tourStepOf', { n: 2, total: 9 })).toBe('Schritt 2 von 9');
    expect(t('zh-CN', 'convertAllCount', { n: 4 })).toBe('全部转换（4）');
  });
});
