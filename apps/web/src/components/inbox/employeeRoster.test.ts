import { describe, expect, it } from "vite-plus/test";

import { threadPersona } from "../crew/crewIdentity";
import { rosterIdentity, rosterKey, type RosterEntry } from "./employeeRoster";
import { resolvePersona } from "./threadPersonas";

const entry: RosterEntry = {
  name: "Nova",
  jobTitle: "SEO Specialist",
  goal: "Rank on page one for HVAC software",
  sprite: "dino",
  palette: "sky",
  badge: "gem",
  hiredAt: "2026-12-20T09:00:00.000Z",
};

describe("hired employees", () => {
  it("wins over the generated identity and keeps the avatar the form drew", () => {
    const identity = rosterIdentity(entry, "New thread", threadPersona("New thread"));
    expect(identity).toMatchObject({
      name: "Nova",
      jobTitle: "SEO Specialist",
      blurb: "Rank on page one for HVAC software",
      sprite: "dino",
      palette: "sky",
      badge: "gem",
      known: true,
    });
  });

  it("falls back to the generated avatar for parts this build can't draw", () => {
    const fallback = threadPersona("New thread");
    const identity = rosterIdentity({ ...entry, sprite: "dragon" }, "New thread", fallback);
    expect(identity.sprite).toBe(fallback.sprite);
  });

  it("only applies to the thread it was hired for", () => {
    const ref = { environmentId: "env", threadId: "t1" };
    const roster = { [rosterKey(ref)]: entry };
    expect(resolvePersona(ref, "New thread", new Map(), roster).name).toBe("Nova");
    expect(
      resolvePersona({ environmentId: "env", threadId: "t2" }, "New thread", new Map(), roster)
        .name,
    ).not.toBe("Nova");
  });
});
