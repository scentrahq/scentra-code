import * as Schema from "effect/Schema";
import {
  GitRefName,
  NonBlankString,
  NonNegativeInt,
  TrimmedNonEmptyString,
} from "./baseSchemas.ts";
import { GitCommandError } from "./git.ts";
import { VcsError } from "./vcs.ts";

// An object id or HEAD, never an option-looking ref, since it is passed to git as a revision.
const ReviewMergeBase = Schema.String.check(
  Schema.isPattern(/^(?:[0-9a-f]{40}|[0-9a-f]{64}|HEAD)$/),
);

export const ReviewDiffChangeType = Schema.Literals([
  "change",
  "rename-pure",
  "rename-changed",
  "new",
  "deleted",
]);
export type ReviewDiffChangeType = typeof ReviewDiffChangeType.Type;

export const ReviewDiffPreviewInput = Schema.Struct({
  cwd: NonBlankString,
  baseRef: Schema.optional(GitRefName),
  // A branch-range file read reuses its preview's merge base instead of resolving it again.
  mergeBase: Schema.optionalKey(ReviewMergeBase),
  commitSha: Schema.optional(TrimmedNonEmptyString),
  ignoreWhitespace: Schema.optionalKey(Schema.Boolean),
  sourceKind: Schema.optionalKey(Schema.Literals(["working-tree", "branch-range"])),
  trackedOnly: Schema.optionalKey(Schema.Boolean),
  /** From a trackedOnly result, so the complete read adds only the untracked files. */
  completionToken: Schema.optionalKey(Schema.String),
  /** Opt into delta completion responses instead of resending tracked files. */
  completionDelta: Schema.optionalKey(Schema.Boolean),
  /** Attach per-file content fingerprints so patch caches survive unchanged refreshes. */
  includeFileFingerprints: Schema.optionalKey(Schema.Boolean),
  metadataOnly: Schema.optionalKey(Schema.Boolean),
  file: Schema.optionalKey(
    Schema.Struct({
      path: Schema.NonEmptyString,
      previousPath: Schema.NullOr(Schema.NonEmptyString),
      sourceKind: Schema.Literals(["working-tree", "branch-range", "commit"]),
      // The preview's change type; the server still confirms a tracked path before relying on it.
      changeType: Schema.optionalKey(ReviewDiffChangeType),
    }),
  ),
});
export type ReviewDiffPreviewInput = typeof ReviewDiffPreviewInput.Type;

export const ReviewBranchCommitsInput = Schema.Struct({
  cwd: NonBlankString,
  baseRef: Schema.optional(GitRefName),
});
export type ReviewBranchCommitsInput = typeof ReviewBranchCommitsInput.Type;

export const ReviewBranchCommitsResult = Schema.Struct({
  commits: Schema.Array(
    Schema.Struct({
      sha: Schema.String,
      subject: Schema.String,
      committedAt: Schema.String,
    }),
  ),
  truncated: Schema.Boolean,
});
export type ReviewBranchCommitsResult = typeof ReviewBranchCommitsResult.Type;

export const ReviewDiffPreviewSourceKind = Schema.Literals([
  "working-tree",
  "branch-range",
  "commit",
]);
export type ReviewDiffPreviewSourceKind = typeof ReviewDiffPreviewSourceKind.Type;

export const ReviewDiffFileStat = Schema.Struct({
  path: Schema.String,
  previousPath: Schema.NullOr(Schema.String),
  // Older servers omit it.
  changeType: Schema.optionalKey(ReviewDiffChangeType),
  additions: Schema.Number,
  deletions: Schema.Number,
  // Content identity for patch cache invalidation; present only when requested.
  fingerprint: Schema.optionalKey(TrimmedNonEmptyString),
});
export type ReviewDiffFileStat = typeof ReviewDiffFileStat.Type;

export const ReviewDiffPreviewSource = Schema.Struct({
  id: TrimmedNonEmptyString,
  kind: ReviewDiffPreviewSourceKind,
  title: TrimmedNonEmptyString,
  commitSubject: Schema.optionalKey(TrimmedNonEmptyString),
  baseRef: Schema.NullOr(GitRefName),
  headRef: Schema.NullOr(GitRefName),
  // Branch-range only; older servers omit it.
  mergeBase: Schema.optionalKey(ReviewMergeBase),
  diff: Schema.String,
  diffHash: TrimmedNonEmptyString,
  truncated: Schema.Boolean,
  patchesDeferred: Schema.optionalKey(Schema.Boolean),
  files: Schema.optionalKey(Schema.Array(ReviewDiffFileStat)),
});
export type ReviewDiffPreviewSource = typeof ReviewDiffPreviewSource.Type;

export const ReviewDiffFileContentsInput = Schema.Struct({
  cwd: NonBlankString,
  sourceKind: ReviewDiffPreviewSourceKind,
  changeType: ReviewDiffChangeType,
  baseRef: Schema.NullOr(GitRefName),
  headRef: Schema.NullOr(GitRefName),
  oldPath: Schema.NonEmptyString,
  newPath: Schema.NonEmptyString,
});
export type ReviewDiffFileContentsInput = typeof ReviewDiffFileContentsInput.Type;

export const ReviewDiffFileContentsResult = Schema.Struct({
  oldContents: Schema.String,
  newContents: Schema.String,
});
export type ReviewDiffFileContentsResult = typeof ReviewDiffFileContentsResult.Type;

