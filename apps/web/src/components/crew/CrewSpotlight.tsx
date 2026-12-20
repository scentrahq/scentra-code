import type { OrchestrationV2CrewRun, ThreadId } from "@scentra/contracts";
import { T, useGT, useLocale } from "gt-react";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CalendarClockIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  ExternalLinkIcon,
  LoaderCircleIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  RadioTowerIcon,
  RotateCcwIcon,
  UserIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { ConfirmButton } from "./ConfirmButton";
import { CrewAvatar } from "./CrewAvatar";
import { AgentSummaryBody } from "./CrewRecap";
import { CrewStatusPill } from "./CrewStatusPill";
import {
  type AgentSchedule,
  agentSummary,
  averageScore,
  type CrewActivityModel,
  type CrewAgent,
  firstLine,
  groupRuns,
  plainInline,
  playbookSections,
} from "./crewActivityModel";
import { clockLabel, durationLabel, relativeTime, timeOfDayLabel, weekdaysLabel } from "./crewTime";
import type { CrewActions } from "./useCrewActions";

const AUTOPLAY_MS = 7_000;
const RUNS_SHOWN = 6;

type SpotlightTab = "activity" | "schedule" | "growth" | "messages" | "crew";

/**
 * One agent at a time. The header says what it is doing now; tabs hold what it did (with a
 * rerun for failed scheduled runs), its schedule (run now, edit, pause), the orders and
 * reports that tie it to its captain, and for a captain, its crew.
 */
export function CrewSpotlight(props: {
  readonly model: CrewActivityModel;
  readonly agent: CrewAgent;
  readonly index: number;
  readonly total: number;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly scheduleTitles: ReadonlyMap<string, string>;
  readonly canOpen: boolean;
  readonly playing: boolean;
  readonly actions: CrewActions;
  readonly onPlayingChange: (playing: boolean) => void;
  readonly onStep: (by: 1 | -1) => void;
  readonly onSelect: (id: ThreadId) => void;
  readonly onOpen: (id: ThreadId) => void;
  readonly onEditSchedule: (schedule: AgentSchedule) => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { agent, model, now, onStep, playing } = props;
  const captainId =
    agent.role === "crew" ? (model.crew.members.get(agent.id)?.directedBy[0] ?? null) : null;
  const captain = captainId === null ? undefined : model.agents.get(captainId);
  const [chosenTab, setTab] = useState<SpotlightTab>("activity");
  const tab: SpotlightTab =
    chosenTab === "crew" && agent.role !== "captain" ? "activity" : chosenTab;

  // oxlint-disable-next-line scentracode/no-unreasoned-state-sync -- a timer that steps the tour while it plays
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => onStep(1), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [playing, onStep]);

  const roleLabel =
    agent.role === "captain"
      ? gt`Captain`
      : captain
        ? gt`Reports to ${{ captain: captain.title }}`
        : agent.role === "crew"
          ? gt`Crew`
          : gt`Works alone`;
  const messageCount = (agent.latestOrder ? 1 : 0) + (agent.latestReport ? 1 : 0);

  return (
    <section
      aria-label={gt`Agent spotlight`}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "ArrowRight") onStep(1);
        if (event.key === "ArrowLeft") onStep(-1);
      }}
      className="sc-crew-spotlight @container flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card outline-none"
    >
      <header className="flex flex-col gap-3 p-4 pb-3">
        <div className="flex items-center gap-3">
          <CrewAvatar member={agent} size="md" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <h3 className="truncate text-base font-semibold tracking-tight">{agent.title}</h3>
              <CrewStatusPill status={agent.status} />
            </span>
            <span className="truncate text-xs text-muted-foreground">{roleLabel}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {props.canOpen ? (
              <SharedTooltipTrigger
                render={
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={gt`Open thread`}
                    onClick={() => props.onOpen(agent.id)}
                  />
                }
                label={gt`Open thread`}
              >
                <ExternalLinkIcon />
              </SharedTooltipTrigger>
            ) : null}
            <span className="inline-flex items-center rounded-lg border">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={gt`Previous agent`}
                onClick={() => onStep(-1)}
              >
                <ChevronLeftIcon />
              </Button>
              <span className="min-w-10 text-center text-2xs text-muted-foreground tabular-nums">
                {props.index + 1}/{props.total}
              </span>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={gt`Next agent`}
                onClick={() => onStep(1)}
              >
                <ChevronRightIcon />
              </Button>
            </span>
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant={playing ? "secondary" : "ghost"}
                  aria-label={playing ? gt`Stop the tour` : gt`Tour the crew`}
                  aria-pressed={playing}
                  onClick={() => props.onPlayingChange(!playing)}
                />
              }
              label={playing ? gt`Stop the tour` : gt`Tour the crew, one agent at a time`}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </SharedTooltipTrigger>
          </div>
        </div>
        <NowLine agent={agent} now={now} locale={locale} />
        {playing ? <span key={agent.id} aria-hidden className="sc-crew-tour-progress" /> : null}
      </header>

      <div className="border-y bg-muted/30 px-4 py-2">
        <ToggleGroup
          aria-label={gt`Spotlight section`}
          variant="segmented"
          value={[tab]}
          onValueChange={(next) => {
            const value = next[0];
            if (
              value === "activity" ||
              value === "schedule" ||
              value === "growth" ||
              value === "messages" ||
              value === "crew"
            ) {
              setTab(value);
            }
          }}
        >
          <Toggle value="activity">{gt`Activity`}</Toggle>
          <Toggle value="schedule">
            {gt`Schedule`}
            <TabCount count={agent.schedules.length} alert={agent.failing.length > 0} />
          </Toggle>
          <Toggle value="growth">
            {gt`Growth`}
            <TabCount count={agent.growth?.retros.length ?? 0} />
          </Toggle>
          <Toggle value="messages">
            {gt`Messages`}
            <TabCount count={messageCount + agent.links.length} />
          </Toggle>
          {agent.role === "captain" ? <Toggle value="crew">{gt`Crew`}</Toggle> : null}
        </ToggleGroup>
      </div>

      <div className="min-h-72 p-4">
        {tab === "activity" ? (
          <ActivityTab
            agent={agent}
            model={model}
            now={now}
            locale={locale}
            scheduleTitles={props.scheduleTitles}
            actions={props.actions}
          />
        ) : tab === "schedule" ? (
          <ScheduleTab
            agent={agent}
            now={now}
            locale={locale}
            actions={props.actions}
            onEdit={props.onEditSchedule}
          />
        ) : tab === "growth" ? (
          <GrowthTab agent={agent} now={now} locale={locale} />
        ) : tab === "messages" ? (
          <MessagesTab
            agent={agent}
            model={model}
            now={now}
            locale={locale}
            onSelect={props.onSelect}
          />
        ) : (
          <CrewTab
            model={model}
            prefix={props.prefix}
            now={now}
            locale={locale}
            onSelect={props.onSelect}
          />
        )}
      </div>
    </section>
  );
}

