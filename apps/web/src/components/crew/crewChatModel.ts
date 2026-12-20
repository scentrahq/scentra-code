import type {
  OrchestrationV2CrewBrief,
  OrchestrationV2CrewRun,
  ThreadId,
} from "@scentra/contracts";

import {
  type AgentSchedule,
  type CrewActivityModel,
  type CrewAgent,
  firstLine,
  plainInline,
  retroForRun,
  withoutSignature,
} from "./crewActivityModel";

/**
 * The Crew page as a messaging app: each agent is a chat, and its runs read as texts. What you
 * or the Captain asked comes in as a message, the agent says "On it" while it works and texts
 * back a one-line result when it's done. Everything else waits behind "More".
 */

export type ChatSender =
  | { readonly kind: "me" }
  /** The agent the chat is with. */
  | { readonly kind: "agent" }
  /** The Captain or another agent writing into this chat; name empty when unknown. */
  | { readonly kind: "peer"; readonly id: ThreadId; readonly name: string }
  | { readonly kind: "system" };

/** What opens under "More": the plain-language detail behind a one-line text. */
export interface ChatDetails {
  readonly story: string;
  readonly why: string;
  readonly bug: string;
  readonly todos: ReadonlyArray<string>;
  /** On the Captain's plan: what it will tell each agent. */
  readonly orders: ReadonlyArray<{ readonly name: string; readonly text: string }>;
}

export type ChatTone =
  /** An ordinary text. */
  | "plain"
  /** A short "On it". */
  | "ack"
  /** Typing dots while the agent works. */
  | "working"
  | "failed"
  /** The agent waits on an answer only you can give. */
  | "input"
  /** Something scheduled: the agent's next run, or what the Captain will say next. */
  | "planned";

/**
 * A stock line the page words in the reader's language: "On it.", "Starting: <text>", "I need an
 * answer from you", "What I'll tell the crew next".
 */
export type ChatPhrase = "on-it" | "starting" | "needs-answer" | "crew-plan";

export interface ChatMessage {
  readonly id: string;
  readonly at: string;
  readonly from: ChatSender;
  /** What was said; empty when the page words it, from `phrase` or the tone. */
  readonly text: string;
  readonly phrase: ChatPhrase | null;
  readonly details: ChatDetails | null;
  readonly tone: ChatTone;
  readonly runId: string | null;
}

export interface CrewChat {
  readonly agent: CrewAgent;
  /** What you call it: its first name when the crew has names, else its job. */
  readonly name: string;
  /** Its job: "Contact forms". */
  readonly role: string;
  /** Oldest first, planned messages last. */
  readonly messages: ReadonlyArray<ChatMessage>;
  /** The newest message that has happened, for the inbox preview. */
  readonly last: ChatMessage | null;
  readonly lastAt: string;
  readonly working: boolean;
  /** Waiting on you, or its last scheduled run failed. */
  readonly needsYou: boolean;
  /** The latest summary names a product bug. */
  readonly bug: boolean;
}

const RUNNING = new Set(["running", "pending", "queued", "starting", "preparing"]);
const FAILED = new Set(["failed", "interrupted"]);
const HEADLINE_LENGTH = 220;

/** Notes Scentra Code itself writes into a thread when background work ends: not anyone's message. */
const SYSTEM_NOTICE =
  /^(background (task|command)\b|delegated task\b|note: the scentra server\b|continue where you left off\b|job (loop|bot)\b|<task-notification>|monitor\b|\/[\w-]+\s*$)/i;

/** A scheduled check-in that found nothing to do: kept out of the chat unless it's the latest. */
const QUIET_REPLY =
  /\b(no update\b|outside (the )?update hours|past the [\w: ]*cutoff|nothing new to report|nothing to report|no reply (was )?needed|nothing (needed|to do))/i;

export function isQuietReply(text: string): boolean {
  return QUIET_REPLY.test(text);
}

export function isSystemNotice(prompt: string): boolean {
  return SYSTEM_NOTICE.test(prompt.trim());
}

