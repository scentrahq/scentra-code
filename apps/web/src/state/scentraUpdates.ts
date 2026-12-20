import type { EnvironmentProject } from "@scentra/client-runtime/state/shell";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "@scentra/client-runtime/state/runtime";
import { WS_METHODS } from "@scentra/contracts";

import { connectionAtomRuntime } from "../connection/runtime";
import { isHiddenUpstreamProject } from "../lib/hiddenUpstreamRepositories";
import { useProjects } from "./entities";
import { useEnvironmentQuery } from "./query";

/** Each read runs `git fetch`, so a mounted reader asks at most this often; Refresh asks now. */
export const SCENTRA_UPDATES_REFRESH_INTERVAL_MS = 15 * 60_000;

/** The checkout the live install is built from, so it is picked first. */
const PREFERRED_CHECKOUT_SUFFIX = "/desktop/tools/scentracode";
const UPSTREAM_CANONICAL_KEY = "github.com/scentrahq/scentra-code";

/** Commits on scentrahq/scentra-code `main` that one checkout's `main` does not have. */
export const scentraUpdatesQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:review:upstream-updates",
  tag: WS_METHODS.reviewGetUpstreamUpdates,
  staleTimeMs: SCENTRA_UPDATES_REFRESH_INTERVAL_MS,
  refreshIntervalMs: SCENTRA_UPDATES_REFRESH_INTERVAL_MS,
});

function checkoutRank(project: EnvironmentProject): number {
  const root = project.workspaceRoot.replace(/\/+$/, "").toLowerCase();
  if (root.endsWith(PREFERRED_CHECKOUT_SUFFIX)) return 0;
  const identity = project.repositoryIdentity;
  const upstream =
    identity?.canonicalKey.toLowerCase() === UPSTREAM_CANONICAL_KEY ||
    identity?.origin?.canonicalKey.toLowerCase() === UPSTREAM_CANONICAL_KEY;
  return upstream ? 1 : 2;
}

/**
 * Scentra Code checkouts that can be compared with upstream, the live install's source first. The
 * server confirms each has a scentrahq/scentra-code remote; one without says so on the page.
 */
export function scentraUpdateProjects(
  projects: ReadonlyArray<EnvironmentProject>,
): ReadonlyArray<EnvironmentProject> {
  const seen = new Set<string>();
  return projects
    .filter((project) => !project.isScratch && isHiddenUpstreamProject(project))
    .toSorted(
      (left, right) =>
        checkoutRank(left) - checkoutRank(right) ||
        left.title.localeCompare(right.title) ||
        left.workspaceRoot.localeCompare(right.workspaceRoot),
    )
    .filter((project) => {
      const key = `${project.environmentId}\u0000${project.workspaceRoot}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function useScentraUpdateProjects(): ReadonlyArray<EnvironmentProject> {
  return scentraUpdateProjects(useProjects());
}

export function scentraUpdatesTarget(project: EnvironmentProject) {
  return { environmentId: project.environmentId, input: { cwd: project.workspaceRoot } };
}

/**
 * Unpulled upstream commits in the preferred Scentra Code checkout, for a badge; null while unknown.
 * Shares the page's read, so it fetches at most once per `SCENTRA_UPDATES_REFRESH_INTERVAL_MS`.
 */
export function useScentraUnpulledCount(): number | null {
  const [project] = useScentraUpdateProjects();
  const query = useEnvironmentQuery(
    project ? scentraUpdatesQuery(scentraUpdatesTarget(project)) : null,
  );
  return query.data?.status === "ready" ? query.data.count : null;
}

/** How often a running Scentra Code sync is polled for its phase. */
export const SCENTRA_SYNC_POLL_MS = 2_000;

/**
 * Whether the server's own checkout can merge Scentra Code's main, and the last sync's status. Polls
 * only while a sync runs; the server's last answer before it restarts keeps the poll going.
 */
export const scentraSyncQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:review:scentra-sync",
  tag: WS_METHODS.reviewGetScentraSync,
  staleTimeMs: SCENTRA_SYNC_POLL_MS,
  refreshIntervalMs: SCENTRA_SYNC_POLL_MS,
  isFinal: (result) => result.status?.running !== true,
});

/** Starts the detached merge of Scentra Code's main into Scentra Code, then rebuild and restart. */
export const scentraSyncStart = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:review:scentra-sync-start",
  tag: WS_METHODS.reviewStartScentraSync,
});
