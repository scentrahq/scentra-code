import { useGT } from "gt-react";
import type { ReactNode } from "react";

import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { CrewAvatar } from "../crew/CrewAvatar";
import { crewLook } from "../crew/crewIdentity";
import { rosterKey, rosterLook, useRoster } from "./employeeRoster";

/**
 * A new hire's first chat greets you with them, not "What should we build": their avatar, name
 * and position over the briefing the hire form wrote.
 */
export function NewHireHeadline(props: {
  readonly draftId: DraftId | null;
  readonly fallback: ReactNode;
}) {
  const gt = useGT();
  const [roster] = useRoster();
  const session = useComposerDraftStore((store) =>
    props.draftId ? store.getDraftSession(props.draftId) : null,
  );
  const hire = session
    ? roster[rosterKey({ environmentId: session.environmentId, threadId: session.threadId })]
    : undefined;
  if (hire === undefined) return <>{props.fallback}</>;
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <CrewAvatar
        member={{ title: hire.name, status: "idle" }}
        look={rosterLook(hire, crewLook(hire.name))}
        size="lg"
        className="size-20 rounded-3xl"
      />
      <h1 className="sc-chat-display text-2xl">
        {gt`Say hi to ${{ name: hire.name }}, your new ${{ title: hire.jobTitle }}`}
      </h1>
    </div>
  );
}
