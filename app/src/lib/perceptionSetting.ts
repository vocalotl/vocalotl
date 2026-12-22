// The perception estimate setting (M3c): 'on' (everywhere), 'map' (voices on the map, not your results) or 'off' (hidden).
// 'ask' until the person chooses: the map behaves as 'map' and the first result shows an invitation.
// Kept in this browser only (listed in reset.ts). Nothing about it is sent anywhere.
export const PERCEPTION_KEY = 'vocalotl-perception';
export type PerceptionSetting = 'ask' | 'on' | 'map' | 'off';

export const parsePerception = (text: string | null): PerceptionSetting =>
  text === 'on' || text === 'map' || text === 'off' ? text : 'ask';

export function loadPerception(): PerceptionSetting {
  try {
    return parsePerception(localStorage.getItem(PERCEPTION_KEY));
  } catch {
    return 'ask';
  }
}
export function savePerception(v: PerceptionSetting) {
  try {
    if (v === 'ask') localStorage.removeItem(PERCEPTION_KEY);
    else localStorage.setItem(PERCEPTION_KEY, v);
  } catch {
    /* blocked storage: the choice lasts until the page closes */
  }
}
