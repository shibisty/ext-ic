# ext-ic (Image Converter) architecture — v1.3.0

## Layers

```
 popup.html / sidepanel.html / popup.html?view=tab
            │
        ui/main.ts ── wires the dependencies (DI) ──┐
            │                                        │
        ui/app.ts  (App: view state, actions)        │
            │  views/*: queue, settings-page,        │
            │  presets, log, crop, modal, welcome,   │
            │  a11y-fields; tour.ts, announcer.ts    │
            ▼                                        ▼
  core/*  (pure functions)            platform/*  (side effects)
  command    — ImageMagick argv        converter     — routes jobs
  capabilities — formats, signatures   engine        — wasm-imagemagick + timeout
  settings   — schema, v1.0 migration  browser-codecs — canvas encode/decode
  a11y       — accessibility, first run queue-db     — IndexedDB
  filenames, zip, crop, presets,       settings-store — chrome.storage.local
  log, formats, optim                  downloads, panels, pending-image
  i18n/      — languages + dictionaries
 background/index.ts — context menu and the first-install tab; no conversion there
```

Dependency rule: `core` imports nothing from `platform`/`ui` and never touches the DOM or
`chrome.*` (it may use `i18n/languages.ts`, which is pure too). `App` gets every service
through `AppDeps`, so the whole UI runs in jsdom with fakes.

## Key decisions

**The engine is not bundled.** `magickApi.js` finds `magick.js` / `magick.wasm` from its
own URL, taken from a stack trace. If Vite inlined it into a chunk, the worker could not be
found. So the files live in `public/lib/`, the import is marked external (the
`ic-vendor-external` plugin in `vite.config.ts`) and the types are in
`src/lib/wasm-imagemagick/magickApi.d.ts`.

**Hybrid converter** (`platform/converter.ts`). At start-up it runs `convert -list format`,
and the UI lists only formats that really work. When ImageMagick cannot write a format but
the browser can (WebP), the chain is: IM (EXIF rotation, crop, resize) → PNG → canvas
encoder. When IM cannot read the input (WebP, AVIF), the browser decodes it to PNG and IM
tries again. Every result is checked by its file signature, so a file with the wrong content
is never saved.

**Timeout and restart.** The library never rejects if its worker dies (OOM): the promise
just hangs. `MagickEngine` adds a 180 s timeout and runs jobs strictly one by one. On a
timeout the module is imported again with `?gen=N` — a new module instance, so a new worker.

**User gesture.** `sidePanel.open()` (Chrome) and `sidebarAction.open()` (Firefox) work only
synchronously inside a click handler. The window id is therefore cached ahead of time, and
the background opens the panel before writing to storage.

**Keeping views in sync.** Settings: `chrome.storage.local` (`ic_*` keys, compatible with
v1.0) + `storage.onChanged`. Queue: IndexedDB (the image blobs) + `BroadcastChannel('ic-queue')`.
On reload each view keeps its own UI state (expanded rows, thumbnails) and the items it is
converting at that moment.

**Two targets** from one `src/manifest.ts`: Chrome — service worker + `side_panel`;
Firefox — `background.scripts` + `sidebar_action`, no `sidePanel` permission, Firefox 140+
(needed for `data_collection_permissions: none`).

## Languages (v1.3)

- `i18n/languages.ts`: the 53 UI languages (the Chrome Web Store list; `en_US` exists only as
  a store locale and equals `en`), their native names, `RTL_LANGS` (ar, fa, he) and
  `matchLang()` for *Automatic*: exact tag first, then regional rules (`en-AU/IN/…` → `en-GB`,
  `es-<not ES>` → `es-419`, `pt-<not BR>` → `pt-PT`, `zh-TW/HK/MO/Hant` → `zh-TW`), then
  aliases (`nb/nn` → `no`, `tl` → `fil`, `iw` → `he`, `in` → `id`, `be` → `ru`), else English.
- `i18n/locales/en.ts` is the reference and is bundled. Every other `locales/<lang>.ts` is
  typed `Messages = Record<MessageKey, string>` (a missing key is a compile error) and loaded
  on demand through `import.meta.glob` — Vite emits one small chunk per language, so the popup
  parses only English plus the active dictionary. `ensureLang()` must finish before `t()`;
  `App.resolveLanguage()` awaits it at start-up and on every language change (latest wins).
- Messages are plain strings with `{name}` placeholders (no functions), so dictionaries are
  data and easy to hand to translators. Plurals are avoided by wording ("Images added: 3").
- `scripts/check-locale.mjs <lang>` validates one language (keys and order, placeholders,
  untranslated long strings, store limits, the tour quoting the real context-menu label);
  `tests/unit/i18n.test.ts` runs the same checks for all of them.
