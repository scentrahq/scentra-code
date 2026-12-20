import { Link, useLocation } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ArrowDownToLineIcon, GitCompareArrowsIcon, MessagesSquareIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "../../lib/utils";
import { SIDEBAR_STYLE_KEY, SidebarStyle } from "../inbox/MessagesSidebar";
import { useScentraUnpulledCount } from "../../state/scentraUpdates";
import { useSidebarMobile } from "../ui/sidebar";

/**
 * Scentra Code's workspace views, one row under search: back to the messages inbox, code review
 * across agents, and what has landed on Scentra Code's main since the last pull.
 */
export function SidebarWorkspaceNav() {
  const gt = useGT();
  const pathname = useLocation({ select: (location) => location.pathname });
  const unpulled = useScentraUnpulledCount();
  const [, setSidebarStyle] = useLocalStorage(SIDEBAR_STYLE_KEY, "messages", SidebarStyle);
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };
  return (
    <nav aria-label={gt`Workspace`} className="grid grid-cols-3 gap-1.5 px-2 pt-2 pb-1">
      <button
        type="button"
        onClick={() => setSidebarStyle("messages")}
        className="group/tile relative flex h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-transparent bg-sidebar-control-surface/70 px-1.5 text-2xs font-medium text-sidebar-muted-foreground transition-colors outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&_svg]:size-4 [&_svg]:shrink-0"
      >
        <MessagesSquareIcon />
        <span className="max-w-full truncate">{gt`Messages`}</span>
      </button>
      <WorkspaceTile
        to="/review"
        active={pathname === "/review"}
        icon={<GitCompareArrowsIcon />}
        label={gt`Review`}
        onClick={close}
      />
      <WorkspaceTile
        to="/scentra-updates"
        active={pathname === "/scentra-updates"}
        icon={<ArrowDownToLineIcon />}
        label="Scentra"
        badge={unpulled !== null && unpulled > 0 ? unpulled : null}
        onClick={close}
      />
    </nav>
  );
}

function WorkspaceTile(props: {
  readonly to: "/review" | "/scentra-updates";
  readonly active: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly badge?: number | null;
  readonly onClick: () => void;
}) {
  return (
    <Link
      to={props.to}
      onClick={props.onClick}
      data-active={props.active || undefined}
      className={cn(
        "group/tile relative flex h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1.5 text-2xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&_svg]:size-4 [&_svg]:shrink-0",
        props.active
          ? "border-sidebar-border bg-sidebar-row-active text-sidebar-foreground"
          : "border-transparent bg-sidebar-control-surface/70 text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
      )}
    >
      <span
        className={cn(
          "transition-colors",
          props.active ? "text-primary" : "group-hover/tile:text-sidebar-foreground",
        )}
      >
        {props.icon}
      </span>
      <span className="max-w-full truncate">{props.label}</span>
      {props.badge ? (
        <span className="sc-nav-badge absolute -top-1.5 -right-1 rounded-full px-1.5 text-3xs leading-4 font-semibold tabular-nums">
          {props.badge > 999 ? `${(props.badge / 1000).toFixed(1)}k` : props.badge}
        </span>
      ) : null}
    </Link>
  );
}
