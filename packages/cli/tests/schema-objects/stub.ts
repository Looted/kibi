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

/*
 * A repository with a stub in the SQL plugin's place: each migration holds, as
 * JSON, the objects it makes (a name and a definition) or drops (a name and
 * null). A migration that starts with "fail" does not run.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { schemaReaderApprovals } from "../../src/plugins/schema-sources.js";
import type { TreeReader } from "../../src/schema-objects/tree.js";
import { readBlobsInBatches } from "../../src/traceability/git-change-snapshot.js";

const PACKAGE = "@getkibi/plugin-sql";

const PLUGIN = `export const kibiPlugin = {
  apiVersion: "kibi.plugin.v1",
  id: "${PACKAGE}",
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: { schemaObjects: { id: "stub.schema", snapshot: async (input) => {
    (globalThis.gateReads ??= []).push(input.files.map((file) => file.path));
    const objects = new Map();
    for (const file of input.files) {
      if (file.content.startsWith("raw")) {
        objects.set("table raw", { name: "table raw", definition: file.content, file: file.path });
        continue;
      }
      if (file.content.startsWith("fail"))
        return { contractVersion: "kibi.schema-objects.v1", status: "failed", code: "migration", message: file.content.trim(), file: file.path };
      for (const [name, definition] of JSON.parse(file.content))
        if (definition === null) objects.delete(name);
        else if (!definition.startsWith("+"))
          objects.set(name, { name, definition, file: file.path });
        else if (objects.has(name))
          objects.set(name, { name, definition: objects.get(name).definition + definition, file: file.path });
        else return { contractVersion: "kibi.schema-objects.v1", status: "failed", code: "migration", message: "no " + name, file: file.path };
    }
    return { contractVersion: "kibi.schema-objects.v1", status: "ok", objects: [...objects.values()] };
  } } },
};
`;

const PLUGIN_ROW = {
  package: PACKAGE,
  capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
};
export const ENTRY = { files: ["db/*.sql"], dialect: "postgresql" as const };
export const OTHER = { files: ["lite/*.sql"], dialect: "postgresql" as const };

export const reads = () =>
  (globalThis as { gateReads?: string[][] }).gateReads ?? [];

const shipped = schemaReaderApprovals.current;

export let root: string;
export let store: string;
/** Holds the copies of a test, so that none outlives it. */
let scratch: string;
let systemTmp: string | undefined;

export const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" });

export const reader: TreeReader = {
  readGit: (args) => execFileSync("git", [...args], { cwd: root }),
  readBlobs: (oids) => readBlobsInBatches(root, oids),
};

export function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

export const rows = (...objects: [string, string | null][]) =>
  JSON.stringify(objects);

export function configure(
  schemas: unknown[] = [ENTRY],
  plugins: unknown[] = [PLUGIN_ROW],
): void {
  write(
    "package.json",
    JSON.stringify({
      name: "gate",
      devDependencies: { [PACKAGE]: "1.0.0" },
      kibi: { plugins, schemas },
    }),
  );
}

export const installed = () => path.join(root, "node_modules", PACKAGE);

export function install(from: string = store): void {
  mkdirSync(path.dirname(installed()), { recursive: true });
  symlinkSync(from, installed());
}

/** Makes an empty repository the one the helpers here work in. */
export function emptyRepo(prefix: string): void {
  root = mkdtempSync(path.join(tmpdir(), prefix));
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
}

function publish(): void {
  const files = {
    "package.json": JSON.stringify({
      name: PACKAGE,
      version: "1.0.0",
      type: "module",
      exports: { ".": "./dist/index.js" },
    }),
    "dist/index.js": PLUGIN,
  };
  mkdirSync(path.join(store, "dist"), { recursive: true });
  for (const [name, content] of Object.entries(files))
    writeFileSync(path.join(store, name), content);
  schemaReaderApprovals.current = [
    {
      packageName: PACKAGE,
      version: "1.0.0",
      files: Object.fromEntries(
        Object.entries(files).map(([name, content]) => [
          name,
          createHash("sha256").update(content).digest("hex"),
        ]),
      ),
      dependencies: [],
    },
  ];
}

export function commit(): string {
  git("add", "-A");
  git("commit", "-qm", "c", "--allow-empty");
  return git("rev-parse", "HEAD^{tree}").trim();
}

export function setUpRepo(): void {
  emptyRepo("kibi-gate-");
  store = mkdtempSync(path.join(tmpdir(), "kibi-gate-stub-"));
  (globalThis as { gateReads?: unknown }).gateReads = [];
  // A mutant or a killed run may leave a copy behind: remove it with the rest.
  scratch = mkdtempSync(path.join(tmpdir(), "kibi-gate-tmp-"));
  systemTmp = process.env.TMPDIR;
  process.env.TMPDIR = scratch;
  publish();
  write(".gitignore", "node_modules\nlocal_*.sql\n");
  configure();
  write("db/001.sql", rows(["table a", "a(x)"], ["table b", "b(x)"]));
  install();
  commit();
}

export function removeRepo(): void {
  schemaReaderApprovals.current = shipped;
  if (systemTmp === undefined) Reflect.deleteProperty(process.env, "TMPDIR");
  else process.env.TMPDIR = systemTmp;
  rmSync(scratch, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
  rmSync(store, { recursive: true, force: true });
}

export const sha = (text: string) =>
  createHash("sha256").update(text).digest("hex");