- Right-to-left: `<html dir="rtl">` (also mirrored in localStorage for the first paint).
  The CSS uses logical properties (`margin-inline-*`, `border-inline-start`); the exceptions
  are in the "right-to-left" block of `app.css` (mirrored back arrow, reversed progress
  animation, crop editor and size line kept LTR). The tour and the tabs map ←/→ to the
  reading direction, and the tour card aligns with the target's right edge.
- Complex scripts (Arabic, Persian, Hebrew, Indic, Thai, Amharic): `letter-spacing` is reset
  and badges use the UI font instead of the monospace one — both broke Arabic letter joining.
- Relative times in the log use `Intl.RelativeTimeFormat`.
- `settings.lang` is `'auto'` by default; earlier stored values stay valid.

## Accessibility and first run (v1.2)

- `core/a11y.ts`: `A11yPrefs` (text size 1/1.15/1.3/1.5, contrast, reduce motion, focus ring,
  bigger buttons, announcements). Defaults come from `prefers-reduced-motion` and
  `prefers-contrast`/`forced-colors` once; a stored choice always wins.
- `ui/appearance.ts` sets `data-theme`, `data-text-size`, `data-contrast`, `data-motion`,
  `data-focus`, `data-targets` and `--fs` on `<html>`. A copy is mirrored in `localStorage`
  and applied synchronously at the top of `ui/main.ts`, so the popup opens at the right size
  and contrast without a flash.
- CSS: every `font-size` is `calc(Npx * var(--fs, 1))`; the popup width is
  `min(380px × fs, 800px)`. High-contrast palettes exist for both themes.
- `ui/announcer.ts`: a polite `role=status` live region (added images, finished conversions,
  errors, batch summary, ZIP saved).
- First install: the background writes `ic_onboarding = {welcomed:false, tour:'pending'}` and
  opens `popup.html?view=tab&welcome=1`. Any view that finds `welcomed:false` shows the welcome
  dialog (`views/welcome.ts`: language, theme, accessibility, *Take the tour* / *Skip the tour*).
  A missing key (an update from v1.1) counts as already onboarded.
- `ui/tour.ts`: 10 steps; targets that are not visible in the current view are skipped (the tab
  view has no "open in a tab/side panel" buttons → 9 steps). A dark "hole" around the control,
  a `role=dialog` card placed below/above it inside the window, → / Enter / ← / Esc, Tab trapped,
  the page behind is `inert`, focus returns to where it was.
- Dialogs (`views/modal.ts`): `role=dialog`, `aria-modal`, labelled by their title, focus trap,
  focus restore. The settings page makes the rest of the window `inert` while open.

## Fixed while moving to TypeScript (v1.0 → v1.1)

| Problem in v1.0 | Effect | Fix |
|---|---|---|
| AVIF, HEIC, HEIF, JP2, JXL, EXR, XWD "converted", but the file was a PNG | the user got `photo.avif` that was really a PNG | format list from `-list format` + signature check |
| WebP needs the external `cwebp`, which the WASM build lacks | WebP did not work at all | WebP through the browser's canvas encoder |
| WebP/AVIF inputs could not be read | "no decode delegate" error | fallback: decode in the browser |
| `background.service_worker` in Firefox | the extension did not start in Firefox | separate manifest with `background.scripts` |
| `await storage.set()` before `sidePanel.open()` | the context-menu item did not open the panel in Chrome | open synchronously, store afterwards |
| No host permissions | images from CDNs without CORS silently failed | `optional_host_permissions` + an *Allow and retry* button |
| The open panel ignored the context menu | it worked only when the panel was opened | listen to `storage.onChanged` |
| ZIP without the UTF-8 flag | Cyrillic names broke in Windows Explorer | general-purpose flag bit 11 |
| The default resize was not saved | reset on every open | `ic_resize` key, profile in `ic_profile` |
| Queue order by string id (`f1, f10, f2`) | the queue reshuffled after reopening | `addedAt` + numeric sort for old records |
| In tab mode switching tabs deleted finished files from the DB | results "disappeared" | purge only in the popup/side panel |
| `window.confirm()` when deleting a preset | does not work in Firefox popups/sidebars | own modal dialog |
| Dragging the crop box at an edge shrank it | awkward | the box slides, its size is kept |
| blob URLs leaked when views synced | memory grew | thumbnails reused, stale URLs revoked |
| The first stderr line was a `delegates.xml` warning | unclear errors | the `@ error/` line is used |
| The save folder was not checked (`..`, `:`, `CON`) | `downloads.download` failed → saved outside the folder | `sanitizeFolder` |
| Dead code: `lib/zip.js`, `lib/fsHandle.js`, `ic-broadcast`, `clipboardRead`, `web_accessible_resources: lib/*` | extra permissions and attack surface | removed |

