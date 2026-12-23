// The microphone of the Live screen: opened when the person presses Start, closed when they stop or leave the screen.
import type { Mic } from './capture';
import {
  explainError,
  LIVE_NOT_STARTED,
  NO_ANALYSIS,
  OFFLINE,
  UNKNOWN,
  type Message,
} from './errors';
import { MicHolder } from './micholder';
import { listMics, rememberMic, savedMic, type MicInfo } from './micpref';

/** Why Live did not start. What no message of its own explains is the network, when there is none. */
export function startError(e: unknown): Message {
  const m = explainError(e);
  if (m !== UNKNOWN && m !== NO_ANALYSIS) return m;
  return navigator.onLine ? LIVE_NOT_STARTED : OFFLINE;
}

export class LiveMic {
  readonly #held = new MicHolder();
  label = $state('');
  id = $state<string | undefined>();
  mics = $state<MicInfo[]>([]);
  error = $state.raw<Message | null>(null);

  /** Null if it could not be opened (`error` says why), undefined if `close` or a later `open` came first. */
  async open(
    id: string | undefined = this.id ?? savedMic(),
  ): Promise<Mic | null | undefined> {
    this.error = null;
    try {
      const mic = await this.#held.open(id, () => rememberMic(undefined));
      if (!mic) return;
      this.label = mic.label;
      this.id = mic.settings.deviceId;
      await this.refresh();
      return this.#held.mic === mic ? mic : undefined;
    } catch (e) {
      this.error = startError(e);
      return null;
    }
  }
  async refresh() {
    try {
      this.mics = await listMics();
    } catch {
      this.mics = [];
    }
  }
  close() {
    this.#held.close();
  }
}
