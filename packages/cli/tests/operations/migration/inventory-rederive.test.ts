import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseYaml as loadYaml } from "../../../src/utils/yaml-frontmatter.js";
import { discoverSourceFiles } from "../../../src/commands/sync/discovery.js";
import { extractFromMarkdown } from "../../../src/extractors/markdown.js";
import {
  applyInventoryRederivation,
  applyInventoryRederivationDroppingGrounding,
  applySafeInventoryRederivations,
  planInventoryRederivation,
} from "../../../src/operations/migration/inventory-rederive.js";
import { writePendingSourceReceipt } from "../../../src/operations/mutation/source-authoring.js";
import { analyzeSemanticAdvisorInput } from "../../../src/operations/semantic-advisor/analyze-prose.js";
import { validateSemanticInventoryBoundary } from "../../../src/operations/semantic-advisor/ingestion-boundary.js";
import { ensureBranchStoreManifest } from "../../../src/utils/branch-store-locator.js";
import {
  currentPropositions,
  writeCurrentRequirement,
  writeDriftedRequirement,
} from "../../helpers/schema6-fixture.js";

function boundaryErrors(root: string, id: string): string[] {
  const result = extractFromMarkdown(
    path.join(root, ".kb", "requirements", `${id}.md`),
  );
  const payload = {
    type: "req",
    id,
    properties: result.entity as unknown as Record<string, unknown>,
    relationships: result.relationships,
  };
  return [
    ...validateSemanticInventoryBoundary(
      payload,
      result.relationships,
      analyzeSemanticAdvisorInput({ payload }).receipt,
    ).errors,
  ];
}