## Tests

- `tests/unit` (Vitest + jsdom, 300 tests): command, capabilities, settings (including the
  v1.0 migration, language and onboarding), filenames, zip (own archive parser), crop,
  presets/log, i18n (53 dictionaries loaded on demand, keys/order, placeholders, regional
  variants really differ, 54 `_locales`, the tour quoting the menu label, language matching),
  right-to-left (dir, mirrored keys, card placement), a11y and
  the appearance mirror, the tour (skipping, keyboard, focus trap, placement), IndexedDB
  (fake-indexeddb), the engine (timeout, restart, stderr), the converter (routes, fallback,
  signatures), the context menu, the UI controller on the real `popup.html` markup, and the
  first-run flow.
- `tests/e2e/convert.e2e.mjs` (Playwright + the real `magick.wasm` in Chromium, 23 checks):
  PNG→JPG, PNG→WebP with resize, WebP input, crop, AVIF → readable error, broken file,
  ZIP with a Cyrillic name, settings kept after reload.
- `tests/e2e/onboarding.e2e.mjs` (29 checks): the install opens the welcome tab, 150 % text
  and high contrast in real CSS, language switch, the tour in the tab view (9 steps) and in a
  570-px popup (10 steps) with the card always inside the window and never covering the
  control, Esc, Arabic loaded on demand with a mirrored layout and a ←-driven tour, reduced
  motion, welcome only once.
- `addons-linter` for the Firefox build: 0 errors; 2 expected warnings (the dynamic
  `import()` used to restart the worker; `data_collection_permissions` on Firefox for Android,
  which is not a target — there is no side panel there).

## What to do next (most useful first)

### 1. Move to `@imagemagick/magick-wasm`

The current engine is ImageMagick 7.0.8-28 from 2019 with only the jpeg/png/tiff/zlib delegates.
Tested with `@imagemagick/magick-wasm@0.0.44` (ImageMagick 7.1.2-32, September 2026): it
**writes WebP, AVIF, JXL, JP2, EXR and QOI** natively, **reads HEIC and RAW (DNG etc.)**, and has
**lcms** (correct ICC profiles). The cost: a 15.4 MB wasm instead of 4 MB, and an object API
instead of a CLI — `buildConvertCommand` becomes `image.autoOrient()/crop()/resize()/write()`
calls. The `Converter` layer already isolates this: add a `MagickWasmEngine` in its own Worker;
the UI and its tests stay as they are. The canvas path for WebP stays as a fallback.

### 2. Convert outside the popup

The popup is destroyed when it loses focus, so a batch of 50 files stops. Move the queue to an
offscreen document (Chrome, `chrome.offscreen`) / the background page (Firefox, which has a DOM)
and keep the UI as a thin client over `runtime.Port`. This also solves item 3.

### 3. "Ask where to save" from the popup

The *Save as* dialog takes focus → the popup closes → its blob URL dies with it. Today the
workaround is the side panel or the tab view. The proper fix is to hand downloads to the
document from item 2.

### 4. Metadata and color

`-strip` removes both EXIF and ICC. For Display P3 / Adobe RGB photos that shifts colors.
Convert to sRGB before stripping (`-profile sRGB.icc`, needs lcms, see item 1) and add a
*Keep metadata* option.

### 5. Cancel and parallel work

A *Cancel* button needs our own Worker around the engine (the current library does not expose
its worker). The same wrapper allows a pool of `min(2, hardwareConcurrency / 2)` workers for
batches, with a memory limit.

### 6. Animation

GIF → WebP through canvas keeps only the first frame. With item 1, animated WebP is written natively.

### 7. Storage

The queue keeps the original and the result in IndexedDB. For large batches check
`navigator.storage.estimate()` and drop the result blob after a successful save (keep only
the metadata for the log).

### 8. Translations

Have native speakers review the Claude-made dictionaries (52 languages). Each file is
self-contained data, so a reviewer only needs `en.ts` and their file, then runs
`node scripts/check-locale.mjs <lang>`. A crowd-translation service (Crowdin, Weblate) can
import/export these files with a small converter if the project grows.

### Not recommended

- React/Preact for a UI this size: `ui/dom.ts` (`h()`) plus view functions read fine and are
  tested without a framework. Revisit if the forms grow much more complex.
- Moving UI strings to `chrome.i18n`: it cannot switch the language inside the app, which the
  settings already offer.
