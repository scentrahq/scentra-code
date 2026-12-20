import {
  ProjectId,
  ThreadId,
  type OrchestrationV2CrewActivity,
  type OrchestrationV2CrewBrief,
} from "@scentra/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  agentRecap,
  agentSummary,
  withoutSignature,
  averageScore,
  playbookSections,
  agentStatus,
  buildCrewActivityModel,
  firstLine,
  groupRuns,
  isHousekeepingRun,
  parseScheduleRule,
  toolsLine,
} from "./crewActivityModel";
import { durationLabel, easternLabel } from "./crewTime";

const id = (value: string) => ThreadId.make(value);
const project = ProjectId.make("p");
const NOW = Date.parse("2026-12-19T12:00:00Z");

const run = (
  threadId: string,
  runId: string,
  status: string,
  requestedAt: string,
  extra: Partial<OrchestrationV2CrewActivity["runs"][number]> = {},
) => ({
  threadId: id(threadId),
  runId,
  status,
  requestedAt,
  completedAt: status === "running" ? null : requestedAt,
  trigger: "user" as const,
  scheduledTaskId: null,
  senderThreadId: null,
  prompt: "",
  result: "",
  startedAt: null,
  tools: [],
  ...extra,
});

describe("parseScheduleRule", () => {
  it("decodes intervals, daily and weekly times, and one-offs", () => {
    expect(parseScheduleRule('{"type":"interval","everyMs":1800000}')).toEqual({
      kind: "interval",
      everyMinutes: 30,
    });
    expect(parseScheduleRule('{"type":"fixed_time","timeOfDay":"10:00","weekdays":[1]}')).toEqual({
      kind: "daily",
      timeOfDay: "10:00",
      weekdays: [1],
    });
    expect(parseScheduleRule('{"type":"once","runAt":"2027-01-02T15:00:00.000Z"}')).toEqual({
      kind: "once",
      runAt: "2027-01-02T15:00:00.000Z",
    });
    expect(parseScheduleRule("nope")).toEqual({ kind: "unknown" });
  });
});

describe("agentStatus", () => {
  it("puts a waiting request first, then the latest run", () => {
    expect(agentStatus([], true, NOW)).toBe("input");
    expect(agentStatus([run("a", "1", "running", "2026-12-19T11:59:00Z")], false, NOW)).toBe(
      "working",
    );
    expect(agentStatus([run("a", "1", "failed", "2026-12-19T09:00:00Z")], false, NOW)).toBe(
      "failed",
    );
    expect(agentStatus([run("a", "1", "completed", "2026-12-19T11:50:00Z")], false, NOW)).toBe(
      "done",
    );
    expect(agentStatus([run("a", "1", "completed", "2026-12-19T08:00:00Z")], false, NOW)).toBe(
      "idle",
    );
  });
});

describe("runs", () => {
  it("drops slash-command upkeep and groups repeats of one scheduled task", () => {
    expect(isHousekeepingRun({ prompt: "/compact" })).toBe(true);
    expect(isHousekeepingRun({ prompt: "/compact the thread please" })).toBe(false);
    const groups = groupRuns([
      run("a", "3", "completed", "2026-12-19T03:00:00Z", { scheduledTaskId: "t" }),
      run("a", "2", "completed", "2026-12-19T02:30:00Z", { scheduledTaskId: "t" }),
      run("a", "1", "completed", "2026-12-19T02:00:00Z", { scheduledTaskId: "u" }),
    ]);
    expect(groups.map((group) => [group.run.runId, group.count])).toEqual([
      ["3", 2],
      ["1", 1],
    ]);
  });
});

