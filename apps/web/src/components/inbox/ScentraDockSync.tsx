import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@scentra/client-runtime/state/thread-status";
import type {
  EnvironmentId,
  ProjectId,
  ScentraDockItem,
  ScentraDockState,
  ThreadId,
} from "@scentra/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT, useLocale, useMessages } from "gt-react";
import * as Schema from "effect/Schema";
import { useEffect, useEffectEvent, useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { useEnvironmentQuery } from "../../state/query";
import { crewScheduleAction, projectCrewActivity } from "../../state/threadLinks";
import { useAtomCommand } from "../../state/use-atom-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { buildCrewActivityModel } from "../crew/crewActivityModel";
import { crewAvatarPng } from "../crew/crewAvatarImage";
import { clockLabel } from "../crew/crewTime";
import { useSidebar } from "../ui/sidebar";
import { toastManager } from "../ui/toast";
import { useRoster } from "./employeeRoster";
import { HireDialog } from "./HireDialog";
import { rowTone } from "./inboxStatus";
import { SIDEBAR_STYLE_KEY, SidebarStyle } from "./MessagesSidebar";
import { isInboxThread, resolvePersona, threadPersonas } from "./threadPersonas";
import { useHireEmployee } from "./useHireEmployee";

const PREFIX = "scentra-dock:";
const NOTCH_KEY = "scentra-code:notch-island";
const NOTCH_PEOPLE = 8;
const REMINDERS_SHOWN = 6;

const DockAction = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("open"), env: Schema.String, thread: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal("run"),
    env: Schema.String,
    task: Schema.String,
    title: Schema.String,
  }),
  Schema.Struct({ kind: Schema.Literal("rerun-all"), env: Schema.String }),
  Schema.Struct({ kind: Schema.Literal("hire") }),
  Schema.Struct({ kind: Schema.Literal("messages") }),
  Schema.Struct({ kind: Schema.Literal("notch"), on: Schema.Boolean }),
]);
type DockAction = typeof DockAction.Type;
const decodeAction = Schema.decodeUnknownOption(Schema.fromJsonString(DockAction));

const action = (value: DockAction) => `${PREFIX}${JSON.stringify(value)}`;

