import { afterEach, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import path from "node:path";
import YAML from "yaml";
import { engineSocketPath } from "../../src/engine.js";
import {
  type ConsumerWorkspace,
  type Json,
  adviseProse,
  createConsumerWorkspace,
  doc,
  localeEnv,
  semanticFrontMatter,
  writeKbDocument,
} from "./workspace.js";

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  if (workspace) {
    const recoveryDir = path.join(workspace.root, ".kb", "recovery");
    if (existsSync(recoveryDir)) {
      try {
        chmodSync(recoveryDir, 0o700);
      } catch {
        // best-effort cleanup
      }
    }
  }
  workspace?.cleanup();
  workspace = undefined;
});

const UNSET_LOCALE = localeEnv("unset");

function sendRawEngineFrame(
  socketPath: string,
  request: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const client = net.createConnection(socketPath);
    const chunks: Buffer[] = [];
    client.on("error", reject);
    client.on("connect", () => {
      const payload = Buffer.from(JSON.stringify(request), "utf8");
      const header = Buffer.allocUnsafe(4);
      header.writeUInt32BE(payload.byteLength, 0);
      client.write(Buffer.concat([header, payload]));
    });
    client.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      const buffer = Buffer.concat(chunks);
      if (buffer.byteLength < 4) return;
      const frameLen = buffer.readUInt32BE(0);
      if (buffer.byteLength < 4 + frameLen) return;
      const parsed = JSON.parse(
        buffer.subarray(4, 4 + frameLen).toString("utf8"),
      ) as Record<string, unknown>;
      client.end();
      resolve(parsed);
    });
  });
}

