import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@scentra/client-runtime/state/models";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  type ThreadListStatus,
} from "@scentra/client-runtime/state/thread-status";
import { Link, useLocation } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useGT, useLocale, useMessages } from "gt-react";
import {
  ArrowDownToLineIcon,
  BellIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  GitCompareArrowsIcon,
  InboxIcon,
  LoaderCircleIcon,
  PinIcon,
  SearchIcon,
  TriangleAlertIcon,
  UserPlusIcon,
  WifiOffIcon,
} from "lucide-react";
import { useState, type DragEvent, type ReactNode } from "react";

import { isElectron } from "~/env";
import { openCommandPalette } from "../../commandPaletteBus";
import { useHandleNewThread } from "../../hooks/useHandleNewThread";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { cn } from "../../lib/utils";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { useScentraUnpulledCount } from "../../state/scentraUpdates";
import { buildThreadRouteParams } from "../../threadRoutes";
import { CrewAvatar } from "../crew/CrewAvatar";
import type { CrewLook } from "../crew/crewIdentity";
import { chatTime } from "../crew/crewTime";
import { ProjectFavicon } from "../ProjectFavicon";
import { SidebarChromeFooter, SidebarChromeHeader } from "../sidebar/SidebarChrome";
import { ScrollArea } from "../ui/scroll-area";
import { useSidebarMobile } from "../ui/sidebar";
import { useRoster } from "./employeeRoster";
import { useHireEmployee } from "./useHireEmployee";
import { HireDialog, type Hire } from "./HireDialog";
import { openEmployeeProfile } from "./employeeProfileStore";
import { avatarStatus, rowTone, type RowTone } from "./inboxStatus";
import { isInboxThread, resolvePersona, threadPersonas } from "./threadPersonas";

/** Which sidebar the app shows: the messages inbox, or the classic project and thread tree. */
export const SidebarStyle = Schema.Literals(["messages", "classic"]);
export const SIDEBAR_STYLE_KEY = "scentra-code:sidebar-style";
const InboxFilter = Schema.Literals(["all", "needs"]);
const InboxProject = Schema.NullOr(Schema.String);
/**
 * How you arranged the inbox: collapsed project sections, employees you dragged into another
 * project's section, and the order you dragged them into. Kept on this device.
 */
const InboxLayout = Schema.Struct({
  collapsed: Schema.Array(Schema.String),
  assign: Schema.Record(Schema.String, Schema.String),
  order: Schema.Record(Schema.String, Schema.Array(Schema.String)),
});
type InboxLayout = typeof InboxLayout.Type;
const EMPTY_LAYOUT: InboxLayout = { collapsed: [], assign: {}, order: {} };
const DRAG_TYPE = "application/x-scentra-employee";

interface DropHint {
  readonly section: string;
  /** The row the dragged employee lands above; null for the end of the section. */
  readonly before: string | null;
}

interface InboxRow {
  readonly thread: EnvironmentThreadShell;
  readonly key: string;
  readonly name: string;
  readonly role: string;
  /** Its position: "Outreach Specialist". */
  readonly jobTitle: string;
  readonly look: CrewLook;
  /** The project it belongs to. */
  readonly home: string;
  readonly tone: RowTone | null;
  readonly status: ThreadListStatus;
  readonly unread: boolean;
  readonly needsYou: boolean;
  readonly activityAt: string;
}

const projectKey = (project: Pick<EnvironmentProject, "environmentId" | "id">) =>
  `${project.environmentId}:${project.id}`;

/** When the thread last did something you'd see: its latest run, else your latest message. */
function activityAt(thread: EnvironmentThreadShell): string {
  return (
    thread.latestRun?.completedAt ??
    thread.latestRun?.startedAt ??
    thread.latestRun?.requestedAt ??
    thread.latestUserMessageAt ??
    thread.createdAt
  );
}

/**
 * Scentra Code's sidebar as a messaging app: every thread you started is a person with a name
 * and a pixel avatar, newest conversation first, with what it needs from you under its name.
 * Wide, it splits into a nav column (filters, projects, workspace) and the chat list.
 */
