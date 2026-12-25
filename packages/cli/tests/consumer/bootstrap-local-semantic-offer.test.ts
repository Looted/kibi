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
  test("offers local semantics for five documents besides the boilerplate", () => {
    expect(
      offeredFor([...BOILERPLATE, ...PROSE, "docs/webhooks.md"]),
    ).toContain("@getkibi/plugin-local-semantic");
  });

  test("offers every local semantics capability in shadow mode", () => {
    const offer = offersFor([...PROSE, "docs/webhooks.md"]).find(
      (entry) => entry.package === "@getkibi/plugin-local-semantic",
    );
    expect(offer?.capability).toBe("kibi.semantic-classifier.v1");
    expect(offer?.mode).toBe("shadow");
    expect(offer?.alsoActivate).toEqual({
      "kibi.vocabulary-alignment.v1": "shadow",
      "kibi.property-alignment.v1": "shadow",
      "kibi.ontology-pack.v1": "shadow",
    });
  });

  test("never offers a local semantics capability in an applying mode", () => {
    const offer = offersFor([...PROSE, "docs/webhooks.md"]).find(
      (entry) => entry.package === "@getkibi/plugin-local-semantic",
    );
    const modes = [
      offer?.mode,
      ...Object.values((offer?.alsoActivate ?? {}) as Json),
    ];
    expect(modes).toHaveLength(4);
    expect(modes).not.toContain("replace");
    expect(modes).not.toContain("augment");
  });

  test("offers no local semantics for four documents besides the boilerplate", () => {
    expect(offeredFor([...BOILERPLATE, ...PROSE])).not.toContain(
      "@getkibi/plugin-local-semantic",
    );
  });
});
