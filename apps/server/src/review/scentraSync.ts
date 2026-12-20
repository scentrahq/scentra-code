// oxlint-disable effecttsgo/node-builtin-import -- the sync script must outlive this server (it restarts the app), and a scoped Effect ChildProcess is killed with its scope.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";
import * as NodeUtil from "node:util";

import type { ReviewScentraSyncResult, ReviewStartScentraSyncResult } from "@scentra/contracts";
import * as Effect from "effect/Effect";

import { SCENTRA_SYNC_SCRIPT, parseScentraSyncStatus } from "./scentraSyncStatus.ts";
import { UPSTREAM_UPDATES_BRANCH, findUpstreamRemote } from "./upstreamUpdates.ts";

const execFile = NodeUtil.promisify(NodeChildProcess.execFile);
const GIT_TIMEOUT_MS = 10_000;

/** Variables the script and its build may see; the server's Electron and agent variables stay out. */
const PASSED_ENV = new Set(["HOME", "USER", "LOGNAME", "SHELL", "LANG", "TMPDIR", "SSH_AUTH_SOCK"]);

const stateDir = () => NodePath.join(NodeOS.homedir(), ".scentra-code", "scentra-sync");
const statusPath = () => NodePath.join(stateDir(), "status.json");
const logPath = () => NodePath.join(stateDir(), "sync.log");

async function git(cwd: string, args: ReadonlyArray<string>): Promise<string | null> {
  try {
    const { stdout } = await execFile("git", [...args], { cwd, timeout: GIT_TIMEOUT_MS });
    return stdout.trim();
  } catch {
    return null;
  }
}

let repoRootPromise: Promise<string | null> | undefined;

/** The checkout this server was built from: the sync merges into the app that is running. */
function serverRepoRoot(): Promise<string | null> {
  repoRootPromise ??= git(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)), [
    "rev-parse",
    "--show-toplevel",
  ]).then((root) => root || null);
  return repoRootPromise;
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function readStatus() {
  let text: string | null = null;
  try {
    text = NodeFS.readFileSync(statusPath(), "utf8");
  } catch {
    text = null;
  }
  return parseScentraSyncStatus(text, isProcessAlive);
}

async function readScentraSync(): Promise<ReviewScentraSyncResult> {
  const repoRoot = await serverRepoRoot();
  const status = readStatus();
  const available =
    repoRoot !== null && NodeFS.existsSync(NodePath.join(repoRoot, SCENTRA_SYNC_SCRIPT));
  if (repoRoot === null || !available) {
    return { available: false, repoRoot, branch: null, behind: 0, logPath: logPath(), status };
  }
  const [branch, remotes] = await Promise.all([
    git(repoRoot, ["symbolic-ref", "--quiet", "--short", "HEAD"]),
    git(repoRoot, ["remote", "-v"]),
  ]);
  const remote = remotes === null ? null : findUpstreamRemote(remotes);
  const counted =
    remote === null || remote.startsWith("-")
      ? null
      : await git(repoRoot, [
          "rev-list",
          "--count",
          `HEAD..refs/remotes/${remote}/${UPSTREAM_UPDATES_BRANCH}`,
        ]);
  const behind = Number(counted ?? 0);
  return {
    available: true,
    repoRoot,
    branch: branch || null,
    behind: Number.isSafeInteger(behind) && behind > 0 ? behind : 0,
    logPath: logPath(),
    status,
  };
}

async function launchScentraSync(): Promise<ReviewStartScentraSyncResult> {
  const repoRoot = await serverRepoRoot();
  const script = repoRoot === null ? null : NodePath.join(repoRoot, SCENTRA_SYNC_SCRIPT);
  if (repoRoot === null || script === null || !NodeFS.existsSync(script)) {
    return { started: false, reason: "This server's checkout has no Scentra sync script." };
  }
  if (readStatus()?.running === true) {
    return { started: false, reason: "A sync is already running." };
  }

  NodeFS.mkdirSync(stateDir(), { recursive: true });
  const env: Record<string, string> = { SCENTRA_SYNC_STDIO_LOGGED: "1" };
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && (PASSED_ENV.has(name) || name.startsWith("LC_"))) env[name] = value;
  }
  // The PATH a GUI app inherits is minimal; the script adds the vite-plus Node and pnpm itself.
  env["PATH"] = process.env["PATH"] || "/usr/bin:/bin:/usr/sbin:/sbin";

  const log = NodeFS.openSync(logPath(), "a");
  try {
    const child = NodeChildProcess.spawn("/bin/bash", [script], {
      cwd: repoRoot,
      env,
      detached: true,
      stdio: ["ignore", log, log],
    });
    const spawned = await new Promise<string | null>((resolve) => {
      child.once("spawn", () => resolve(null));
      child.once("error", (error) => resolve(error.message));
    });
    if (spawned !== null) return { started: false, reason: spawned };
    child.unref();
    // The page reads this at once, before the script's own first write replaces it.
    if (child.pid !== undefined) {
      NodeFS.writeFileSync(
        statusPath(),
        `${JSON.stringify({ pid: child.pid, phase: "preparing", message: "Starting", conflicts: [] })}\n`,
      );
    }
    return { started: true, reason: null };
  } finally {
    NodeFS.closeSync(log);
  }
}

/** Whether this server's checkout can merge Scentra Code's main, and the last sync's status. */
export const getScentraSync = Effect.promise(() => readScentraSync());

/** Starts the detached merge, rebuild and restart, unless one is running. */
export const startScentraSync = Effect.promise(() =>
  launchScentraSync().catch((error: unknown): ReviewStartScentraSyncResult => ({
    started: false,
    reason: error instanceof Error ? error.message : String(error),
  })),
);
