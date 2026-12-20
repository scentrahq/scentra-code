import {
  EnvironmentId,
  ProjectId,
  ThreadId,
  type ScopedProjectRef,
  type ScopedThreadRef,
} from "@scentra/contracts";

/**
 * `/review` search params. `environmentId` + `projectId` pick the project; `threadId` picks an
 * agent in it. `threadEnvironmentId` is set only when the agent runs on another environment than
 * the project ref names (a project grouped across machines). A thread alone opens its project.
 */
export interface ReviewSearch {
  readonly environmentId?: EnvironmentId | undefined;
  readonly projectId?: ProjectId | undefined;
  readonly threadId?: ThreadId | undefined;
  readonly threadEnvironmentId?: EnvironmentId | undefined;
}

const PARAM_MAX = 200;

function readParam(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" || trimmed.length > PARAM_MAX ? undefined : trimmed;
}

function brand<A>(value: string | undefined, make: (value: string) => A): A | undefined {
  return value === undefined ? undefined : make(value);
}

export function reviewSearchFromUrl(raw: Record<string, unknown>): ReviewSearch {
  return {
    environmentId: brand(readParam(raw.environmentId), EnvironmentId.make),
    projectId: brand(readParam(raw.projectId), ProjectId.make),
    threadId: brand(readParam(raw.threadId), ThreadId.make),
    threadEnvironmentId: brand(readParam(raw.threadEnvironmentId), EnvironmentId.make),
  };
}

/** Link props for a project's review: `<Link {...reviewProjectLink(ref)} />` or `navigate(...)`. */
export function reviewProjectLink(project: ScopedProjectRef) {
  return {
    to: "/review",
    search: { environmentId: project.environmentId, projectId: project.projectId },
  } as const;
}

/**
 * Link props for one agent's review. Without `project` the page finds the thread's own project.
 */
export function reviewThreadLink(thread: ScopedThreadRef, project?: ScopedProjectRef | null) {
  const projectEnvironmentId = project?.environmentId ?? thread.environmentId;
  return {
    to: "/review",
    search: {
      environmentId: projectEnvironmentId,
      ...(project ? { projectId: project.projectId } : {}),
      threadId: thread.threadId,
      ...(thread.environmentId === projectEnvironmentId
        ? {}
        : { threadEnvironmentId: thread.environmentId }),
    },
  } as const;
}
