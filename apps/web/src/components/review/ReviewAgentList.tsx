import type { EnvironmentThreadShell } from "@scentra/client-runtime/state/shell";
import { scopedThreadKey } from "@scentra/client-runtime/environment";
import type { ScopedThreadRef } from "@scentra/contracts";
import { T, useGT, useMessages, plural, part } from "gt-react";
import { BotIcon, LayersIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { observeIntersection } from "../../lib/observeIntersection";
import { cn } from "../../lib/utils";
import { useEnvironmentQuery } from "../../state/query";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { DiffStatLabel } from "../chat/DiffStatLabel";
import { Skeleton } from "../ui/skeleton";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { threadChangeStats, threadCheckpointsAtom, type ThreadChangeStats } from "./reviewStats";
import {
  reviewThreadTone,
  shellRef,
  threadActivityTimestamp,
  threadHasRun,
  threadStartedByAgent,
  type ReviewThreadTone,
} from "./reviewThreads";

const TONE_CLASS: Record<ReviewThreadTone, string> = {
  working: "bg-info",
  attention: "bg-warning",
  failed: "bg-error",
  done: "bg-success",
  idle: "bg-muted-foreground/40",
  offline: "bg-muted-foreground/20",
};

export function ReviewStatusDot({ thread }: { thread: EnvironmentThreadShell }) {
  const gt = useGT();
  const tone = reviewThreadTone(thread);
  const label =
    tone === "working"
      ? gt({ context: "thread status" })`Working`
      : tone === "attention"
        ? gt({ context: "thread status: needs the user" })`Needs you`
        : tone === "failed"
          ? gt({ context: "thread status" })`Failed`
          : tone === "done"
            ? gt({ context: "thread status: finished, not yet seen" })`Done`
            : tone === "offline"
              ? gt({ context: "thread status" })`Offline`
              : gt({ context: "thread status" })`Idle`;
  return (
    <span
      role="img"
      aria-label={label}
      className="flex size-4 shrink-0 items-center justify-center"
    >
      <span
        className={cn(
          "size-2 rounded-full",
          TONE_CLASS[tone],
          tone === "working" && "ring-3 ring-info/20",
          tone === "attention" && "ring-3 ring-warning/20",
        )}
      />
    </span>
  );
}

export function ReviewRelativeTime({ timestamp }: { timestamp: string | null }) {
  const nowMinute = useNowMinute();
  const m = useMessages();
  if (timestamp === null) return null;
  return (
    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
      {formatRelativeTimeLabel(timestamp, Date.parse(`${nowMinute}:00.000Z`), m)}
    </span>
  );
}

/** A thread's change stats, read once the row has scrolled near view and kept after. */
function useLazyThreadStats(thread: EnvironmentThreadShell) {
  const rowRef = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false);
  const needsStats = threadHasRun(thread);
  // oxlint-disable-next-line scentracode/no-unreasoned-state-sync -- a row asks for its stats only once it nears the viewport, so long lists do not fetch every agent
  useEffect(() => {
    const element = rowRef.current;
    if (element === null || seen || !needsStats) return;
    return observeIntersection(
      element,
      (entry) => {
        if (entry.isIntersecting) setSeen(true);
      },
      { rootMargin: "240px" },
    );
  }, [seen, needsStats]);
  const query = useEnvironmentQuery(
    seen && needsStats ? threadCheckpointsAtom(shellRef(thread)) : null,
  );
  const stats = query.data === null ? null : threadChangeStats(query.data);
  return {
    rowRef,
    stats: needsStats ? stats : null,
    loading: needsStats && stats === null && query.error === null,
    failed: query.error !== null,
    neverRan: !needsStats,
  };
}

export function ReviewFileCount({ count, partial }: { count: number; partial: boolean }) {
  const gt = useGT();
  return partial
    ? gt`${plural({ count }, { one: part`${{ count }}+ file`, other: part`${{ count }}+ files` })}`
    : gt`${plural({ count }, { one: part`${{ count }} file`, other: part`${{ count }} files` })}`;
}

