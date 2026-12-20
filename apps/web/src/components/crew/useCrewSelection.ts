import type { EnvironmentProject } from "@scentra/client-runtime/state/models";
import type { EnvironmentId, ProjectId } from "@scentra/contracts";
import * as Schema from "effect/Schema";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { useEnvironmentQuery } from "../../state/query";
import { projectCrewActivity } from "../../state/threadLinks";
import { buildCrewActivityModel } from "./crewActivityModel";

const LastCrewProject = Schema.NullOr(Schema.String);

export const crewProjectKey = (project: Pick<EnvironmentProject, "environmentId" | "id">) =>
  `${project.environmentId}:${project.id}`;

/**
 * The project whose crew to show, and that crew's live activity. The project comes from the
 * link when it names one, then the last one picked, then the one with the most threads. The
 * Crew page and the sidebar share it, so both show the same crew.
 */
export function useCrewSelection(search: {
  readonly environmentId?: EnvironmentId | undefined;
  readonly projectId?: ProjectId | undefined;
}) {
  // The minute clock is UTC without a zone suffix.
  const now = Date.parse(`${useNowMinute()}Z`);
  const shells = useVisibleThreadShells();
  const threadCount = new Map<string, number>();
  for (const shell of shells) {
    const key = `${shell.environmentId}:${shell.projectId}`;
    threadCount.set(key, (threadCount.get(key) ?? 0) + 1);
  }
  const projects = useProjects()
    .filter((project) => project.isScratch !== true)
    .toSorted(
      (a, b) =>
        (threadCount.get(crewProjectKey(b)) ?? 0) - (threadCount.get(crewProjectKey(a)) ?? 0),
    );
  const [lastProject, setLastProject] = useLocalStorage(
    "scentra-code:crew-project",
    null,
    LastCrewProject,
  );
  const selected =
    projects.find(
      (project) =>
        project.environmentId === search.environmentId && project.id === search.projectId,
    ) ??
    projects.find((project) => crewProjectKey(project) === lastProject) ??
    projects[0] ??
    null;

  const query = useEnvironmentQuery(
    selected === null
      ? null
      : projectCrewActivity({
          environmentId: selected.environmentId,
          input: { projectIds: [selected.id] },
        }),
  );
  const activity = query.data;
  const model = activity === null ? null : buildCrewActivityModel(activity, now);
  return { now, shells, projects, selected, setLastProject, query, activity, model };
}
