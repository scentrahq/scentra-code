import type { OrchestrationV2ThreadLinks, ThreadId } from "@scentra/contracts";

/** What a thread needs, in the sidebar's colours. */
export type CrewStatus = "input" | "failed" | "working" | "done" | "idle";

export interface CrewThread {
  readonly id: ThreadId;
  readonly title: string;
  readonly status: CrewStatus;
  readonly updatedAt: string;
}

export type CrewRole = "captain" | "crew" | "solo";

export interface CrewMember extends CrewThread {
  readonly role: CrewRole;
  /** Messages this thread's agent sent into other threads. */
  readonly sent: number;
  /** Messages other agents sent into this thread. */
  readonly received: number;
  /** The captains that direct this thread, busiest first. */
  readonly directedBy: ReadonlyArray<ThreadId>;
  /** The threads this one directs, busiest first. */
  readonly directs: ReadonlyArray<ThreadId>;
  readonly lastDispatchAt: string | null;
}

export interface CrewEdge {
  readonly from: ThreadId;
  readonly to: ThreadId;
  readonly count: number;
  readonly firstSentAt: string;
  readonly lastSentAt: string;
  /** A captain's order, as opposed to a crew member talking to a peer. */
  readonly command: boolean;
}

export interface CrewDispatch {
  readonly from: ThreadId;
  readonly to: ThreadId;
  readonly sentAt: string;
  readonly text: string;
}

export interface CrewModel {
  readonly members: ReadonlyMap<ThreadId, CrewMember>;
  /** Captains, busiest first. */
  readonly captains: ReadonlyArray<CrewMember>;
  /** Threads at least one captain directs, in order of the busiest captain's sends. */
  readonly crew: ReadonlyArray<CrewMember>;
  /** Threads with no agent messages either way. */
  readonly solo: ReadonlyArray<CrewMember>;
  readonly edges: ReadonlyArray<CrewEdge>;
  readonly dispatches: ReadonlyArray<CrewDispatch>;
  readonly totalDispatches: number;
}

/**
 * A captain directs at least three threads, sends more than it receives, and sends at least
 * half as many messages as the busiest sender. Crew that relay work to peers stay crew.
 */
const CAPTAIN_MIN_RECIPIENTS = 3;
const CAPTAIN_SHARE_OF_BUSIEST = 0.5;

export function buildCrewModel(
  threads: ReadonlyArray<CrewThread>,
  links: OrchestrationV2ThreadLinks | null,
): CrewModel {
  const byId = new Map(threads.map((thread) => [thread.id, thread] as const));
  const edges = (links?.edges ?? []).filter(
    (edge) => byId.has(edge.senderThreadId) && byId.has(edge.recipientThreadId),
  );

  const recipients = new Map<ThreadId, Map<ThreadId, number>>();
  const sendersOf = new Map<ThreadId, Map<ThreadId, number>>();
  const sent = new Map<ThreadId, number>();
  const received = new Map<ThreadId, number>();
  const lastAt = new Map<ThreadId, string>();
  const bump = (map: Map<ThreadId, number>, id: ThreadId, by: number) =>
    map.set(id, (map.get(id) ?? 0) + by);
  const later = (id: ThreadId, at: string) => {
    const prior = lastAt.get(id);
    if (prior === undefined || at > prior) lastAt.set(id, at);
  };
  for (const edge of edges) {
    const out = recipients.get(edge.senderThreadId) ?? new Map<ThreadId, number>();
    out.set(edge.recipientThreadId, edge.messageCount);
    recipients.set(edge.senderThreadId, out);
    const incoming = sendersOf.get(edge.recipientThreadId) ?? new Map<ThreadId, number>();
    incoming.set(edge.senderThreadId, edge.messageCount);
    sendersOf.set(edge.recipientThreadId, incoming);
    bump(sent, edge.senderThreadId, edge.messageCount);
    bump(received, edge.recipientThreadId, edge.messageCount);
    later(edge.senderThreadId, edge.lastSentAt);
    later(edge.recipientThreadId, edge.lastSentAt);
  }

  const busiest = Math.max(0, ...sent.values());
  const isCaptain = (id: ThreadId) => {
    const out = recipients.get(id);
    const sends = sent.get(id) ?? 0;
    if (out === undefined || out.size < CAPTAIN_MIN_RECIPIENTS) return false;
    return sends >= busiest * CAPTAIN_SHARE_OF_BUSIEST && sends >= (received.get(id) ?? 0);
  };

  const byCount = (map: Map<ThreadId, number> | undefined) =>
    [...(map ?? new Map<ThreadId, number>()).entries()]
      .toSorted((a, b) => b[1] - a[1])
      .map(([id]) => id);

  const captainIds = new Set(threads.map((thread) => thread.id).filter(isCaptain));
  const members = new Map<ThreadId, CrewMember>();
  for (const thread of threads) {
    const directedBy = byCount(sendersOf.get(thread.id)).filter((id) => captainIds.has(id));
    const role: CrewRole = captainIds.has(thread.id)
      ? "captain"
      : directedBy.length > 0 || recipients.has(thread.id) || sendersOf.has(thread.id)
        ? "crew"
        : "solo";
    members.set(thread.id, {
      ...thread,
      role,
      sent: sent.get(thread.id) ?? 0,
      received: received.get(thread.id) ?? 0,
      directedBy,
      directs: byCount(recipients.get(thread.id)),
      lastDispatchAt: lastAt.get(thread.id) ?? null,
    });
  }

  const all = [...members.values()];
  const captains = all
    .filter((member) => member.role === "captain")
    .toSorted((a, b) => b.sent - a.sent);
  const rank = new Map<ThreadId, number>();
  for (const captain of captains) {
    for (const id of captain.directs) if (!rank.has(id)) rank.set(id, rank.size);
  }
  const crew = all
    .filter((member) => member.role === "crew")
    .toSorted(
      (a, b) =>
        (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER) ||
        b.received - a.received,
    );
  const solo = all
    .filter((member) => member.role === "solo")
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const dispatches = (links?.dispatches ?? [])
    .filter((dispatch) => byId.has(dispatch.senderThreadId) && byId.has(dispatch.recipientThreadId))
    .map((dispatch) => ({
      from: dispatch.senderThreadId,
      to: dispatch.recipientThreadId,
      sentAt: dispatch.sentAt,
      text: dispatch.text,
    }));

  return {
    members,
    captains,
    crew,
    solo,
    edges: edges.map((edge) => ({
      from: edge.senderThreadId,
      to: edge.recipientThreadId,
      count: edge.messageCount,
      firstSentAt: edge.firstSentAt,
      lastSentAt: edge.lastSentAt,
      command: captainIds.has(edge.senderThreadId),
    })),
    dispatches,
    totalDispatches: edges.reduce((total, edge) => total + edge.messageCount, 0),
  };
}

