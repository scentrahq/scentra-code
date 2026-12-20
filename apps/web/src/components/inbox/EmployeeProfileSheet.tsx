import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@scentra/client-runtime/state/thread-status";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useGT, useLocale, useMessages } from "gt-react";
import {
  BriefcaseBusinessIcon,
  BugIcon,
  CalendarClockIcon,
  CircleCheckIcon,
  ListTodoIcon,
  MessageCircleIcon,
  GraduationCapIcon,
  TriangleAlertIcon,
  TargetIcon,
  UserRoundIcon,
  XIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useEnvironmentQuery } from "../../state/query";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { projectCrewActivity } from "../../state/threadLinks";
import { buildThreadRouteParams, resolveThreadRouteTarget } from "../../threadRoutes";
import { CrewAvatar } from "../crew/CrewAvatar";
import {
  averageScore,
  buildCrewActivityModel,
  playbookSections,
  type CrewAgent,
  type CrewActivityModel,
} from "../crew/crewActivityModel";
import { agentChat, isQuietReply, scheduleLabel } from "../crew/crewChatModel";
import { threadPersona, type CrewIdentity } from "../crew/crewIdentity";
import { rosterKey, useRoster } from "./employeeRoster";
import { clockLabel, timeOnly } from "../crew/crewTime";
import { useScheduleRuleLabel } from "../crew/CrewSpotlight";
import { ProjectFavicon } from "../ProjectFavicon";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Sheet, SheetDescription, SheetPopup, SheetTitle } from "../ui/sheet";
import {
  closeEmployeeProfile,
  type EmployeeProfileTarget,
  setProfileDockOpen,
  useEmployeeProfileState,
} from "./employeeProfileStore";
import { avatarStatus, rowTone } from "./inboxStatus";
import { isInboxThread, resolvePersona, useThreadPersonas } from "./threadPersonas";

const WEEK_MS = 7 * 24 * 60 * 60_000;

/** A short capitalised house prefix a title starts with, such as "CO". */
function housePrefix(title: string): string | undefined {
  return /^([A-Z]{2,4})\s+\S/.exec(title.trim())?.[1];
}
const RECENT_WORK = 5;
const LEARNED = 4;

/** On small screens a clicked avatar opens its profile as a sheet over the chat. */
export function EmployeeProfileHost() {
  const wide = useMediaQuery("xl");
  const { target } = useEmployeeProfileState();
  return (
    <Sheet
      open={!wide && target !== null}
      onOpenChange={(open) => {
        if (!open) closeEmployeeProfile();
      }}
    >
      <SheetPopup side="right" variant="inset">
        {target ? <EmployeeProfile target={target} variant="sheet" /> : null}
      </SheetPopup>
    </Sheet>
  );
}

/**
 * The profile panel on the right of a wide window: it shows whoever you're texting, and switches
 * to anyone whose avatar you click until you open another chat.
 */
export function EmployeeProfileDock() {
  const gt = useGT();
  const wide = useMediaQuery("xl");
  const { target, pick, dockOpen } = useEmployeeProfileState();
  const params = useParams({ strict: false });
  const route = resolveThreadRouteTarget(params);
  const routeRef = route?.kind === "server" ? route.threadRef : null;
  const routeKey = routeRef ? `${routeRef.environmentId}:${routeRef.threadId}` : null;
  // A pick made before the current chat opened gives way to the chat's own employee.
  const [chatOpened, setChatOpened] = useState({ key: routeKey, pick });
  if (chatOpened.key !== routeKey) setChatOpened({ key: routeKey, pick });
  const picked = target !== null && pick > chatOpened.pick ? target : null;
  const shown = picked ?? routeRef;
  if (!wide || !dockOpen || shown === null) return null;
  return (
    <aside
      aria-label={gt`Employee profile`}
      className="sc-profile-dock relative me-2 mt-(--workspace-topbar-height) mb-2 flex w-80 shrink-0 flex-col overflow-hidden rounded-3xl border"
    >
      <button
        type="button"
        aria-label={gt`Close the profile`}
        onClick={() => setProfileDockOpen(false)}
        className="sc-inbox-icon absolute end-3 top-3 z-10 inline-flex size-7 items-center justify-center rounded-lg [&_svg]:size-4"
      >
        <XIcon />
      </button>
      <EmployeeProfile
        key={`${shown.environmentId}:${shown.threadId}`}
        target={shown}
        variant="dock"
      />
    </aside>
  );
}

