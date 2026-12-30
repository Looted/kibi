import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

const SCRIPT = `function helper(n: number): number {
  return n * 2;
}
function main(): void {
  console.log(helper(2));
}
main();
`;

/**
 * What linking a nested or unexported declaration must not switch off: the
 * firm-edit gate of the function around it, and the coarse-link finding of a
 * class or file whose behaviour is in declarations that can now be linked.
 */

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const NESTED = `export function outer(): number {
  function inner(): number {
    return 1;
  }
  const cb = () => 2;
  return inner() + cb();
}
`;

const SERVICE = `class Svc {
  run(): number {
    return 1;
  }
  stop(): number {
    return 2;
  }
}

export function useSvc(): number {
  return new Svc().run();
}
`;

function workspaceWith(
  prefix: string,
  file: string,
  content: string,
): ConsumerWorkspace {
  const workspace = createConsumerWorkspace(prefix);
  workspace.write(
    ".kb/requirements/REQ-inner.md",
    doc(
      "id: REQ-inner\ntitle: inner helper\nstatus: open\norigin:\n  kind: agent",
      "## Context\n\nThe inner helper must return one.\n",
    ),
  );
  workspace.write(
    ".kb/requirements/REQ-outer.md",
    doc(
      "id: REQ-outer\ntitle: outer\nstatus: open\nfirmness: firm",
      "outer must return three.\n",
    ),
  );
  workspace.write(file, content);
  workspace.git("add", "-A");
  workspace.text(["sync"]);
  return workspace;
}

function link(
  workspace: ConsumerWorkspace,
  id: string,
  title: string,
  sourceFile: string,
  requirement: string,
  extra: Json = {},
): Json {
  return workspace.json(["upsert"], {
    type: "symbol",
    id,
    properties: { title, status: "active", sourceFile, ...extra },
    relationships: [{ type: "implements", from: id, to: requirement }],
  });
}

function commit(workspace: ConsumerWorkspace): void {
  workspace.git("add", "-A");
  workspace.git("commit", "-qm", "rules");
}

/** Changes `outer.inner`, both linked, and returns the staged check's run. */
function stagedChangeOfInner(from: string, to: string) {
  const workspace = workspaceWith("kibi-nested-gate-", "src/nested.ts", NESTED);
  ws = workspace;
  for (const [id, title, requirement] of [
    ["SYM-outer", "outer", "REQ-outer"],
    ["SYM-inner", "outer.inner", "REQ-inner"],
  ] as const) {
    const linked = link(workspace, id, title, "src/nested.ts", requirement);
    expect(linked.status, JSON.stringify(linked.error)).toBe("success");
  }
  commit(workspace);
  workspace.write("src/nested.ts", NESTED.replace(from, to));
  workspace.git("add", "-A");
  return workspace.kibi(["check", "--staged"]);
}

