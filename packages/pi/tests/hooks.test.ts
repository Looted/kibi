import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import {
  FIRM_FILE,
  SOURCE_FILE,
  assumeOnFirmRequirement,
  cleanupAll,
  createWorkspace,
} from "../../../test/host-matrix/workspace";
import kibiExtension from "../src/index";
import { piPath, sharedInput, shellName, toolReads } from "../src/tool-input";
import { createPiHarness } from "./harness";

const roots: string[] = [];

function workspace(): string {
  const root = createWorkspace();
  roots.push(root);
  return root;
}

function harness(
  root = workspace(),
  extra: Partial<Parameters<typeof createPiHarness>[0]> = {},
) {
  return createPiHarness({
    cwd: root,
    stateRoot: path.join(root, ".state"),
    env: { KIBI_TELEMETRY: "0" },
    ...extra,
  });
}

/** Install a fake project-local kibi-mcp so the launch plan resolves. */
function installMcp(root: string): string {
  const directory = path.join(root, "node_modules", "@getkibi", "mcp");
  fs.mkdirSync(path.join(directory, "bin"), { recursive: true });
  fs.writeFileSync(
    path.join(directory, "package.json"),
    '{"name":"@getkibi/mcp","bin":{"kibi-mcp":"bin/kibi-mcp"}}',
  );
  fs.writeFileSync(path.join(directory, "bin", "kibi-mcp"), "");
  return path.join(directory, "bin", "kibi-mcp");
}

afterAll(() => {
  cleanupAll();
});

describe("the session brief", () => {
  test("is added once, as a hidden message before the first run", async () => {
    const pi = harness();
    await pi.start();
    const first = await pi.beforeRun();
    expect(first?.customType).toBe("kibi-brief");
    expect(first?.display).toBe(false);
    expect(first?.content).toContain("kb_search");
    expect(first?.content).toContain("npx --no-install kibi <route>");
    expect(await pi.beforeRun()).toBeUndefined();
  });

  test("comes back when compaction drops it from the context", async () => {
    const pi = harness();
    await pi.start("resume");
    await pi.beforeRun();
    pi.entries.length = 0;
    expect((await pi.beforeRun())?.customType).toBe("kibi-brief");
  });
});

describe("the plugin offer", () => {
  test("comes with the first brief, once per release", async () => {
    const root = workspace();
    fs.rmSync(path.join(root, ".git"), { recursive: true, force: true });
    fs.writeFileSync(path.join(root, "src", "Button.tsx"), "");
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["add", "."], { cwd: root });
    const first = harness(root);
    await first.start();
    expect((await first.beforeRun())?.content).toContain(
      "- @getkibi/plugin-ui (",
    );
    const next = harness(root, { sessionId: "pi-next" });
    await next.start();
    expect((await next.beforeRun())?.content).not.toContain(
      "@getkibi/plugin-ui",
    );
  });
});

describe("the Kibi MCP server", () => {
  test("is the project's own kibi-mcp, its tools declared to the model", async () => {
    const root = workspace();
    const bin = installMcp(root);
    const pi = harness(root);
    await pi.start();
    const server = pi.servers.get("kibi");
    expect(server?.args).toEqual([fs.realpathSync(bin)]);
    expect(server?.command).toBe("node");
    expect(server?.exposure).toBe("direct");
    expect(server?.cwd).toBe(root);
    // The brief carries the plugin offer, so the server leaves it out.
    expect(server?.env).toEqual({
      KIBI_MCP_ATTACH_ROOT: root,
      KIBI_OFFER_IN_SESSION_START: "1",
    });
    expect((await pi.beforeRun())?.content).toContain("mcp__kibi__kb_search");
  });

  test("is not registered in a project Pi does not trust", async () => {
    const root = workspace();
    installMcp(root);
    const pi = harness(root, { trusted: false });
    await pi.start();
    expect(pi.servers.size).toBe(0);
    expect((await pi.beforeRun())?.content).toContain("not registered");
  });

  test("is not registered without a project-local installation", async () => {
    const pi = harness();
    await pi.start();
    expect(pi.servers.size).toBe(0);
  });
});

