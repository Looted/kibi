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

/**
 * Opt-in local record of shadow-mode answers, for maintainers who evaluate a
 * provider: what it answered next to the built-in, for real project text.
 * Off unless KIBI_SHADOW_LOG is 1; a workspace env file cannot set it. The
 * file holds requirement text, stays in the project's ignored local state and
 * is never sent anywhere.
 */

import {
  appendFileSync,
  lstatSync,
  mkdirSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import type { PluginProviderStamp } from "@getkibi/plugin-sdk";

export const SHADOW_LOG_ENV = "KIBI_SHADOW_LOG";
/** Under `.kb/briefs/`, which Kibi already ignores in Git and never indexes. */
export const SHADOW_LOG_PATH = ".kb/briefs/shadow/answers.jsonl";
/** At this size the file is renamed to `answers.jsonl.1`, replacing the last. */
export const SHADOW_LOG_MAX_BYTES = 5 * 1024 * 1024;
const MAX_STRING_LENGTH = 2000;

export type ShadowAnswer = Readonly<{
  itemId: string;
  /** The item as the provider saw it. */
  input: unknown;
  /** null when the built-in gave no answer for this item. */
  builtin: unknown;
  shadow: unknown;
  confidence: number | null;
}>;

export type ShadowLog = (
  stamp: PluginProviderStamp,
  answers: readonly ShadowAnswer[],
) => void;

function truncate(_key: string, value: unknown): unknown {
  return typeof value === "string" && value.length > MAX_STRING_LENGTH
    ? value.slice(0, MAX_STRING_LENGTH)
    : value;
}

function sizeOf(file: string): number {
  try {
    const stats = lstatSync(file);
    // A link could point the append anywhere; a checkout controls its files.
    if (!stats.isFile()) throw new Error(`${file} is not a regular file`);
    return stats.size;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw error;
  }
}

function append(workspaceRoot: string, lines: readonly string[]): void {
  const file = path.join(workspaceRoot, SHADOW_LOG_PATH);
  const directory = path.dirname(file);
  // Never creates a knowledge base in a project that has none.
  lstatSync(path.join(workspaceRoot, ".kb"));
  mkdirSync(directory, { recursive: true });
  const expected = path.join(
    realpathSync(workspaceRoot),
    path.dirname(SHADOW_LOG_PATH),
  );
  if (realpathSync(directory) !== expected)
    throw new Error(`${directory} leads outside its place in the workspace`);
  try {
    // Keeps the log out of Git even where .kb/briefs/ is not ignored yet.
    writeFileSync(path.join(directory, ".gitignore"), "*\n", { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  let size = sizeOf(file);
  for (const line of lines) {
    const bytes = Buffer.byteLength(line);
    if (bytes > SHADOW_LOG_MAX_BYTES) continue;
    if (size + bytes > SHADOW_LOG_MAX_BYTES) {
      renameSync(file, `${file}.1`);
      size = 0;
    }
    appendFileSync(file, line, { mode: 0o600 });
    size += bytes;
  }
}

/**
 * The log for one operation, or undefined while logging is off, so callers
 * build no records. Writing is best effort: it never fails the operation.
 */
export function createShadowLog(
  context: Readonly<{ workspaceRoot: string; clock?: () => Date }> | undefined,
  operation: string,
): ShadowLog | undefined {
  if (!context || process.env[SHADOW_LOG_ENV] !== "1") return undefined;
  return (stamp, answers) => {
    try {
      const at = (context.clock?.() ?? new Date()).toISOString();
      const lines = answers.map((answer) => {
        const entry = {
          at,
          operation,
          capability: stamp.capability,
          pluginId: stamp.pluginId,
          pluginVersion: stamp.pluginVersion,
          ...(stamp.model ? { model: stamp.model } : {}),
          ...answer,
          agree:
            answer.builtin === null
              ? null
              : JSON.stringify(answer.builtin) ===
                JSON.stringify(answer.shadow),
        };
        return `${JSON.stringify(entry, truncate)}\n`;
      });
      if (lines.length > 0) append(context.workspaceRoot, lines);
    } catch (error) {
      process.stderr.write(
        `[kibi] shadow log not written: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  };
}
