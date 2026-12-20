import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@scentra/client-runtime/state/shell";
import { scopedThreadKey } from "@scentra/client-runtime/environment";
import type { ScopedThreadRef } from "@scentra/contracts";
import { AsyncResult } from "effect/reactivity";
import { T, useGT, plural, part } from "gt-react";
import { BotIcon, FileDiffIcon, FilesIcon, GitCompareArrowsIcon, UsersIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { DiffStatLabel } from "../chat/DiffStatLabel";
import { PageEmptyState } from "../PageEmptyState";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";
import { ReviewFileCount } from "./ReviewAgentList";
import {
  projectCheckpointsAtom,
  summarizeProjectChanges,
  threadChangeStats,
  type ReviewFileChange,
  type ReviewProjectFile,
} from "./reviewStats";
import { OVERVIEW_AGENT_LIMIT, shellRef, threadHasRun } from "./reviewThreads";

const FILES_PAGE = 150;

function splitPath(path: string) {
  const slash = path.lastIndexOf("/");
  return slash < 0
    ? { folder: "", name: path }
    : { folder: path.slice(0, slash + 1), name: path.slice(slash + 1) };
}

function StatTile(props: { icon: ReactNode; label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl border bg-card p-4 shadow-xs/5">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground [&>svg]:size-3.5">
        {props.icon}
        {props.label}
      </span>
      <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
        {props.children}
      </span>
    </div>
  );
}

function ReviewFileRow(props: {
  file: ReviewProjectFile;
  onOpenFile: (ref: ScopedThreadRef, change: ReviewFileChange) => void;
}) {
  const gt = useGT();
  const { file } = props;
  const { folder, name } = splitPath(file.path);
  // The row opens the agent that changed the file most; each chip opens its own agent.
  const lead = file.agents.toSorted(
    (left, right) =>
      right.change.additions +
      right.change.deletions -
      (left.change.additions + left.change.deletions),
  )[0]!;
  const shared = file.agents.length > 1;
  return (
    <li className="flex min-w-0 flex-col gap-1.5 px-4 py-2.5 transition-colors hover:bg-accent/40">
      <span className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => props.onOpenFile(lead.ref, lead.change)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <FileDiffIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate font-mono text-xs">
            <span className="text-muted-foreground">{folder}</span>
            <span className="text-foreground">{name}</span>
          </span>
        </button>
        <DiffStatLabel
          additions={file.additions}
          deletions={file.deletions}
          className="shrink-0 text-xs"
        />
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-1 ps-5.5">
        {shared ? (
          <span className="me-1 shrink-0 rounded-full bg-warning/12 px-1.5 py-px text-xs font-medium text-warning-foreground">
            {gt`${{ count: file.agents.length }} agents`}
          </span>
        ) : null}
        {file.agents.slice(0, 4).map((agent) => (
          <button
            key={scopedThreadKey(agent.ref)}
            type="button"
            onClick={() => props.onOpenFile(agent.ref, agent.change)}
            aria-label={gt`Open ${{ path: file.path }} in ${{ agent: agent.title }}`}
            className="flex max-w-40 cursor-pointer items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-xs text-muted-foreground outline-none transition-colors hover:border-input hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <BotIcon aria-hidden className="size-3 shrink-0" />
            <span className="truncate">{agent.title || gt`Untitled agent`}</span>
          </button>
        ))}
        {file.agents.length > 4 ? (
          <span className="text-xs text-muted-foreground">
            {gt`+${{ count: file.agents.length - 4 }} more`}
          </span>
        ) : null}
      </span>
    </li>
  );
}

export function ReviewOverview(props: {
  threads: ReadonlyArray<EnvironmentThreadShell>;
  projectName: string;
  onOpenFile: (ref: ScopedThreadRef, change: ReviewFileChange) => void;
}) {
  const gt = useGT();
  const [visibleFiles, setVisibleFiles] = useState(FILES_PAGE);
  const ran = props.threads.filter(threadHasRun).slice(0, OVERVIEW_AGENT_LIMIT);
  const results = useAtomValue(projectCheckpointsAtom(ran.map(shellRef)));
  const pending = results.filter(
    (result) => !AsyncResult.isSuccess(result) && !AsyncResult.isFailure(result),
  ).length;
  const agents = ran.flatMap((thread, index) => {
    const result = results[index];
    if (result === undefined || !AsyncResult.isSuccess(result)) return [];
    return [
      {
        ref: shellRef(thread),
        title: thread.title,
        stats: threadChangeStats(result.value),
      },
    ];
  });
  const summary = summarizeProjectChanges(agents);
  const loading = pending > 0;
  const truncatedAgents = props.threads.filter(threadHasRun).length - ran.length;

  if (props.threads.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <PageEmptyState
          icon={<UsersIcon />}
          title={<T>No agents in this project yet</T>}
          description={
            <T>Start a thread in this project and its file changes will show up here for review.</T>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-5 pt-6 pb-12 sm:px-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-foreground">
          <T>Project overview</T>
        </h2>
        <p className="text-sm text-muted-foreground">
          {gt`Every file each agent in ${{ project: props.projectName }} changed itself, across all its turns. Edits another agent made in a shared checkout count only for that agent.`}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile icon={<UsersIcon aria-hidden />} label={<T>Agents with changes</T>}>
          {loading && agents.length === 0 ? (
            <Skeleton className="h-8 w-16" />
          ) : (
            gt`${{ changed: summary.changedAgents }} of ${{ total: ran.length }}`
          )}
        </StatTile>
        <StatTile icon={<FilesIcon aria-hidden />} label={<T>Files touched</T>}>
          {loading && agents.length === 0 ? (
            <Skeleton className="h-8 w-16" />
          ) : (
            summary.files.length
          )}
        </StatTile>
        <StatTile icon={<GitCompareArrowsIcon aria-hidden />} label={<T>Lines changed</T>}>
          {loading && agents.length === 0 ? (
            <Skeleton className="h-8 w-24" />
          ) : (
            <DiffStatLabel
              additions={summary.additions}
              deletions={summary.deletions}
              layout="inline"
              className="gap-2"
            />
          )}
        </StatTile>
      </div>

      {loading ? (
        <p className="text-xs text-muted-foreground" role="status">
          {gt`Reading changes from ${{ done: ran.length - pending }} of ${{ total: ran.length }} agents…`}
        </p>
      ) : null}

      <section className="overflow-hidden rounded-2xl border bg-card shadow-xs/5">
        <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h3 className="text-sm font-medium text-foreground">
            <T>Files</T>
          </h3>
          <span className="text-xs text-muted-foreground">
            <ReviewFileCount count={summary.files.length} partial={false} />
          </span>
        </header>
        {summary.files.length === 0 ? (
          loading ? (
            <ul className="flex flex-col divide-y">
              {[0, 1, 2, 3].map((index) => (
                <li key={index} className="flex items-center gap-3 px-4 py-3">
                  <Skeleton className="h-3.5 flex-1" />
                  <Skeleton className="h-3.5 w-16" />
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-10">
              <PageEmptyState
                icon={<FileDiffIcon />}
                title={<T>No file changes yet</T>}
                description={
                  <T>None of this project's agents have changed a file in a finished turn.</T>
                }
              />
            </div>
          )
        ) : (
          <ul className={cn("flex flex-col divide-y")}>
            {summary.files.slice(0, visibleFiles).map((file) => (
              <ReviewFileRow key={file.path} file={file} onOpenFile={props.onOpenFile} />
            ))}
          </ul>
        )}
        {summary.files.length > visibleFiles ? (
          <div className="flex justify-center border-t p-2">
            <Button
              variant="ghost-muted"
              size="sm"
              onClick={() => setVisibleFiles((count) => count + FILES_PAGE)}
            >
              {gt`Show ${{ count: Math.min(FILES_PAGE, summary.files.length - visibleFiles) }} more`}
            </Button>
          </div>
        ) : null}
      </section>

      {truncatedAgents > 0 ? (
        <p className="text-xs text-muted-foreground">
          {gt`${plural(
            { count: truncatedAgents },
            {
              one: part`The overview covers the ${{ limit: OVERVIEW_AGENT_LIMIT }} most recent agents; ${{ count: truncatedAgents }} older agent is left out. Pick it on the left to review it.`,
              other: part`The overview covers the ${{ limit: OVERVIEW_AGENT_LIMIT }} most recent agents; ${{ count: truncatedAgents }} older agents are left out. Pick one on the left to review it.`,
            },
          )}`}
        </p>
      ) : null}
    </div>
  );
}
