// Validates one UI dictionary + its store strings against the English reference.
//   node scripts/check-locale.mjs <lang>     e.g. es-419, pt-PT, zh-TW, ar
// Checks: same keys in the same order, no empty values, same {placeholders},
// no long string left in English, and Chrome Web Store limits for _locales.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lang = process.argv[2];
if (!lang) { console.error('usage: node scripts/check-locale.mjs <lang>'); process.exit(2); }

/** Parses `key: 'value',` lines of a locale file (single-quoted strings). */
function parse(file) {
  const src = readFileSync(file, 'utf8');
  const out = new Map();
  const re = /^\s{2}([A-Za-z0-9]+):\s*'((?:[^'\\]|\\.)*)',?\s*$/gm;
  let m;
  while ((m = re.exec(src))) out.set(m[1], m[2].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
  const keyLines = (src.match(/^\s{2}[A-Za-z0-9]+:/gm) || []).length;
  return { map: out, keyLines, src };
}

const errors = [];
const en = parse(resolve(root, 'src/i18n/locales/en.ts')).map;
const file = resolve(root, `src/i18n/locales/${lang}.ts`);
if (!existsSync(file)) { console.error(`missing ${file}`); process.exit(1); }
const { map, keyLines, src } = parse(file);
if (keyLines !== map.size) errors.push(`${keyLines - map.size} line(s) not in the form  key: 'value',  (use single quotes, escape \\')`);
if (!/^import type \{ Messages \} from '\.\/en';/m.test(src)) errors.push("first line must be: import type { Messages } from './en';");
if (!/^export const [A-Za-z0-9]+: Messages = \{/m.test(src)) errors.push('must export: export const <name>: Messages = {');
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(',');
const enKeys = [...en.keys()];
const keys = [...map.keys()];
for (const k of enKeys) if (!map.has(k)) errors.push(`missing key ${k}`);
for (const k of keys) if (!en.has(k)) errors.push(`unknown key ${k}`);
if (!errors.length && enKeys.join() !== keys.join()) errors.push('keys must be in the same order as en.ts');
for (const [k, v] of map) {
  if (!en.has(k)) continue;
  if (!v.trim()) errors.push(`empty ${k}`);
  if (ph(v) !== ph(en.get(k))) errors.push(`placeholders differ in ${k}: "${v}"`);
  if (lang !== 'en-GB' && en.get(k).length > 25 && v === en.get(k)) errors.push(`untranslated ${k}`);
}

const storeCode = lang.replace('-', '_');
const storeFile = resolve(root, `public/_locales/${storeCode}/messages.json`);
if (!existsSync(storeFile)) errors.push(`missing ${storeFile}`);
else {
  const store = JSON.parse(readFileSync(storeFile, 'utf8'));
  for (const k of ['extName', 'extDescription', 'contextMenuConvert', 'contextMenuOpenPanel']) {
    if (!store[k]?.message?.trim()) errors.push(`_locales: missing ${k}`);
  }
  if ((store.extName?.message ?? '').length > 75) errors.push('_locales: extName > 75 characters');
  if ((store.extDescription?.message ?? '').length > 132) errors.push(`_locales: extDescription is ${(store.extDescription?.message ?? '').length} characters (max 132)`);
  // The tour quotes the context-menu item; it must match the real menu label.
  const menu = store.contextMenuConvert?.message;
  if (menu && !map.get('tourAddText')?.includes(menu)) errors.push(`tourAddText must quote the context menu label exactly: "${menu}"`);
}

if (errors.length) {
  console.error(`✗ ${lang}: ${errors.length} problem(s)\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`✓ ${lang}: ${map.size} strings OK`);
