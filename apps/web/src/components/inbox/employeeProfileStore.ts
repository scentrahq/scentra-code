import type { EnvironmentId, ThreadId } from "@scentra/contracts";
import { useSyncExternalStore } from "react";

/** The thread whose employee profile is open, anywhere in the app. */
export interface EmployeeProfileTarget {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}

interface ProfileState {
  /** The employee picked by clicking an avatar; the dock shows the open chat's otherwise. */
  readonly target: EmployeeProfileTarget | null;
  /** Counts picks, so the dock can tell a pick from before the last chat switch. */
  readonly pick: number;
  /** Whether the profile panel on the right is open. */
  readonly dockOpen: boolean;
}

const DOCK_KEY = "scentra-code:profile-dock-open";

function readDockOpen(): boolean {
  try {
    return globalThis.localStorage?.getItem(DOCK_KEY) !== "false";
  } catch {
    return true;
  }
}

function writeDockOpen(open: boolean) {
  try {
    globalThis.localStorage?.setItem(DOCK_KEY, open ? "true" : "false");
  } catch {
    // The panel just reopens next launch.
  }
}

let state: ProfileState = { target: null, pick: 0, dockOpen: readDockOpen() };
const listeners = new Set<() => void>();

function set(next: ProfileState) {
  state = next;
  for (const listener of listeners) listener();
}

/** Shows an employee's profile: in the panel on the right, or a sheet on small screens. */
export function openEmployeeProfile(target: EmployeeProfileTarget): void {
  if (!state.dockOpen) writeDockOpen(true);
  set({ target, pick: state.pick + 1, dockOpen: true });
}

/** Closes the small-screen sheet; the panel goes back to following the open chat. */
export function closeEmployeeProfile(): void {
  if (state.target === null) return;
  set({ ...state, target: null });
}

export function setProfileDockOpen(open: boolean): void {
  writeDockOpen(open);
  set({ ...state, dockOpen: open, target: open ? state.target : null });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => state;

export function useEmployeeProfileState(): ProfileState {
  return useSyncExternalStore(subscribe, read, read);
}

export function useEmployeeProfileTarget(): EmployeeProfileTarget | null {
  return useEmployeeProfileState().target;
}
