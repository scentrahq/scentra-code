import { describe, expect, it } from "vite-plus/test";

import {
  SCENTRA_MCP_TOOL_NAMES,
  resolveScentraMcpSummaryAction,
  resolveScentraMcpToolPresentation,
} from "./scentraMcpToolPresentation.ts";

describe("resolveScentraMcpToolPresentation", () => {
  it("recognizes every Scentra tool across provider prefixes and completion suffixes", () => {
    for (const tool of SCENTRA_MCP_TOOL_NAMES) {
      const presentation = resolveScentraMcpToolPresentation(tool);
      for (const prefix of [
        "mcp__scentra-code__",
        "mcp__scentra_code__",
        "mcp__scentracode__",
        "Scentra-code.",
        "scentracode.",
        "scentra-code-direct.",
        "mcp__scentra_code_direct__",
        "scentra_code/",
        "scentracode:",
        "mcp_scentra-code_",
        "Scentra Code ",
        "scentra-code · ",
      ]) {
        expect(resolveScentraMcpToolPresentation(`${prefix}${tool} completed`), tool).toEqual(
          presentation,
        );
      }
      expect(resolveScentraMcpToolPresentation(`mcp__another-server__${tool}`), tool).toBeNull();
    }
  });
});

describe("resolveScentraMcpSummaryAction", () => {
  it("summarizes an action tool by the action each call ran", () => {
    expect(
      resolveScentraMcpSummaryAction("mcp__scentra-code__scentra_queue", { action: "list" }),
    ).toBe("queue-list");
    expect(resolveScentraMcpSummaryAction("scentra_queue", { action: "edit" })).toBe("queue-edit");
    expect(resolveScentraMcpSummaryAction("scentra_thread_transfer", { action: "status" })).toBe(
      "thread-transfers",
    );
    expect(resolveScentraMcpSummaryAction("scentra_thread_configure", {})).toBe(
      "thread-configuration",
    );
    expect(resolveScentraMcpSummaryAction("schedule_task", { scheduledTaskId: "task-1" })).toBe(
      "schedule-update",
    );
    expect(resolveScentraMcpSummaryAction("delegate_task", { task: "x" })).toBe("delegate");
  });
});
