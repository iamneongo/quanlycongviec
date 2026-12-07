// A response may arrive after the user starts another edit. Never adopt its
// revision while retaining a newer local snapshot: that would bypass conflicts.
export class WorkspaceSyncGuard {
  private version = 0;
  private savedVersion = 0;

  edit() { return ++this.version; }
  saved(version: number) { this.savedVersion = Math.max(this.savedVersion, version); }
  reset() { this.savedVersion = ++this.version; }
  get dirty() { return this.version !== this.savedVersion; }
  capture() { return this.version; }
  canApply(version: number) { return !this.dirty && version === this.version; }
}
