// The storage settings as reactive state, persisted by `storageSettings.ts`. Read once at start; every
// change is written.
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type StorageSettings,
} from './storageSettings';

export const storageSettings = $state<StorageSettings>(loadSettings());

/// Change some settings and persist them.
export function updateSettings(patch: Partial<StorageSettings>) {
  Object.assign(storageSettings, patch);
  saveSettings($state.snapshot(storageSettings));
}

/// The settings now. With `began`, those of a take that is under way: they stay as they were when it began if "Delete
/// everything" in another tab has reset them since; a choice made since counts.
export function settingsOf(began?: StorageSettings): StorageSettings {
  const now = $state.snapshot(storageSettings);
  const reset = (Object.keys(now) as (keyof StorageSettings)[]).every(
    (k) => now[k] === DEFAULT_SETTINGS[k],
  );
  return began && reset ? began : now;
}

/// Read the settings again from the browser (another tab changed them).
export function reloadSettings() {
  Object.assign(storageSettings, loadSettings());
}