describe("semantic inventory re-derivation", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "kibi-rederive-"));
    // Receipts are written inside Git only.
    mkdirSync(path.join(root, ".git"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  test("reports every drifted requirement and only those", () => {
    writeDriftedRequirement(root, "REQ-upload-resume", 0);
    writeDriftedRequirement(root, "REQ-upload-unsafe", 1);
    writeCurrentRequirement(root, "REQ-upload-current", "Uploads must log.");

    const plans = planInventoryRederivation(root);

    expect(plans.map((plan) => plan.requirementId)).toEqual([
      "REQ-upload-resume",
      "REQ-upload-unsafe",
    ]);
    for (const plan of plans) {
      expect(plan.errors.join("; ")).toContain(
        "does not match advisor proposition",
      );
    }
  });

  test("keeps matching claims modeled and makes reclassified claims unresolved", () => {
    const { propositions } = writeDriftedRequirement(
      root,
      "REQ-upload-resume",
      0,
    );
    const [plan] = planInventoryRederivation(root);

    expect(plan?.safe).toBe(true);
    expect(plan?.summary).toEqual({
      keptModeled: 1,
      roleChanges: 2,
      newlyUnresolved: 1,
      droppedClaims: 0,
      downgradedModeled: 0,
    });
    const byKey = new Map(
      plan?.contract.semantic_inventory.map((entry) => [
        entry.claim_key,
        entry,
      ]),
    );
    // Claim 0: descriptive -> normative, its grounding keeps it modeled.
    expect(byKey.get(propositions[0]?.claim_key ?? "")).toMatchObject({
      role: "normative",
      status: "modeled",
    });
    // Claim 1: rationale -> normative; never silently modeled.
    const reclassified = byKey.get(propositions[1]?.claim_key ?? "");
    expect(reclassified?.role).toBe("normative");
    expect(["ambiguous", "ontology_gap", "missing"]).toContain(
      reclassified?.status ?? "",
    );
    expect(plan?.contract.logic_claims).toContain(
      propositions[1]?.claim_key ?? "",
    );
  });

  test("applying a safe re-derivation makes the requirement pass ingestion and changes only contract fields", () => {
    writeDriftedRequirement(root, "REQ-upload-resume", 0);
    const file = path.join(root, ".kb/requirements/REQ-upload-resume.md");
    const before = readFileSync(file, "utf8");
    expect(boundaryErrors(root, "REQ-upload-resume").length).toBeGreaterThan(0);

    const outcome = applyInventoryRederivation(root, "REQ-upload-resume");

    expect(outcome.outcome).toBe("rederived");
    expect(boundaryErrors(root, "REQ-upload-resume")).toEqual([]);
    const after = readFileSync(file, "utf8");
    const body = (content: string) => content.slice(content.lastIndexOf("---"));
    expect(body(after)).toBe(body(before));
    const frontmatter = (content: string) =>
      loadYaml(content.split("---")[1] ?? "") as Record<string, unknown>;
    const contractKeys = ["semantic_inventory", "logic_claims"];
    const strip = (data: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(data).filter(([key]) => !contractKeys.includes(key)),
      );
    expect(strip(frontmatter(after))).toEqual(strip(frontmatter(before)));
  });

  test("rebinds the pending-source receipt of a rewritten untracked requirement", () => {
    writeDriftedRequirement(root, "REQ-upload-resume", 0);
    const relative = ".kb/requirements/REQ-upload-resume.md";
    const file = path.join(root, relative);
    const before = readFileSync(file);
    writePendingSourceReceipt(
      root,
      relative,
      createHash("sha256").update(before).digest("hex"),
    );
    const receiptPath = path.join(
      root,
      ".kb/recovery/pending-sources",
      `${createHash("sha256").update(relative).digest("hex")}.json`,
    );

    expect(applyInventoryRederivation(root, "REQ-upload-resume").outcome).toBe(
      "rederived",
    );

    const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
      path: string;
      afterHash: string;
    };
    expect(receipt.path).toBe(relative);
    expect(receipt.afterHash).toBe(
      createHash("sha256").update(readFileSync(file)).digest("hex"),
    );
    expect(receipt.afterHash).not.toBe(
      createHash("sha256").update(before).digest("hex"),
    );
  });

  test("a re-derived untracked requirement passes sync source discovery (round-2 evidence replay)", async () => {
    // Replays the eval checkout: .kb/ restored from a tarball, never tracked,
    // every file bound by a kb_upsert receipt, then a migrate re-derivation.
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
    writeDriftedRequirement(root, "REQ-upload-resume", 0);
    const relative = ".kb/requirements/REQ-upload-resume.md";
    writePendingSourceReceipt(
      root,
      relative,
      createHash("sha256")
        .update(readFileSync(path.join(root, relative)))
        .digest("hex"),
    );

    expect(applySafeInventoryRederivations(root).rederived).toHaveLength(1);

    const discovered = await discoverSourceFiles(root, { trackedOnly: true });
    expect(discovered.markdownFiles).toContain(path.join(root, relative));
  });

  test("writes no receipt for a rewritten requirement that had none", () => {
    writeDriftedRequirement(root, "REQ-upload-resume", 0);
    applyInventoryRederivation(root, "REQ-upload-resume");
    expect(existsSync(path.join(root, ".kb/recovery/pending-sources"))).toBe(
      false,
    );
  });

  test("is idempotent: a second run finds nothing to re-derive", () => {
    writeDriftedRequirement(root, "REQ-upload-resume", 0);
    applySafeInventoryRederivations(root);
    const file = path.join(root, ".kb/requirements/REQ-upload-resume.md");
    const once = readFileSync(file, "utf8");

    expect(planInventoryRederivation(root)).toEqual([]);
    expect(applyInventoryRederivation(root, "REQ-upload-resume").outcome).toBe(
      "unchanged",
    );
    expect(readFileSync(file, "utf8")).toBe(once);
  });

  test("leaves a requirement whose grounding no longer matches a modeled claim for a manual fix", () => {
    const { propositions } = writeDriftedRequirement(
      root,
      "REQ-upload-unsafe",
      1,
    );
    const file = path.join(root, ".kb/requirements/REQ-upload-unsafe.md");
    const before = readFileSync(file, "utf8");

    const [plan] = planInventoryRederivation(root);
    expect(plan?.safe).toBe(false);
    expect(plan?.reasons.join("; ")).toContain(
      `grounded claim ${propositions[1]?.claim_key} is not a modeled claim`,
    );

    const result = applySafeInventoryRederivations(root);
    expect(result.rederived).toEqual([]);
    expect(result.manual.map((entry) => entry.requirementId)).toEqual([
      "REQ-upload-unsafe",
    ]);
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(() => applyInventoryRederivation(root, "REQ-upload-unsafe")).toThrow(
      "cannot be re-derived automatically",
    );
  });

  test("refuses to apply when the requirement changed after planning", () => {
    writeDriftedRequirement(root, "REQ-upload-resume", 0);
    const [plan] = planInventoryRederivation(root);
    const file = path.join(root, ".kb/requirements/REQ-upload-resume.md");
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace(
        "title: REQ-upload-resume",
        "title: REQ-upload-resume\nowner: someone-else",
      ),
      "utf8",
    );
    // A frontmatter edit outside the contract keeps the same plan.
    expect(planInventoryRederivation(root)[0]?.contractHash).toBe(
      plan?.contractHash ?? "",
    );
    expect(() =>
      applyInventoryRederivation(root, "REQ-upload-resume", "0".repeat(64)),
    ).toThrow("changed since planning");
  });

  test("an approved unsafe re-derivation drops exactly the orphaned grounding links and passes ingestion", () => {
    const { propositions, factId } = writeDriftedRequirement(
      root,
      "REQ-upload-unsafe",
      1,
    );
    const file = path.join(root, ".kb/requirements/REQ-upload-unsafe.md");
    const before = readFileSync(file, "utf8");
    const [plan] = planInventoryRederivation(root);
    expect(plan?.safe).toBe(false);
    expect(plan?.rederivableByDroppingGrounding).toBe(true);
    expect(plan?.orphanedGrounding).toEqual([
      {
        type: "requires_predicate",
        target: factId,
        claimKey: propositions[1]?.claim_key ?? "",
        inFrontMatter: true,
      },
    ]);

    // A drop list that differs from the plan is refused before any write.
    expect(() =>
      applyInventoryRederivationDroppingGrounding(
        root,
        "REQ-upload-unsafe",
        plan?.contractHash ?? "",
        [{ type: "requires_predicate", target: "FACT-other" }],
      ),
    ).toThrow("changed since planning");
    expect(readFileSync(file, "utf8")).toBe(before);

    const outcome = applyInventoryRederivationDroppingGrounding(
      root,
      "REQ-upload-unsafe",
      plan?.contractHash ?? "",
      [{ type: "requires_predicate", target: factId }],
    );
    expect(outcome.outcome).toBe("rederived");
    expect(boundaryErrors(root, "REQ-upload-unsafe")).toEqual([]);
    expect(planInventoryRederivation(root)).toEqual([]);
    const strip = (data: Record<string, unknown>) => {
      const {
        semantic_inventory: _inventory,
        logic_claims: _claims,
        semantic_source_hash: _hash,
        links: _links,
        ...rest
      } = data;
      return rest;
    };
    const frontmatterOf = (content: string) =>
      loadYaml(content.split("---")[1] ?? "") as Record<string, unknown>;
    expect(frontmatterOf(readFileSync(file, "utf8")).links).toBeUndefined();
    expect(strip(frontmatterOf(readFileSync(file, "utf8")))).toEqual(
      strip(frontmatterOf(before)),
    );
    // The grounding fact itself stays.
    expect(existsSync(path.join(root, ".kb", "facts", `${factId}.md`))).toBe(
      true,
    );
  });
});

