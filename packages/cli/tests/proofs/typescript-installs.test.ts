import { expect, test } from "bun:test";
import os from "node:os";
import { typeScriptInstalls } from "../../src/operations/proof/source-code-readers.js";

test("every TypeScript parser that Kibi carries can be loaded", () => {
  // The first attempt is the workspace's own install; the rest are Kibi's.
  const [, ...carried] = typeScriptInstalls.attempts(os.tmpdir());
  expect(carried).toHaveLength(3);
  for (const load of carried)
    expect(
      typeof (load() as { createSourceFile?: unknown }).createSourceFile,
    ).toBe("function");
});