describe("firstLine", () => {
  it("keeps link labels and drops emphasis", () => {
    expect(firstLine("Sent to [CO Captain](scentra-thread://v2/x) with **two** `files`.")).toBe(
      "Sent to CO Captain with two files.",
    );
  });

  it("drops markdown markers and a From preamble", () => {
    expect(firstLine("## Done\nmore")).toBe("Done");
    expect(firstLine("From the CO Captain, Thu Dec 17:\nPost the daily.")).toBe("Post the daily.");
    expect(firstLine("From CO Concierge, FYI: three emails")).toBe("FYI: three emails");
  });
});

describe("buildCrewActivityModel", () => {
  it("orders the captain first and links each crew member to its orders and schedule", () => {
    const threads = ["cap", "a", "b", "c", "solo"].map((threadId) => ({
      threadId: id(threadId),
      projectId: project,
      title: threadId.toUpperCase(),
      updatedAt: "2026-12-19T10:00:00Z",
      pendingRequest: false,
    }));
    const dispatch = (from: string, to: string, sentAt: string, text: string) => ({
      senderThreadId: id(from),
      recipientThreadId: id(to),
      sentAt,
      text,
    });
    const dispatches = [
      dispatch("a", "cap", "2026-12-19T11:00:00Z", "Report from A"),
      dispatch("cap", "a", "2026-12-19T10:00:00Z", "Order for A"),
      dispatch("cap", "b", "2026-12-19T09:00:00Z", "Order for B"),
      dispatch("cap", "c", "2026-12-19T08:00:00Z", "Order for C"),
    ];
    const edges = dispatches.map((d) => ({
      senderThreadId: d.senderThreadId,
      recipientThreadId: d.recipientThreadId,
      messageCount: 1,
      firstSentAt: d.sentAt,
      lastSentAt: d.sentAt,
    }));
    const model = buildCrewActivityModel(
      {
        source: "live-scentra",
        readAt: "2026-12-19T12:00:00Z",
        threads,
        runs: [
          run("a", "a1", "completed", "2026-12-19T07:00:00Z"),
          run("a", "a2", "running", "2026-12-19T11:58:00Z"),
          run("solo", "s1", "completed", "2026-12-19T06:00:00Z"),
        ],
        schedules: [
          {
            taskId: "t2",
            threadId: id("a"),
            title: "Later",
            prompt: "",
            enabled: true,
            schedule: '{"type":"fixed_time","timeOfDay":"18:00"}',
            nextRunAt: "2026-12-19T23:00:00Z",
            lastRunAt: null,
            lastRunStatus: "never",
          },
          {
            taskId: "t1",
            threadId: id("a"),
            title: "Soon",
            prompt: "",
            enabled: true,
            schedule: '{"type":"interval","everyMs":3600000}',
            nextRunAt: "2026-12-19T13:00:00Z",
            lastRunAt: null,
            lastRunStatus: "never",
          },
          {
            taskId: "off",
            threadId: id("b"),
            title: "Disabled",
            prompt: "",
            enabled: false,
            schedule: "{}",
            nextRunAt: "2026-12-19T13:00:00Z",
            lastRunAt: null,
            lastRunStatus: "never",
          },
        ],
        links: { edges, dispatches },
        growth: [],
      },
      NOW,
    );
    expect(model.captain?.id).toBe("cap");
    expect(model.order[0]).toBe("cap");
    expect(model.order).toContain("solo");
    const a = model.agents.get(id("a"))!;
    expect(a.status).toBe("working");
    expect(a.runs[0]?.runId).toBe("a2");
    expect(a.upcoming.map((s) => s.title)).toEqual(["Soon", "Later"]);
    expect(a.latestOrder?.text).toBe("Order for A");
    expect(a.latestReport?.text).toBe("Report from A");
    expect(a.links[0]).toMatchObject({ id: "cap", inbound: 1, outbound: 1 });
    expect(model.agents.get(id("b"))!.upcoming).toEqual([]);
    expect(model.agenda.map((entry) => entry.schedule.title)).toEqual(["Soon", "Later"]);
  });
});