/** An agent's name without the crew's shared prefix: "CO Contact forms" reads "Contact forms". */
export function agentName(title: string, prefix: string | undefined): string {
  const trimmed = title.trim();
  if (prefix !== undefined && trimmed.toLowerCase().startsWith(`${prefix.toLowerCase()} `)) {
    return trimmed.slice(prefix.length + 1).trim();
  }
  return trimmed;
}

/** A schedule's title without the agent's name or prefix in front: "Bluesky daily + /best". */
export function scheduleLabel(title: string, name: string, prefix: string | undefined): string {
  let label = agentName(title, prefix).replace(/^[:\s]+/, "");
  if (label.toLowerCase().startsWith(name.toLowerCase())) {
    const rest = label.slice(name.length).replace(/^[\s:·-]+/, "");
    if (rest.length > 0) label = rest;
  }
  label = label.replace(/^(\d{1,2}:\d{2})\s+(?=\S)/, "");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** The first plain line of a message, cut at a sentence when it runs long. */
export function headlineOf(text: string): string {
  let line = firstLine(text).trim();
  // A short "CO GEO panel, Dec 19 end of day:" header introduces the message; skip to it.
  if (line.endsWith(":") && line.length <= 80) {
    const rest = restOf(text);
    if (rest.length > 0) line = firstLine(rest).trim() || line;
  }
  if (line.length <= HEADLINE_LENGTH) return line;
  const cut = line.slice(0, HEADLINE_LENGTH);
  let sentenceEnd = -1;
  for (const match of cut.matchAll(/[.!?](?=\s)/g)) sentenceEnd = match.index;
  if (sentenceEnd > 60) return cut.slice(0, sentenceEnd + 1);
  return `${cut.replace(/\s+\S*$/, "")}…`;
}

/** Everything after the first meaningful line, as plain text with its line breaks. */
export function restOf(text: string): string {
  const lines = plainInline(text).split("\n");
  const first = lines.findIndex((line) => line.replace(/^[#>*\-\s]+/, "").trim().length > 0);
  if (first === -1) return "";
  return lines
    .slice(first + 1)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The agent's own message behind a headline: the rest, or all of it when the headline isn't its first line. */
function fullStory(result: string, headline: string): string {
  const first = firstLine(result).trim();
  const rest = restOf(result);
  return headline === first ? rest : [first, rest].filter((part) => part.length > 0).join("\n\n");
}

function details(parts: Partial<ChatDetails>): ChatDetails | null {
  const result: ChatDetails = {
    story: parts.story?.trim() ?? "",
    why: parts.why?.trim() ?? "",
    bug: parts.bug?.trim() ?? "",
    todos: (parts.todos ?? []).filter((todo) => todo.trim().length > 0),
    orders: parts.orders ?? [],
  };
  const empty =
    result.story.length === 0 &&
    result.why.length === 0 &&
    result.bug.length === 0 &&
    result.todos.length === 0 &&
    result.orders.length === 0;
  return empty ? null : result;
}

function isPlanNote(text: string): boolean {
  return /^nothing new\b/i.test(text.trim());
}

interface ChatContext {
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  /** First names by thread title, when the crew has them. */
  readonly names: ReadonlyMap<string, string>;
}

function displayName(title: string, context: ChatContext): string {
  return context.names.get(title) ?? agentName(title, context.prefix);
}

function peerOf(id: ThreadId | null, context: ChatContext): ChatSender {
  if (id === null) return { kind: "system" };
  const peer = context.model.agents.get(id);
  return { kind: "peer", id, name: peer ? displayName(peer.title, context) : "" };
}

function scheduleFor(agent: CrewAgent, run: OrchestrationV2CrewRun): AgentSchedule | undefined {
  return run.scheduledTaskId === null
    ? undefined
    : agent.schedules.find((schedule) => schedule.taskId === run.scheduledTaskId);
}

/** The Captain's brief, when it is about this run: written after the run began. */
function briefFor(
  run: OrchestrationV2CrewRun,
  brief: OrchestrationV2CrewBrief | null,
  latestDone: OrchestrationV2CrewRun | undefined,
): OrchestrationV2CrewBrief | null {
  if (brief === null || latestDone === undefined || run.runId !== latestDone.runId) return null;
  return Date.parse(brief.at) >= Date.parse(run.startedAt ?? run.requestedAt) ? brief : null;
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function runMessages(
  agent: CrewAgent,
  /** Its job, which schedule titles start with: "Contact forms". */
  role: string,
  run: OrchestrationV2CrewRun,
  latestDone: OrchestrationV2CrewRun | undefined,
  context: ChatContext,
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  const working = RUNNING.has(run.status);
  const notice = isSystemNotice(run.prompt);
  const newest = agent.runs[0]?.runId === run.runId;
  if (
    !working &&
    !newest &&
    run.trigger !== "user" &&
    !FAILED.has(run.status) &&
    isQuietReply(firstLine(run.result))
  ) {
    return messages;
  }
  const startedAt = run.startedAt ?? run.requestedAt;
  const schedule = scheduleFor(agent, run);
  const label = schedule ? scheduleLabel(schedule.title, role, context.prefix) : "";

  if (!notice) {
    if (run.trigger === "schedule") {
      messages.push({
        id: `${run.runId}:opener`,
        at: run.requestedAt,
        from: { kind: "system" },
        text: label,
        details: null,
        phrase: null,
        tone: "plain",
        runId: run.runId,
      });
    } else if (run.trigger === "agent") {
      const text = withoutSignature(plainInline(run.prompt));
      messages.push({
        id: `${run.runId}:opener`,
        at: run.requestedAt,
        from: peerOf(run.senderThreadId, context),
        text: capitalized(headlineOf(text)),
        details: details({ story: restOf(text) }),
        phrase: null,
        tone: "plain",
        runId: run.runId,
      });
    } else {
      messages.push({
        id: `${run.runId}:opener`,
        at: run.requestedAt,
        from: { kind: "me" },
        text: run.prompt.trim(),
        details: null,
        phrase: null,
        tone: "plain",
        runId: run.runId,
      });
    }
  }

  // "On it" answers your own messages; for the Captain's or a schedule's, only while working.
  if (!notice && (run.trigger === "user" || working)) {
    messages.push({
      id: `${run.runId}:ack`,
      at: startedAt,
      from: { kind: "agent" },
      text: run.trigger === "schedule" ? label : "",
      phrase: run.trigger === "schedule" ? "starting" : "on-it",
      details: null,
      tone: "ack",
      runId: run.runId,
    });
  }

  if (working) {
    messages.push({
      id: `${run.runId}:typing`,
      at: new Date(context.now).toISOString(),
      from: { kind: "agent" },
      text: "",
      details: null,
      phrase: null,
      tone: "working",
      runId: run.runId,
    });
    return messages;
  }

  const endedAt = run.completedAt ?? run.requestedAt;
  const retro = retroForRun(run, agent.growth?.retros ?? [], context.now);
  const brief = briefFor(run, agent.growth?.briefs.at(-1) ?? null, latestDone);
  const failed = FAILED.has(run.status) || retro?.outcome === "failed";
  const result = run.result.trim();
  if (result.length === 0 && !failed && retro === null) return messages;

  const headline =
    brief?.headline.trim() || retro?.done.trim() || (result.length > 0 ? headlineOf(result) : "");
  messages.push({
    id: `${run.runId}:reply`,
    at: endedAt,
    from: { kind: "agent" },
    text: headline,
    phrase: null,
    details: details({
      story: brief?.story || retro?.story || fullStory(result, headline),
      why: brief?.why || retro?.why || "",
      bug: brief?.bug || retro?.bug || "",
      todos: brief && brief.todos.length > 0 ? brief.todos : (retro?.todos ?? []),
    }),
    tone: failed ? "failed" : "plain",
    runId: run.runId,
  });
  return messages;
}

/**
 * Two runs can carry the same reply, as when a background job's wake-up repeats the summary or
 * both runs logged one retro: the later copy stays.
 */
function dedupeReplies(messages: ReadonlyArray<ChatMessage>): ChatMessage[] {
  const kept: ChatMessage[] = [];
  for (const message of messages) {
    const previous = kept.findLast(
      (candidate) => candidate.from.kind === "agent" && candidate.tone !== "ack",
    );
    if (
      previous !== undefined &&
      message.from.kind === "agent" &&
      message.tone === "plain" &&
      previous.tone === "plain" &&
      message.text.length > 0 &&
      previous.text === message.text
    ) {
      kept.splice(kept.indexOf(previous), 1);
    }
    kept.push(message);
  }
  return kept;
}

/** One agent's conversation: its runs as texts, then what it does next. */
export function agentChat(agent: CrewAgent, context: ChatContext): CrewChat {
  const role = agentName(agent.title, context.prefix);
  const name = displayName(agent.title, context);
  const runs = agent.runs.toReversed();
  const latestDone = agent.runs.find((run) => !RUNNING.has(run.status));
  const messages = dedupeReplies(
    runs.flatMap((run) => runMessages(agent, role, run, latestDone, context)),
  );

  if (agent.status === "input") {
    messages.push({
      id: `${agent.id}:input`,
      at: agent.updatedAt,
      from: { kind: "agent" },
      text: "",
      phrase: "needs-answer",
      details: null,
      tone: "input",
      runId: null,
    });
  }

  const happened = messages
    .filter((message) => message.tone !== "working")
    .toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const typing = messages.filter((message) => message.tone === "working");
  const last = happened.at(-1) ?? null;

  const planned: ChatMessage[] = [];
  const brief = agent.growth?.briefs.at(-1) ?? null;
  const next = agent.upcoming[0];
  if (next?.nextRunAt) {
    const retroTodos = agent.growth?.retros.at(-1)?.todos ?? [];
    const todos = brief && brief.todos.length > 0 ? brief.todos : retroTodos;
    planned.push({
      id: `${agent.id}:next`,
      at: next.nextRunAt,
      from: { kind: "agent" },
      text: scheduleLabel(next.title, role, context.prefix),
      details: details({ todos }),
      phrase: null,
      tone: "planned",
      runId: null,
    });
  }
  if (agent.role === "captain") {
    const orders = context.model.order.flatMap((id) => {
      const member = context.model.agents.get(id);
      const willTell = member?.growth?.briefs.at(-1)?.willTell.trim() ?? "";
      if (member === undefined || member.id === agent.id || willTell.length === 0) return [];
      if (isPlanNote(willTell)) return [];
      return [{ name: displayName(member.title, context), text: willTell }];
    });
    if (orders.length > 0) {
      planned.push({
        id: `${agent.id}:orders`,
        at: next?.nextRunAt ?? new Date(context.now).toISOString(),
        from: { kind: "agent" },
        text: "",
        phrase: "crew-plan",
        details: details({ orders }),
        tone: "planned",
        runId: null,
      });
    }
  } else if (brief && brief.willTell.trim().length > 0 && !isPlanNote(brief.willTell)) {
    const captainId = context.model.captain?.id ?? null;
    planned.push({
      id: `${agent.id}:will-tell`,
      at: next?.nextRunAt ?? brief.at,
      from: peerOf(captainId, context),
      text: brief.willTell.trim(),
      details: null,
      phrase: null,
      tone: "planned",
      runId: null,
    });
  }

  const summaryBug = brief?.bug.trim() || agent.growth?.retros.at(-1)?.bug.trim() || "";
  return {
    agent,
    name,
    role,
    messages: [...happened, ...typing, ...planned],
    last,
    lastAt: last?.at ?? agent.updatedAt,
    working: typing.length > 0 || agent.status === "working",
    needsYou: agent.status === "input" || agent.status === "failed" || agent.failing.length > 0,
    bug: summaryBug.length > 0,
  };
}

/** Every chat in the crew: the Captain pinned first, then the latest conversations. */
export function crewChats(
  model: CrewActivityModel,
  prefix: string | undefined,
  now: number,
  names: ReadonlyMap<string, string> = new Map(),
): ReadonlyArray<CrewChat> {
  const context = { model, prefix, now, names };
  // Helper threads that never said anything stay out of the inbox.
  const chats = model.order.flatMap((id) => {
    const agent = model.agents.get(id);
    if (agent === undefined) return [];
    const chat = agentChat(agent, context);
    return chat.messages.length > 0 ? [chat] : [];
  });
  const captainId = model.captain?.id;
  return chats.toSorted(
    (a, b) =>
      Number(b.agent.id === captainId) - Number(a.agent.id === captainId) ||
      Date.parse(b.lastAt) - Date.parse(a.lastAt),
  );
}
