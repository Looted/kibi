import assert from "node:assert";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { after, before, describe, it } from "node:test";
import {
  type Tarballs,
  type TestSandbox,
  checkPrologAvailable,
  createSandbox,
  kibi,
  packAll,
  stageSourceFile,
} from "./helpers.js";
import { startMcpStdioServer } from "./mcp-stdio-client.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * E2E: a knowledge base written by a newer Kibi is refused everywhere.
 *
 * The manifest of the sandbox KB records a schema one past what the packed
 * Kibi supports, and one of its tests carries a proof receipt with a field no
 * released schema has. Without the refusal `kibi sync` quarantines that test
 * (its evidence silently disappears); with it every CLI command that works
 * on the KB, the JSON routes and every MCP tool but kb_skills stop with one
 * upgrade message, and nothing in `.kb` changes.
 */
if (RUN_NODE_TEST_SUITE) {
  describe("E2E: KB from a newer Kibi", { timeout: 600000 }, () => {
    let tarballs: Tarballs;
    let sandbox: TestSandbox;
    let hasProlog = false;
    let supported = 0;
    let message = "";
    let before_: Map<string, string>;

    const manifestPath = () => join(sandbox.repoDir, ".kb", "manifest.json");

    function setSchema(schemaVersion: number): void {
      const manifest = JSON.parse(
        readFileSync(manifestPath(), "utf8"),
      ) as Record<string, unknown>;
      writeFileSync(
        manifestPath(),
        `${JSON.stringify({ ...manifest, schemaVersion }, null, 2)}\n`,
      );
    }

    /** Every file under .kb (except the usage log) with its content. */
    function kbTree(): Map<string, string> {
      const files = new Map<string, string>();
      const visit = (directory: string): void => {
        for (const entry of readdirSync(directory)) {
          const absolute = join(directory, entry);
          if (statSync(absolute).isDirectory()) visit(absolute);
          else if (!absolute.endsWith("usage.log"))
            files.set(
              relative(sandbox.repoDir, absolute),
              readFileSync(absolute, "latin1"),
            );
        }
      };
      visit(join(sandbox.repoDir, ".kb"));
      return files;
    }

    before(
      async () => {
        hasProlog = checkPrologAvailable();
        if (!hasProlog) {
          console.warn("SWI-Prolog not available, skipping newer-schema E2E");
          return;
        }
        tarballs = await packAll();
        sandbox = createSandbox();
        await sandbox.install(tarballs);
        await sandbox.initGitRepo();
        const init = await kibi(sandbox, ["init"]);
        assert.strictEqual(init.exitCode, 0, `${init.stdout}${init.stderr}`);
        mkdirSync(join(sandbox.repoDir, ".kb", "scenarios"), {
          recursive: true,
        });
        writeFileSync(
          join(sandbox.repoDir, ".kb", "scenarios", "SCEN-NEWER-ONE.md"),
          "---\nid: SCEN-NEWER-ONE\ntitle: A scenario from the older schema\nstatus: active\n---\n\nBody.\n",
        );
        stageSourceFile(sandbox, ".kb/scenarios/SCEN-NEWER-ONE.md");
        const sync = await kibi(sandbox, ["sync"]);
        assert.strictEqual(sync.exitCode, 0, `${sync.stdout}${sync.stderr}`);

        // The KB as a newer Kibi leaves it: a schema this Kibi lacks and a
        // receipt field it does not know.
        supported = (
          JSON.parse(readFileSync(manifestPath(), "utf8")) as {
            schemaVersion: number;
          }
        ).schemaVersion;
        message = `This knowledge base uses Kibi schema ${supported + 1}, but this Kibi supports schema ${supported} at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.`;
        mkdirSync(join(sandbox.repoDir, ".kb", "tests"), { recursive: true });
        writeFileSync(
          join(sandbox.repoDir, ".kb", "tests", "TEST-NEWER-RECEIPT.md"),
          [
            "---",
            "id: TEST-NEWER-RECEIPT",
            "title: A test with evidence a newer Kibi recorded",
            "status: passing",
            "proof_receipts:",
            "  - version: kibi.proof-receipt.v2",
            "    field_from_a_newer_kibi: true",
            "---",
            "",
            "Body.",
            "",
          ].join("\n"),
        );
        stageSourceFile(sandbox, ".kb/tests/TEST-NEWER-RECEIPT.md");
        setSchema(supported + 1);
        before_ = kbTree();
      },
      { timeout: 480000 },
    );

    after(
      async () => {
        if (sandbox) await sandbox.cleanup();
      },
      { timeout: 60000 },
    );

    it("refuses sync, check and status with the upgrade message", async (t) => {
      if (!hasProlog) return t.skip("SWI-Prolog is unavailable");
      for (const args of [
        ["sync"],
        ["check"],
        ["status"],
        ["status", "--format", "json"],
        ["query", "scenario"],
        ["migrate", "--yes"],
        ["hooks", "install"],
      ]) {
        const result = await kibi(sandbox, args);
        assert.strictEqual(
          result.exitCode,
          1,
          `kibi ${args.join(" ")} must refuse: ${result.stdout}${result.stderr}`,
        );
        assert.ok(
          result.stderr.includes(message),
          `kibi ${args.join(" ")} must print the upgrade message: ${result.stderr}`,
        );
        assert.ok(
          !result.stderr.includes("Failed to extract") &&
            !result.stderr.includes("Compiling"),
          `kibi ${args.join(" ")} must read nothing: ${result.stderr}`,
        );
      }
    });

    it("answers a JSON route with the error envelope", async (t) => {
      if (!hasProlog) return t.skip("SWI-Prolog is unavailable");
      const input = join(sandbox.repoDir, "status-input.json");
      writeFileSync(input, "{}\n");
      const result = await kibi(sandbox, ["status", "--input", input]);
      assert.strictEqual(result.exitCode, 1, result.stderr);
      const envelope = JSON.parse(result.stdout) as {
        status: string;
        error: { code: string; message: string };
      };
      assert.strictEqual(envelope.status, "error");
      assert.strictEqual(envelope.error.code, "KB_SCHEMA_NEWER");
      assert.strictEqual(envelope.error.message, message);
    });

    it("still runs the commands that never read the KB", async (t) => {
      if (!hasProlog) return t.skip("SWI-Prolog is unavailable");
      const skills = await kibi(sandbox, ["skills", "list", "--json"]);
      assert.strictEqual(skills.exitCode, 0, skills.stderr);
      const doctor = await kibi(sandbox, ["doctor", "--json"]);
      assert.ok(
        doctor.stdout.includes(message) ||
          doctor.stdout.includes("this Kibi supports"),
        `doctor must report the schema: ${doctor.stdout}`,
      );
    });

    it("refuses every MCP tool but kb_skills, per call", async (t) => {
      if (!hasProlog) return t.skip("SWI-Prolog is unavailable");
      const server = await startMcpStdioServer({
        command: "node",
        args: [sandbox.kibiMcpBin],
        cwd: sandbox.repoDir,
        env: sandbox.env,
      });
      try {
        for (const [tool, args] of [
          ["kb_status", {}],
          ["kb_query", { type: "scenario" }],
          ["kb_check", {}],
        ] as const) {
          const result = await server.call(tool, { ...args });
          assert.strictEqual(result.isError, true, JSON.stringify(result));
          assert.ok(
            JSON.stringify(result).includes(message),
            `${tool} must carry the upgrade message: ${JSON.stringify(result).slice(0, 600)}`,
          );
          const error = (
            result.structuredContent as { error?: { code?: string } }
          ).error;
          assert.strictEqual(error?.code, "KB_SCHEMA_NEWER");
        }
        const skills = await server.call("kb_skills", { action: "list" });
        assert.notStrictEqual(skills.isError, true, JSON.stringify(skills));

        // The KB changing under the running server is seen on the next call.
        setSchema(supported + 2);
        const changed = await server.call("kb_status", {});
        assert.strictEqual(changed.isError, true);
        assert.ok(
          JSON.stringify(changed).includes(
            `uses Kibi schema ${supported + 2}, but`,
          ),
          JSON.stringify(changed).slice(0, 600),
        );
        setSchema(supported + 1);
      } finally {
        await server.close();
      }
    });

    it("quarantined nothing and changed nothing in the KB", async (t) => {
      if (!hasProlog) return t.skip("SWI-Prolog is unavailable");
      assert.ok(
        !existsSync(join(sandbox.repoDir, ".kb", "quarantine")),
        "no source may be quarantined",
      );
      assert.deepStrictEqual(kbTree(), before_);
    });
  });
}