describe("deriving the inventory of a requirement that states none", () => {
  const CLAIM = "Sessions must time out within 30 minutes.";
  let root: string;

  const write = (relative: string, content: string) => {
    const target = path.join(root, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  const requirement = (id: string, links = "") =>
    `---\nid: ${id}\ntitle: ${id}\ntype: req\nstatus: open\n${links}---\n${CLAIM}\n`;
  const always = { demand: () => true };

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "kibi-derive-"));
    mkdirSync(path.join(root, ".git"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  test("a requirement sync accepts as legacy content is left alone", () => {
    write(".kb/requirements/REQ-LEGACY.md", requirement("REQ-LEGACY"));
    expect(planInventoryRederivation(root)).toEqual([]);
    expect(
      planInventoryRederivation(root, undefined, { demand: () => false }),
    ).toEqual([]);
  });

  test("a demanded inventory records each assertive claim nobody classified as missing", () => {
    write(".kb/requirements/REQ-NEW.md", requirement("REQ-NEW"));
    const [plan] = planInventoryRederivation(root, undefined, always);

    expect(plan?.derived).toBe(true);
    expect(plan?.safe).toBe(true);
    expect(plan?.errors.length).toBeGreaterThan(0);
    expect(
      plan?.contract.semantic_inventory.map((entry) => entry.status),
    ).toEqual(["missing"]);
    expect(plan?.changes.map((change) => change.change)).toEqual([
      "new_unresolved",
    ]);
    expect(plan?.summary.newlyUnresolved).toBe(1);

    const outcome = applyInventoryRederivation(root, "REQ-NEW");
    // Outside Git no sync can run, so nothing is demanded and nothing written.
    expect(outcome.outcome).toBe("unchanged");
  });

  test("a claim a grounding link names is derived as modeled", () => {
    const [claim] = currentPropositions("REQ-GROUNDED", CLAIM);
    write(
      ".kb/requirements/REQ-GROUNDED.md",
      requirement(
        "REQ-GROUNDED",
        "links:\n  - type: requires_predicate\n    target: FACT-GROUNDED\n",
      ),
    );
    write(
      ".kb/facts/FACT-GROUNDED.md",
      `---\nid: FACT-GROUNDED\ntitle: grounded\ntype: fact\nstatus: active\nfact_kind: predicate\npredicate_namespace: test\npredicate_name: times_out\npredicate_args: [session, thirty]\ncanonical_key: times_out(session,thirty)\npolarity: assert\nclaim_key: ${claim?.claim_key}\nclaim_text: ${claim?.claim_text}\n---\nGrounding.\n`,
    );
    const [plan] = planInventoryRederivation(root, undefined, always);

    expect(plan?.derived).toBe(true);
    expect(plan?.safe).toBe(true);
    expect(
      plan?.contract.semantic_inventory.map((entry) => entry.status),
    ).toEqual(["modeled"]);
    expect(plan?.changes.map((change) => change.change)).toEqual([
      "new_modeled",
    ]);
    expect(plan?.summary.keptModeled).toBe(1);
  });

  test("only a grounding link makes a derived claim modeled", () => {
    const [claim] = currentPropositions("REQ-OTHER", CLAIM);
    write(
      ".kb/requirements/REQ-OTHER.md",
      requirement(
        "REQ-OTHER",
        "links:\n  - type: constrains\n    target: FACT-OTHER\n",
      ),
    );
    write(
      ".kb/facts/FACT-OTHER.md",
      `---\nid: FACT-OTHER\ntitle: other\ntype: fact\nstatus: active\nfact_kind: predicate\npredicate_namespace: test\npredicate_name: times_out\npredicate_args: [session, thirty]\ncanonical_key: times_out(session,thirty)\npolarity: assert\nclaim_key: ${claim?.claim_key}\nclaim_text: ${claim?.claim_text}\n---\nNot a grounding.\n`,
    );
    const [plan] = planInventoryRederivation(root, undefined, always);

    expect(plan?.contract.semantic_inventory.map((e) => e.status)).toEqual([
      "missing",
    ]);
    expect(plan?.changes.map((change) => change.change)).toEqual([
      "new_unresolved",
    ]);
  });

  test("a grounding link no claim of the prose matches needs a person", () => {
    write(
      ".kb/requirements/REQ-ORPHAN.md",
      requirement(
        "REQ-ORPHAN",
        "links:\n  - type: requires_predicate\n    target: FACT-ELSEWHERE\n",
      ),
    );
    const [plan] = planInventoryRederivation(root, undefined, always);

    expect(plan?.derived).toBe(true);
    expect(plan?.safe).toBe(false);
    expect(plan?.reasons.join(" ")).toContain("FACT-ELSEWHERE");
  });

  test("context claims stay non-logical", () => {
    write(
      ".kb/requirements/REQ-CONTEXT.md",
      `---\nid: REQ-CONTEXT\ntitle: c\ntype: req\nstatus: open\n---\n${CLAIM} For example, an idle tab closes after half an hour.\n`,
    );
    const [plan] = planInventoryRederivation(root, undefined, always);
    const statuses =
      plan?.contract.semantic_inventory.map((entry) => entry.status) ?? [];
    expect(statuses).toContain("nonlogical");
    expect(statuses).toContain("missing");
  });
});

describe("deriving through the current store's sync cache", () => {
  let root: string;
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.email=t@example.com",
        "-c",
        "user.name=T",
        "-c",
        "commit.gpgsign=false",
        "-C",
        root,
        ...args,
      ],
      { stdio: "pipe" },
    );

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "kibi-derive-git-"));
    git("init", "-q", "-b", "main");
    writeFileSync(path.join(root, "README.md"), "x\n");
    git("add", "README.md");
    git("commit", "-q", "-m", "init");
    mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
    writeFileSync(
      path.join(root, ".kb/requirements/REQ-NEW.md"),
      "---\nid: REQ-NEW\ntitle: n\ntype: req\nstatus: open\n---\nThe service must log every request.\n",
    );
    // Another branch store has synced, so a staged new source is new authoring.
    const store = ensureBranchStoreManifest(root, "other");
    writeFileSync(
      path.join(store, "sync-cache.json"),
      JSON.stringify({
        version: 2,
        hashes: { "elsewhere.md": "e" },
        seenAt: {},
        semanticHashes: {},
        semanticContracts: {},
      }),
    );
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  test("an untracked source HEAD does not contain is derived like a staged one", () => {
    const [plan] = planInventoryRederivation(root);
    expect(plan?.derived).toBe(true);
    expect(plan?.safe).toBe(true);
    git("add", ".kb/requirements/REQ-NEW.md");
    git("commit", "-q", "-m", "req");
    // Committed, its first compilation's baseline applies again.
    expect(planInventoryRederivation(root)).toEqual([]);
  });

  test("a staged new source is derived, applied and then accepted by ingestion", () => {
    git("add", ".kb/requirements/REQ-NEW.md");
    const [plan] = planInventoryRederivation(root);
    expect(plan?.derived).toBe(true);
    expect(plan?.safe).toBe(true);

    const result = applySafeInventoryRederivations(root);
    expect(result.rederived.map((outcome) => outcome.outcome)).toEqual([
      "rederived",
    ]);
    expect(result.manual).toEqual([]);
    expect(boundaryErrors(root, "REQ-NEW")).toEqual([]);
    // Once it states its contract the requirement is no longer derived.
    expect(planInventoryRederivation(root)).toEqual([]);
  });

  test("an unsafe derivation is refused when applied by id", () => {
    writeFileSync(
      path.join(root, ".kb/requirements/REQ-NEW.md"),
      "---\nid: REQ-NEW\ntitle: n\ntype: req\nstatus: open\nlinks:\n  - type: requires_predicate\n    target: FACT-ELSEWHERE\n---\nThe service must log every request.\n",
    );
    git("add", ".kb/requirements/REQ-NEW.md");
    expect(() => applyInventoryRederivation(root, "REQ-NEW")).toThrow(
      "cannot be re-derived automatically",
    );
  });
});
