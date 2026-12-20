import type { ReviewUpstreamCommit } from "@scentra/contracts";

export interface ParsedCommitSubject {
  /** The conventional-commit type, lowercased; null for a subject that does not use one. */
  readonly type: string | null;
  readonly scope: string | null;
  readonly breaking: boolean;
  /** The subject after the type and scope, without the trailing `(#123)`. */
  readonly description: string;
}

const CONVENTIONAL_SUBJECT = /^([a-z]+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/i;
const TRAILING_PULL_REQUEST = /\s*\(#\d+\)\s*$/;

export function parseCommitSubject(subject: string): ParsedCommitSubject {
  const match = CONVENTIONAL_SUBJECT.exec(subject.trim());
  if (!match?.[1] || !match[4]) {
    return {
      type: null,
      scope: null,
      breaking: false,
      description: subject.trim().replace(TRAILING_PULL_REQUEST, ""),
    };
  }
  return {
    type: match[1].toLowerCase(),
    scope: match[2]?.trim() || null,
    breaking: match[3] === "!",
    description: match[4].replace(TRAILING_PULL_REQUEST, ""),
  };
}

export type CommitTypeTone = "success" | "warning" | "info" | "secondary" | "outline";

/** Features stand out, fixes and speedups read as notable, housekeeping stays quiet. */
export function commitTypeTone(type: string | null): CommitTypeTone {
  switch (type) {
    case "feat":
      return "success";
    case "fix":
      return "warning";
    case "perf":
      return "info";
    case "refactor":
    case "revert":
      return "secondary";
    default:
      return "outline";
  }
}

export interface ScentraUpdateCommit extends ReviewUpstreamCommit {
  readonly parsed: ParsedCommitSubject;
}

export interface ScentraUpdateDay {
  /** `YYYY-MM-DD` in the viewer's time zone. */
  readonly key: string;
  readonly commits: ReadonlyArray<ScentraUpdateCommit>;
}

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function commitDayKey(committedAt: string): string {
  const time = Date.parse(committedAt);
  return Number.isNaN(time) ? "unknown" : dayKeyFormatter.format(time);
}

/** Commits arrive newest first and stay in that order inside each day. */
export function groupCommitsByDay(
  commits: ReadonlyArray<ReviewUpstreamCommit>,
): ReadonlyArray<ScentraUpdateDay> {
  const days = new Map<string, ScentraUpdateCommit[]>();
  for (const commit of commits) {
    const key = commitDayKey(commit.committedAt);
    const day = days.get(key) ?? [];
    day.push({ ...commit, parsed: parseCommitSubject(commit.subject) });
    days.set(key, day);
  }
  return [...days].map(([key, dayCommits]) => ({ key, commits: dayCommits }));
}

export interface ScentraUpdatesSummary {
  /** Commit counts per type, most common first; untyped commits count as `other`. */
  readonly byType: ReadonlyArray<{ readonly type: string; readonly count: number }>;
  readonly features: ReadonlyArray<ScentraUpdateCommit>;
  readonly breaking: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly authors: number;
}

export function summarizeCommits(days: ReadonlyArray<ScentraUpdateDay>): ScentraUpdatesSummary {
  const counts = new Map<string, number>();
  const features: ScentraUpdateCommit[] = [];
  const authors = new Set<string>();
  let breaking = 0;
  let insertions = 0;
  let deletions = 0;
  for (const day of days) {
    for (const commit of day.commits) {
      const type = commit.parsed.type ?? "other";
      counts.set(type, (counts.get(type) ?? 0) + 1);
      if (type === "feat") features.push(commit);
      if (commit.parsed.breaking) breaking += 1;
      insertions += commit.insertions;
      deletions += commit.deletions;
      if (commit.authorName) authors.add(commit.authorName);
    }
  }
  return {
    byType: [...counts]
      .map(([type, count]) => ({ type, count }))
      .toSorted((left, right) => right.count - left.count || left.type.localeCompare(right.type)),
    features,
    breaking,
    insertions,
    deletions,
    authors: authors.size,
  };
}

/** Quoted for a POSIX shell when the path needs it, so the copied command runs as shown. */
export function pullCommand(workspaceRoot: string, remoteName: string, branch = "main"): string {
  const quote = (value: string) =>
    /^[\w@%+=:,./~-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
  return `git -C ${quote(workspaceRoot)} pull ${quote(remoteName)} ${branch}`;
}

export function pullRequestUrl(number: number): string {
  return `https://github.com/scentrahq/scentra-code/pull/${number}`;
}
