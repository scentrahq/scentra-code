import {
  ProjectId,
  ThreadId,
  type OrchestrationV2CrewActivity,
  type OrchestrationV2CrewBrief,
} from "@scentra/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildCrewActivityModel } from "./crewActivityModel";
import {
  agentName,
  crewChats,
  headlineOf,
  isSystemNotice,
  restOf,
  scheduleLabel,
} from "./crewChatModel";

const id = (value: string) => ThreadId.make(value);
const project = ProjectId.make("p");
const NOW = Date.parse("2026-12-19T12:00:00Z");

type Run = OrchestrationV2CrewActivity["runs"][number];
const run = (runId: string, requestedAt: string, extra: Partial<Run> = {}): Run => ({
  threadId: id("a"),
  runId,
  status: "completed",
  requestedAt,
  completedAt: requestedAt,
  trigger: "user",
  scheduledTaskId: null,
  senderThreadId: null,
  prompt: "",
  result: "",
  startedAt: requestedAt,
  tools: [],
  ...extra,
});

const titles: Record<string, string> = {
  cap: "CO Captain",
  a: "CO Contact forms",
  b: "CO Listings",
  c: "CO GEO panel",
};

const brief: OrchestrationV2CrewBrief = {
  at: "2026-12-19T10:45:00Z",
  headline: "9 new shops were added to the outreach list.",
  story: "We contact local shops through their website forms. 9 new ones made the list.",
  why: "More shops we can actually reach.",
  bug: "",
  todos: ["Send Monday's batch"],
  told: "Refill the shop list.",
  willTell: "Send Monday's batch before 9 AM.",
};

function model(runs: ReadonlyArray<Run>) {
  const edges = ["a", "b", "c"].map((to) => ({
    senderThreadId: id("cap"),
    recipientThreadId: id(to),
    messageCount: 3,
    firstSentAt: "2026-12-18T10:00:00Z",
    lastSentAt: "2026-12-19T10:00:00Z",
  }));
  return buildCrewActivityModel(
    {
      source: "live-scentra",
      readAt: "2026-12-19T12:00:00Z",
      threads: Object.entries(titles).map(([threadId, title]) => ({
        threadId: id(threadId),
        projectId: project,
        title,
        updatedAt: "2026-12-19T11:00:00Z",
        pendingRequest: false,
      })),
      runs: [...runs],
      schedules: [
        {
          taskId: "t1",
          threadId: id("a"),
          title: "Contact forms 18:00 report + Captain summary",
          prompt: "",
          enabled: true,
          schedule: '{"type":"fixed_time","timeOfDay":"18:00"}',
          nextRunAt: "2026-12-19T23:00:00Z",
          lastRunAt: "2026-12-19T09:00:00Z",
          lastRunStatus: "succeeded",
        },
      ],
      links: { edges, dispatches: [] },
      growth: [
        {
          threadId: id("a"),
          playbook: "",
          playbookUpdatedAt: null,
          retros: [],
          briefs: [brief],
        },
      ],
    },
    NOW,
  );
}

describe("chat text helpers", () => {
  it("names agents without the crew prefix and schedules without the agent", () => {
    expect(agentName("CO Contact forms", "CO")).toBe("Contact forms");
    expect(agentName("Builder", "CO")).toBe("Builder");
    expect(scheduleLabel("CO Social 11:15 Bluesky daily + /best", "Social", "CO")).toBe(
      "Bluesky daily + /best",
    );
    expect(scheduleLabel("Concierge hourly check 08:05", "Concierge", "CO")).toBe(
      "Hourly check 08:05",
    );
  });

  it("tells Scentra Code's own notes apart from messages", () => {
    expect(isSystemNotice("Background task completed.")).toBe(true);
    expect(isSystemNotice('Background command "Run the batch" completed (exit code 0)')).toBe(true);
    expect(isSystemNotice("Continue where you left off. Your last turn was cut short")).toBe(true);
    expect(isSystemNotice("How many shops are left?")).toBe(false);
  });

  it("keeps a headline short, cut at a sentence", () => {
    const long = `${"Bing now shows 73 of our 86 pages, up from 71 yesterday. ".repeat(3)}And more words follow here.`;
    const headline = headlineOf(long);
    expect(headline.length).toBeLessThanOrEqual(220);
    expect(headline.endsWith(".")).toBe(true);
    expect(restOf("**Done.**\n\n- one\n- two")).toBe("- one\n- two");
  });
});

describe("crewChats", () => {
  const runs = [
    run("4", "2026-12-19T11:00:00Z", {
      status: "running",
      completedAt: null,
      prompt: "How many shops are left?",
    }),
    run("3", "2026-12-19T10:30:00Z", {
      prompt: "Background task completed.",
      result: "The batch finished: 9 sent.",
    }),
    run("2", "2026-12-19T10:00:00Z", {
      trigger: "agent",
      senderThreadId: id("cap"),
      prompt: "Captain, Dec 19 10:00Z: Refill the shop list.\nUse the new filter.",
      result: "Refilled the list with **9** new shops.",
    }),
    run("1", "2026-12-19T09:00:00Z", {
      trigger: "schedule",
      scheduledTaskId: "t1",
      prompt: "Write today's report.",
      result: "13 shops dropped off our list.\n\nMore detail here.",
    }),
  ];

  it("reads an agent's runs as a conversation, then what comes next", () => {
    const chats = crewChats(model(runs), "CO", NOW);
    const chat = chats.find((candidate) => candidate.agent.id === id("a"))!;
    const said = chat.messages.map((message) => [
      message.from.kind === "peer" ? message.from.name : message.from.kind,
      message.tone,
      message.phrase ?? message.text,
    ]);
    expect(said).toEqual([
      ["system", "plain", "Report + Captain summary"],
      ["agent", "plain", "13 shops dropped off our list."],
      ["Captain", "plain", "Refill the shop list."],
      ["agent", "plain", "Refilled the list with 9 new shops."],
      // The background notice isn't shown; the Captain's brief words the reply it led to.
      ["agent", "plain", "9 new shops were added to the outreach list."],
      ["me", "plain", "How many shops are left?"],
      ["agent", "ack", "on-it"],
      ["agent", "working", ""],
      ["agent", "planned", "Report + Captain summary"],
      ["Captain", "planned", "Send Monday's batch before 9 AM."],
    ]);
    expect(chat.messages[1]!.details?.story).toBe("More detail here.");
    expect(chat.messages[2]!.details?.story).toBe("Use the new filter.");
    expect(chat.messages[4]!.details).toMatchObject({
      why: "More shops we can actually reach.",
      todos: ["Send Monday's batch"],
    });
    expect(chat.working).toBe(true);
    expect(chat.last?.phrase).toBe("on-it");
  });

  it("pins the Captain first and gives it the crew's next orders", () => {
    const chats = crewChats(model(runs), "CO", NOW);
    expect(chats[0]!.agent.id).toBe(id("cap"));
    const plan = chats[0]!.messages.find((message) => message.phrase === "crew-plan");
    expect(plan?.details?.orders).toEqual([
      { name: "Contact forms", text: "Send Monday's batch before 9 AM." },
    ]);
  });

  it("marks a failed run and a chat that needs you", () => {
    const failed = [run("1", "2026-12-19T09:00:00Z", { status: "failed", result: "" })];
    const chat = crewChats(model(failed), "CO", NOW).find(
      (candidate) => candidate.agent.id === id("a"),
    )!;
    const reply = chat.messages.find((message) => message.tone === "failed");
    expect(reply?.runId).toBe("1");
    expect(chat.needsYou).toBe(true);
  });
});
