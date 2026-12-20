import type { EnvironmentId, ProjectId, ThreadId } from "@scentra/contracts";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { T, useGT, useLocale } from "gt-react";
import {
  BellRingIcon,
  CalendarClockIcon,
  LayoutDashboardIcon,
  LoaderCircleIcon,
  MessagesSquareIcon,
  RadioTowerIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
  UsersIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { isElectron } from "~/env";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { ProjectFavicon } from "../ProjectFavicon";
import { RefreshIcon } from "../ui/refresh-icon";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarInset } from "../ui/sidebar";
import { Skeleton } from "../ui/skeleton";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "../WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { CrewAgenda } from "./CrewAgenda";
import { CrewChat } from "./CrewChat";
import { CrewRecap } from "./CrewRecap";
import { CrewRoster } from "./CrewRoster";
import { CrewScheduleDialog } from "./CrewScheduleDialog";
import { CrewSpotlight } from "./CrewSpotlight";
import { ConfirmButton } from "./ConfirmButton";
import { type CrewActions, useCrewActions } from "./useCrewActions";
import { crewProjectKey, useCrewSelection } from "./useCrewSelection";
import { type AgentSchedule, type CrewActivityModel } from "./crewActivityModel";
import { commonTitlePrefix } from "./crewModel";
import { clockLabel, relativeTime } from "./crewTime";

