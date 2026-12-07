import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  CODE_CONTRADICTION_VERSION,
  type CodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import {
  FIRM_REQUIREMENT_CONTRADICTED_RULE,
  collectFirmRequirementContradictedViolations,
  readDocumentText,
} from "../../../src/public/operations/code-contradictions.js";

const STATEMENT = "A default value stays in place.";

function record(requirementId: string): CodeContradiction {
  return {
    version: CODE_CONTRADICTION_VERSION,
    requirementId,
    sourceFile: "src/config.ts",
    symbol: "config",
    note: "default: undefined",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: "sha256:x",
    startLine: 1,
    endLine: 1,
    recordedAt: "2026-12-02T00:00:00.000Z",
  };
}

describe("firm-requirement-contradicted", () => {
  test("reports each current firm requirement with an open contradiction", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-contradicted-"));
    try {
      mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
      writeFileSync(
        path.join(root, ".kb", "requirements", "REQ-a.md"),
        `---\nid: REQ-a\ntitle: Default stays\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
      );
      const rules = new Set([FIRM_REQUIREMENT_CONTRADICTED_RULE]);
      const records = [record("REQ-a"), record("REQ-gone")];
      expect(
        collectFirmRequirementContradictedViolations(
          new Set(["decision-firm-edited"]),
          root,
          () => records,
        ),
      ).toEqual([]);
      const [violation, ...more] = collectFirmRequirementContradictedViolations(
        rules,
        root,
        () => records,
      );
      expect(more).toEqual([]);
      expect(violation).toMatchObject({
        rule: "firm-requirement-contradicted",
        entityId: "REQ-a",
        source: ".kb/requirements/REQ-a.md",
        evidence: { requirement: "REQ-a", statement: STATEMENT },
      });
      expect(violation?.description).toContain("REQ-a is a firm requirement");
      expect(violation?.suggestion).toContain('record verdict "holds"');
      expect(readDocumentText(path.join(root, "missing.md"))).toBeUndefined();
      // The workspace reader finds nothing recorded here.
      expect(collectFirmRequirementContradictedViolations(rules, root)).toEqual(
        [],
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
