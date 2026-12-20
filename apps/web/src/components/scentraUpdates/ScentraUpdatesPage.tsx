import type { ReviewUpstreamUpdatesResult } from "@scentra/contracts";
import type { EnvironmentProject } from "@scentra/client-runtime/state/shell";
import { T, plural, part, useGT, useLocale } from "gt-react";
import { CircleAlertIcon, ArrowDownToLineIcon, RocketIcon, WifiOffIcon } from "lucide-react";
import { useState } from "react";

import { isElectron } from "~/env";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { useEnvironmentQuery } from "../../state/query";
import {
  scentraUpdatesQuery,
  scentraUpdatesTarget,
  useScentraUpdateProjects,
} from "../../state/scentraUpdates";
import { RelativeTime } from "../RelativeTime";
import { Button } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { RefreshIcon } from "../ui/refresh-icon";
import { ScrollArea } from "../ui/scroll-area";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SidebarInset } from "../ui/sidebar";
import { Skeleton } from "../ui/skeleton";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { ScentraSyncPanel } from "./ScentraSyncPanel";
import { CommitTypeChip, ScentraUpdateCommitRow, openExternalLink } from "./ScentraUpdateCommitRow";
import {
  groupCommitsByDay,
  pullRequestUrl,
  summarizeCommits,
  type ScentraUpdateDay,
} from "./scentraUpdates.logic";

const projectKey = (project: EnvironmentProject) =>
  `${project.environmentId}\u0000${project.workspaceRoot}`;

const FEATURE_HIGHLIGHT_LIMIT = 6;

