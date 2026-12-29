// executable_for TEST-bootstrap-local-semantic-offer
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

/** The offers `plan-bootstrap` makes for a repository with these documents. */
function offersFor(documents: readonly string[]): readonly Json[] {
  ws = createConsumerWorkspace("kibi-bootstrap-offer-");
  for (const file of documents)
    if (!/^(AGENTS|CLAUDE|GEMINI)\.md$/.test(file))
      ws.write(file, `# ${file}\n`);
  ws.git("add", ".");
  ws.git("commit", "-m", "Add documents");
  ws.sync();
  const result = ws.json(["plan-bootstrap"], {});
  expect(result.status).toBe("success");
  return (result.data as Json).pluginOffers as readonly Json[];
}

function offeredFor(documents: readonly string[]): readonly string[] {
  return offersFor(documents).map((offer) => String(offer.package));
}

const BOILERPLATE = [
  "README.md",
  "CHANGELOG.md",
  "LICENSE.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "SECURITY.md",
  // kibi init writes these.
  "AGENTS.md",
  "CLAUDE.md",
  "GEMINI.md",
];
const PROSE = [
  "docs/billing.md",
  "docs/delivery.md",
  "docs/retries.md",
  "docs/sessions.md",
];

describe("kibi plan-bootstrap and the local semantics offer", () => {
  test("never offers local semantics, whatever documents the repository holds", () => {
    const offered = offeredFor([...BOILERPLATE, ...PROSE, "docs/webhooks.md"]);
    expect(offered).toContain("@getkibi/plugin-jev");
    expect(offered).not.toContain("@getkibi/plugin-local-semantic");
  });

  test("the package's activation example runs a hand install in shadow mode", () => {
    const readme = readFileSync(
      new URL("../../../plugin-local-semantic/README.md", import.meta.url),
      "utf8",
    );
    const [, block] = /```json\n([\s\S]*?)```/.exec(readme) ?? [];
    const [activation] = JSON.parse(block ?? "{}").kibi.plugins;
    expect(Object.values(activation.capabilities)).toEqual(
      Array.from({ length: 4 }, () => ({ mode: "shadow" })),
    );
  });

  test("offers no semantic plugin for four documents besides the boilerplate", () => {
    expect(offeredFor([...BOILERPLATE, ...PROSE])).not.toContain(
      "@getkibi/plugin-jev",
    );
  });
});