describe("a linked nested declaration", () => {
  test("leaves a change that changes it gated by the firm rule of its function", () => {
    const staged = stagedChangeOfInner("return 1;", "return 5;");
    const output = staged.stdout + staged.stderr;
    expect(staged.status, output).not.toBe(0);
    expect(output).toContain("firm_edit_unreviewed");
    expect(output).toContain("outer in src/nested.ts");

    // The review accepts the receipt the gate asks for, and the gate then passes.
    // Sent without a version first, the refusal names the current one.
    const review = {
      requirementId: "REQ-outer",
      sourceFile: "src/nested.ts",
      symbol: "outer",
      verdict: "keeps",
      note: "outer still calls inner and adds the callback",
    };
    const workspace = ws as ConsumerWorkspace;
    const unversioned = workspace.json(["review-firm-edit"], {
      reviews: [review],
    });
    const statementVersion = /statement version ([0-9a-f]+)/.exec(
      JSON.stringify(unversioned),
    )?.[1];
    const reviewed = workspace.json(["review-firm-edit"], {
      reviews: [{ ...review, statementVersion }],
    });
    expect(reviewed.status, JSON.stringify(reviewed)).toBe("success");
    workspace.git("add", "-A");
    const again = workspace.kibi(["check", "--staged"]);
    expect(again.stdout + again.stderr).not.toContain("firm_edit_unreviewed");
  }, 300_000);

  test("leaves a change that removes its lines gated by the firm rule of its function", () => {
    const staged = stagedChangeOfInner("    return 1;\n", "");
    const output = staged.stdout + staged.stderr;
    expect(staged.status, output).not.toBe(0);
    expect(output).toContain("firm_edit_unreviewed");
    expect(output).toContain("outer in src/nested.ts");
  }, 300_000);

  test("leaves a plain comment edit inside it ungated", () => {
    ws = workspaceWith(
      "kibi-nested-comment-",
      "src/nested.ts",
      NESTED.replace("    return 1;", "    // one\n    return 1;"),
    );
    link(ws, "SYM-outer", "outer", "src/nested.ts", "REQ-outer");
    link(ws, "SYM-inner", "outer.inner", "src/nested.ts", "REQ-inner");
    commit(ws);
    ws.write(
      "src/nested.ts",
      NESTED.replace("    return 1;", "    // always one\n    return 1;"),
    );
    ws.git("add", "-A");

    const staged = ws.kibi(["check", "--staged"]);

    expect(staged.stdout + staged.stderr).not.toContain("firm_edit_unreviewed");
  }, 300_000);
});

describe("a link on an unexported class whose behaviour is in its methods", () => {
  test("is refused by upsert and flagged by kibi check and kibi check --staged", () => {
    ws = workspaceWith("kibi-internal-class-", "src/svc.ts", SERVICE);
    const refused = link(ws, "SYM-svc", "Svc", "src/svc.ts", "REQ-inner");
    expect(JSON.stringify(refused)).toContain("SYMBOL_GRANULARITY_VIOLATION");
    // Accepted with a reason, which is then taken back by hand.
    const linked = link(ws, "SYM-svc", "Svc", "src/svc.ts", "REQ-inner", {
      granularity_reason: "module-level-behavior",
    });
    expect(linked.status, JSON.stringify(linked.error)).toBe("success");
    ws.write(
      ".kb/symbols.yaml",
      ws.read(".kb/symbols.yaml").replace(/^ *granularity_reason:.*\n/m, ""),
    );
    link(ws, "SYM-use", "useSvc", "src/svc.ts", "REQ-inner");
    ws.git("add", "-A");
    ws.text(["sync"]);

    const full = ws.kibi(["check", "--rules", "symbol-granularity"]);
    expect(full.stdout + full.stderr).toContain("Svc.run, Svc.stop");

    ws.git("commit", "-qm", "rules");
    // An edit of the exported function, and one inside a method of the class.
    for (const [from, to] of [
      ["new Svc().run()", "new Svc().stop()"],
      ["return 1;", "return 3;"],
    ] as const) {
      ws.write("src/svc.ts", SERVICE.replace(from, to));
      ws.git("add", "-A");
      const staged = ws.kibi(["check", "--staged"]);
      const output = staged.stdout + staged.stderr;
      expect(output, from).toContain("symbol_granularity_violation");
      expect(output, from).toContain("Svc.run");
    }
  }, 300_000);
});

