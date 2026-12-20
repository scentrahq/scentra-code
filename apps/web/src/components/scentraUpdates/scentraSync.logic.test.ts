import type { ScentraSyncStatus } from "@scentra/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  SCENTRA_SYNC_RESULT_WINDOW_MS,
  canStartScentraSync,
  scentraSyncResultDeadline,
} from "./scentraSync.logic";

const status = (fields: Partial<ScentraSyncStatus>): ScentraSyncStatus => ({
  phase: "done",
  message: "Merged 12 Scentra Code commits into cohere-redesign",
  startedAt: "2026-12-19T09:00:00Z",
  finishedAt: "2026-12-19T09:20:00Z",
  fromSha: null,
  toSha: null,
  mergedCommits: 12,
  conflicts: [],
  error: null,
  running: false,
  ...fields,
});

describe("scentraSyncResultDeadline", () => {
  it("keeps a finished result for the window after it finished", () => {
    expect(scentraSyncResultDeadline(status({}))).toBe(
      Date.parse("2026-12-19T09:20:00Z") + SCENTRA_SYNC_RESULT_WINDOW_MS,
    );
    expect(scentraSyncResultDeadline(status({ phase: "failed" }))).toBe(
      Date.parse("2026-12-19T09:20:00Z") + SCENTRA_SYNC_RESULT_WINDOW_MS,
    );
  });

  it("falls back to the start time for a sync that died without finishing", () => {
    expect(scentraSyncResultDeadline(status({ phase: "failed", finishedAt: null }))).toBe(
      Date.parse("2026-12-19T09:00:00Z") + SCENTRA_SYNC_RESULT_WINDOW_MS,
    );
  });

  it("has no result while running, before any sync, or without a time", () => {
    expect(scentraSyncResultDeadline(null)).toBeNull();
    expect(scentraSyncResultDeadline(status({ phase: "building", running: true }))).toBeNull();
    expect(
      scentraSyncResultDeadline(status({ phase: "failed", finishedAt: null, startedAt: null })),
    ).toBeNull();
  });
});

describe("canStartScentraSync", () => {
  it("needs the script, commits to merge and no sync running", () => {
    expect(canStartScentraSync({ available: true, behind: 3, status: null })).toBe(true);
    expect(canStartScentraSync({ available: true, behind: 3, status: status({}) })).toBe(true);
    expect(canStartScentraSync({ available: false, behind: 3, status: null })).toBe(false);
    expect(canStartScentraSync({ available: true, behind: 0, status: null })).toBe(false);
    expect(
      canStartScentraSync({
        available: true,
        behind: 3,
        status: status({ phase: "merging", running: true }),
      }),
    ).toBe(false);
  });
});
