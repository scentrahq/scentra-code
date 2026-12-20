import { ThreadId } from "@scentra/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildCrewModel, crewInitials, dispatchHeadline } from "./crewModel";

const id = (value: string) => ThreadId.make(value);
const thread = (value: string) => ({
  id: id(value),
  title: value,
  status: "idle" as const,
  updatedAt: "2026-12-18T00:00:00.000Z",
});
const edge = (from: string, to: string, count: number) => ({
  senderThreadId: id(from),
  recipientThreadId: id(to),
  messageCount: count,
  firstSentAt: "2026-12-17T00:00:00.000Z",
  lastSentAt: "2026-12-18T00:00:00.000Z",
});

describe("buildCrewModel", () => {
  it("finds the captain and keeps busy peers as crew", () => {
    const model = buildCrewModel(["captain", "a", "b", "c", "d", "solo"].map(thread), {
      edges: [
        edge("captain", "a", 12),
        edge("captain", "b", 10),
        edge("captain", "c", 9),
        edge("captain", "d", 8),
        // A peer that relays to three others is still crew: it sends far less than the captain.
        edge("a", "b", 2),
        edge("a", "c", 2),
        edge("a", "d", 2),
        edge("b", "captain", 3),
      ],
      dispatches: [],
    });
    expect(model.captains.map((member) => member.id)).toEqual([id("captain")]);
    expect(model.members.get(id("a"))?.role).toBe("crew");
    expect(model.members.get(id("a"))?.directedBy).toEqual([id("captain")]);
    expect(model.members.get(id("solo"))?.role).toBe("solo");
    expect(model.totalDispatches).toBe(48);
  });

  it("ignores links to threads it was not given", () => {
    const model = buildCrewModel([thread("a")], {
      edges: [edge("a", "gone", 5)],
      dispatches: [],
    });
    expect(model.edges).toEqual([]);
    expect(model.members.get(id("a"))?.role).toBe("solo");
  });
});

describe("dispatchHeadline", () => {
  it("skips a 'From the captain' preamble", () => {
    expect(dispatchHeadline("From the CO Captain, Thu Dec 17.\n\nShip the guide today.")).toBe(
      "Ship the guide today.",
    );
  });
});

describe("crewInitials", () => {
  it("drops a shared prefix and keeps one-word names apart", () => {
    expect(crewInitials("CO Lead magnets", "CO")).toBe("LM");
    expect(crewInitials("CO Concierge", "CO")).toBe("Cn");
    expect(crewInitials("CO Community", "CO")).toBe("Cm");
  });
});
