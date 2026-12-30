// executable_for TEST-bootstrap-local-semantic-offer
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, symlinkSync } from "node:fs";
import path from "node:path";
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

  test("runs a hand install in shadow mode even when package.json asks for replace or augment", () => {
    ws = createConsumerWorkspace("kibi-local-semantic-mode-");
    const packages = path.resolve(import.meta.dir, "../../..");
    const scope = path.join(ws.root, "node_modules", "@getkibi");
    mkdirSync(scope, { recursive: true });
    for (const name of ["plugin-sdk", "plugin-local-semantic"])
      symlinkSync(path.join(packages, name), path.join(scope, name), "dir");
    ws.write(
      "package.json",
      JSON.stringify({
        name: "sample",
        devDependencies: { "@getkibi/plugin-local-semantic": "*" },
        kibi: {
          plugins: [
            {
              package: "@getkibi/plugin-local-semantic",
              capabilities: {
                "kibi.semantic-classifier.v1": { mode: "replace" },
                "kibi.vocabulary-alignment.v1": { mode: "augment" },
              },
            },
          ],
        },
      }),
    );
    ws.sync();
    const result = ws.json(["semantic-advisor"], {
      text: "Sessions must expire after 30 minutes.",
    });
    expect(result.status).toBe("success");
    const stamps = ((result.data as Json).capabilityPlugins as Json)
      .stamps as readonly Json[];
    const local = stamps.filter(
      (stamp) => stamp.pluginId === "kibi-plugin-local-semantic",
    );
    expect(local.length).toBeGreaterThan(0);
    expect(local.map((stamp) => stamp.mode)).toEqual(local.map(() => "shadow"));
  });

  test("offers no semantic plugin for four documents besides the boilerplate", () => {
    expect(offeredFor([...BOILERPLATE, ...PROSE])).not.toContain(
      "@getkibi/plugin-jev",
    );
  });
});