/**
 * A thread as an employee: its pixel portrait, name and position, how it's doing, its
 * recurring tasks and to-dos, its latest work and what it has learned on the job.
 */
function EmployeeProfile(props: {
  readonly target: EmployeeProfileTarget;
  readonly variant: "sheet" | "dock";
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const now = Date.parse(`${useNowMinute()}Z`);
  const shells = useVisibleThreadShells();
  const shell =
    shells.find(
      (thread) =>
        thread.environmentId === props.target.environmentId && thread.id === props.target.threadId,
    ) ?? null;
  const personas = useThreadPersonas();
  const [roster] = useRoster();
  const project =
    useProjects().find(
      (candidate) =>
        shell !== null &&
        candidate.environmentId === shell.environmentId &&
        candidate.id === shell.projectId,
    ) ?? null;
  const activity = useEnvironmentQuery(
    shell === null
      ? null
      : projectCrewActivity({
          environmentId: shell.environmentId,
          input: { projectIds: [shell.projectId] },
        }),
  ).data;
  if (shell === null) {
    return (
      <div className="p-6 text-sm text-muted-foreground">{gt`This teammate has left the team.`}</div>
    );
  }
  const persona: CrewIdentity = resolvePersona(
    { environmentId: shell.environmentId, threadId: shell.id },
    shell.title,
    personas,
    roster,
  );
  const hired = roster[rosterKey({ environmentId: shell.environmentId, threadId: shell.id })];
  const model = activity ? buildCrewActivityModel(activity, now) : null;
  const agent = model?.agents.get(shell.id) ?? null;
  const tone = rowTone(resolveThreadListRowStatus(shell), hasUnseenCompletion(shell));
  const next = agent?.upcoming[0] ?? null;
  const statusLabel =
    tone === "working"
      ? gt`At work now`
      : tone === "input"
        ? gt`Waiting on you`
        : tone === "failed"
          ? gt`Stuck on something`
          : next?.nextRunAt
            ? gt`Off shift · back ${{ time: clockLabel(next.nextRunAt, now, locale) }}`
            : gt`Available`;
  // Teammates are the other people in your inbox the captain directs, not its helper threads.
  const teammates =
    agent?.role === "captain" && model
      ? shells.filter(
          (thread) =>
            isInboxThread(thread) &&
            thread.id !== shell.id &&
            model.agents.get(thread.id)?.role === "crew",
        ).length
      : 0;
  const manager =
    agent?.role === "crew" && model?.captain
      ? (personas.get(model.captain.title) ?? threadPersona(model.captain.title))
      : null;
  const headline = (
    <span className="flex flex-wrap items-center justify-center gap-x-1.5">
      <span className="font-medium text-foreground">{m(persona.jobTitle)}</span>
      {project ? (
        <span className="inline-flex items-center gap-1">
          · <ProjectFavicon project={project} className="size-3.5" />
          {project.title}
        </span>
      ) : null}
    </span>
  );
  const open = () => {
    closeEmployeeProfile();
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams({ environmentId: shell.environmentId, threadId: shell.id }),
    });
  };

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="flex flex-col gap-5 p-5">
        <div className="sc-profile-stage relative flex flex-col items-center gap-3 rounded-3xl px-4 pt-7 pb-5 text-center">
          <CrewAvatar
            member={{ title: shell.title, status: avatarStatus(tone) }}
            look={persona}
            size="lg"
            className="size-24 rounded-3xl"
          />
          <div className="flex flex-col items-center gap-1">
            {props.variant === "sheet" ? (
              <>
                <SheetTitle>{persona.name}</SheetTitle>
                <SheetDescription>{headline}</SheetDescription>
              </>
            ) : (
              <>
                <h2 className="sc-chat-display text-xl">{persona.name}</h2>
                <p className="text-sm text-muted-foreground">{headline}</p>
              </>
            )}
          </div>
          <span
            data-crew-status={avatarStatus(tone)}
            className="sc-chat-status inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
          >
            <span className="sc-crew-pill-dot size-1.5 rounded-full" />
            {statusLabel}
          </span>
          <Button size="sm" onClick={open}>
            <MessageCircleIcon />
            {gt`Message ${{ name: persona.name }}`}
          </Button>
        </div>

        <ProfileStats agent={agent} now={now} locale={locale} />

        {hired ? (
          <Section icon={<TargetIcon />} title={gt`Goal`}>
            <p className="sc-profile-goal rounded-xl px-3 py-2.5 text-sm">{hired.goal}</p>
          </Section>
        ) : null}

        <Section icon={<UserRoundIcon />} title={gt`About`}>
          {hired ? null : (
            <p className="text-sm">
              {persona.blurb ? m(persona.blurb) : gt`Works on "${{ role: persona.role }}" for you.`}
            </p>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
            <dt className="text-muted-foreground">{gt`Works on`}</dt>
            <dd className="truncate">{persona.role}</dd>
            <dt className="text-muted-foreground">{hired ? gt`Hired` : gt`Joined`}</dt>
            <dd>
              {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
                new Date(hired?.hiredAt ?? shell.createdAt),
              )}
            </dd>
            {manager ? (
              <>
                <dt className="text-muted-foreground">{gt`Reports to`}</dt>
                <dd>{gt`${{ name: manager.name }}, ${{ title: m(manager.jobTitle) }}`}</dd>
              </>
            ) : null}
            {agent?.role === "captain" && model ? (
              <>
                <dt className="text-muted-foreground">{gt`Team`}</dt>
                <dd>{gt`Leads ${{ count: teammates }} teammates`}</dd>
              </>
            ) : null}
          </dl>
        </Section>

        {agent && model ? (
          <EmployeeWork agent={agent} model={model} persona={persona} now={now} />
        ) : (
          <Section icon={<ListTodoIcon />} title={gt`Tasks`}>
            <p className="text-sm text-muted-foreground">
              {gt`Nothing on a schedule. ${{ name: persona.name }} works when you text.`}
            </p>
          </Section>
        )}
      </div>
    </ScrollArea>
  );
}

