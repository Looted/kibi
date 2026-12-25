import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * Consumer view of the meaning list floor: `kibi search` on the built CLI,
 * with an installed search hints plugin whose scores sit on either side of
 * the floor.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const PLUGIN = "floor-hints-plugin";

/** A provider that answers the given score for each entity it names. */
function hintsPlugin(scores: Readonly<Record<string, number>>): string {
  return `
const scores = ${JSON.stringify(scores)};
export const kibiPlugin = {
  apiVersion: "kibi.plugin.v1",
  id: "floor-hints",
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: {
    searchHints: {
      id: "floor-hints",
      model: "fixed-scores",
      hint({ entities, limit }) {
        const hints = entities
          .filter((entity) => entity.id in scores)
          .map((entity) => ({ id: entity.id, score: scores[entity.id] }))
          .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
        return { hints: hints.slice(0, limit) };
      },
    },
  },
};
`;
}

/** The ids `kibi search` answers as cards and as related by meaning. */
function search(scores: Readonly<Record<string, number>>) {
  const ws = createConsumerWorkspace("kibi-meaning-floor-");
  workspace = ws;
  ws.write(
    "package.json",
    JSON.stringify({
      name: "floor-consumer",
      private: true,
      devDependencies: { [PLUGIN]: "1.0.0" },
      kibi: {
        plugins: [
          {
            package: PLUGIN,
            capabilities: { "kibi.search-hints.v1": { mode: "replace" } },
          },
        ],
      },
    }),
  );
  ws.write(
    `node_modules/${PLUGIN}/package.json`,
    JSON.stringify({
      name: PLUGIN,
      version: "1.0.0",
      type: "module",
      exports: "./index.js",
    }),
  );
  ws.write(`node_modules/${PLUGIN}/index.js`, hintsPlugin(scores));
  for (const id of Object.keys(scores)) {
    ws.write(
      `.kb/requirements/${id}.md`,
      doc(
        `
id: ${id}
title: Ledger ${id} rule
type: req
status: open
priority: should
`,
        "A ledger entry is kept.",
      ),
    );
  }
  ws.sync();
  // No word of the question is in any decision, so only meaning finds them,
  // and the one card goes to the closest.
  const data = ws.json(["search"], {
    query: "zebra umbrella",
    limit: 1,
  }).data as Json;
  const analysis = data.queryAnalysis as Json;
  return {
    cards: (
      data.results as Array<{ id?: string; entity?: { id: string } }>
    ).map((row) => row.entity?.id ?? row.id),
    related: ((analysis.hints as Json).items as Array<{ id: string }>).map(
      (item) => item.id,
    ),
  };
}

describe("meaning list floor through the kibi CLI", () => {
  test("lists a decision scoring 0.27 or more as related by meaning", () => {
    const found = search({
      "REQ-CLOSEST": 0.9,
      "REQ-ABOVE": 0.3,
      "REQ-AT-FLOOR": 0.27,
    });
    expect(found.cards).toEqual(["REQ-CLOSEST"]);
    expect(found.related).toEqual(["REQ-ABOVE", "REQ-AT-FLOOR"]);
  });

  test("leaves a decision scoring below 0.27 out of the meaning list", () => {
    const found = search({
      "REQ-CLOSEST": 0.9,
      "REQ-AT-FLOOR": 0.27,
      "REQ-JUST-BELOW": 0.2699,
      "REQ-FUSION-FLOOR": 0.22,
    });
    expect(found.cards).toEqual(["REQ-CLOSEST"]);
    expect(found.related).toEqual(["REQ-AT-FLOOR"]);
  });
});
