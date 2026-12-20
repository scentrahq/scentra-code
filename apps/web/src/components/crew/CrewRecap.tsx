import type { ThreadId } from "@scentra/contracts";
import { T, useGT, useLocale } from "gt-react";
import {
  ArrowDownLeftIcon,
  ArrowRightIcon,
  BugIcon,
  ChevronDownIcon,
  CircleIcon,
  MegaphoneIcon,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../ui/collapsible";
import { CrewAvatar } from "./CrewAvatar";
import {
  type AgentSummary,
  agentSummary,
  type CrewActivityModel,
  type CrewAgent,
} from "./crewActivityModel";
import { CrewStatusPill } from "./CrewStatusPill";
import { durationLabel, easternLabel, easternTime, relativeTime } from "./crewTime";

/** "6m (8:45–8:51 AM ET)"; the day is named when it was not today. */
function tookLabel(start: string, end: string | null, now: number, locale: string): string {
  const duration = durationLabel(start, end, now);
  const startLabel = easternLabel(start, now, locale);
  if (end === null) return `${duration} (${startLabel})`;
  const endTime = easternTime(end, locale);
  return `${duration} (${startLabel.replace(/ ET$/, "")}–${endTime} ET)`;
}

function shortName(title: string, prefix: string | undefined): string {
  return prefix !== undefined && title.toLowerCase().startsWith(`${prefix.toLowerCase()} `)
    ? title.slice(prefix.length + 1)
    : title;
}

function Field(props: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
        {props.label}
      </span>
      <div className="text-sm leading-relaxed text-foreground">{props.children}</div>
    </div>
  );
}

/**
 * The opened summary of one agent: what happened in plain words, why it matters, any bug, its
 * next to-dos, what the captain told it and will tell it, and the run's timing.
 */
