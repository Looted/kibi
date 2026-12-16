import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * An update keeps what it leaves out: re-upserting a stored coarse symbol
 * with its sourceFile and a new link is judged with the granularity reason
 * the symbol already carries, while a symbol moved to another file is judged
 * against that file.
 */

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const CLASS_SOURCE = (name: string) =>
  `export class ${name} {\n  render(): void {}\n  apply(): void {}\n}\n`;

function symbol(sourceFile: string, extra: Json = {}, to = "REQ-demo-a"): Json {
  return {
    type: "symbol",
    id: "SYM-widget",
    properties: { title: "Widget", status: "active", sourceFile, ...extra },
    relationships: [{ type: "implements", from: "SYM-widget", to }],
  };
}

describe("re-upserting a stored coarse symbol", () => {
  test("judges the merged symbol: the stored reason stays for the same file only", () => {
    const workspace = createConsumerWorkspace(
      "kibi-symbol-granularity-update-",
    );
    ws = workspace;
    for (const id of ["REQ-demo-a", "REQ-demo-b"])
      workspace.write(
        `.kb/requirements/${id}.md`,
        doc(`id: ${id}\ntitle: ${id}\nstatus: open`, "## Context\n\nA rule.\n"),
      );
    workspace.write("src/widget.ts", CLASS_SOURCE("Widget"));
    workspace.write("src/other.ts", CLASS_SOURCE("Widget"));
    workspace.git("add", "-A");
    workspace.text(["sync"]);

    // A coarse create is refused without a reason, accepted with one.
    const refused = workspace.json(["upsert"], symbol("src/widget.ts"));
    expect(refused.status).toBe("error");
    expect(JSON.stringify(refused)).toContain("SYMBOL_GRANULARITY_VIOLATION");
    const created = workspace.json(
      ["upsert"],
      symbol("src/widget.ts", { granularity_reason: "module-level-behavior" }),
    );
    expect(created.status, JSON.stringify(created)).toBe("success");

    // The update names the file and a new link but not the reason.
    const updated = workspace.json(
      ["upsert"],
      symbol("src/widget.ts", {}, "REQ-demo-b"),
    );
    expect(updated.status, JSON.stringify(updated)).toBe("success");

    // The same update for another file is judged against that file.
    const moved = workspace.json(["upsert"], symbol("src/other.ts"));
    expect(moved.status).toBe("error");
    expect(JSON.stringify(moved)).toContain("SYMBOL_GRANULARITY_VIOLATION");
    const movedWithReason = workspace.json(
      ["upsert"],
      symbol("src/other.ts", { granularity_reason: "module-level-behavior" }),
    );
    expect(movedWithReason.status, JSON.stringify(movedWithReason)).toBe(
      "success",
    );
  }, 300_000);
});