export const ReviewDiffPreviewResult = Schema.Struct({
  cwd: NonBlankString,
  generatedAt: Schema.DateTimeUtc,
  sources: Schema.Array(ReviewDiffPreviewSource),
  incomplete: Schema.optionalKey(Schema.Boolean),
  completionToken: Schema.optionalKey(Schema.String),
  completionMode: Schema.optionalKey(Schema.Literals(["unchanged", "append-files"])),
});
export type ReviewDiffPreviewResult = typeof ReviewDiffPreviewResult.Type;

export const ReviewDiffPreviewError = Schema.Union([VcsError, GitCommandError]);
export type ReviewDiffPreviewError = typeof ReviewDiffPreviewError.Type;

/** Commits on Scentra Code's upstream `main` that a checkout's local `main` does not have yet. */
export const ReviewUpstreamUpdatesInput = Schema.Struct({
  cwd: NonBlankString,
  /** Skip `git fetch` and read the remote-tracking ref as last fetched. */
  skipFetch: Schema.optional(Schema.Boolean),
});
export type ReviewUpstreamUpdatesInput = typeof ReviewUpstreamUpdatesInput.Type;

export const ReviewUpstreamCommit = Schema.Struct({
  sha: TrimmedNonEmptyString,
  shortSha: TrimmedNonEmptyString,
  subject: Schema.String,
  /** The first lines of the message body; empty when the commit has none. */
  body: Schema.String,
  authorName: Schema.String,
  committedAt: Schema.String,
  filesChanged: NonNegativeInt,
  insertions: NonNegativeInt,
  deletions: NonNegativeInt,
  /** Parsed from a trailing `(#12345)` in the subject. */
  pullRequestNumber: Schema.NullOr(NonNegativeInt),
});
export type ReviewUpstreamCommit = typeof ReviewUpstreamCommit.Type;

export const ReviewUpstreamUpdatesStatus = Schema.Literals([
  "ready",
  "not-a-repository",
  "no-upstream-remote",
  "no-upstream-ref",
]);
export type ReviewUpstreamUpdatesStatus = typeof ReviewUpstreamUpdatesStatus.Type;

export const ReviewUpstreamUpdatesResult = Schema.Struct({
  status: ReviewUpstreamUpdatesStatus,
  /** The remote pointing at github.com/scentrahq/scentra-code, normally `upstream`. */
  remoteName: Schema.NullOr(Schema.String),
  /** `main`, or `HEAD` when the checkout has no local `main` branch. */
  localRef: Schema.String,
  localMainSha: Schema.NullOr(Schema.String),
  upstreamMainSha: Schema.NullOr(Schema.String),
  /** Newest first, capped; `count` is the full number. */
  commits: Schema.Array(ReviewUpstreamCommit),
  count: NonNegativeInt,
  truncated: Schema.Boolean,
  /** When this answer's fetch succeeded; null when it was skipped or failed. */
  fetchedAt: Schema.NullOr(Schema.String),
  /** Why the fetch failed, such as being offline. The list then reflects the last fetch. */
  fetchError: Schema.NullOr(Schema.String),
});
export type ReviewUpstreamUpdatesResult = typeof ReviewUpstreamUpdatesResult.Type;

/** Steps of `scripts/scentra-sync-scentra.sh`, which merges Scentra Code's main into Scentra Code. */
export const ScentraSyncPhase = Schema.Literals([
  "preparing",
  "committing",
  "fetching",
  "merging",
  "resolving",
  "verifying",
  "applying",
  "installing",
  "building",
  "rolling-back",
  "restarting",
  "done",
  "failed",
]);
export type ScentraSyncPhase = typeof ScentraSyncPhase.Type;

/** The sync script's last written status. */
export const ScentraSyncStatus = Schema.Struct({
  phase: ScentraSyncPhase,
  message: Schema.String,
  startedAt: Schema.NullOr(Schema.String),
  finishedAt: Schema.NullOr(Schema.String),
  /** The checkout's commit before the merge, after local changes were committed. */
  fromSha: Schema.NullOr(Schema.String),
  /** The upstream `main` commit being merged. */
  toSha: Schema.NullOr(Schema.String),
  mergedCommits: Schema.NullOr(NonNegativeInt),
  /** Files that conflicted, or that the secrets guard refused to commit. */
  conflicts: Schema.Array(Schema.String),
  error: Schema.NullOr(Schema.String),
  /** The script is still running: its phase is not final and its process is alive. */
  running: Schema.Boolean,
});
export type ScentraSyncStatus = typeof ScentraSyncStatus.Type;

export const ReviewScentraSyncInput = Schema.Struct({});
export type ReviewScentraSyncInput = typeof ReviewScentraSyncInput.Type;

export const ReviewScentraSyncResult = Schema.Struct({
  /** The checkout the server runs from has the sync script. */
  available: Schema.Boolean,
  repoRoot: Schema.NullOr(Schema.String),
  branch: Schema.NullOr(Schema.String),
  /** Commits on the upstream `main` remote-tracking ref that HEAD does not have, as last fetched. */
  behind: NonNegativeInt,
  logPath: Schema.String,
  status: Schema.NullOr(ScentraSyncStatus),
});
export type ReviewScentraSyncResult = typeof ReviewScentraSyncResult.Type;

export const ReviewStartScentraSyncResult = Schema.Struct({
  started: Schema.Boolean,
  /** Why it did not start, such as a sync already running. */
  reason: Schema.NullOr(Schema.String),
});
export type ReviewStartScentraSyncResult = typeof ReviewStartScentraSyncResult.Type;
