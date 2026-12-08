import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DICTIONARIES, LANGS, LANG_NAMES, format, matchLang, resolveLang, t } from '../../src/i18n';
import { en } from '../../src/i18n/locales/en';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const enKeys = Object.keys(en).sort();

describe('dictionaries', () => {
  it.each(LANGS)('%s has exactly the English keys, non-empty, same placeholders', (lang) => {
    const dict = DICTIONARIES[lang] as Record<string, string>;
    expect(Object.keys(dict).sort()).toEqual(enKeys);
    for (const key of enKeys) {
      const value = dict[key]!;
      expect(value.trim(), `${lang}.${key}`).not.toBe('');
      expect(placeholders(value), `${lang}.${key}`).toEqual(placeholders(en[key as keyof typeof en]));
    }
  });

  it('translations are really translated (long strings differ from English)', () => {
    for (const lang of LANGS.filter((l) => l !== 'en')) {
      const dict = DICTIONARIES[lang] as Record<string, string>;
      const same = enKeys.filter((k) => en[k as keyof typeof en].length > 25 && dict[k] === en[k as keyof typeof en]);
      expect(same, lang).toEqual([]);
    }
  });

  it('every language has a native name', () => {
    for (const l of LANGS) expect(LANG_NAMES[l]).toBeTruthy();
  });
});

describe('manifest _locales', () => {
  const dir = resolve(__dirname, '../../public/_locales');
  const codes = readdirSync(dir).sort();
  const read = (c: string) => JSON.parse(readFileSync(resolve(dir, c, 'messages.json'), 'utf8')) as Record<string, { message: string }>;

  it('one folder per UI language', () => {
    expect(codes).toEqual(LANGS.map((l) => l.replace('-', '_')).sort());
  });

  it.each(codes)('%s has all keys and fits Chrome Web Store limits', (code) => {
    const m = read(code);
    expect(Object.keys(m).sort()).toEqual(Object.keys(read('en')).sort());
    expect(m.extDescription!.message.length).toBeLessThanOrEqual(132);
    expect(m.extName!.message.length).toBeLessThanOrEqual(75);
  });
});

describe('language selection', () => {
  it('matches browser tags onto shipped languages', () => {
    expect(matchLang('pt-BR')).toBe('pt-BR');
    expect(matchLang('pt-PT')).toBe('pt-BR');
    expect(matchLang('zh-TW')).toBe('zh-CN');
    expect(matchLang('de-AT')).toBe('de');
    expect(matchLang('uk')).toBe('uk');
    expect(matchLang('be-BY')).toBe('ru');
    expect(matchLang('ko')).toBe('en');
    expect(matchLang('zh_CN')).toBe('zh-CN');
  });

  it('"auto" walks navigator.languages and stops at the first supported one', () => {
    expect(resolveLang('auto', ['ko-KR', 'fr-CA', 'en'])).toBe('fr');
    expect(resolveLang('auto', ['en-GB', 'ru'])).toBe('en');
    expect(resolveLang('auto', ['ko'])).toBe('en');
    expect(resolveLang('auto', 'ja-JP')).toBe('ja');
    expect(resolveLang('pl', ['ja'])).toBe('pl');
  });

  it('fills placeholders and leaves unknown ones', () => {
    expect(format('{a} of {b} {c}', { a: 1, b: 2 })).toBe('1 of 2 {c}');
    expect(t('de', 'tourStepOf', { n: 2, total: 9 })).toBe('Schritt 2 von 9');
    expect(t('zh-CN', 'convertAllCount', { n: 4 })).toBe('全部转换（4）');
  });
});
