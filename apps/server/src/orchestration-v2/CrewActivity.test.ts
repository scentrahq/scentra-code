// oxlint-disable effecttsgo/node-builtin-import -- seeds a throwaway SQLite file synchronously for the read-only source
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";

import { ProjectId } from "@scentra/contracts";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import {
  aggregateLinks,
  liveScentraStatePath,
  readCrewActivity,
  readCrewGrowth,
  toolLabel,
  readOnlyFileSource,
  runTrigger,
} from "./CrewActivity.ts";

const PROJECT = "project-1";

function seedDatabase(): string {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "crew-activity-"));
  const path = NodePath.join(dir, "state.sqlite");
  const db = new NodeSqlite.DatabaseSync(path);
  db.exec(`
    CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT, project_id TEXT, title TEXT,
      updated_at TEXT, archived_at TEXT, deleted_at TEXT);
    CREATE TABLE orchestration_v2_projection_runtime_requests (thread_id TEXT, resolved_at TEXT);
    CREATE TABLE orchestration_v2_projection_runs (run_id TEXT, thread_id TEXT, ordinal INTEGER,
      status TEXT, requested_at TEXT, completed_at TEXT, payload_json TEXT);
    CREATE TABLE orchestration_v2_projection_turn_items (run_id TEXT, type TEXT, payload_json TEXT);
    CREATE TABLE orchestration_v2_projection_messages (thread_id TEXT, run_id TEXT, role TEXT,
      created_at TEXT, payload_json TEXT);
    CREATE TABLE scheduled_tasks (task_id TEXT, project_id TEXT, thread_id TEXT, title TEXT,
      prompt TEXT, enabled INTEGER, schedule_json TEXT, next_run_at TEXT, last_run_at TEXT,
      last_run_status TEXT);
    INSERT INTO orchestration_v2_projection_threads VALUES
      ('captain', '${PROJECT}', 'CO Captain', '2026-12-19T09:00:00Z', NULL, NULL),
      ('social', '${PROJECT}', 'CO Social', '2026-12-19T08:00:00Z', NULL, NULL),
      ('gone', '${PROJECT}', 'Old', '2026-12-01T00:00:00Z', NULL, '2026-12-02T00:00:00Z');
    INSERT INTO orchestration_v2_projection_runtime_requests VALUES ('social', NULL);
    INSERT INTO orchestration_v2_projection_runs VALUES
      ('r1', 'social', 1, 'completed', '2026-12-19T07:00:00Z', '2026-12-19T07:05:00Z',
        '{"startedAt":"2026-12-19T07:00:30Z"}'),
      ('r2', 'social', 2, 'running', '2026-12-19T08:00:00Z', NULL, '{}');
    INSERT INTO orchestration_v2_projection_turn_items VALUES
      ('r1', 'command_execution', '{}'),
      ('r1', 'command_execution', '{}'),
      ('r1', 'file_change', '{}'),
      ('r1', 'dynamic_tool', '{"toolName":"mcp__scentra-code__scentra_thread_send"}'),
      ('r1', 'dynamic_tool', '{"toolName":"mcp__scentra-code__scentra_background_wait"}'),
      ('r1', 'reasoning', '{}');
    INSERT INTO orchestration_v2_projection_messages VALUES
      ('social', 'r1', 'user', '2026-12-19T07:00:00Z', '{"text":"Post the daily","scheduledTaskId":"task-1"}'),
      ('social', 'r1', 'assistant', '2026-12-19T07:01:00Z', '{"text":"Working on it."}'),
      ('social', 'r1', 'assistant', '2026-12-19T07:05:00Z', '{"text":"Posted to Bluesky."}'),
      ('social', 'r2', 'user', '2026-12-19T08:00:00Z', '{"text":"Captain: retry Instagram","senderThreadId":"captain"}'),
      ('captain', NULL, 'user', '2026-12-19T08:30:00Z', '{"text":"Report","senderThreadId":"social"}');
    INSERT INTO scheduled_tasks VALUES ('task-1', '${PROJECT}', 'social', 'Daily post', 'Post the daily',
      1, '{"type":"fixed_time","timeOfDay":"11:15"}', '2026-12-19T16:15:00Z', '2026-12-19T07:00:00Z', 'succeeded');
  `);
  db.close();
  return path;
}

describe("readCrewActivity", () => {
  it.effect("reads runs, their triggers and results, schedules and links read-only", () =>
    Effect.gen(function* () {
      const path = seedDatabase();
      const activity = yield* readCrewActivity(readOnlyFileSource(path), {
        projectIds: [ProjectId.make(PROJECT)],
      });
      expect(activity.source).toBe("live-scentra");
      expect(activity.threads.map((thread) => thread.title).toSorted()).toEqual([
        "CO Captain",
        "CO Social",
      ]);
      expect(activity.threads.find((thread) => thread.title === "CO Social")?.pendingRequest).toBe(
        true,
      );
      const r1 = activity.runs.find((run) => run.runId === "r1");
      expect(r1?.trigger).toBe("schedule");
      expect(r1?.result).toBe("Posted to Bluesky.");
      expect(r1?.prompt).toBe("Post the daily");
      expect(r1?.startedAt).toBe("2026-12-19T07:00:30Z");
      expect(r1?.tools).toEqual([
        { name: "shell", count: 2 },
        { name: "file edit", count: 1 },
        { name: "scentra_thread_send", count: 1 },
      ]);
      const r2 = activity.runs.find((run) => run.runId === "r2");
      expect(r2?.trigger).toBe("agent");
      expect(r2?.senderThreadId).toBe("captain");
      expect(r2?.startedAt).toBeNull();
      expect(r2?.tools).toEqual([]);
      expect(activity.schedules).toHaveLength(1);
      expect(activity.schedules[0]?.nextRunAt).toBe("2026-12-19T16:15:00Z");
      expect(activity.links.edges.map((edge) => edge.senderThreadId).toSorted()).toEqual([
        "captain",
        "social",
      ]);
    }),
  );
});

