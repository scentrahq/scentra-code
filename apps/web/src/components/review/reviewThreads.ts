import type { EnvironmentThreadShell } from "@scentra/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@scentra/client-runtime/state/thread-sort";
import {
  hasUnseenCompletion,
  resolveThreadListStatus,
} from "@scentra/client-runtime/state/thread-status";
import type { ScopedThreadRef } from "@scentra/contracts";

/** The overview reads at most this many agents, newest first, so huge projects stay quick. */
export const OVERVIEW_AGENT_LIMIT = 60;

/**
 * Agents a review lists: the project's threads, user- or agent-started, newest activity first.
 * Subagents edit inside their parent's turns and side chats edit nothing, so both are left out.
 */
export function reviewableThreads(
  threads: ReadonlyArray<EnvironmentThreadShell>,
): ReadonlyArray<EnvironmentThreadShell> {
  return threads
    .filter(
      (thread) =>
        thread.archivedAt === null &&
        thread.deletedAt === null &&
        thread.lineage.relationshipToParent !== "subagent" &&
        thread.lineage.sideChat !== true,
    )
    .map((thread) => ({ thread, activity: activityMs(thread) }))
    .toSorted((left, right) => right.activity - left.activity)
    .map(({ thread }) => thread);
}

function activityMs(thread: EnvironmentThreadShell): number {
  const timestamp = resolveThreadActivityTimestamp(thread);
  const parsed = timestamp === null ? Number.NaN : Date.parse(timestamp);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function threadActivityTimestamp(thread: EnvironmentThreadShell): string | null {
  return resolveThreadActivityTimestamp(thread);
}

/** A thread that never ran has no checkpoints, so it needs no stats request. */
export function threadHasRun(thread: EnvironmentThreadShell): boolean {
  return thread.latestRun !== null;
}

export function threadStartedByAgent(thread: EnvironmentThreadShell): boolean {
  return thread.source.createdBy === "agent" || thread.workflowRun !== null;
}

export function shellRef(thread: Pick<EnvironmentThreadShell, "environmentId" | "id">) {
  return { environmentId: thread.environmentId, threadId: thread.id } satisfies ScopedThreadRef;
}

export type ReviewThreadTone = "working" | "attention" | "failed" | "done" | "idle" | "offline";

/** The one dot a review row shows for a thread's state. */
export function reviewThreadTone(thread: EnvironmentThreadShell): ReviewThreadTone {
  const status = resolveThreadListStatus(thread);
  switch (status) {
    case "preparing":
    case "working":
      return "working";
    case "approval":
    case "input":
    case "action":
    case "request":
      return "attention";
    case "failed":
    case "limited":
      return "failed";
    case "connecting":
    case "reconnecting":
    case "offline":
      return "offline";
    case "waiting":
      return "idle";
    case "ready":
      return hasUnseenCompletion(thread) ? "done" : "idle";
  }
}
