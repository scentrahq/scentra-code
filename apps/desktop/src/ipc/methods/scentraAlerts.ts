import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";

import * as DesktopEnvironment from "../../app/DesktopEnvironment.ts";
import { SET_SCENTRA_ALERTS_CHANNEL } from "../channels.ts";
import * as DesktopIpc from "../DesktopIpc.ts";

const ScentraAlertThread = Schema.Struct({
  id: Schema.String.check(Schema.isMaxLength(512)),
  title: Schema.String.check(Schema.isMaxLength(1_000)),
  project: Schema.NullOr(Schema.String.check(Schema.isMaxLength(1_000))),
  status: Schema.Literals(["input", "failed", "done", "working"]),
  since: Schema.Number,
});

const ScentraAlerts = Schema.Struct({
  threads: Schema.Array(ScentraAlertThread).check(Schema.isMaxLength(500)),
});

const encodeAlertsFile = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.Literal(1),
      app: Schema.String,
      updatedAt: Schema.Number,
      threads: Schema.Array(ScentraAlertThread),
    }),
  ),
);

/** Scentra treats a file older than about two minutes as Scentra Code closed. */
const HEARTBEAT = Duration.seconds(30);

/**
 * Publishes the threads that need the user to `<stateDir>/scentra-alerts.json`, which the
 * Scentra desktop app lists in its Dock and menu bar menus. Rewritten atomically on every
 * change and on a heartbeat, and removed when the app's scope closes.
 */
export const installScentraAlerts = Effect.fn("desktop.ipc.installScentraAlerts")(function* () {
  const ipc = yield* DesktopIpc.DesktopIpc;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { stateDir } = yield* DesktopEnvironment.DesktopEnvironment;
  const filePath = path.join(stateDir, "scentra-alerts.json");
  const threads = yield* Ref.make<ReadonlyArray<typeof ScentraAlertThread.Type>>([]);

  const write = Effect.gen(function* () {
    const updatedAt = yield* Clock.currentTimeMillis;
    const body = yield* encodeAlertsFile({
      version: 1,
      app: "Scentra Code",
      updatedAt,
      threads: yield* Ref.get(threads),
    });
    const tempPath = `${filePath}.tmp`;
    yield* fs.writeFileString(tempPath, body);
    yield* fs.rename(tempPath, filePath);
  }).pipe(Effect.catch((error) => Effect.logWarning("Could not write Scentra alerts", error)));

  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: SET_SCENTRA_ALERTS_CHANNEL,
      payload: ScentraAlerts,
      result: Schema.Void,
      handler: (alerts) => Ref.set(threads, alerts.threads).pipe(Effect.andThen(write)),
    }),
  );
  yield* write;
  yield* Effect.forkScoped(write.pipe(Effect.repeat(Schedule.spaced(HEARTBEAT))));
  yield* Effect.addFinalizer(() => fs.remove(filePath, { force: true }).pipe(Effect.ignore));
});
