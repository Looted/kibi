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

import { createRequire } from "node:module";
import { extname } from "node:path";
import { Worker } from "node:worker_threads";
// Types only: the plugin's approval does not pin the SDK's files, so nothing of
// it may run here.
import type {
  KibiPluginV1,
  SchemaObjectsV1,
  SchemaSnapshotInput,
  SchemaSnapshotResultV1,
} from "@getkibi/plugin-sdk";
import type { Started } from "./worker.js";

const require = createRequire(import.meta.url);
const packageJson = require("../package.json") as { version: string };

/** The longest one snapshot may run when the host grants no other budget. */
export const DEFAULT_TIMEOUT_MS = 180_000;

/** The worker module that sits beside `moduleUrl`, built or not. */
export function workerBeside(moduleUrl: string): URL {
  return new URL(`./worker${extname(moduleUrl)}`, moduleUrl);
}

/**
 * Take one snapshot in a worker thread. The database runs as WebAssembly on
 * the thread that calls it, so only ending the thread stops a runaway
 * migration, and the worker says which file it is on.
 */
export function snapshot(
  input: SchemaSnapshotInput,
  workerUrl = workerBeside(import.meta.url),
): Promise<SchemaSnapshotResultV1> {
  const budget = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return new Promise((resolve) => {
    const worker = new Worker(workerUrl, { workerData: input });
    const settle = (result: SchemaSnapshotResultV1) => {
      clearTimeout(timer);
      void worker.terminate();
      resolve(result);
    };
    let running: string | undefined;
    const failed = (code: string, message: string, file?: string) =>
      settle({
        contractVersion: "kibi.schema-objects.v1",
        status: "failed",
        code,
        message,
        ...(file === undefined ? {} : { file }),
      });
    const timer = setTimeout(() => {
      const at =
        running === undefined
          ? "before a migration started"
          : `while running ${running}`;
      failed("timeout", `the read timed out after ${budget} ms ${at}`, running);
    }, budget);
    worker.on("message", (message: Started | SchemaSnapshotResultV1) => {
      if ("started" in message) running = message.started;
      else settle(message);
    });
    worker.on("error", (error: Error) => failed("database", error.message));
    worker.on("exit", (code) =>
      failed("database", `the database worker stopped with code ${code}`),
    );
  });
}

export const schemaObjects: SchemaObjectsV1 = {
  id: "kibi.plugin-sql.schema-objects",
  snapshot: (input) => snapshot(input),
};

export const kibiPlugin: KibiPluginV1 = {
  apiVersion: "kibi.plugin.v1",
  id: "kibi.plugin-sql",
  version: packageJson.version,
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: { schemaObjects },
};

export { runSnapshot } from "./run.js";
export { splitStatements } from "./split.js";
export { upSection } from "./up-section.js";
