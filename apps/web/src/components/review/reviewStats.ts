import { parseThreadKey, threadKey } from "@scentra/client-runtime/state/entities";
import { createEnvironmentRpcQueryAtomFamily } from "@scentra/client-runtime/state/runtime";
import { deriveThreadCheckpointSummaries } from "@scentra/client-runtime/state/thread-checkpoints";
import { repositoryFilePath, turnChanges } from "@scentra/client-runtime/state/thread-repositories";
import {
  ORCHESTRATION_V2_WS_METHODS,
  type OrchestrationV2ThreadEditedPaths,
  type OrchestrationV2ThreadProjection,
  type RunId,
  type ScopedThreadRef,
} from "@scentra/contracts";
import { AsyncResult, Atom } from "effect/reactivity";

import { connectionAtomRuntime } from "../../connection/runtime";
import { environmentThreadShells } from "../../state/threads";

/** One file an agent changed, summed over the turns that changed it. */
export interface ReviewFileChange {
  /** From the thread's folder; a tracked repository's file carries that repository's folder. */
  readonly path: string;
  readonly additions: number;
  readonly deletions: number;
  readonly turns: number;
  /** The newest turn that changed it, which the diff panel opens on. */
  readonly lastRunId: RunId;
}

export interface ThreadChangeStats {
  readonly files: ReadonlyArray<ReviewFileChange>;
  readonly additions: number;
  readonly deletions: number;
  /** Turns that changed at least one file. */
  readonly changedTurns: number;
  /** The newest turn that changed files. */
  readonly latestChangedRunId: RunId | null;
  /** Some turn listed only a prefix of its files, so `files` may miss a few. */
  readonly partial: boolean;
  /**
   * Files that changed in the checkout during this agent's turns but that the agent itself
   * never edited or named: another agent sharing the checkout made them. Not in `files`.
   */
  readonly othersFiles: number;
}

export const EMPTY_THREAD_CHANGE_STATS: ThreadChangeStats = Object.freeze({
  files: Object.freeze([]),
  additions: 0,
  deletions: 0,
  changedTurns: 0,
  latestChangedRunId: null,
  partial: false,
  othersFiles: 0,
});

// Checkpoint records only: no transcript, so a project's worth of rows stays cheap.
const CHECKPOINT_FIELDS = ["checkpoints", "checkpointScopes"] as const;

/**
 * A thread's checkpoint records, read once and kept. The thread's latest run is the refresh
 * signal: a finished or rewound turn is the only thing that changes what it edited.
 */
const threadCheckpointsQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:review:thread-checkpoints",
  tag: ORCHESTRATION_V2_WS_METHODS.getThreadProjection,
  staleTimeMs: 10 * 60_000,
  idleTtlMs: 15 * 60_000,
  refreshTrigger: ({ environmentId, input }) => {
    const shellAtom = environmentThreadShells.quietThreadShellAtom({
      environmentId,
      threadId: input.threadId,
    });
    return Atom.make((get) => {
      const run = get(shellAtom)?.latestRun ?? null;
      return run === null ? null : `${run.runId}:${run.status}:${run.completedAt ?? ""}`;
    });
  },
});

/** The paths the thread's own agent touched, per run; refreshed with the checkpoints. */
const threadEditedPathsQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:review:thread-edited-paths",
  tag: ORCHESTRATION_V2_WS_METHODS.getThreadEditedPaths,
  staleTimeMs: 10 * 60_000,
  idleTtlMs: 15 * 60_000,
  refreshTrigger: ({ environmentId, input }) => {
    const shellAtom = environmentThreadShells.quietThreadShellAtom({
      environmentId,
      threadId: input.threadId,
    });
    return Atom.make((get) => {
      const run = get(shellAtom)?.latestRun ?? null;
      return run === null ? null : `${run.runId}:${run.status}:${run.completedAt ?? ""}`;
    });
  },
});

/** A thread's checkpoints with its own edits, so its stats leave out other agents' work. */
export interface ThreadCheckpointRecords extends Pick<
  OrchestrationV2ThreadProjection,
  "checkpoints" | "checkpointScopes"
> {
  /** Null when the server cannot say (an older server): every checkpoint file then counts. */
  readonly editedPaths: OrchestrationV2ThreadEditedPaths | null;
}

