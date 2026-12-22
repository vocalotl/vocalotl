// The one shared Live target. Null means "not chosen yet": the screen then opens on the goal, else on Feminine. Kept in
// memory only, so it lasts until the page is closed. Choosing here never changes the saved goal.
import type { TargetChoice } from './livetarget';

export const liveTarget = $state<{ choice: TargetChoice | null }>({
  choice: null,
});