describe("a stated rule", () => {
  test("is noted before the run and its record template follows the first source edit", async () => {
    const pi = harness();
    await pi.start();
    await pi.input("Totals should never be negative, because refunds differ.");
    const message = await pi.beforeRun();
    expect(message?.content).toContain("reads as a rule or decision");
    const edit = await pi.tool("write", {
      path: SOURCE_FILE,
      content: "export const helper = 2;\n",
    });
    expect(edit).toContain("kb_record");
    expect(edit).toContain("fill in this template");
  });

  test("steered in mid-run, it reaches the agent with the next result", async () => {
    const pi = harness();
    await pi.start();
    await pi.beforeRun();
    await pi.input("Refunds must never exceed the captured total.");
    expect(await pi.tool("read", { path: SOURCE_FILE })).toContain(
      "reads as a rule or decision",
    );
  });

  test("in a later run without a new brief it arrives as a note", async () => {
    const pi = harness();
    await pi.start();
    await pi.beforeRun();
    await pi.input("Refunds must never exceed the captured total.");
    expect((await pi.beforeRun())?.customType).toBe("kibi-note");
  });

  test("text another extension sends is not the person's", async () => {
    const pi = harness();
    await pi.start();
    await pi.input("Totals must never be negative.", "extension");
    expect((await pi.beforeRun())?.content).not.toContain("reads as a rule");
  });
});

describe("linked requirements", () => {
  test("come with a read, a grep and a shell read of linked code", async () => {
    for (const [tool, input] of [
      ["read", { path: `@${FIRM_FILE}`, offset: 1, limit: 20 }],
      ["grep", { pattern: "computeTotal", path: "src", glob: "*.ts" }],
      ["bash", { command: `cat ${FIRM_FILE}` }],
      ["powershell", { command: `cat ${FIRM_FILE}` }],
    ] as const) {
      const pi = harness();
      await pi.start();
      expect(await pi.tool(tool, input), tool).toContain(
        "REQ-checkout-rounding",
      );
    }
  });

  test("keep the structured result of the call", async () => {
    const pi = harness();
    await pi.start();
    const result = await pi.emit("tool_result", {
      toolName: "read",
      toolCallId: "one",
      input: { path: FIRM_FILE },
      content: [{ type: "text", text: "source" }],
      structuredContent: "source",
      isError: false,
    });
    expect(result.structuredContent).toBe("source");
    expect(result.content[0]).toEqual({ type: "text", text: "source" });
    expect(result.content[1].text).toContain("REQ-checkout-rounding");
  });

  test("of a call a script made go on the script's result", async () => {
    const pi = harness();
    await pi.start();
    expect(
      await pi.tool(
        "read",
        { path: FIRM_FILE },
        { id: "script/1", parentToolCallId: "script" },
      ),
    ).toBe("");
    expect(
      await pi.toolResult("codemode", { code: "" }, { id: "script" }),
    ).toContain("REQ-checkout-rounding");
  });
});

describe("edits", () => {
  const edit = {
    path: FIRM_FILE,
    edits: [{ oldText: "let total = 0;", newText: "let total = 1;" }],
  };

  test("of firm code are never blocked, and carry the ask-first notice", async () => {
    const pi = harness();
    await pi.start();
    expect(await pi.toolCall("edit", edit)).toBeUndefined();
    const text = await pi.toolResult("edit", edit);
    expect(text).toContain("implements a firm requirement");
    expect(text).toContain("REQ-checkout-rounding");
    // Once per requirement per session.
    expect(await pi.tool("edit", edit)).not.toContain("firm requirement,");
  });

  test("by a shell command in place carry it too", async () => {
    const pi = harness();
    await pi.start();
    expect(
      await pi.tool("bash", { command: `sed -i s/0/1/ ${FIRM_FILE}` }),
    ).toContain("implements a firm requirement");
  });

  test("show the file's requirements when the firm notice is off", async () => {
    const root = workspace();
    const pi = harness(root, {
      env: { KIBI_CONFIRM_FIRM_EDITS: "0", KIBI_TELEMETRY: "0" },
    });
    await pi.start();
    const text = await pi.tool("edit", edit);
    expect(text).toContain("Kibi knowledge for src/checkout.ts");
    expect(text).not.toContain("implements a firm requirement");
  });

  test("that failed change nothing and ask for nothing", async () => {
    const pi = harness();
    await pi.start();
    await pi.tool(
      "write",
      { path: SOURCE_FILE, content: "x" },
      { isError: true },
    );
    expect(await pi.settle()).toBeUndefined();
  });

  test("of .kb are warned about, not blocked", async () => {
    const pi = harness();
    await pi.start();
    const input = { path: ".kb/requirements/REQ-x.md", content: "x" };
    expect(await pi.toolCall("write", input)).toBeUndefined();
    expect(await pi.toolResult("write", input)).toContain(
      "Kibi-managed knowledge",
    );
  });

  test("that change the Kibi level or lower evidence are warned about once", async () => {
    const pi = harness();
    await pi.start();
    const command = { command: "npx kibi init --level remember" };
    expect(await pi.tool("bash", command)).toContain("changes the Kibi level");
    expect(await pi.tool("bash", command)).not.toContain(
      "changes the Kibi level",
    );
    const file = {
      path: "package.json",
      content: '{"kibi":{"level":"remember"}}',
    };
    const other = harness();
    await other.start();
    expect(await other.tool("write", file)).toContain("changes the Kibi level");
    const requirement = path.join(
      other.ctx.cwd,
      ".kb/requirements/REQ-checkout-rounding.md",
    );
    fs.writeFileSync(
      requirement,
      fs
        .readFileSync(requirement, "utf8")
        .replace("status: open", "status: open\nrequired_evidence: tested"),
    );
    expect(
      await other.tool("mcp__kibi__kb_upsert", {
        type: "req",
        id: "REQ-checkout-rounding",
        properties: { required_evidence: "unverified" },
      }),
    ).toContain("lowers the evidence");
  });

  test("with no path name no file", async () => {
    const pi = harness();
    await pi.start();
    expect(await pi.tool("edit", {})).toBe("");
  });
});

