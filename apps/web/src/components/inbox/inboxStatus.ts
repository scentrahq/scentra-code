import type { ThreadListStatus } from "@scentra/client-runtime/state/thread-status";

import type { CrewStatus } from "../crew/crewModel";

/** What a thread's row says about it: waiting on you, working, stuck, offline, or newly done. */
export type RowTone = "input" | "working" | "failed" | "done" | "offline";

export function rowTone(status: ThreadListStatus, unseenDone: boolean): RowTone | null {
  switch (status) {
    case "approval":
    case "input":
    case "action":
    case "request":
      return "input";
    case "working":
    case "preparing":
      return "working";
    case "failed":
    case "limited":
      return "failed";
    case "connecting":
    case "reconnecting":
    case "offline":
      return "offline";
    default:
      return unseenDone ? "done" : null;
  }
}

export function avatarStatus(tone: RowTone | null): CrewStatus {
  if (tone === "input" || tone === "working" || tone === "failed" || tone === "done") return tone;
  return "idle";
}
