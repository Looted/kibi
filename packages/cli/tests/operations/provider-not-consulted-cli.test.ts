import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  fileURLToPath(new URL("../../../../", import.meta.url)),
);
const kibiBin = path.join(repoRoot, "packages/cli/bin/kibi");
const MISSING =
  "TYPESAFE_API_KEY is not set. Set it in ~/.config/kibi/env or <workspace>/.env.kibi, then restart Kibi.";

let root: string;
let home: string;

/** The process environment of a user who has no TypeSafe key anywhere. */
function withoutKey(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: home,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    KIBI_TELEMETRY_INTERNAL: "1",
    KIBI_TELEMETRY: "0",
  };
  Reflect.deleteProperty(env, "TYPESAFE_API_KEY");
  Reflect.deleteProperty(env, "KIBI_BRANCH");
  return env;
}

function run(command: string, args: string[], input?: string) {
  return spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    env: withoutKey(),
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
  return JSON.parse(result.stdout).data;
}

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-not-consulted-"));
  home = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-not-consulted-home-"));
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "sample-sessions",
      version: "1.0.0",
      devDependencies: { "@getkibi/plugin-jev": "1.0.0" },
      kibi: {
        plugins: [
          {
            package: "@getkibi/plugin-jev",
            capabilities: {
              "kibi.semantic-classifier.v1": { mode: "augment" },
              "kibi.vocabulary-alignment.v1": { mode: "augment" },
            },
          },
        ],
      },
    }),
  );
  const scope = path.join(root, "node_modules", "@getkibi");
  fs.mkdirSync(scope, { recursive: true });
  for (const name of ["plugin-jev", "plugin-sdk"]) {
    fs.symlinkSync(
      path.join(repoRoot, "packages", name),
      path.join(scope, name),
      "dir",
    );
  }
  expect(run("git", ["init", "-b", "main"]).status).toBe(0);
  const init = run("bun", [kibiBin, "init", "--no-hooks"]);
  expect(init.status, init.stderr).toBe(0);
});

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

// executable_for TEST-capability-provider-not-consulted
describe("an activated provider without its key is named on the CLI route", () => {
  it("by model-requirement, in the data and as a warning", () => {
    const data = route("model-requirement", {
      text: "Idle logins must time out after 30 minutes.",
    });
    const message = `@getkibi/plugin-jev (vocabulary alignment) not consulted: ${MISSING}`;
    expect(
      data.notConsulted.map((item: { message: string }) => item.message),
    ).toContain(message);
    expect(data.notConsulted[0].secrets).toEqual(["TYPESAFE_API_KEY"]);
    expect(data.warnings).toContainEqual(
      expect.objectContaining({ kind: "provider_not_consulted", message }),
    );
  });

  it("by semantic-advisor, among its capability plugins", () => {
    const data = route("semantic-advisor", { text: "Be nice to visitors." });
    expect(data.capabilityPlugins.notConsulted[0].message).toBe(
      `@getkibi/plugin-jev (semantic classifier) not consulted: ${MISSING}`,
    );
  });

  it("by doctor, before any call", () => {
    const result = run("bun", [kibiBin, "doctor"]);
    expect(result.stdout).toContain(
      "@getkibi/plugin-jev will not be consulted: TYPESAFE_API_KEY is not set, so built-in providers answer alone.",
    );
  });
});
