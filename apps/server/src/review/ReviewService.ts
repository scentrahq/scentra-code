import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import {
  VcsRepositoryDetectionError,
  VcsUnsupportedOperationError,
  type ReviewBranchCommitsInput,
  type ReviewBranchCommitsResult,
  type ReviewDiffFileContentsInput,
  type ReviewDiffFileContentsResult,
  type ReviewDiffPreviewError,
  type ReviewDiffPreviewInput,
  type ReviewDiffPreviewResult,
  type ReviewUpstreamUpdatesInput,
  type ReviewUpstreamUpdatesResult,
} from "@scentra/contracts";

import * as ServerConfig from "../config.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import * as VcsDriverRegistry from "../vcs/VcsDriverRegistry.ts";
import * as KnownWorkspaces from "../workspace/KnownWorkspaces.ts";
import {
  UPSTREAM_COMMIT_LOG_FORMAT,
  UPSTREAM_UPDATES_BRANCH,
  UPSTREAM_UPDATES_COMMIT_LIMIT,
  findUpstreamRemote,
  parseUpstreamCommitLog,
} from "./upstreamUpdates.ts";

const UPSTREAM_FETCH_TIMEOUT_MS = 30_000;
const UPSTREAM_FETCH_ENV = Object.freeze({
  GCM_INTERACTIVE: "never",
  GIT_ASKPASS: "",
  GIT_TERMINAL_PROMPT: "0",
  SSH_ASKPASS: "",
  SSH_ASKPASS_REQUIRE: "never",
} satisfies NodeJS.ProcessEnv);

const WORKSPACE_BOUND_SUBJECTS = {
  "ReviewService.getBranchCommits": "commit list",
  "ReviewService.getDiffPreview": "diff preview",
  "ReviewService.getDiffFileContents": "diff file contents",
  "ReviewService.getUpstreamUpdates": "upstream update",
} as const;

export class ReviewService extends Context.Service<
  ReviewService,
  {
    readonly getBranchCommits: (
      input: ReviewBranchCommitsInput,
    ) => Effect.Effect<ReviewBranchCommitsResult, ReviewDiffPreviewError>;
    readonly getDiffPreview: (
      input: ReviewDiffPreviewInput,
    ) => Effect.Effect<ReviewDiffPreviewResult, ReviewDiffPreviewError>;
    readonly getDiffFileContents: (
      input: ReviewDiffFileContentsInput,
    ) => Effect.Effect<ReviewDiffFileContentsResult, ReviewDiffPreviewError>;
    /**
     * Fetches Scentra Code's upstream `main` into its remote-tracking ref (never the working tree,
     * branches or HEAD) and lists the commits the local `main` does not have yet.
     */
    readonly getUpstreamUpdates: (
      input: ReviewUpstreamUpdatesInput,
    ) => Effect.Effect<ReviewUpstreamUpdatesResult, ReviewDiffPreviewError>;
  }
>()("scentra/review/ReviewService") {}

