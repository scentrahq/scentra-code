// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-fetch, effecttsgo/global-date -- a small MCP client for the separate Scentra Code install, outside this server's services
/**
 * Scentra Code: run and reschedule crew tasks in the Scentra Code install the agents run in, through
 * its MCP tools, never its database. The `scentra` CLI approves the sign-in once.
 */
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeUtil from "node:util";

import type {
  OrchestrationV2CrewScheduleActionInput,
  OrchestrationV2CrewScheduleActionResult,
} from "@scentra/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

export class LiveScentraControlError extends Schema.TaggedError<LiveScentraControlError>()(
  "LiveScentraControlError",
  { message: Schema.String },
) {}

const execFile = NodeUtil.promisify(NodeChildProcess.execFile);
const REDIRECT_URI = "http://127.0.0.1:65535/scentra-callback";
const MIN_INTERVAL_MS = 60_000;

interface Credential {
  readonly url: string;
  readonly clientId: string;
  readonly accessToken: string;
  readonly expiresIn?: number;
  readonly issuedAt?: string;
}

function credentialPath(): string {
  return (
    process.env.SCENTRA_LIVE_SCENTRA_MCP_CREDENTIAL ??
    NodePath.join(NodeOS.homedir(), ".scentra-code", "userdata", "live-scentra-mcp.json")
  );
}

function liveCliPath(): string {
  return (
    process.env.SCENTRA_LIVE_SCENTRA_CLI ??
    NodePath.join(NodeOS.homedir(), ".scentra", "bin", "scentra")
  );
}

function readCredential(): Credential | null {
  try {
    const value = JSON.parse(NodeFS.readFileSync(credentialPath(), "utf8")) as Partial<Credential>;
    if (!value.url || !value.clientId || !value.accessToken) return null;
    const issued = value.issuedAt ? Date.parse(value.issuedAt) : Number.NaN;
    // Renew a day early so a call never lands on an expired token.
    if (value.expiresIn && !Number.isNaN(issued)) {
      if (Date.now() > issued + (value.expiresIn - 86_400) * 1000) return null;
    }
    return value as Credential;
  } catch {
    return null;
  }
}

function writeCredential(credential: Credential): void {
  const path = credentialPath();
  NodeFS.mkdirSync(NodePath.dirname(path), { recursive: true });
  NodeFS.writeFileSync(path, JSON.stringify(credential), { mode: 0o600 });
  NodeFS.chmodSync(path, 0o600);
}

async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: Headers; text: string }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, text: await response.text() };
}

/** Signs Scentra Code in to the live Scentra Code's MCP endpoint and stores the credential. */
async function signIn(): Promise<Credential> {
  const cli = liveCliPath();
  const { stdout: urlJson } = await execFile(cli, ["mcp", "url", "--json"]);
  const parsedUrl = JSON.parse(urlJson) as { url?: string; mcpUrl?: string };
  const mcpUrl = parsedUrl.url ?? parsedUrl.mcpUrl;
  if (!mcpUrl) throw new Error("Scentra Code did not report its MCP URL. Is Scentra Code running?");
  const origin = new URL(mcpUrl).origin;
  // The approver lives five minutes and may only hand out the scopes it holds.
  const { stdout: approver } = await execFile(cli, [
    "auth",
    "session",
    "issue",
    "--scope",
    "access:write",
    "--scope",
    "orchestration:read",
    "--scope",
    "orchestration:operate",
    // Running a scheduled task changes the environment, which Scentra Code keeps for full access.
    "--scope",
    "settings:write",
    "--scope",
    "source-control:write",
    "--ttl",
    "5m",
    "--label",
    "Scentra Code sign-in approver",
    "--token-only",
  ]);
  const bearer = { authorization: `Bearer ${approver.trim()}` };

  const registered = await postJson(`${origin}/oauth/mcp/register`, {
    client_name: "Scentra Code",
    redirect_uris: [REDIRECT_URI],
  });
  if (registered.status >= 300) throw new Error(`Registration failed (${registered.status}).`);
  const clientId = (JSON.parse(registered.text) as { client_id: string }).client_id;

  const verifier = NodeCrypto.randomBytes(48).toString("base64url");
  const challenge = NodeCrypto.createHash("sha256").update(verifier).digest("base64url");
  const authorization = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: NodeCrypto.randomBytes(16).toString("base64url"),
    resource: mcpUrl,
  };
  const approval = await postJson(`${origin}/oauth/mcp/approval`, authorization, bearer);
  const csrfToken = (JSON.parse(approval.text) as { csrfToken?: string }).csrfToken;
  if (!csrfToken) throw new Error("Scentra Code did not let this session approve the sign-in.");
  const decision = await postJson(
    `${origin}/oauth/mcp/decision`,
    { authorization, decision: { _tag: "browser-session", access: "full-access", csrfToken } },
    bearer,
  );
  const redirectTo = (JSON.parse(decision.text) as { redirectTo?: string }).redirectTo;
  const code = redirectTo ? new URL(redirectTo).searchParams.get("code") : null;
  if (!code) throw new Error("Scentra Code did not approve the sign-in.");

  const tokenResponse = await fetch(`${origin}/oauth/mcp/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: verifier,
      resource: mcpUrl,
    }),
  });
  const token = (await tokenResponse.json()) as { access_token?: string; expires_in?: number };
  if (!token.access_token) throw new Error("Scentra Code did not issue an MCP token.");
  const credential: Credential = {
    url: mcpUrl,
    clientId,
    accessToken: token.access_token,
    ...(token.expires_in === undefined ? {} : { expiresIn: token.expires_in }),
    issuedAt: new Date().toISOString(),
  };
  writeCredential(credential);
  return credential;
}

const UNAUTHORIZED = Symbol("unauthorized");

/** One MCP JSON-RPC reply, from a JSON body or the last `data:` line of an event stream. */
function readRpcReply(text: string): { result?: unknown; error?: { message?: string } } {
  if (text.trimStart().startsWith("{")) return JSON.parse(text);
  const data = text
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line.length > 0)
    .at(-1);
  return data ? JSON.parse(data) : {};
}

async function callToolOnce(
  credential: Credential,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${credential.accessToken}`,
    accept: "application/json, text/event-stream",
  };
  const init = await postJson(
    credential.url,
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "scentra-code", version: "1" },
      },
    },
    headers,
  );
  if (init.status === 401) throw UNAUTHORIZED;
  if (init.status >= 300) throw new Error(`Scentra Code's MCP endpoint answered ${init.status}.`);
  const sessionId = init.headers.get("mcp-session-id");
  if (sessionId) headers["mcp-session-id"] = sessionId;
  await postJson(credential.url, { jsonrpc: "2.0", method: "notifications/initialized" }, headers);
  const call = await postJson(
    credential.url,
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } },
    headers,
  );
  if (call.status === 401) throw UNAUTHORIZED;
  const reply = readRpcReply(call.text);
  if (reply.error) throw new Error(reply.error.message ?? "The MCP call failed.");
  const result = reply.result as
    | { isError?: boolean; content?: ReadonlyArray<{ type: string; text?: string }> }
    | undefined;
  const text = (result?.content ?? [])
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();
  if (result?.isError) throw new Error(text || "Scentra Code refused the action.");
  return text;
}

