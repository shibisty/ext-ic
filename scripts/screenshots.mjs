/**
 * Regenerates the README screenshots in docs/screenshots/ (English UI).
 *
 *   npm run screenshots            (builds the Chrome target first)
 *   CHROMIUM_PATH=/path/to/chrome npm run screenshots
 *
 * Everything shown is real: the demo pictures are drawn on a canvas, then
 * converted by the bundled ImageMagick WASM exactly as a user would.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchWithExtension } from '../tests/e2e/browser.mjs';

const OUT = resolve(process.argv[2] ?? 'docs/screenshots');
mkdirSync(OUT, { recursive: true });
const POPUP = { width: 380, height: 600 };

const { ctx, url } = await launchWithExtension({ deviceScaleFactor: 1.5, viewport: POPUP });
/** Popup-like shots are cut to the content height, like the real popup (max 600 px). */
const shot = async (page, name, { fit = true } = {}) => {
  await page.waitForTimeout(250); // let transitions settle
  const vp = page.viewportSize();
  const h = fit ? await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight)) : vp.height;
  await page.screenshot({ path: resolve(OUT, `${name}.png`), clip: { x: 0, y: 0, width: vp.width, height: Math.min(h, vp.height) } });
  console.log(`✓ ${name}.png`);
};

/** Draws the demo pictures in the page and returns them as file payloads. */
async function demoFiles(page) {
  const files = await page.evaluate(async () => {
    const enc = async (c, type, q) => Array.from(new Uint8Array(await (await c.convertToBlob({ type, quality: q })).arrayBuffer()));
    // 1. Mountain lake (JPEG photo stand-in)
    const a = new OffscreenCanvas(1600, 1066); let g = a.getContext('2d');
    let sky = g.createLinearGradient(0, 0, 0, 700); sky.addColorStop(0, '#2b4c8c'); sky.addColorStop(0.6, '#f2a65a'); sky.addColorStop(1, '#f7d08a');
    g.fillStyle = sky; g.fillRect(0, 0, 1600, 1066);
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(1120, 520, 70, 0, Math.PI * 2); g.fill();
    const ridge = (y, h, color, seed) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, 1066); for (let x = 0; x <= 1600; x += 40) g.lineTo(x, y - Math.abs(Math.sin(x / 170 + seed) * h) - Math.sin(x / 53 + seed) * h * 0.15); g.lineTo(1600, 1066); g.fill(); };
    ridge(640, 220, '#5b4a78', 1); ridge(700, 160, '#3f3560', 2.4); ridge(760, 90, '#2a2546', 4);
    let lake = g.createLinearGradient(0, 760, 0, 1066); lake.addColorStop(0, '#d98f5c'); lake.addColorStop(1, '#1f2d52');
    g.fillStyle = lake; g.fillRect(0, 780, 1600, 286);
    // 2. App icon with transparency (PNG)
    const b = new OffscreenCanvas(512, 512); g = b.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 512, 512); grad.addColorStop(0, '#7b61ff'); grad.addColorStop(1, '#22c1a6');
    g.fillStyle = grad; g.beginPath(); g.roundRect(32, 32, 448, 448, 110); g.fill();
    g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.roundRect(130, 150, 252, 200, 28); g.fill();
    g.fillStyle = '#7b61ff'; g.beginPath(); g.moveTo(160, 320); g.lineTo(230, 230); g.lineTo(290, 300); g.lineTo(320, 270); g.lineTo(355, 320); g.fill();
    g.fillStyle = '#ffb547'; g.beginPath(); g.arc(320, 200, 24, 0, Math.PI * 2); g.fill();
    // 3. Dashboard screenshot (PNG, flat colors)
    const c = new OffscreenCanvas(1440, 900); g = c.getContext('2d');
    g.fillStyle = '#f4f6fb'; g.fillRect(0, 0, 1440, 900); g.fillStyle = '#1d2140'; g.fillRect(0, 0, 240, 900);
    const colors = ['#5b4bdb', '#22c1a6', '#ffb547', '#ef5d60'];
    for (let i = 0; i < 4; i++) { g.fillStyle = '#fff'; g.fillRect(280 + i * 285, 40, 260, 130); g.fillStyle = colors[i]; g.fillRect(300 + i * 285, 130, 120 + i * 25, 14); }
    g.fillStyle = '#fff'; g.fillRect(280, 200, 1120, 640);
    g.strokeStyle = '#5b4bdb'; g.lineWidth = 6; g.beginPath();
    for (let x = 0; x <= 1060; x += 20) g.lineTo(310 + x, 640 - Math.sin(x / 90) * 120 - x * 0.18); g.stroke();
    // 4. Sunset (WEBP input — decoded by the browser, IM can't read WebP)
    const d = new OffscreenCanvas(1200, 800); g = d.getContext('2d');
    const s2 = g.createRadialGradient(600, 560, 20, 600, 560, 700); s2.addColorStop(0, '#ffe08a'); s2.addColorStop(0.35, '#ff8a5c'); s2.addColorStop(1, '#3b1d5e');
    g.fillStyle = s2; g.fillRect(0, 0, 1200, 800); g.fillStyle = '#1a1033'; g.fillRect(0, 620, 1200, 180);
    return [
      { name: 'mountain-lake.jpg', mimeType: 'image/jpeg', data: await enc(a, 'image/jpeg', 0.95) },
      { name: 'app-icon.png', mimeType: 'image/png', data: await enc(b, 'image/png') },
      { name: 'dashboard.png', mimeType: 'image/png', data: await enc(c, 'image/png') },
      { name: 'sunset.webp', mimeType: 'image/webp', data: await enc(d, 'image/webp', 0.92) },
    ];
  });
  return files.map((f) => ({ name: f.name, mimeType: f.mimeType, buffer: Buffer.from(f.data) }));
}

