import { AgentFeedbackKind, AgentFeedbackTrace } from "@scentra/contracts";
import { resolveScentraMcpToolId } from "@scentra/shared/scentraMcpToolPresentation";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";

// Code points, as the scrubber caps them, so a valid input stays a valid report after redaction.
const FeedbackText = Schema.String.check(Schema.isMaxCodePoints(300));

/** Turns the outline of a requested report covers at least. */
export const FEEDBACK_TRACE_TURNS = 5;

const reportFields = {
  kind: AgentFeedbackKind,
  subject: Schema.String.annotate({
    description: "Scentra tool name, `scentra` command, or `general`.",
  }),
  expected: FeedbackText,
  actual: FeedbackText,
  workaround: FeedbackText.annotate({ description: "What you did instead, or empty." }),
  // Annotate before the default: an annotation after it never reaches the JSON schema.
  userRequested: Schema.Boolean.annotate({ description: "The user asked for this report." }).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(false)),
  ),
};

export const FeedbackInput = Schema.Struct({
  ...reportFields,
  turns: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({
      description: "How many recent turns, counting this one, the problem spans.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
});

export const FeedbackTrace = AgentFeedbackTrace;
export type FeedbackTrace = AgentFeedbackTrace;

const storedFields = {
  id: Schema.String,
  threadId: Schema.NullOr(Schema.String),
  createdAt: Schema.String,
  source: Schema.Literals(["mcp", "cli"]),
  sent: Schema.Boolean,
};

export const FeedbackReport = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace),
});

export const automaticFeedbackNote = (sent: boolean) =>
  sent
    ? "Queued metadata for delivery, including kind and subject. The report text (expected, actual, workaround), threadId, id and createdAt stayed local. No conversation was sent."
    : "Saved locally. Nothing was sent.";

/** The local report and delivery status for automatic feedback. */
export const FeedbackSubmitResult = Schema.Struct({
  ...reportFields,
  ...storedFields,
  note: Schema.optionalKey(Schema.String),
  trace: Schema.NullOr(FeedbackTrace.mapFields(Struct.omit(["entries"]))),
});

export const FEEDBACK_AWAITING_APPROVAL_NOTE =
  "The user sees this report in a card and chooses there whether to send it and whether to include the conversation. Nothing is sent until they do, and you will not learn their choice. Do not wait for it or send it another way. Call again only if the user asks to change it; that shows a new card.";

/** What `scentra_feedback` answers for a requested report: shown to the user, not yet sent. */
export const FeedbackAwaitingApproval = Schema.Struct({
  status: Schema.Literal("awaiting_approval"),
  note: Schema.String,
});
export type FeedbackAwaitingApproval = typeof FeedbackAwaitingApproval.Type;

export const FEEDBACK_OFF_MESSAGE =
  "Agent feedback is off. Turn it on in Scentra Code under Settings > Labs, then try again.";

export class FeedbackOffError extends Schema.TaggedError<FeedbackOffError>()(
  "FeedbackOffError",
  {},
) {
  override get message() {
    return FEEDBACK_OFF_MESSAGE;
  }
}

export type FeedbackSource = "mcp" | "cli";

// Requested reports count when their card is shown, unprompted ones when stored.
export const MAX_REPORTS_PER_TURN = 3;
// Reports from no turn, such as `scentra feedback`, have no turn to count in.
export const MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR = 10;

// One machine sends a problem (a subject and the failed call it follows) once in this long, so a
// day's reports of a problem count machines. Repeats are kept here and not sent.
export const REPEAT_REPORT_WINDOW_HOURS = 24;

export class FeedbackLimitError extends Schema.TaggedError<FeedbackLimitError>()(
  "FeedbackLimitError",
  { scope: Schema.Literals(["turn", "hour", "cards"]) },
) {
  override get message() {
    switch (this.scope) {
      case "turn":
        return `This turn already sent ${MAX_REPORTS_PER_TURN} agent feedback reports; nothing was sent.`;
      case "cards":
        return `This turn already showed the user ${MAX_REPORTS_PER_TURN} agent feedback reports to approve; nothing was shown.`;
      case "hour":
        return `This machine already sent ${MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR} agent feedback reports outside a turn in the last hour; nothing was sent.`;
    }
  }
}

export class FeedbackNotRequestedError extends Schema.TaggedError<FeedbackNotRequestedError>()(
  "FeedbackNotRequestedError",
  { source: Schema.Literals(["mcp", "cli"]) },
) {
  override get message() {
    return this.source === "cli"
      ? "Agent feedback is set to When I ask: ask your agent in a thread to send it, so you can approve what is sent."
      : "Agent feedback is set to When I ask: send a report only when the user asks for one.";
  }
}

