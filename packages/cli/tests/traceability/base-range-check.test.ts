import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { withBaseRange } from "../../src/traceability/base-range-check.js";

const roots: string[] = [];
afterEach(() => {
  for (const dir of roots.splice(0))
    rmSync(dir, { recursive: true, force: true });
});
const scratch = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "kibi-base-range-check-"));
  roots.push(dir);
  return realpathSync(dir);
};

describe("withBaseRange", () => {
  test("runs inside the scratch repository, says which range it judges, then returns and removes it", async () => {
    const home = process.cwd();
    const root = scratch();
    let disposed = 0;
    const writes: string[] = [];
    const stderr = spyOn(process.stderr, "write").mockImplementation(((
      text: string,
    ) => {
      writes.push(String(text));
      return true;
    }) as never);
    try {
      const inside = await withBaseRange(
        home,
        "origin/develop",
        async () => process.cwd(),
        (workspace, base) => {
          expect([workspace, base]).toStrictEqual([home, "origin/develop"]);
          return {
            root,
            mergeBase: "0123456789abcdef0123456789abcdef01234567",
            dispose: () => {
              disposed += 1;
            },
          };
        },
      );
      expect(inside).toBe(root);
    } finally {
      stderr.mockRestore();
    }
    expect(process.cwd()).toBe(home);
    expect(disposed).toBe(1);
    expect(writes).toStrictEqual([
      "Judging 0123456789ab..HEAD (merge-base of origin/develop) as one commit.\n",
    ]);
  });

  test("returns and cleans up when the check throws", async () => {
    const home = process.cwd();
    const root = scratch();
    let disposed = 0;
    const stderr = spyOn(process.stderr, "write").mockImplementation(
      (() => true) as never,
    );
    try {
      await expect(
        withBaseRange(
          home,
          "main",
          async () => {
            throw new Error("boom");
          },
          () => ({
            root,
            mergeBase: "a".repeat(40),
            dispose: () => {
              disposed += 1;
            },
          }),
        ),
      ).rejects.toThrow("boom");
    } finally {
      stderr.mockRestore();
    }
    expect(process.cwd()).toBe(home);
    expect(disposed).toBe(1);
  });

  test("does not enter anything when the range cannot be built", async () => {
    const home = process.cwd();
    await expect(
      withBaseRange(
        home,
        "main",
        async () => "ran",
        () => {
          throw new Error("no range");
        },
      ),
    ).rejects.toThrow("no range");
    expect(process.cwd()).toBe(home);
  });
});