/** @public */
export const make = Effect.gen(function* () {
  const config = yield* ServerConfig.ServerConfig;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const vcsRegistry = yield* VcsDriverRegistry.VcsDriverRegistry;
  const git = yield* GitVcsDriver.GitVcsDriver;
  const knownWorkspaces = yield* KnownWorkspaces.KnownWorkspaces;

  const canonicalizePath = (value: string) => {
    const resolvedPath = path.resolve(value);
    return fileSystem.realPath(resolvedPath).pipe(
      Effect.catchTags({
        PlatformError: (cause) =>
          cause.reason._tag === "NotFound"
            ? Effect.succeed(resolvedPath)
            : Effect.fail(
                new VcsRepositoryDetectionError({
                  operation: "ReviewService.assertWorkspaceBoundCwd.canonicalizePath",
                  cwd: resolvedPath,
                  detail: "Failed to resolve a path while validating the review workspace.",
                  cause,
                }),
              ),
      }),
    );
  };

  const assertWorkspaceBoundCwd = Effect.fn("ReviewService.assertWorkspaceBoundCwd")(function* (
    operation: keyof typeof WORKSPACE_BOUND_SUBJECTS,
    cwd: string,
  ) {
    const [candidate, workspaceRoot] = yield* Effect.all([
      canonicalizePath(cwd),
      canonicalizePath(config.cwd),
    ]);
    if (
      KnownWorkspaces.isWithinRoot(path, candidate, workspaceRoot) ||
      (yield* knownWorkspaces.contains(candidate))
    ) {
      return;
    }

    return yield* new VcsRepositoryDetectionError({
      operation,
      cwd,
      detail: `Review ${WORKSPACE_BOUND_SUBJECTS[operation]} cwd must stay within the configured workspace root.`,
    });
  });

  const getBranchCommits: ReviewService["Service"]["getBranchCommits"] = Effect.fn(
    "ReviewService.getBranchCommits",
  )(function* (input) {
    yield* assertWorkspaceBoundCwd("ReviewService.getBranchCommits", input.cwd);

    const handle = yield* vcsRegistry.detect({ cwd: input.cwd, requestedKind: "auto" });
    if (!handle) return { commits: [], truncated: false };
    if (handle.kind !== "git") {
      return yield* new VcsUnsupportedOperationError({
        operation: "ReviewService.getBranchCommits",
        kind: handle.kind,
        detail: "Review commit lists require a Git repository.",
      });
    }
    return yield* git.getReviewBranchCommits(input);
  });

  const getDiffPreview: ReviewService["Service"]["getDiffPreview"] = Effect.fn(
    "ReviewService.getDiffPreview",
  )(function* (input) {
    yield* assertWorkspaceBoundCwd("ReviewService.getDiffPreview", input.cwd);

    const handle = yield* vcsRegistry.detect({ cwd: input.cwd, requestedKind: "auto" });
    if (!handle) {
      return {
        cwd: input.cwd,
        generatedAt: yield* DateTime.now,
        sources: [],
      };
    }

    return yield* git.getReviewDiffPreview(input);
  });

  const getDiffFileContents: ReviewService["Service"]["getDiffFileContents"] = Effect.fn(
    "ReviewService.getDiffFileContents",
  )(function* (input) {
    yield* assertWorkspaceBoundCwd("ReviewService.getDiffFileContents", input.cwd);

    const handle = yield* vcsRegistry.detect({ cwd: input.cwd, requestedKind: "auto" });
    if (handle?.kind !== "git") {
      return yield* new VcsUnsupportedOperationError({
        operation: "ReviewService.getDiffFileContents",
        kind: handle?.kind ?? "unknown",
        detail: "Unchanged diff expansion currently requires a Git repository.",
      });
    }

    return yield* git.getReviewDiffFileContents(input);
  });

  const getUpstreamUpdates: ReviewService["Service"]["getUpstreamUpdates"] = Effect.fn(
    "ReviewService.getUpstreamUpdates",
  )(function* (input) {
    yield* assertWorkspaceBoundCwd("ReviewService.getUpstreamUpdates", input.cwd);
    const empty = (
      status: ReviewUpstreamUpdatesResult["status"],
      fields: Partial<ReviewUpstreamUpdatesResult> = {},
    ): ReviewUpstreamUpdatesResult => ({
      status,
      remoteName: null,
      localRef: UPSTREAM_UPDATES_BRANCH,
      localMainSha: null,
      upstreamMainSha: null,
      commits: [],
      count: 0,
      truncated: false,
      fetchedAt: null,
      fetchError: null,
      ...fields,
    });

    const handle = yield* vcsRegistry.detect({ cwd: input.cwd, requestedKind: "auto" });
    if (handle?.kind !== "git") return empty("not-a-repository");

    const run = (args: ReadonlyArray<string>, options: { readonly timeoutMs?: number } = {}) =>
      git.execute({
        operation: "ReviewService.getUpstreamUpdates",
        cwd: input.cwd,
        args,
        allowNonZeroExit: true,
        ...options,
      });
    const readRef = (ref: string) =>
      run(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).pipe(
        Effect.map((result) => (result.exitCode === 0 ? result.stdout.trim() || null : null)),
      );

    const remoteName = findUpstreamRemote((yield* run(["remote", "-v"])).stdout);
    // A remote name is passed to git as an argument, so one that looks like an option is refused.
    if (remoteName === null || remoteName.startsWith("-")) return empty("no-upstream-remote");

    let fetchedAt: string | null = null;
    let fetchError: string | null = null;
    if (input.skipFetch !== true) {
      // Updates refs/remotes/<remote>/main only. FETCH_HEAD is skipped so a user's own
      // `git pull` running at the same moment cannot trip over it.
      const fetched = yield* git
        .execute({
          operation: "ReviewService.getUpstreamUpdates.fetch",
          cwd: input.cwd,
          args: [
            "fetch",
            "--quiet",
            "--no-tags",
            "--no-write-fetch-head",
            "--",
            remoteName,
            UPSTREAM_UPDATES_BRANCH,
          ],
          env: UPSTREAM_FETCH_ENV,
          allowNonZeroExit: true,
          timeoutMs: UPSTREAM_FETCH_TIMEOUT_MS,
        })
        .pipe(
          Effect.map((result) =>
            result.exitCode === 0
              ? null
              : result.stderr
                  .trim()
                  .split("\n")
                  .findLast((line) => line.trim().length > 0) ||
                `git fetch ${remoteName} ${UPSTREAM_UPDATES_BRANCH} failed.`,
          ),
          Effect.catchTags({ GitCommandError: (error) => Effect.succeed(error.detail) }),
        );
      if (fetched === null) fetchedAt = DateTime.formatIso(yield* DateTime.now);
      else fetchError = fetched;
    }

    const upstreamRef = `refs/remotes/${remoteName}/${UPSTREAM_UPDATES_BRANCH}`;
    const upstreamMainSha = yield* readRef(upstreamRef);
    if (upstreamMainSha === null) {
      return empty("no-upstream-ref", { remoteName, fetchedAt, fetchError });
    }
    const localMainSha = yield* readRef(`refs/heads/${UPSTREAM_UPDATES_BRANCH}`);
    const localRef = localMainSha === null ? "HEAD" : UPSTREAM_UPDATES_BRANCH;
    const range = `${localMainSha === null ? "HEAD" : `refs/heads/${UPSTREAM_UPDATES_BRANCH}`}..${upstreamRef}`;

    const counted = yield* run(["rev-list", "--count", range]);
    const count = counted.exitCode === 0 ? Number(counted.stdout.trim()) || 0 : 0;
    const logged =
      count === 0
        ? null
        : yield* run([
            "log",
            "--no-color",
            UPSTREAM_COMMIT_LOG_FORMAT,
            "--shortstat",
            `--max-count=${UPSTREAM_UPDATES_COMMIT_LIMIT}`,
            range,
            "--",
          ]);
    const commits = logged?.exitCode === 0 ? parseUpstreamCommitLog(logged.stdout) : [];
    return {
      status: "ready",
      remoteName,
      localRef,
      localMainSha: localMainSha ?? (yield* readRef("HEAD")),
      upstreamMainSha,
      commits,
      count,
      truncated: count > commits.length,
      fetchedAt,
      fetchError,
    } satisfies ReviewUpstreamUpdatesResult;
  });

  return ReviewService.of({
    getBranchCommits,
    getDiffPreview,
    getDiffFileContents,
    getUpstreamUpdates,
  });
});

export const layer = Layer.effect(ReviewService, make);