export class FeedbackStorageError extends Schema.TaggedError<FeedbackStorageError>()(
  "FeedbackStorageError",
  { cause: Schema.Defect() },
) {
  override get message() {
    return "Could not save agent feedback.";
  }
}

/** The MCP client label `scentra feedback` signs in with, so its reports count as `cli`. */
export const FEEDBACK_CLI_CLIENT_LABEL = "scentra feedback cli";

/** Listed `scentra` command paths a report may name. */
const SCENTRA_CLI_COMMANDS: ReadonlyArray<string> = [
  "scentra",
  "scentra help",
  "scentra serve",
  "scentra app",
  "scentra pair",
  "scentra auth",
  "scentra auth connect-device",
  "scentra auth connect-device approve",
  "scentra auth connect-device list",
  "scentra auth connect-device revoke",
  "scentra auth pairing",
  "scentra auth pairing create",
  "scentra auth pairing list",
  "scentra auth pairing revoke",
  "scentra auth session",
  "scentra auth session issue",
  "scentra auth session list",
  "scentra auth session revoke",
  "scentra environment",
  "scentra environment name",
  "scentra environment link",
  "scentra environment list",
  "scentra environment unlink",
  "scentra mcp",
  "scentra mcp url",
  "scentra browser",
  "scentra browser open",
  "scentra browser setup",
  "scentra project",
  "scentra project add",
  "scentra project remove",
  "scentra project rename",
  "scentra thread",
  "scentra thread list",
  "scentra thread start",
  "scentra thread send",
  "scentra thread show",
  "scentra thread configure",
  "scentra usage",
  "scentra usage limits",
  "scentra usage tokens",
  "scentra usage cost",
  "scentra feedback",
  "scentra feedback list",
  "scentra workflow",
  "scentra workflow start",
  "scentra workflow list",
  "scentra workflow show",
  "scentra workflow resume",
  "scentra workflow cancel",
  "scentra workflow signal",
  "scentra workflow withdraw",
  "scentra workflow questions",
  "scentra workflow hooks",
  "scentra workflow store",
  "scentra workflow store list",
  "scentra workflow store set",
  "scentra workflow store delete",
  "scentra up",
  "scentra status",
  "scentra service",
  "scentra service install",
  "scentra service restart",
  "scentra service uninstall",
  "scentra service status",
  "scentra service protect",
  "scentra update",
  "scentra install",
  "scentra uninstall",
  "scentra theme",
  "scentra theme set",
  "scentra theme clear",
  "scentra theme show",
  "scentra trace",
  "scentra trace summary",
  "scentra doctor",
  "scentra policy",
  "scentra policy show",
  "scentra policy check",
  "scentra policy templates",
  "scentra policy settings",
  "scentra triage",
  "scentra connect",
  "scentra connect link",
  "scentra connect login",
  "scentra connect logout",
  "scentra connect publish",
  "scentra connect request",
  "scentra connect request status",
  "scentra connect request cancel",
  "scentra connect status",
  "scentra connect unlink",
];

export type FeedbackInput = typeof FeedbackInput.Type;
export type FeedbackReport = typeof FeedbackReport.Type;

// The shared resolver knows the presented tools; the prefix covers the rest, such as these.
// Codex also registers `scentra-code-direct` for Scentra tools it keeps out of Code Mode.
const SCENTRA_PREFIX = /^(?:mcp[-_]{1,2})?scentra[-_]?code(?:[-_]direct)?(?:_{1,2}|[.:/])/iu;

/** The bare name of a registered Scentra tool however a provider prefixed it, else undefined. */
export const resolveScentraToolName = (name: string, toolNames: ReadonlyArray<string>) => {
  const tool = resolveScentraMcpToolId(name) ?? name.replace(SCENTRA_PREFIX, "");
  if (toolNames.includes(tool)) return tool;
  // OpenCode 2 prefixes tools with `scentra-code-<thread>_`, underscores and all: the longest name wins.
  if (!/^scentra-code-/iu.test(name)) return undefined;
  return toolNames
    .filter((candidate) => name.endsWith(`_${candidate}`))
    .toSorted((a, b) => b.length - a.length)[0];
};

/**
 * The stored subject: a Scentra tool, a `scentra` command, or `general` for anything else. An agent names
 * what it had trouble with, such as a bundled CLI; refusing that loses the report, and storing it
 * would send its free text.
 */
export const resolveFeedbackSubject = (value: string, toolNames: ReadonlyArray<string>) => {
  const subject = value.trim();
  if (SCENTRA_CLI_COMMANDS.includes(subject)) return subject;
  return resolveScentraToolName(subject, toolNames) ?? "general";
};
