import type {
  OrchestrationV2CrewActivity,
  OrchestrationV2CrewBrief,
  OrchestrationV2CrewGrowth,
  OrchestrationV2CrewRetro,
  OrchestrationV2CrewRun,
  OrchestrationV2CrewSchedule,
  ThreadId,
} from "@scentra/contracts";

import {
  buildCrewModel,
  type CrewDispatch,
  type CrewModel,
  type CrewRole,
  type CrewStatus,
} from "./crewModel";

/** How a schedule repeats, decoded from its stored JSON. */
export type ScheduleRule =
  | { readonly kind: "interval"; readonly everyMinutes: number }
  | {
      readonly kind: "daily";
      readonly timeOfDay: string;
      /** 0 Sunday to 6 Saturday; empty means every day. */
      readonly weekdays: ReadonlyArray<number>;
    }
  | { readonly kind: "once"; readonly runAt: string | null }
  | { readonly kind: "unknown" };

export interface AgentSchedule extends OrchestrationV2CrewSchedule {
  readonly rule: ScheduleRule;
}

export interface AgentLink {
  readonly id: ThreadId;
  readonly title: string;
  /** Messages this agent received from the other one. */
  readonly inbound: number;
  /** Messages this agent sent to the other one. */
  readonly outbound: number;
  readonly lastAt: string;
}

export interface CrewAgent {
  readonly id: ThreadId;
  readonly title: string;
  readonly role: CrewRole;
  readonly status: CrewStatus;
  readonly updatedAt: string;
  /** Newest first. */
  readonly runs: ReadonlyArray<OrchestrationV2CrewRun>;
  /** Enabled schedules with a next run, soonest first. */
  readonly upcoming: ReadonlyArray<AgentSchedule>;
  /** Every schedule bound to this thread, paused and finished ones included: upcoming first. */
  readonly schedules: ReadonlyArray<AgentSchedule>;
  /** Enabled schedules whose last run failed. */
  readonly failing: ReadonlyArray<AgentSchedule>;
  /** The captain's latest message to this agent: its standing orders. */
  readonly latestOrder: CrewDispatch | null;
  /** This agent's latest message to its captain. */
  readonly latestReport: CrewDispatch | null;
  /** Everyone this agent messages or hears from, busiest first. */
  readonly links: ReadonlyArray<AgentLink>;
  /** Its playbook and scored retros, once it has any. */
  readonly growth: OrchestrationV2CrewGrowth | null;
}

export interface CrewActivityModel {
  readonly crew: CrewModel;
  readonly agents: ReadonlyMap<ThreadId, CrewAgent>;
  /** The captain first, then its crew in order of orders received, then everyone else. */
  readonly order: ReadonlyArray<ThreadId>;
  readonly captain: CrewAgent | null;
  /** Every agent's next scheduled runs across the project, soonest first. */
  readonly agenda: ReadonlyArray<{ readonly agent: CrewAgent; readonly schedule: AgentSchedule }>;
  /** Every active schedule whose last run failed, across the crew. */
  readonly failing: ReadonlyArray<{ readonly agent: CrewAgent; readonly schedule: AgentSchedule }>;
}

const RUNNING = new Set(["running", "pending", "queued", "starting", "preparing"]);
const FAILED = new Set(["failed", "interrupted"]);
/** A run that finished this recently still reads as done, not idle. */
const RECENT_DONE_MS = 30 * 60_000;

export function parseScheduleRule(json: string): ScheduleRule {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return { kind: "unknown" };
  }
  if (typeof value !== "object" || value === null) return { kind: "unknown" };
  const record = value as Record<string, unknown>;
  if (record.type === "interval" && typeof record.everyMs === "number") {
    return { kind: "interval", everyMinutes: Math.max(1, Math.round(record.everyMs / 60_000)) };
  }
  if (record.type === "fixed_time" && typeof record.timeOfDay === "string") {
    const weekdays = Array.isArray(record.weekdays)
      ? record.weekdays.filter((day): day is number => typeof day === "number")
      : [];
    return { kind: "daily", timeOfDay: record.timeOfDay, weekdays };
  }
  if (record.type === "once") {
    return { kind: "once", runAt: typeof record.runAt === "string" ? record.runAt : null };
  }
  return { kind: "unknown" };
}

