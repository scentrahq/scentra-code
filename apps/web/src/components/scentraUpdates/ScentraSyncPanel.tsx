import {
  AuthEnvironmentMaintainScope,
  type EnvironmentId,
  type ScentraSyncPhase,
  type ScentraSyncStatus,
} from "@scentra/contracts";
import { T, part, plural, useGT } from "gt-react";
import { CircleAlertIcon, CircleCheckIcon, FileTextIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { requestConfirmDialog } from "~/confirmDialog";
import { useDeadlinePassed } from "~/hooks/useDeadline";
import { usePrimaryEnvironmentId } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { useEnvironmentScope } from "~/state/session";
import { shellEnvironment } from "~/state/shell";
import { scentraSyncQuery, scentraSyncStart } from "~/state/scentraUpdates";
import { useAtomCommand } from "~/state/use-atom-command";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { RelativeTime } from "../RelativeTime";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";
import { canStartScentraSync, scentraSyncResultDeadline } from "./scentraSync.logic";

function usePhaseLabel() {
  const gt = useGT();
  return (phase: ScentraSyncPhase): string => {
    switch (phase) {
      case "preparing":
        return gt`Getting ready`;
      case "committing":
        return gt`Committing local changes`;
      case "fetching":
        return gt`Fetching Scentra Code`;
      case "merging":
        return gt`Merging Scentra Code`;
      case "resolving":
        return gt`Resolving conflicts with Claude`;
      case "verifying":
        return gt`Type checking the merge`;
      case "applying":
        return gt`Applying the merge`;
      case "installing":
        return gt`Installing dependencies`;
      case "building":
        return gt`Building Scentra Code`;
      case "rolling-back":
        return gt`Rolling back`;
      case "restarting":
        return gt`Restarting Scentra Code`;
      case "done":
        return gt`Merged`;
      case "failed":
        return gt`Merge failed`;
    }
  };
}

/** Scentra Code's own merge of Scentra Code's main: the button, its progress and its last result. */
export function ScentraSyncPanel() {
  const environmentId = usePrimaryEnvironmentId();
  const query = useEnvironmentQuery(
    environmentId === null ? null : scentraSyncQuery({ environmentId, input: {} }),
  );
  const sync = query.data;
  const status = sync?.status ?? null;
  const resultExpired = useDeadlinePassed(scentraSyncResultDeadline(status));
  const [dismissedResult, setDismissedResult] = useState<string | null>(null);

  if (environmentId === null || sync === null || !sync.available) return null;
  const resultKey = status === null ? null : `${status.startedAt}\u0000${status.finishedAt}`;
  const showResult =
    status !== null &&
    scentraSyncResultDeadline(status) !== null &&
    !resultExpired &&
    resultKey !== dismissedResult;

  return (
    <>
      {status?.running ? (
        <ScentraSyncProgress environmentId={environmentId} status={status} logPath={sync.logPath} />
      ) : null}
      {status !== null && showResult ? (
        <ScentraSyncResult
          environmentId={environmentId}
          status={status}
          logPath={sync.logPath}
          onDismiss={() => setDismissedResult(resultKey)}
        />
      ) : null}
      {canStartScentraSync(sync) ? (
        <ScentraSyncStart
          environmentId={environmentId}
          behind={sync.behind}
          branch={sync.branch}
          onStarted={() => {
            setDismissedResult(resultKey);
            query.refresh();
          }}
        />
      ) : null}
    </>
  );
}

function ScentraSyncStart({
  environmentId,
  behind,
  branch,
  onStarted,
}: {
  readonly environmentId: EnvironmentId;
  readonly behind: number;
  readonly branch: string | null;
  readonly onStarted: () => void;
}) {
  const gt = useGT();
  const canMaintain = useEnvironmentScope(environmentId, AuthEnvironmentMaintainScope);
  const start = useAtomCommand(scentraSyncStart, { reportFailure: false });
  const [starting, setStarting] = useState(false);

  const onStart = async () => {
    if (starting) return;
    const confirmed =
      (await requestConfirmDialog(
        gt`${plural(
          { count: behind },
          {
            one: part`Merge ${{ count: behind }} Scentra Code commit into Scentra Code? This commits any uncommitted changes, merges Scentra Code's main (Claude resolves conflicts, keeping Scentra's UI), rebuilds the desktop app and restarts Scentra Code. It can take half an hour. If the merge or build fails, the checkout goes back to how it was before the merge.`,
            other: part`Merge ${{ count: behind }} Scentra Code commits into Scentra Code? This commits any uncommitted changes, merges Scentra Code's main (Claude resolves conflicts, keeping Scentra's UI), rebuilds the desktop app and restarts Scentra Code. It can take half an hour. If the merge or build fails, the checkout goes back to how it was before the merge.`,
          },
        )}`,
        { initialFocus: "confirm" },
      )) ?? false;
    if (!confirmed) return;
    setStarting(true);
    const result = await start({ environmentId, input: {} });
    setStarting(false);
    if (result._tag === "Failure") {
      toastManager.add({ type: "error", title: gt`Couldn't start the merge` });
      return;
    }
    if (!result.value.started) {
      toastManager.add({
        type: "error",
        title: gt`Couldn't start the merge`,
        ...(result.value.reason === null ? {} : { description: result.value.reason }),
      });
    }
    onStarted();
  };

  return (
    <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3">
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">
        {gt`${plural(
          { count: behind },
          {
            one: part`Scentra Code is ${{ count: behind }} commit behind Scentra main.`,
            other: part`Scentra Code is ${{ count: behind }} commits behind Scentra main.`,
          },
        )}`}
        {branch === null ? null : (
          <span className="ms-1.5 font-mono text-foreground">{branch}</span>
        )}
      </p>
      <Button
        size="sm"
        onClick={() => void onStart()}
        disabled={!canMaintain || starting}
        aria-busy={starting}
      >
        {starting ? <Spinner /> : <PullRequestGlyph.merged aria-hidden />}
        <T>Merge into Scentra Code &amp; restart</T>
      </Button>
    </div>
  );
}

