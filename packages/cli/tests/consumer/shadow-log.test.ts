// executable_for TEST-kibi-shadow-answer-log
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

const LOG = ".kb/briefs/shadow/answers.jsonl";
const PLUGIN = "@getkibi/plugin-local-semantic";
const packages = path.resolve(import.meta.dir, "../../..");

let ws: ConsumerWorkspace;

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-shadow-log-");
  const scope = path.join(ws.root, "node_modules", "@getkibi");
  mkdirSync(scope, { recursive: true });
  for (const name of ["plugin-sdk", "plugin-local-semantic"])
    symlinkSync(path.join(packages, name), path.join(scope, name), "dir");
  const capabilities = Object.fromEntries(
    [
      "semantic-classifier",
      "vocabulary-alignment",
      "property-alignment",
      "ontology-pack",
    ].map((name) => [`kibi.${name}.v1`, { mode: "shadow" }]),
  );
  ws.write(
    "package.json",
    JSON.stringify({
      name: "sample",
      devDependencies: { [PLUGIN]: "*" },
      kibi: { plugins: [{ package: PLUGIN, capabilities }] },
    }),
  );
  ws.sync();
});

afterAll(() => ws.cleanup());

function ask(env: NodeJS.ProcessEnv = {}): void {
  const result = ws.json(
    ["semantic-advisor"],
    { text: "Sessions must expire after 30 minutes." },
    env,
  );
  expect(result.status).toBe("success");
  const data = result.data as Json;
  expect(JSON.stringify(data.capabilityPlugins)).toContain("local-semantic");
}

describe("the shadow log", () => {
  test("writes nothing by default", () => {
    ask({ KIBI_SHADOW_LOG: undefined });
    expect(existsSync(path.join(ws.root, ".kb/briefs/shadow"))).toBe(false);
  });

  test("stays off when only the project's .env.kibi asks for it", () => {
    ws.write(".env.kibi", "KIBI_SHADOW_LOG=1\n");
    ask({ KIBI_SHADOW_LOG: undefined });
    expect(existsSync(path.join(ws.root, ".kb/briefs/shadow"))).toBe(false);
    rmSync(path.join(ws.root, ".env.kibi"));
  });

  test("writes each shadow answer beside the built-in one when the user turns it on", () => {
    ask({ KIBI_SHADOW_LOG: "1" });
    const modeled = ws.json(
      ["model"],
      {
        mode: "requirement",
        text: "Sessions must expire after 30 minutes.",
      },
      { KIBI_SHADOW_LOG: "1" },
    );
    expect(modeled.status).toBe("success");
    const lines = ws
      .read(LOG)
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Json);
    const capabilities = new Set(lines.map((line) => line.capability));
    expect(capabilities).toContain("kibi.semantic-classifier.v1");
    expect(capabilities).toContain("kibi.ontology-pack.v1");
    expect(capabilities).toContain("kibi.vocabulary-alignment.v1");
    for (const line of lines) {
      expect(line.pluginId).toBe("kibi-plugin-local-semantic");
      expect(line).toHaveProperty("builtin");
      expect(line).toHaveProperty("shadow");
      expect(JSON.stringify(line.input)).toContain("30 minutes");
    }
    expect(ws.git("status", "--porcelain", "--", LOG)).toBe("");
  });
});
