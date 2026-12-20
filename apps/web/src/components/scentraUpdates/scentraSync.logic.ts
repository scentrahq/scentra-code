import type { ScentraSyncStatus } from "@scentra/contracts";

/** A finished sync's result stays on the page this long, so it greets the restarted app. */
export const SCENTRA_SYNC_RESULT_WINDOW_MS = 10 * 60_000;

/**
 * When a finished sync's result banner stops showing, in epoch ms; null when there is no result
 * to show: nothing ran, it is still running, or its time is unknown.
 */
export function scentraSyncResultDeadline(status: ScentraSyncStatus | null): number | null {
  if (status === null || status.running) return null;
  if (status.phase !== "done" && status.phase !== "failed") return null;
  const finished = Date.parse(status.finishedAt ?? status.startedAt ?? "");
  return Number.isFinite(finished) ? finished + SCENTRA_SYNC_RESULT_WINDOW_MS : null;
}

/** The merge button shows only for a checkout that can sync, has commits to take and is idle. */
export function canStartScentraSync(sync: {
  readonly available: boolean;
  readonly behind: number;
  readonly status: ScentraSyncStatus | null;
}): boolean {
  return sync.available && sync.behind > 0 && sync.status?.running !== true;
}
