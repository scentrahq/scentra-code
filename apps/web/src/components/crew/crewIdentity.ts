import { msg } from "gt-react";

import type { BadgeName, PaletteName, SpriteName } from "./crewSprites";

/**
 * Who an agent is on the Crew page: a first name, its job, and a retro game avatar (a pixel
 * sprite in its own colour, with an item badge for its job), so the crew reads like a team you
 * message rather than a list of threads.
 */
export interface CrewLook {
  readonly sprite: SpriteName;
  readonly palette: PaletteName;
  readonly badge: BadgeName;
}

export interface CrewIdentity extends CrewLook {
  /** A first name: "Leo". */
  readonly name: string;
  /** Its job, from the thread's title: "Contact forms". */
  readonly role: string;
  /** Its position, the way a team page would list it: "Outreach Specialist". */
  readonly jobTitle: string;
  /** What it does, in one plain sentence; empty for a job read from the title. */
  readonly blurb: string;
  /** A job the team knows by name, rather than one read from the thread's title. */
  readonly known: boolean;
}

interface KnownJob {
  readonly pattern: RegExp;
  readonly name: string;
  readonly look: CrewLook;
  readonly jobTitle: string;
  readonly blurb: string;
}

/** Known jobs, matched against the thread title. */
const KNOWN: ReadonlyArray<KnownJob> = [
  {
    pattern: /captain/i,
    name: "Morgan",
    look: { sprite: "kingslime", palette: "blue", badge: "crown" },
    jobTitle: msg("Chief of Staff"),
    blurb: msg(
      "Runs the team: checks in every half hour, steers everyone and texts you what matters.",
    ),
  },
  {
    pattern: /concierge/i,
    name: "Ivy",
    look: { sprite: "ghost", palette: "white", badge: "bell" },
    jobTitle: msg("Concierge"),
    blurb: msg("Watches the inbox and the accounts every hour and handles what comes in."),
  },
  {
    pattern: /contact form/i,
    name: "Leo",
    look: { sprite: "chick", palette: "yellow", badge: "envelope" },
    jobTitle: msg("Outreach Specialist"),
    blurb: msg("Reaches local trade shops through the contact forms on their websites."),
  },
  {
    pattern: /listing/i,
    name: "Maya",
    look: { sprite: "mushroom", palette: "red", badge: "pin" },
    jobTitle: msg("Listings Manager"),
    blurb: msg(
      "Gets Craft Operator listed on review and software sites, and keeps those listings right.",
    ),
  },
  {
    pattern: /community/i,
    name: "Sam",
    look: { sprite: "frog", palette: "green", badge: "bubble" },
    jobTitle: msg("Community Manager"),
    blurb: msg(
      "Answers trade owners' questions on Reddit and Quora where Craft Operator can help.",
    ),
  },
  {
    pattern: /social/i,
    name: "Zoe",
    look: { sprite: "cat", palette: "pink", badge: "camera" },
    jobTitle: msg("Social Media Manager"),
    blurb: msg("Posts every day on Bluesky, Instagram, Threads, YouTube, Substack and Medium."),
  },
  {
    pattern: /analyst/i,
    name: "Ben",
    look: { sprite: "robot", palette: "steel", badge: "chart" },
    jobTitle: msg("Data Analyst"),
    blurb: msg("Pulls the numbers each morning and evening: visits, trials and sign-ups."),
  },
  {
    pattern: /builder/i,
    name: "Theo",
    look: { sprite: "invader", palette: "teal", badge: "hammer" },
    jobTitle: msg("Software Engineer"),
    blurb: msg(
      "Builds and fixes the website and the app, and checks sign-up and checkout still work.",
    ),
  },
  {
    pattern: /\bgeo\b/i,
    name: "Ava",
    look: { sprite: "squid", palette: "violet", badge: "twinkle" },
    jobTitle: msg("AI Search Specialist"),
    blurb: msg(
      "Gets Craft Operator named by ChatGPT, Gemini and Perplexity, and indexed by Google and Bing.",
    ),
  },
  {
    pattern: /beat[\s-]?hcp|housecall/i,
    name: "Rex",
    look: { sprite: "dino", palette: "lime", badge: "arrow" },
    jobTitle: msg("Competitive Strategist"),
    blurb: msg("Tracks where we beat Housecall Pro in AI answers and works to win more of them."),
  },
  {
    pattern: /lead magnet|\blm\b/i,
    name: "Mia",
    look: { sprite: "slime", palette: "mint", badge: "page" },
    jobTitle: msg("Content Writer"),
    blurb: msg("Writes the free guides and help pages that bring trade owners to the site."),
  },
  {
    pattern: /job|application/i,
    name: "Jay",
    look: { sprite: "ghost", palette: "sky", badge: "briefcase" },
    jobTitle: msg("Career Agent"),
    blurb: msg("Finds jobs and sends applications for you every day."),
  },
  {
    pattern: /apple|migration/i,
    name: "Ada",
    look: { sprite: "robot", palette: "lilac", badge: "lock" },
    jobTitle: msg("Accounts Administrator"),
    blurb: msg("Handles account moves and paperwork like the Apple developer organisation."),
  },
  {
    pattern: /review/i,
    name: "Remy",
    look: { sprite: "cat", palette: "gold", badge: "check" },
    jobTitle: msg("QA Reviewer"),
    blurb: msg("Reads work before it goes out and catches what's wrong."),
  },
];