export interface CrewSearch {
  readonly environmentId?: EnvironmentId | undefined;
  readonly projectId?: ProjectId | undefined;
  /** The agent to put in the spotlight, as when the sidebar links to one. */
  readonly agent?: ThreadId | undefined;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const CrewView = Schema.Literals(["chats", "overview"]);
const projectKey = crewProjectKey;

/**
 * Scentra Code's Crew page, the captain's view: the crew as a simple tree, one agent at a
 * time in the spotlight (last tasks, status, next runs, orders and reports), and the plan of
 * upcoming runs across the crew.
 */
export function CrewPage(props: { readonly search: CrewSearch }) {
  const gt = useGT();
  const locale = useLocale();
  const navigate = useNavigate();
  const { now, shells, projects, selected, setLastProject, query, activity, model } =
    useCrewSelection(props.search);
  const prefix = model
    ? commonTitlePrefix([...model.agents.values()].map((agent) => agent.title))
    : undefined;
  const localThreadIds = new Set<string>(
    shells.filter((shell) => shell.archivedAt === null).map((shell) => shell.id),
  );
  const scheduleTitles = new Map(
    (activity?.schedules ?? []).map((schedule) => [schedule.taskId, schedule.title] as const),
  );

  // A pick made on the page holds until a link names another agent.
  const [chosen, setChosen] = useState<{
    readonly forLink: ThreadId | undefined;
    readonly id: ThreadId;
  } | null>(null);
  const chosenId =
    chosen !== null && chosen.forLink === props.search.agent
      ? chosen.id
      : (props.search.agent ?? null);
  const setChosenId = (id: ThreadId | null) =>
    setChosen(id === null ? null : { forLink: props.search.agent, id });
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useLocalStorage("scentra-code:crew-view", "chats", CrewView);
  const [editing, setEditing] = useState<AgentSchedule | null>(null);
  const actions = useCrewActions(selected?.environmentId ?? null, query.refresh);
  const order = model?.order ?? [];
  const selectedId = chosenId !== null && order.includes(chosenId) ? chosenId : (order[0] ?? null);
  const agent = selectedId === null ? undefined : model?.agents.get(selectedId);
  const index = selectedId === null ? -1 : order.indexOf(selectedId);
  const step = (by: 1 | -1) => {
    if (order.length === 0) return;
    const next = order[(Math.max(index, 0) + by + order.length) % order.length];
    if (next !== undefined) setChosenId(next);
  };
  const choose = (id: ThreadId) => {
    setPlaying(false);
    setChosenId(id);
  };

  const open = (threadId: ThreadId) => {
    if (selected === null) return;
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: selected.environmentId, threadId },
    });
  };
  const selectProject = (key: string | null) => {
    const project = projects.find((candidate) => projectKey(candidate) === key);
    if (project === undefined) return;
    setLastProject(projectKey(project));
    setChosenId(null);
    void navigate({
      to: "/crew",
      search: { environmentId: project.environmentId, projectId: project.id },
    });
  };

  const agents = model ? [...model.agents.values()] : [];
  const working = agents.filter((member) => member.status === "working");
  const waiting = agents.filter((member) => member.status === "input");
  const failingSchedules = agents.flatMap((member) => member.failing);
  const attention = waiting.length + failingSchedules.length;
  const attentionDetail = [
    ...waiting.map((member) => gt`${{ agent: member.title }} is waiting`),
    ...(failingSchedules.length > 0
      ? [gt`${{ count: failingSchedules.length }} scheduled runs failed`]
      : []),
  ].join(" · ");
  const nextUp = model?.agenda[0];
  const ordersToday = model
    ? model.crew.dispatches.filter((dispatch) => now - Date.parse(dispatch.sentAt) < DAY_MS).length
    : 0;
  const hasAgents = order.length > 0;

  return (
    <SidebarInset
      {...workspaceAreaProps("crew", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel={gt`Crew breadcrumb`} className="flex-1">
            <WorkspaceBreadcrumbItem current>
              <h1 className="flex items-center gap-2 truncate">
                <UsersIcon className="size-4 text-muted-foreground" />
                <T>Crew</T>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div
            role="tablist"
            aria-label={gt`Crew view`}
            className="sc-crew-views inline-flex items-center gap-0.5 rounded-lg border p-0.5"
          >
            <ViewTab
              active={view === "chats"}
              icon={<MessagesSquareIcon />}
              label={gt`Chats`}
              onClick={() => setView("chats")}
            />
            <ViewTab
              active={view === "overview"}
              icon={<LayoutDashboardIcon />}
              label={gt`Overview`}
              onClick={() => setView("overview")}
            />
          </div>
          {projects.length > 0 ? (
            <Select
              value={selected === null ? null : projectKey(selected)}
              onValueChange={selectProject}
            >
              <SelectTrigger
                aria-label={gt`Project`}
                size="compact"
                variant="ghost"
                className="w-auto min-w-0"
              >
                <SelectValue>
                  {selected ? (
                    <span className="flex items-center gap-2">
                      <ProjectFavicon project={selected} className="size-4" />
                      <span className="truncate">{selected.title}</span>
                    </span>
                  ) : null}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {projects.map((project) => (
                  <SelectItem key={projectKey(project)} value={projectKey(project)}>
                    <span className="flex items-center gap-2">
                      <ProjectFavicon project={project} className="size-4" />
                      {project.title}
                    </span>
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          ) : null}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Refresh`}
            onClick={query.refresh}
            disabled={selected === null}
          >
            <RefreshIcon refreshing={query.isPending} />
          </Button>
        </WorkspacePageHeader>
        {view === "chats" && model !== null && hasAgents ? (
          <CrewChat
            model={model}
            prefix={prefix}
            now={now}
            selectedId={chosenId}
            onSelect={choose}
            canOpenThread={(id) => localThreadIds.has(id)}
            onOpenThread={open}
            onShowDetails={(id) => {
              choose(id);
              setView("overview");
            }}
            actions={actions}
            canMessage={activity?.source === "live-scentra"}
          />
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 pt-6 pb-12 sm:px-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h2 className="text-2xl font-semibold tracking-tight">
                    {selected ? selected.title : gt`No project yet`}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {gt`What each agent last did, what it's doing now and when it runs next.`}
                  </p>
                </div>
                {activity ? (
                  <SharedTooltipTrigger
                    render={
                      <span
                        data-live={activity.source === "live-scentra" || undefined}
                        className="sc-crew-source inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-2xs font-medium"
                      />
                    }
                    label={
                      activity.source === "live-scentra"
                        ? gt`Read from the Scentra Code install your agents run in, read-only.`
                        : gt`Read from Scentra Code's own threads.`
                    }
                  >
                    <span className="sc-crew-live-dot size-1.5 rounded-full" />
                    {activity.source === "live-scentra"
                      ? gt`Live from Scentra Code`
                      : gt`Scentra Code data`}
                    <span className="text-muted-foreground tabular-nums">
                      {relativeTime(activity.readAt, now, locale)}
                    </span>
                  </SharedTooltipTrigger>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <CrewStat
                  icon={<LoaderCircleIcon />}
                  label={gt`Working now`}
                  value={String(working.length)}
                  tone={working.length > 0 ? "working" : undefined}
                  detail={working.map((member) => member.title).join(", ") || gt`All quiet`}
                />
                <CrewStat
                  icon={<BellRingIcon />}
                  label={gt`Needs attention`}
                  value={String(attention)}
                  tone={
                    waiting.length > 0
                      ? "input"
                      : failingSchedules.length > 0
                        ? "failed"
                        : undefined
                  }
                  detail={attentionDetail || gt`Nothing to answer`}
                />
                <CrewStat
                  icon={<CalendarClockIcon />}
                  label={gt`Next run`}
                  value={
                    nextUp?.schedule.nextRunAt
                      ? clockLabel(nextUp.schedule.nextRunAt, now, locale)
                      : gt`None`
                  }
                  detail={
                    nextUp?.schedule.nextRunAt
                      ? `${nextUp.agent.title} · ${relativeTime(nextUp.schedule.nextRunAt, now, locale)}`
                      : gt`Nothing scheduled`
                  }
                />
                <CrewStat
                  icon={<RadioTowerIcon />}
                  label={gt`Orders today`}
                  value={String(ordersToday)}
                  detail={gt`${{ count: model?.crew.totalDispatches ?? 0 }} agent messages in all`}
                />
              </div>

              {model && model.failing.length > 0 ? (
                <CrewFailingBanner model={model} actions={actions} onSelect={choose} />
              ) : null}

              {model === null ? (
                query.error ? (
                  <CrewEmpty title={gt`Couldn't load the crew`} body={query.error} />
                ) : (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
                    <Skeleton className="h-96 lg:col-span-2" />
                    <Skeleton className="h-96 lg:col-span-3" />
                  </div>
                )
              ) : !hasAgents || agent === undefined ? (
                <CrewEmpty
                  title={gt`No agents here yet`}
                  body={gt`Threads that run on a schedule or take orders from a captain thread show up here.`}
                />
              ) : (
                <>
                  <CrewRecap
                    model={model}
                    prefix={prefix}
                    now={now}
                    selectedId={selectedId}
                    onSelect={choose}
                  />
                  <div className="sc-crew-layout grid grid-cols-1 gap-6">
                    <div className="flex min-w-0 flex-col gap-6">
                      <CrewRoster
                        model={model}
                        prefix={prefix}
                        now={now}
                        selectedId={selectedId}
                        onSelect={choose}
                      />
                    </div>
                    <div className="flex min-w-0 flex-col gap-6">
                      <CrewSpotlight
                        model={model}
                        agent={agent}
                        index={index}
                        total={order.length}
                        prefix={prefix}
                        now={now}
                        scheduleTitles={scheduleTitles}
                        canOpen={localThreadIds.has(agent.id)}
                        playing={playing}
                        onPlayingChange={setPlaying}
                        onStep={step}
                        onSelect={choose}
                        onOpen={open}
                        actions={actions}
                        onEditSchedule={setEditing}
                      />
                      <CrewAgenda model={model} prefix={prefix} now={now} onSelect={choose} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </ScrollArea>
        )}
      </div>
      <CrewScheduleDialog
        schedule={editing}
        now={now}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        onSave={async ({ schedule, enabled }) => {
          if (editing === null) return false;
          let ok = true;
          if (schedule !== null)
            ok = await actions.reschedule(editing.taskId, editing.title, schedule);
          if (ok && enabled !== editing.enabled) {
            ok = await actions.setEnabled(editing.taskId, editing.title, enabled);
          }
          return ok;
        }}
      />
    </SidebarInset>
  );
}

/** Every failed scheduled run across the crew, with one button to start them all again. */
function CrewFailingBanner(props: {
  readonly model: CrewActivityModel;
  readonly actions: CrewActions;
  readonly onSelect: (id: ThreadId) => void;
}) {
  const gt = useGT();
  const byAgent = new Map<ThreadId, { title: string; count: number }>();
  for (const { agent } of props.model.failing) {
    const entry = byAgent.get(agent.id) ?? { title: agent.title, count: 0 };
    entry.count += 1;
    byAgent.set(agent.id, entry);
  }
  const count = props.model.failing.length;
  return (
    <section
      className="sc-crew-failing flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
      aria-label={gt`Failed runs`}
    >
      <span className="sc-crew-failing-icon inline-flex size-9 shrink-0 items-center justify-center rounded-xl">
        <TriangleAlertIcon className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-sm font-semibold">{gt`${{ count }} scheduled runs failed last time`}</p>
        <div className="flex flex-wrap gap-1.5">
          {[...byAgent.entries()].map(([id, entry]) => (
            <button
              key={id}
              type="button"
              onClick={() => props.onSelect(id)}
              className="sc-crew-failing-chip inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-2xs"
            >
              {entry.title}
              <span className="tabular-nums text-muted-foreground">{entry.count}</span>
            </button>
          ))}
        </div>
      </div>
      <ConfirmButton
        size="sm"
        className="shrink-0"
        label={gt`Rerun all failed`}
        confirmLabel={gt`Start ${{ count }} runs now?`}
        icon={<RotateCcwIcon />}
        busy={props.actions.rerunningAll}
        onConfirm={() =>
          void props.actions.rerunAll(
            props.model.failing.map(({ schedule }) => ({
              taskId: schedule.taskId,
              title: schedule.title,
            })),
          )
        }
      />
    </section>
  );
}

function ViewTab(props: {
  readonly active: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={props.active}
      data-active={props.active || undefined}
      onClick={props.onClick}
      className="sc-crew-view-tab inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium [&_svg]:size-3.5"
    >
      {props.icon}
      <span className="max-sm:hidden">{props.label}</span>
    </button>
  );
}

function CrewStat(props: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: string;
  readonly detail: string;
  readonly tone?: "input" | "working" | "failed" | undefined;
}) {
  return (
    <div
      data-crew-status={props.tone}
      className="sc-crew-stat flex min-w-0 flex-col gap-2 rounded-2xl border bg-card p-4"
    >
      <span className="flex items-center gap-2 text-xs text-muted-foreground [&_svg]:size-3.5">
        {props.icon}
        {props.label}
      </span>
      <span className="truncate text-2xl font-semibold tracking-tight tabular-nums">
        {props.value}
      </span>
      <span className="truncate text-2xs text-muted-foreground">{props.detail}</span>
    </div>
  );
}

function CrewEmpty(props: { readonly title: string; readonly body: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border bg-card p-10 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl border bg-muted">
        <UsersIcon className="size-5 text-muted-foreground" />
      </span>
      <p className="text-sm font-semibold">{props.title}</p>
      <p className="max-w-sm text-xs text-muted-foreground">{props.body}</p>
    </div>
  );
}
