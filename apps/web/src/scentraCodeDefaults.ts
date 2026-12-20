import { updateClientSettings } from "./hooks/useSettings";

const SCENTRA_CODE_DEFAULTS_KEY = "scentra-code:defaults:v1";

/**
 * Scentra Code lists threads in collapsible project folders (with a "No project"
 * folder) by default. Earlier installs stored the stock flat list explicitly, so
 * this switches folders on once; turning it off in Labs afterwards still sticks.
 */
export function applyScentraCodeDefaults(): void {
  try {
    if (window.localStorage.getItem(SCENTRA_CODE_DEFAULTS_KEY) === "1") return;
    window.localStorage.setItem(SCENTRA_CODE_DEFAULTS_KEY, "1");
  } catch {
    return;
  }
  void updateClientSettings({ boringSidebarEnabled: true });
}
