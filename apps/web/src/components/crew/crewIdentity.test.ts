import { describe, expect, it } from "vite-plus/test";

import { crewIdentities, crewLook } from "./crewIdentity";
import { crewTitlePrefix } from "./crewModel";
import { BADGES, SPRITES } from "./crewSprites";

describe("crewIdentities", () => {
  it("names known jobs and keeps every name unique", () => {
    const titles = [
      "CO Captain",
      "CO Contact forms",
      "Shop candidates round 2: West",
      "Shop candidates round 2: East",
      "CO Contact forms backup",
    ];
    const identities = crewIdentities(titles, "CO");
    expect(identities.get("CO Captain")).toMatchObject({
      name: "Morgan",
      role: "Captain",
      sprite: "kingslime",
      badge: "crown",
    });
    expect(identities.get("CO Contact forms")).toMatchObject({
      name: "Leo",
      role: "Contact forms",
    });
    const names = titles.map((title) => identities.get(title)?.name);
    expect(new Set(names).size).toBe(titles.length);
    // A spare name stays the same for its title.
    expect(crewIdentities(titles, "CO").get(titles[2]!)?.name).toBe(names[2]);
  });

  it("gives every agent a real sprite and badge", () => {
    for (const title of ["CO GEO panel", "Pre-publish review Q12", "Anything else"]) {
      const look = crewLook(title);
      expect(SPRITES[look.sprite]).toHaveLength(12);
      expect(BADGES[look.badge]).toHaveLength(7);
    }
  });
});

describe("crewTitlePrefix", () => {
  it("finds the crew's prefix even when helper threads outnumber it", () => {
    const titles = [
      "CO Captain",
      "CO Social",
      "CO Builder",
      "Shop candidates West",
      "Shop candidates East",
      "Shop candidates South",
      "Pre-publish review",
    ];
    expect(crewTitlePrefix(titles)).toBe("CO");
    expect(crewTitlePrefix(["Alpha one", "Beta two"])).toBeUndefined();
  });
});

describe("job titles", () => {
  it("gives known jobs their position and guesses one for the rest", () => {
    const identities = crewIdentities(
      [
        "CO Captain",
        "CO Builder",
        "Scentra subscription check",
        "Shop candidates West",
        "Chess app",
      ],
      "CO",
    );
    expect(identities.get("CO Captain")).toMatchObject({
      jobTitle: "Chief of Staff",
      known: true,
    });
    expect(identities.get("CO Builder")?.blurb).toContain("website");
    expect(identities.get("Scentra subscription check")).toMatchObject({
      jobTitle: "Finance Assistant",
      known: false,
      blurb: "",
    });
    expect(identities.get("Shop candidates West")?.jobTitle).toBe("Sales Researcher");
    expect(identities.get("Chess app")?.jobTitle).toBe("Software Engineer");
  });
});
