import type { EnvironmentId, ThreadId } from "@scentra/contracts";
import { useGT } from "gt-react";
import { useState } from "react";

import { crewScheduleAction } from "../../state/threadLinks";
import { useAtomCommand } from "../../state/use-atom-command";
import { toastManager } from "../ui/toast";

export interface CrewActions {
  /** Task ids with an action in flight, so their buttons can show progress. */
  readonly pending: ReadonlySet<string>;
  readonly runNow: (taskId: string, title: string) => Promise<boolean>;
  readonly setEnabled: (taskId: string, title: string, enabled: boolean) => Promise<boolean>;
  readonly reschedule: (taskId: string, title: string, schedule: string) => Promise<boolean>;
  /** Starts every given task, one after another, and reports once. */
  readonly rerunAll: (
    tasks: ReadonlyArray<{ readonly taskId: string; readonly title: string }>,
  ) => Promise<number>;
  readonly rerunningAll: boolean;
  /** Texts an agent in the Scentra Code install it runs in; says so in a toast only when it fails. */
  readonly message: (threadId: ThreadId, name: string, text: string) => Promise<boolean>;
}

/**
 * Runs, pauses and reschedules crew tasks in the Scentra Code install the agents run in. Each action
 * reports through a toast and refreshes the crew so the change shows.
 */
export function useCrewActions(
  environmentId: EnvironmentId | null,
  refresh: () => void,
): CrewActions {
  const gt = useGT();
  const send = useAtomCommand(crewScheduleAction, { reportFailure: false });
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const [rerunningAll, setRerunningAll] = useState(false);

  const track = (taskId: string, busy: boolean) =>
    setPending((current) => {
      const next = new Set(current);
      if (busy) next.add(taskId);
      else next.delete(taskId);
      return next;
    });

  const act = async (
    taskId: string,
    input: Parameters<typeof send>[0]["input"],
    done: string,
    failed: string,
  ): Promise<boolean> => {
    if (environmentId === null) return false;
    track(taskId, true);
    const result = await send({ environmentId, input });
    track(taskId, false);
    const ok = result._tag === "Success" && result.value.ok;
    const detail = result._tag === "Success" ? result.value.message : null;
    toastManager.add({
      type: ok ? "success" : "error",
      title: ok ? done : failed,
      ...(ok || !detail ? {} : { description: detail }),
    });
    refresh();
    return ok;
  };

  const rerunAll: CrewActions["rerunAll"] = async (tasks) => {
    if (environmentId === null || tasks.length === 0 || rerunningAll) return 0;
    setRerunningAll(true);
    let started = 0;
    const failed: string[] = [];
    for (const task of tasks) {
      track(task.taskId, true);
      const result = await send({ environmentId, input: { _tag: "run-now", taskId: task.taskId } });
      track(task.taskId, false);
      if (result._tag === "Success" && result.value.ok) started += 1;
      else failed.push(task.title);
    }
    setRerunningAll(false);
    toastManager.add(
      failed.length === 0
        ? { type: "success", title: gt`Started ${{ count: started }} failed tasks again` }
        : {
            type: "error",
            title: gt`Started ${{ count: started }} of ${{ total: tasks.length }} tasks`,
            description: gt`Couldn't start: ${{ names: failed.join(", ") }}`,
          },
    );
    refresh();
    return started;
  };

  const message: CrewActions["message"] = async (threadId, name, text) => {
    if (environmentId === null) return false;
    const result = await send({ environmentId, input: { _tag: "message", threadId, text } });
    const ok = result._tag === "Success" && result.value.ok;
    if (!ok) {
      const detail = result._tag === "Success" ? result.value.message : null;
      toastManager.add({
        type: "error",
        title: gt`Couldn't message ${{ agent: name }}`,
        ...(detail ? { description: detail } : {}),
      });
    }
    refresh();
    return ok;
  };

  return {
    pending,
    message,
    rerunAll,
    rerunningAll,
    runNow: (taskId, title) =>
      act(
        taskId,
        { _tag: "run-now", taskId },
        gt`Started ${{ task: title }}`,
        gt`Couldn't start ${{ task: title }}`,
      ),
    setEnabled: (taskId, title, enabled) =>
      act(
        taskId,
        { _tag: "update", taskId, enabled },
        enabled ? gt`Resumed ${{ task: title }}` : gt`Paused ${{ task: title }}`,
        gt`Couldn't update ${{ task: title }}`,
      ),
    reschedule: (taskId, title, schedule) =>
      act(
        taskId,
        { _tag: "update", taskId, schedule },
        gt`Rescheduled ${{ task: title }}`,
        gt`Couldn't reschedule ${{ task: title }}`,
      ),
  };
}
