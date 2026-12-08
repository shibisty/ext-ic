// Shared launcher for the e2e and screenshot scripts: real Chromium with
// dist/chrome loaded as an unpacked extension.
import { chromium } from 'playwright';
import { existsSync, readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** CHROMIUM_PATH / CHROME_PATH, a pre-installed Playwright Chromium, or Playwright's own download. */
export function findChromium() {
  const env = process.env.CHROMIUM_PATH || process.env.CHROME_PATH;
  if (env) return env;
  const root = '/opt/pw-browsers';
  if (existsSync(root)) {
    for (const dir of readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
      for (const sub of ['chrome-linux64', 'chrome-linux']) {
        const p = join(root, dir, sub, 'chrome');
        if (existsSync(p)) return p;
      }
    }
  }
  return undefined; // → `npx playwright install chromium`
}

export async function launchWithExtension({ extDir = resolve('dist/chrome'), locale = 'en-US', viewport, deviceScaleFactor } = {}) {
  if (!existsSync(join(extDir, 'manifest.json'))) throw new Error(`${extDir} is missing — run npm run build:chrome`);
  const profile = mkdtempSync(join(tmpdir(), 'ic-profile-'));
  const executablePath = findChromium();
  const ctx = await chromium.launchPersistentContext(profile, {
    executablePath,
    channel: executablePath ? undefined : 'chromium',
    headless: true,
    locale,
    viewport,
    deviceScaleFactor,
    acceptDownloads: true,
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, `--lang=${locale}`],
  });
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(sw.url()).host;
  return { ctx, extId, url: (path) => `chrome-extension://${extId}/${path}` };
}

/** Closes the first-run dialog if it is open (fresh profiles show it). */
export async function skipWelcome(page, timeout = 5000) {
  const skip = await page.waitForSelector('[data-welcome="skip"]', { timeout }).catch(() => null);
  if (skip) await skip.click();
  await page.waitForFunction(() => !document.querySelector('.welcome-modal'));
}