function TabCount(props: { readonly count: number; readonly alert?: boolean }) {
  if (props.count === 0) return null;
  return (
    <span
      className={cn(
        "ms-1.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-3xs leading-4 font-semibold tabular-nums",
        props.alert ? "bg-destructive text-white" : "bg-muted text-muted-foreground",
      )}
    >
      {props.count}
    </span>
  );
}

function NowLine(props: {
  readonly agent: CrewAgent;
  readonly now: number;
  readonly locale: string;
}) {
  const gt = useGT();
  const { agent, now, locale } = props;
  const last = agent.runs[0];
  const at = last ? (last.completedAt ?? last.requestedAt) : agent.updatedAt;
  const ago = relativeTime(at, now, locale);
  const next = agent.upcoming[0];
  const sentence =
    agent.status === "working" && last
      ? gt`Working for ${{ duration: durationLabel(last.requestedAt, null, now) }}`
      : agent.status === "input"
        ? gt`Waiting for your answer`
        : agent.status === "failed"
          ? gt`Last run failed ${{ ago }}`
          : agent.status === "done"
            ? gt`Finished ${{ ago }}`
            : gt`Idle since ${{ ago }}`;
  const detail = agent.status === "working" && last ? firstLine(last.prompt) : null;
  return (
    <div
      data-crew-status={agent.status}
      className="sc-crew-now flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2"
    >
      <span className="text-sm font-medium">{sentence}</span>
      {next?.nextRunAt ? (
        <span className="ms-auto inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
          <CalendarClockIcon aria-hidden className="size-3.5" />
          {gt`Next ${{ when: clockLabel(next.nextRunAt, now, locale) }}`}
        </span>
      ) : null}
      {detail ? (
        <span className="basis-full truncate text-xs text-muted-foreground">{detail}</span>
      ) : null}
    </div>
  );
}

