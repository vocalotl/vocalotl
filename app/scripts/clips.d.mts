export function referencedClips(reference: { clip: string[] }): Set<string>;
export function compareClips(
  referenced: Set<string>,
  deployed: string[],
): { unreferenced: string[]; missing: string[] };
interface ClipList {
  clips: Record<string, { parts: string[]; dur_s: number }>;
}
export function compareMade(
  reference: { clip: string[]; dur: number[] },
  selection: ClipList,
  made: ClipList,
): string[];
export function checkClips(
  clipsDir: string,
  reference: { clip: string[] },
  opts?: { prune?: boolean },
): Record<
  string,
  {
    referenced: number;
    removed: number;
    unreferenced: string[];
    missing: string[];
  }
>;
