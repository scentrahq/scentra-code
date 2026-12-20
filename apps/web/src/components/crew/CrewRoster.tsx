import type { ThreadId } from "@scentra/contracts";
import { T, useGT, useLocale } from "gt-react";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CalendarClockIcon,
  ChevronDownIcon,
  CircleAlertIcon,
} from "lucide-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { CrewAvatar } from "./CrewAvatar";
import { CrewStatusPill } from "./CrewStatusPill";
import { type CrewActivityModel, type CrewAgent, firstLine } from "./crewActivityModel";
import { clockLabel, relativeTime } from "./crewTime";

/**
 * The crew as a plain tree: the captain on top, a line down to every agent it directs, and
 * each agent's last task and next run on its row. Agents that work alone sit below.
 */
export function CrewRoster(props: {
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly selectedId: ThreadId | null;
  readonly onSelect: (id: ThreadId) => void;
}) {
  const gt = useGT();
  const { model } = props;
  const captain = model.captain;
  // One-off threads an agent messaged once, with no runs or schedule, stay out of the tree.
  const isQuiet = (agent: CrewAgent) => agent.runs.length === 0 && agent.schedules.length === 0;
  const crew = model.order
    .map((id) => model.agents.get(id))
    .filter((agent): agent is CrewAgent => agent !== undefined && agent.role === "crew");
  const directed = crew.filter((agent) => !isQuiet(agent));
  const quiet = crew.filter(isQuiet);
  const [showQuiet, setShowQuiet] = useState(false);
  const others = model.order
    .map((id) => model.agents.get(id))
    .filter((agent): agent is CrewAgent => agent !== undefined && agent.role === "solo");
  const extraCaptains = model.crew.captains
    .slice(1)
    .map((member) => model.agents.get(member.id))
    .filter((agent): agent is CrewAgent => agent !== undefined);

  const row = (agent: CrewAgent) => (
    <RosterRow
      agent={agent}
      captainId={captain?.id ?? null}
      prefix={props.prefix}
      now={props.now}
      selected={props.selectedId === agent.id}
      onSelect={props.onSelect}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      {captain ? (
        <div className="flex flex-col">
          {row(captain)}
          {directed.length > 0 ? (
            <ul className="sc-crew-tree flex flex-col gap-1 pt-1">
              {directed.map((agent) => (
                <li
                  key={agent.id}
                  data-crew-status={agent.status}
                  data-selected={props.selectedId === agent.id || undefined}
                >
                  {row(agent)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {extraCaptains.length > 0 ? (
        <div className="flex flex-col gap-1">
          {extraCaptains.map((agent) => (
            <div key={agent.id}>{row(agent)}</div>
          ))}
        </div>
      ) : null}
      {quiet.length > 0 ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            aria-expanded={showQuiet}
            onClick={() => setShowQuiet((current) => !current)}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-2xs font-medium tracking-wide text-muted-foreground uppercase hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
          >
            <ChevronDownIcon
              aria-hidden
              className={cn("size-3 transition-transform", !showQuiet && "-rotate-90")}
            />
            {gt`${{ count: quiet.length }} one-off threads`}
          </button>
          {showQuiet ? quiet.map((agent) => <div key={agent.id}>{row(agent)}</div>) : null}
        </div>
      ) : null}
      {others.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="px-2 pb-1 text-2xs font-medium tracking-wide text-muted-foreground uppercase">
            <T>Working alone</T>
          </h3>
          {others.map((agent) => (
            <div key={agent.id}>{row(agent)}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RosterRow(props: {
  readonly agent: CrewAgent;
  readonly captainId: ThreadId | null;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly selected: boolean;
  readonly onSelect: (id: ThreadId) => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { agent } = props;
  const last = agent.runs[0];
  const next = agent.upcoming[0];
  const isCaptain = agent.role === "captain";
  const lastText = last ? firstLine(last.result) || firstLine(last.prompt) : gt`No runs yet`;
  const withCaptain =
    props.captainId === null || isCaptain
      ? undefined
      : agent.links.find((link) => link.id === props.captainId);

  return (
    <button
      type="button"
      onClick={() => props.onSelect(agent.id)}
      data-selected={props.selected || undefined}
      className={cn(
        "sc-crew-row group/row relative flex w-full min-w-0 items-center gap-3 rounded-xl border px-3 text-start transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none",
        isCaptain ? "py-3" : "py-2.5",
      )}
    >
      <CrewAvatar member={agent} size={isCaptain ? "md" : "sm"} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn("truncate font-medium", isCaptain ? "text-sm" : "text-xs")}>
            {agent.title}
          </span>
          <CrewStatusPill status={agent.status} />
          {agent.failing.length > 0 ? (
            <SharedTooltipTrigger
              render={
                <span className="sc-crew-schedule-failed inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-2xs font-medium tabular-nums" />
              }
              label={agent.failing.map((schedule) => schedule.title).join(", ")}
            >
              <CircleAlertIcon aria-hidden className="size-3" />
              {gt`${{ count: agent.failing.length }} failing`}
            </SharedTooltipTrigger>
          ) : null}
        </span>
        <span className="truncate text-2xs text-muted-foreground">
          {last ? (
            <span className="me-1.5 tabular-nums">
              {relativeTime(last.completedAt ?? last.requestedAt, props.now, locale)}
            </span>
          ) : null}
          {lastText}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {next?.nextRunAt ? (
          <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground tabular-nums">
            <CalendarClockIcon aria-hidden className="size-3" />
            {clockLabel(next.nextRunAt, props.now, locale)}
          </span>
        ) : null}
        {withCaptain ? (
          <SharedTooltipTrigger
            render={<span className="inline-flex items-center gap-1.5 text-2xs tabular-nums" />}
            label={gt`${{ orders: withCaptain.inbound }} orders from the captain, ${{ reports: withCaptain.outbound }} reports back`}
          >
            <span className="inline-flex items-center text-info-foreground">
              <ArrowDownLeftIcon aria-hidden className="size-3" />
              {withCaptain.inbound}
            </span>
            <span className="inline-flex items-center text-success-foreground">
              <ArrowUpRightIcon aria-hidden className="size-3" />
              {withCaptain.outbound}
            </span>
          </SharedTooltipTrigger>
        ) : isCaptain ? (
          <span className="text-2xs text-muted-foreground">
            {gt`Directs ${{ count: agent.links.filter((link) => link.outbound > 0).length }}`}
          </span>
        ) : null}
      </span>
    </button>
  );
}
