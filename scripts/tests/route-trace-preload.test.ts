import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRouteTrace } from "../../packages/agent-core/src/route-trace.ts";
import { testRouteRunner } from "../check-changeset-claims.ts";
import { markTests } from "../route-trace-marker.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TRACE_MODULE = join(ROOT, "packages/agent-core/src/route-trace.ts");

function fixture(source: string): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "claims-fixture-"));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "sample.test.ts");
  writeFileSync(
    file,
    `import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";\nimport { recordRoute } from ${JSON.stringify(TRACE_MODULE)};\n${source}`,
  );
  return { dir, file };
}

function ledgerRun(source: string, name: string) {
  const { dir, file } = fixture(source);
  try {
    const run = testRouteRunner(dir)({
      path: "sample.test.ts",
      name,
    } as never);
    void file;
    return run;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function fakeRegistrar() {
  const registered: Array<{ name: string; body: () => unknown }> = [];
  const test = Object.assign(
    (name: string, body: () => unknown) => {
      registered.push({ name, body });
    },
    {
      if: (_condition: boolean) => (name: string, body: () => unknown) => {
        registered.push({ name, body });
      },
      each: (_rows: unknown[]) => test,
      flag: true,
    },
  );
  return { test, registered };
}

test("a marked test names itself while its body runs and clears the name after", async () => {
  const names: string[] = [];
  const { test: registrar, registered } = fakeRegistrar();
  const marked = markTests(registrar, { set: (name) => names.push(name) });
  marked("plain", () => 1);
  marked("async", async () => {
    await 1;
  });
  marked("throws", () => {
    throw new Error("boom");
  });
  marked.if(true)("conditional", () => 2);
  marked.each([1])("rows", () => 3);
  marked.each([1]);
  expect(marked.flag).toBe(true);
  registered[0]?.body();
  await registered[1]?.body();
  expect(() => registered[2]?.body()).toThrow("boom");
  registered[3]?.body();
  registered[4]?.body();
  expect(names).toEqual([
    "plain",
    "",
    "async",
    "",
    "throws",
    "",
    "conditional",
    "",
    "rows",
    "",
  ]);
});

test("a call without a title and body is passed through untouched", () => {
  const seen: unknown[][] = [];
  const marked = markTests(
    ((...args: unknown[]) => seen.push(args)) as object,
    {
      set: () => {},
    },
  ) as (...args: unknown[]) => unknown;
  marked("title only");
  marked(1, () => 1);
  expect(seen.map((args) => args.length)).toEqual([1, 2]);
});

test("a route entered in the linked test counts, a sibling's and a setup hook's do not", () => {
  const source = `
describe("setup", () => {
  beforeAll(() => { recordRoute("cli", "--help"); });
  test("beforeall refuses with K_BROKEN", () => { expect(1).toBe(1); });
  test("quiet", () => { expect(1).toBe(1); });
});
test("own route", () => { recordRoute("cli", "kb_query"); expect(1).toBe(1); });
test("sibling refuses with J_BROKEN", () => { expect(1).toBe(1); });
test("sibling refuses with J_BROKEN through the CLI", () => { recordRoute("cli", "--version"); expect(1).toBe(1); });
`;
  const own = ledgerRun(source, "own route");
  expect(own.passed).toBe(true);
  expect(own.routes.map((r) => r.name)).toEqual(["kb_query"]);

  const sibling = ledgerRun(source, "sibling refuses with J_BROKEN");
  expect(sibling.passed).toBe(true);
  expect(sibling.matched).toBe(1);
  expect(sibling.routes).toEqual([]);

  const setup = ledgerRun(source, "beforeall refuses with K_BROKEN");
  expect(setup.passed).toBe(true);
  expect(setup.routes).toEqual([]);
});

test("a route entered by a differently titled test does not count for the linked one", () => {
  const run = ledgerRun(
    `test("linked", () => { expect(1).toBe(1); });\ntest.if(false)("linked", () => { recordRoute("cli", "x"); });`,
    "linked",
  );
  expect(run.routes).toEqual([]);
});

test("a duplicated title runs more than once and is reported as such", () => {
  const run = ledgerRun(
    `test("twice", () => { expect(1).toBe(1); });\ndescribe("again", () => { test("twice", () => { expect(1).toBe(1); }); });`,
    "twice",
  );
  expect(run.matched).toBe(2);
});

test("route entries read back carry the test that was running", () => {
  const dir = mkdtempSync(join(tmpdir(), "claims-trace-"));
  try {
    writeFileSync(join(dir, "current-test"), "a b");
    const { recordRoute } = require(TRACE_MODULE);
    recordRoute("cli", "x", { KIBI_ROUTE_TRACE: dir }, 5);
    expect(readRouteTrace(dir)).toEqual([
      { route: "cli", name: "x", pid: 5, test: "a b" },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the Node preload names the running test: a route in a hook or a sibling is not counted for the linked one", () => {
  const dir = mkdtempSync(join(tmpdir(), "claims-node-fixture-"));
  const trace = mkdtempSync(join(tmpdir(), "claims-node-trace-"));
  try {
    writeFileSync(
      join(dir, "sample.test.mjs"),
      `import { beforeEach, describe, test, it } from "node:test";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
const mark = (label) => appendFileSync(process.env.SEEN, label + ":" + (existsSync(process.env.KIBI_ROUTE_TRACE + "/current-test") ? readFileSync(process.env.KIBI_ROUTE_TRACE + "/current-test", "utf8") : "-") + "\\n");
beforeEach(() => mark("hook"));
test("linked", () => mark("body"));
describe("suite", () => { it("nested", async () => { await 1; mark("nested"); }); });
`,
    );
    const seen = join(dir, "seen.txt");
    const run = (pattern: string) =>
      spawnSync(
        "node",
        [
          "--import",
          join(ROOT, "scripts/route-trace-node-preload.mjs"),
          "--test",
          `--test-name-pattern=${pattern}`,
          join(dir, "sample.test.mjs"),
        ],
        {
          encoding: "utf8",
          env: { ...process.env, KIBI_ROUTE_TRACE: trace, SEEN: seen },
        },
      );
    const first = run("(?:^| )linked$");
    expect(first.stdout + first.stderr).toContain("pass 1");
    expect(first.status).toBe(0);
    expect(run("(?:^| )nested$").status).toBe(0);
    expect(readFileSync(seen, "utf8").trim().split("\n")).toEqual([
      "hook:-",
      "body:linked",
      "hook:-",
      "nested:nested",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(trace, { recursive: true, force: true });
  }
});
