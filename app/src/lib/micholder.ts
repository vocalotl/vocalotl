// The one microphone a screen holds, from the moment it is asked for.
import { openMic, type Mic } from './capture';

export class MicHolder {
  mic: Mic | null = null;
  #opening: AbortController | null = null;

  /** Close the one held, then open another. Undefined if `close`, or a later `open`, came before it was ready. */
  async open(
    deviceId?: string,
    onFallback?: () => void,
    fullScale?: number,
  ): Promise<Mic | undefined> {
    this.close();
    const opening = (this.#opening = new AbortController());
    try {
      const mic = await openMic(
        deviceId,
        onFallback,
        fullScale,
        opening.signal,
      );
      if (!opening.signal.aborted) return (this.mic = mic);
      mic.close();
    } catch (e) {
      if (!opening.signal.aborted) throw e;
    }
  }

  /** Close the microphone held and abandon one still opening. */
  close() {
    this.#opening?.abort();
    this.#opening = null;
    this.mic?.close();
    this.mic = null;
  }
}
