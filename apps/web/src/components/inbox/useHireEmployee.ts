import { useGT } from "gt-react";

import { useHandleNewThread } from "../../hooks/useHandleNewThread";
import { rosterKey, useRoster } from "./employeeRoster";
import type { Hire } from "./HireDialog";

/**
 * Hires an employee: opens their chat in the chosen project with a briefing ready to send, and
 * saves their name, job title, goal and avatar to the roster. Resolves false when no chat opened.
 */
export function useHireEmployee(): (hire: Hire) => Promise<boolean> {
  const gt = useGT();
  const newThread = useHandleNewThread();
  const [, setRoster] = useRoster();
  return async (input) => {
    const projectRef = { environmentId: input.project.environmentId, projectId: input.project.id };
    const result = await newThread.handleNewThread(projectRef, {
      prompt: gt`Hi ${{ name: input.name }}! You're joining as my ${{ title: input.jobTitle }}.

Your goal: ${{ goal: input.goal }}

Text me like a teammate, short and casual. Start with a quick hello and your plan in two or three lines, then get to work.`,
    });
    if (result === null) return false;
    setRoster((current) => ({
      ...current,
      [rosterKey({ environmentId: projectRef.environmentId, threadId: result.threadId })]: {
        name: input.name,
        jobTitle: input.jobTitle,
        goal: input.goal,
        sprite: input.look.sprite,
        palette: input.look.palette,
        badge: input.look.badge,
        hiredAt: new Date().toISOString(),
      },
    }));
    return true;
  };
}