try {
  // --- Welcome dialog: opened by the install itself -----------------------
  let welcome = null;
  for (let i = 0; i < 150 && !welcome; i++) {
    welcome = ctx.pages().find((p) => p.url().includes('popup.html')) ?? null;
    if (!welcome) await new Promise((r) => setTimeout(r, 100));
  }
  await welcome.setViewportSize({ width: 760, height: 980 });
  await welcome.waitForSelector('.welcome-modal');
  await welcome.waitForSelector('#engine-dot.ok', { timeout: 60000 });
  await shot(welcome, 'welcome', { fit: false });
  await welcome.click('[data-welcome="skip"]');
  await welcome.close();

  // --- Popup: a converted queue -------------------------------------------
  const page = await ctx.newPage();
  await page.setViewportSize(POPUP);
  await page.goto(url('popup.html'));
  await page.waitForSelector('#engine-dot.ok', { timeout: 60000 });
  const files = await demoFiles(page);
  await page.selectOption('#format-select', 'webp');
  await page.setInputFiles('#file-input', files.slice(0, 3));
  await page.click('#btn-convert-all');
  await page.waitForFunction(() => document.querySelectorAll('.badge.done').length === 3, null, { timeout: 120000 });
  await page.setInputFiles('#file-input', files.slice(3));
  await shot(page, 'popup');

  // --- Per-image settings and crop ----------------------------------------
  await page.click('.queue-item-wrap:nth-child(4) .queue-item__actions button[title="Settings for this image"]');
  await page.selectOption('.queue-item-panel [data-role="item-format"]', 'jpg');
  await page.selectOption('.queue-item-panel select[data-resize="mode"]', 'exact');
  await page.fill('.queue-item-panel input[data-resize="w"]', '800');
  await page.dispatchEvent('.queue-item-panel input[data-resize="w"]', 'change');
  await page.evaluate(() => document.querySelector('.queue-item-panel').scrollIntoView({ block: 'end' }));
  await shot(page, 'image-settings');

  await page.click('.queue-item-panel .crop-row .btn');
  await page.waitForSelector('.crop-modal input[data-crop="w"]');
  for (const [k, v] of [['x', 260], ['y', 180], ['w', 720], ['h', 440]]) await page.fill(`.crop-modal input[data-crop="${k}"]`, String(v));
  await shot(page, 'crop');
  await page.click('.crop-modal .btn-primary');
  await page.click('.queue-item-wrap:nth-child(4) .queue-item__actions button[title="Settings for this image"]'); // collapse

  // --- Presets and log ----------------------------------------------------
  await page.evaluate(() => window.icApp.updateSettings({
    presets: [
      { id: 'p1', name: 'Web, small', format: 'webp', quality: 80, resizeMode: 'exact', resizeW: '1200', resizeH: '', optim: { lossless: 'off', method: '6' } },
      { id: 'p2', name: 'Lossless PNG', format: 'png', quality: 90, resizeMode: 'none', resizeW: '', resizeH: '', optim: { mode: 'lossless', level: '9', colors: '256', dither: 'on' } },
      { id: 'p3', name: 'Thumbnails', format: 'jpg', quality: 75, resizeMode: 'percent', resizeW: '25', resizeH: '', optim: { progressive: 'on', subsampling: '4:2:0', optimizeCoding: 'on' } },
    ],
  }));
  await page.click('.tab-btn[data-tab="presets"]');
  await shot(page, 'presets');
  await page.click('.tab-btn[data-tab="log"]');
  await shot(page, 'log');
  await page.click('.tab-btn[data-tab="convert"]');

  // --- Settings (general + accessibility) ---------------------------------
  await page.click('#btn-settings');
  await shot(page, 'settings');
  await page.click('#btn-settings-back');

  // --- Tour ---------------------------------------------------------------
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#btn-tour');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight'); // → "The queue"
  await shot(page, 'tour');
  await page.keyboard.press('Escape');

  // --- Dark + high contrast + 130 % text ----------------------------------
  await page.evaluate(() => window.icApp.updateSettings({ theme: 'dark', a11y: { ...window.icApp.s.a11y, contrast: true, textSize: 1.3, largeTargets: true } }));
  await page.setViewportSize({ width: Math.round(380 * 1.3), height: 600 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'accessibility');
  await page.evaluate(() => window.icApp.updateSettings({ theme: 'light', a11y: { ...window.icApp.s.a11y, contrast: false, textSize: 1, largeTargets: false } }));
  await page.setViewportSize(POPUP);

  // --- Another language ---------------------------------------------------
  await page.evaluate(async () => { window.icApp.updateSettings({ lang: 'de' }); await window.icApp.whenLanguageReady(); });
  await shot(page, 'language-de');
  // Right-to-left: the whole layout mirrors (Arabic, Persian, Hebrew).
  await page.evaluate(async () => { window.icApp.updateSettings({ lang: 'ar' }); await window.icApp.whenLanguageReady(); });
  await shot(page, 'language-ar');
  await page.evaluate(async () => { window.icApp.updateSettings({ lang: 'auto' }); await window.icApp.whenLanguageReady(); });

  // --- Side panel ---------------------------------------------------------
  const side = await ctx.newPage();
  await side.setViewportSize({ width: 420, height: 760 });
  await side.goto(url('sidepanel.html'));
  await side.waitForSelector('#engine-dot.ok', { timeout: 60000 });
  await side.waitForSelector('.queue-item');
  await shot(side, 'sidepanel', { fit: false });
} finally {
  await ctx.close();
}