const threadRecordsFamily = Atom.family((key: string) => {
  const ref = parseThreadKey(key);
  const checkpoints = threadCheckpointsQuery({
    environmentId: ref.environmentId,
    input: { threadId: ref.threadId, fields: CHECKPOINT_FIELDS },
  });
  const edited = threadEditedPathsQuery({
    environmentId: ref.environmentId,
    input: { threadId: ref.threadId },
  });
  const records = new WeakMap<object, WeakMap<object, ThreadCheckpointRecords>>();
  const noEdits = {};
  return Atom.make((get) => {
    const editedResult = get(edited);
    // Wait for the edits before the first answer, so the numbers do not jump.
    if (editedResult._tag === "Initial") return AsyncResult.initial<never, never>(true);
    const editedPaths = AsyncResult.getOrElse(editedResult, () => null);
    return AsyncResult.map(get(checkpoints), (projection): ThreadCheckpointRecords => {
      // One object per answer pair, so the stats cache below holds across renders.
      let byEdits = records.get(projection);
      if (byEdits === undefined) {
        byEdits = new WeakMap();
        records.set(projection, byEdits);
      }
      const editsKey = editedPaths ?? noEdits;
      let record = byEdits.get(editsKey);
      if (record === undefined) {
        record = {
          checkpoints: projection.checkpoints,
          checkpointScopes: projection.checkpointScopes,
          editedPaths,
        };
        byEdits.set(editsKey, record);
      }
      return record;
    });
  });
});

export function threadCheckpointsAtom(ref: ScopedThreadRef) {
  return threadRecordsFamily(threadKey(ref));
}

/**
 * Whether a checkpoint file is one of the agent's own: its edit tool named it, or a command
 * named the file or a folder holding it. Absolute hints match on their tail.
 */