describe("crew helpers", () => {
  it("names what started a run", () => {
    expect(runTrigger({ scheduledTaskId: "t", senderThreadId: null })).toBe("schedule");
    expect(runTrigger({ scheduledTaskId: null, senderThreadId: "a" })).toBe("agent");
    expect(runTrigger({ scheduledTaskId: null, senderThreadId: null })).toBe("user");
  });

  it("aggregates pairs from newest-first messages", () => {
    const links = aggregateLinks([
      { sender: "a", recipient: "b", createdAt: "3", text: "newest" },
      { sender: "a", recipient: "b", createdAt: "1", text: "oldest" },
    ]);
    expect(links.edges).toEqual([
      {
        senderThreadId: "a",
        recipientThreadId: "b",
        messageCount: 2,
        firstSentAt: "1",
        lastSentAt: "3",
      },
    ]);
  });

  it("can be told to use this server's own data", () => {
    expect(liveScentraStatePath({ SCENTRA_CREW_SOURCE: "local" })).toBeNull();
    expect(
      liveScentraStatePath({ SCENTRA_LIVE_SCENTRA_STATE_DB: "/nonexistent/state.sqlite" }),
    ).toBeNull();
  });
});

describe("readCrewGrowth", () => {
  it("reads playbooks, retros and briefs, skipping agents with none", () => {
    const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "crew-growth-"));
    NodeFS.mkdirSync(NodePath.join(dir, "playbooks"));
    NodeFS.mkdirSync(NodePath.join(dir, "retros"));
    NodeFS.writeFileSync(NodePath.join(dir, "playbooks", "agent-a.md"), "# Agent A\n- rule");
    NodeFS.writeFileSync(
      NodePath.join(dir, "retros", "agent-a.jsonl"),
      [
        JSON.stringify({ at: "2026-12-19T10:00:00Z", task: "Scan", outcome: "failed", score: 1 }),
        "not json",
        JSON.stringify({
          at: "2026-12-19T11:00:00Z",
          task: "Scan",
          outcome: "succeeded",
          score: 9,
          wentWrong: "nothing",
          nextTime: "keep",
          playbookUpdated: true,
          done: "Answered 2 Quora questions",
          how: "browser, Quora editor",
          duration: "14m",
          next: "Reddit replies",
          nextAt: "2026-12-19T14:00:00Z",
          story: "Answered two owners on Quora.",
          todos: ["Reply on Reddit", 3, ""],
        }),
      ].join("\n"),
    );
    NodeFS.mkdirSync(NodePath.join(dir, "briefs"));
    NodeFS.writeFileSync(
      NodePath.join(dir, "briefs", "agent-b.jsonl"),
      `${JSON.stringify({ at: "2026-12-19T12:00:00Z", headline: "Listed on a review site", told: "Fix the price" })}\nbroken\n`,
    );
    const growth = readCrewGrowth(["agent-a", "agent-b", "../escape"], dir);
    expect(growth.map((entry) => entry.threadId)).toEqual(["agent-a", "agent-b"]);
    expect(growth[1]?.briefs).toEqual([
      {
        at: "2026-12-19T12:00:00Z",
        headline: "Listed on a review site",
        story: "",
        why: "",
        bug: "",
        todos: [],
        told: "Fix the price",
        willTell: "",
      },
    ]);
    expect(growth[0]?.briefs).toEqual([]);
    expect(growth[0]?.playbook).toContain("Agent A");
    expect(growth[0]?.retros.map((retro) => [retro.score, retro.playbookUpdated])).toEqual([
      [1, false],
      [5, true],
    ]);
    // Retros logged before the recap fields read them as empty.
    expect(growth[0]?.retros[0]).toMatchObject({ done: "", how: "", next: "", nextAt: "" });
    expect(growth[0]?.retros[1]).toMatchObject({
      done: "Answered 2 Quora questions",
      how: "browser, Quora editor",
      duration: "14m",
      next: "Reddit replies",
      nextAt: "2026-12-19T14:00:00Z",
      story: "Answered two owners on Quora.",
      todos: ["Reply on Reddit"],
    });
  });
});

describe("toolLabel", () => {
  it("shortens MCP tool names and drops plumbing", () => {
    expect(toolLabel("mcp__scentra-code__scentra_thread_send")).toBe("scentra_thread_send");
    expect(toolLabel("shell")).toBe("shell");
    expect(toolLabel("mcp__scentra-code__scentra_background_wait")).toBeNull();
    expect(toolLabel("ToolSearch")).toBeNull();
    expect(toolLabel("")).toBeNull();
  });
});
