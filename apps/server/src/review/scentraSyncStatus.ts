import type { ScentraSyncPhase, ScentraSyncStatus } from "@scentra/contracts";

/** The script that merges Scentra Code's main into Scentra Code, relative to the repository root. */
export const SCENTRA_SYNC_SCRIPT = "scripts/scentra-sync-scentra.sh";

const PHASES: ReadonlySet<string> = new Set<ScentraSyncPhase>([
  "preparing",
  "committing",
  "fetching",
  "merging",
  "resolving",
  "verifying",
  "applying",
  "installing",
  "building",
  "rolling-back",
  "restarting",
  "done",
  "failed",
]);

export function isTerminalScentraSyncPhase(phase: ScentraSyncPhase): boolean {
  return phase === "done" || phase === "failed";
}

const stringOrNull = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

/**
 * Reads the script's `status.json`. Null when it is missing or not a status. A status whose phase
 * is not final but whose process is gone reads as failed, since nothing will finish it.
 */
export function parseScentraSyncStatus(
  text: string | null,
  isProcessAlive: (pid: number) => boolean,
): ScentraSyncStatus | null {
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const phase = record["phase"];
  if (typeof phase !== "string" || !PHASES.has(phase)) return null;

  const pid = record["pid"];
  const mergedCommits = record["mergedCommits"];
  const conflicts = record["conflicts"];
  const status: ScentraSyncStatus = {
    phase: phase as ScentraSyncPhase,
    message: typeof record["message"] === "string" ? record["message"] : "",
    startedAt: stringOrNull(record["startedAt"]),
    finishedAt: stringOrNull(record["finishedAt"]),
    fromSha: stringOrNull(record["fromSha"]),
    toSha: stringOrNull(record["toSha"]),
    mergedCommits:
      typeof mergedCommits === "number" && Number.isSafeInteger(mergedCommits) && mergedCommits >= 0
        ? mergedCommits
        : null,
    conflicts: Array.isArray(conflicts)
      ? conflicts.filter((path): path is string => typeof path === "string")
      : [],
    error: stringOrNull(record["error"]),
    running: false,
  };
  if (isTerminalScentraSyncPhase(status.phase)) return status;

  const alive =
    typeof pid === "number" && Number.isSafeInteger(pid) && pid > 0 && isProcessAlive(pid);
  if (alive) return { ...status, running: true };
  return {
    ...status,
    phase: "failed",
    error: status.error ?? `The sync stopped unexpectedly while ${status.phase}.`,
  };
}