describe("playbookSections", () => {
  it("keeps learned bullets and drops template placeholders", () => {
    const sections = playbookSections(
      [
        "# CO Social",
        "intro text",
        "## Rules that work",
        "- (none yet: add exact commands)",
        "## Mistakes to avoid",
        "- Wait for **the editor** before pasting.",
        "* Check the `lock` first",
        "## From the Captain",
        "- (dated coaching notes)",
      ].join("\n"),
    );
    expect(sections).toEqual([
      {
        title: "Mistakes to avoid",
        items: ["Wait for the editor before pasting.", "Check the lock first"],
      },
    ]);
    expect(averageScore([5, 4, 2])).toBe(3.7);
    expect(averageScore([])).toBeNull();
  });
});

describe("agentRecap", () => {
  const threads = [
    {
      threadId: id("a"),
      projectId: project,
      title: "A",
      updatedAt: "2026-12-19T11:00:00Z",
      pendingRequest: false,
    },
  ];
  const schedule = {
    taskId: "t1",
    threadId: id("a"),
    title: "Reddit replies",
    prompt: "",
    enabled: true,
    schedule: '{"type":"fixed_time","timeOfDay":"09:00"}',
    nextRunAt: "2026-12-19T14:00:00Z",
    lastRunAt: null,
    lastRunStatus: "succeeded",
  };
  const finished = run("a", "a1", "completed", "2026-12-19T11:00:00Z", {
    startedAt: "2026-12-19T11:01:00Z",
    completedAt: "2026-12-19T11:13:00Z",
    result: "Posted **two** Quora answers.\nDetails follow.",
    tools: [
      { name: "shell", count: 12 },
      { name: "scentra_thread_send", count: 1 },
    ],
  });
  const retro = {
    at: "2026-12-19T11:12:00Z",
    task: "Quora answers",
    outcome: "succeeded",
    score: 4,
    wentWrong: "nothing",
    nextTime: "keep",
    playbookUpdated: false,
    done: "",
    why: "",
    how: "",
    duration: "",
    next: "",
    nextAt: "",
    story: "",
    bug: "",
    todos: [] as string[],
  };
  const modelFor = (
    runs: ReturnType<typeof run>[],
    retros: (typeof retro)[] = [],
    briefs: OrchestrationV2CrewBrief[] = [],
  ) =>
    buildCrewActivityModel(
      {
        source: "live-scentra",
        readAt: "2026-12-19T12:00:00Z",
        threads,
        runs,
        schedules: [schedule],
        links: { edges: [], dispatches: [] },
        growth: [{ threadId: id("a"), playbook: "", playbookUpdatedAt: null, retros, briefs }],
      },
      NOW,
    );
  const recapFor = (runs: ReturnType<typeof run>[], retros: (typeof retro)[] = []) => {
    const model = buildCrewActivityModel(
      {
        source: "live-scentra",
        readAt: "2026-12-19T12:00:00Z",
        threads,
        runs,
        schedules: [schedule],
        links: { edges: [], dispatches: [] },
        growth: [{ threadId: id("a"), playbook: "", playbookUpdatedAt: null, retros, briefs: [] }],
      },
      NOW,
    );
    return agentRecap(model.agents.get(id("a"))!, NOW);
  };

  it("reads what, how and how long from the run and next from the schedule", () => {
    const recap = recapFor([finished]);
    expect(recap).toMatchObject({
      outcome: "done",
      done: "Posted two Quora answers.",
      why: "",
      how: "Ran commands, messaged other agents",
      startedAt: "2026-12-19T11:01:00Z",
      endedAt: "2026-12-19T11:13:00Z",
      next: "Reddit replies",
      nextAt: "2026-12-19T14:00:00Z",
    });
    expect(durationLabel(recap.startedAt!, recap.endedAt, NOW)).toBe("12m");
    expect(easternLabel(recap.nextAt!, NOW, "en-US")).toBe("9:00 AM ET");
  });

  it("prefers the recap fields the agent logged in its retro for that run", () => {
    const recap = recapFor(
      [finished],
      [
        {
          ...retro,
          done: "Answered 2 Quora questions from small-business owners",
          why: "Quora answers send owners like these to our pages",
          how: "Posted from the company Quora account",
          next: "Third Quora answer",
          nextAt: "2026-12-19T15:30:00Z",
        },
      ],
    );
    expect(recap).toMatchObject({
      done: "Answered 2 Quora questions from small-business owners",
      why: "Quora answers send owners like these to our pages",
      how: "Posted from the company Quora account",
      next: "Third Quora answer",
      nextAt: "2026-12-19T15:30:00Z",
    });
  });

  it("ignores a retro from another run and shows the run in progress", () => {
    const old = { ...retro, at: "2026-12-18T09:00:00Z", done: "Old work" };
    expect(recapFor([finished], [old]).done).toBe("Posted two Quora answers.");
    const working = recapFor([
      run("a", "a2", "running", "2026-12-19T11:55:00Z", { prompt: "Reddit scan" }),
      finished,
    ]);
    expect(working).toMatchObject({ working: true, outcome: "working", done: "Reddit scan" });
  });

  it("summarises from the newest of the captain's brief and the agent's retro", () => {
    const summaryFor = (retros: (typeof retro)[], briefs: OrchestrationV2CrewBrief[] = []) =>
      agentSummary(modelFor([finished], retros, briefs).agents.get(id("a"))!, NOW);
    const logged = {
      ...retro,
      done: "Answered 2 Quora questions",
      story: "Two owners asked how to get off paper.",
      todos: ["Reply on Reddit"],
    };
    expect(summaryFor([logged])).toMatchObject({
      source: "agent",
      headline: "Answered 2 Quora questions",
      story: "Two owners asked how to get off paper.",
      storyIsRaw: false,
      todos: ["Reply on Reddit"],
      told: null,
      willTell: "",
    });
    const brief: OrchestrationV2CrewBrief = {
      at: "2026-12-19T11:40:00Z",
      headline: "Answered two lawn-care owners on Quora",
      story: "",
      why: "Quora answers bring owners to our pages.",
      bug: "",
      todos: [],
      told: "Answer one more today",
      willTell: "Try Reddit tomorrow",
    };
    expect(summaryFor([logged], [brief])).toMatchObject({
      source: "captain",
      headline: "Answered two lawn-care owners on Quora",
      story: "Two owners asked how to get off paper.",
      why: "Quora answers bring owners to our pages.",
      todos: ["Reply on Reddit"],
      told: { text: "Answer one more today", at: "2026-12-19T11:40:00Z" },
      willTell: "Try Reddit tomorrow",
    });
    // Nothing logged: the agent's own last message, flagged as raw.
    expect(summaryFor([])).toMatchObject({
      source: "run",
      headline: "Posted two Quora answers.",
      story: "Details follow.",
      storyIsRaw: true,
      todos: ["Reddit replies"],
    });
  });

  it("drops the captain's signature from an order", () => {
    expect(withoutSignature("Captain, 18:55 ET. Your gap reads are late.")).toBe(
      "Your gap reads are late.",
    );
    expect(withoutSignature("Captain, Fri Dec 18 14:20 ET. The Mac was offline.")).toBe(
      "The Mac was offline.",
    );
    expect(withoutSignature("Captain: #124 is merged.")).toBe("#124 is merged.");
    expect(withoutSignature("Captain, low priority, check tonight.")).toBe(
      "low priority, check tonight.",
    );
  });

  it("describes the busiest tools in plain words", () => {
    expect(toolsLine([])).toBe("");
    expect(
      toolsLine([
        { name: "shell", count: 3 },
        { name: "command_execution", count: 2 },
        { name: "file edit", count: 1 },
        { name: "mcp__scentra__schedule_task", count: 1 },
      ]),
    ).toBe("Ran commands, edited files, updated schedules");
  });
});
