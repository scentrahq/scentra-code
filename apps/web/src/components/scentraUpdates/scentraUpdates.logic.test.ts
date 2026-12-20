import { describe, expect, it } from "vite-plus/test";

import {
  groupCommitsByDay,
  parseCommitSubject,
  pullCommand,
  summarizeCommits,
} from "./scentraUpdates.logic";

const commit = (subject: string, committedAt: string, sha: string) => ({
  sha,
  shortSha: sha.slice(0, 7),
  subject,
  body: "",
  authorName: "Julius",
  committedAt,
  filesChanged: 1,
  insertions: 3,
  deletions: 1,
  pullRequestNumber: null,
});

describe("parseCommitSubject", () => {
  it("reads type, scope and breaking marker, dropping the trailing PR reference", () => {
    expect(parseCommitSubject("feat(web)!: new sidebar (#2451)")).toEqual({
      type: "feat",
      scope: "web",
      breaking: true,
      description: "new sidebar",
    });
    expect(parseCommitSubject("Merge branch 'main' (#12)")).toEqual({
      type: null,
      scope: null,
      breaking: false,
      description: "Merge branch 'main'",
    });
  });
});

describe("groupCommitsByDay", () => {
  it("keeps newest-first order and summarizes types", () => {
    const days = groupCommitsByDay([
      commit("feat: a", "2026-12-17T15:00:00Z", "a".repeat(40)),
      commit("fix(server): b", "2026-12-17T12:00:00Z", "b".repeat(40)),
      commit("feat: c", "2026-12-10T12:00:00Z", "c".repeat(40)),
    ]);
    expect(days.map((day) => day.commits.map((entry) => entry.shortSha[0]))).toEqual([
      ["a", "b"],
      ["c"],
    ]);
    const summary = summarizeCommits(days);
    expect(summary.byType).toEqual([
      { type: "feat", count: 2 },
      { type: "fix", count: 1 },
    ]);
    expect(summary.insertions).toBe(9);
  });
});

describe("pullCommand", () => {
  it("quotes paths that need it", () => {
    expect(pullCommand("/Users/me/Desktop/Tools/scentracode", "upstream")).toBe(
      "git -C /Users/me/Desktop/Tools/scentracode pull upstream main",
    );
    expect(pullCommand("/Users/me/My Code/scentracode", "upstream")).toBe(
      "git -C '/Users/me/My Code/scentracode' pull upstream main",
    );
  });
});
