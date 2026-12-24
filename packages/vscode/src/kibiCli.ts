/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/
import {
  type ExecFileOptionsWithStringEncoding,
  execFile,
} from "node:child_process";

export type KibiExec = (
  file: string,
  args: string[],
  options: ExecFileOptionsWithStringEncoding,
) => Promise<string>;

/** Run a command without blocking the extension host; resolves to stdout. */
export const execKibi: KibiExec = (file, args, options) =>
  new Promise((resolve, reject) => {
    const child = execFile(file, args, options, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
    // The CLI reads no input, so no candidate may sit waiting for some.
    child.stdin?.end();
  });

// Nothing cmd.exe expands, splits on or treats as an operator.
const CMD_SAFE = /^[A-Za-z0-9._:#/-]+$/;

/** Whether an argument may be put on a cmd.exe command line unquoted. */
export function isCmdSafeArgument(arg: string): boolean {
  return CMD_SAFE.test(arg);
}

/**
 * Run `kibi <args>` and parse its JSON output, trying `kibi` on PATH and then
 * the source checkout's CLI. Returns undefined when every candidate fails or
 * the signal aborts, which also ends the running command.
 */
export async function queryKibi<T>(
  args: string[],
  workspaceRoot: string,
  exec: KibiExec = execKibi,
  signal?: AbortSignal,
): Promise<T | undefined> {
  const options: ExecFileOptionsWithStringEncoding = {
    cwd: workspaceRoot,
    encoding: "utf8",
    timeout: 10000,
    signal,
  };
  const candidates: Array<Parameters<KibiExec>> = [["kibi", args, options]];
  // An npm global install on Windows provides only `kibi.cmd`, which needs a
  // shell. Arguments are never quoted into it: an unsafe one skips the shim.
  if (process.platform === "win32" && args.every(isCmdSafeArgument)) {
    candidates.push([
      "kibi.cmd",
      args,
      {
        ...options,
        shell: true,
        // Keeps cmd.exe from running a `kibi.cmd` found in the workspace.
        env: { ...process.env, NoDefaultCurrentDirectoryInExePath: "1" },
      },
    ]);
  }
  candidates.push(["bun", ["run", "packages/cli/bin/kibi", ...args], options]);

  for (const candidate of candidates) {
    if (signal?.aborted) break;
    try {
      return JSON.parse(await exec(...candidate)) as T;
    } catch {
      // ignore, try next candidate
    }
  }
  return undefined;
}