export function agentStatus(
  runs: ReadonlyArray<OrchestrationV2CrewRun>,
  pendingRequest: boolean,
  now: number,
): CrewStatus {
  if (pendingRequest) return "input";
  const latest = runs[0];
  if (latest === undefined) return "idle";
  if (RUNNING.has(latest.status)) return "working";
  if (FAILED.has(latest.status)) return "failed";
  const finished = Date.parse(latest.completedAt ?? latest.requestedAt);
  return now - finished < RECENT_DONE_MS ? "done" : "idle";
}

/** Markdown inline syntax as plain text: links keep their label, emphasis and code lose marks. */
export function plainInline(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1");
}

/** A message's first meaningful line, without markdown markers or a "From X," preamble. */
export function firstLine(text: string): string {
  const lines = plainInline(text)
    .split("\n")
    .map((line) => line.trim().replace(/^[#>*\-\s]+/, ""))
    .filter((line) => line.length > 0);
  const first = lines[0] ?? "";
  if (/^from (the )?.{1,60}[,:.]\s*$/i.test(first) && lines.length > 1) return lines[1]!;
  return first.replace(/^from (the )?[^,:]{1,40}[,:]\s*/i, "");
}

/** A bare slash command such as /compact: upkeep, not a task. */
export function isHousekeepingRun(run: Pick<OrchestrationV2CrewRun, "prompt">): boolean {
  return /^\/[\w-]+\s*$/.test(run.prompt.trim());
}

/** Consecutive runs of one scheduled task, shown as one entry with a count. */
export interface RunGroup {
  readonly run: OrchestrationV2CrewRun;
  readonly count: number;
}

export function groupRuns(runs: ReadonlyArray<OrchestrationV2CrewRun>): ReadonlyArray<RunGroup> {
  const groups: { run: OrchestrationV2CrewRun; count: number }[] = [];
  for (const run of runs) {
    const last = groups.at(-1);
    if (
      last !== undefined &&
      run.scheduledTaskId !== null &&
      run.scheduledTaskId === last.run.scheduledTaskId &&
      run.status === last.run.status
    ) {
      last.count += 1;
    } else {
      groups.push({ run, count: 1 });
    }
  }
  return groups;
}

export function buildCrewActivityModel(
  activity: OrchestrationV2CrewActivity,
  now: number,
): CrewActivityModel {
  const runsByThread = new Map<ThreadId, OrchestrationV2CrewRun[]>();
  for (const run of activity.runs) {
    if (isHousekeepingRun(run)) continue;
    const list = runsByThread.get(run.threadId) ?? [];
    list.push(run);
    runsByThread.set(run.threadId, list);
  }
  for (const list of runsByThread.values()) {
    list.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  }

  const threads = activity.threads.map((thread) => {
    const runs = runsByThread.get(thread.threadId) ?? [];
    return {
      id: thread.threadId,
      title: thread.title,
      status: agentStatus(runs, thread.pendingRequest, now),
      updatedAt: thread.updatedAt,
    };
  });
  const crew = buildCrewModel(threads, activity.links);
  const titles = new Map(threads.map((thread) => [thread.id, thread.title] as const));

  const schedulesByThread = new Map<ThreadId, AgentSchedule[]>();
  for (const schedule of activity.schedules) {
    if (schedule.threadId === null) continue;
    const list = schedulesByThread.get(schedule.threadId) ?? [];
    list.push({ ...schedule, rule: parseScheduleRule(schedule.schedule) });
    schedulesByThread.set(schedule.threadId, list);
  }
  const isUpcoming = (schedule: AgentSchedule) => schedule.enabled && schedule.nextRunAt !== null;
  for (const list of schedulesByThread.values()) {
    // Upcoming first by next run, then paused or finished ones by title.
    list.sort(
      (a, b) =>
        Number(isUpcoming(b)) - Number(isUpcoming(a)) ||
        (a.nextRunAt ?? "").localeCompare(b.nextRunAt ?? "") ||
        a.title.localeCompare(b.title),
    );
  }

  const growthByThread = new Map(
    (activity.growth ?? []).map((growth) => [growth.threadId, growth] as const),
  );
  const captainIds = new Set(crew.captains.map((captain) => captain.id));
  const agents = new Map<ThreadId, CrewAgent>();
  for (const member of crew.members.values()) {
    const captainId = member.directedBy[0];
    const linkMap = new Map<ThreadId, { inbound: number; outbound: number; lastAt: string }>();
    for (const edge of crew.edges) {
      const other = edge.from === member.id ? edge.to : edge.to === member.id ? edge.from : null;
      if (other === null) continue;
      const link = linkMap.get(other) ?? { inbound: 0, outbound: 0, lastAt: "" };
      if (edge.from === member.id) link.outbound += edge.count;
      else link.inbound += edge.count;
      if (edge.lastSentAt > link.lastAt) link.lastAt = edge.lastSentAt;
      linkMap.set(other, link);
    }
    const latestOrder =
      crew.dispatches.find(
        (dispatch) =>
          dispatch.to === member.id &&
          (captainId === undefined ? captainIds.has(dispatch.from) : dispatch.from === captainId),
      ) ?? null;
    const latestReport =
      captainId === undefined
        ? null
        : (crew.dispatches.find(
            (dispatch) => dispatch.from === member.id && dispatch.to === captainId,
          ) ?? null);
    agents.set(member.id, {
      id: member.id,
      title: member.title,
      role: member.role,
      status: member.status,
      updatedAt: member.updatedAt,
      runs: runsByThread.get(member.id) ?? [],
      upcoming: (schedulesByThread.get(member.id) ?? []).filter(isUpcoming),
      schedules: schedulesByThread.get(member.id) ?? [],
      failing: (schedulesByThread.get(member.id) ?? []).filter(
        (schedule) => schedule.enabled && schedule.lastRunStatus === "failed",
      ),
      latestOrder,
      latestReport,
      links: [...linkMap.entries()]
        .map(([id, link]) => ({ id, title: titles.get(id) ?? "", ...link }))
        .toSorted((a, b) => b.inbound + b.outbound - (a.inbound + a.outbound)),
      growth: growthByThread.get(member.id) ?? null,
    });
  }

  const busy = (agent: CrewAgent) => agent.runs[0]?.requestedAt ?? agent.updatedAt;
  const order: ThreadId[] = [
    ...crew.captains.map((captain) => captain.id),
    ...crew.crew.map((member) => member.id),
    ...crew.solo
      .map((member) => agents.get(member.id)!)
      .filter((agent) => agent.runs.length > 0 || agent.upcoming.length > 0)
      .toSorted((a, b) => busy(b).localeCompare(busy(a)))
      .map((agent) => agent.id),
  ];

  const agenda = [...agents.values()]
    .flatMap((agent) => agent.upcoming.map((schedule) => ({ agent, schedule })))
    .toSorted((a, b) => (a.schedule.nextRunAt ?? "").localeCompare(b.schedule.nextRunAt ?? ""));

  const failing = order.flatMap((id) => {
    const agent = agents.get(id);
    return agent ? agent.failing.map((schedule) => ({ agent, schedule })) : [];
  });

  const captainId = crew.captains[0]?.id;
  return {
    crew,
    agents,
    order,
    captain: captainId === undefined ? null : (agents.get(captainId) ?? null),
    agenda,
    failing,
  };
}

export interface PlaybookSection {
  readonly title: string;
  readonly items: ReadonlyArray<string>;
}

/**
 * A playbook's `##` sections and their bullet points, leaving out the template's placeholder
 * bullets (the ones wrapped in parentheses) and sections with nothing learned yet.
 */
export function playbookSections(markdown: string): ReadonlyArray<PlaybookSection> {
  const sections: Array<{ title: string; items: string[] }> = [];
  let current: { title: string; items: string[] } | null = null;
  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      current = { title: line.slice(3).trim(), items: [] };
      sections.push(current);
      continue;
    }
    if (current === null || !/^[-*] /.test(line)) continue;
    const item = plainInline(line.slice(2).trim());
    if (item.length === 0 || (item.startsWith("(") && item.endsWith(")"))) continue;
    current.items.push(item);
  }
  return sections.filter((section) => section.items.length > 0);
}

/** The mean of the latest retro scores, to one decimal, or null with none. */
export function averageScore(scores: ReadonlyArray<number>): number | null {
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10;
}

/**
 * One agent's recap in plain parts: what it last did, why that matters, how, how long it took,
 * what it does next and when. Read from its latest finished run, the retro it logged for that run when there
 * is one, and its schedules.
 */
export interface AgentRecap {
  /** The run the recap is about: the one in progress, else the latest finished one. */
  readonly run: OrchestrationV2CrewRun | null;
  /** The retro the agent logged for that run, when it logged one. */
  readonly retro: OrchestrationV2CrewRetro | null;
  readonly working: boolean;
  readonly outcome: "done" | "failed" | "working" | "none";
  readonly done: string;
  /** Why the work matters, as the agent logged it; empty when it didn't say. */
  readonly why: string;
  readonly how: string;
  /** Start and end of the work; end null while it is still going. */
  readonly startedAt: string | null;
  readonly endedAt: string | null;
  /** The agent's own duration from its retro, when the run's timestamps are missing. */
  readonly reportedDuration: string;
  readonly next: string;
  readonly nextAt: string | null;
}

const RETRO_SLACK_MS = 15 * 60_000;
const HOW_TOOLS = 4;

/** What a tool means in plain words, so the How line reads as activity, not tool names. */
const PLAIN_TOOLS: ReadonlyArray<readonly [ReadonlyArray<string>, string]> = [
  [["shell", "bash", "command"], "ran commands"],
  [["file edit", "edit", "write"], "edited files"],
  [["web search", "websearch", "webfetch", "web_fetch"], "searched the web"],
  [["subagent", "agent", "delegate"], "used helper agents"],
  [["thread_send", "sendmessage"], "messaged other agents"],
  [["thread_read", "thread_list", "thread_search"], "read other agents' updates"],
  [["schedule"], "updated schedules"],
  [["ardia", "browser", "preview", "playwright"], "used the browser"],
  [["computer", "cua"], "used desktop apps"],
];

export function plainToolName(name: string): string {
  const low = name.toLowerCase();
  const match = PLAIN_TOOLS.find(([keys]) => keys.some((key) => low.includes(key)));
  return match ? match[1] : low.replaceAll("_", " ");
}

/** "Ran commands, messaged other agents": what the run's busiest tools did, in plain words. */
export function toolsLine(tools: OrchestrationV2CrewRun["tools"]): string {
  const labels = [...new Set(tools.map((tool) => plainToolName(tool.name)))].slice(0, HOW_TOOLS);
  const line = labels.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** The retro an agent logged during a run, or shortly after it ended. */
export function retroForRun(
  run: OrchestrationV2CrewRun,
  retros: ReadonlyArray<OrchestrationV2CrewRetro>,
  now: number,
): OrchestrationV2CrewRetro | null {
  const start = Date.parse(run.startedAt ?? run.requestedAt);
  const end = run.completedAt === null ? now : Date.parse(run.completedAt);
  for (let index = retros.length - 1; index >= 0; index -= 1) {
    const retro = retros[index]!;
    const at = Date.parse(retro.at);
    if (at >= start - 60_000 && at <= end + RETRO_SLACK_MS) return retro;
  }
  return null;
}

export function agentRecap(agent: CrewAgent, now: number): AgentRecap {
  const run =
    agent.runs.find((candidate) => RUNNING.has(candidate.status)) ??
    agent.runs.find((candidate) => candidate.completedAt !== null) ??
    null;
  const working = run !== null && RUNNING.has(run.status);
  const retro = run === null ? null : retroForRun(run, agent.growth?.retros ?? [], now);
  const schedule = agent.upcoming[0] ?? null;
  const retroNextAt =
    retro !== null && retro.nextAt.length > 0 && Date.parse(retro.nextAt) > now
      ? retro.nextAt
      : null;
  const outcome =
    run === null
      ? "none"
      : working
        ? "working"
        : FAILED.has(run.status) || retro?.outcome === "failed"
          ? "failed"
          : "done";
  const done =
    retro?.done ||
    (run === null ? "" : working ? firstLine(run.prompt) : firstLine(run.result)) ||
    (run === null ? "" : firstLine(run.prompt));
  return {
    run,
    retro,
    working,
    outcome,
    done,
    why: retro?.why ?? "",
    how: retro?.how || (run === null ? "" : toolsLine(run.tools)),
    startedAt: run === null ? null : (run.startedAt ?? run.requestedAt),
    endedAt: run?.completedAt ?? null,
    reportedDuration: retro?.duration ?? "",
    next: retro?.next || schedule?.title || "",
    nextAt: retroNextAt ?? schedule?.nextRunAt ?? null,
  };
}

/**
 * What the user reads about one agent on the Crew page: a one-line headline for the collapsed row
 * and, opened, a few plain sentences, why it matters, any bug, the next to-dos, and what the
 * captain told it and will tell it next. The newest of the captain's brief and the agent's own
 * retro wins field by field; the run itself is the last resort.
 */
export interface AgentSummary {
  readonly recap: AgentRecap;
  readonly headline: string;
  readonly story: string;
  /** The story is the agent's own last message, not a summary written for the user. */
  readonly storyIsRaw: boolean;
  readonly why: string;
  readonly bug: string;
  readonly todos: ReadonlyArray<string>;
  /** What the captain told this agent: its brief when there is one, else its latest message. */
  readonly told: { readonly text: string; readonly at: string } | null;
  readonly willTell: string;
  /** Who wrote the summary. */
  readonly source: "captain" | "agent" | "run" | "none";
}

interface SummarySource {
  readonly by: "captain" | "agent";
  readonly at: string;
  readonly headline: string;
  readonly story: string;
  readonly why: string;
  readonly bug: string;
  readonly todos: ReadonlyArray<string>;
}

/**
 * A captain's message without its "Captain, 18:55 ET." or "Captain, Fri Dec 18 14:20 ET."
 * signature, so the instruction itself comes first.
 */
export function withoutSignature(text: string): string {
  return text
    .trim()
    .replace(/^captain\s*[,:]\s*/i, "")
    .replace(
      /^(?:[A-Z][a-z]{2},? )?(?:[A-Z][a-z]{2} \d{1,2},? )?\d{1,2}:\d{2}\s*(?:Z|ET|UTC)?[.:]\s*/,
      "",
    )
    .trim();
}

/** The message minus its first line when that line is already the headline. */
function withoutHeadline(text: string, headline: string): string {
  const trimmed = text.trim();
  const newline = trimmed.indexOf("\n");
  const first = newline === -1 ? trimmed : trimmed.slice(0, newline);
  if (headline.length === 0 || !first.includes(headline)) return trimmed;
  return newline === -1 ? "" : trimmed.slice(newline + 1).trim();
}

function latestBrief(agent: CrewAgent): OrchestrationV2CrewBrief | null {
  return agent.growth?.briefs.at(-1) ?? null;
}

export function agentSummary(agent: CrewAgent, now: number): AgentSummary {
  const recap = agentRecap(agent, now);
  const brief = latestBrief(agent);
  const sources: SummarySource[] = [];
  if (brief) sources.push({ by: "captain", ...brief });
  if (recap.retro) {
    sources.push({ by: "agent", ...recap.retro, headline: recap.retro.done });
  }
  sources.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const pick = (field: "headline" | "story" | "why" | "bug") =>
    sources.find((source) => source[field].trim().length > 0) ?? null;
  const headlineSource = pick("headline");
  const storySource = pick("story");
  const todoSource = sources.find((source) => source.todos.length > 0) ?? null;
  const scheduleTitle =
    recap.run?.scheduledTaskId != null
      ? agent.schedules.find((schedule) => schedule.taskId === recap.run?.scheduledTaskId)?.title
      : undefined;
  const headline = recap.working
    ? (scheduleTitle ?? recap.done)
    : (headlineSource?.headline ?? recap.done);
  const rawStory =
    recap.run === null ? "" : withoutHeadline(plainInline(recap.run.result), headline);
  const order = agent.latestOrder;
  return {
    recap,
    headline,
    story: storySource?.story ?? rawStory,
    storyIsRaw: storySource === null && rawStory.length > 0,
    why: pick("why")?.why ?? "",
    bug: pick("bug")?.bug ?? "",
    todos: todoSource?.todos ?? (recap.next ? [recap.next] : []),
    told:
      brief && brief.told.trim()
        ? { text: brief.told, at: brief.at }
        : order
          ? { text: withoutSignature(plainInline(order.text)), at: order.sentAt }
          : null,
    willTell: brief?.willTell ?? "",
    source:
      headlineSource?.by ?? storySource?.by ?? (recap.run === null ? "none" : ("run" as const)),
  };
}
