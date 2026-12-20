import * as Schema from "effect/Schema";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import type { CrewIdentity, CrewLook } from "../crew/crewIdentity";
import { BADGES, PALETTES, SPRITES } from "../crew/crewSprites";

/**
 * The people you hired yourself: a name, a job title, a goal and the avatar the hire form drew
 * for them, kept per thread on this device.
 */
export const RosterEntry = Schema.Struct({
  name: Schema.String,
  jobTitle: Schema.String,
  goal: Schema.String,
  sprite: Schema.String,
  palette: Schema.String,
  badge: Schema.String,
  hiredAt: Schema.String,
});
export type RosterEntry = typeof RosterEntry.Type;

const Roster = Schema.Record(Schema.String, RosterEntry);
const ROSTER_KEY = "scentra-code:employees";
const EMPTY: Readonly<Record<string, RosterEntry>> = {};

export function rosterKey(ref: { readonly environmentId: string; readonly threadId: string }) {
  return `${ref.environmentId}:${ref.threadId}`;
}

export function useRoster() {
  return useLocalStorage(ROSTER_KEY, EMPTY, Roster);
}

/** A hired employee's avatar, falling back to `fallback` for any part this build doesn't draw. */
export function rosterLook(entry: RosterEntry, fallback: CrewLook): CrewLook {
  return {
    sprite: entry.sprite in SPRITES ? (entry.sprite as CrewLook["sprite"]) : fallback.sprite,
    palette: entry.palette in PALETTES ? (entry.palette as CrewLook["palette"]) : fallback.palette,
    badge: entry.badge in BADGES ? (entry.badge as CrewLook["badge"]) : fallback.badge,
  };
}

/** The identity of a thread you hired: what you named it, its position and goal, its avatar. */
export function rosterIdentity(
  entry: RosterEntry,
  title: string,
  fallback: CrewIdentity,
): CrewIdentity {
  return {
    ...fallback,
    ...rosterLook(entry, fallback),
    name: entry.name.trim() || fallback.name,
    role: title,
    jobTitle: entry.jobTitle.trim() || fallback.jobTitle,
    blurb: entry.goal.trim(),
    known: true,
  };
}