/** A dispatch's first meaningful line: drops the "From the CO Captain, Thu Dec 17" preamble. */
export function dispatchHeadline(text: string): string {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const first = lines[0] ?? "";
  const body = /^from (the )?.{1,60}[,:.]/i.test(first) && lines.length > 1 ? lines[1]! : first;
  return body.replace(/^[#>*\-\s]+/, "");
}

/** Initials for an agent avatar: "CO Lead magnets" → "LM", "Glider.ai" → "GL". */
export function crewInitials(title: string, prefix?: string): string {
  let words = title.split(/[\s\-_/+·]+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (
    prefix !== undefined &&
    words.length > 1 &&
    words[0]?.toLowerCase() === prefix.toLowerCase()
  ) {
    words = words.slice(1);
  }
  if (words.length === 0) return "?";
  // One word: its capital and its first consonant, so "Concierge" (Cn) and "Community" (Cm)
  // stay apart and neither reads as a "CO" prefix.
  if (words.length === 1) {
    const word = words[0]!;
    const consonant = /[b-df-hj-np-tv-z0-9]/i.exec(word.slice(1))?.[0] ?? word.slice(1, 2);
    return word.slice(0, 1).toUpperCase() + consonant.toLowerCase();
  }
  return (words[0]![0]! + words[1]![0]!).toUpperCase();
}

/** A shared leading word, like "CO" in "CO Captain" and "CO Social", to trim from initials. */
/**
 * The crew's house prefix ("CO" in "CO Contact forms"): a short capitalised first word at
 * least three agents share, even when helper threads without it outnumber them.
 */
export function crewTitlePrefix(titles: ReadonlyArray<string>): string | undefined {
  const counts = new Map<string, number>();
  for (const title of titles) {
    const words = title.trim().split(/\s+/);
    const first = words[0];
    if (first === undefined || words.length < 2 || !/^[A-Z]{2,4}$/.test(first)) continue;
    counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  const [best] = [...counts.entries()].toSorted((a, b) => b[1] - a[1]);
  return best !== undefined && best[1] >= 3 ? best[0] : commonTitlePrefix(titles);
}

export function commonTitlePrefix(titles: ReadonlyArray<string>): string | undefined {
  if (titles.length < 2) return undefined;
  const first = titles[0]!.split(/\s+/)[0];
  if (first === undefined || first.length > 4) return undefined;
  const shared = titles.filter((title) => title.split(/\s+/)[0] === first).length;
  return shared / titles.length >= 0.6 ? first : undefined;
}
