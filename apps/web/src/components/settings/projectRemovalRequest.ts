/**
 * Lets the sidebar's "Delete project…" reuse Project Settings' removal flow
 * (its confirmation, thread checks and draft cleanup): the sidebar records the
 * request, opens the project's settings, and the panel runs Remove once.
 */
let pendingRemoval: { readonly projectKey: string; readonly at: number } | null = null;

const REQUEST_TTL_MS = 10_000;

export function requestProjectRemoval(projectKey: string): void {
  pendingRemoval = { projectKey, at: Date.now() };
}

export function consumeProjectRemovalRequest(projectKey: string): boolean {
  if (pendingRemoval === null) return false;
  const { projectKey: requested, at } = pendingRemoval;
  if (Date.now() - at > REQUEST_TTL_MS) {
    pendingRemoval = null;
    return false;
  }
  if (requested !== projectKey) return false;
  pendingRemoval = null;
  return true;
}