describe("the end-of-turn reminder", () => {
  test("continues the run once, then lets it settle", async () => {
    const pi = harness();
    await pi.start();
    await pi.tool("write", { path: SOURCE_FILE, content: "y" });
    const result = await pi.settle();
    expect(result.continue).toBe(true);
    expect(result.entries[0].customType).toBe("kibi-reminder");
    expect(result.entries[0].content).toContain("recorded nothing");
    expect(result.entries[0].content).toContain("without a Kibi impact check");
    expect(await pi.settle()).toBeUndefined();
    await pi.tool("write", { path: "src/other.ts", content: "z" });
    expect(await pi.settle()).toBeUndefined();
  });

  test("asks once for a signoff view after requirements were recorded", async () => {
    const pi = harness();
    await pi.start();
    await pi.tool("mcp__kibi__kb_record", {
      statement: "Totals must be positive.",
      saidBy: "user",
    });
    const result = await pi.settle();
    expect(result.entries[0].content).toContain("kibi signoff");
    expect(await pi.settle()).toBeUndefined();
    expect(await pi.settle()).toBeUndefined();
  });

  test("asks about an open assumption instead of a signoff view", async () => {
    const pi = harness();
    await pi.start();
    assumeOnFirmRequirement(pi.ctx.cwd);
    await pi.tool("mcp__kibi__kb_record", {
      statement: "Totals must be positive.",
      saidBy: "user",
    });
    const result = await pi.settle();
    expect(result.entries[0].content).toContain("Should totals round down?");
    expect(result.entries[0].content).not.toContain("kibi signoff");
  });

  test("a failed record is no record, and a check covers the edit", async () => {
    const pi = harness();
    await pi.start();
    await pi.tool("write", { path: SOURCE_FILE, content: "y" });
    await pi.tool(
      "mcp__kibi__kb_record",
      { statement: "x", saidBy: "user" },
      { isError: true },
    );
    await pi.tool("mcp__kibi__kb_check", { changed: true });
    const result = await pi.settle();
    expect(result.entries[0].content).toContain("recorded nothing");
    expect(result.entries[0].content).not.toContain("impact check");
  });

  test("is not added to an aborted run", async () => {
    const pi = harness();
    await pi.start();
    await pi.tool("write", { path: SOURCE_FILE, content: "y" });
    expect(await pi.settle("aborted")).toBeUndefined();
  });
});

