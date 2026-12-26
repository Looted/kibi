/**
 * The workspace every host is driven in. It is apart from the drivers so that
 * a package's unit tests can use it without loading the host matrix.
 */
import fs from "node:fs";
import path from "node:path";
import {
  assumptionPath,
  serializeAssumption,
} from "../../packages/agent-core/src/assumptions";
import {
  firmEditStatementHash,
  readRequirementStatement,
} from "../../packages/agent-core/src/firm-edit-review";
import {
  CHECKOUT_SOURCE,
  COORDINATES_YAML,
  SYMBOLS_YAML,
  cleanupTempDirs,
  tempDir,
  write,
} from "../../packages/claude/tests/fixture";

export const FIRM_FILE = "src/checkout.ts";
export const SOURCE_FILE = "src/helper.ts";

export function cleanupAll(): void {
  cleanupTempDirs();
}

/**
 * A workspace that adopted Kibi, whose `computeTotal` implements a firm
 * requirement and whose `src/helper.ts` no requirement owns.
 */
export function createWorkspace(): string {
  const root = tempDir("kibi-matrix-ws-");
  fs.mkdirSync(path.join(root, ".git"));
  write(root, ".kb/manifest.json", '{"manifestVersion":1}\n');
  write(root, ".kb/symbols.yaml", SYMBOLS_YAML);
  write(root, ".kb/symbol-coordinates.yaml", COORDINATES_YAML);
  write(
    root,
    ".kb/requirements/REQ-checkout-rounding.md",
    "---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: open\nlinks:\n  - type: constrains\n    target: FACT-checkout-total\n  - type: requires_property\n    target: FACT-total-rounding-cents\n  - ADR-money-as-decimal\n---\n\nTotals round half up to two decimals.\n\n## Why\n\nFinance reconciles every order to the cent.\n",
  );
  write(
    root,
    ".kb/facts/FACT-total-rounding-cents.md",
    "---\nid: FACT-total-rounding-cents\ntitle: Totals round half up to two decimals\nstatus: active\n---\n",
  );
  write(
    root,
    ".kb/adr/ADR-money-as-decimal.md",
    "---\nid: ADR-money-as-decimal\ntitle: Money is computed as decimal cents\nstatus: accepted\n---\n",
  );
  write(root, FIRM_FILE, CHECKOUT_SOURCE);
  write(root, SOURCE_FILE, "export const helper = 1;\n");
  return root;
}

/** Leaves an open assumption on the workspace's firm requirement. */
export function assumeOnFirmRequirement(root: string): void {
  const id = "REQ-checkout-rounding";
  write(
    root,
    String(assumptionPath(id, "code_contradiction", FIRM_FILE, "computeTotal")),
    serializeAssumption({
      version: 1,
      kind: "code_contradiction",
      requirementId: id,
      statementHash: firmEditStatementHash(
        String(readRequirementStatement(root, id)),
      ),
      question: "Should totals round down?",
      recommendation: "Keep rounding up.",
      rollback: [],
      recordedAt: new Date().toISOString(),
      sourceFile: FIRM_FILE,
      symbol: "computeTotal",
      behaviourCommit: "abc1234",
      side: "keep_code",
    }),
  );
}
