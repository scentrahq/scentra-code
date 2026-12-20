import * as Option from "effect/Option";

export type JoinPath = (first: string, ...segments: string[]) => string;

function normalizeConfiguredBaseDir(scentraHome: Option.Option<string>): Option.Option<string> {
  if (Option.isNone(scentraHome)) {
    return Option.none();
  }
  const trimmed = scentraHome.value.trim();
  return trimmed.length > 0 ? Option.some(trimmed) : Option.none();
}

export function resolveDesktopBaseDir(input: {
  readonly homeDirectory: string;
  readonly joinPath: JoinPath;
  readonly scentraHome: Option.Option<string>;
}): string {
  return Option.getOrElse(normalizeConfiguredBaseDir(input.scentraHome), () =>
    // Fork: a separate home so Scentra Code never shares ~/.scentra with Scentra Code.
    input.joinPath(input.homeDirectory, ".scentra-code"),
  );
}

export function resolveDesktopStateDir(input: {
  readonly baseDir: string;
  readonly isDevelopment: boolean;
  readonly joinPath: JoinPath;
  readonly scentraHome: Option.Option<string>;
}): string {
  const useDevSubdir =
    input.isDevelopment && Option.isNone(normalizeConfiguredBaseDir(input.scentraHome));
  return input.joinPath(input.baseDir, useDevSubdir ? "dev" : "userdata");
}