export function MessagesSidebar(props: { readonly onUseClassic: () => void }) {
  const gt = useGT();
  const now = Date.parse(`${useNowMinute()}Z`);
  const shells = useVisibleThreadShells();
  const projects = useProjects().filter((project) => project.isScratch !== true);
  const newThread = useHandleNewThread();
  const hireEmployee = useHireEmployee();
  const [filter, setFilter] = useLocalStorage("scentra-code:inbox-filter", "all", InboxFilter);
  const [projectFilter, setProjectFilter] = useLocalStorage(
    "scentra-code:inbox-project",
    null,
    InboxProject,
  );

  const [roster] = useRoster();
  const [layout, setLayout] = useLocalStorage(
    "scentra-code:inbox-layout",
    EMPTY_LAYOUT,
    InboxLayout,
  );
  const [hireOpen, setHireOpen] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<DropHint | null>(null);
  const { isMobile, setOpenMobile } = useSidebarMobile();

  const threads = shells.filter(isInboxThread);
  const personas = threadPersonas(threads);
  const rows: InboxRow[] = threads.map((thread) => {
    const status = resolveThreadListRowStatus(thread);
    const unseenDone = hasUnseenCompletion(thread);
    const tone = rowTone(status, unseenDone);
    const persona = resolvePersona(
      { environmentId: thread.environmentId, threadId: thread.id },
      thread.title,
      personas,
      roster,
    );
    return {
      thread,
      key: `${thread.environmentId}:${thread.id}`,
      name: persona.name,
      role: persona.role,
      jobTitle: persona.jobTitle,
      look: persona,
      home: `${thread.environmentId}:${thread.projectId}`,
      tone,
      status,
      unread: unseenDone,
      needsYou: tone === "input" || tone === "failed" || unseenDone,
      activityAt: activityAt(thread),
    };
  });
  const projectKeys = new Set(projects.map(projectKey));
  // An employee you dragged into another project's section stays there; its thread doesn't move.
  const sectionOf = (row: InboxRow) => {
    const assigned = layout.assign[row.key];
    return assigned !== undefined && projectKeys.has(assigned) ? assigned : row.home;
  };
  const inProject = (row: InboxRow) => projectFilter === null || sectionOf(row) === projectFilter;
  const scoped = rows.filter(inProject);
  const needsCount = scoped.filter((row) => row.needsYou).length;
  const shown = (filter === "needs" ? scoped.filter((row) => row.needsYou) : scoped).toSorted(
    (a, b) =>
      Number(b.thread.pinnedAt !== null) - Number(a.thread.pinnedAt !== null) ||
      b.activityAt.localeCompare(a.activityAt),
  );
  const routeRef = newThread.routeThreadRef;
  const selectedKey = routeRef ? `${routeRef.environmentId}:${routeRef.threadId}` : null;
  const projectCounts = new Map<string, number>();
  for (const row of rows) {
    const key = sectionOf(row);
    projectCounts.set(key, (projectCounts.get(key) ?? 0) + 1);
  }
  const listedProjects = projects.filter((project) => projectCounts.has(projectKey(project)));
  const activeProject =
    projectFilter === null
      ? null
      : (projects.find((project) => projectKey(project) === projectFilter) ?? null);

  // Sections: one per project, in the projects' own order, each sorted the way you dragged it.
  const sections = listedProjects
    .filter((project) => projectFilter === null || projectKey(project) === projectFilter)
    .map((project) => {
      const key = projectKey(project);
      const rank = new Map((layout.order[key] ?? []).map((rowKey, index) => [rowKey, index]));
      const members = shown
        .filter((row) => sectionOf(row) === key)
        .toSorted((a, b) => {
          const ra = rank.get(a.key);
          const rb = rank.get(b.key);
          if (ra === undefined && rb === undefined) return 0;
          if (ra === undefined) return -1;
          if (rb === undefined) return 1;
          return ra - rb;
        });
      return { key, project, members, collapsed: layout.collapsed.includes(key) };
    })
    .filter((section) => section.members.length > 0 || dragging !== null);

  const toggleSection = (key: string) =>
    setLayout((current) => ({
      ...current,
      collapsed: current.collapsed.includes(key)
        ? current.collapsed.filter((candidate) => candidate !== key)
        : [...current.collapsed, key],
    }));

  const moveEmployee = (rowKey: string, hint: DropHint) => {
    const row = rows.find((candidate) => candidate.key === rowKey);
    if (row === undefined) return;
    const target = sections.find((section) => section.key === hint.section);
    const keys = (target?.members ?? [])
      .map((member) => member.key)
      .filter((key) => key !== rowKey);
    const at = hint.before === null ? -1 : keys.indexOf(hint.before);
    keys.splice(at === -1 ? keys.length : at, 0, rowKey);
    setLayout((current) => {
      const assign = { ...current.assign };
      if (hint.section === row.home) delete assign[rowKey];
      else assign[rowKey] = hint.section;
      const order: Record<string, ReadonlyArray<string>> = {};
      for (const [section, list] of Object.entries(current.order)) {
        order[section] = list.filter((key) => key !== rowKey);
      }
      order[hint.section] = keys;
      return { ...current, assign, order };
    });
  };

  const dragOver = (event: DragEvent, hint: DropHint) => {
    if (dragging === null) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    if (dropHint?.section !== hint.section || dropHint.before !== hint.before) setDropHint(hint);
  };
  const drop = (event: DragEvent, hint: DropHint) => {
    const rowKey = event.dataTransfer.getData(DRAG_TYPE) || dragging;
    event.preventDefault();
    event.stopPropagation();
    setDragging(null);
    setDropHint(null);
    if (rowKey) moveEmployee(rowKey, hint);
  };

  const hire = async (input: Hire): Promise<boolean> => {
    const hired = await hireEmployee(input);
    if (hired && isMobile) setOpenMobile(false);
    return hired;
  };
  const defaultProjectKey = activeProject
    ? projectKey(activeProject)
    : newThread.defaultProjectRef
      ? `${newThread.defaultProjectRef.environmentId}:${newThread.defaultProjectRef.projectId}`
      : null;

  return (
    <div className="@container flex h-full min-h-0 flex-col">
      <SidebarChromeHeader isElectron={isElectron} />
      <div className="flex min-h-0 flex-1 gap-2 px-2 pb-1 @[34rem]:grid @[34rem]:grid-cols-[12rem_minmax(0,1fr)]">
        <nav
          aria-label={gt`Inbox`}
          className="sc-inbox-panel hidden min-h-0 flex-col gap-4 overflow-y-auto rounded-3xl border p-2.5 @[34rem]:flex"
        >
          <button
            type="button"
            onClick={() => openCommandPalette()}
            className="sc-inbox-search flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-muted-foreground"
          >
            <SearchIcon className="size-3.5" />
            {gt`Search`}
          </button>
          <div className="flex flex-col gap-0.5">
            <NavItem
              active={filter === "needs"}
              icon={<BellIcon />}
              label={gt`Needs you`}
              count={needsCount}
              onClick={() => setFilter("needs")}
            />
            <NavItem
              active={filter === "all"}
              icon={<InboxIcon />}
              label={gt`All chats`}
              count={scoped.length}
              onClick={() => setFilter("all")}
            />
          </div>
          {listedProjects.length > 1 ? (
            <div className="flex flex-col gap-0.5">
              <span className="px-2.5 pb-1 text-2xs font-medium text-muted-foreground">
                {gt`Projects`}
              </span>
              <NavItem
                active={projectFilter === null}
                icon={<span className="sc-inbox-dot size-2 rounded-full" />}
                label={gt`Everything`}
                count={rows.length}
                onClick={() => setProjectFilter(null)}
              />
              {listedProjects.map((project) => (
                <NavItem
                  key={projectKey(project)}
                  active={projectFilter === projectKey(project)}
                  icon={<ProjectFavicon project={project} className="size-4" />}
                  label={project.title}
                  count={projectCounts.get(projectKey(project)) ?? 0}
                  onClick={() => setProjectFilter(projectKey(project))}
                />
              ))}
            </div>
          ) : null}
          <WorkspaceLinks />
          <button
            type="button"
            onClick={props.onUseClassic}
            className="mt-auto px-2.5 text-start text-2xs text-muted-foreground hover:text-foreground"
          >
            {gt`Switch to the classic thread list`}
          </button>
        </nav>

        <section
          aria-label={gt`Chats`}
          className="sc-inbox-panel flex min-h-0 min-w-0 flex-1 flex-col rounded-3xl border"
        >
          <div className="flex items-center gap-1 px-3 pt-3 pb-1.5">
            <h2 className="sc-chat-display min-w-0 flex-1 truncate text-base">
              {activeProject ? activeProject.title : gt`Messages`}
            </h2>
            <IconButton label={gt`Search`} onClick={() => openCommandPalette()}>
              <SearchIcon />
            </IconButton>
            <button
              type="button"
              onClick={() => setHireOpen(true)}
              className="sc-hire-button inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold [&_svg]:size-3.5"
            >
              <UserPlusIcon />
              {gt`Hire`}
            </button>
          </div>
          <div className="flex items-center gap-1 px-3 pb-2 @[34rem]:hidden">
            <FilterPill active={filter === "needs"} onClick={() => setFilter("needs")}>
              {gt`Needs you`} <span className="tabular-nums opacity-70">{needsCount}</span>
            </FilterPill>
            <FilterPill active={filter === "all"} onClick={() => setFilter("all")}>
              {gt`All`} <span className="tabular-nums opacity-70">{scoped.length}</span>
            </FilterPill>
            {projectFilter !== null ? (
              <FilterPill active={false} onClick={() => setProjectFilter(null)}>
                {gt`All projects`}
              </FilterPill>
            ) : null}
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col gap-1 px-1.5 pb-2">
              {sections.length === 0 ? (
                <p className="px-3 py-10 text-center text-xs text-muted-foreground">
                  {filter === "needs" ? gt`Nothing needs you right now.` : gt`No one hired yet.`}
                </p>
              ) : (
                sections.map((section) => (
                  <section
                    key={section.key}
                    aria-label={section.project.title}
                    data-drop-target={
                      dropHint?.section === section.key && dropHint.before === null ? "" : undefined
                    }
                    onDragOver={(event) => dragOver(event, { section: section.key, before: null })}
                    onDrop={(event) => drop(event, { section: section.key, before: null })}
                    className="sc-inbox-section flex flex-col rounded-2xl"
                  >
                    <button
                      type="button"
                      aria-expanded={!section.collapsed}
                      onClick={() => toggleSection(section.key)}
                      className="sc-inbox-section-head flex items-center gap-2 rounded-xl px-2 py-1.5 text-start"
                    >
                      <ProjectFavicon project={section.project} className="size-4" />
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                        {section.project.title}
                      </span>
                      <span className="text-2xs text-muted-foreground tabular-nums">
                        {section.members.length}
                      </span>
                      <ChevronDownIcon
                        className={cn(
                          "size-3.5 text-muted-foreground transition-transform",
                          section.collapsed && "-rotate-90",
                        )}
                      />
                    </button>
                    {section.collapsed ? null : (
                      <ul className="flex flex-col gap-0.5">
                        {section.members.map((row) => (
                          <li
                            key={row.key}
                            draggable
                            data-dragging={dragging === row.key || undefined}
                            data-drop-before={
                              dropHint?.section === section.key && dropHint.before === row.key
                                ? ""
                                : undefined
                            }
                            onDragStart={(event) => {
                              event.dataTransfer.setData(DRAG_TYPE, row.key);
                              event.dataTransfer.effectAllowed = "move";
                              setDragging(row.key);
                            }}
                            onDragEnd={() => {
                              setDragging(null);
                              setDropHint(null);
                            }}
                            onDragOver={(event) => {
                              const box = event.currentTarget.getBoundingClientRect();
                              const below = event.clientY > box.top + box.height / 2;
                              const index = section.members.indexOf(row);
                              const next = below ? section.members[index + 1] : row;
                              dragOver(event, { section: section.key, before: next?.key ?? null });
                            }}
                            onDrop={(event) => {
                              const box = event.currentTarget.getBoundingClientRect();
                              const below = event.clientY > box.top + box.height / 2;
                              const index = section.members.indexOf(row);
                              const next = below ? section.members[index + 1] : row;
                              drop(event, { section: section.key, before: next?.key ?? null });
                            }}
                            className="sc-inbox-member"
                          >
                            <InboxRowLink row={row} now={now} selected={row.key === selectedKey} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))
              )}
            </div>
          </ScrollArea>
        </section>
      </div>
      <SidebarChromeFooter isElectron={isElectron} />
      <HireDialog
        open={hireOpen}
        onOpenChange={setHireOpen}
        projects={projects}
        defaultProjectKey={defaultProjectKey}
        onHire={hire}
      />
    </div>
  );
}

function NavItem(props: {
  readonly active: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly count: number;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-active={props.active || undefined}
      onClick={props.onClick}
      className="sc-inbox-nav flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-1.5 text-start text-xs font-medium [&_svg]:size-4 [&_svg]:shrink-0"
    >
      <span className="flex size-4 shrink-0 items-center justify-center">{props.icon}</span>
      <span className="min-w-0 flex-1 truncate">{props.label}</span>
      {props.count > 0 ? (
        <span className="text-2xs tabular-nums opacity-60">{props.count}</span>
      ) : null}
    </button>
  );
}

function WorkspaceLinks() {
  const gt = useGT();
  const pathname = useLocation({ select: (location) => location.pathname });
  const unpulled = useScentraUnpulledCount();
  return (
    <div className="flex flex-col gap-0.5">
      <span className="px-2.5 pb-1 text-2xs font-medium text-muted-foreground">
        {gt`Workspace`}
      </span>
      <Link
        to="/review"
        data-active={pathname === "/review" || undefined}
        className="sc-inbox-nav flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium [&_svg]:size-4"
      >
        <GitCompareArrowsIcon />
        {gt`Review`}
      </Link>
      <Link
        to="/scentra-updates"
        data-active={pathname === "/scentra-updates" || undefined}
        className="sc-inbox-nav flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium [&_svg]:size-4"
      >
        <ArrowDownToLineIcon />
        <span className="flex-1">{gt`Scentra updates`}</span>
        {unpulled !== null && unpulled > 0 ? (
          <span className="text-2xs tabular-nums opacity-60">{unpulled}</span>
        ) : null}
      </Link>
    </div>
  );
}

function IconButton(props: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      className="sc-inbox-icon inline-flex size-8 items-center justify-center rounded-xl [&_svg]:size-4"
    >
      {props.children}
    </button>
  );
}

function FilterPill(props: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-active={props.active || undefined}
      onClick={props.onClick}
      className="sc-chat-filter inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"
    >
      {props.children}
    </button>
  );
}

function InboxRowLink(props: {
  readonly row: InboxRow;
  readonly now: number;
  readonly selected: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { row } = props;
  const status =
    row.tone === "input" ? (
      <RowStatus tone="input" icon={<CircleHelpIcon />}>
        {row.status === "approval" ? gt`Needs your OK` : gt`Needs your answer`}
      </RowStatus>
    ) : row.tone === "working" ? (
      <RowStatus tone="working" icon={<LoaderCircleIcon className="animate-spin" />}>
        {gt`Working on it`}
      </RowStatus>
    ) : row.tone === "failed" ? (
      <RowStatus tone="failed" icon={<TriangleAlertIcon />}>
        {row.status === "limited" ? gt`Hit a usage limit` : gt`Hit a problem`}
      </RowStatus>
    ) : row.tone === "done" ? (
      <RowStatus tone="done" icon={<CircleCheckIcon />}>
        {gt`Done`}
      </RowStatus>
    ) : row.tone === "offline" ? (
      <RowStatus tone="offline" icon={<WifiOffIcon />}>
        {gt`Offline`}
      </RowStatus>
    ) : null;
  return (
    <div
      data-selected={props.selected || undefined}
      className="sc-chat-row flex w-full items-center gap-3 rounded-2xl px-2 py-2"
    >
      <button
        type="button"
        aria-label={gt`Open ${{ name: row.name }}'s profile`}
        draggable={false}
        onClick={() =>
          openEmployeeProfile({ environmentId: row.thread.environmentId, threadId: row.thread.id })
        }
        className="sc-profile-trigger shrink-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <CrewAvatar
          member={{ title: row.thread.title, status: avatarStatus(row.tone) }}
          look={row.look}
          className="size-10"
        />
      </button>
      <Link
        to="/$environmentId/$threadId"
        params={buildThreadRouteParams({
          environmentId: row.thread.environmentId,
          threadId: row.thread.id,
        })}
        draggable={false}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
        }}
        className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg text-start outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span
            className={cn(
              "shrink-0 text-sm tracking-tight",
              row.unread ? "font-bold" : "font-semibold",
            )}
          >
            {row.name}
          </span>
          {row.jobTitle ? (
            <span className="min-w-0 truncate text-2xs text-muted-foreground">
              {m(row.jobTitle)}
            </span>
          ) : null}
          {row.thread.pinnedAt !== null ? (
            <PinIcon aria-label={gt`Pinned`} className="size-3 shrink-0 text-muted-foreground" />
          ) : null}
          <span className="min-w-0 flex-1" />
          <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
            {chatTime(row.activityAt, props.now, locale)}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs">
          {row.unread ? <span className="sc-chat-unread size-2 shrink-0 rounded-full" /> : null}
          {status}
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              row.unread ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {row.role}
          </span>
        </span>
      </Link>
    </div>
  );
}

function RowStatus(props: {
  readonly tone: RowTone;
  readonly icon: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <span
      data-crew-status={props.tone === "offline" ? "idle" : props.tone}
      className="sc-chat-status inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-px text-2xs font-semibold [&_svg]:size-3"
    >
      {props.icon}
      {props.children}
    </span>
  );
}
