// Scentra Code: makes Electron's built-in default app open Scentra Code when the bundle starts
// with no app path (from the Dock, Spotlight or Finder) instead of showing its welcome page.
// Usage: node patch-default-app.mjs <default_app.asar> <main entry>
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const [archivePath, entry] = process.argv.slice(2);
if (!archivePath || !entry) {
  console.error("usage: patch-default-app.mjs <default_app.asar> <main entry>");
  process.exit(1);
}

const repoRoot = NodePath.resolve(
  NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)),
  "../../..",
);
const pnpmDir = NodePath.join(repoRoot, "node_modules", ".pnpm");
const asarPackage = NodeFS.existsSync(pnpmDir)
  ? NodeFS.readdirSync(pnpmDir)
      .filter((name) => name.startsWith("@electron+asar@"))
      .toSorted()
      .at(-1)
  : undefined;
if (asarPackage === undefined) {
  console.warn("[patch-default-app] @electron/asar not found; the bundle still needs an app path.");
  process.exit(0);
}
const asar = await import(
  NodeURL.pathToFileURL(
    NodePath.join(pnpmDir, asarPackage, "node_modules", "@electron", "asar", "lib", "asar.js"),
  ).href
);

const MARKER = "// Start the specified app if there is one specified in command line";
const PATCH_TAG = "// Scentra Code: with no app path";
const workDir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "scentra-default-app-"));
try {
  asar.extractAll(archivePath, workDir);
  const mainPath = NodePath.join(workDir, "main.js");
  const source = NodeFS.readFileSync(mainPath, "utf8");
  if (source.includes(PATCH_TAG)) process.exit(0);
  if (!source.includes(MARKER)) {
    console.warn("[patch-default-app] Electron's default app changed; leaving it as is.");
    process.exit(0);
  }
  const patch = [
    `${PATCH_TAG}, open Scentra Code rather than the welcome page.`,
    `if (!option.file && !option.version && !option.abi && !option.interactive) option.file = ${JSON.stringify(entry)};`,
    "",
  ].join("\n");
  NodeFS.writeFileSync(mainPath, source.replace(MARKER, `${patch}${MARKER}`));
  NodeFS.rmSync(archivePath);
  await asar.createPackage(workDir, archivePath);
} finally {
  NodeFS.rmSync(workDir, { recursive: true, force: true });
}