function useOpenSyncLog(environmentId: EnvironmentId, logPath: string) {
  const gt = useGT();
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, { reportFailure: false });
  return async () => {
    const result = await openInEditor({
      environmentId,
      input: { cwd: logPath, editor: "file-manager", position: {} },
    });
    if (result._tag !== "Failure") return;
    toastManager.add({
      type: "error",
      title: gt`Couldn't open the sync log`,
      description: logPath,
    });
  };
}

function ScentraSyncProgress({
  environmentId,
  status,
  logPath,
}: {
  readonly environmentId: EnvironmentId;
  readonly status: ScentraSyncStatus;
  readonly logPath: string;
}) {
  const phaseLabel = usePhaseLabel();
  const openLog = useOpenSyncLog(environmentId, logPath);
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t bg-muted/40 px-5 py-3 text-xs"
      aria-live="polite"
    >
      <Spinner size="sm" tone="muted" />
      <span className="font-medium text-foreground">{phaseLabel(status.phase)}</span>
      <span className="min-w-0 flex-1 break-words text-muted-foreground">{status.message}</span>
      {status.startedAt === null ? null : (
        <span className="text-muted-foreground">
          <T>
            Started <RelativeTime timestamp={status.startedAt} />
          </T>
        </span>
      )}
      <Button size="xs" variant="ghost" onClick={() => void openLog()}>
        <FileTextIcon aria-hidden />
        <T>Open log</T>
      </Button>
    </div>
  );
}

function ScentraSyncResult({
  environmentId,
  status,
  logPath,
  onDismiss,
}: {
  readonly environmentId: EnvironmentId;
  readonly status: ScentraSyncStatus;
  readonly logPath: string;
  readonly onDismiss: () => void;
}) {
  const gt = useGT();
  const openLog = useOpenSyncLog(environmentId, logPath);
  const failed = status.phase === "failed";
  const finishedAt = status.finishedAt ?? status.startedAt;
  return (
    <div
      className={
        failed
          ? "flex items-start gap-2 border-t bg-destructive/8 px-5 py-3 text-xs text-destructive-foreground"
          : "flex items-start gap-2 border-t bg-success/8 px-5 py-3 text-xs text-success-foreground"
      }
      role={failed ? "alert" : "status"}
    >
      {failed ? (
        <CircleAlertIcon className="mt-px size-3.5 shrink-0" aria-hidden />
      ) : (
        <CircleCheckIcon className="mt-px size-3.5 shrink-0" aria-hidden />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-medium">
          {failed
            ? gt`The Scentra merge into Scentra Code failed`
            : status.mergedCommits === null
              ? gt`Scentra Code is up to date with Scentra main`
              : gt`${plural(
                  { count: status.mergedCommits },
                  {
                    one: part`Merged ${{ count: status.mergedCommits }} Scentra Code commit into Scentra Code`,
                    other: part`Merged ${{ count: status.mergedCommits }} Scentra Code commits into Scentra Code`,
                  },
                )}`}
          {finishedAt === null ? null : (
            <span className="ms-1.5 font-normal opacity-80">
              <RelativeTime timestamp={finishedAt} />
            </span>
          )}
        </p>
        <p className="break-words opacity-90">
          {failed ? (status.error ?? status.message) : status.message}
        </p>
        {failed && status.conflicts.length > 0 ? (
          <ul className="flex flex-col font-mono opacity-90">
            {status.conflicts.map((path) => (
              <li key={path} className="break-all">
                {path}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Button size="xs" variant="ghost" onClick={() => void openLog()}>
        <FileTextIcon aria-hidden />
        <T>Open log</T>
      </Button>
      <Button size="icon-xs" variant="ghost" onClick={onDismiss} aria-label={gt`Dismiss`}>
        <XIcon aria-hidden />
      </Button>
    </div>
  );
}
