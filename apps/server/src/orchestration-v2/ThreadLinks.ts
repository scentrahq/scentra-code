/**
 * Scentra Code: which files a thread's own agent edited, so code review can leave out other
 * agents' edits in a shared checkout. Who directs whom lives in CrewActivity.ts.
 */
import type {
  OrchestrationV2GetThreadEditedPathsInput,
  OrchestrationV2ThreadEditedPaths,
} from "@scentra/contracts";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

const MAX_PATHS_PER_RUN = 400;
const COMMAND_TEXT_LENGTH = 8000;

/** A file name with an extension, or a path with at least one slash. */
const PATH_TOKEN =
  /(?:[\w.@~+-]*\/)*[\w@+-][\w.@+-]*\.[A-Za-z0-9]{1,10}\b|(?:[\w.@~+-]+\/)+[\w.@+-]+\/?/g;

/** Paths a shell command names, minus URLs and flags. */
export function commandPathHints(command: string): ReadonlyArray<string> {
  const hints = new Set<string>();
  const withoutUrls = command.replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, " ");
  for (const match of withoutUrls.matchAll(PATH_TOKEN)) {
    const token = match[0].replace(/^\.\//, "");
    if (token.length < 3 || token.startsWith("-")) continue;
    hints.add(token);
  }
  return [...hints];
}

interface EditedItemRow {
  readonly run_id: string;
  readonly type: string;
  readonly file_name: string | null;
  readonly command: string | null;
}

/**
 * Per run, what the thread's own agent touched: its edit tools' files, then the paths its
 * shell commands named. The client keeps a turn's checkpoint files that match one.
 */
export const readThreadEditedPaths = Effect.fn("ThreadLinks.readEditedPaths")(function* (
  sql: SqlClient.SqlClient,
  input: OrchestrationV2GetThreadEditedPathsInput,
) {
  const rows = yield* sql<EditedItemRow>`
    SELECT
      run_id,
      type,
      json_extract(payload_json, '$.fileName') AS file_name,
      substr(json_extract(payload_json, '$.input'), 1, ${COMMAND_TEXT_LENGTH}) AS command
    FROM orchestration_v2_projection_turn_items
    WHERE thread_id = ${input.threadId}
      AND type IN ('file_change', 'command_execution')
      AND run_id IS NOT NULL
  `;
  const runs = new Map<string, Set<string>>();
  for (const row of rows) {
    const paths = runs.get(row.run_id) ?? new Set<string>();
    if (row.type === "file_change" && row.file_name) paths.add(row.file_name);
    if (row.type === "command_execution" && row.command) {
      for (const hint of commandPathHints(row.command)) {
        if (paths.size >= MAX_PATHS_PER_RUN) break;
        paths.add(hint);
      }
    }
    runs.set(row.run_id, paths);
  }
  return {
    runs: Object.fromEntries([...runs].map(([runId, paths]) => [runId, [...paths]])),
  } satisfies OrchestrationV2ThreadEditedPaths;
});
