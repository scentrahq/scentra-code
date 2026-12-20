import type { EnvironmentThreadShell } from "@scentra/client-runtime/state/models";
import { isListedThreadLineage } from "@scentra/contracts";

import { useVisibleThreadShells } from "../../state/entities";
import { crewIdentities, threadPersona, type CrewIdentity } from "../crew/crewIdentity";
import { crewTitlePrefix } from "../crew/crewModel";
import { rosterIdentity, rosterKey, type RosterEntry, useRoster } from "./employeeRoster";

/**
 * Scentra Code's threads as people you text. Only the threads you started count: an agent's
 * own subagents, side chats, workflow steps and delegated tasks stay out of the inbox.
 */
export function isInboxThread(
  thread: Pick<
    EnvironmentThreadShell,
    "archivedAt" | "deletedAt" | "lineage" | "delegatedFrom" | "workflowRun"
  >,
): boolean {
  return (
    thread.archivedAt === null &&
    thread.deletedAt === null &&
    isListedThreadLineage(thread.lineage) &&
    thread.delegatedFrom == null &&
    thread.workflowRun == null
  );
}

/**
 * Every inbox thread's name and avatar, by title. Names go out oldest thread first, so a thread
 * keeps its name as new ones arrive.
 */
export function threadPersonas(
  threads: ReadonlyArray<Pick<EnvironmentThreadShell, "title" | "createdAt">>,
): ReadonlyMap<string, CrewIdentity> {
  const titles = threads
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((thread) => thread.title);
  return crewIdentities(titles, crewTitlePrefix(titles));
}

interface ThreadRef {
  readonly environmentId: string;
  readonly threadId: string;
}

/** One thread's identity: the one you gave it when you hired it, else the generated one. */
export function resolvePersona(
  ref: ThreadRef | null,
  title: string,
  personas: ReadonlyMap<string, CrewIdentity>,
  roster: Readonly<Record<string, RosterEntry>>,
): CrewIdentity {
  const generated = personas.get(title) ?? threadPersona(title);
  const hired = ref ? roster[rosterKey(ref)] : undefined;
  return hired ? rosterIdentity(hired, title, generated) : generated;
}

export function useThreadPersonas(): ReadonlyMap<string, CrewIdentity> {
  return threadPersonas(useVisibleThreadShells().filter(isInboxThread));
}

/** One thread's name and avatar, the same as the inbox shows. */
export function usePersona(title: string, ref: ThreadRef | null = null): CrewIdentity | null {
  const personas = useThreadPersonas();
  const [roster] = useRoster();
  if (title.trim().length === 0) return null;
  return resolvePersona(ref, title, personas, roster);
}
