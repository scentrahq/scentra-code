import * as Electron from "electron";

import { SCENTRA_NOTCH_EVENT_CHANNEL, SCENTRA_NOTCH_STATE_CHANNEL } from "../ipc/channels.ts";
import {
  NOTCH_WINDOW_HEIGHT,
  NOTCH_WINDOW_WIDTH,
  notchPageHtml,
  type NotchGeometry,
} from "./scentraNotchPage.ts";

interface NotchAction {
  readonly action: string;
  readonly reveal: boolean;
}

/** What the island needs from the app window's notch state to route a pick. */
export interface NotchContent {
  readonly enabled: boolean;
  readonly people: ReadonlyArray<{ readonly action: string }>;
  readonly actions: ReadonlyArray<NotchAction>;
}

interface DisplayFrame {
  readonly bounds: { readonly x: number; readonly y: number; readonly width: number };
  readonly workArea: { readonly y: number };
}

/**
 * Where the island goes on a display. A menu bar taller than 30pt means a notched MacBook
 * screen; the notch is about an eighth of the screen's width in points at any scaling.
 */
export function notchPlacement(display: DisplayFrame): NotchGeometry & {
  readonly x: number;
  readonly y: number;
} {
  const barHeight = display.workArea.y - display.bounds.y;
  const notched = barHeight >= 30;
  return {
    notchWidth: notched ? Math.round(Math.min(240, Math.max(180, display.bounds.width * 0.12))) : 0,
    barHeight: barHeight > 0 ? barHeight : 24,
    x: display.bounds.x + Math.round((display.bounds.width - NOTCH_WINDOW_WIDTH) / 2),
    y: display.bounds.y,
  };
}

/** A pick from the island counts only when it's one the island was given. */
export function notchPickReveal(content: NotchContent | null, action: string): boolean | null {
  if (content === null || !action.startsWith("scentra-dock:")) return null;
  if (content.people.some((person) => person.action === action)) return true;
  return content.actions.find((item) => item.action === action)?.reveal ?? null;
}

export interface ScentraNotchWindow {
  readonly update: (content: NotchContent) => void;
  readonly destroy: () => void;
}

/**
 * The Dynamic Island–style window over the MacBook notch: transparent, always on top, never
 * focused, and click-through except where the island is while you hover it. It sits on the
 * built-in screen, else the main one, and moves when displays change.
 */
export function createScentraNotch(
  preload: string,
  onPick: (action: string, reveal: boolean) => void,
): ScentraNotchWindow {
  let window: Electron.BrowserWindow | null = null;
  let content: NotchContent | null = null;
  let placedFor = "";

  const send = () => {
    if (window && !window.isDestroyed() && content) {
      window.webContents.send(SCENTRA_NOTCH_STATE_CHANNEL, content);
    }
  };

  const build = () => {
    const display =
      Electron.screen.getAllDisplays().find((candidate) => candidate.internal) ??
      Electron.screen.getPrimaryDisplay();
    const placement = notchPlacement(display);
    const key = JSON.stringify(placement);
    if (window && !window.isDestroyed() && key === placedFor) return;
    window?.destroy();
    placedFor = key;
    const created = new Electron.BrowserWindow({
      width: NOTCH_WINDOW_WIDTH,
      height: NOTCH_WINDOW_HEIGHT,
      x: placement.x,
      y: placement.y,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: "#00000000",
      hasShadow: false,
      roundedCorners: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      enableLargerThanScreen: true,
      type: "panel",
      webPreferences: {
        preload,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    window = created;
    created.setAlwaysOnTop(true, "screen-saver");
    created.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    created.setIgnoreMouseEvents(true, { forward: true });
    // Frameless and larger-than-screen, so macOS leaves it over the menu bar where it's placed.
    created.setBounds({
      x: placement.x,
      y: placement.y,
      width: NOTCH_WINDOW_WIDTH,
      height: NOTCH_WINDOW_HEIGHT,
    });
    created.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    created.webContents.on("will-navigate", (event) => event.preventDefault());
    created.once("ready-to-show", () => {
      if (!created.isDestroyed()) created.showInactive();
    });
    void created
      .loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(notchPageHtml(placement))}`)
      .catch(() => undefined);
  };

  const onEvent = (event: Electron.IpcMainEvent, message: unknown) => {
    if (!window || window.isDestroyed() || event.sender !== window.webContents) return;
    if (typeof message !== "object" || message === null || !("type" in message)) return;
    if (message.type === "ready") send();
    else if (message.type === "interactive" && "value" in message) {
      window.setIgnoreMouseEvents(message.value !== true, { forward: true });
    } else if (
      message.type === "pick" &&
      "action" in message &&
      typeof message.action === "string"
    ) {
      const reveal = notchPickReveal(content, message.action);
      if (reveal !== null) onPick(message.action, reveal);
    }
  };
  const replace = () => {
    if (content?.enabled) build();
  };

  Electron.ipcMain.on(SCENTRA_NOTCH_EVENT_CHANNEL, onEvent);
  Electron.screen.on("display-metrics-changed", replace);
  Electron.screen.on("display-added", replace);
  Electron.screen.on("display-removed", replace);

  return {
    update: (next) => {
      content = next;
      if (!next.enabled) {
        window?.destroy();
        window = null;
        placedFor = "";
        return;
      }
      build();
      send();
    },
    destroy: () => {
      Electron.ipcMain.removeListener(SCENTRA_NOTCH_EVENT_CHANNEL, onEvent);
      Electron.screen.removeListener("display-metrics-changed", replace);
      Electron.screen.removeListener("display-added", replace);
      Electron.screen.removeListener("display-removed", replace);
      window?.destroy();
      window = null;
    },
  };
}
