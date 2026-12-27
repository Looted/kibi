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

import { parentPort, workerData } from "node:worker_threads";
import type {
  SchemaSnapshotInput,
  SchemaSnapshotResultV1,
} from "@getkibi/plugin-sdk";
import { runSnapshot } from "./run.js";

/** What the worker says before it runs each file. */
export type Started = Readonly<{ started: string }>;

/** One snapshot, with anything the database throws turned into a result. */
export function answer(
  input: SchemaSnapshotInput,
  started?: (path: string) => void,
): Promise<SchemaSnapshotResultV1> {
  return runSnapshot(input, started).catch((error: Error) => ({
    contractVersion: "kibi.schema-objects.v1",
    status: "failed",
    code: "database",
    message: error.message,
  }));
}

/** Say each file before it runs, then post the result of the snapshot. */
export async function serve(
  port: Readonly<{ postMessage: (message: unknown) => void }>,
  input: SchemaSnapshotInput,
): Promise<void> {
  port.postMessage(
    await answer(input, (started) =>
      port.postMessage({ started } satisfies Started),
    ),
  );
}

// rationale: the line runs only in the worker thread, where a mutant cannot be switched on; the plugin tests take a snapshot through it.
// Stryker disable next-line all
if (parentPort) await serve(parentPort, workerData);
