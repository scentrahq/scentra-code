import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@scentra/client-runtime/state/thread-status";
import type { EnvironmentThreadShell } from "@scentra/client-runtime/state/models";
import { isListedThreadLineage, type EnvironmentId, type ProjectId } from "@scentra/contracts";

import { useVisibleThreadShells } from "../../state/entities";
import { useEnvironmentQuery } from "../../state/query";
import { projectThreadLinks } from "../../state/threadLinks";
import { buildCrewModel, type CrewModel, type CrewStatus, type CrewThread } from "./crewModel";

/** The sidebar's colours for one thread: what it needs from the user, if anything. */
export function crewStatusOf(thread: EnvironmentThreadShell): CrewStatus {
  switch (resolveThreadListRowStatus(thread)) {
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
      return hasUnseenCompletion(thread) ? "done" : "idle";
  }
}

export interface ProjectCrew {
  readonly model: CrewModel;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly refresh: () => void;
}

export function useProjectCrew(
  project: { readonly environmentId: EnvironmentId; readonly id: ProjectId } | null,
): ProjectCrew {
  const shells = useVisibleThreadShells(project !== null);
  const query = useEnvironmentQuery(
    project === null
      ? null
      : projectThreadLinks({
          environmentId: project.environmentId,
          input: { projectIds: [project.id] },
        }),
  );
  const threads: CrewThread[] =
    project === null
      ? []
      : shells
          .filter(
            (shell) =>
              shell.environmentId === project.environmentId &&
              shell.projectId === project.id &&
              shell.archivedAt === null &&
              isListedThreadLineage(shell.lineage),
          )
          .map((shell) => ({
            id: shell.id,
            title: shell.title,
            status: crewStatusOf(shell),
            updatedAt: shell.updatedAt,
          }));
  const model = buildCrewModel(threads, query.data);
  return { model, isPending: query.isPending, error: query.error, refresh: query.refresh };
}