function ProfileStats(props: {
  readonly agent: CrewAgent | null;
  readonly now: number;
  readonly locale: string;
}) {
  const gt = useGT();
  const runs = props.agent?.runs ?? [];
  const doneThisWeek = runs.filter(
    (run) =>
      run.status === "completed" &&
      run.completedAt !== null &&
      props.now - Date.parse(run.completedAt) < WEEK_MS,
  ).length;
  const rating = averageScore((props.agent?.growth?.retros ?? []).map((retro) => retro.score));
  const next = props.agent?.upcoming[0]?.nextRunAt ?? null;
  return (
    <div className="grid grid-cols-3 gap-2">
      <ProfileTile value={props.agent ? String(doneThisWeek) : "–"} label={gt`Tasks this week`} />
      <ProfileTile value={rating === null ? gt`New` : `${rating}/5`} label={gt`Rating`} />
      <ProfileTile
        value={next ? timeOnly(next, props.locale) : gt`On call`}
        label={next ? gt`Next shift` : gt`Schedule`}
      />
    </div>
  );
}

function ProfileTile(props: { readonly value: string; readonly label: string }) {
  return (
    <div className="sc-chat-tile flex min-w-0 flex-col gap-0.5 rounded-xl px-3 py-2.5">
      <span className="truncate text-lg font-bold tracking-tight tabular-nums">{props.value}</span>
      <span className="truncate text-2xs text-muted-foreground">{props.label}</span>
    </div>
  );
}