/** A position for a thread with no known job, guessed from the words in its title. */
const GUESSED_TITLES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(seo|search console|bing|google)\b/i, msg("SEO Specialist")],
  [/\b(design|ui|ux|redesign|logo|figma)\b/i, msg("Product Designer")],
  [
    /\b(bug|fix|build|code|deploy|test|refactor|api|app|server|release|migrate)\b/i,
    msg("Software Engineer"),
  ],
  [/\b(research|analy[sz]|report|compare|market)\b/i, msg("Research Analyst")],
  [/\b(write|copy|blog|post|email|newsletter|docs?)\b/i, msg("Writer")],
  [/\b(shop|candidates?|leads?|outreach|prospect)\b/i, msg("Sales Researcher")],
  [/\b(subscription|billing|invoice|payment|tax|finance)\b/i, msg("Finance Assistant")],
];

function guessedJobTitle(title: string): string {
  return GUESSED_TITLES.find(([pattern]) => pattern.test(title))?.[1] ?? msg("Assistant");
}

const SPARE_NAMES = [
  "Kai",
  "Noa",
  "Eli",
  "Ruby",
  "Finn",
  "Iris",
  "Otis",
  "Luna",
  "Nina",
  "Milo",
  "Cleo",
  "Hugo",
  "Juno",
  "Ezra",
  "Lila",
  "Arlo",
  "Wren",
  "Ivo",
  "Tess",
  "Nico",
  "Pia",
  "Omar",
  "Lena",
  "Ravi",
  "Sage",
  "Tobi",
  "Uma",
  "Vera",
  "Wes",
  "Yara",
  "Zane",
  "Ines",
  "Jude",
  "Kira",
  "Lou",
  "Mae",
  "Nell",
  "Oren",
  "Pax",
  "Quin",
  "Rosa",
  "Seth",
  "Tara",
  "Ugo",
  "Vic",
  "Willa",
  "Xavi",
  "Yuki",
  "Zoey",
  "Abe",
  "Bea",
  "Cal",
  "Dot",
  "Eden",
  "Fay",
  "Gus",
  "Hana",
  "Ike",
  "Joy",
  "Kit",
];
const SPARE_SPRITES: ReadonlyArray<SpriteName> = [
  "slime",
  "ghost",
  "frog",
  "cat",
  "robot",
  "invader",
  "squid",
  "mushroom",
];
const SPARE_PALETTES: ReadonlyArray<PaletteName> = [
  "sky",
  "lilac",
  "mint",
  "gold",
  "pink",
  "teal",
  "red",
  "violet",
];
const SPARE_BADGES: ReadonlyArray<BadgeName> = ["box", "gem", "heart"];

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function known(title: string): KnownJob | undefined {
  return KNOWN.find((job) => job.pattern.test(title));
}

/** An agent's avatar from its title alone: the same one `crewIdentities` gives it. */
export function crewLook(title: string): CrewLook {
  const match = known(title);
  if (match) return match.look;
  const seed = hash(title);
  return {
    sprite: SPARE_SPRITES[seed % SPARE_SPRITES.length]!,
    palette: SPARE_PALETTES[(seed >>> 3) % SPARE_PALETTES.length]!,
    badge: SPARE_BADGES[(seed >>> 6) % SPARE_BADGES.length]!,
  };
}

/** The job part of a title: "CO Contact forms" reads "Contact forms". */
export function crewRole(title: string, prefix: string | undefined): string {
  const trimmed = title.trim();
  if (prefix !== undefined && trimmed.toLowerCase().startsWith(`${prefix.toLowerCase()} `)) {
    return trimmed.slice(prefix.length + 1).trim();
  }
  return trimmed;
}

/**
 * Every agent's identity, keyed by title. Known jobs get their own name; the rest, and a second
 * agent whose job's name is taken, get a spare name that stays the same for that title.
 */
export function crewIdentities(
  titles: ReadonlyArray<string>,
  prefix: string | undefined,
): ReadonlyMap<string, CrewIdentity> {
  const taken = new Set<string>();
  const names = new Map<string, string>();
  const ordered = [...new Set(titles)];
  // Known jobs claim their names first, so a helper thread never takes the Captain's.
  for (const title of ordered) {
    const name = known(title)?.name;
    if (name === undefined || taken.has(name)) continue;
    taken.add(name);
    names.set(title, name);
  }
  for (const title of ordered) {
    if (names.has(title)) continue;
    const seed = hash(title);
    let name = SPARE_NAMES[seed % SPARE_NAMES.length]!;
    for (let step = 1; taken.has(name) && step <= SPARE_NAMES.length; step += 1) {
      name = SPARE_NAMES[(seed + step) % SPARE_NAMES.length]!;
    }
    taken.add(name);
    names.set(title, name);
  }
  return new Map(
    ordered.map((title) => {
      const job = known(title);
      const role = crewRole(title, prefix);
      return [
        title,
        {
          name: names.get(title)!,
          role,
          jobTitle: job?.jobTitle ?? guessedJobTitle(title),
          blurb: job?.blurb ?? "",
          known: job !== undefined,
          ...crewLook(title),
        },
      ];
    }),
  );
}

/**
 * Who a single thread is in a chat: the same name and avatar the Crew page gives it, read from
 * its title alone. A short capitalised house prefix ("CO") is left out of its job.
 */
export function threadPersona(title: string): CrewIdentity {
  const prefix = /^([A-Z]{2,4})\s+\S/.exec(title.trim())?.[1];
  return crewIdentities([title], prefix).get(title)!;
}
