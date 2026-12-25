// One error type for everything that can go wrong between this page and Google. `kind` drives the state the Settings
// row shows (docs/design/drive-security-review.md section 4); `message` is fit to show a person.
export type DriveErrorKind =
  | 'script' // the Google sign-in script did not load
  | 'popup-blocked'
  | 'popup-closed'
  | 'denied' // the person said no, or Google refused
  | 'scope' // the person unticked the Drive folder permission
  | 'auth' // no token, or Google rejected it (expired)
  | 'ended' // the sign-in this was started on ended, or another one took its place
  | 'rate'
  | 'quota' // the person's Google storage is full
  | 'forbidden'
  | 'offline'
  | 'server'
  | 'notfound'
  | 'exists' // a file with this id already exists (a retry after a timeout)
  | 'mismatch' // the copy read back differs from what was sent
  | 'account' // a different Google account than this browser used before
  | 'emptied' // "Delete everything" on another device emptied the Drive this browser belongs to
  | 'framed' // the page is inside another page
  | 'invalid' // data from Drive that fails validation
  | 'other';

export class DriveError extends Error {
  constructor(
    public kind: DriveErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'DriveError';
  }
  /// It takes a sign-in to go on.
  get signedOut() {
    return this.kind === 'auth' || this.kind === 'ended';
  }
  /// Worth trying again after a pause.
  get retryable() {
    return this.kind === 'rate' || this.kind === 'server';
  }
}

export const isDriveError = (e: unknown): e is DriveError =>
  e instanceof DriveError;