export function AgentSummaryBody(props: {
  readonly summary: AgentSummary;
  readonly now: number;
  readonly showOrders?: boolean;
  readonly className?: string;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { summary, now } = props;
  const { recap } = summary;
  const took =
    recap.startedAt === null
      ? recap.reportedDuration
      : recap.working
        ? gt`${{ duration: durationLabel(recap.startedAt, null, now) }} so far`
        : tookLabel(recap.startedAt, recap.endedAt, now, locale);
  const meta = [
    took ? gt`Took ${{ took }}` : null,
    recap.nextAt
      ? gt`Next run ${{ when: easternLabel(recap.nextAt, now, locale) }} (${{ rel: relativeTime(recap.nextAt, now, locale) }})`
      : null,
  ].filter((part): part is string => part !== null);

  if (summary.source === "none") {
    return (
      <p className={cn("text-sm text-muted-foreground", props.className)}>
        <T>This agent hasn't run yet.</T>
      </p>
    );
  }
  return (
    <div className={cn("flex flex-col gap-3.5", props.className)}>
      {summary.story ? (
        <Field label={recap.working ? gt`Last time` : gt`What happened`}>
          <p
            className={cn(
              "whitespace-pre-line",
              summary.storyIsRaw && "line-clamp-6 text-muted-foreground",
            )}
          >
            {summary.story}
          </p>
          {summary.storyIsRaw ? (
            <p className="mt-1 text-2xs text-muted-foreground">
              <T>
                The agent's own words. A plain-language summary arrives with the Captain's next
                update.
              </T>
            </p>
          ) : null}
        </Field>
      ) : null}
      {summary.why ? <Field label={gt`Why it matters`}>{summary.why}</Field> : null}
      {summary.bug ? (
        <div className="sc-crew-bug flex gap-2 rounded-lg border p-2.5 text-sm leading-relaxed">
          <BugIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div>
            <span className="font-medium">
              <T>Bug found</T>
            </span>{" "}
            {summary.bug}
          </div>
        </div>
      ) : null}
      {summary.todos.length > 0 ? (
        <Field label={gt`Next to-dos`}>
          <ul className="flex flex-col gap-1">
            {summary.todos.map((todo) => (
              <li key={todo} className="flex gap-2">
                <CircleIcon
                  aria-hidden
                  className="mt-1.5 size-2.5 shrink-0 text-muted-foreground"
                />
                <span>{todo}</span>
              </li>
            ))}
          </ul>
        </Field>
      ) : null}
      {props.showOrders !== false && (summary.told || summary.willTell) ? (
        <div className="grid gap-2 rounded-lg bg-muted/40 p-2.5 text-sm sm:grid-cols-2">
          {summary.told ? (
            <Order
              icon={<ArrowDownLeftIcon aria-hidden className="size-3.5 text-info-foreground" />}
              label={gt`Captain told it · ${{ when: relativeTime(summary.told.at, now, locale) }}`}
              text={summary.told.text}
            />
          ) : null}
          {summary.willTell ? (
            <Order
              icon={<MegaphoneIcon aria-hidden className="size-3.5 text-success-foreground" />}
              label={gt`Captain will tell it next`}
              text={summary.willTell}
            />
          ) : null}
        </div>
      ) : null}
      {meta.length > 0 ? (
        <p className="text-2xs text-muted-foreground tabular-nums">{meta.join(" · ")}</p>
      ) : null}
    </div>
  );
}

function Order(props: { readonly icon: ReactNode; readonly label: string; readonly text: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="inline-flex items-center gap-1.5 text-2xs font-medium tracking-wide text-muted-foreground uppercase">
        {props.icon}
        {props.label}
      </span>
      <span className="line-clamp-4 leading-relaxed">{props.text}</span>
    </div>
  );
}

/** One agent as a collapsed row: avatar, name, status and a one-line headline; opens to its summary. */
function AgentRow(props: {
  readonly agent: CrewAgent;
  readonly summary: AgentSummary;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly selected: boolean;
  readonly onSelect: (id: ThreadId) => void;
  readonly captain?: boolean;
  readonly children?: ReactNode;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { agent, summary, now } = props;
  const nextAt = summary.recap.nextAt;
  return (
    <div
      data-selected={props.selected || undefined}
      className={cn(
        "min-w-0 rounded-2xl border bg-card transition-colors data-selected:border-ring",
        props.captain && "sc-crew-stack-captain",
      )}
    >
      <Collapsible open={props.open} onOpenChange={props.onOpenChange}>
        <CollapsibleTrigger className="flex w-full min-w-0 items-start gap-3 rounded-2xl p-3 text-start outline-none hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <CrewAvatar member={agent} size={props.captain ? "md" : "sm"} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-medium">
                {props.captain ? agent.title : shortName(agent.title, props.prefix)}
              </span>
              <CrewStatusPill status={agent.status} />
              {agent.failing.length > 0 ? (
                <span className="sc-side-crew-fail shrink-0 rounded-full px-1.5 text-3xs leading-4 font-semibold">
                  {gt`${{ count: agent.failing.length }} failed`}
                </span>
              ) : null}
              {summary.bug ? (
                <span className="sc-crew-bug inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 text-3xs leading-4 font-semibold">
                  <BugIcon aria-hidden className="size-2.5" />
                  <T>Bug</T>
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                "text-sm leading-snug",
                props.open ? "text-foreground" : "line-clamp-2 text-muted-foreground",
              )}
            >
              {summary.headline || gt`No runs yet`}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2 pt-0.5">
            {nextAt ? (
              <span className="hidden text-2xs text-muted-foreground tabular-nums sm:inline">
                {relativeTime(nextAt, now, locale)}
              </span>
            ) : null}
            <ChevronDownIcon
              aria-hidden
              className={cn(
                "size-4 text-muted-foreground transition-transform",
                !props.open && "-rotate-90",
              )}
            />
          </span>
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="flex flex-col gap-4 border-t px-3 pt-3 pb-3.5 sm:ps-14">
            <AgentSummaryBody summary={summary} now={now} showOrders={!props.captain} />
            {props.children}
            <div>
              <Button size="xs" variant="ghost" onClick={() => props.onSelect(agent.id)}>
                {gt`Open ${{ name: shortName(agent.title, props.prefix) }}`}
                <ArrowRightIcon aria-hidden />
              </Button>
            </div>
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
}

/** Inside the captain's card: what it told each agent, and what it will tell each one next. */
function CaptainOrders(props: {
  readonly crew: ReadonlyArray<{ readonly agent: CrewAgent; readonly summary: AgentSummary }>;
  readonly prefix: string | undefined;
  readonly now: number;
}) {
  const gt = useGT();
  const locale = useLocale();
  const rows = props.crew.filter(({ summary }) => summary.told || summary.willTell);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
        <T>Orders to the crew</T>
      </span>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <T>No orders yet. The Captain logs what it told each agent at its next update.</T>
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border">
          {rows.map(({ agent, summary }) => (
            <li key={agent.id} className="grid gap-1.5 p-2.5 text-sm sm:grid-cols-[8rem_1fr_1fr]">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <CrewAvatar member={agent} size="sm" className="size-5 text-4xs" />
                <span className="truncate">{shortName(agent.title, props.prefix)}</span>
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground">
                  <ArrowDownLeftIcon aria-hidden className="size-3 text-info-foreground" />
                  {summary.told
                    ? gt`Told · ${{ when: relativeTime(summary.told.at, props.now, locale) }}`
                    : gt`Told`}
                </span>
                <span
                  className={cn(
                    "line-clamp-3 leading-snug",
                    !summary.told && "text-muted-foreground",
                  )}
                >
                  {summary.told?.text ?? gt`Nothing yet`}
                </span>
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground">
                  <MegaphoneIcon aria-hidden className="size-3 text-success-foreground" />
                  <T>Will tell next</T>
                </span>
                <span
                  className={cn(
                    "line-clamp-3 leading-snug",
                    !summary.willTell && "text-muted-foreground",
                  )}
                >
                  {summary.willTell || gt`Nothing planned`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The crew at a glance: the captain on top with the orders it gave and will give, and under it a
 * stack of its agents. Each row is one plain headline that opens to the full summary.
 */
export function CrewRecap(props: {
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly selectedId: ThreadId | null;
  readonly onSelect: (id: ThreadId) => void;
}) {
  const gt = useGT();
  const { model, now } = props;
  const agents = model.order
    .map((id) => model.agents.get(id))
    .filter((agent): agent is CrewAgent => agent !== undefined);
  const captain = agents.find((agent) => agent.role === "captain") ?? null;
  const [open, setOpen] = useState<ReadonlySet<ThreadId>>(
    () => new Set(captain ? [captain.id] : []),
  );
  if (agents.length === 0) return null;
  // Helper threads that never ran have nothing to tell; leave them out of the stack.
  const rest = agents
    .filter((agent) => agent !== captain)
    .map((agent) => ({ agent, summary: agentSummary(agent, now) }))
    .filter(({ summary }) => summary.source !== "none" || summary.told !== null);
  const toggle = (id: ThreadId, next: boolean) =>
    setOpen((current) => {
      const copy = new Set(current);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  const allOpen = agents.every((agent) => open.has(agent.id));
  const rowProps = (agent: CrewAgent) => ({
    prefix: props.prefix,
    now,
    open: open.has(agent.id),
    onOpenChange: (next: boolean) => toggle(agent.id, next),
    selected: agent.id === props.selectedId,
    onSelect: props.onSelect,
  });

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="crew-recap-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 id="crew-recap-title" className="text-sm font-semibold tracking-tight">
            <T>What the crew did</T>
          </h3>
          <span className="text-2xs text-muted-foreground">
            <T>Open an agent for the full story, why it matters and what it does next.</T>
          </span>
        </div>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => setOpen(allOpen ? new Set() : new Set(agents.map((agent) => agent.id)))}
        >
          {allOpen ? gt`Collapse all` : gt`Expand all`}
        </Button>
      </div>
      {captain ? (
        <AgentRow
          agent={captain}
          summary={agentSummary(captain, now)}
          captain
          {...rowProps(captain)}
        >
          <CaptainOrders crew={rest} prefix={props.prefix} now={now} />
        </AgentRow>
      ) : null}
      {rest.length > 0 ? (
        <ul className={cn("flex flex-col gap-2", captain && "sc-crew-tree sc-crew-stack")}>
          {rest.map(({ agent, summary }) => (
            <li
              key={agent.id}
              data-crew-status={agent.status}
              data-selected={agent.id === props.selectedId || undefined}
            >
              <AgentRow agent={agent} summary={summary} {...rowProps(agent)} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