/** The recurring tasks, the to-do list, the latest work and the lessons from one teammate. */
function EmployeeWork(props: {
  readonly agent: CrewAgent;
  readonly model: CrewActivityModel;
  readonly persona: CrewIdentity;
  readonly now: number;
}) {
  const gt = useGT();
  const locale = useLocale();
  const ruleLabel = useScheduleRuleLabel();
  const { agent, persona } = props;
  const names = useThreadPersonas();
  const chat = agentChat(agent, {
    model: props.model,
    prefix: undefined,
    now: props.now,
    names: new Map([...names].map(([title, identity]) => [title, identity.name])),
  });
  const recent = chat.messages
    .filter(
      (message) =>
        message.from.kind === "agent" &&
        message.phrase === null &&
        (message.tone === "plain" || message.tone === "failed") &&
        message.text.length > 0 &&
        !isQuietReply(message.text),
    )
    .toReversed()
    .slice(0, RECENT_WORK);
  const brief = agent.growth?.briefs.at(-1) ?? null;
  const todos =
    brief && brief.todos.length > 0 ? brief.todos : (agent.growth?.retros.at(-1)?.todos ?? []);
  const learned = playbookSections(agent.growth?.playbook ?? "")
    .flatMap((section) => section.items)
    .slice(0, LEARNED);
  const schedules = agent.schedules.slice(0, 8);

  return (
    <>
      <Section icon={<CalendarClockIcon />} title={gt`Recurring tasks`}>
        {schedules.length === 0 ? (
          <p className="text-sm text-muted-foreground">{gt`No recurring tasks.`}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {schedules.map((schedule) => {
              const live = schedule.enabled && schedule.nextRunAt !== null;
              return (
                <li
                  key={schedule.taskId}
                  data-paused={live ? undefined : ""}
                  className="sc-profile-task flex items-center gap-3 rounded-xl px-3 py-2"
                >
                  <BriefcaseBusinessIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {scheduleLabel(schedule.title, persona.role, housePrefix(schedule.title))}
                    </span>
                    <span className="truncate text-2xs text-muted-foreground">
                      {ruleLabel(schedule)}
                    </span>
                  </span>
                  <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                    {live && schedule.nextRunAt
                      ? clockLabel(schedule.nextRunAt, props.now, locale)
                      : gt`Paused`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {todos.length > 0 ? (
        <Section icon={<ListTodoIcon />} title={gt`On their list`}>
          <ul className="flex flex-col gap-1.5">
            {todos.map((todo) => (
              <li key={todo} className="flex gap-2 text-sm">
                <span className="sc-profile-check mt-0.5 size-3.5 shrink-0 rounded-xs border" />
                {todo}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section icon={<CircleCheckIcon />} title={gt`Recent work`}>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">{gt`Nothing finished yet.`}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {recent.map((message) => (
              <li key={message.id} className="flex gap-2.5 text-sm">
                {message.tone === "failed" ? (
                  <TriangleAlertIcon className="sc-chat-failed-icon mt-0.5 size-3.5 shrink-0" />
                ) : message.details?.bug ? (
                  <BugIcon className="sc-chat-failed-icon mt-0.5 size-3.5 shrink-0" />
                ) : (
                  <CircleCheckIcon className="sc-profile-done mt-0.5 size-3.5 shrink-0" />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2">{message.text}</span>
                  <span className="text-2xs text-muted-foreground">
                    {clockLabel(message.at, props.now, locale)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {learned.length > 0 ? (
        <Section icon={<GraduationCapIcon />} title={gt`Learned on the job`}>
          <ul className="flex flex-col gap-1.5">
            {learned.map((item) => (
              <li key={item} className="flex gap-2 text-sm">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-current opacity-50" />
                <span className="line-clamp-3">{item}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}

function Section(props: {
  readonly icon: ReactNode;
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase [&_svg]:size-3.5">
        {props.icon}
        {props.title}
      </h3>
      {props.children}
    </section>
  );
}