function RowChangeSize(props: {
  stats: ThreadChangeStats | null;
  loading: boolean;
  failed: boolean;
  neverRan: boolean;
}) {
  if (props.loading) return <Skeleton shape="pill" className="h-3.5 w-20" />;
  if (props.neverRan) {
    return (
      <span className="text-xs text-muted-foreground/70">
        <T>Not started</T>
      </span>
    );
  }
  if (props.failed) {
    return (
      <span className="text-xs text-muted-foreground/70">
        <T>No stats</T>
      </span>
    );
  }
  const stats = props.stats;
  if (stats === null || stats.changedTurns === 0) {
    return (
      <span className="text-xs text-muted-foreground/70">
        <T>No file changes</T>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
      <span className="truncate">
        <ReviewFileCount count={stats.files.length} partial={stats.partial} />
      </span>
      <DiffStatLabel additions={stats.additions} deletions={stats.deletions} layout="inline" />
    </span>
  );
}

function ReviewAgentRow(props: {
  thread: EnvironmentThreadShell;
  selected: boolean;
  onSelect: (ref: ScopedThreadRef, stats: ThreadChangeStats | null) => void;
}) {
  const gt = useGT();
  const { thread } = props;
  const { rowRef, stats, loading, failed, neverRan } = useLazyThreadStats(thread);
  const byAgent = threadStartedByAgent(thread);
  return (
    <button
      ref={rowRef}
      type="button"
      aria-current={props.selected ? "true" : undefined}
      onClick={() => props.onSelect(shellRef(thread), stats)}
      className={cn(
        "group flex w-full cursor-pointer flex-col gap-1 rounded-xl px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        props.selected ? "bg-accent text-foreground" : "hover:bg-accent/60",
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <ReviewStatusDot thread={thread} />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {thread.title || gt`Untitled agent`}
        </span>
        {byAgent ? (
          <Tooltip>
            <TooltipTrigger
              render={<span className="flex shrink-0 text-muted-foreground" />}
              aria-label={gt`Started by an agent`}
            >
              <BotIcon aria-hidden className="size-3.5" />
            </TooltipTrigger>
            <TooltipPopup>
              <T>Started by an agent</T>
            </TooltipPopup>
          </Tooltip>
        ) : null}
        <ReviewRelativeTime timestamp={threadActivityTimestamp(thread)} />
      </span>
      <span className="flex min-h-4 items-center ps-5.5">
        <RowChangeSize stats={stats} loading={loading} failed={failed} neverRan={neverRan} />
      </span>
    </button>
  );
}

export function ReviewAgentList(props: {
  threads: ReadonlyArray<EnvironmentThreadShell>;
  selectedThreadKey: string | null;
  onSelectOverview: () => void;
  onSelectThread: (ref: ScopedThreadRef, stats: ThreadChangeStats | null) => void;
}) {
  const gt = useGT();
  const count = props.threads.length;
  const overviewSelected = props.selectedThreadKey === null;
  return (
    <nav className="flex flex-col gap-0.5 p-2" aria-label={gt`Agents`}>
      <button
        type="button"
        aria-current={overviewSelected ? "true" : undefined}
        onClick={props.onSelectOverview}
        className={cn(
          "mb-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          overviewSelected ? "border-border bg-accent" : "border-transparent hover:bg-accent/60",
        )}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground shadow-xs/5 ring-1 ring-border">
          <LayersIcon aria-hidden className="size-3.5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium text-foreground">
            <T>All agents</T>
          </span>
          <span className="text-xs text-muted-foreground">
            {gt`Project overview, ${plural(
              { count },
              { one: part`${{ count }} agent`, other: part`${{ count }} agents` },
            )}`}
          </span>
        </span>
      </button>
      {props.threads.map((thread) => {
        const key = scopedThreadKey(shellRef(thread));
        return (
          <ReviewAgentRow
            key={key}
            thread={thread}
            selected={key === props.selectedThreadKey}
            onSelect={props.onSelectThread}
          />
        );
      })}
    </nav>
  );
}