/** A button that asks once more before it acts: the first click arms it for a few seconds. */
function ActivityTab(props: {
  readonly agent: CrewAgent;
  readonly model: CrewActivityModel;
  readonly now: number;
  readonly locale: string;
  readonly scheduleTitles: ReadonlyMap<string, string>;
  readonly actions: CrewActions;
}) {
  if (props.agent.runs.length === 0) {
    return (
      <EmptyNote>
        <T>No runs yet.</T>
      </EmptyNote>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <AgentSummaryBody
        summary={agentSummary(props.agent, props.now)}
        now={props.now}
        className="rounded-xl border bg-muted/30 p-3"
      />
      <ol className="flex flex-col">
        {groupRuns(props.agent.runs)
          .slice(0, RUNS_SHOWN)
          .map(({ run, count }) => (
            <RunItem
              key={run.runId}
              run={run}
              count={count}
              model={props.model}
              now={props.now}
              locale={props.locale}
              scheduleTitles={props.scheduleTitles}
              actions={props.actions}
            />
          ))}
      </ol>
    </div>
  );
}

function RunItem(props: {
  readonly run: OrchestrationV2CrewRun;
  readonly count: number;
  readonly model: CrewActivityModel;
  readonly now: number;
  readonly locale: string;
  readonly scheduleTitles: ReadonlyMap<string, string>;
  readonly actions: CrewActions;
}) {
  const gt = useGT();
  const { run, now, locale } = props;
  const status =
    run.status === "completed"
      ? "done"
      : run.status === "failed" || run.status === "interrupted"
        ? "failed"
        : run.status === "cancelled"
          ? "idle"
          : "working";
  const icon =
    status === "done" ? (
      <CircleCheckIcon className="text-success-foreground" />
    ) : status === "failed" ? (
      <CircleXIcon className="text-destructive-foreground" />
    ) : status === "working" ? (
      <LoaderCircleIcon className="animate-spin text-info-foreground" />
    ) : (
      <CircleDashedIcon className="text-muted-foreground" />
    );
  const scheduleTitle = run.scheduledTaskId
    ? props.scheduleTitles.get(run.scheduledTaskId)
    : undefined;
  const trigger =
    run.trigger === "schedule" ? (
      <>
        <CalendarClockIcon aria-hidden />
        <span className="truncate">{scheduleTitle ?? gt`Scheduled`}</span>
      </>
    ) : run.trigger === "agent" ? (
      <>
        <RadioTowerIcon aria-hidden />
        <span className="truncate">
          {gt`From ${{ agent: (run.senderThreadId ? props.model.agents.get(run.senderThreadId)?.title : undefined) ?? gt`another agent` }}`}
        </span>
      </>
    ) : (
      <>
        <UserIcon aria-hidden />
        <T>You</T>
      </>
    );
  const outcome = firstLine(run.result);
  const canRerun = status === "failed" && run.scheduledTaskId !== null;
  return (
    <li data-run-status={status} className="sc-crew-run relative flex min-w-0 gap-3 pb-4 last:pb-0">
      <span className="relative z-10 mt-0.5 inline-flex size-4 shrink-0 items-center justify-center bg-card [&_svg]:size-4">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
          <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-medium text-foreground [&_svg]:size-3 [&_svg]:shrink-0">
            {trigger}
          </span>
          <span className="tabular-nums">{clockLabel(run.requestedAt, now, locale)}</span>
          <span aria-hidden>·</span>
          <span className="tabular-nums">
            {durationLabel(run.requestedAt, run.completedAt, now)}
          </span>
          {props.count > 1 ? (
            <span className="rounded-full bg-muted px-1.5 font-medium tabular-nums">
              {gt`${{ count: props.count }} runs in a row`}
            </span>
          ) : null}
        </div>
        <p
          className={cn(
            "line-clamp-3 text-xs leading-relaxed",
            outcome ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {outcome || firstLine(run.prompt) || gt`No message`}
        </p>
        {canRerun && run.scheduledTaskId ? (
          <div className="flex items-center gap-2">
            <ConfirmButton
              label={gt`Rerun`}
              confirmLabel={gt`Run it again?`}
              icon={<RotateCcwIcon aria-hidden />}
              busy={props.actions.pending.has(run.scheduledTaskId)}
              onConfirm={() =>
                void props.actions.runNow(run.scheduledTaskId ?? "", scheduleTitle ?? gt`the task`)
              }
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function useScheduleRuleLabel() {
  const gt = useGT();
  const locale = useLocale();
  return (schedule: AgentSchedule): string => {
    const rule = schedule.rule;
    if (rule.kind === "interval") {
      return rule.everyMinutes % 60 === 0
        ? gt`Every ${{ hours: rule.everyMinutes / 60 }} h`
        : gt`Every ${{ minutes: rule.everyMinutes }} min`;
    }
    if (rule.kind === "daily") {
      const time = timeOfDayLabel(rule.timeOfDay, locale);
      if (rule.weekdays.length === 0 || rule.weekdays.length === 7) return gt`Daily at ${{ time }}`;
      const weekdays = [1, 2, 3, 4, 5];
      if (rule.weekdays.length === 5 && weekdays.every((day) => rule.weekdays.includes(day))) {
        return gt`Weekdays at ${{ time }}`;
      }
      return gt`${{ days: weekdaysLabel(rule.weekdays, locale) }} at ${{ time }}`;
    }
    if (rule.kind === "once") return gt`One time`;
    return gt`Scheduled`;
  };
}

function ScheduleTab(props: {
  readonly agent: CrewAgent;
  readonly now: number;
  readonly locale: string;
  readonly actions: CrewActions;
  readonly onEdit: (schedule: AgentSchedule) => void;
}) {
  if (props.agent.schedules.length === 0) {
    return (
      <EmptyNote>
        <T>Nothing scheduled. This agent runs when someone messages it.</T>
      </EmptyNote>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {props.agent.schedules.map((schedule) => (
        <ScheduleCard
          key={schedule.taskId}
          schedule={schedule}
          now={props.now}
          locale={props.locale}
          actions={props.actions}
          onEdit={props.onEdit}
        />
      ))}
    </ul>
  );
}

function ScheduleCard(props: {
  readonly schedule: AgentSchedule;
  readonly now: number;
  readonly locale: string;
  readonly actions: CrewActions;
  readonly onEdit: (schedule: AgentSchedule) => void;
}) {
  const gt = useGT();
  const ruleLabel = useScheduleRuleLabel();
  const { schedule, now, locale, actions } = props;
  const busy = actions.pending.has(schedule.taskId);
  const upcoming = schedule.enabled && schedule.nextRunAt !== null;
  const state = !schedule.enabled
    ? "paused"
    : schedule.lastRunStatus === "failed"
      ? "failed"
      : schedule.nextRunAt === null
        ? "finished"
        : "active";
  return (
    <li
      data-schedule-state={state}
      className="sc-crew-schedule group/schedule rounded-xl border p-3"
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-sm font-medium">{schedule.title}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
            <span>{ruleLabel(schedule)}</span>
            {state === "paused" ? (
              <span className="rounded-full bg-muted px-1.5 font-medium text-foreground">
                <T>Paused</T>
              </span>
            ) : state === "failed" ? (
              <span className="sc-crew-schedule-failed rounded-full px-1.5 font-medium">
                <T>Last run failed</T>
              </span>
            ) : state === "finished" ? (
              <span className="rounded-full bg-muted px-1.5 font-medium">
                <T>Finished</T>
              </span>
            ) : schedule.lastRunAt ? (
              <span>{gt`Last ran ${{ ago: relativeTime(schedule.lastRunAt, now, locale) }}`}</span>
            ) : null}
          </span>
        </div>
        {upcoming && schedule.nextRunAt ? (
          <span className="flex shrink-0 flex-col items-end">
            <span className="text-sm font-semibold tabular-nums">
              {clockLabel(schedule.nextRunAt, now, locale)}
            </span>
            <span className="text-2xs text-muted-foreground tabular-nums">
              {relativeTime(schedule.nextRunAt, now, locale)}
            </span>
          </span>
        ) : null}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <ConfirmButton
          label={state === "failed" ? gt`Rerun now` : gt`Run now`}
          confirmLabel={gt`Start it now?`}
          icon={state === "failed" ? <RotateCcwIcon aria-hidden /> : <PlayIcon aria-hidden />}
          busy={busy}
          onConfirm={() => void actions.runNow(schedule.taskId, schedule.title)}
        />
        <Button size="xs" variant="ghost" disabled={busy} onClick={() => props.onEdit(schedule)}>
          <PencilIcon aria-hidden />
          <T>Edit</T>
        </Button>
        <Button
          size="xs"
          variant="ghost"
          disabled={busy}
          onClick={() =>
            void actions.setEnabled(schedule.taskId, schedule.title, !schedule.enabled)
          }
        >
          {schedule.enabled ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
          {schedule.enabled ? <T>Pause</T> : <T>Resume</T>}
        </Button>
      </div>
    </li>
  );
}

function MessagesTab(props: {
  readonly agent: CrewAgent;
  readonly model: CrewActivityModel;
  readonly now: number;
  readonly locale: string;
  readonly onSelect: (id: ThreadId) => void;
}) {
  const gt = useGT();
  const { agent, model, now, locale } = props;
  if (!agent.latestOrder && !agent.latestReport && agent.links.length === 0) {
    return (
      <EmptyNote>
        <T>No messages with other agents yet.</T>
      </EmptyNote>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {agent.latestOrder ? (
        <Section title={gt`Standing orders`}>
          <Quote
            icon={<ArrowDownLeftIcon className="text-info-foreground" />}
            who={model.agents.get(agent.latestOrder.from)?.title ?? ""}
            when={relativeTime(agent.latestOrder.sentAt, now, locale)}
            text={plainInline(agent.latestOrder.text)}
          />
        </Section>
      ) : null}
      {agent.latestReport ? (
        <Section title={gt`Last report back`}>
          <Quote
            icon={<ArrowUpRightIcon className="text-success-foreground" />}
            who={agent.title}
            when={relativeTime(agent.latestReport.sentAt, now, locale)}
            text={plainInline(agent.latestReport.text)}
          />
        </Section>
      ) : null}
      {agent.links.length > 0 ? (
        <Section title={gt`Talks with`}>
          <ul className="flex flex-col">
            {agent.links.map((link) => (
              <li key={link.id}>
                <button
                  type="button"
                  onClick={() => props.onSelect(link.id)}
                  className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 truncate">{link.title}</span>
                  <SharedTooltipTrigger
                    render={<span className="inline-flex items-center gap-2 tabular-nums" />}
                    label={gt`${{ inbound: link.inbound }} received, ${{ outbound: link.outbound }} sent`}
                  >
                    <span className="inline-flex items-center gap-0.5 text-info-foreground">
                      <ArrowDownLeftIcon aria-hidden className="size-3" />
                      {link.inbound}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-success-foreground">
                      <ArrowUpRightIcon aria-hidden className="size-3" />
                      {link.outbound}
                    </span>
                  </SharedTooltipTrigger>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

/**
 * What the agent has learned: its score trend, its latest retros and the rules in its playbook.
 * Agents write these themselves after each run (see ~/.scentra-code/crew/SELF-IMPROVEMENT.md).
 */
function GrowthTab(props: {
  readonly agent: CrewAgent;
  readonly now: number;
  readonly locale: string;
}) {
  const gt = useGT();
  const growth = props.agent.growth;
  const retros = growth?.retros ?? [];
  const sections = growth ? playbookSections(growth.playbook) : [];
  if (retros.length === 0 && sections.length === 0) {
    return (
      <EmptyNote>
        {gt`No lessons yet. After each run this agent scores itself, logs what went wrong and what it will do next time, and turns repeated lessons into playbook rules. They show up here.`}
      </EmptyNote>
    );
  }
  const average = averageScore(retros.map((retro) => retro.score));
  const newestFirst = retros.toReversed();
  return (
    <div className="flex flex-col gap-5">
      {retros.length > 0 ? (
        <div className="flex items-end justify-between gap-4 rounded-xl border bg-muted/30 p-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
              {gt`Average score`}
            </span>
            <span className="text-xl font-semibold tabular-nums">
              {average === null ? "" : `${average}`}
              <span className="text-xs font-normal text-muted-foreground">/5</span>
            </span>
            <span className="text-2xs text-muted-foreground">
              {gt`Last ${{ count: retros.length }} runs`}
            </span>
          </div>
          <div className="flex h-10 items-end gap-1" aria-hidden>
            {retros.map((retro) => (
              <span
                key={`${retro.at}-${retro.task}`}
                data-score={retro.score}
                className="sc-crew-score-bar w-2 rounded-sm"
                style={{ height: `${retro.score * 20}%` }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {newestFirst.length > 0 ? (
        <Section title={gt`Latest retros`}>
          <ul className="flex flex-col gap-2">
            {newestFirst.slice(0, 5).map((retro) => (
              <li
                key={`${retro.at}-${retro.task}`}
                className="flex flex-col gap-1 rounded-xl border p-3 text-xs"
              >
                <span className="flex items-center gap-2">
                  <span
                    data-score={retro.score}
                    className="sc-crew-score-bar inline-flex h-4 min-w-6 items-center justify-center rounded px-1 text-2xs font-semibold text-white tabular-nums"
                  >
                    {retro.score}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{retro.task}</span>
                  <span className="shrink-0 text-2xs text-muted-foreground">
                    {relativeTime(retro.at, props.now, props.locale)}
                  </span>
                </span>
                {retro.wentWrong && retro.wentWrong.toLowerCase() !== "nothing" ? (
                  <span className="text-muted-foreground">
                    <span className="font-medium text-foreground">{gt`Went wrong:`}</span>{" "}
                    {retro.wentWrong}
                  </span>
                ) : null}
                {retro.nextTime ? (
                  <span className="text-muted-foreground">
                    <span className="font-medium text-foreground">{gt`Next time:`}</span>{" "}
                    {retro.nextTime}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {sections.map((section) => (
        <Section key={section.title} title={section.title}>
          <ul className="flex list-disc flex-col gap-1 ps-4 text-xs marker:text-muted-foreground">
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Section>
      ))}
      {growth?.playbookUpdatedAt ? (
        <p className="text-2xs text-muted-foreground">
          {gt`Playbook updated ${{ when: relativeTime(growth.playbookUpdatedAt, props.now, props.locale) }}`}
        </p>
      ) : null}
    </div>
  );
}

/** For a captain: every agent it directs, what each is doing and when each runs next. */
function CrewTab(props: {
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly locale: string;
  readonly onSelect: (id: ThreadId) => void;
}) {
  const gt = useGT();
  const crew = props.model.order
    .map((id) => props.model.agents.get(id))
    .filter((member): member is CrewAgent => member !== undefined && member.role === "crew");
  if (crew.length === 0) {
    return (
      <EmptyNote>
        <T>No crew yet.</T>
      </EmptyNote>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-1 @lg:grid-cols-2">
      {crew.map((member) => {
        const next = member.upcoming[0]?.nextRunAt;
        return (
          <li key={member.id}>
            <button
              type="button"
              onClick={() => props.onSelect(member.id)}
              className="flex w-full min-w-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-start hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
            >
              <CrewAvatar member={member} size="sm" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-xs font-medium">{member.title}</span>
                <span className="truncate text-2xs text-muted-foreground">
                  {member.failing.length > 0
                    ? gt`${{ count: member.failing.length }} failing`
                    : next
                      ? gt`Next ${{ when: clockLabel(next, props.now, props.locale) }}`
                      : gt`On call`}
                </span>
              </span>
              <CrewStatusPill status={member.status} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Section(props: { readonly title: string; readonly children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h4 className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
        {props.title}
      </h4>
      {props.children}
    </div>
  );
}

function EmptyNote(props: { readonly children: ReactNode }) {
  return (
    <p className="flex min-h-40 items-center justify-center text-center text-xs text-muted-foreground">
      {props.children}
    </p>
  );
}

function Quote(props: {
  readonly icon: ReactNode;
  readonly who: string;
  readonly when: string;
  readonly text: string;
}) {
  return (
    <figure className="flex min-w-0 flex-col gap-1.5 rounded-xl border bg-muted/30 p-3">
      <figcaption className="flex items-center gap-1.5 text-2xs text-muted-foreground [&_svg]:size-3">
        {props.icon}
        <span className="truncate font-medium text-foreground">{props.who}</span>
        <span className="ms-auto shrink-0 tabular-nums">{props.when}</span>
      </figcaption>
      <blockquote className="line-clamp-6 text-xs leading-relaxed whitespace-pre-line">
        {props.text}
      </blockquote>
    </figure>
  );
}
