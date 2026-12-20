import { useAtomValue } from "@effect/atom-react";
import {
  scopeProjectRef,
  scopeThreadRef,
  scopedThreadKey,
} from "@scentra/client-runtime/environment";
import type { EnvironmentThreadShell } from "@scentra/client-runtime/state/shell";
import {
  EnvironmentId,
  ThreadId,
  type ScopedProjectRef,
  type ScopedThreadRef,
} from "@scentra/contracts";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Atom } from "effect/reactivity";
import { T, useGT } from "gt-react";
import {
  ArrowUpRightIcon,
  FolderGit2Icon,
  GitBranchIcon,
  SearchXIcon,
  UsersIcon,
} from "lucide-react";
import { lazy, Suspense } from "react";

import { isElectron } from "~/env";
import { selectThreadDiffPanelSelection, useDiffPanelStore } from "../../diffPanelStore";
import { useSidebarProjectGroups } from "../../hooks/useSidebarProjectGroups";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useAllEnvironmentProjectSnapshotsReady, useThreadShell } from "../../state/entities";
import { useEnvironmentQuery } from "../../state/query";
import { environmentThreadShells } from "../../state/threads";
import { buildThreadRouteParams } from "../../threadRoutes";
import { DiffStatLabel } from "../chat/DiffStatLabel";
import { DiffPanelLoadingState } from "../DiffPanelShell";
import { PageEmptyState } from "../PageEmptyState";
import { ProjectFavicon } from "../ProjectFavicon";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SidebarInset } from "../ui/sidebar";
import { Skeleton } from "../ui/skeleton";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
  WorkspaceBreadcrumbText,
} from "../WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import {
  ReviewAgentList,
  ReviewFileCount,
  ReviewRelativeTime,
  ReviewStatusDot,
} from "./ReviewAgentList";
import { ReviewOverview } from "./ReviewOverview";
import { reviewProjectLink, reviewThreadLink } from "./reviewSearch";
import {
  threadChangeStats,
  threadCheckpointsAtom,
  type ReviewFileChange,
  type ThreadChangeStats,
} from "./reviewStats";
import { reviewableThreads, threadActivityTimestamp } from "./reviewThreads";

const DiffPanel = lazy(() => import("../DiffPanel"));

const NO_THREADS_ATOM = Atom.make<ReadonlyArray<EnvironmentThreadShell>>(Object.freeze([])).pipe(
  Atom.withLabel("review:no-threads"),
);

function groupHasProject(group: SidebarProjectSnapshot, environmentId: string, projectId: string) {
  return group.memberProjectRefs.some(
    (ref) => ref.environmentId === environmentId && ref.projectId === projectId,
  );
}

function groupProjectRef(group: SidebarProjectSnapshot): ScopedProjectRef {
  return group.memberProjectRefs[0] ?? scopeProjectRef(group.environmentId, group.id);
}