export function isOwnEdit(
  path: string,
  hints: ReadonlyArray<string>,
  /** File names more than one changed file shares this turn; a bare name cannot pick one. */
  sharedNames: ReadonlySet<string> = new Set(),
): boolean {
  const base = path.slice(path.lastIndexOf("/") + 1);
  for (const raw of hints) {
    const hint = raw.replace(/^\.\//, "").replace(/\/+$/, "");
    if (hint.length === 0) continue;
    if (hint === path || hint.endsWith(`/${path}`) || path.endsWith(`/${hint}`)) return true;
    if (!hint.includes("/")) {
      if (hint.includes(".") && hint === base && !sharedNames.has(base)) return true;
      continue;
    }
    // A folder: relative ones hold the path directly; an absolute one ends with its folders.
    if (path.startsWith(`${hint}/`)) return true;
    const segments = path.split("/").slice(0, -1);
    for (let depth = segments.length; depth >= 2; depth -= 1) {
      if (hint.endsWith(`/${segments.slice(0, depth).join("/")}`)) return true;
    }
  }
  return false;
}

// One atom per agent set, so the overview reads every agent's (cached) answer in one place.
const projectCheckpointsFamily = Atom.family((key: string) => {
  const refs = key === "" ? [] : key.split("\n").map(parseThreadKey);
  return Atom.make((get) => refs.map((ref) => get(threadCheckpointsAtom(ref))));
});

/** Every listed agent's checkpoint answer, in `refs` order. */
export function projectCheckpointsAtom(refs: ReadonlyArray<ScopedThreadRef>) {
  return projectCheckpointsFamily(refs.map(threadKey).join("\n"));
}

const statsCache = new WeakMap<object, ThreadChangeStats>();

/** What a thread's turns changed, file by file. Cached per answer, so rows can call it freely. */
export function threadChangeStats(
  projection: Pick<OrchestrationV2ThreadProjection, "checkpoints" | "checkpointScopes"> & {
    readonly editedPaths?: OrchestrationV2ThreadEditedPaths | null;
  },
): ThreadChangeStats {
  const cached = statsCache.get(projection);
  if (cached !== undefined) return cached;
  const summaries = deriveThreadCheckpointSummaries({
    checkpoints: projection.checkpoints,
    checkpointScopes: projection.checkpointScopes,
    messages: [],
  }).toSorted((left, right) => left.checkpointTurnCount - right.checkpointTurnCount);
  const files = new Map<string, ReviewFileChange>();
  let additions = 0;
  let deletions = 0;
  let changedTurns = 0;
  let latestChangedRunId: RunId | null = null;
  let partial = false;
  const others = new Set<string>();
  const editedRuns = projection.editedPaths?.runs ?? null;
  let sharedNames: ReadonlySet<string> = new Set();
  const add = (path: string, change: { additions: number; deletions: number }, runId: RunId) => {
    const hints = editedRuns === null ? null : (editedRuns[runId] ?? []);
    if (hints !== null && !isOwnEdit(path, hints, sharedNames)) {
      others.add(path);
      return false;
    }
    additions += change.additions;
    deletions += change.deletions;
    const previous = files.get(path);
    files.set(path, {
      path,
      additions: (previous?.additions ?? 0) + change.additions,
      deletions: (previous?.deletions ?? 0) + change.deletions,
      turns: (previous?.turns ?? 0) + 1,
      lastRunId: runId,
    });
    return true;
  };
  for (const summary of summaries) {
    const changes = turnChanges(summary);
    if (changes.totals.count === 0) continue;
    if ((summary.filesTotal?.count ?? 0) > summary.files.length) partial = true;
    const names = new Map<string, number>();
    const countName = (path: string) => {
      const name = path.slice(path.lastIndexOf("/") + 1);
      names.set(name, (names.get(name) ?? 0) + 1);
    };
    for (const file of changes.rootFiles) countName(file.path);
    for (const repository of changes.repositories) {
      for (const file of repository.files) countName(file.path);
    }
    sharedNames = new Set([...names].filter(([, count]) => count > 1).map(([name]) => name));
    let own = false;
    for (const file of changes.rootFiles) own = add(file.path, file, summary.runId) || own;
    for (const repository of changes.repositories) {
      if ((repository.filesTotal?.count ?? 0) > repository.files.length) partial = true;
      const folder = repository.relativePath ?? repository.name;
      for (const file of repository.files) {
        own = add(repositoryFilePath(folder, file.path), file, summary.runId) || own;
      }
    }
    if (!own) continue;
    changedTurns += 1;
    latestChangedRunId = summary.runId;
  }
  for (const path of files.keys()) others.delete(path);
  const stats: ThreadChangeStats =
    changedTurns === 0
      ? others.size === 0
        ? EMPTY_THREAD_CHANGE_STATS
        : { ...EMPTY_THREAD_CHANGE_STATS, othersFiles: others.size }
      : {
          files: [...files.values()].toSorted((left, right) => left.path.localeCompare(right.path)),
          additions,
          deletions,
          changedTurns,
          latestChangedRunId,
          partial,
          othersFiles: others.size,
        };
  statsCache.set(projection, stats);
  return stats;
}

/** One agent's part in a file the project overview lists. */
export interface ReviewFileAgent {
  readonly ref: ScopedThreadRef;
  readonly title: string;
  readonly change: ReviewFileChange;
}

export interface ReviewProjectFile {
  readonly path: string;
  readonly additions: number;
  readonly deletions: number;
  readonly agents: ReadonlyArray<ReviewFileAgent>;
}

export interface ReviewProjectSummary {
  readonly files: ReadonlyArray<ReviewProjectFile>;
  readonly additions: number;
  readonly deletions: number;
  /** Agents whose stats loaded and changed at least one file. */
  readonly changedAgents: number;
}

/** Files every loaded agent touched, most-shared first, then by size. */
export function summarizeProjectChanges(
  agents: ReadonlyArray<{
    readonly ref: ScopedThreadRef;
    readonly title: string;
    readonly stats: ThreadChangeStats;
  }>,
): ReviewProjectSummary {
  const files = new Map<
    string,
    { additions: number; deletions: number; agents: ReviewFileAgent[] }
  >();
  let additions = 0;
  let deletions = 0;
  let changedAgents = 0;
  for (const agent of agents) {
    if (agent.stats.changedTurns === 0) continue;
    changedAgents += 1;
    additions += agent.stats.additions;
    deletions += agent.stats.deletions;
    for (const change of agent.stats.files) {
      const entry = files.get(change.path) ?? { additions: 0, deletions: 0, agents: [] };
      entry.additions += change.additions;
      entry.deletions += change.deletions;
      entry.agents.push({ ref: agent.ref, title: agent.title, change });
      files.set(change.path, entry);
    }
  }
  return {
    files: [...files.entries()]
      .map(([path, entry]) => ({ path, ...entry }))
      .toSorted(
        (left, right) =>
          right.agents.length - left.agents.length ||
          right.additions + right.deletions - (left.additions + left.deletions) ||
          left.path.localeCompare(right.path),
      ),
    additions,
    deletions,
    changedAgents,
  };
}
