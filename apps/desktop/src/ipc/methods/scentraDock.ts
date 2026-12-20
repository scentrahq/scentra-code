import * as Electron from "electron";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as HostProcess from "@scentra/shared/HostProcess";

import * as DesktopEnvironment from "../../app/DesktopEnvironment.ts";
import * as DesktopWindow from "../../window/DesktopWindow.ts";
import { createScentraNotch } from "../../window/ScentraNotch.ts";
import * as DesktopIpc from "../DesktopIpc.ts";
import { SET_SCENTRA_DOCK_CHANNEL } from "../channels.ts";

const Label = Schema.String.check(Schema.isMaxLength(300));
const Action = Schema.String.check(Schema.isMaxLength(2_000), Schema.isPattern(/^scentra-dock:/));
const Icon = Schema.String.check(
  Schema.isMaxLength(16_384),
  Schema.isPattern(/^data:image\/png;base64,[a-z0-9+/]+={0,2}$/i),
);

const DockLeaf = Schema.Struct({
  label: Label,
  action: Schema.NullOr(Action),
  reveal: Schema.Boolean,
  icon: Schema.NullOr(Icon),
});

const DockItem = Schema.Struct({
  label: Label,
  action: Schema.NullOr(Action),
  reveal: Schema.Boolean,
  icon: Schema.NullOr(Icon),
  children: Schema.optional(Schema.Array(DockLeaf).check(Schema.isMaxLength(60))),
});

const NotchPerson = Schema.Struct({
  id: Schema.String.check(Schema.isMaxLength(600)),
  name: Label,
  job: Label,
  status: Schema.Literals(["input", "failed", "working", "done"]),
  statusLabel: Label,
  peek: Label,
  icon: Schema.NullOr(Icon),
  action: Action,
});

const NotchState = Schema.Struct({
  enabled: Schema.Boolean,
  title: Label,
  empty: Label,
  people: Schema.Array(NotchPerson).check(Schema.isMaxLength(12)),
  actions: Schema.Array(
    Schema.Struct({ label: Label, action: Action, reveal: Schema.Boolean }),
  ).check(Schema.isMaxLength(6)),
});

export const DockState = Schema.Struct({
  summary: Label,
  badge: Schema.String.check(Schema.isMaxLength(12)),
  tooltip: Label,
  openLabel: Label,
  quitLabel: Label,
  sections: Schema.Array(
    Schema.Struct({
      title: Schema.NullOr(Label),
      items: Schema.Array(DockItem).check(Schema.isMaxLength(60)),
    }),
  ).check(Schema.isMaxLength(12)),
  alerts: Schema.Array(Schema.String.check(Schema.isMaxLength(600))).check(Schema.isMaxLength(500)),
  notch: NotchState,
});

type DockLeafValue = typeof DockLeaf.Type;
type DockStateValue = typeof DockState.Type;

/** The menu bar icon: a pixel speech bubble with three dots, drawn as a macOS template image. */
export const BUBBLE = [
  "................",
  "................",
  "...XXXXXXXXXX...",
  "..XXXXXXXXXXXX..",
  ".XXXXXXXXXXXXXX.",
  ".XXXXXXXXXXXXXX.",
  ".XX..XX..XX..XX.",
  ".XX..XX..XX..XX.",
  ".XXXXXXXXXXXXXX.",
  ".XXXXXXXXXXXXXX.",
  "..XXXXXXXXXXXX..",
  "...XXXXXXXXXX...",
  "...XXX..........",
  "..XX............",
  ".X..............",
  "................",
];

export function pixelBitmap(rows: ReadonlyArray<string>, scale: number): Buffer {
  const size = rows.length * scale;
  const bitmap = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (rows[Math.floor(y / scale)]?.[Math.floor(x / scale)] !== "X") continue;
      // BGRA: black, fully opaque; macOS tints template images for light and dark menu bars.
      bitmap[(y * size + x) * 4 + 3] = 255;
    }
  }
  return bitmap;
}

function trayIcon(): Electron.NativeImage {
  const image = Electron.nativeImage.createFromBitmap(pixelBitmap(BUBBLE, 1), {
    width: 16,
    height: 16,
    scaleFactor: 1,
  });
  image.addRepresentation({
    scaleFactor: 2,
    width: 32,
    height: 32,
    buffer: pixelBitmap(BUBBLE, 2),
  });
  image.setTemplateImage(true);
  return image;
}

/** How the menus draw an icon and what picking a row does. */
export interface DockMenuRender {
  readonly icon: (dataUrl: string | null) => Electron.NativeImage | undefined;
  readonly pick: (action: string, reveal: boolean) => void;
}

function leafItem(
  item: DockLeafValue,
  render: DockMenuRender,
): Electron.MenuItemConstructorOptions {
  const action = item.action;
  const icon = render.icon(item.icon);
  return {
    label: item.label,
    ...(icon ? { icon } : {}),
    enabled: action !== null,
    ...(action === null ? {} : { click: () => render.pick(action, item.reveal) }),
  };
}