function mostCommon<T>(values: ReadonlyArray<T>): T | null {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: T | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

let lastPublished = "";

/**
 * Scentra Code in the Dock and the menu bar: right-click the Dock icon, or click the speech
 * bubble at the top of the screen, to see who needs you, who's at work, failed scheduled jobs
 * and what's coming up, and to open a chat, rerun a job, run a task now or hire someone.
 */
export function ScentraDockSync() {
  const publish = typeof window === "undefined" ? undefined : window.desktopBridge?.setScentraDock;
  return publish ? <DockSync publish={publish} /> : null;
}

function DockSync(props: { readonly publish: (dock: ScentraDockState) => Promise<void> }) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const now = Date.parse(`${useNowMinute()}Z`);
  const shells = useVisibleThreadShells();
  const projects = useProjects().filter((project) => project.isScratch !== true);
  const [roster] = useRoster();
  const send = useAtomCommand(crewScheduleAction, { reportFailure: false });
  const hireEmployee = useHireEmployee();
  const [hireOpen, setHireOpen] = useState(false);
  const [, setSidebarStyle] = useLocalStorage(SIDEBAR_STYLE_KEY, "messages", SidebarStyle);
  const [notchEnabled, setNotchEnabled] = useLocalStorage(NOTCH_KEY, true, Schema.Boolean);
  const { setOpen: setSidebarOpen } = useSidebar();

  const threads = shells.filter(isInboxThread);
  const personas = threadPersonas(threads);
  const projectTitle = new Map(
    projects.map((project) => [`${project.environmentId}:${project.id}`, project.title] as const),
  );
  const crewEnvironment = mostCommon(threads.map((thread) => thread.environmentId));
  const crewProjects: ProjectId[] = [
    ...new Set(
      threads
        .filter((thread) => thread.environmentId === crewEnvironment)
        .map((thread) => thread.projectId),
    ),
  ];
  const activity = useEnvironmentQuery(
    crewEnvironment === null || crewProjects.length === 0
      ? null
      : projectCrewActivity({
          environmentId: crewEnvironment,
          input: { projectIds: crewProjects },
        }),
  ).data;
  const model = activity ? buildCrewActivityModel(activity, now) : null;

  const employees = threads
    .map((thread) => {
      const ref = { environmentId: thread.environmentId, threadId: thread.id };
      const persona = resolvePersona(ref, thread.title, personas, roster);
      return {
        ref,
        key: `${thread.environmentId}:${thread.id}`,
        name: persona.name,
        jobTitle: m(persona.jobTitle),
        project: projectTitle.get(`${thread.environmentId}:${thread.projectId}`) ?? null,
        icon: crewAvatarPng(persona),
        tone: rowTone(resolveThreadListRowStatus(thread), hasUnseenCompletion(thread)),
        at: thread.updatedAt,
      };
    })
    .toSorted((a, b) => b.at.localeCompare(a.at));
  const personaOf = (threadId: ThreadId, title: string) =>
    crewEnvironment === null
      ? null
      : resolvePersona({ environmentId: crewEnvironment, threadId }, title, personas, roster);

  const open = (employee: (typeof employees)[number], label: string): ScentraDockItem => ({
    label,
    action: action({
      kind: "open",
      env: employee.ref.environmentId,
      thread: employee.ref.threadId,
    }),
    reveal: true,
    icon: employee.icon,
  });
  const waiting = employees.filter((employee) => employee.tone === "input");
  const stuck = employees.filter((employee) => employee.tone === "failed");
  const working = employees.filter((employee) => employee.tone === "working");
  const replied = employees.filter((employee) => employee.tone === "done");
  const failing = crewEnvironment === null ? [] : (model?.failing ?? []);
  const agenda = crewEnvironment === null ? [] : (model?.agenda ?? []).slice(0, REMINDERS_SHOWN);
  const needYou = waiting.length + stuck.length;

  const jobItem = (
    agentId: ThreadId,
    agentTitle: string,
    schedule: { readonly taskId: string; readonly title: string },
    label: string,
  ): ScentraDockItem => {
    const persona = personaOf(agentId, agentTitle);
    const name = persona?.name ?? agentTitle;
    return {
      label,
      action: null,
      reveal: false,
      icon: persona ? crewAvatarPng(persona) : null,
      children: [
        {
          label: gt`Run it now`,
          action: action({
            kind: "run",
            env: crewEnvironment ?? "",
            task: schedule.taskId,
            title: schedule.title,
          }),
          reveal: false,
          icon: null,
        },
        {
          label: gt`Open chat with ${{ name }}`,
          action: action({ kind: "open", env: crewEnvironment ?? "", thread: agentId }),
          reveal: true,
          icon: null,
        },
      ],
    };
  };

  const summaryParts = [
    needYou > 0 ? gt`${{ count: needYou }} need you` : gt`Nobody needs you`,
    ...(working.length > 0 ? [gt`${{ count: working.length }} at work`] : []),
    ...(failing.length > 0 ? [gt`${{ count: failing.length }} failed jobs`] : []),
  ];
  const summary = summaryParts.join(" · ");
  const state: ScentraDockState = {
    summary,
    badge: needYou > 0 ? String(needYou) : "",
    tooltip: gt`Scentra Code: ${{ summary }}`,
    openLabel: gt`Open Scentra Code`,
    quitLabel: gt`Quit Scentra Code`,
    sections: [
      {
        title: gt`Needs you`,
        items: [
          ...waiting.map((employee) =>
            open(employee, gt`${{ name: employee.name }} · waiting on you`),
          ),
          ...stuck.map((employee) => open(employee, gt`${{ name: employee.name }} · stuck`)),
        ],
      },
      {
        title: gt`New texts`,
        items: replied.map((employee) =>
          open(employee, gt`${{ name: employee.name }} · ${{ job: employee.jobTitle }}`),
        ),
      },
      {
        title: gt`At work`,
        items: working.map((employee) =>
          open(employee, gt`${{ name: employee.name }} · ${{ job: employee.jobTitle }}`),
        ),
      },
      {
        title: gt`Failed jobs`,
        items: [
          ...failing.map(({ agent, schedule }) =>
            jobItem(
              agent.id,
              agent.title,
              schedule,
              gt`${{ task: schedule.title }} · ${{ name: personaOf(agent.id, agent.title)?.name ?? agent.title }}`,
            ),
          ),
          ...(failing.length > 1 && crewEnvironment !== null
            ? [
                {
                  label: gt`Rerun all ${{ count: failing.length }} failed jobs`,
                  action: action({ kind: "rerun-all", env: crewEnvironment }),
                  reveal: false,
                  icon: null,
                },
              ]
            : []),
        ],
      },
      {
        title: gt`Coming up`,
        items: agenda.map(({ agent, schedule }) =>
          jobItem(
            agent.id,
            agent.title,
            schedule,
            gt`${{ time: schedule.nextRunAt ? clockLabel(schedule.nextRunAt, now, locale) : "" }} · ${{ task: schedule.title }}`,
          ),
        ),
      },
      {
        title: null,
        items: [
          {
            label: gt`Message…`,
            action: null,
            reveal: false,
            icon: null,
            children: employees
              .slice(0, 40)
              .map((employee) =>
                open(employee, gt`${{ name: employee.name }} · ${{ job: employee.jobTitle }}`),
              ),
          },
          { label: gt`Hire someone…`, action: action({ kind: "hire" }), reveal: true, icon: null },
          {
            label: gt`Open Messages`,
            action: action({ kind: "messages" }),
            reveal: true,
            icon: null,
          },
          {
            label: notchEnabled ? gt`Hide the notch island` : gt`Show the notch island`,
            action: action({ kind: "notch", on: !notchEnabled }),
            reveal: false,
            icon: null,
          },
        ],
      },
    ],
    alerts: [
      ...waiting.map((employee) => employee.key),
      ...stuck.map((employee) => employee.key),
      ...failing.map(({ schedule }) => `job:${schedule.taskId}`),
    ],
    notch: {
      enabled: notchEnabled,
      title: summary,
      empty: gt`All quiet. Nobody needs you.`,
      people: [...waiting, ...stuck, ...replied, ...working]
        .slice(0, NOTCH_PEOPLE)
        .map((employee) => {
          const status =
            employee.tone === "input" || employee.tone === "failed" || employee.tone === "working"
              ? employee.tone
              : "done";
          const name = employee.name;
          return {
            id: employee.key,
            name,
            job: employee.jobTitle,
            status,
            statusLabel:
              status === "input"
                ? gt`Waiting`
                : status === "failed"
                  ? gt`Stuck`
                  : status === "working"
                    ? gt`Working`
                    : gt`New text`,
            peek:
              status === "input"
                ? gt`${{ name }} needs you`
                : status === "failed"
                  ? gt`${{ name }} is stuck`
                  : status === "working"
                    ? gt`${{ name }} is on it`
                    : gt`${{ name }} texted you`,
            icon: employee.icon,
            action: action({
              kind: "open",
              env: employee.ref.environmentId,
              thread: employee.ref.threadId,
            }),
          };
        }),
      actions: [
        ...(failing.length > 0 && crewEnvironment !== null
          ? [
              {
                label: gt`Rerun ${{ count: failing.length }} failed`,
                action: action({ kind: "rerun-all", env: crewEnvironment }),
                reveal: false,
              },
            ]
          : []),
        { label: gt`Hire`, action: action({ kind: "hire" }), reveal: true },
        { label: gt`Messages`, action: action({ kind: "messages" }), reveal: true },
      ],
    },
  };
  const serialized = JSON.stringify(state);

  // oxlint-disable-next-line scentracode/no-unreasoned-state-sync -- sends the Dock and menu bar menus to the desktop host whenever what they show changes
  useEffect(() => {
    if (serialized === lastPublished) return;
    lastPublished = serialized;
    void props.publish(JSON.parse(serialized) as ScentraDockState).catch(() => {
      lastPublished = "";
    });
  }, [serialized, props]);

  const runTask = async (environmentId: string, taskId: string, title: string) => {
    const result = await send({
      environmentId: environmentId as EnvironmentId,
      input: { _tag: "run-now", taskId },
    });
    const ok = result._tag === "Success" && result.value.ok;
    toastManager.add({
      type: ok ? "success" : "error",
      title: ok ? gt`Started ${{ task: title }}` : gt`Couldn't start ${{ task: title }}`,
    });
    return ok;
  };

  const onMenuAction = useEffectEvent((raw: string) => {
    if (!raw.startsWith(PREFIX)) return;
    const decoded = decodeAction(raw.slice(PREFIX.length));
    if (decoded._tag === "None") return;
    const picked = decoded.value;
    switch (picked.kind) {
      case "open":
        void navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams({
            environmentId: picked.env as EnvironmentId,
            threadId: picked.thread as ThreadId,
          }),
        });
        return;
      case "run":
        void runTask(picked.env, picked.task, picked.title);
        return;
      case "rerun-all":
        void (async () => {
          let started = 0;
          for (const { schedule } of failing) {
            if (await runTask(picked.env, schedule.taskId, schedule.title)) started += 1;
          }
          if (started > 1) {
            toastManager.add({
              type: "success",
              title: gt`Started ${{ count: started }} failed jobs again`,
            });
          }
        })();
        return;
      case "hire":
        setHireOpen(true);
        return;
      case "messages":
        setSidebarStyle("messages");
        setSidebarOpen(true);
        return;
      case "notch":
        setNotchEnabled(picked.on);
        return;
    }
  });
  // oxlint-disable-next-line scentracode/no-unreasoned-state-sync -- listens for picks from the Dock and menu bar menus, which the desktop host forwards as menu actions
  useEffect(() => window.desktopBridge?.onMenuAction(onMenuAction), []);

  return (
    <HireDialog
      open={hireOpen}
      onOpenChange={setHireOpen}
      projects={projects}
      defaultProjectKey={null}
      onHire={hireEmployee}
    />
  );
}
