import { createHash } from "node:crypto";
import path from "node:path";

/**
 * Where a Windows daemon of the previous release kept its pid file or start
 * lock: a name hashed from the workspace and branch, not from the pipe. The
 * client still reads both for one release, so an upgrade waits for such a
 * daemon to finish saving instead of starting a second writer beside it.
 * Empty, which names no file, on other platforms: their names did not change.
 */
export function legacyWindowsSidecarPath(
  runtimeDirectory: () => string,
  workspaceRoot: string,
  branch: string,
  suffix: ".pid" | ".start.lock",
  platform: NodeJS.Platform = process.platform,
): string {
  if (platform !== "win32") return "";
  const key = createHash("sha256")
    .update(`${path.resolve(workspaceRoot)}\0${branch}`)
    .digest("hex");
  return path.join(runtimeDirectory(), `kibi-${key}${suffix}`);
}
