// executable_for TEST-kibi-plugin-offer-jev
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

const LOCAL = "@getkibi/plugin-local-semantic";
const JEV = "@getkibi/plugin-jev";

let ws: ConsumerWorkspace;

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-plugin-offer-jev-");
  for (const name of ["billing", "delivery", "retries", "sessions", "webhooks"])
    ws.write(`docs/${name}.md`, `# ${name}\n`);
  ws.git("add", ".");
  ws.git("commit", "-m", "Add documents");
  ws.sync();
});

afterAll(() => ws.cleanup());

function offers(route: string): Json[] {
  return ((ws.json([route], {}).data as Json).pluginOffers ?? []) as Json[];
}

describe("the Jev offer", () => {
  test("offers Jev without local semantics, and nothing once Jev is declined", () => {
    for (const route of ["status", "plan-bootstrap"])
      expect(offers(route).map((offer) => offer.package)).toEqual([JEV]);
    const reason = String(offers("status")[0]?.reason);
    expect(reason).not.toContain(LOCAL);
    expect(reason).toContain("TYPESAFE_API_KEY");
    expect(reason).toContain("without asking");

    ws.write("package.json", `{"kibi":{"declinedPlugins":["${JEV}"]}}\n`);
    expect(offers("status")).toEqual([]);
  });
});
