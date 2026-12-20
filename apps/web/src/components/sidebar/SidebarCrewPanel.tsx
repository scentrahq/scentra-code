import type { EnvironmentId, ProjectId, ThreadId } from "@scentra/contracts";
import { Link, useLocation, useSearch } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { ChevronDownIcon, RotateCcwIcon } from "lucide-react";
import * as Schema from "effect/Schema";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "../../lib/utils";
import { ConfirmButton } from "../crew/ConfirmButton";
import { CrewAvatar } from "../crew/CrewAvatar";
import type { CrewActivityModel, CrewAgent } from "../crew/crewActivityModel";
import { crewIdentities, type CrewIdentity } from "../crew/crewIdentity";
import { crewTitlePrefix } from "../crew/crewModel";
import { clockLabel } from "../crew/crewTime";
import { type CrewActions, useCrewActions } from "../crew/useCrewActions";
import { useCrewSelection } from "../crew/useCrewSelection";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { useSidebarMobile } from "../ui/sidebar";

const Collapsed = Schema.Boolean;

/**
 * The crew at a glance in the sidebar: the captain and its agents as the same tree as the Crew
 * page, each with what it's doing or when it runs next. Failed schedules show in red with a
 * rerun button per agent, and one button reruns every failed one.
 */
export function SidebarCrewPanel() {
  const gt = useGT();
  const pathname = useLocation({ select: (location) => location.pathname });
  const search = useSearch({ strict: false }) as { readonly agent?: ThreadId | undefined };
  const { now, selected, query, model } = useCrewSelection({});
  const actions = useCrewActions(selected?.environmentId ?? null, query.refresh);
  const [collapsed, setCollapsed] = useLocalStorage(
    "scentra-code:sidebar-crew-collapsed",
    false,
    Collapsed,
  );
  if (selected === null || model === null || model.order.length === 0) return null;

  const members = model.order
    .map((id) => model.agents.get(id))
    .filter((agent): agent is CrewAgent => agent !== undefined && agent.role !== "solo");
  const captain = members.find((agent) => agent.role === "captain") ?? null;
  const crew = members.filter((agent) => agent.role === "crew");
  if (captain === null && crew.length === 0) return null;

  const prefix = crewTitlePrefix([...model.agents.values()].map((agent) => agent.title));
  // Named the same way as on the Crew page, from every agent in the project.
  const identities = crewIdentities(
    model.order.flatMap((id) => {
      const agent = model.agents.get(id);
      return agent ? [agent.title] : [];
    }),
    prefix,
  );
  const failing = model.failing.length;
  const working = members.filter((agent) => agent.status === "working").length;
  const onCrewPage = pathname === "/crew";

  const rowProps = {
    model,
    prefix,
    identities,
    now,
    actions,
    environmentId: selected.environmentId,
    projectId: selected.id,
    selectedId: onCrewPage ? (search.agent ?? null) : null,
  };

  return (
    <section
      aria-label={gt`Crew`}
      className="sc-side-crew mx-2 mt-1 mb-1 flex flex-col rounded-xl border border-sidebar-border/60"
    >
      <div className="flex items-center gap-1 px-1.5 pt-1.5 pb-1">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-expanded={!collapsed}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-0.5 text-start text-2xs font-medium tracking-wide text-sidebar-muted-foreground uppercase outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <ChevronDownIcon
            className={cn("size-3 shrink-0 transition-transform", collapsed && "-rotate-90")}
          />
          <span className="shrink-0">{gt`Crew`}</span>
          {working > 0 ? (
            <span
              data-crew-status="working"
              className="sc-crew-pill inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 text-3xs leading-4 font-semibold whitespace-nowrap normal-case tabular-nums"
            >
              <span className="sc-crew-pill-dot size-1 rounded-full" />
              {working}
            </span>
          ) : null}
          {failing > 0 ? (
            <span className="sc-side-crew-fail shrink-0 rounded-full px-1.5 text-3xs leading-4 font-semibold whitespace-nowrap normal-case tabular-nums">
              {gt`${{ count: failing }} failed`}
            </span>
          ) : null}
        </button>
        {failing > 0 ? (
          <ConfirmButton
            size="xs"
            className="shrink-0"
            label={gt`Rerun all`}
            confirmLabel={gt`Start ${{ count: failing }}?`}
            icon={<RotateCcwIcon />}
            busy={actions.rerunningAll}
            onConfirm={() =>
              void actions.rerunAll(
                model.failing.map(({ schedule }) => ({
                  taskId: schedule.taskId,
                  title: schedule.title,
                })),
              )
            }
          />
        ) : null}
      </div>
      {collapsed ? null : (
        <div className="flex max-h-[38vh] flex-col overflow-y-auto overscroll-contain px-1 pb-1.5">
          {captain ? <CrewRow agent={captain} {...rowProps} /> : null}
          {crew.length > 0 ? (
            <ul className="sc-crew-tree flex flex-col" data-compact="">
              {crew.map((agent) => (
                <li
                  key={agent.id}
                  data-crew-status={agent.status}
                  data-selected={rowProps.selectedId === agent.id || undefined}
                >
                  <CrewRow agent={agent} {...rowProps} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}

function CrewRow(props: {
  readonly agent: CrewAgent;
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly identities: ReadonlyMap<string, CrewIdentity>;
  readonly now: number;
  readonly actions: CrewActions;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly selectedId: ThreadId | null;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { agent, prefix } = props;
  const identity = props.identities.get(agent.title);
  const role =
    prefix !== undefined && agent.title.toLowerCase().startsWith(`${prefix.toLowerCase()} `)
      ? agent.title.slice(prefix.length + 1)
      : agent.title;
  const next = agent.upcoming[0]?.nextRunAt ?? null;
  const busy = agent.failing.some((schedule) => props.actions.pending.has(schedule.taskId));
  const detail =
    agent.status === "working"
      ? gt`Working`
      : agent.status === "input"
        ? gt`Needs you`
        : next !== null
          ? clockLabel(next, props.now, locale)
          : null;

  return (
    <div
      data-selected={props.selectedId === agent.id || undefined}
      className="sc-side-crew-row group/crew flex min-w-0 items-center gap-1.5 rounded-lg pe-1"
    >
      <Link
        to="/crew"
        search={{ environmentId: props.environmentId, projectId: props.projectId, agent: agent.id }}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
        }}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <CrewAvatar member={agent} size="sm" className="size-5 text-4xs" />
        <span className="min-w-0 flex-1 truncate text-sidebar-foreground">
          {identity ? (
            <>
              <span className="font-medium">{identity.name}</span>{" "}
              <span className="text-sidebar-muted-foreground">{role}</span>
            </>
          ) : (
            role
          )}
        </span>
        {agent.failing.length === 0 && detail !== null ? (
          <span className="shrink-0 text-2xs text-sidebar-muted-foreground tabular-nums">
            {detail}
          </span>
        ) : null}
      </Link>
      {agent.failing.length > 0 ? (
        <SharedTooltipTrigger
          render={
            <button
              type="button"
              disabled={busy || props.actions.rerunningAll}
              onClick={() =>
                void props.actions.rerunAll(
                  agent.failing.map((schedule) => ({
                    taskId: schedule.taskId,
                    title: schedule.title,
                  })),
                )
              }
              aria-label={gt`Rerun ${{ count: agent.failing.length }} failed runs of ${{ agent: agent.title }}`}
              className="sc-side-crew-fail inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-1.5 text-3xs font-semibold whitespace-nowrap tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:opacity-60"
            />
          }
          label={agent.failing.map((schedule) => schedule.title).join("\n")}
        >
          {busy ? (
            <Spinner className="size-2.5" />
          ) : (
            <>
              <span className="group-hover/crew:hidden group-focus-within/crew:hidden">
                {gt`${{ count: agent.failing.length }} failed`}
              </span>
              <span className="hidden items-center gap-1 group-hover/crew:inline-flex group-focus-within/crew:inline-flex">
                <RotateCcwIcon className="size-2.5" />
                {gt`Rerun`}
              </span>
            </>
          )}
        </SharedTooltipTrigger>
      ) : null}
    </div>
  );
}
