import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * Upgrading a knowledge base that an older Kibi wrote, then running the
 * commands an operator runs next: `kibi migrate`, `kibi sync`, `kibi check`.
 * Two things an older Kibi left behind used to stop that sequence:
 *
 * - a requirement written without a proposition inventory that the next sync
 *   demands one of (INVENTORY_INGESTION_FAILED), which `kibi migrate` left
 *   for the person to write by hand;
 * - a pending-source receipt a legacy storage move renamed only inside the
 *   file, so a later write to the untracked file left a second receipt with
 *   the old hash behind (PENDING_SOURCE_HASH_DRIFT).
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const sha = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");

const requirement = (id: string, body: string) =>
  doc(`id: ${id}\ntitle: ${id}\ntype: req\nstatus: open`, body);

/** The receipts in the ledger, with the name each one is filed under. */
function receipts(ws: ConsumerWorkspace) {
  const directory = path.join(ws.root, ".kb", "recovery", "pending-sources");
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => ({
      name,
      ...(JSON.parse(readFileSync(path.join(directory, name), "utf8")) as {
        path: string;
        afterHash: string;
      }),
    }));
}

describe("a knowledge base written by an older Kibi", () => {
  test("a requirement without an inventory that sync demands is derived by kibi migrate", () => {
    const ws = createConsumerWorkspace("kibi-upgrade-inventory-");
    workspace = ws;

    // The store compiled this requirement before, as legacy content.
    const legacyBody = "Exports must include a header row.";
    ws.write(
      ".kb/requirements/REQ-LEGACY-EXPORT.md",
      requirement("REQ-LEGACY-EXPORT", legacyBody),
    );
    ws.sync();
    const legacyBefore = ws.read(".kb/requirements/REQ-LEGACY-EXPORT.md");

    // An older Kibi then wrote another one with no inventory.
    ws.write(
      ".kb/requirements/REQ-NEW-LOGGING.md",
      requirement("REQ-NEW-LOGGING", "The service must log every request."),
    );
    ws.stage();
    const refused = ws.kibi(["sync"]);
    // The requirement is quarantined; the sync itself succeeds.
    expect(refused.status).toBe(0);
    expect(refused.stderr).toContain(
      ".kb/requirements/REQ-NEW-LOGGING.md [INVENTORY_INGESTION_FAILED]",
    );
    expect(refused.stderr).not.toContain("REQ-LEGACY-EXPORT");
    expect(refused.stderr).toContain("kibi migrate");

    const migrated = ws.kibi(["migrate", "--yes"]);
    expect(migrated.status).toBe(0);
    expect(migrated.stdout).toContain(
      "Derived the semantic inventory of REQ-NEW-LOGGING",
    );

    // The derived ledger records what nobody classified as missing.
    const derived = ws.read(".kb/requirements/REQ-NEW-LOGGING.md");
    expect(derived).toContain(
      "semantic_inventory_version: kibi.semantic-inventory.v1",
    );
    expect(derived).toMatch(/status: missing/);
    // Content sync already accepted keeps its legacy treatment, byte for byte.
    expect(ws.read(".kb/requirements/REQ-LEGACY-EXPORT.md")).toBe(legacyBefore);

    ws.stage();
    const lifted = ws.kibi(["sync"]);
    expect(lifted.status).toBe(0);
    expect(lifted.stderr).not.toContain("quarantined");
    expect(ws.kibi(["migrate", "--yes"]).stdout).not.toContain("Derived");
  });

  test("a claim a grounding link names is derived as modeled", () => {
    const ws = createConsumerWorkspace("kibi-upgrade-grounded-");
    workspace = ws;
    ws.write(
      ".kb/requirements/REQ-BASE.md",
      requirement("REQ-BASE", "Exports must include a header row."),
    );
    ws.sync();

    const claim = "Sessions must time out within 30 minutes.";
    const advice = ws.json(["model"], {
      mode: "analyze",
      type: "req",
      id: "REQ-SESSION-TIMEOUT",
      text: claim,
    });
    const claimKey = JSON.stringify(advice).match(/CLAIM-[0-9A-F]{16}/)?.[0];
    expect(claimKey).toBeDefined();
    ws.write(
      ".kb/facts/FACT-SESSION.md",
      doc(
        "id: FACT-SESSION\ntitle: Session\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: user.session",
        "A user session is the signed-in period of one browser, not an API token.",
      ),
    );
    ws.write(
      ".kb/facts/FACT-SESSION-TIMEOUT.md",
      doc(
        [
          "id: FACT-SESSION-TIMEOUT",
          "title: Session timeout limit",
          "type: fact",
          "status: active",
          "fact_kind: property_value",
          "subject_key: user.session",
          "property_key: timeout_minutes",
          "operator: lte",
          "value_type: int",
          "value_int: 30",
          "canonical_key: user.session.timeout_minutes.lte.30",
          `claim_key: ${claimKey}`,
          `claim_text: ${claim}`,
        ].join("\n"),
        "Sessions time out within thirty minutes.",
      ),
    );
    ws.write(
      ".kb/requirements/REQ-SESSION-TIMEOUT.md",
      doc(
        [
          "id: REQ-SESSION-TIMEOUT",
          "title: Session timeout",
          "type: req",
          "status: open",
          "links:",
          "  - type: constrains",
          "    target: FACT-SESSION",
          "  - type: requires_property",
          "    target: FACT-SESSION-TIMEOUT",
        ].join("\n"),
        claim,
      ),
    );
    ws.stage();
    expect(ws.kibi(["sync"]).stderr).toContain("[INVENTORY_INGESTION_FAILED]");

    const migrated = ws.kibi(["migrate", "--yes"]);
    expect(migrated.status).toBe(0);
    expect(migrated.stdout).toContain(
      "REQ-SESSION-TIMEOUT: 1 claim(s) modeled from their grounding links, 0 recorded as missing",
    );
    ws.stage();
    expect(ws.kibi(["sync"]).status).toBe(0);
  });

  test("a legacy storage move keeps one receipt per file, so a later write does not read as hash drift", () => {
    const ws = createConsumerWorkspace("kibi-upgrade-receipts-");
    workspace = ws;

    // The legacy layout: entity documents under documentation/, its config,
    // and the receipts an older Kibi filed under the names of those paths.
    const scenario = doc(
      "id: SCEN-LEGACY\ntitle: Legacy scenario\ntype: scenario\nstatus: active",
      "Given a legacy export, the header row is present.",
    );
    ws.write("documentation/scenarios/SCEN-LEGACY.md", scenario);
    ws.write(
      ".kb/config.json",
      `${JSON.stringify({ paths: { scenarios: "documentation/scenarios" } })}\n`,
    );
    const manifest = JSON.parse(ws.read(".kb/manifest.json")) as Json;
    ws.write(
      ".kb/manifest.json",
      `${JSON.stringify({ ...manifest, schemaVersion: 18 }, null, 2)}\n`,
    );
    const legacyPath = "documentation/scenarios/SCEN-LEGACY.md";
    ws.write(
      `.kb/recovery/pending-sources/${sha(legacyPath)}.json`,
      `${JSON.stringify({ version: 1, path: legacyPath, afterHash: sha(scenario), branch: "main" })}\n`,
    );

    expect(ws.kibi(["migrate", "--yes"]).status).toBe(0);

    const movedPath = ".kb/scenarios/SCEN-LEGACY.md";
    const afterMove = receipts(ws).filter((entry) => entry.path === movedPath);
    expect(afterMove.map((entry) => entry.name)).toEqual([
      `${sha(movedPath)}.json`,
    ]);

    // Kibi rewrites the untracked file; the receipt follows it.
    const upsert = ws.json(["upsert"], {
      type: "scenario",
      id: "SCEN-LEGACY",
      properties: { title: "Legacy scenario, retitled", status: "active" },
    });
    expect(upsert.status).toBe("success");
    const sync = ws.kibi(["sync"]);
    expect(sync.status).toBe(0);
    expect(sync.stderr).not.toContain("hash drift");
  });

  test("kibi migrate folds a stray receipt an earlier migration left, so sync stops reading its old hash", () => {
    const ws = createConsumerWorkspace("kibi-upgrade-stray-receipt-");
    workspace = ws;

    const file = ".kb/scenarios/SCEN-STRAY.md";
    const original = doc(
      "id: SCEN-STRAY\ntitle: Stray scenario\ntype: scenario\nstatus: active",
      "Given an export, the header row is present.",
    );
    ws.write(file, original);
    const directory = ".kb/recovery/pending-sources";
    // The receipt every writer updates, current for the bytes on disk...
    ws.write(
      `${directory}/${sha(file)}.json`,
      `${JSON.stringify({ version: 1, path: file, afterHash: sha(original), branch: "main" })}\n`,
    );
    // ...and one a storage move left under the legacy path's name.
    ws.write(
      `${directory}/${sha("documentation/scenarios/SCEN-STRAY.md")}.json`,
      `${JSON.stringify({ version: 1, path: file, afterHash: sha("older bytes"), branch: "main" })}\n`,
    );
    const refused = ws.kibi(["sync"]);
    expect(refused.status).toBe(0);
    expect(refused.stderr).toContain("[PENDING_SOURCE_HASH_DRIFT]");
    expect(refused.stderr).toContain("kibi migrate");

    const plan = ws.json(["migrate", "--dry-run", "--format", "json"]);
    const folding = (plan.actions as Json[]).find(
      (action) => action.code === "pending_source_receipts_fold",
    );
    expect(folding?.safety).toBe("automatic");

    const migrated = ws.kibi(["migrate", "--yes"]);
    expect(migrated.status).toBe(0);
    expect(migrated.stdout).toContain(
      "Folded 1 stray pending-source receipt(s)",
    );
    expect(receipts(ws).map((entry) => entry.name)).toEqual([
      `${sha(file)}.json`,
    ]);
    expect(ws.kibi(["sync"]).status).toBe(0);
  });
});
