/**
 * End-to-end: first install → welcome tab → accessibility settings → tour,
 * in real Chromium with real layout (card placement, text scaling, contrast).
 *
 *   npm run test:e2e
 */
import { launchWithExtension } from './browser.mjs';

let failures = 0;
const check = (cond, label) => {
  console.log(`${cond ? '✓' : '✗'} ${label}`);
  if (!cond) failures++;
};

const { ctx, url } = await launchWithExtension();

/** Walks the tour with the keyboard; returns per-step layout facts. */
async function walkTour(page, forwardKey = 'ArrowRight') {
  const steps = [];
  for (let i = 0; i < 20; i++) {
    const info = await page.evaluate(() => {
      const root = document.querySelector('.tour');
      if (!root) return null;
      const card = document.querySelector('.tour__card').getBoundingClientRect();
      const hole = document.querySelector('.tour__hole').getBoundingClientRect();
      return {
        id: root.dataset.step,
        title: document.querySelector('.tour__title').textContent,
        cardInside: card.left >= 0 && card.top >= 0 && card.right <= innerWidth + 0.5 && card.bottom <= innerHeight + 0.5,
        holeVisible: hole.width > 4 && hole.height > 4,
        overlap: !(card.bottom <= hole.top + 1 || card.top >= hole.bottom - 1 || card.right <= hole.left + 1 || card.left >= hole.right - 1),
        focusInCard: document.querySelector('.tour__card').contains(document.activeElement),
      };
    });
    if (!info) break;
    steps.push(info);
    await page.keyboard.press(forwardKey);
  }
  return steps;
}

