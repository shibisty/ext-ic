/** Entry point for popup.html and sidepanel.html. */
import '../app.css';
import { App } from './app';
import { ext } from '../platform/browser';
import { createSettingsStore } from '../platform/settings-store';
import { createQueueRepo } from '../platform/queue-db';
import { HybridConverter } from '../platform/converter';
import { createDownloader } from '../platform/downloads';
import { detectView, openInTab, openSidePanel, primeWindowId } from '../platform/panels';
import { PENDING_KEY } from '../platform/pending-image';
import { systemPrefs } from '../platform/settings-store';
import { applyMirroredAppearance } from './appearance';

// Before anything async: last known theme/text size/contrast, so the popup
// doesn't flash at the default size.
applyMirroredAppearance(document);

// The install tab is opened with ?welcome=1; the dialog itself is driven by
// the stored onboarding state, so the flag is only cosmetic — drop it.
const url = new URL(location.href);
if (url.searchParams.has('welcome')) {
  url.searchParams.delete('welcome');
  history.replaceState(null, '', url);
}

const view = detectView(document);
if (view === 'popup') void primeWindowId();

const app = new App({
  doc: document,
  view,
  settings: createSettingsStore(systemPrefs()),
  queue: createQueueRepo(),
  engine: new HybridConverter(),
  downloads: createDownloader(),
  systemPrefs: systemPrefs(),
  navigatorLanguages: navigator.languages?.length ? navigator.languages : [navigator.language],
  channel: new BroadcastChannel('ic-queue'),
  openSidePanel,
  openInTab,
  onPendingImage(cb) {
    ext().storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[PENDING_KEY]?.newValue) cb();
    });
  },
});

void app.init();

// Handy for debugging from DevTools.
(globalThis as { icApp?: App }).icApp = app;
