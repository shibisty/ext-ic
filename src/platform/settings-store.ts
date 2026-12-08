import { ext } from './browser';
import {
  STORAGE_KEYS, changedSettingKeys, parseStoredSettings, toStorageRecord, type Settings,
} from '../core/settings';
import type { SystemPrefs } from '../core/a11y';

export interface SettingsStore {
  load(): Promise<Settings>;
  save(partial: Partial<Settings>): Promise<void>;
  /** Called with fresh settings + which fields changed (from another view). */
  onExternalChange(cb: (next: Settings, changed: (keyof Settings)[]) => void): void;
}

/** What the OS asks for; only used to pick accessibility defaults. */
export function systemPrefs(win: Window | undefined = globalThis.window): SystemPrefs {
  const mq = (q: string) => {
    try { return !!win?.matchMedia?.(q).matches; } catch { return false; }
  };
  return {
    reducedMotion: mq('(prefers-reduced-motion: reduce)'),
    moreContrast: mq('(prefers-contrast: more)') || mq('(forced-colors: active)'),
  };
}

export function createSettingsStore(sys: SystemPrefs = systemPrefs()): SettingsStore {
  return {
    async load() {
      try {
        const raw = await ext().storage.local.get([...STORAGE_KEYS]);
        return parseStoredSettings(raw, sys);
      } catch {
        return parseStoredSettings({}, sys);
      }
    },
    async save(partial) {
      try { await ext().storage.local.set(toStorageRecord(partial)); } catch { /* storage full/unavailable */ }
    },
    onExternalChange(cb) {
      ext().storage.onChanged.addListener(async (changes, area) => {
        if (area !== 'local') return;
        const changed = changedSettingKeys(Object.keys(changes));
        if (!changed.length) return;
        const raw = await ext().storage.local.get([...STORAGE_KEYS]);
        cb(parseStoredSettings(raw, sys), changed);
      });
    },
  };
}