/** The Dock menu: the summary line, then each non-empty section under its title. */
export function dockMenuTemplate(
  state: DockStateValue,
  render: DockMenuRender,
): Electron.MenuItemConstructorOptions[] {
  const items: Electron.MenuItemConstructorOptions[] = [{ label: state.summary, enabled: false }];
  for (const section of state.sections) {
    if (section.items.length === 0) continue;
    items.push({ type: "separator" });
    if (section.title !== null) items.push({ label: section.title, enabled: false });
    for (const item of section.items) {
      if (item.children && item.children.length > 0) {
        const icon = render.icon(item.icon);
        items.push({
          label: item.label,
          ...(icon ? { icon } : {}),
          submenu: item.children.map((child) => leafItem(child, render)),
        });
      } else {
        items.push(leafItem(item, render));
      }
    }
  }
  return items;
}

/** The menu bar menu: open the app, the Dock menu's rows, then quit. */
export function trayMenuTemplate(
  state: DockStateValue,
  items: ReadonlyArray<Electron.MenuItemConstructorOptions>,
  openApp: () => void,
): Electron.MenuItemConstructorOptions[] {
  return [
    { label: state.openLabel, click: openApp },
    { type: "separator" },
    ...items,
    { type: "separator" },
    { label: state.quitLabel, role: "quit" },
  ];
}

/** Who needs you now but didn't last time; nobody on the first update. */
export function newAlerts(
  previous: ReadonlySet<string> | null,
  next: ReadonlyArray<string>,
): ReadonlyArray<string> {
  return previous === null ? [] : next.filter((key) => !previous.has(key));
}

/**
 * Scentra Code's Dock menu and menu bar status item. The app window sends who needs you, who is
 * at work, failed scheduled jobs and upcoming reminders, every label already written; this draws
 * both menus from it and sends each pick back to the window. A new employee needing you bounces
 * the Dock icon once while the app is in the background.
 */
export const installScentraDock = Effect.fn("desktop.ipc.installScentraDock")(function* () {
  const platform = yield* HostProcess.Platform;
  if (platform !== "darwin") return;
  const ipc = yield* DesktopIpc.DesktopIpc;
  const desktopWindow = yield* DesktopWindow.DesktopWindow;
  const runFork = Effect.runForkWith(yield* Effect.context<never>());

  const icons = new Map<string, Electron.NativeImage>();
  const iconFor = (dataUrl: string | null): Electron.NativeImage | undefined => {
    if (dataUrl === null) return undefined;
    const cached = icons.get(dataUrl);
    if (cached) return cached;
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const image = Electron.nativeImage.createFromBuffer(Buffer.from(base64, "base64"), {
      scaleFactor: 2,
    });
    if (image.isEmpty()) return undefined;
    if (icons.size > 400) icons.clear();
    icons.set(dataUrl, image);
    return image;
  };

  const pick = (action: string, reveal: boolean) => {
    runFork(
      desktopWindow
        .dispatchMenuAction(action, { reveal })
        .pipe(Effect.catchCause((cause) => Effect.logWarning("Scentra dock action failed", cause))),
    );
  };

  const render = { icon: iconFor, pick };
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  const notch = createScentraNotch(
    environment.path.join(environment.dirname, "scentra-notch-preload.cjs"),
    pick,
  );
  let tray: Electron.Tray | null = null;
  let alerted: ReadonlySet<string> | null = null;

  const apply = (state: DockStateValue) => {
    const items = dockMenuTemplate(state, render);
    Electron.app.dock?.setMenu(Electron.Menu.buildFromTemplate(items));
    if (tray === null || tray.isDestroyed()) tray = new Electron.Tray(trayIcon());
    tray.setToolTip(state.tooltip);
    tray.setTitle(state.badge.length > 0 ? ` ${state.badge}` : "", {
      fontType: "monospacedDigit",
    });
    tray.setContextMenu(
      Electron.Menu.buildFromTemplate(
        trayMenuTemplate(state, items, () => runFork(desktopWindow.activate)),
      ),
    );

    notch.update(state.notch);

    const fresh = newAlerts(alerted, state.alerts);
    alerted = new Set(state.alerts);
    if (fresh.length > 0 && Electron.BrowserWindow.getFocusedWindow() === null) {
      Electron.app.dock?.bounce("informational");
    }
  };

  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: SET_SCENTRA_DOCK_CHANNEL,
      payload: DockState,
      result: Schema.Void,
      handler: (state) =>
        Effect.sync(() => apply(state)).pipe(
          Effect.catchCause((cause) =>
            Effect.logWarning("Could not update the Scentra dock", cause),
          ),
        ),
    }),
  );
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      notch.destroy();
      tray?.destroy();
      tray = null;
      Electron.app.dock?.setMenu(Electron.Menu.buildFromTemplate([]));
    }),
  );
});