function ReviewProjectPicker(props: {
  groups: ReadonlyArray<SidebarProjectSnapshot>;
  selected: SidebarProjectSnapshot;
  onSelect: (group: SidebarProjectSnapshot) => void;
}) {
  const gt = useGT();
  return (
    <Select
      value={props.selected.projectKey}
      onValueChange={(value) => {
        const group = props.groups.find((candidate) => candidate.projectKey === value);
        if (group) props.onSelect(group);
      }}
    >
      <SelectTrigger aria-label={gt`Project`}>
        <SelectValue>
          <span className="flex min-w-0 items-center gap-2">
            <ProjectFavicon project={props.selected} className="size-4 shrink-0" />
            <span className="truncate font-medium">{props.selected.displayName}</span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {props.groups.map((group) => (
          <SelectItem key={group.projectKey} value={group.projectKey}>
            <span className="flex min-w-0 items-center gap-2">
              <ProjectFavicon project={group} className="size-4 shrink-0" defer />
              <span className="truncate">{group.displayName}</span>
            </span>
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

function ReviewAgentSummary(props: { thread: EnvironmentThreadShell; threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const query = useEnvironmentQuery(threadCheckpointsAtom(props.threadRef));
  const stats = query.data === null ? null : threadChangeStats(query.data);
  const { thread } = props;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <ReviewStatusDot thread={thread} />
        <h2 className="min-w-0 truncate text-sm font-semibold text-foreground">
          {thread.title || gt`Untitled agent`}
        </h2>
        <ReviewRelativeTime timestamp={threadActivityTimestamp(thread)} />
      </div>
      <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
        {thread.branch ? (
          <span className="flex min-w-0 max-w-56 items-center gap-1">
            <GitBranchIcon aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate font-mono">{thread.branch}</span>
          </span>
        ) : null}
        {stats === null ? (
          query.error === null ? (
            <Skeleton shape="pill" className="h-3.5 w-24" />
          ) : null
        ) : stats.changedTurns === 0 ? (
          <span>
            <T>No file changes</T>
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <ReviewFileCount count={stats.files.length} partial={stats.partial} />
            <DiffStatLabel
              additions={stats.additions}
              deletions={stats.deletions}
              layout="inline"
            />
          </span>
        )}
        {stats !== null && stats.othersFiles > 0 ? (
          <span className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs">
            <UsersIcon aria-hidden className="size-3" />
            {gt`${{ count: stats.othersFiles }} other-agent files left out`}
          </span>
        ) : null}
        <Button
          size="xs"
          variant="outline"
          render={
            <Link to="/$environmentId/$threadId" params={buildThreadRouteParams(props.threadRef)} />
          }
        >
          <T>Open thread</T>
          <ArrowUpRightIcon aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function ReviewAgentPane(props: { threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const thread = useThreadShell(props.threadRef);
  if (thread === null) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <PageEmptyState
          icon={<SearchXIcon />}
          title={<T>Agent not found</T>}
          description={
            <T>This thread was archived, deleted, or its environment is not connected.</T>
          }
        />
      </div>
    );
  }
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ReviewAgentSummary thread={thread} threadRef={props.threadRef} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Suspense fallback={<DiffPanelLoadingState label={gt`Loading the diff…`} />}>
          <DiffPanel
            key={scopedThreadKey(props.threadRef)}
            mode="embedded"
            threadRef={props.threadRef}
            composerDraftTarget={props.threadRef}
            workspaceMutationId={null}
            visible
          />
        </Suspense>
      </div>
    </div>
  );
}

function ReviewSidebarSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-3">
      {[0, 1, 2, 3, 4].map((index) => (
        <div key={index} className="flex flex-col gap-1.5 px-2.5 py-2">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export function ReviewPage() {
  const gt = useGT();
  const search = useSearch({ from: "/_chat/review" });
  const navigate = useNavigate();
  const projectsReady = useAllEnvironmentProjectSnapshotsReady();
  const groups = useSidebarProjectGroups().filter((group) => !group.archived);

  const threadEnvironmentId = search.threadEnvironmentId ?? search.environmentId;
  const threadRef =
    search.threadId !== undefined && threadEnvironmentId !== undefined
      ? scopeThreadRef(EnvironmentId.make(threadEnvironmentId), ThreadId.make(search.threadId))
      : null;
  const selectedShell = useThreadShell(threadRef);

  const group =
    (search.environmentId !== undefined && search.projectId !== undefined
      ? groups.find((candidate) =>
          groupHasProject(candidate, search.environmentId!, search.projectId!),
        )
      : undefined) ??
    (selectedShell === null
      ? undefined
      : groups.find((candidate) =>
          groupHasProject(candidate, selectedShell.environmentId, selectedShell.projectId),
        )) ??
    groups[0] ??
    null;
  const projectRef = group === null ? null : groupProjectRef(group);
  const projectThreads = useAtomValue(
    group === null
      ? NO_THREADS_ATOM
      : environmentThreadShells.threadShellsForProjectRefsAtom(group.memberProjectRefs),
  );
  const threads = reviewableThreads(projectThreads);
  const selectedThreadKey = threadRef === null ? null : scopedThreadKey(threadRef);

  const selectProject = (next: SidebarProjectSnapshot) => {
    void navigate(reviewProjectLink(groupProjectRef(next)));
  };
  const selectOverview = () => {
    if (projectRef !== null) void navigate(reviewProjectLink(projectRef));
  };
  const selectThread = (ref: ScopedThreadRef, stats: ThreadChangeStats | null) => {
    // Open on the agent's newest change unless this thread's diff already shows a turn.
    const store = useDiffPanelStore.getState();
    if (
      stats?.latestChangedRunId != null &&
      selectThreadDiffPanelSelection(store, ref).kind !== "turn"
    ) {
      store.selectTurn(ref, stats.latestChangedRunId);
    }
    void navigate(reviewThreadLink(ref, projectRef));
  };
  const openFile = (ref: ScopedThreadRef, change: ReviewFileChange) => {
    useDiffPanelStore.getState().selectTurn(ref, change.lastRunId, change.path);
    void navigate(reviewThreadLink(ref, projectRef));
  };

  const noProjects = projectsReady && groups.length === 0;

  return (
    <SidebarInset
      {...workspaceAreaProps("review", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel={gt`Code review breadcrumb`} className="min-w-0 flex-1">
            <WorkspaceBreadcrumbItem current={group === null}>
              {group === null ? (
                <h1 className="truncate">
                  <T>Code review</T>
                </h1>
              ) : (
                <button
                  type="button"
                  onClick={selectOverview}
                  className="inline-flex min-w-0 max-w-full cursor-pointer items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <WorkspaceBreadcrumbText>
                    <h1>
                      <T>Code review</T>
                    </h1>
                  </WorkspaceBreadcrumbText>
                </button>
              )}
            </WorkspaceBreadcrumbItem>
            {group !== null ? (
              <>
                <WorkspaceBreadcrumbSeparator />
                <WorkspaceBreadcrumbItem
                  current={selectedShell === null}
                  className="min-w-10 shrink"
                >
                  <WorkspaceBreadcrumbText>{group.displayName}</WorkspaceBreadcrumbText>
                </WorkspaceBreadcrumbItem>
              </>
            ) : null}
            {selectedShell !== null ? (
              <>
                <WorkspaceBreadcrumbSeparator />
                <WorkspaceBreadcrumbItem current className="min-w-10 shrink">
                  <WorkspaceBreadcrumbText>
                    {selectedShell.title || gt`Untitled agent`}
                  </WorkspaceBreadcrumbText>
                </WorkspaceBreadcrumbItem>
              </>
            ) : null}
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>

        {noProjects ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <PageEmptyState
              icon={<FolderGit2Icon />}
              title={<T>No projects yet</T>}
              description={<T>Add a project and run agents in it to review their changes here.</T>}
            />
          </div>
        ) : (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
            <aside className="flex max-h-80 min-h-0 w-full shrink-0 flex-col border-b bg-sidebar/40 md:max-h-none md:w-80 md:border-e md:border-b-0">
              <div className="flex flex-col gap-2 border-b p-3">
                <span className="px-0.5 text-xs font-medium text-muted-foreground">
                  <T>Project</T>
                </span>
                {group === null ? (
                  <Skeleton shape="card" className="h-8 w-full" />
                ) : (
                  <ReviewProjectPicker groups={groups} selected={group} onSelect={selectProject} />
                )}
              </div>
              <ScrollArea className="min-h-0 flex-1" scrollFade>
                {group === null ? (
                  <ReviewSidebarSkeleton />
                ) : (
                  <ReviewAgentList
                    threads={threads}
                    selectedThreadKey={selectedThreadKey}
                    onSelectOverview={selectOverview}
                    onSelectThread={selectThread}
                  />
                )}
              </ScrollArea>
            </aside>
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              {threadRef !== null ? (
                <ReviewAgentPane threadRef={threadRef} />
              ) : group === null ? (
                <div className="flex flex-1 items-center justify-center">
                  <DiffPanelLoadingState label={gt`Loading projects…`} />
                </div>
              ) : (
                <ScrollArea className="min-h-0 flex-1" observeContent>
                  <ReviewOverview
                    threads={threads}
                    projectName={group.displayName}
                    onOpenFile={openFile}
                  />
                </ScrollArea>
              )}
            </main>
          </div>
        )}
      </div>
    </SidebarInset>
  );
}
