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

import { StringDecoder } from "node:string_decoder";

/**
 * Prolog goal that switches the child's standard streams and its default
 * file encoding to UTF-8. SWI-Prolog otherwise follows the process locale,
 * and under a POSIX locale every non-ASCII byte read from stdin becomes
 * U+FFFD, which the store then persists. It also moves the character-type
 * locale to UTF-8 where the system has one (`C.UTF-8`, else `en_US.UTF-8`, else
 * `UTF-8`, the first the system accepts; macOS has no `C.UTF-8`): file names are converted with
 * it, and a POSIX locale cannot represent a file name such as
 * `src/ünï.ts` (`exists_file/1` raises), so a record naming one made every
 * later status query, and with it every sync and check, fail. It also writes plain LF line ends:
 * on Windows SWI-Prolog writes CRLF to its standard streams, and the query
 * framing matches LF-terminated markers.
 */
export const PROLOG_UTF8_STREAMS_GOAL =
  "(member(Locale, ['C.UTF-8', 'en_US.UTF-8', 'UTF-8']), catch(setlocale(ctype, _, Locale), _, fail) -> true ; true), set_prolog_flag(encoding, utf8), set_stream(user_input, encoding(utf8)), set_stream(user_output, encoding(utf8)), set_stream(user_error, encoding(utf8)), set_stream(user_output, newline(posix)), set_stream(user_error, newline(posix))";

/** A locale name that selects UTF-8 (`C.UTF-8`, `en_US.utf8`, `UTF-8`). */
const UTF8_LOCALE = /utf-?8/i;

/**
 * Locale variables a SWI-Prolog child needs so that it can start in a
 * directory whose name is not ASCII. SWI-Prolog converts the working
 * directory with the process locale before it runs any goal, so
 * `PROLOG_UTF8_STREAMS_GOAL` comes too late: under a POSIX locale (no `LANG`,
 * or `LC_ALL=C`) it stops with `illegal_multibyte_sequence`, and the engine
 * never starts in a workspace such as `/home/zażółć/project`. Empty when the
 * locale in `env` already selects UTF-8 or the host is Windows; otherwise a
 * UTF-8 locale for the character type (and for `LC_ALL`, which would override
 * it, when that is set). A host without that locale keeps its own, as before.
 */
export function utf8LocaleEnv(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): Record<string, string> {
  if (platform === "win32") return {};
  const effective = [env.LC_ALL, env.LC_CTYPE, env.LANG].find(
    (value) => value !== undefined && value !== "",
  );
  // rationale: effective !== undefined only narrows the type for TypeScript;
  // UTF8_LOCALE.test("undefined") is false at runtime.
  // Stryker disable next-line ConditionalExpression
  if (effective !== undefined && UTF8_LOCALE.test(effective)) return {};
  // macOS has no C.UTF-8.
  const locale = platform === "darwin" ? "en_US.UTF-8" : "C.UTF-8";
  return env.LC_ALL !== undefined && env.LC_ALL !== ""
    ? { LC_ALL: locale, LC_CTYPE: locale }
    : { LC_CTYPE: locale };
}

/**
 * Encode a goal for an environment variable. SWI-Prolog decodes environment
 * values with the process locale, so non-ASCII goal text travels as base64
 * of its UTF-8 bytes.
 */
export function encodeGoalForEnv(goal: string): string {
  return Buffer.from(goal, "utf8").toString("base64");
}

/** Prolog goal that binds `Atom` to the goal stored by `encodeGoalForEnv`. */
export function decodeGoalFromEnvGoal(variable: string, atom: string): string {
  return `getenv('${variable}', ${atom}Encoded), base64_encoded(${atom}, ${atom}Encoded, [encoding(utf8), as(atom)])`;
}

/**
 * A UTF-8 decoder for one child stream that keeps a character split across
 * two chunks whole instead of decoding each half to U+FFFD.
 */
export function utf8ChunkDecoder(): (chunk: Buffer) => string {
  const decoder = new StringDecoder("utf8");
  return (chunk) => decoder.write(chunk);
}
