import type { EnvironmentProject } from "@scentra/client-runtime/state/models";
import type { ThreadId } from "@scentra/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CrownIcon, RadioTowerIcon } from "lucide-react";

import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { dispatchHeadline } from "./crewModel";
import { useProjectCrew } from "./useProjectCrew";

/**
 * Where a thread sits in its project's crew, beside its title: a captain links to the crew
 * map, and a crew member to the captain that directs it, with that captain's last order.
 */
export function ThreadCrewChip(props: {
  readonly project: EnvironmentProject;
  readonly threadId: ThreadId;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const { model } = useProjectCrew(props.project);
  const member = model.members.get(props.threadId);
  if (member === undefined || member.role === "solo") return null;

  if (member.role === "captain") {
    return (
      <SharedTooltipTrigger
        render={
          <button
            type="button"
            className="sc-crew-chip inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
            onClick={() =>
              void navigate({
                to: "/crew",
                search: { environmentId: props.project.environmentId, projectId: props.project.id },
              })
            }
          />
        }
        label={gt`This agent directs ${{ count: member.directs.length }} other threads. Open the crew map.`}
      >
        <CrownIcon aria-hidden className="size-3" />
        {gt`Captain · ${{ count: member.directs.length }} crew`}
      </SharedTooltipTrigger>
    );
  }

  const captainId = member.directedBy[0];
  const captain = captainId === undefined ? undefined : model.members.get(captainId);
  if (captain === undefined) return null;
  const lastOrder = model.dispatches.find(
    (dispatch) => dispatch.from === captain.id && dispatch.to === member.id,
  );
  return (
    <SharedTooltipTrigger
      render={
        <button
          type="button"
          className="sc-crew-chip inline-flex max-w-56 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
          onClick={() =>
            void navigate({
              to: "/$environmentId/$threadId",
              params: { environmentId: props.project.environmentId, threadId: captain.id },
            })
          }
        />
      }
      label={
        lastOrder ? (
          <span className="flex max-w-80 flex-col gap-1">
            <span className="font-medium">{gt`Last order from ${{ captain: captain.title }}`}</span>
            <span className="line-clamp-4">{dispatchHeadline(lastOrder.text)}</span>
          </span>
        ) : (
          gt`Directed by ${{ captain: captain.title }}`
        )
      }
    >
      <RadioTowerIcon aria-hidden className="size-3 shrink-0" />
      <span className="truncate">{gt`Directed by ${{ captain: captain.title }}`}</span>
    </SharedTooltipTrigger>
  );
}
