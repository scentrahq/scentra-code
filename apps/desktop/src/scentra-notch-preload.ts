import { contextBridge, ipcRenderer } from "electron";

import { SCENTRA_NOTCH_EVENT_CHANNEL, SCENTRA_NOTCH_STATE_CHANNEL } from "./ipc/channels.ts";

// The notch island's page: it receives what to show and reports picks and hover.
contextBridge.exposeInMainWorld("scentraNotch", {
  onState: (listener: (state: unknown) => void) => {
    ipcRenderer.on(SCENTRA_NOTCH_STATE_CHANNEL, (_event, state: unknown) => listener(state));
  },
  pick: (action: string) => ipcRenderer.send(SCENTRA_NOTCH_EVENT_CHANNEL, { type: "pick", action }),
  setInteractive: (value: boolean) =>
    ipcRenderer.send(SCENTRA_NOTCH_EVENT_CHANNEL, { type: "interactive", value }),
  ready: () => ipcRenderer.send(SCENTRA_NOTCH_EVENT_CHANNEL, { type: "ready" }),
});
