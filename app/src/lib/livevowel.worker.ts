// Worker of the live resonance dots: the dsp WASM, the aligner WASM and the vowel labeller (data/livevowel.bin). Made only while
// resonance is available (liveclient.ts). Messages in: init {rate, session}, block {audio, session}, reset {session}. Out:
// loaded {bytes}, ready {session}, vowels {dots, session, upto}, error {message}.
import { loadAligner } from '@align/align.js';
import { liveWorker, type WorkerScope } from './liveworker';
import { VowelFeed } from './vowelfeed';

liveWorker(self as unknown as WorkerScope, async (d, post, base) => {
  const labeller = await loadAligner(
    new URL('align.wasm', base).href,
    new URL('livevowel.bin', base).href,
  );
  return new VowelFeed(d, labeller, post);
});