describe("outside Kibi", () => {
  test("every event is silent and nothing is written", async () => {
    const root = workspace();
    fs.rmSync(path.join(root, ".kb"), { recursive: true });
    installMcp(root);
    const pi = harness(root);
    await pi.start();
    await pi.input("Totals must never be negative.");
    expect(await pi.beforeRun()).toBeUndefined();
    expect(await pi.tool("read", { path: FIRM_FILE })).toBe("");
    expect(await pi.tool("write", { path: SOURCE_FILE, content: "" })).toBe("");
    expect(await pi.settle()).toBeUndefined();
    await pi.emit("session_shutdown", { reason: "quit" });
    expect(pi.servers.size).toBe(0);
    expect(fs.existsSync(path.join(root, ".state"))).toBe(false);
    expect(fs.existsSync(path.join(root, ".kb"))).toBe(false);
  });

  test("a KB a newer Kibi wrote gets the upgrade notice and nothing else", async () => {
    const root = workspace();
    fs.writeFileSync(
      path.join(root, ".kb/manifest.json"),
      '{"manifestVersion":1,"schemaVersion":999}\n',
    );
    const pi = harness(root);
    await pi.start();
    await pi.input("Totals must never be negative.");
    expect((await pi.beforeRun())?.content).toContain("Upgrade Kibi");
    expect(await pi.beforeRun()).toBeUndefined();
    expect(await pi.tool("read", { path: FIRM_FILE })).toBe("");
    expect(await pi.settle()).toBeUndefined();
  });
});

describe("failures", () => {
  test("never reach Pi", async () => {
    const pi = harness();
    await pi.start();
    pi.ctx.sessionManager.getSessionId = () => {
      throw new Error("broken");
    };
    for (const event of [
      "input",
      "before_agent_start",
      "tool_call",
      "tool_result",
      "agent_before_settle",
      "session_shutdown",
    ]) {
      await expect(
        pi.emit(event, { outcome: "completed", source: "rpc" }),
      ).resolves.toBeUndefined();
    }
  });

  test("a session without a state root keeps its markers in a per-user temp directory", async () => {
    const root = workspace();
    const pi = createPiHarness({
      cwd: root,
      env: { KIBI_TELEMETRY: "0" },
      sessionId: `default-state-${path.basename(root)}`,
    });
    await pi.start();
    expect((await pi.beforeRun())?.customType).toBe("kibi-brief");
    await pi.emit("session_shutdown", { reason: "quit" });
  });
});

describe("Pi's tool inputs", () => {
  test("paths resolve as Pi resolves them", () => {
    expect(piPath("@src/a.ts")).toBe("src/a.ts");
    expect(piPath("~/a.ts")).toBe(
      path.join(process.env.HOME as string, "a.ts"),
    );
    expect(shellName("powershell")).toBe("shell");
  });

  test("edits take the field names the shared helpers read", () => {
    expect(
      sharedInput("edit", {
        path: "a.ts",
        edits: [{ oldText: "a", newText: "b" }],
      }),
    ).toEqual({ path: "a.ts", edits: [{ old_string: "a", new_string: "b" }] });
    expect(sharedInput("read", null)).toEqual({});
  });

  test("calls that show no code read nothing", () => {
    expect(toolReads("find", { pattern: "*" }, "/")).toEqual({ reads: [] });
    expect(toolReads("read", {}, "/")).toEqual({ reads: [] });
    expect(toolReads("grep", {}, "/")).toEqual({ reads: [] });
  });
});

test("the package's default export is a Pi extension factory", () => {
  expect(typeof kibiExtension).toBe("function");
});

describe("a pull request while an assumption is open", () => {
  const CREATE = { command: "gh pr create --fill" };

  test("is refused with the question, from a shell or a tool", async () => {
    const pi = harness(undefined, {
      env: { KIBI_TELEMETRY: "0", KIBI_HOOK_TRACE: "1" },
    });
    await pi.start();
    assumeOnFirmRequirement(pi.ctx.cwd);
    for (const [tool, input] of [
      ["bash", CREATE],
      ["powershell", { command: "gh pr ready 4" }],
      ["mcp__github__create_pull_request", { title: "t" }],
    ] as const) {
      const result = await pi.toolCall(tool, input);
      expect(result.block).toBe(true);
      expect(result.reason).toContain("Should totals round down?");
      expect(result.reason).toContain("Keep rounding up.");
      expect(result.reason).toContain("undo the uncommitted edit");
    }
    expect(
      await pi.toolCall("bash", { command: "gh pr view 4" }),
    ).toBeUndefined();
  });

  test("runs when nothing is open", async () => {
    const pi = harness();
    await pi.start();
    expect(await pi.toolCall("bash", CREATE)).toBeUndefined();
  });

  test("is not judged in a knowledge base a newer Kibi wrote", async () => {
    const pi = harness();
    assumeOnFirmRequirement(pi.ctx.cwd);
    fs.writeFileSync(
      path.join(pi.ctx.cwd, ".kb/manifest.json"),
      '{"schemaVersion":9999}',
    );
    await pi.start();
    expect(await pi.toolCall("bash", CREATE)).toBeUndefined();
  });
});
