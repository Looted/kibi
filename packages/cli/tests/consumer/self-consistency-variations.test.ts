import { describe, expect, test } from "bun:test";
import { catalog } from "./self-consistency-harness.js";
import { defineWriteScenarios } from "./self-consistency-scenarios.js";
import { localeEnv } from "./workspace.js";

/**
 * The write scenarios of the self-consistency suite at a point of the
 * workspace the conventional run does not reach, checked by the same
 * properties (P1, P2). The conventional point runs once, in
 * `self-consistency.test.ts`; this one reuses one workspace for all flows and
 * moves it off the conventional point in every dimension at once:
 *
 * - layout: before each write, every document it may touch is moved to a file
 *   name that is not its id (lower-cased, a slug) or into nested lane
 *   sub-folders;
 * - paths: every path in an input is sent as `./x`, with backslashes or as an
 *   absolute path inside the workspace in turn; the same write with the plain
 *   path must leave the same records and answer the same, and an absolute
 *   path outside the workspace must be refused with a validation error,
 *   writing nothing;
 * - environment: the workspace path holds a space and non-ASCII letters, and
 *   the CLI runs with every locale variable unset;
 * - install layout: the repository is an npm-workspaces monorepo, Kibi is
 *   installed in a member folder and every command runs from that folder.
 */

const awkward = defineWriteScenarios({
  label: "awkward layout, paths, environment and install layout",
  seed: "awkward",
  prefix: "kibi ąę ",
  tier: "core",
  workspace: { env: localeEnv("unset"), layout: "member" },
  variation: { oddStems: true, pathForms: true },
});

describe("the awkward point is covered", () => {
  test("every write operation had a scenario and ran", () => {
    const uncovered = catalog
      .filter((spec) => spec.writes)
      .map((spec) => spec.name)
      .filter(
        (name) =>
          !awkward.operations.has(name) ||
          !awkward.harness().operationsCalled.has(name),
      );
    expect(uncovered).toEqual([]);
  });

  test("every path a write operation takes was sent in another spelling", () => {
    const taken = catalog
      .filter((spec) => spec.writes)
      .flatMap((spec) =>
        spec.pathProperties.map((property) => `${spec.name} ${property}`),
      );
    const spelled = awkward.harness().pathsSpelled;
    expect(taken.filter((entry) => !spelled.has(entry))).toEqual([]);
  });

  test("the knowledge base stayed at the repository root, not in the member folder", () => {
    expect(awkward.anchoring()).toEqual({ atRoot: true, anywhereElse: [] });
  });
});
