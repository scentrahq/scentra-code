// oxlint-disable effecttsgo/node-builtin-import -- reads another install's SQLite file synchronously, read-only, outside this server's Effect SQL client
/**
 * Scentra Code: what a project's agents did, are doing and will do. The agents run in the
 * Scentra Code install on this machine, so when its state database is here it is read directly,
 * strictly read-only; otherwise this server's own database answers.
 */
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";

import {
  type OrchestrationV2CrewActivity,
  type OrchestrationV2CrewBrief,
  type OrchestrationV2CrewGrowth,
  type OrchestrationV2CrewRetro,
  type OrchestrationV2CrewRun,
  type OrchestrationV2CrewSchedule,
  type OrchestrationV2CrewThread,
  type OrchestrationV2GetThreadLinksInput,
  type OrchestrationV2ThreadLinks,
  ProjectId,
  ThreadId,
} from "@scentra/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";

type Row = Readonly<Record<string, unknown>>;

export class CrewSourceError extends Schema.TaggedError<CrewSourceError>()("CrewSourceError", {
  cause: Schema.Defect(),
}) {}
type Param = string | number;

export interface CrewSource {
  readonly kind: OrchestrationV2CrewActivity["source"];
  readonly all: (
    query: string,
    params: ReadonlyArray<Param>,
  ) => Effect.Effect<ReadonlyArray<Row>, CrewSourceError>;
}

const RUNS_PER_THREAD = 24;
const PROMPT_LENGTH = 400;
const RESULT_LENGTH = 900;
const DISPATCH_LIMIT = 400;
const DISPATCH_TEXT_LENGTH = 280;

const RETROS_PER_AGENT = 12;
const BRIEFS_PER_AGENT = 5;
const PLAYBOOK_LENGTH = 6000;

/** Where crew playbooks and retro logs live (see ~/.scentra-code/crew/SELF-IMPROVEMENT.md). */
export function crewGrowthDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.SCENTRA_CREW_DIR ?? NodePath.join(NodeOS.homedir(), ".scentra-code", "crew");
}

