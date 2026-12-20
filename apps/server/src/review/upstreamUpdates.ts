import type { ReviewUpstreamCommit } from "@scentra/contracts";

/** Most commits one answer carries; `count` still says how many are unpulled. */
export const UPSTREAM_UPDATES_COMMIT_LIMIT = 200;
/** Body lines kept per commit, enough to read what changed without shipping long changelogs. */
export const UPSTREAM_UPDATES_BODY_LINES = 20;
export const UPSTREAM_UPDATES_BRANCH = "main";

const RECORD = "\u001e";
const FIELD = "\u001f";

/**
 * `git log` format for `parseUpstreamCommitLog`. Each record starts with a record separator and
 * ends its message with a field separator, so `--shortstat` lines land after the last field.
 */
export const UPSTREAM_COMMIT_LOG_FORMAT = `--format=${["%x1e%H", "%h", "%an", "%cI", "%s", "%b", ""].join("%x1f")}`;

const UPSTREAM_REPOSITORY = /github\.com[:/]+scentra\/scentracode(?:\.git)?\/?$/i;

/** The fetch remote pointing at github.com/scentrahq/scentra-code, preferring one named `upstream`. */
export function findUpstreamRemote(remoteVerbose: string): string | null {
  const names = new Set<string>();
  for (const line of remoteVerbose.split("\n")) {
    const [name, url, direction] = line.trim().split(/\s+/);
    if (!name || !url || direction !== "(fetch)") continue;
    if (UPSTREAM_REPOSITORY.test(url)) names.add(name);
  }
  if (names.has("upstream")) return "upstream";
  return [...names].toSorted()[0] ?? null;
}

/** The number in the last `(#12345)` of a squash-merge subject. */
export function parsePullRequestNumber(subject: string): number | null {
  const matches = [...subject.matchAll(/\(#(\d{1,9})\)/g)];
  const last = matches.at(-1)?.[1];
  return last === undefined ? null : Number(last);
}

function shortStatCount(stat: string, pattern: RegExp): number {
  const match = pattern.exec(stat);
  return match?.[1] === undefined ? 0 : Number(match[1]);
}

function trimBody(body: string): string {
  const lines = body.replace(/\r\n/g, "\n").trim().split("\n");
  const kept = lines.slice(0, UPSTREAM_UPDATES_BODY_LINES).join("\n").trimEnd();
  return lines.length > UPSTREAM_UPDATES_BODY_LINES ? `${kept}\n…` : kept;
}

/** Parses `git log UPSTREAM_COMMIT_LOG_FORMAT --shortstat` output, newest first. */
export function parseUpstreamCommitLog(stdout: string): ReadonlyArray<ReviewUpstreamCommit> {
  const commits: ReviewUpstreamCommit[] = [];
  for (const record of stdout.split(RECORD)) {
    if (record.trim().length === 0) continue;
    const [sha, shortSha, authorName, committedAt, subject, body, stat = ""] = record.split(FIELD);
    if (!sha?.trim() || !shortSha?.trim()) continue;
    commits.push({
      sha: sha.trim(),
      shortSha: shortSha.trim(),
      authorName: authorName ?? "",
      committedAt: committedAt ?? "",
      subject: subject ?? "",
      body: trimBody(body ?? ""),
      filesChanged: shortStatCount(stat, /(\d+) files? changed/),
      insertions: shortStatCount(stat, /(\d+) insertions?\(\+\)/),
      deletions: shortStatCount(stat, /(\d+) deletions?\(-\)/),
      pullRequestNumber: parsePullRequestNumber(subject ?? ""),
    });
  }
  return commits;
}