describe("a link on a whole file whose behaviour is in its functions", () => {
  test("on unexported functions is refused by upsert and flagged by both checks", () => {
    ws = workspaceWith("kibi-whole-file-", "src/script.ts", SCRIPT);
    const refused = link(
      ws,
      "SYM-script",
      "script",
      "src/script.ts",
      "REQ-inner",
    );
    expect(JSON.stringify(refused)).toContain("SYMBOL_GRANULARITY_VIOLATION");
    expect(JSON.stringify(refused)).toContain("helper, main");
    // Accepted with a reason, which is then taken back by hand.
    const linked = link(
      ws,
      "SYM-script",
      "script",
      "src/script.ts",
      "REQ-inner",
      { granularity_reason: "module-level-behavior" },
    );
    expect(linked.status, JSON.stringify(linked.error)).toBe("success");
    ws.write(
      ".kb/symbols.yaml",
      ws.read(".kb/symbols.yaml").replace(/^ *granularity_reason:.*\n/m, ""),
    );
    ws.git("add", "-A");
    ws.text(["sync"]);

    const full = ws.kibi(["check", "--rules", "symbol-granularity"]);
    expect(full.stdout + full.stderr).toContain("helper, main");

    ws.git("commit", "-qm", "rules");
    // An edit inside a function, and one of the call outside every function.
    for (const [from, to] of [
      ["n * 2", "n * 3"],
      ["\nmain();", "\nvoid main();"],
    ] as const) {
      ws.write("src/script.ts", SCRIPT.replace(from, to));
      ws.git("add", "-A");
      const staged = ws.kibi(["check", "--staged"]);
      const output = staged.stdout + staged.stderr;
      expect(staged.status, output).not.toBe(0);
      expect(output, from).toContain("symbol_granularity_violation");
      expect(output, from).toContain("helper, main");
    }
  }, 300_000);

  test("judges a whole-file link against every declaration whatever the commit changes", () => {
    const source = `export const LIMIT = 1;
export function alpha(): number {
  return LIMIT;
}
export function beta(): number {
  return 2;
}
`;
    ws = workspaceWith("kibi-whole-exports-", "src/limit.ts", source);
    const linked = link(ws, "SYM-limit", "limit", "src/limit.ts", "REQ-inner", {
      granularity_reason: "module-level-behavior",
    });
    expect(linked.status, JSON.stringify(linked.error)).toBe("success");
    ws.write(
      ".kb/symbols.yaml",
      ws.read(".kb/symbols.yaml").replace(/^ *granularity_reason:.*\n/m, ""),
    );
    commit(ws);
    ws.write("src/limit.ts", source.replace("LIMIT = 1", "LIMIT = 3"));
    ws.git("add", "-A");

    const staged = ws.kibi(["check", "--staged"]);

    const output = staged.stdout + staged.stderr;
    expect(staged.status, output).not.toBe(0);
    expect(output).toContain("symbol_granularity_violation");
    expect(output).toContain("alpha, beta");
  }, 300_000);

  test("judges the staged content of a whole-file link, not the working tree", () => {
    const source = `export function alpha(): number {
  return 1;
}
`;
    const added = (name: string) =>
      `${source}export function ${name}(): number {\n  return 2;\n}\n`;
    ws = workspaceWith("kibi-whole-staged-", "src/limit.ts", added("beta"));
    const linked = link(ws, "SYM-limit", "limit", "src/limit.ts", "REQ-inner", {
      granularity_reason: "module-level-behavior",
    });
    expect(linked.status, JSON.stringify(linked.error)).toBe("success");
    commit(ws);
    const staged = () => {
      const run = (ws as ConsumerWorkspace).kibi(["check", "--staged"]);
      const output = run.stdout + run.stderr;
      expect(run.status, output).not.toBe(0);
      return output;
    };

    // Only the manifest is staged, so the check reads the source from the index.
    ws.write(
      ".kb/symbols.yaml",
      ws.read(".kb/symbols.yaml").replace(/^ *granularity_reason:.*\n/m, ""),
    );
    ws.git("add", "-A");
    ws.write("src/limit.ts", added("unstaged"));
    const fromIndex = staged();
    expect(fromIndex).toContain("alpha, beta");
    expect(fromIndex).not.toContain("unstaged");

    // The source is staged too, and the working tree moves on again.
    ws.write("src/limit.ts", added("gamma"));
    ws.git("add", "-A");
    ws.write("src/limit.ts", "export const NOTHING = 0;\n");
    expect(staged()).toContain("alpha, gamma");
  }, 300_000);
});
