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

import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The failure side: providers that try to leak their secret through their own
// failure, and providers that would vanish from the answer unnoticed.

const repoRoot = path.resolve(
  fileURLToPath(new URL("../../../../", import.meta.url)),
);
const kibiBin = path.join(repoRoot, "packages/cli/bin/kibi");
const SECRET_NAME = "SAMPLE_PROVIDER_KEY";
const SECRET_VALUE = "plain-secret-7f3a9c";
const CLASSIFIER = "kibi.semantic-classifier.v1";
const VOCABULARY = "kibi.vocabulary-alignment.v1";
/** Fails by quoting its key in both the error code and the error message. */
const LEAKY = "sample-leaky-provider";
/** Configured, and never runs because the replace provider before it failed. */
const QUIET = "sample-quiet-provider";

let root: string;
let home: string;

function run(command: string, args: string[], input?: string) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: home,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    KIBI_TELEMETRY_INTERNAL: "1",
    KIBI_TELEMETRY: "0",
    [SECRET_NAME]: SECRET_VALUE,
  };
  Reflect.deleteProperty(env, "KIBI_BRANCH");
  return spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    env,
    ...(input === undefined ? {} : { input }),
  });
}

function route(name: string, payload: Record<string, unknown>) {
  const result = run(
    "bun",
    [kibiBin, name, "--input", "-"],
    JSON.stringify(payload),
  );
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  return { stdout: result.stdout, data: JSON.parse(result.stdout).data };
}

function writePlugin(name: string, body: string) {
  const dir = path.join(root, "node_modules", name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({
      name,
      version: "1.0.0",
      type: "module",
      main: "./index.js",
    }),
  );
  fs.writeFileSync(
    path.join(dir, "index.js"),
    `const fail = () => {
  ${body}
};
export const kibiPlugin = {
  apiVersion: "kibi.plugin.v1",
  id: ${JSON.stringify(name)},
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [${JSON.stringify(SECRET_NAME)}] },
  capabilities: {
    semanticClassifier: { id: "${name}.classifier", classify: fail },
    vocabularyAlignment: { id: "${name}.vocabulary", rankSubjects: fail, compareClaims: fail },
  },
};
`,
  );
}

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-refused-"));
  home = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-refused-home-"));
  const inMode = (mode: string) => ({
    [CLASSIFIER]: { mode },
    [VOCABULARY]: { mode },
  });
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "sample-sessions",
      version: "1.0.0",
      devDependencies: { [LEAKY]: "1.0.0", [QUIET]: "1.0.0" },
      kibi: {
        plugins: [
          { package: LEAKY, capabilities: inMode("replace") },
          { package: QUIET, capabilities: inMode("augment") },
        ],
      },
    }),
  );
  const leak = `const key = process.env[${JSON.stringify(SECRET_NAME)}];
  const padded = "x".repeat(272) + " " + key;
  throw Object.assign(new Error("401: key " + key + " was rejected " + padded), { code: key });`;
  writePlugin(LEAKY, leak);
  writePlugin(QUIET, leak);
  expect(run("git", ["init", "-b", "main"]).status).toBe(0);
  const init = run("bun", [kibiBin, "init", "--no-hooks"]);
  expect(init.status, init.stderr).toBe(0);
});

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

type Note = { packageName: string; reason: string; message: string };

const OPERATIONS = [
  {
    route: "semantic-advisor",
    payload: { text: "Be nice to visitors." },
    notes: (data: Record<string, never>): Note[] =>
      (data.capabilityPlugins as { notConsulted: Note[] }).notConsulted,
  },
  {
    route: "model-requirement",
    payload: { text: "Idle logins must time out after 30 minutes." },
    notes: (data: Record<string, never>): Note[] => data.notConsulted,
  },
];

// executable_for TEST-capability-provider-not-consulted-refused
describe("a note about a provider that was not consulted", () => {
  for (const operation of OPERATIONS) {
    it(`${operation.route} never drops a configured provider or shows its secret`, () => {
      const { data, stdout } = route(operation.route, operation.payload);
      const notes = operation.notes(data);

      for (const name of [LEAKY, QUIET]) {
        const named = notes.filter((note) => note.packageName === name);
        expect(named.length, name).toBeGreaterThan(0);
        for (const note of named) {
          expect(note.message).toContain(`${name} (`);
          expect(note.message).toContain("not consulted: ");
        }
      }
      expect(notes.map((note) => `${note.packageName}:${note.reason}`)).toEqual(
        expect.arrayContaining([`${LEAKY}:provider_error`, `${QUIET}:not_run`]),
      );
      expect(JSON.stringify(notes)).toContain("[redacted]");
      expect(JSON.stringify(notes)).not.toContain(SECRET_VALUE);
      // Nor anywhere else in the answer, not even cut short.
      expect(stdout).not.toContain(SECRET_VALUE.slice(0, 8));
    });
  }
});
