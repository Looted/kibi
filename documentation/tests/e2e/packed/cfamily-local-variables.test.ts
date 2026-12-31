import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { type Tarballs, checkPrologAvailable, packAll } from "./helpers.js";
import { assertStagedNames } from "./staged-names.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * Function bodies that build variables with arguments, one file per language.
 * Only the names listed here may be asked for a symbol record.
 */
const fixtures = [
  {
    path: "src/guard.cpp",
    source: `void update() {
  std::lock_guard<std::mutex> lock(mu);
  Buffer scratch(size) __attribute__((unused));
  Widget view(parent) [[maybe_unused]];
}
void retry() try { Timer timer(clock); } catch (...) {}
TEST(Store, Saves) {
  Store store(path);
}
`,
    names: ["update()", "retry()", "TEST(Store,Saves)"],
  },
  {
    path: "src/guard.c",
    // C builds no variable with arguments, so this declares a function, and a
    // call on its own is no declaration.
    source:
      "void drain(void) {\n  queue_t pending(head);\n  release(head);\n}\n",
    names: ["drain", "pending"],
  },
  {
    path: "src/Guard.m",
    source: `@implementation Guard
- (void)run {
  Lock held(mutex);
  release(mutex);
}
@end
`,
    names: ["Guard", "Guard.run", "held"],
  },
  {
    path: "src/Guard.mm",
    source: "void flush() {\n  std::unique_lock<std::mutex> held(mutex);\n}\n",
    names: ["flush()"],
  },
];

// A record from when the local was listed as a function.
const STALE = "lock(mu)";

// executable_for TEST-cfamily-local-variables-installed
export async function runInstalledCfamilyLocalVariables(
  tarballs: Tarballs,
): Promise<void> {
  const refused = await assertStagedNames(tarballs, fixtures, [STALE]);
  const said = `names '${STALE}', which the source extractor does not produce`;
  const error = refused.split("\n").find((line) => line.includes(said));
  assert.ok(error?.includes("if it is a local variable"), refused);
}

if (RUN_NODE_TEST_SUITE) {
  describe("Packed C-family local variables", () => {
    let tarballs: Tarballs;

    before(
      async () => {
        assert.ok(checkPrologAvailable(), "SWI-Prolog is required");
        tarballs = await packAll();
      },
      { timeout: 180_000 },
    );

    it(
      "asks no record for a local and refuses one that names it",
      { timeout: 600_000 },
      async () => runInstalledCfamilyLocalVariables(tarballs),
    );
  });
}
