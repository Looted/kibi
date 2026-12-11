import { describe, expect, test } from "bun:test";
import { hostToolItem } from "../runtime/host-transcript";

describe("host transcript tool output", () => {
  test("keeps text blocks and serializes other content blocks", () => {
    const item = hostToolItem(
      "t1",
      "Read",
      {},
      {
        content: [{ text: "alpha" }, { type: "image", data: "x" }],
      },
      false,
    ) as { aggregated_output?: string };
    expect(item.aggregated_output).toBe(
      `alpha\n${JSON.stringify({ type: "image", data: "x" })}`,
    );
  });
});
