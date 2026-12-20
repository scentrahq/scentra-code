import type { PullRequestChangeBreakdown } from "@scentra/contracts";
import { summarizeChangedFiles } from "@scentra/shared/changedFileKind";
import type { ProviderFileStats } from "@scentra/source-control-core/server/PullRequestProvider";

export function toChangeBreakdown(stats: ProviderFileStats): PullRequestChangeBreakdown {
  if (stats.truncated) return null;
  return summarizeChangedFiles(stats.files);
}