try {
  // 1. Installing opens the welcome tab by itself.
  let page = null;
  for (let i = 0; i < 150 && !page; i++) {
    page = ctx.pages().find((p) => p.url().includes('popup.html')) ?? null;
    if (!page) await new Promise((r) => setTimeout(r, 100));
  }
  if (!page) throw new Error('the install did not open the welcome tab');
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.waitForSelector('.welcome-modal', { timeout: 15000 });
  check(true, 'install opened the converter tab with the welcome dialog');
  check(!page.url().includes('welcome='), `?welcome removed from the address (${new URL(page.url()).search})`);
  check(await page.evaluate(() => document.querySelector('.welcome-modal').contains(document.activeElement)), 'focus starts inside the dialog');

  // 2. Accessibility choices apply live, with real CSS.
  const before = await page.$eval('.tab-btn', (b) => parseFloat(getComputedStyle(b).fontSize));
  await page.click('.welcome-modal input[data-a11y="textSize"][value="1.5"]');
  await page.click('.welcome-modal input[data-a11y="contrast"]');
  const after = await page.evaluate(() => ({
    tab: parseFloat(getComputedStyle(document.querySelector('.tab-btn')).fontSize),
    text: getComputedStyle(document.body).color,
    bg: getComputedStyle(document.body).backgroundColor,
    border: getComputedStyle(document.querySelector('#btn-convert-all')).borderTopWidth,
  }));
  check(Math.abs(after.tab - before * 1.5) < 0.1, `text size 150%: ${before}px → ${after.tab}px`);
  check(after.text === 'rgb(0, 0, 0)' && after.bg === 'rgb(255, 255, 255)', `high contrast: ${after.text} on ${after.bg}`);
  check(after.border === '2px', `high contrast borders: ${after.border}`);

  // 3. Language from the welcome dialog.
  await page.selectOption('.welcome-modal [data-welcome="lang"]', 'de');
  // The German dictionary is a separate chunk: wait for it to arrive.
  const de = await page.waitForFunction(() => document.querySelector('.welcome-modal h2')?.textContent === 'Willkommen beim Bildkonverter', null, { timeout: 5000 }).then(() => true, () => false);
  check(de, 'dialog re-rendered in German (dictionary loaded on demand)');
  check(await page.evaluate(() => document.documentElement.lang) === 'de', 'html lang=de');
  await page.selectOption('.welcome-modal [data-welcome="lang"]', 'en');
  await page.waitForFunction(() => document.querySelector('.welcome-modal h2')?.textContent === 'Welcome to Image Converter');

  // 4. Tour in the tab view (no tab/side-panel buttons there → 9 steps).
  await page.click('[data-welcome="tour"]');
  await page.waitForSelector('.tour__card');
  const tabSteps = await walkTour(page);
  check(tabSteps.length === 9, `tab view tour: ${tabSteps.map((s) => s.id).join(', ')}`);
  check(tabSteps.every((s) => s.cardInside), 'card always inside the window');
  check(tabSteps.every((s) => s.holeVisible), 'every step highlights something visible');
  check(tabSteps.every((s) => !s.overlap), 'card never covers the highlighted control');
  check(tabSteps.every((s) => s.focusInCard), 'focus stays in the card');
  check(!(await page.$('.tour')), 'tour closed after the last step');
  const stored = await page.evaluate(() => chrome.storage.local.get(['ic_onboarding', 'ic_a11y']));
  check(stored.ic_onboarding?.welcomed === true && stored.ic_onboarding?.tour === 'done', `onboarding saved ${JSON.stringify(stored.ic_onboarding)}`);
  check(stored.ic_a11y?.textSize === 1.5 && stored.ic_a11y?.contrast === true, 'a11y saved');

  // 5. Next visits: no welcome, appearance applied before first paint from the mirror.
  await page.reload();
  await page.waitForSelector('#engine-dot.ok', { timeout: 60000 });
  check(!(await page.$('.welcome-modal')), 'welcome is shown only once');

  // 6. The real popup size at 150 %: 380 px × 1.5 = 570 px wide, and the popup tour (10 steps) fits.
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 570, height: 600 });
  await popup.goto(url('popup.html'));
  await popup.waitForSelector('#engine-dot.ok', { timeout: 60000 });
  const width = await popup.evaluate(() => document.body.getBoundingClientRect().width);
  check(Math.round(width) === 570, `popup body width at 150 %: ${width}px`);
  await popup.click('#btn-tour');
  const popupSteps = await walkTour(popup);
  check(popupSteps.length === 10 && popupSteps.some((s) => s.id === 'panels'), `popup tour: ${popupSteps.length} steps`);
  check(popupSteps.every((s) => s.cardInside && s.holeVisible && !s.overlap), 'popup tour layout OK at 150 %');

  // 7. Escape leaves the tour and gives focus back to "?".
  await popup.click('#btn-tour');
  await popup.keyboard.press('Escape');
  check(!(await popup.$('.tour')) && (await popup.evaluate(() => document.activeElement?.id)) === 'btn-tour', 'Esc closes the tour, focus back on ?');

  // 8. Arabic: the dictionary chunk loads, the page mirrors, the tour follows the reading direction.
  await popup.evaluate(async () => { window.icApp.updateSettings({ lang: 'ar' }); await window.icApp.whenLanguageReady(); });
  const rtl = await popup.evaluate(() => {
    const add = document.querySelector('#btn-add-files').getBoundingClientRect();
    const gear = document.querySelector('#btn-settings').getBoundingClientRect();
    return { dir: document.documentElement.dir, lang: document.documentElement.lang, text: document.querySelector('#btn-convert-all').textContent, gearLeft: gear.left, width: innerWidth, addRight: add.right };
  });
  check(rtl.dir === 'rtl' && rtl.lang === 'ar' && /[\u0600-\u06FF]/.test(rtl.text), `Arabic loaded, dir=rtl ("${rtl.text}")`);
  check(rtl.gearLeft < rtl.width / 2, `layout mirrored: ⚙ is on the left (${Math.round(rtl.gearLeft)}px)`);
  await popup.click('#btn-tour');
  await popup.keyboard.press('ArrowLeft');
  const rtlStep = await popup.evaluate(() => document.querySelector('.tour')?.dataset.step);
  check(rtlStep === 'format', `RTL tour: ← goes forward (step "${rtlStep}")`);
  const rtlSteps = await walkTour(popup, 'ArrowLeft');
  check(rtlSteps.length === 9 && rtlSteps.every((s) => s.cardInside && !s.overlap && s.holeVisible), `RTL tour: remaining ${rtlSteps.length} steps inside the window`);
  check(!(await popup.$('.tour')), 'RTL tour finished with ←');
  await popup.evaluate(async () => { window.icApp.updateSettings({ lang: 'auto' }); await window.icApp.whenLanguageReady(); });
  check(await popup.evaluate(() => document.documentElement.dir) === 'ltr', 'back to LTR');

  // 9. Reduced motion stops the progress animation.
  await popup.evaluate(() => window.icApp.updateSettings({ a11y: { ...window.icApp.s.a11y, reduceMotion: true } }));
  await popup.evaluate(() => {
    const d = document.createElement('div');
    d.className = 'progress-fill is-indeterminate';
    d.id = 'probe';
    document.body.append(d);
  });
  check((await popup.$eval('#probe', (d) => getComputedStyle(d).animationName)) === 'none', 'reduce motion: no animation');

  check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
} finally {
  await ctx.close();
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAll onboarding e2e checks passed');