function parseRetro(line: string): OrchestrationV2CrewRetro | null {
  try {
    const value: unknown = JSON.parse(line);
    if (typeof value !== "object" || value === null) return null;
    const row = value as Row;
    const score = Number(row.score);
    if (typeof row.at !== "string" || !Number.isFinite(score)) return null;
    return {
      at: row.at,
      task: str(row.task),
      outcome: str(row.outcome),
      score: Math.min(5, Math.max(1, Math.round(score))),
      wentWrong: str(row.wentWrong),
      nextTime: str(row.nextTime),
      playbookUpdated: row.playbookUpdated === true,
      done: str(row.done),
      why: str(row.why),
      how: str(row.how),
      duration: str(row.duration),
      next: str(row.next),
      nextAt: str(row.nextAt),
      story: str(row.story),
      bug: str(row.bug),
      todos: strings(row.todos),
    };
  } catch {
    return null;
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function parseBrief(line: string): OrchestrationV2CrewBrief | null {
  try {
    const value: unknown = JSON.parse(line);
    if (typeof value !== "object" || value === null) return null;
    const row = value as Row;
    if (typeof row.at !== "string") return null;
    return {
      at: row.at,
      headline: str(row.headline),
      story: str(row.story),
      why: str(row.why),
      bug: str(row.bug),
      todos: strings(row.todos),
      told: str(row.told),
      willTell: str(row.willTell),
    };
  } catch {
    return null;
  }
}

/** The last lines of a JSONL file, parsed; empty when the file is missing. */
function readJsonLines<A>(path: string, keep: number, parse: (line: string) => A | null): A[] {
  try {
    return NodeFS.readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .slice(-keep)
      .flatMap((line) => parse(line) ?? []);
  } catch {
    return [];
  }
}

/** Each agent's playbook and latest retros, for the agents that have either. */
export function readCrewGrowth(
  threadIds: ReadonlyArray<string>,
  dir: string = crewGrowthDir(),
): OrchestrationV2CrewGrowth[] {
  const growth: OrchestrationV2CrewGrowth[] = [];
  for (const threadId of threadIds) {
    if (!/^[\w-]+$/.test(threadId)) continue;
    const playbookPath = NodePath.join(dir, "playbooks", `${threadId}.md`);
    const retroPath = NodePath.join(dir, "retros", `${threadId}.jsonl`);
    let playbook = "";
    let playbookUpdatedAt: string | null = null;
    try {
      playbook = NodeFS.readFileSync(playbookPath, "utf8").slice(0, PLAYBOOK_LENGTH);
      playbookUpdatedAt = NodeFS.statSync(playbookPath).mtime.toISOString();
    } catch {
      // No playbook yet.
    }
    const retros = readJsonLines(retroPath, RETROS_PER_AGENT, parseRetro);
    const briefs = readJsonLines(
      NodePath.join(dir, "briefs", `${threadId}.jsonl`),
      BRIEFS_PER_AGENT,
      parseBrief,
    );
    if (playbook.length === 0 && retros.length === 0 && briefs.length === 0) continue;
    growth.push({
      threadId: ThreadId.make(threadId),
      playbook,
      playbookUpdatedAt,
      retros,
      briefs,
    });
  }
  return growth;
}

/** The live Scentra Code state database, unless turned off or absent. */
export function liveScentraStatePath(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.SCENTRA_CREW_SOURCE === "local") return null;
  const path =
    env.SCENTRA_LIVE_SCENTRA_STATE_DB ??
    NodePath.join(NodeOS.homedir(), ".scentra", "userdata", "statev2.sqlite");
  return NodeFS.existsSync(path) ? path : null;
}

/** Reads one database file read-only, opening it per call so no handle outlives a request. */
export function readOnlyFileSource(path: string): CrewSource {
  return {
    kind: "live-scentra",
    all: (query, params) =>
      Effect.try({
        try: () => {
          const db = new NodeSqlite.DatabaseSync(path, { readOnly: true, timeout: 2_000 });
          try {
            db.exec("PRAGMA query_only = 1");
            return db.prepare(query).all(...params) as ReadonlyArray<Row>;
          } finally {
            db.close();
          }
        },
        catch: (cause) => new CrewSourceError({ cause }),
      }),
  };
}

export function sqlClientSource(sql: SqlClient.SqlClient): CrewSource {
  return {
    kind: "local",
    all: (query, params) =>
      sql
        .unsafe<Row>(query, params as Array<Param>)
        .pipe(Effect.mapError((cause) => new CrewSourceError({ cause }))),
  };
}

/** The live Scentra install's database when present and readable, else this server's. */
export const resolveCrewSource = (sql: SqlClient.SqlClient): Effect.Effect<CrewSource> => {
  const path = liveScentraStatePath();
  if (path === null) return Effect.succeed(sqlClientSource(sql));
  const live = readOnlyFileSource(path);
  return live.all("SELECT 1 FROM orchestration_v2_projection_threads LIMIT 1", []).pipe(
    Effect.as(live),
    Effect.orElseSucceed(() => sqlClientSource(sql)),
  );
};

const placeholders = (count: number) => `(${Array.from({ length: count }, () => "?").join(", ")})`;
const str = (value: unknown): string => (typeof value === "string" ? value : "");
const strOrNull = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

interface LinkRow {
  readonly sender: string;
  readonly recipient: string;
  readonly createdAt: string;
  readonly text: string;
}

/** Aggregates agent-to-agent messages, newest first, into pairs and the latest dispatches. */
export function aggregateLinks(rows: ReadonlyArray<LinkRow>): OrchestrationV2ThreadLinks {
  const edges = new Map<
    string,
    {
      senderThreadId: ThreadId;
      recipientThreadId: ThreadId;
      messageCount: number;
      firstSentAt: string;
      lastSentAt: string;
    }
  >();
  for (const row of rows) {
    const key = `${row.sender}\u0000${row.recipient}`;
    const edge = edges.get(key);
    if (edge === undefined) {
      edges.set(key, {
        senderThreadId: ThreadId.make(row.sender),
        recipientThreadId: ThreadId.make(row.recipient),
        messageCount: 1,
        firstSentAt: row.createdAt,
        lastSentAt: row.createdAt,
      });
    } else {
      edge.messageCount += 1;
      edge.firstSentAt = row.createdAt;
    }
  }
  return {
    edges: [...edges.values()],
    dispatches: rows.slice(0, DISPATCH_LIMIT).map((row) => ({
      senderThreadId: ThreadId.make(row.sender),
      recipientThreadId: ThreadId.make(row.recipient),
      sentAt: row.createdAt,
      text: row.text,
    })),
  };
}

export const readCrewLinks = Effect.fn("CrewActivity.readLinks")(function* (
  source: CrewSource,
  input: OrchestrationV2GetThreadLinksInput,
) {
  if (input.projectIds.length === 0) return { edges: [], dispatches: [] };
  const rows = yield* source.all(
    `SELECT
       json_extract(m.payload_json, '$.senderThreadId') AS sender,
       m.thread_id AS recipient,
       m.created_at AS created_at,
       substr(json_extract(m.payload_json, '$.text'), 1, ${DISPATCH_TEXT_LENGTH}) AS text
     FROM orchestration_v2_projection_threads t
     JOIN orchestration_v2_projection_messages m ON m.thread_id = t.thread_id
     JOIN orchestration_v2_projection_threads s
       ON s.thread_id = json_extract(m.payload_json, '$.senderThreadId')
     WHERE t.deleted_at IS NULL
       AND s.deleted_at IS NULL
       AND t.project_id IN ${placeholders(input.projectIds.length)}
       AND json_extract(m.payload_json, '$.senderThreadId') IS NOT NULL
       AND json_extract(m.payload_json, '$.senderThreadId') != m.thread_id
     ORDER BY m.created_at DESC`,
    input.projectIds,
  );
  return aggregateLinks(
    rows.map((row) => ({
      sender: str(row.sender),
      recipient: str(row.recipient),
      createdAt: str(row.created_at),
      text: str(row.text),
    })),
  );
});

/** Tools that are plumbing rather than work: waiting on shells, loading tool schemas. */
const PLUMBING_TOOLS = new Set(["scentra_background_wait", "ToolSearch", "TodoWrite", "Monitor"]);

/** A tool's short name for a recap ("mcp__scentra-code__scentra_thread_send" reads "scentra_thread_send"), or null for plumbing. */
export function toolLabel(name: string): string | null {
  const short = name.startsWith("mcp__") ? name.split("__").slice(2).join("__") || name : name;
  if (short.length === 0 || PLUMBING_TOOLS.has(short)) return null;
  return short;
}

/** What started a run: its first user message names a scheduled task or a sending agent. */
export function runTrigger(message: {
  readonly scheduledTaskId: string | null;
  readonly senderThreadId: string | null;
}): OrchestrationV2CrewRun["trigger"] {
  if (message.scheduledTaskId !== null) return "schedule";
  if (message.senderThreadId !== null) return "agent";
  return "user";
}

export const readCrewActivity = Effect.fn("CrewActivity.read")(function* (
  source: CrewSource,
  input: OrchestrationV2GetThreadLinksInput,
) {
  const readAt = DateTime.formatIso(yield* DateTime.now);
  if (input.projectIds.length === 0) {
    return {
      source: source.kind,
      readAt,
      threads: [],
      runs: [],
      schedules: [],
      links: { edges: [], dispatches: [] },
      growth: [],
    } satisfies OrchestrationV2CrewActivity;
  }
  const projectList = placeholders(input.projectIds.length);

  const threadRows = yield* source.all(
    `SELECT t.thread_id, t.project_id, t.title, t.updated_at,
       EXISTS (
         SELECT 1 FROM orchestration_v2_projection_runtime_requests q
         WHERE q.thread_id = t.thread_id AND q.resolved_at IS NULL
       ) AS pending
     FROM orchestration_v2_projection_threads t
     WHERE t.deleted_at IS NULL AND t.archived_at IS NULL AND t.project_id IN ${projectList}`,
    input.projectIds,
  );
  const threads: OrchestrationV2CrewThread[] = threadRows.map((row) => ({
    threadId: ThreadId.make(str(row.thread_id)),
    projectId: ProjectId.make(str(row.project_id)),
    title: str(row.title),
    updatedAt: str(row.updated_at),
    pendingRequest: Number(row.pending) === 1,
  }));

  const runRows = yield* source.all(
    `SELECT run_id, thread_id, status, requested_at, started_at, completed_at FROM (
       SELECT r.run_id, r.thread_id, r.status, r.requested_at, r.completed_at,
         CASE WHEN json_valid(r.payload_json)
           THEN json_extract(r.payload_json, '$.startedAt') END AS started_at,
         ROW_NUMBER() OVER (PARTITION BY r.thread_id ORDER BY r.ordinal DESC) AS rn
       FROM orchestration_v2_projection_runs r
       JOIN orchestration_v2_projection_threads t ON t.thread_id = r.thread_id
       WHERE t.deleted_at IS NULL AND t.archived_at IS NULL AND t.project_id IN ${projectList}
     ) WHERE rn <= ${RUNS_PER_THREAD}`,
    input.projectIds,
  );
  const runIds = runRows.map((row) => str(row.run_id)).filter((id) => id.length > 0);

  const firstUser = new Map<string, Row>();
  const lastAssistant = new Map<string, string>();
  const toolsByRun = new Map<string, Array<{ name: string; count: number }>>();
  if (runIds.length > 0) {
    const messageRows = yield* source.all(
      `SELECT run_id, role,
         substr(json_extract(payload_json, '$.text'), 1,
           CASE role WHEN 'user' THEN ${PROMPT_LENGTH} ELSE ${RESULT_LENGTH} END) AS text,
         json_extract(payload_json, '$.scheduledTaskId') AS scheduled_task_id,
         json_extract(payload_json, '$.senderThreadId') AS sender_thread_id
       FROM orchestration_v2_projection_messages
       WHERE run_id IN ${placeholders(runIds.length)} AND role IN ('user', 'assistant')
       ORDER BY created_at ASC`,
      runIds,
    );
    const toolRows = yield* source.all(
      `SELECT run_id,
         CASE type
           WHEN 'command_execution' THEN 'shell'
           WHEN 'file_change' THEN 'file edit'
           WHEN 'web_search' THEN 'web search'
           WHEN 'subagent' THEN 'subagent'
           ELSE json_extract(payload_json, '$.toolName')
         END AS name,
         COUNT(*) AS count
       FROM orchestration_v2_projection_turn_items
       WHERE run_id IN ${placeholders(runIds.length)}
         AND type IN ('command_execution', 'file_change', 'web_search', 'subagent', 'dynamic_tool')
         AND json_valid(payload_json)
       GROUP BY run_id, name`,
      runIds,
    );
    for (const row of toolRows) {
      const name = toolLabel(str(row.name));
      if (name === null) continue;
      const runId = str(row.run_id);
      const list = toolsByRun.get(runId) ?? [];
      const existing = list.find((tool) => tool.name === name);
      if (existing) existing.count += Number(row.count) || 0;
      else list.push({ name, count: Number(row.count) || 0 });
      toolsByRun.set(runId, list);
    }
    for (const row of messageRows) {
      const runId = str(row.run_id);
      if (row.role === "user") {
        if (!firstUser.has(runId)) firstUser.set(runId, row);
      } else if (str(row.text).trim().length > 0) {
        lastAssistant.set(runId, str(row.text));
      }
    }
  }
  const runs: OrchestrationV2CrewRun[] = runRows.map((row) => {
    const runId = str(row.run_id);
    const opener = firstUser.get(runId);
    const scheduledTaskId = strOrNull(opener?.scheduled_task_id);
    const senderThreadId = strOrNull(opener?.sender_thread_id);
    return {
      threadId: ThreadId.make(str(row.thread_id)),
      runId,
      status: str(row.status),
      requestedAt: str(row.requested_at),
      completedAt: strOrNull(row.completed_at),
      trigger: runTrigger({ scheduledTaskId, senderThreadId }),
      scheduledTaskId,
      senderThreadId: senderThreadId === null ? null : ThreadId.make(senderThreadId),
      prompt: str(opener?.text),
      result: lastAssistant.get(runId) ?? "",
      startedAt: strOrNull(row.started_at),
      tools: (toolsByRun.get(runId) ?? []).toSorted((a, b) => b.count - a.count),
    };
  });

  const scheduleRows = yield* source.all(
    `SELECT task_id, thread_id, title, substr(prompt, 1, ${PROMPT_LENGTH}) AS prompt, enabled,
       schedule_json, next_run_at, last_run_at, last_run_status
     FROM scheduled_tasks WHERE project_id IN ${projectList}`,
    input.projectIds,
  );
  const schedules: OrchestrationV2CrewSchedule[] = scheduleRows.map((row) => {
    const threadId = strOrNull(row.thread_id);
    return {
      taskId: str(row.task_id),
      threadId: threadId === null ? null : ThreadId.make(threadId),
      title: str(row.title),
      prompt: str(row.prompt),
      enabled: Number(row.enabled) === 1,
      schedule: str(row.schedule_json),
      nextRunAt: strOrNull(row.next_run_at),
      lastRunAt: strOrNull(row.last_run_at),
      lastRunStatus: str(row.last_run_status),
    };
  });

  const links = yield* readCrewLinks(source, input);
  const growth = readCrewGrowth(threads.map((thread) => thread.threadId));
  return {
    source: source.kind,
    readAt,
    threads,
    runs,
    schedules,
    links,
    growth,
  } satisfies OrchestrationV2CrewActivity;
});