export function ScentraUpdatesPage() {
  const gt = useGT();
  const projects = useScentraUpdateProjects();
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const project =
    projects.find((candidate) => projectKey(candidate) === chosenKey) ?? projects[0] ?? null;
  const query = useEnvironmentQuery(
    project ? scentraUpdatesQuery(scentraUpdatesTarget(project)) : null,
  );
  const result = query.data;

  return (
    <SidebarInset
      {...workspaceAreaProps("scentra-updates", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium">
            <T>Scentra updates</T>
          </h1>
          {projects.length > 1 && project ? (
            <Select
              value={projectKey(project)}
              onValueChange={(value) => {
                if (value !== null) setChosenKey(value);
              }}
            >
              <SelectTrigger size="sm" className="w-auto max-w-72" aria-label={gt`Checkout`}>
                <SelectValue>{project.title}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {projects.map((candidate) => (
                  <SelectItem key={projectKey(candidate)} value={projectKey(candidate)}>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{candidate.title}</span>
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {candidate.workspaceRoot}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          ) : null}
          {project ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => query.refresh()}
              disabled={query.isPending}
              aria-busy={query.isPending}
            >
              <RefreshIcon size="sm" refreshing={query.isPending} />
              <T>Refresh</T>
            </Button>
          ) : null}
        </WorkspacePageHeader>

        <ScrollArea className="min-h-0 flex-1" observeContent>
          <WorkspacePageContainer>
            {project === null ? (
              <ScentraUpdatesEmpty
                title={gt`No Scentra Code checkout`}
                description={gt`Add your Scentra Code checkout as a project, with a remote pointing at github.com/scentrahq/scentra-code, to follow upstream changes here.`}
              />
            ) : result === null ? (
              query.error ? (
                <ScentraUpdatesEmpty
                  title={gt`Couldn't read Scentra updates`}
                  description={query.error}
                />
              ) : (
                <ScentraUpdatesSkeleton />
              )
            ) : result.status === "not-a-repository" ? (
              <ScentraUpdatesEmpty
                title={gt`Not a Git checkout`}
                description={gt`${{ path: project.workspaceRoot }} is not a Git repository.`}
              />
            ) : result.status === "no-upstream-remote" ? (
              <ScentraUpdatesEmpty
                title={gt`No upstream remote`}
                description={gt`Add one with: git -C ${{ path: project.workspaceRoot }} remote add upstream https://github.com/scentrahq/scentra-code.git`}
              />
            ) : result.status === "no-upstream-ref" ? (
              <ScentraUpdatesEmpty
                title={gt`Upstream main has not been fetched`}
                description={result.fetchError ?? gt`Refresh to fetch it.`}
              />
            ) : (
              <ScentraUpdatesReady project={project} result={result} />
            )}
          </WorkspacePageContainer>
        </ScrollArea>
      </div>
    </SidebarInset>
  );
}

function ScentraUpdatesEmpty({
  title,
  description,
}: {
  readonly title: string;
  readonly description: string;
}) {
  return (
    <Empty>
      <EmptyMedia variant="icon">
        <ArrowDownToLineIcon />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription className="break-words">{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function ScentraUpdatesSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-busy>
      <Skeleton className="h-28" />
      <Skeleton className="h-20" />
      <Skeleton className="h-64" />
    </div>
  );
}

function ScentraUpdatesReady({
  project,
  result,
}: {
  readonly project: EnvironmentProject;
  readonly result: ReviewUpstreamUpdatesResult;
}) {
  const gt = useGT();
  const days = groupCommitsByDay(result.commits);
  const summary = summarizeCommits(days);

  return (
    <>
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-end justify-between gap-4 p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {project.title}
            </p>
            <h2 className="mt-1 text-2xl leading-tight font-semibold tracking-tight text-foreground">
              {result.count === 0
                ? gt`You're up to date with Scentra main`
                : gt`${plural(
                    { count: result.count },
                    {
                      one: part`${{ count: result.count }} new commit on Scentra main since your last pull`,
                      other: part`${{ count: result.count }} new commits on Scentra main since your last pull`,
                    },
                  )}`}
            </h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {result.fetchedAt ? (
                <span>
                  <T>
                    Fetched <RelativeTime timestamp={result.fetchedAt} />
                  </T>
                </span>
              ) : null}
              <span className="font-mono">
                {/* oxlint-disable-next-line scentracode/no-untranslated-copy -- git ref names and SHAs */}
                {`${result.localRef} ${result.localMainSha?.slice(0, 7) ?? ""} → ${result.remoteName ?? "upstream"}/main ${result.upstreamMainSha?.slice(0, 7) ?? ""}`}
              </span>
            </p>
          </div>
          {result.count > 0 ? (
            <div className="flex items-center gap-3 font-mono text-sm tabular-nums">
              <span className="text-success-foreground">+{summary.insertions}</span>
              <span className="text-destructive-foreground">−{summary.deletions}</span>
            </div>
          ) : null}
        </div>
        {result.fetchError ? (
          <div className="flex items-start gap-2 border-t bg-warning/8 px-5 py-2.5 text-xs text-warning-foreground">
            <WifiOffIcon className="mt-px size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">
              {gt`Couldn't fetch upstream, so this is as of the last fetch: ${{ error: result.fetchError }}`}
            </span>
          </div>
        ) : null}
        <ScentraSyncPanel />
      </section>

      {result.count > 0 ? (
        <ScentraUpdatesHighlights
          summary={summary}
          sampled={result.truncated ? result.commits.length : null}
        />
      ) : null}

      {days.map((day) => (
        <ScentraUpdatesDayGroup key={day.key} day={day} />
      ))}

      {result.truncated ? (
        <p className="text-center text-xs text-muted-foreground">
          {gt`Showing the newest ${{ shown: result.commits.length }} of ${{ count: result.count }} commits.`}
        </p>
      ) : null}
    </>
  );
}

function ScentraUpdatesHighlights({
  summary,
  sampled,
}: {
  readonly summary: ReturnType<typeof summarizeCommits>;
  /** How many of the newest commits the counts cover, when not all were read. */
  readonly sampled: number | null;
}) {
  const gt = useGT();
  const features = summary.features.slice(0, FEATURE_HIGHLIGHT_LIMIT);
  return (
    <section className="rounded-xl border bg-card p-5" aria-label={gt`Highlights`}>
      <div className="flex flex-wrap items-center gap-2">
        <RocketIcon className="size-4 text-success-foreground" aria-hidden />
        <h2 className="me-2 text-sm font-semibold">
          <T>Highlights</T>
        </h2>
        {summary.byType.map(({ type, count }) => (
          <span key={type} className="inline-flex items-center gap-1">
            <CommitTypeChip type={type} />
            <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
          </span>
        ))}
        {sampled === null ? null : (
          <span className="text-xs text-muted-foreground">
            {gt`in the newest ${{ count: sampled }}`}
          </span>
        )}
        {summary.breaking > 0 ? (
          <span className="inline-flex items-center gap-1 text-xs text-destructive-foreground">
            <CircleAlertIcon className="size-3.5" aria-hidden />
            {gt`${plural(
              { count: summary.breaking },
              {
                one: part`${{ count: summary.breaking }} breaking change`,
                other: part`${{ count: summary.breaking }} breaking changes`,
              },
            )}`}
          </span>
        ) : null}
      </div>
      {features.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-1.5">
          {features.map((commit) => (
            <li key={commit.sha} className="flex min-w-0 items-baseline gap-2 text-sm">
              <span className="relative -top-px size-1.5 shrink-0 rounded-full bg-success" />
              <span className="min-w-0 flex-1 truncate">
                {commit.parsed.scope ? (
                  <span className="me-1.5 font-mono text-xs text-muted-foreground">
                    {commit.parsed.scope}
                  </span>
                ) : null}
                {commit.parsed.description}
              </span>
              {commit.pullRequestNumber === null ? null : (
                <a
                  href={pullRequestUrl(commit.pullRequestNumber)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) =>
                    openExternalLink(event, pullRequestUrl(commit.pullRequestNumber ?? 0))
                  }
                  className="shrink-0 font-mono text-xs text-muted-foreground hover:text-foreground"
                >
                  #{commit.pullRequestNumber}
                </a>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          <T>No new features in this batch: fixes and housekeeping only.</T>
        </p>
      )}
    </section>
  );
}

function ScentraUpdatesDayGroup({ day }: { readonly day: ScentraUpdateDay }) {
  const gt = useGT();
  const locale = useLocale();
  const [year, month, date] = day.key.split("-").map(Number);
  const label =
    year && month && date
      ? new Intl.DateTimeFormat(locale, {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        }).format(Date.UTC(year, month - 1, date))
      : day.key;
  return (
    <section className="flex flex-col gap-1">
      <h3 className="flex items-baseline gap-2 px-3 text-xs font-medium text-muted-foreground">
        <span className="text-foreground">{label}</span>
        <span className="tabular-nums">
          {gt`${plural(
            { count: day.commits.length },
            {
              one: part`${{ count: day.commits.length }} commit`,
              other: part`${{ count: day.commits.length }} commits`,
            },
          )}`}
        </span>
      </h3>
      <ul className="flex flex-col divide-y divide-border/60 rounded-xl border bg-card p-1">
        {day.commits.map((commit) => (
          <ScentraUpdateCommitRow key={commit.sha} commit={commit} />
        ))}
      </ul>
    </section>
  );
}
