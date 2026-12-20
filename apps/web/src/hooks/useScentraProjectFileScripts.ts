import {
  SCENTRA_PROJECT_FILE_NAME,
  type EnvironmentId,
  type ScentraProjectFile,
  type ScentraProjectFileScript,
} from "@scentra/contracts";
import { parseScentraProjectFile } from "@scentra/shared/scentraProjectFile";

import { useProjectFileQuery } from "~/components/files/projectFilesQueryState";

const NO_SCRIPTS: ReadonlyArray<ScentraProjectFileScript> = [];

export interface ScentraProjectFileState {
  status: "loading" | "missing" | "invalid" | "valid";
  file: ScentraProjectFile | null;
  scripts: ReadonlyArray<ScentraProjectFileScript>;
  refresh: () => void;
}

export function useScentraProjectFileState(
  environmentId: EnvironmentId,
  cwd: string | null,
): ScentraProjectFileState {
  const query = useProjectFileQuery(
    environmentId,
    cwd ?? "",
    SCENTRA_PROJECT_FILE_NAME,
    cwd !== null,
  );
  const contents = query.data && !query.data.truncated ? query.data.contents : null;
  const isPending = query.isPending;
  const refresh = query.refresh;
  if (contents === null) {
    return {
      status: isPending ? "loading" : "missing",
      file: null,
      scripts: NO_SCRIPTS,
      refresh,
    } as const;
  }
  const file = parseScentraProjectFile(contents);
  if (file === null) {
    return { status: "invalid", file: null, scripts: NO_SCRIPTS, refresh } as const;
  }
  return { status: "valid", file, scripts: file.scripts ?? NO_SCRIPTS, refresh } as const;
}