async function callTool(name: string, args: Record<string, unknown>): Promise<string> {
  const credential = readCredential() ?? (await signIn());
  try {
    return await callToolOnce(credential, name, args);
  } catch (error) {
    if (error !== UNAUTHORIZED) throw error;
    return callToolOnce(await signIn(), name, args);
  }
}

const MAX_MESSAGE_LENGTH = 8000;

/** A text for an agent, trimmed; empty or very long ones are refused before Scentra Code sees them. */
export function checkMessageText(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length === 0) throw new Error("Write a message first.");
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`Keep the message under ${MAX_MESSAGE_LENGTH} characters.`);
  }
  return trimmed;
}

/** Parses and checks a schedule before Scentra Code sees it, so mistakes read plainly. */
export function parseScheduleInput(json: string): Record<string, unknown> {
  const value = JSON.parse(json) as Record<string, unknown>;
  if (value.type === "interval") {
    if (typeof value.everyMs !== "number" || value.everyMs < MIN_INTERVAL_MS) {
      throw new Error("An interval must be at least one minute.");
    }
    return { type: "interval", everyMs: Math.round(value.everyMs) };
  }
  if (value.type === "fixed_time") {
    if (typeof value.timeOfDay !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.timeOfDay)) {
      throw new Error("Pick a time of day like 09:30.");
    }
    const weekdays = Array.isArray(value.weekdays)
      ? value.weekdays.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6)
      : [];
    return {
      type: "fixed_time",
      timeOfDay: value.timeOfDay,
      ...(weekdays.length > 0 && weekdays.length < 7 ? { weekdays } : {}),
    };
  }
  if (value.type === "once") {
    if (typeof value.runAt !== "string" || Number.isNaN(Date.parse(value.runAt))) {
      throw new Error("Pick a date and time for the one-time run.");
    }
    return { type: "once", runAt: new Date(value.runAt).toISOString() };
  }
  throw new Error("Unknown schedule type.");
}

export const runCrewScheduleAction = (
  input: OrchestrationV2CrewScheduleActionInput,
): Effect.Effect<OrchestrationV2CrewScheduleActionResult> =>
  Effect.tryPromise({
    try: async () => {
      if (input._tag === "run-now") {
        const message = await callTool("run_scheduled_task_now", { taskId: input.taskId });
        return { ok: true, message };
      }
      if (input._tag === "message") {
        const text = checkMessageText(input.text);
        // "auto" starts an idle agent, reaches a working one between steps, or queues.
        const message = await callTool("scentra_thread_send", {
          threadId: input.threadId,
          message: text,
          mode: "auto",
        });
        return { ok: true, message };
      }
      const args: Record<string, unknown> = { scheduledTaskId: input.taskId };
      if (input.enabled !== undefined) args.enabled = input.enabled;
      if (input.schedule !== undefined) args.schedule = parseScheduleInput(input.schedule);
      const message = await callTool("schedule_task", args);
      return { ok: true, message };
    },
    catch: (cause) =>
      new LiveScentraControlError({
        message: cause instanceof Error ? cause.message : String(cause),
      }),
  }).pipe(Effect.catch((error) => Effect.succeed({ ok: false, message: error.message })));
