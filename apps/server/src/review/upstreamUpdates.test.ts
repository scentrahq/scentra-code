import { assert, describe, it } from "@effect/vitest";

import {
  UPSTREAM_UPDATES_BODY_LINES,
  findUpstreamRemote,
  parsePullRequestNumber,
  parseUpstreamCommitLog,
} from "./upstreamUpdates.ts";

const record = (fields: ReadonlyArray<string>, stat = "") =>
  `\u001e${fields.join("\u001f")}\u001f\n${stat}`;

describe("findUpstreamRemote", () => {
  it("prefers the remote named upstream among those pointing at scentrahq/scentra-code", () => {
    const output = [
      "origin\thttps://github.com/example-user/scentracode.git (fetch)",
      "origin\thttps://github.com/example-user/scentracode.git (push)",
      "mirror\tgit@github.com:scentrahq/scentra-code.git (fetch)",
      "upstream\thttps://github.com/scentrahq/scentra-code.git (fetch)",
      "upstream\thttps://github.com/scentrahq/scentra-code.git (push)",
    ].join("\n");
    assert.strictEqual(findUpstreamRemote(output), "upstream");
  });

  it("accepts an SSH remote under another name and ignores forks", () => {
    const output = [
      "origin\thttps://github.com/example-user/scentracode.git (fetch)",
      "scentra\tgit@github.com:scentrahq/scentra-code (fetch)",
    ].join("\n");
    assert.strictEqual(findUpstreamRemote(output), "scentra");
    assert.strictEqual(
      findUpstreamRemote("origin\thttps://github.com/scentrahq/scentra-code-fork.git (fetch)"),
      null,
    );
  });
});

describe("parsePullRequestNumber", () => {
  it("reads the last squash-merge reference in a subject", () => {
    assert.strictEqual(parsePullRequestNumber("fix(web): keep scroll (#12) (#2451)"), 2451);
    assert.strictEqual(parsePullRequestNumber("chore: bump deps"), null);
  });
});

describe("parseUpstreamCommitLog", () => {
  it("parses commits with bodies and shortstats, newest first", () => {
    const stdout = [
      record(
        [
          "a".repeat(40),
          "aaaaaaa",
          "Julius",
          "2026-12-17T10:00:00+00:00",
          "feat(web): add a thing (#2500)",
          "Line one\n\nLine two\n",
        ],
        " 3 files changed, 42 insertions(+), 7 deletions(-)\n",
      ),
      record(
        ["b".repeat(40), "bbbbbbb", "Theo", "2026-12-16T09:00:00+00:00", "fix: one file", ""],
        " 1 file changed, 1 deletion(-)\n",
      ),
    ].join("\n");

    const commits = parseUpstreamCommitLog(stdout);
    assert.deepStrictEqual(
      commits.map((commit) => [commit.shortSha, commit.pullRequestNumber]),
      [
        ["aaaaaaa", 2500],
        ["bbbbbbb", null],
      ],
    );
    assert.strictEqual(commits[0]?.body, "Line one\n\nLine two");
    assert.deepStrictEqual(
      [commits[0]?.filesChanged, commits[0]?.insertions, commits[0]?.deletions],
      [3, 42, 7],
    );
    assert.deepStrictEqual(
      [commits[1]?.filesChanged, commits[1]?.insertions, commits[1]?.deletions],
      [1, 0, 1],
    );
  });

  it("keeps only the first body lines and tolerates a commit without a shortstat", () => {
    const body = Array.from({ length: UPSTREAM_UPDATES_BODY_LINES + 5 }, (_, i) => `l${i}`);
    const [commit] = parseUpstreamCommitLog(
      record(["c".repeat(40), "ccccccc", "A", "2026-12-15T00:00:00Z", "merge", body.join("\n")]),
    );
    assert.strictEqual(commit?.body.split("\n").length, UPSTREAM_UPDATES_BODY_LINES + 1);
    assert.strictEqual(commit?.body.endsWith("…"), true);
    assert.strictEqual(commit?.filesChanged, 0);
  });
});
