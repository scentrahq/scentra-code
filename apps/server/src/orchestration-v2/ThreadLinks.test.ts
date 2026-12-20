import { describe, expect, it } from "@effect/vitest";

import { commandPathHints } from "./ThreadLinks.ts";

describe("commandPathHints", () => {
  it("finds written files and folders, not flags or URLs", () => {
    const hints = commandPathHints(
      "mkdir -p streams/social/queue && cat > ./streams/social/queue/plan-dec18.md <<'EOF'\nhi\nEOF\ncurl -s https://example.com/a.json -o out.json --max-time 5",
    );
    expect(hints).toContain("streams/social/queue");
    expect(hints).toContain("streams/social/queue/plan-dec18.md");
    expect(hints).toContain("out.json");
    expect(hints.some((hint) => hint.includes("example.com"))).toBe(false);
    expect(hints.some((hint) => hint.startsWith("-"))).toBe(false);
  });

  it("keeps absolute paths", () => {
    expect(commandPathHints("python3 /Users/me/repo/scripts/run.py")).toContain(
      "/Users/me/repo/scripts/run.py",
    );
  });
});
