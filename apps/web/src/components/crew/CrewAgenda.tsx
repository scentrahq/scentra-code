import type { ThreadId } from "@scentra/contracts";
import { T, useLocale } from "gt-react";

import { CrewAvatar } from "./CrewAvatar";
import type { CrewActivityModel } from "./crewActivityModel";
import { useScheduleRuleLabel } from "./CrewSpotlight";
import { clockLabel, relativeTime } from "./crewTime";

const AGENDA_LIMIT = 10;

/** The crew's plan: every agent's next scheduled runs, soonest first. */
export function CrewAgenda(props: {
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly onSelect: (id: ThreadId) => void;
}) {
  const locale = useLocale();
  const ruleLabel = useScheduleRuleLabel();
  const entries = props.model.agenda.slice(0, AGENDA_LIMIT);
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border bg-card">
      <h3 className="flex items-center justify-between gap-2 border-b px-4 py-3 text-sm font-semibold tracking-tight">
        <T>Up next across the crew</T>
        <span className="text-2xs font-normal text-muted-foreground tabular-nums">
          {props.model.agenda.length}
        </span>
      </h3>
      {entries.length === 0 ? (
        <p className="px-4 py-6 text-xs text-muted-foreground">
          <T>No scheduled runs.</T>
        </p>
      ) : (
        <ol className="flex flex-col p-1.5">
          {entries.map(({ agent, schedule }) => (
            <li key={schedule.taskId}>
              <button
                type="button"
                onClick={() => props.onSelect(agent.id)}
                className="flex w-full min-w-0 items-center gap-3 rounded-xl px-2.5 py-2 text-start hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
              >
                <span className="flex w-20 shrink-0 flex-col">
                  <span className="text-xs font-medium tabular-nums">
                    {schedule.nextRunAt ? clockLabel(schedule.nextRunAt, props.now, locale) : ""}
                  </span>
                  <span className="text-2xs text-muted-foreground tabular-nums">
                    {schedule.nextRunAt ? relativeTime(schedule.nextRunAt, props.now, locale) : ""}
                  </span>
                </span>
                <CrewAvatar member={agent} size="sm" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-xs">{schedule.title}</span>
                  <span className="truncate text-2xs text-muted-foreground">
                    {agent.title} · {ruleLabel(schedule)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