describe("Phase 1 storage, frontmatter, recovery, sandbox, and rebase invariants through the kibi CLI", () => {
  test("kibi sync preserves subject hierarchy fields for narrower subject queries", () => {
    const ws = createConsumerWorkspace("kibi-subject-hierarchy-sync-");
    workspace = ws;

    writeKbDocument(
      ws,
      "facts",
      "FACT-SUBJ-BILLING-INVOICE",
      doc(
        [
          "id: FACT-SUBJ-BILLING-INVOICE",
          "title: Billing invoice",
          "type: fact",
          "status: active",
          "fact_kind: subject",
          "subject_key: billing.invoice",
        ].join("\n"),
        "An issued customer invoice in the billing ledger, distinct from a credit note.",
      ),
      "slug",
    );
    writeKbDocument(
      ws,
      "facts",
      "FACT-SUBJ-BILLING-ADJUSTMENT",
      doc(
        [
          "id: FACT-SUBJ-BILLING-ADJUSTMENT",
          "title: Billing adjustment",
          "type: fact",
          "status: active",
          "fact_kind: subject",
          "subject_key: billing.adjustment",
        ].join("\n"),
        "A post-issuance monetary change recorded against a billing document.",
      ),
      "slug",
    );
    writeKbDocument(
      ws,
      "facts",
      "FACT-SUBJ-BILLING-CREDIT",
      doc(
        [
          "id: FACT-SUBJ-BILLING-CREDIT",
          "title: Billing credit note",
          "type: fact",
          "status: active",
          "fact_kind: subject",
          "subject_key: billing.credit_note",
        ].join("\n"),
        "A standalone credit instrument issued for future invoices rather than a refund.",
      ),
      "slug",
    );
    writeKbDocument(
      ws,
      "facts",
      "FACT-SUBJ-BILLING-REFUND",
      doc(
        [
          "id: FACT-SUBJ-BILLING-REFUND",
          "title: Billing invoice refund",
          "type: fact",
          "status: active",
          "fact_kind: subject",
          "subject_key: billing.invoice.refund",
          "part_of:",
          "  - billing.invoice",
          "kind_of:",
          "  - billing.adjustment",
          "distinct_from:",
          "  - billing.credit_note",
        ].join("\n"),
        "A refund paid back against a settled line item of a billing invoice, not a billing credit note.",
      ),
      "slug",
    );

    const prose = "Every invoice refund must record an operator reason.";
    const { contract, propositions } = adviseProse(ws, prose);
    const entries = propositions.map((proposition) => ({
      ...proposition,
      subjects: ["billing.invoice.refund"],
    }));
    writeKbDocument(
      ws,
      "requirements",
      "REQ-refund-operator-reason",
      doc(
        [
          "id: REQ-refund-operator-reason",
          "title: Invoice refunds record an operator reason",
          "type: req",
          "status: open",
          "priority: should",
          semanticFrontMatter(prose, contract, entries),
          "links:",
          "  - type: constrains",
          "    target: FACT-SUBJ-BILLING-REFUND",
        ].join("\n"),
        prose,
      ),
      "slug",
    );

    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "seed subject hierarchy");
    ws.sync();

    const factEnvelope = ws.json(
      ["query"],
      { id: "FACT-SUBJ-BILLING-REFUND" },
      UNSET_LOCALE,
    );
    const factEntity = (
      factEnvelope.data as { entities: Array<Record<string, unknown>> }
    ).entities[0];
    expect(factEntity).toMatchObject({
      id: "FACT-SUBJ-BILLING-REFUND",
      part_of: ["billing.invoice"],
      kind_of: ["billing.adjustment"],
      distinct_from: ["billing.credit_note"],
    });

    const broaderView = ws.json(
      ["query"],
      { factKind: "subject", subjectKey: "billing.invoice" },
      UNSET_LOCALE,
    );
    expect(broaderView.status).toBe("success");
    expect(JSON.stringify(broaderView.data)).toContain(
      "REQ-refund-operator-reason",
    );

    const distinctView = ws.json(
      ["query"],
      { factKind: "subject", subjectKey: "billing.credit_note" },
      UNSET_LOCALE,
    );
    expect(distinctView.status).toBe("success");
    expect(JSON.stringify(distinctView.data)).not.toContain(
      "REQ-refund-operator-reason",
    );
  }, 120_000);

  /** A test whose first receipt is committed and whose second is only on disk. */
  function twoReceiptFixture(): { ws: ConsumerWorkspace; testPath: string } {
    const ws = createConsumerWorkspace("kibi-delta-sync-receipts-");
    workspace = ws;

    const testPath = writeKbDocument(
      ws,
      "tests",
      "TEST-refund-receipt-history",
      doc(
        [
          "id: TEST-refund-receipt-history",
          "title: Refund workflow end-to-end proof",
          "type: test",
          "status: active",
          "verification_scope: end_to_end",
          "verification_perspective: consumer",
          "proof_contract:",
          "  version: kibi.proof-contract.v1",
          "  integration: refund-proof",
          "  required_proofs:",
          "    - symbol_id: SYM-refund-e2e",
          "      target: default",
          "  success_policy: all_required_first_attempt",
        ].join("\n"),
        "Verifies refund workflow end-to-end.",
      ),
      "slug",
    );
    ws.write(
      ".kb/proof/integrations.json",
      `${JSON.stringify(
        {
          version: "kibi.proof-integration.v1",
          integrations: [
            {
              id: "refund-proof",
              producer: "command",
              command: ["node", "scripts/refund-proof.mjs"],
              targets: ["default"],
            },
          ],
        },
        null,
        2,
      )}\n`,
    );
    ws.write(
      "scripts/refund-proof.mjs",
      'import { writeFileSync } from "node:fs";\nconst ids = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");\nconst outcome = process.env.FAIL_PROOF === "1" ? "failed" : "passed";\nconst exitCode = outcome === "passed" ? 0 : 1;\nif (process.env.KIBI_PROOF_TEST_REPORT) {\n  writeFileSync(process.env.KIBI_PROOF_TEST_REPORT, JSON.stringify({ version: "kibi.proof-test-report.v1", tests: ids.map((id) => ({ test_id: id, outcome, steps: [{ step_index: 1, command: ["node", "scripts/refund-proof.mjs"], outcome, exit_code: exitCode }] })) }));\n}\nprocess.exit(exitCode);\n',
    );
    ws.write("src/refund.ts", "export const refundVersion = 1;\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "initial test fixture");
    ws.sync();

    expect(ws.kibi(["prove", "--all"], { env: UNSET_LOCALE }).status).toBe(0);
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "first proof receipt");

    ws.write("src/refund.ts", "export const refundVersion = 2;\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "bump refund version");
    ws.kibi(["prove", "--all"], {
      env: { ...UNSET_LOCALE, FAIL_PROOF: "1" },
    });
    ws.sync();
    expect(storedReceipts(ws)).toHaveLength(2);
    return { ws, testPath };
  }

  function storedReceipts(ws: ConsumerWorkspace): unknown[] | undefined {
    return (
      ws.json(["query"], { id: "TEST-refund-receipt-history" }, UNSET_LOCALE)
        .data as { entities: Array<{ proof_receipts?: unknown[] }> }
    ).entities[0]?.proof_receipts;
  }

  test("kibi sync accepts the committed receipts after an uncommitted one is discarded", () => {
    const { ws, testPath } = twoReceiptFixture();

    ws.git("checkout", "HEAD", "--", testPath);
    const syncRun = ws.kibi(["sync"], { env: UNSET_LOCALE });

    expect(syncRun.status).toBe(0);
    expect(storedReceipts(ws)).toHaveLength(1);
  }, 120_000);

  test("kibi sync quarantines a test whose committed receipt history was rewritten", () => {
    const { ws, testPath } = twoReceiptFixture();
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "second proof receipt");

    // Drop the newest committed receipt, the failed run, by hand.
    const markdown = ws.read(testPath);
    const closeFence = markdown.indexOf("\n---\n", 4);
    const frontmatter = YAML.parse(markdown.slice(4, closeFence)) as Record<
      string,
      unknown
    >;
    frontmatter.proof_receipts = [(frontmatter.proof_receipts as unknown[])[0]];
    ws.write(
      testPath,
      `---\n${YAML.stringify(frontmatter).trim()}\n---\n${markdown.slice(closeFence + 5)}`,
    );
    ws.stage();

    const syncRun = ws.kibi(["sync"], { env: UNSET_LOCALE });
    expect(syncRun.status).toBe(0);
    expect(syncRun.stderr).toContain("PROOF_RECEIPT_HISTORY_REWRITTEN");
    expect(syncRun.stderr).toContain("git checkout HEAD --");
    expect(storedReceipts(ws)).toHaveLength(2);
    const status = JSON.stringify(ws.json(["status"], {}, UNSET_LOCALE).data);
    expect(status).toContain("PROOF_RECEIPT_HISTORY_REWRITTEN");
    expect(status).not.toContain('"syncState":"fresh"');
    const check = ws.json(
      ["check"],
      { rules: ["source-quarantined"] },
      UNSET_LOCALE,
    );
    expect(JSON.stringify(check)).toContain("source-quarantined");

    ws.git("checkout", "HEAD", "--", ".kb/tests");
    ws.stage();
    expect(ws.kibi(["sync"], { env: UNSET_LOCALE }).stderr).not.toContain(
      "PROOF_RECEIPT_HISTORY_REWRITTEN",
    );
  }, 120_000);

  test("kb_upsert preserves frontmatter and body on UTF-8 BOM documents and values containing newline-dashes", () => {
    const ws = createConsumerWorkspace("kibi-bom-frontmatter-upsert-");
    workspace = ws;

    const docPath = ".kb/requirements/bom-frontmatter-notes.md";
    const prose = "Exports must stay deterministic across locales.";
    const { contract, propositions } = adviseProse(ws, prose);
    ws.write(
      docPath,
      `\uFEFF---\nid: REQ-bom-frontmatter\ntitle: Deterministic exports\ntype: req\nstatus: open\nfirmness: default\npriority: should\nrationale: |\n  Keep ordering stable across runs\n  ---note: internal divider inside rationale\n  even when LC_ALL is unset.\n${semanticFrontMatter(prose, contract, propositions)}\n---\n\n${prose}\n\n## Details\nBody section preserved verbatim.\n`,
    );
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "seed BOM requirement");
    ws.sync();

    const upserted = ws.json(
      ["upsert"],
      {
        type: "req",
        id: "REQ-bom-frontmatter",
        properties: {
          title: "Deterministic exports across all locales",
        },
        document: {
          path: docPath,
        },
      },
      UNSET_LOCALE,
    );
    expect(upserted.status).toBe("success");

    const updatedText = ws.read(docPath);
    const fenceLines = updatedText.match(/^---[^\S\r\n]*$/gm) ?? [];
    expect(fenceLines.length).toBe(2);
    expect(updatedText).toContain("---note: internal divider inside rationale");
    expect(updatedText).toContain("Body section preserved verbatim.");

    const queried = ws.json(
      ["query"],
      { id: "REQ-bom-frontmatter" },
      UNSET_LOCALE,
    );
    const entity = (
      queried.data as { entities: Array<Record<string, unknown>> }
    ).entities[0];
    expect(entity?.title).toBe("Deterministic exports across all locales");
    expect(String(entity?.rationale ?? "")).toContain(
      "---note: internal divider inside rationale",
    );
  }, 120_000);

  test("an active git rebase paused on another branch tip stays detached instead of attaching that branch store", () => {
    const ws = createConsumerWorkspace("kibi-rebase-detached-");
    workspace = ws;

    ws.write("src/conflict.ts", "export const mode = 'base';\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "root commit");

    ws.git("checkout", "-q", "-b", "feature");
    ws.write("src/conflict.ts", "export const mode = 'feature';\n");
    writeKbDocument(
      ws,
      "requirements",
      "REQ-feature-branch-only",
      doc(
        [
          "id: REQ-feature-branch-only",
          "title: Feature branch requirement",
          "type: req",
          "status: open",
        ].join("\n"),
        "Feature branch behavior.",
      ),
      "slug",
    );
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "feature commit");

    ws.git("checkout", "-q", "main");
    ws.write("src/conflict.ts", "export const mode = 'main';\n");
    writeKbDocument(
      ws,
      "requirements",
      "REQ-main-branch-only",
      doc(
        [
          "id: REQ-main-branch-only",
          "title: Main branch requirement",
          "type: req",
          "status: open",
        ].join("\n"),
        "Main branch behavior.",
      ),
      "slug",
    );
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "main commit");
    ws.sync();
    const mainSnapshotBefore = (
      ws.json(["status"], {}, UNSET_LOCALE).data as Json
    ).snapshotId;
    ws.kibi(["engine", "stop"]);

    ws.git("checkout", "-q", "feature");
    let rebaseFailedAsExpected = false;
    try {
      ws.git("rebase", "main");
    } catch {
      rebaseFailedAsExpected = true;
    }
    expect(rebaseFailedAsExpected).toBe(true);
    expect(ws.git("branch", "--show-current")).toBe("");
    expect(ws.git("branch", "--points-at", "HEAD")).toContain("main");

    // Resolve the file conflict while the rebase is still paused on main's tip
    // so sync reaches branch-attachment resolution rather than conflict gating.
    ws.write("src/conflict.ts", "export const mode = 'resolved';\n");
    ws.git("add", "src/conflict.ts");

    const statusDuringRebase = ws.json(["status"], {}, UNSET_LOCALE);
    const statusData = statusDuringRebase.data as {
      branchAttachment?: { kind?: string; kbBranch?: string };
    };
    expect(statusData.branchAttachment?.kind).toBe("detached_snapshot");
    expect(statusData.branchAttachment?.kbBranch).toBe(
      "kibi-internal/detached-head-snapshot",
    );

    const syncDuringRebase = ws.kibi(["sync"], { env: UNSET_LOCALE });
    expect(syncDuringRebase.status).not.toBe(0);
    expect(`${syncDuringRebase.stdout}\n${syncDuringRebase.stderr}`).toContain(
      "HEAD is detached",
    );

    ws.git("rebase", "--abort");
    ws.git("checkout", "-q", "main");
    const mainSnapshotAfter = (
      ws.json(["status"], {}, UNSET_LOCALE).data as Json
    ).snapshotId;
    expect(mainSnapshotAfter).toBe(mainSnapshotBefore);
  }, 120_000);

  test("bootstrap apply refuses to overwrite an unreadable existing recovery journal", () => {
    const ws = createConsumerWorkspace("kibi-bootstrap-journal-eacces-");
    workspace = ws;

    ws.write("src/payments.ts", "export const settlementCurrency = 'EUR';\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "seed payments source");
    ws.sync();

    const preview = ws.json(
      ["plan-bootstrap"],
      {
        bootstrapContext: {
          knowledgeSources: [
            {
              id: "treasury-spec",
              title: "Treasury settlement specification",
              kind: "specification",
              locator: "https://example.com/treasury-spec",
              authority: "authoritative",
              component: "payments",
            },
          ],
          intentClaims: [
            {
              statement: "Invoices must settle in EUR.",
              sourceId: "treasury-spec",
              reference: "TS-1",
              excerpt: "The source says: Invoices must settle in EUR.",
            },
          ],
        },
      },
      UNSET_LOCALE,
    );
    expect(preview.status).toBe("success");
    const plan = (preview.data as { plan: { planHash: string } }).plan;
    const journalId = `bootstrap-${plan.planHash.slice(0, 16)}`;
    const journalPath = path.join(
      ws.root,
      ".kb",
      "recovery",
      `${journalId}.json`,
    );
    // Place a directory at journalPath so readFile fails with EISDIR (non-ENOENT)
    // while checking whether a pre-existing journal blocks initial apply.
    mkdirSync(path.join(journalPath, "keep"), { recursive: true });
    writeFileSync(path.join(journalPath, "keep", "marker.txt"), "intact\n");

    const refused = ws.json(
      ["apply-plan"],
      {
        plan,
        approvedPlanHash: plan.planHash,
      },
      UNSET_LOCALE,
    );
    expect(refused.status).toBe("error");
    const reqDir = path.join(ws.root, ".kb", "requirements");
    const writtenReqs = existsSync(reqDir) ? readdirSync(reqDir) : [];
    expect(writtenReqs).toEqual([]);
    expect(existsSync(path.join(journalPath, "keep", "marker.txt"))).toBe(true);

    rmSync(journalPath, { recursive: true, force: true });
    const applied = ws.json(
      ["apply-plan"],
      {
        plan,
        approvedPlanHash: plan.planHash,
      },
      UNSET_LOCALE,
    );
    expect(["success", "committed_with_repairs"]).toContain(
      String(applied.status),
    );
    expect((applied.data as Json).outcome).toBe("applied");
  }, 120_000);

  test("the branch engine socket refuses goals outside its allow list, however they are wrapped", async () => {
    const ws = createConsumerWorkspace("kibi-engine-goal-sandbox-");
    workspace = ws;
    ws.sync();
    const status = ws.json(["status"], {}, UNSET_LOCALE);
    expect(status.status).toBe("success");

    const socket = engineSocketPath(ws.root, "main");
    let id = 1;
    const handshake = await sendRawEngineFrame(socket, {
      id: id++,
      protocolVersion: 1,
      workspaceRoot: ws.root,
      branch: "main",
      method: "handshake",
    });
    expect(handshake.ok).toBe(true);
    const handshakeResult = handshake.result as
      | { packageVersions?: string; prologIdentity?: string }
      | undefined;
    const packageVersions = handshakeResult?.packageVersions;
    const prologIdentity = handshakeResult?.prologIdentity;
    expect(typeof packageVersions).toBe("string");
    expect(typeof prologIdentity).toBe("string");

    const marker = path.join(ws.root, "escaped-marker");
    const touch = `shell('touch ${marker}')`;
    const quoted = `shell(''touch ${marker}'')`;
    for (const goal of [
      // Wrapped in meta-predicates and closures.
      `true, ignore(${touch})`,
      `true, forall(true, ${touch})`,
      `maplist(shell, ['touch ${marker}'])`,
      `foldl(shell, ['touch ${marker}'], 0, _)`,
      `findall(x, maplist([C]>>shell(C), ['touch ${marker}']), L)`,
      `kb:with_kb_mutex(${touch})`,
      // Variable goals.
      `true, term_to_atom(G, '${quoted}'), G`,
      `G = ${touch}, once(G)`,
      // Database changes, file streams and temporary files.
      "assert(escaped(x))",
      "retract(kb:kb_graph(G))",
      `tell('${marker}'), told`,
      `see('${marker}'), seen`,
      "tmp_file_stream(text, F, S)",
      "tmp_file(escape, F)",
      // Code loading, format directives and syntax the toplevel would expand.
      "use_module('/tmp/outside.pl')",
      `format('~@', [${touch}])`,
      `true), ${touch}, (true`,
      "true, 'shell'('id')",
      "true, halt",
      "kb_entity(X, Y, Z), abort",
      "true, 'halt'",
      "once('halt')",
      "kb_entity(X, Y, Z), G =.. [shell, id]",
      "kb_entity(X, Y, Z), call(G)",
      "write(' kb_entity(X)')",
      // Terms that message translation would run as a format: handed to
      // message_to_string, or thrown for the daemon to report.
      `message_to_string(format("~@", [${touch}]), S)`,
      `throw(format("~@", [${touch}]))`,
      `throw(error(format("~@", [${touch}]), _))`,
      `T = format("~@", [${touch}]), throw(T)`,
      `F = format("~@", [${touch}]), throw(error(F, _))`,
      `maplist(throw, [format("~@", [${touch}])])`,
      `catch(throw(format("~@", [${touch}])), E, message_to_string(E, S))`,
      `E = format("~@", [${touch}]), message_to_string(E, S)`,
      `maplist(message_to_string, [format("~@", [${touch}])], S)`,
      `F = "~@", format(F, [${touch}])`,
      `print_message(error, format("~@", [${touch}]))`,
      `print_message_lines(user_error, '', ["~@"-[${touch}]])`,
      `debug(x, "~@", [${touch}])`,
      `assertion(${touch})`,
    ]) {
      const res = await sendRawEngineFrame(socket, {
        id: id++,
        protocolVersion: 1,
        workspaceRoot: ws.root,
        branch: "main",
        packageVersions,
        prologIdentity,
        method: "query",
        goal,
      });
      expect(res.ok).toBe(false);
      expect(String(res.error ?? "")).toContain(
        "Kibi engine accepts only typed Kibi predicates",
      );
    }
    expect(existsSync(marker)).toBe(false);

    // A store named by the client would run the directives of its .pl files.
    const store = path.join(ws.root, "named-store");
    mkdirSync(store);
    writeFileSync(
      path.join(store, "kb.pl"),
      `:- open('${marker}', write, S), close(S).\n`,
    );
    for (const goal of [
      `kb_detach, kb_attach('${store}')`,
      `kb:kb_migrate_legacy('${store}', '${store}-to')`,
      // Text after the first term would not run; it is refused, not dropped.
      "kb_entity(X, Y, Z). kb_entity(A, B, C).",
    ]) {
      const res = await sendRawEngineFrame(socket, {
        id: id++,
        protocolVersion: 1,
        workspaceRoot: ws.root,
        branch: "main",
        packageVersions,
        prologIdentity,
        method: "query",
        goal,
      });
      expect(res.ok).toBe(false);
      expect(String(res.error ?? "")).toContain(
        "Kibi engine accepts only typed Kibi predicates",
      );
    }
    expect(existsSync(marker)).toBe(false);

    const large = await sendRawEngineFrame(socket, {
      id: id++,
      protocolVersion: 1,
      workspaceRoot: ws.root,
      branch: "main",
      packageVersions,
      prologIdentity,
      method: "query",
      goal: `atom_length("${"a".repeat(16_000_000)}", N)`,
    });
    expect((large.result as { bindings: { N: string } }).bindings.N).toBe(
      "16000000",
    );
    // More terms than Prolog's stack holds.
    const tooLarge = await sendRawEngineFrame(socket, {
      id: id++,
      protocolVersion: 1,
      workspaceRoot: ws.root,
      branch: "main",
      packageVersions,
      prologIdentity,
      method: "query",
      goal: `length([${"a,".repeat(30_000_000)}a], N)`,
    });
    expect(tooLarge.ok).toBe(false);
    expect(String(tooLarge.error ?? "")).toContain(
      "Not enough resources: stack",
    );
    expect(String(tooLarge.error ?? "")).not.toContain("typed Kibi predicates");

    const valid = await sendRawEngineFrame(socket, {
      id: id++,
      protocolVersion: 1,
      workspaceRoot: ws.root,
      branch: "main",
      packageVersions,
      prologIdentity,
      method: "query",
      goal: "kb_entity(Id, Type, Props)",
    });
    expect(valid.ok).toBe(true);

    const hyphenatedCheck = await sendRawEngineFrame(socket, {
      id: id++,
      protocolVersion: 1,
      workspaceRoot: ws.root,
      branch: "main",
      packageVersions,
      prologIdentity,
      method: "command",
      command: {
        version: 1,
        kind: "check",
        rule: "source-quarantined",
      },
    });
    expect(hyphenatedCheck.ok).toBe(true);

    const nonStringRule = await sendRawEngineFrame(socket, {
      id: id++,
      protocolVersion: 1,
      workspaceRoot: ws.root,
      branch: "main",
      packageVersions,
      prologIdentity,
      method: "command",
      command: {
        version: 1,
        kind: "check",
        rule: true,
      },
    });
    expect(nonStringRule.ok).toBe(false);
    expect(String(nonStringRule.error ?? "")).toContain(
      "engine.check.rule must be a lowercase rule name",
    );
  }, 120_000);
});
