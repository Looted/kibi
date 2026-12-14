import assert from "node:assert";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, before, beforeEach, describe, it } from "node:test";
import {
  type Tarballs,
  type TestSandbox,
  checkPrologAvailable,
  createMarkdownFile,
  createSandbox,
  kibi,
  packAll,
  run,
} from "./helpers.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

const NEW = ".kb/requirements/new-requirement.md";

async function stage(sandbox: TestSandbox, ...paths: string[]) {
  await run("git", ["add", "--", ...paths], {
    cwd: sandbox.repoDir,
    env: sandbox.env,
  });
}

function writeNewRequirement(sandbox: TestSandbox, complete: boolean) {
  const ledger = `semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 07d39d86a0299ce4cf7e6b87736144a4f40bf330eb15e8e9242e915971b97282
logic_claims: [CLAIM-0E1557A5C7262A64]
semantic_inventory:
  - claim_key: CLAIM-0E1557A5C7262A64
    claim_text: Service must retain audit records
    role: normative
    status: ontology_gap
    span: {start: 0, end: 33}
`;
  const file = join(sandbox.repoDir, NEW);
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(
    file,
    `---
id: REQ-NEW
title: Retain audit records
type: req
status: open
${complete ? ledger : ""}---

Service must retain audit records.
`,
  );
}

/**
 * E2E: a source sync cannot compile is quarantined, every other source
 * compiles, and check, the staged gate, status and doctor name it until a fix
 * lifts it; a workspace fault still stops the whole sync.
 *
 * SCEN-kibi-sync-quarantines-failed-sources, SCEN-kibi-sync-names-quarantine,
 * SCEN-kibi-check-source-quarantined, SCEN-kibi-quarantine-lifts-on-fix,
 * SCEN-kibi-quarantine-relationships, SCEN-kibi-sync-workspace-faults,
 * SCEN-kibi-sync-telemetry-quarantine.
 */
