import { useGT } from "gt-react";
import { ChevronDownIcon, ExternalLinkIcon, GitCommitHorizontalIcon } from "lucide-react";
import { useState, type MouseEvent } from "react";

import { usePrimarySettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import { formatShortTimestamp } from "../../timestampFormat";
import { Badge } from "../ui/badge";
import { commitTypeTone, pullRequestUrl, type ScentraUpdateCommit } from "./scentraUpdates.logic";

/** Opens GitHub in the system browser, the way other external links in the app do. */
export function openExternalLink(event: MouseEvent<HTMLAnchorElement>, url: string) {
  const api = readLocalApi();
  if (!api) return;
  event.preventDefault();
  void api.shell.openExternal(url).catch(() => undefined);
}

export function CommitTypeChip({
  type,
  scope,
  breaking,
}: {
  readonly type: string | null;
  readonly scope?: string | null;
  readonly breaking?: boolean;
}) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 overflow-hidden">
      <Badge size="sm" variant={breaking ? "error" : commitTypeTone(type)}>
        {type ?? "commit"}
        {breaking ? "!" : null}
      </Badge>
      {scope ? (
        <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{scope}</span>
      ) : null}
    </span>
  );
}

export function ScentraUpdateCommitRow({ commit }: { readonly commit: ScentraUpdateCommit }) {
  const gt = useGT();
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const [expanded, setExpanded] = useState(false);
  const hasBody = commit.body.trim().length > 0;
  const { parsed } = commit;

  return (
    <li className="group/commit rounded-lg px-3 py-2.5 transition-colors hover:bg-accent/60">
      <div className="flex items-start gap-3">
        <div className="flex w-32 shrink-0 justify-start overflow-hidden pt-px">
          <CommitTypeChip type={parsed.type} scope={parsed.scope} breaking={parsed.breaking} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-sm leading-5 font-medium text-foreground">
              {parsed.description}
            </p>
            {commit.pullRequestNumber === null ? null : (
              <a
                href={pullRequestUrl(commit.pullRequestNumber)}
                target="_blank"
                rel="noreferrer"
                onClick={(event) =>
                  openExternalLink(event, pullRequestUrl(commit.pullRequestNumber ?? 0))
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                aria-label={gt`Open pull request #${{ number: commit.pullRequestNumber }} on GitHub`}
              >
                #{commit.pullRequestNumber}
                <ExternalLinkIcon className="size-3" aria-hidden />
              </a>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            <span className="truncate">{commit.authorName}</span>
            <span aria-hidden>·</span>
            <time dateTime={commit.committedAt}>
              {formatShortTimestamp(commit.committedAt, timestampFormat)}
            </time>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1 font-mono">
              <GitCommitHorizontalIcon className="size-3" aria-hidden />
              {commit.shortSha}
            </span>
            {commit.filesChanged > 0 ? (
              <>
                <span aria-hidden>·</span>
                <span className="font-mono tabular-nums">
                  <span className="text-success-foreground">+{commit.insertions}</span>{" "}
                  <span className="text-destructive-foreground">−{commit.deletions}</span>
                </span>
              </>
            ) : null}
            {hasBody ? (
              <button
                type="button"
                onClick={() => setExpanded((open) => !open)}
                aria-expanded={expanded}
                className="ms-auto inline-flex items-center gap-1 rounded-sm px-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                {expanded ? gt`Hide details` : gt`Details`}
                <ChevronDownIcon
                  className={cn("size-3 transition-transform", expanded && "rotate-180")}
                  aria-hidden
                />
              </button>
            ) : null}
          </div>
          {hasBody && expanded ? (
            <pre className="mt-2 overflow-x-auto rounded-md border bg-muted/40 px-3 py-2 font-mono text-xs leading-5 whitespace-pre-wrap text-muted-foreground">
              {commit.body}
            </pre>
          ) : null}
        </div>
      </div>
    </li>
  );
}
