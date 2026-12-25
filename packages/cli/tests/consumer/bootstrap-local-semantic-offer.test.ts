// executable_for TEST-bootstrap-local-semantic-offer
import { afterEach, describe, expect, test } from "bun:test";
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

/** The packages `plan-bootstrap` offers for a repository with these documents. */
function offeredFor(documents: readonly string[]): readonly string[] {
  ws = createConsumerWorkspace("kibi-bootstrap-offer-");
  for (const file of documents)
    if (!/^(AGENTS|CLAUDE|GEMINI)\.md$/.test(file))
      ws.write(file, `# ${file}\n`);
  ws.git("add", ".");
  ws.git("commit", "-m", "Add documents");
  ws.sync();
  const result = ws.json(["plan-bootstrap"], {});
  expect(result.status).toBe("success");
  const offers = (result.data as Json).pluginOffers as readonly Json[];
  return offers.map((offer) => String(offer.package));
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
  test("offers local semantics for five documents besides the boilerplate", () => {
    expect(
      offeredFor([...BOILERPLATE, ...PROSE, "docs/webhooks.md"]),
    ).toContain("@getkibi/plugin-local-semantic");
  });

  test("offers no local semantics for four documents besides the boilerplate", () => {
    expect(offeredFor([...BOILERPLATE, ...PROSE])).not.toContain(
      "@getkibi/plugin-local-semantic",
    );
  });
});
