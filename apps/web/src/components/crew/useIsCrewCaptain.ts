import type {
  EnvironmentId,
  OrchestrationV2ThreadLinks,
  ProjectId,
  ThreadId,
} from "@scentra/contracts";

import { useEnvironmentQueryData } from "../../state/query";
import { projectThreadLinks } from "../../state/threadLinks";
import { buildCrewModel } from "./crewModel";

const captainsByLinks = new WeakMap<OrchestrationV2ThreadLinks, ReadonlySet<ThreadId>>();

/** The captain threads in one project's agent messages; computed once per answer. */
export function captainIdsOf(links: OrchestrationV2ThreadLinks): ReadonlySet<ThreadId> {
  const cached = captainsByLinks.get(links);
  if (cached !== undefined) return cached;
  const ids = new Set<ThreadId>();
  for (const edge of links.edges) {
    ids.add(edge.senderThreadId);
    ids.add(edge.recipientThreadId);
  }
  const model = buildCrewModel(
    [...ids].map((id) => ({ id, title: "", status: "idle", updatedAt: "" })),
    links,
  );
  const captains = new Set(model.captains.map((captain) => captain.id));
  captainsByLinks.set(links, captains);
  return captains;
}

/** Whether a sidebar thread directs a crew, so its row can wear a crown. */
export function useIsCrewCaptain(
  environmentId: EnvironmentId,
  projectId: ProjectId,
  threadId: ThreadId,
): boolean {
  const links = useEnvironmentQueryData(
    projectThreadLinks({ environmentId, input: { projectIds: [projectId] } }),
  );
  return links === null ? false : captainIdsOf(links).has(threadId);
}
