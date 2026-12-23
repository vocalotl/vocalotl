// What the app says when something fails: an icon, a short title and one line on what to do
// (docs/design/mockups/mic-words.html, small-fixes.html). No message names a button. Each is one object, so a screen
// can tell them apart.

export interface Message {
  icon: 'mic-off' | 'triangle-alert' | 'wifi-off';
  title?: string;
  fix?: string;
}

const noMic = (title: string, fix: string): Message => ({
  icon: 'mic-off',
  title,
  fix,
});
const alert = (title?: string, fix?: string): Message => ({
  icon: 'triangle-alert',
  title,
  fix,
});

export const MIC_BLOCKED = noMic(
  'Microphone blocked',
  'Allow it in your browser.',
);
export const NO_MIC = noMic('No microphone', 'Connect one.');
export const MIC_IN_USE = noMic('Microphone in use', 'Close the other app.');
export const MIC_LOST = noMic('Microphone lost', 'Reconnect it.');
export const NO_MIC_ACCESS = noMic(
  'No microphone access',
  'Try another browser.',
);
export const NO_ANALYSIS = alert(
  'Analysis could not start',
  'Reload the page.',
);
export const NO_VOICES = alert('No comparison voices', 'Reload the page.');
export const UNKNOWN = alert('Something went wrong', 'Reload the page.');
export const LIVE_NOT_STARTED = alert(
  'Live could not start',
  'Reload the page.',
);
export const LIVE_STOPPED = alert('Live stopped');
export const OFFLINE: Message = {
  icon: 'wifi-off',
  title: 'You are offline',
  fix: 'Connect.',
};
const TOO_SHORT = alert(
  undefined,
  'The recording is too short. Read the whole passage. You can read more slowly.',
);
const NO_ALIGNMENT = alert(
  undefined,
  'The recording does not match the passage. Read the text on screen and make sure it is loud enough to hear.',
);
const NO_VOWELS = alert(
  undefined,
  'There was not enough speech to measure. Read the whole passage at a normal volume.',
);
const NOT_AUDIO = alert(
  undefined,
  'This file cannot be read as audio. Try a WAV, MP3 or M4A file.',
);

export function explainError(e: unknown): Message {
  const m = e instanceof Error ? e.message : String(e);
  // Browsers word the same failure differently (Safari: "The request is not allowed by the user agent..."), so the
  // error name is checked too: a DOMException from getUserMedia has a stable name.
  const name = e instanceof Error ? e.name : '';
  switch (m) {
    case 'too-short':
      return TOO_SHORT;
    case 'no-alignment':
      return NO_ALIGNMENT;
    case 'no-vowels':
      return NO_VOWELS;
    case 'worker-failed':
      return NO_ANALYSIS;
    case 'unsupported':
      return NO_MIC_ACCESS;
    default:
      if (/NotAllowed|Permission|SecurityError/i.test(`${name} ${m}`))
        return MIC_BLOCKED;
      if (/NotFound|Overconstrained/i.test(name) || /NotFound/i.test(m))
        return NO_MIC;
      if (/NotReadable|TrackStart/i.test(name)) return MIC_IN_USE;
      if (/EncodingError/i.test(name) || /decode audio/i.test(m))
        return NOT_AUDIO;
      console.error(e);
      return UNKNOWN;
  }
}