if (RUN_NODE_TEST_SUITE) {
  describe("E2E: source quarantine", { timeout: 600000 }, () => {
    let tarballs: Tarballs;
    let sandbox: TestSandbox;
    let hasProlog = false;
    let telemetryDir: string;

    before(
      async () => {
        hasProlog = checkPrologAvailable();
        if (!hasProlog) return;
        tarballs = await packAll();
      },
      { timeout: 300000 },
    );

    beforeEach(
      async () => {
        if (!hasProlog) return;
        sandbox = createSandbox();
        await sandbox.install(tarballs);
        await sandbox.initGitRepo();
        await kibi(sandbox, ["init"]);
        telemetryDir = mkdtempSync(
          join(tmpdir(), "kibi-quarantine-telemetry-"),
        );
      },
      { timeout: 300000 },
    );

    afterEach(async () => {
      if (sandbox) await sandbox.cleanup();
      if (telemetryDir) rmSync(telemetryDir, { recursive: true, force: true });
    });

    it("quarantines one requirement, blocks check, then lifts on the fix", async (testContext) => {
      if (!hasProlog) {
        testContext.skip("SWI-Prolog is unavailable");
        return;
      }
      createMarkdownFile(
        sandbox,
        ".kb/requirements/baseline.md",
        { id: "REQ-BASELINE", title: "Baseline", type: "req", status: "open" },
        "Reference material.",
      );
      createMarkdownFile(
        sandbox,
        ".kb/scenarios/SCEN-HEALTHY.md",
        {
          id: "SCEN-HEALTHY",
          title: "Healthy",
          type: "scenario",
          status: "active",
        },
        "Given a healthy source, when sync runs, then it is compiled.",
      );
      await stage(sandbox, ".kb");
      const baseline = await kibi(sandbox, ["sync"]);
      assert.strictEqual(
        baseline.exitCode,
        0,
        `${baseline.stdout}${baseline.stderr}`,
      );

      // The sync usage event is observable through the queue file.
      sandbox.env.KIBI_TELEMETRY = "1";
      sandbox.env.KIBI_TELEMETRY_DIR = telemetryDir;
      sandbox.env.KIBI_TELEMETRY_HOST = "http://127.0.0.1:9";

      writeNewRequirement(sandbox, false);
      await stage(sandbox, ".kb");
      const sync = await kibi(sandbox, ["sync"]);
      const output = `${sync.stdout}${sync.stderr}`;
      assert.strictEqual(sync.exitCode, 0, output);
      assert.match(output, /1 source\(s\) quarantined/);
      assert.match(
        output,
        /new-requirement\.md \[INVENTORY_INGESTION_FAILED\]/,
      );
      assert.match(output, /Fix: /);

      // Every other source compiled.
      const search = await kibi(sandbox, [
        "query",
        "scenario",
        "--format",
        "json",
      ]);
      assert.match(`${search.stdout}`, /SCEN-HEALTHY/, search.stderr);
      assert.doesNotMatch(`${search.stdout}`, /REQ-NEW/);

      // The usage event carries a count and a category, and no path.
      sandbox.env.KIBI_TELEMETRY = "0";
      const queue = join(telemetryDir, "telemetry-queue.jsonl");
      assert.ok(existsSync(queue), "the sync usage event was queued");
      const events = readFileSync(queue, "utf8");
      assert.match(events, /"quarantine_count":1/);
      assert.match(
        events,
        /"quarantine_category":"inventory_ingestion_failed"/,
      );
      assert.doesNotMatch(events, /new-requirement/);

      const check = await kibi(sandbox, ["check", "--format", "json"]);
      assert.notStrictEqual(check.exitCode, 0, check.stdout);
      assert.match(check.stdout, /"rule":\s*"source-quarantined"/);
      assert.match(check.stdout, /new-requirement\.md/);
      assert.match(check.stdout, /INVENTORY_INGESTION_FAILED/);

      const status = await kibi(sandbox, ["status", "--format", "json"]);
      assert.match(
        status.stdout,
        /source_quarantined|source_extraction_failed/,
      );
      assert.doesNotMatch(status.stdout, /"syncState":\s*"fresh"/);

      const doctor = await kibi(sandbox, ["doctor"]);
      assert.match(`${doctor.stdout}${doctor.stderr}`, /Source quarantine/);

      // The staged gate blocks a commit that does not touch the source.
      writeFileSync(join(sandbox.repoDir, "notes.txt"), "unrelated\n");
      await stage(sandbox, "notes.txt");
      const gate = await kibi(sandbox, ["check", "--staged"]);
      assert.notStrictEqual(gate.exitCode, 0, gate.stdout);
      assert.match(`${gate.stdout}${gate.stderr}`, /quarantined source/);

      // Quarantine lifts on the next sync that finds the source compilable.
      writeNewRequirement(sandbox, true);
      await stage(sandbox, ".kb");
      const fixed = await kibi(sandbox, ["sync"]);
      assert.strictEqual(fixed.exitCode, 0, `${fixed.stdout}${fixed.stderr}`);
      assert.doesNotMatch(`${fixed.stdout}${fixed.stderr}`, /quarantined/);
      const after = await kibi(sandbox, ["check", "--format", "json"]);
      assert.doesNotMatch(after.stdout, /"rule":\s*"source-quarantined"/);
    });

    it("still stops the whole sync on a workspace fault", async (testContext) => {
      if (!hasProlog) {
        testContext.skip("SWI-Prolog is unavailable");
        return;
      }
      createMarkdownFile(
        sandbox,
        ".kb/scenarios/SCEN-HEALTHY.md",
        {
          id: "SCEN-HEALTHY",
          title: "Healthy",
          type: "scenario",
          status: "active",
        },
        "Given a healthy source, when sync runs, then it is compiled.",
      );
      await stage(sandbox, ".kb");
      const receipts = join(sandbox.repoDir, ".kb/recovery/pending-sources");
      mkdirSync(receipts, { recursive: true });
      writeFileSync(
        join(receipts, "escape.json"),
        `${JSON.stringify({ version: 1, path: "../outside.md", afterHash: "a".repeat(64), branch: "main" })}\n`,
      );
      const sync = await kibi(sandbox, ["sync"]);
      const output = `${sync.stdout}${sync.stderr}`;
      assert.notStrictEqual(sync.exitCode, 0, output);
      assert.match(output, /escapes workspace/);
      assert.doesNotMatch(output, /source\(s\) quarantined/);
    });
  });
}
