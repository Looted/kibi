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
 * The detached process of the reranker: the runtime and model download and the
 * null probe scoring, so that no search waits for either.
 */

import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { installRuntime } from "./runtime-store.js";
import { QueryTooLongError, type Scorer, createScorer } from "./runtime.js";
import { downloadModel, refreshLock } from "./store.js";

/** What a null probe scoring job reads. */
export type NullJob = Readonly<{
  modelDirectory: string;
  output: string;
  lock: string;
  probes: readonly Readonly<{ query: string; documents: string[] }>[];
}>;

function writeResult(output: string, result: object): void {
  const temporary = `${output}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(result), { mode: 0o600 });
  renameSync(temporary, output);
}

/** Score each probe and keep its best score. */
export async function scoreNullJob(
  jobFile: string,
  scorer: (directory: string) => Promise<Scorer> = createScorer,
): Promise<void> {
  const job = JSON.parse(readFileSync(jobFile, "utf8")) as NullJob;
  try {
    const score = await scorer(job.modelDirectory);
    const values: number[] = [];
    for (const probe of job.probes) {
      if (probe.documents.length === 0) continue;
      refreshLock(job.lock);
      try {
        values.push(Math.max(...(await score(probe.query, probe.documents))));
      } catch (error) {
        // A title too long to be asked is left out; the others still count.
        if (!(error instanceof QueryTooLongError)) throw error;
      }
    }
    // No values is an answer too: this knowledge base keeps the prior.
    writeResult(job.output, { values });
  } catch (error) {
    // Recorded so that searches do not start the same job again at once.
    writeResult(job.output, { failedAt: Date.now(), reason: String(error) });
    throw error;
  } finally {
    // rationale: the job file was just read, so force changes nothing.
    // Stryker disable next-line BooleanLiteral,ObjectLiteral
    rmSync(jobFile, { force: true });
    rmSync(job.lock, { force: true });
  }
}

export async function runWorker(argv: readonly string[]): Promise<void> {
  const [command, target, runtime] = argv;
  if (command === "download")
    await downloadModel(target as string, {
      // Where a killed installer leaves its staging directory.
      ...(runtime === undefined ? {} : { leftovers: [path.dirname(runtime)] }),
      prepare: (fetcher, onProgress) =>
        installRuntime(runtime as string, { fetch: fetcher, onProgress }),
    });
  else if (command === "nulls") await scoreNullJob(target as string);
}

// Imported (by the tests or the types of the job), there is no command to run.
const isEntry =
  // rationale: a process always has argv[1], and an imported module sees no worker command there.
  // Stryker disable next-line ConditionalExpression,StringLiteral
  path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
// rationale: a made-up argument is no worker command, and only the process of
// its own reads the real ones.
// Stryker disable next-line ArrayDeclaration,MethodExpression
await runWorker(isEntry ? process.argv.slice(2) : []);
