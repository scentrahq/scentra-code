import { cn } from "../../lib/utils";
import { crewLook, type CrewLook } from "./crewIdentity";
import type { CrewMember } from "./crewModel";
import { BADGES, PALETTES, SPRITES, pixels } from "./crewSprites";

/**
 * An agent's avatar: its retro pixel sprite on a tile in its colour, with a small item badge
 * for its job in the corner, the way a messaging app shows which app a chat came from. The tile
 * is ringed in the status colour while the agent works, waits on you or has failed.
 */
export function CrewAvatar(props: {
  readonly member: Pick<CrewMember, "title" | "status">;
  /** An avatar picked for this agent, such as one drawn when you hired it; else from its title. */
  readonly look?: CrewLook | null | undefined;
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
}) {
  const size = props.size ?? "md";
  const look = props.look ?? crewLook(props.member.title);
  const tile = PALETTES[look.palette][3];
  return (
    <span
      data-crew-status={props.member.status}
      data-size={size}
      className={cn(
        "sc-crew-avatar relative inline-flex shrink-0 select-none",
        size === "sm" && "size-6 rounded-md",
        size === "md" && "size-11 rounded-xl",
        size === "lg" && "size-16 rounded-2xl",
        props.className,
      )}
      style={{ backgroundColor: tile }}
    >
      <svg aria-hidden viewBox="0 0 14 14" className="size-full" shapeRendering="crispEdges">
        {pixels(SPRITES[look.sprite], look.palette, 1).map((cell) => (
          <rect
            key={`${cell.x}:${cell.y}`}
            x={cell.x}
            y={cell.y}
            width={1}
            height={1}
            fill={cell.fill}
          />
        ))}
      </svg>
      {size === "sm" ? null : (
        <span
          aria-hidden
          className={cn(
            "sc-crew-avatar-badge absolute inline-flex items-center justify-center",
            size === "md"
              ? "-end-1 -bottom-1 size-5 rounded-md"
              : "-end-1.5 -bottom-1.5 size-7 rounded-lg",
          )}
        >
          <svg viewBox="0 0 9 9" className="size-full" shapeRendering="crispEdges">
            {pixels(BADGES[look.badge], look.palette, 1).map((cell) => (
              <rect
                key={`${cell.x}:${cell.y}`}
                x={cell.x}
                y={cell.y}
                width={1}
                height={1}
                fill={cell.fill}
              />
            ))}
          </svg>
        </span>
      )}
    </span>
  );
}
