import { assert, describe, it } from "@effect/vitest";

import { isTerminalScentraSyncPhase, parseScentraSyncStatus } from "./scentraSyncStatus.ts";

const alive = () => true;
const dead = () => false;

const written = (fields: Record<string, unknown>) =>
  JSON.stringify({
    version: 1,
    pid: 4242,
    phase: "building",
    message: "Building the Scentra Code desktop app",
    startedAt: "2026-12-19T09:00:00Z",
    finishedAt: null,
    fromSha: "a".repeat(40),
    toSha: "b".repeat(40),
    mergedCommits: 1348,
    conflicts: ["apps/web/src/a.ts"],
    error: null,
    logPath: "/tmp/sync.log",
    ...fields,
  });

describe("parseScentraSyncStatus", () => {
  it("reads a running sync whose process is alive", () => {
    const status = parseScentraSyncStatus(written({}), alive);
    assert.deepStrictEqual(status, {
      phase: "building",
      message: "Building the Scentra Code desktop app",
      startedAt: "2026-12-19T09:00:00Z",
      finishedAt: null,
      fromSha: "a".repeat(40),
      toSha: "b".repeat(40),
      mergedCommits: 1348,
      conflicts: ["apps/web/src/a.ts"],
      error: null,
      running: true,
    });
  });

  it("reads an unfinished sync whose process is gone as failed", () => {
    const status = parseScentraSyncStatus(written({ phase: "resolving" }), dead);
    assert.strictEqual(status?.phase, "failed");
    assert.strictEqual(status?.running, false);
    assert.strictEqual(status?.error, "The sync stopped unexpectedly while resolving.");
  });

  it("keeps a finished sync as written without probing its process", () => {
    const status = parseScentraSyncStatus(
      written({ phase: "done", finishedAt: "2026-12-19T09:20:00Z" }),
      () => {
        throw new Error("probed a finished sync");
      },
    );
    assert.strictEqual(status?.phase, "done");
    assert.strictEqual(status?.running, false);
    assert.strictEqual(status?.finishedAt, "2026-12-19T09:20:00Z");
  });

  it("keeps the script's own error on a failure", () => {
    const status = parseScentraSyncStatus(
      written({ phase: "failed", error: "Conflicts remain", conflicts: ["x.ts", 3, "y.ts"] }),
      alive,
    );
    assert.strictEqual(status?.error, "Conflicts remain");
    assert.deepStrictEqual(status?.conflicts, ["x.ts", "y.ts"]);
  });

  it("reads the server's placeholder written at launch", () => {
    const status = parseScentraSyncStatus(
      JSON.stringify({ pid: 7, phase: "preparing", message: "Starting", conflicts: [] }),
      (pid) => pid === 7,
    );
    assert.strictEqual(status?.running, true);
    assert.strictEqual(status?.mergedCommits, null);
    assert.strictEqual(status?.startedAt, null);
  });

  it("ignores missing, malformed and unknown statuses", () => {
    assert.strictEqual(parseScentraSyncStatus(null, alive), null);
    assert.strictEqual(parseScentraSyncStatus("{", alive), null);
    assert.strictEqual(parseScentraSyncStatus("[]", alive), null);
    assert.strictEqual(parseScentraSyncStatus(written({ phase: "dancing" }), alive), null);
  });

  it("drops a negative or fractional commit count", () => {
    assert.strictEqual(
      parseScentraSyncStatus(written({ mergedCommits: -1 }), alive)?.mergedCommits,
      null,
    );
    assert.strictEqual(
      parseScentraSyncStatus(written({ mergedCommits: 1.5 }), alive)?.mergedCommits,
      null,
    );
  });
});

describe("isTerminalScentraSyncPhase", () => {
  it("treats only done and failed as final", () => {
    assert.isTrue(isTerminalScentraSyncPhase("done"));
    assert.isTrue(isTerminalScentraSyncPhase("failed"));
    assert.isFalse(isTerminalScentraSyncPhase("restarting"));
    assert.isFalse(isTerminalScentraSyncPhase("rolling-back"));
  });
});
