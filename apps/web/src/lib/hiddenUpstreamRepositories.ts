import type { RepositoryIdentity } from "@scentra/contracts";

/**
 * Repositories the Issues and Pull requests pages leave out. Scentra Code is built from a Scentra Code
 * checkout, so its projects include `scentracode` clones whose upstream issues and pull requests are
 * noise there; upstream changes are followed on the Scentra updates page instead. Threads keep their
 * linked items, since only those two pages hide them.
 */
const HIDDEN_UPSTREAM_REPOSITORY_NAMES: ReadonlySet<string> = new Set(["scentracode"]);

/** True for `owner/scentracode`, `host/group/scentracode` or a bare `scentracode`, from any owner or host. */
export function isHiddenUpstreamRepository(repository: string | null | undefined): boolean {
  if (!repository) return false;
  const name = repository
    .trim()
    .replace(/\.git$/i, "")
    .split("/")
    .findLast((segment) => segment.length > 0);
  return name !== undefined && HIDDEN_UPSTREAM_REPOSITORY_NAMES.has(name.toLowerCase());
}

/** A project whose checkout, or the repository it was forked from, is a hidden upstream. */
export function isHiddenUpstreamProject(project: {
  readonly repositoryIdentity?: RepositoryIdentity | null | undefined;
}): boolean {
  const identity = project.repositoryIdentity;
  if (!identity) return false;
  return (
    isHiddenUpstreamRepository(identity.name) ||
    isHiddenUpstreamRepository(identity.canonicalKey) ||
    isHiddenUpstreamRepository(identity.origin?.canonicalKey)
  );
}
