import { presentThreadShell } from "@scentra/client-runtime/state/models";
import { isShownUnderParent } from "@scentra/client-runtime/state/threads";
import { threadKey } from "@scentra/client-runtime/state/entities";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@scentra/client-runtime/state/thread-status";
import type { EnvironmentId } from "@scentra/contracts";
import * as Option from "effect/Option";
import type { AtomRegistry } from "effect/reactivity";

import { environmentSummaries } from "./state/presentation";
import { environmentShell } from "./state/shell";
import { environmentThreadShells } from "./state/threads";

type AlertStatus = "input" | "failed" | "done" | "working";
type AlertThread = {
  id: string;
  title: string;
  project: string | null;
  status: AlertStatus;
  since: number;
};

const PUBLISH_DEBOUNCE_MS = 400;

function alertStatusOf(status: string, unseenDone: boolean): AlertStatus | null {
  switch (status) {
    case "input":
    case "approval":
    case "action":
    case "request":
      return "input";
    case "failed":
    case "limited":
      return "failed";
    case "preparing":
    case "working":
      return "working";
    default:
      return unseenDone ? "done" : null;
  }
}

/**
 * Scentra Code: tells the desktop host which threads need the user (the same states the
 * sidebar colours), so the Scentra desktop app can list them in its Dock and menu bar.
 * Runs whether or not in-app notifications are on.
 */
export function startScentraAlertsPublisher(registry: AtomRegistry.AtomRegistry): () => void {
  const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;
  const publish = bridge?.setScentraAlerts;
  if (!publish) return () => {};

  const sinceByKey = new Map<string, { status: AlertStatus; since: number }>();
  let lastPayload = "";
  let timer: ReturnType<typeof setTimeout> | null = null;

  const collect = (): AlertThread[] => {
    const hidden = registry.get(environmentThreadShells.hiddenThreadKeysAtom);
    const delegatedUnderParent = registry.get(environmentThreadShells.delegatedUnderParentAtom);
    const out: AlertThread[] = [];
    const seen = new Set<string>();
    for (const environmentId of registry.get(environmentSummaries.environmentIdsAtom)) {
      const shell = registry.get(environmentShell.stateValueAtom(environmentId));
      if (shell.status !== "live" || Option.isNone(shell.snapshot)) continue;
      const { threads, projects } = shell.snapshot.value;
      const projectTitle = new Map(projects.map((project) => [project.id, project.title] as const));
      for (const raw of threads) {
        const key = threadKey({ environmentId: environmentId as EnvironmentId, threadId: raw.id });
        if (hidden.has(key) || raw.archivedAt != null) continue;
        if (
          isShownUnderParent(
            { environmentId: environmentId as EnvironmentId, threadId: raw.id },
            raw.lineage,
            delegatedUnderParent,
          )
        ) {
          continue;
        }
        const thread = presentThreadShell(environmentId as EnvironmentId, raw, null);
        const status = alertStatusOf(
          resolveThreadListRowStatus(thread),
          hasUnseenCompletion(thread),
        );
        if (status === null) continue;
        seen.add(key);
        const prior = sinceByKey.get(key);
        const since = prior?.status === status ? prior.since : Date.now();
        sinceByKey.set(key, { status, since });
        out.push({
          id: `${environmentId}:${raw.id}`,
          title: thread.title,
          project: projectTitle.get(thread.projectId) ?? null,
          status,
          since,
        });
      }
    }
    for (const key of sinceByKey.keys()) if (!seen.has(key)) sinceByKey.delete(key);
    return out;
  };

  const flush = () => {
    timer = null;
    const threads = collect();
    const payload = JSON.stringify(threads);
    if (payload === lastPayload) return;
    lastPayload = payload;
    void publish({ threads }).catch(() => undefined);
  };
  const schedule = () => {
    if (timer === null) timer = setTimeout(flush, PUBLISH_DEBOUNCE_MS);
  };

  const shellSubscriptions = new Map<string, () => void>();
  const syncEnvironments = () => {
    const ids = new Set(registry.get(environmentSummaries.environmentIdsAtom));
    for (const [id, unsubscribe] of shellSubscriptions) {
      if (ids.has(id as EnvironmentId)) continue;
      unsubscribe();
      shellSubscriptions.delete(id);
    }
    for (const id of ids) {
      if (shellSubscriptions.has(id)) continue;
      shellSubscriptions.set(
        id,
        registry.subscribe(environmentShell.stateValueAtom(id), schedule, { immediate: true }),
      );
    }
    schedule();
  };

  const unsubscribers = [
    registry.subscribe(environmentSummaries.environmentIdsAtom, syncEnvironments, {
      immediate: true,
    }),
    registry.subscribe(environmentThreadShells.hiddenThreadKeysAtom, schedule),
    registry.subscribe(environmentThreadShells.delegatedUnderParentAtom, schedule),
  ];
  return () => {
    if (timer !== null) clearTimeout(timer);
    for (const unsubscribe of unsubscribers) unsubscribe();
    for (const unsubscribe of shellSubscriptions.values()) unsubscribe();
    shellSubscriptions.clear();
  };
}
