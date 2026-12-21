// The chosen microphone is remembered in this browser (localStorage, like the theme). A device that is gone falls back
// to the default one (openMic).
export const MIC_KEY = 'vocalotl-mic';
export function savedMic(): string | undefined {
  try {
    return localStorage.getItem(MIC_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
export function rememberMic(id: string | undefined) {
  try {
    if (id) localStorage.setItem(MIC_KEY, id);
    else localStorage.removeItem(MIC_KEY);
  } catch {
    /* private mode: the choice is just not remembered */
  }
}
export interface MicInfo {
  id: string;
  label: string;
}
/// The audio inputs. Labels are only given after the microphone permission, so call this after openMic.
export async function listMics(): Promise<MicInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  const ins = all.filter(
    (d) =>
      d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'communications',
  );
  // "default" is an alias of a real device that is listed too (same group): keep the alias, drop its twin
  const def = ins.find((d) => d.deviceId === 'default');
  const list = def
    ? [def, ...ins.filter((d) => d !== def && d.groupId !== def.groupId)]
    : ins;
  return list.map((d, i) => ({
    id: d.deviceId,
    label: d.label || `Microphone ${i + 1}`,
  }));
}

/// A device label for a narrow button: the system's "Default - " prefix, USB ids and trademark marks dropped, a
/// "Microphone (...)" wrapper unwrapped, long names cut with an ellipsis. The full label stays in the title.
export function shortMicLabel(label: string, max = 26): string {
  let s = label
    .replace(/^(default|communications)\s*[-–:]\s*/i, '')
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/gi, '')
    .replace(/\((R|TM)\)/gi, '')
    .replace(/\s*\((built-in|internal)\)/gi, '')
    .replace(/^(microphone|mic)\s*\((.+)\)$/i, '$2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) s = label.trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}
