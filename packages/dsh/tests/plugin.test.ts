import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { assumeOnFirmRequirement } from "../../../test/host-matrix/workspace";
import * as plugin from "../src/index.js";
import { type Decision, boot, fakeAgent } from "./dsh-host.js";
import { createKibiWorkspace, makeTempDir } from "./workspace-fixture.js";

const textOf = (decision: Decision): string =>
  (decision.additionalContexts ?? [])
    .flatMap((message) => message.content)
    .map((block) => block.text)
    .join("\n");

describe("dsh plugin", () => {
  test("mounts the brief, the skills and the project's MCP server per agent", async () => {
    const root = createKibiWorkspace({ mcp: true });
    const host = await boot();
    const { agent, mounted, sections } = fakeAgent(root);
    await host.created(agent);
    await host.preStep(agent, "hello");

    expect(mounted.map((entry) => entry.name)).toEqual([
      "kibi-brief",
      "skill-filesystem",
      "mcp-client",
    ]);
    expect(sections[0]?.text).toContain("Kibi records requirements, decisions");
    expect(mounted[1]?.config.customSkillDirs).toEqual([plugin.SKILLS_DIR]);
    expect(
      fs.existsSync(path.join(plugin.SKILLS_DIR, "kibi-usage", "SKILL.md")),
    ).toBe(true);
    expect(mounted[2]?.config).toMatchObject({
      transport: "stdio",
      serverName: "kibi",
      cwd: root,
      args: [path.join(root, "node_modules/@getkibi/mcp/mcp.js")],
      // The system prompt carries the plugin offer, so the server does not.
      env: { KIBI_OFFER_IN_SESSION_START: "1" },
    });
  });

  test("adds context around tool calls, the rule note and one reminder", async () => {
    const root = createKibiWorkspace({ mcp: true });
    const host = await boot();
    const { agent, steered } = fakeAgent(root);
    await host.created(agent);

    const step = await host.preStep(
      agent,
      "From now on, never round down, because of tax.",
    );
    expect(step.messages).toHaveLength(3);
    expect(step.messages?.[2]?.source.kind).toBe("kibi");
    expect((await host.preStep(agent, "carry on")).messages).toHaveLength(2);
    expect(
      (await host.preStep(agent, "From now on", "kibi")).messages,
    ).toHaveLength(2);

    const read = await host.call(agent, "read", {
      file_path: "src/checkout.ts",
    });
    expect(textOf(read)).toContain("REQ-checkout-rounding");
    const edit = await host.call(agent, "edit", {
      file_path: "src/checkout.ts",
      old_string: "amount * 100",
      new_string: "amount * 10",
    });
    expect(edit.kind).toBe("accept");
    expect(textOf(edit)).toContain("kb_review_firm_edit");
    expect(textOf(edit)).toContain("kb_record");
    const shell = await host.call(
      agent,
      "bash",
      { command: "true" },
      { exitCode: 1 },
    );
    expect(shell.additionalContexts).toBeUndefined();

    await host.events.serial("agent/turn-stopping", { agent });
    await host.events.serial("agent/turn-stopping", { agent });
    expect(steered).toHaveLength(1);
    expect(steered[0]?.content[0]?.text).toContain("src/checkout.ts");

    // A finished compaction makes the read row due again.
    host.events.emit("session/event", agent.session, { type: "step/end" });
    host.events.emit("session/event", agent.session, {
      type: "compaction/end",
      data: {},
    });
    host.events.emit(
      "session/event",
      { id: "unknown" },
      { type: "compaction/end", data: {} },
    );
    await Bun.sleep(5);
    expect(
      textOf(await host.call(agent, "read", { file_path: "src/checkout.ts" })),
    ).toContain("REQ-checkout-rounding");
  });

  test.each(["agent/turn-stopping", "agent/pre-step"])(
    "forgets at %s the note of a call that never finished",
    async (event) => {
      const root = createKibiWorkspace({ mcp: true });
      const host = await boot();
      const { agent } = fakeAgent(root);
      await host.created(agent);
      const exec = {
        agent,
        name: "edit",
        arguments: {
          file_path: "src/checkout.ts",
          old_string: "amount * 100",
          new_string: "amount * 10",
        },
        callId: "denied",
      };
      await host.events.waterfall("tools/pre-execute", exec, async () => ({
        kind: "deny",
      }));
      if (event === "agent/pre-step") await host.preStep(agent, "carry on");
      else await host.events.serial(event, { agent });
      const late = await host.events.waterfall(
        "tools/post-execute",
        { ...exec, name: "read", arguments: {} },
        { isError: false, value: {} },
        async () => ({ kind: "accept" }),
      );
      expect(late.additionalContexts).toBeUndefined();
    },
  );

  test("a subagent shares its parent's edits and gets no reminder of its own", async () => {
    const root = createKibiWorkspace({ mcp: true });
    const host = await boot();
    const parent = fakeAgent(root);
    await host.created(parent.agent);
    const child = fakeAgent(root, {
      origin: "subagent",
      parent: parent.agent.id,
    });
    await host.created(child.agent);
    await host.call(child.agent, "write", {
      file_path: "src/unowned.ts",
      content: "x",
    });
    await host.events.serial("agent/turn-stopping", { agent: child.agent });
    await host.events.serial("agent/turn-stopping", { agent: parent.agent });
    expect(child.steered).toHaveLength(0);
    expect(parent.steered[0]?.content[0]?.text).toContain("src/unowned.ts");
  });

  test("stays silent outside a Kibi workspace and for calls with no agent", async () => {
    const root = makeTempDir("kibi-dsh-plain-");
    fs.mkdirSync(path.join(root, ".git"));
    const host = await boot();
    const { agent, mounted, steered } = fakeAgent(root);
    await host.created(agent);
    expect((await host.preStep(agent, "From now on x")).messages).toHaveLength(
      2,
    );
    const result = await host.call(agent, "write", {
      file_path: ".kb/x.md",
      content: "x",
    });
    expect(result).toEqual({ kind: "accept" });
    expect(await host.call(undefined, "read", {})).toEqual({ kind: "accept" });
    await host.events.serial("agent/turn-stopping", { agent });
    expect(mounted).toEqual([]);
    expect(steered).toEqual([]);
  });

  test("a rejected step stays rejected", async () => {
    const host = await boot();
    const { agent } = fakeAgent(createKibiWorkspace());
    const decision = await host.events.waterfall(
      "agent/pre-step",
      { agent, messages: [] },
      async () => ({ kind: "reject" }),
    );
    expect(decision).toEqual({ kind: "reject" });
  });

  test("warns and carries on when a part cannot be mounted", async () => {
    const warnings: string[] = [];
    const host = await boot(warnings);
    const missing = fakeAgent(createKibiWorkspace());
    await host.created(missing.agent);
    expect(warnings.join("\n")).toContain("no project-local @getkibi/mcp");

    for (const failMount of ["kibi-brief", "skill-filesystem", "mcp-client"]) {
      const broken = fakeAgent(createKibiWorkspace({ mcp: true }), {
        failMount,
      });
      await host.created(broken.agent);
      expect(warnings.join("\n")).toContain(`cannot mount ${failMount}`);
    }

    const newer = fakeAgent(createKibiWorkspace({ schemaVersion: 9999 }));
    await host.created(newer.agent);
    expect(newer.mounted.map((entry) => entry.name)).toEqual(["kibi-brief"]);
  });

  test("never lets its own failure reach the harness", async () => {
    const warnings: string[] = [];
    const host = await boot(warnings);
    const root = createKibiWorkspace({ mcp: true });
    const { agent } = fakeAgent(root);
    await host.created(agent);
    const broken = {
      agent,
      name: "read",
      callId: "c",
      get arguments(): unknown {
        throw "boom";
      },
    };
    expect(
      await host.events.waterfall("tools/pre-execute", broken, async () => ({
        kind: "next",
      })),
    ).toMatchObject({ kind: "next" });
    const odd = {
      id: "odd",
      get session(): never {
        throw new Error("no session");
      },
    };
    await host.events.serial("agent/created", { agent: odd });
    expect(warnings).toContain("kibi: boom");
    expect(warnings).toContain("kibi: no session");
  });

  test("restores the Git config keys dsh drops from a server's environment", () => {
    expect(
      plugin.gitConfigKeys({
        GIT_CONFIG_KEY_0: "safe.directory",
        GIT_CONFIG_COUNT: "1",
        API_KEY: "secret",
        GIT_CONFIG_KEY_1: undefined,
      }),
    ).toEqual({ GIT_CONFIG_KEY_0: "safe.directory" });
  });
});

describe("a choice that opens after the stop reminder", () => {
  test("is said with the next prompt", async () => {
    const root = createKibiWorkspace({ mcp: true });
    const host = await boot();
    const { agent, steered } = fakeAgent(root);
    await host.created(agent);
    await host.call(agent, "edit", {
      file_path: "src/checkout.ts",
      old_string: "amount * 100",
      new_string: "amount * 10",
    });
    await host.events.serial("agent/turn-stopping", { agent });
    expect(steered).toHaveLength(1);

    assumeOnFirmRequirement(root);
    const step = await host.preStep(agent, "carry on");
    const waiting = (step.messages ?? []).find(
      (message) =>
        (message.source as { summary?: string }).summary ===
        "Kibi: a choice is waiting for you",
    ) as { content: { text: string }[] } | undefined;
    expect(waiting?.content[0]?.text).toContain("Should totals round down?");
    expect((await host.preStep(agent, "carry on")).messages).toHaveLength(2);
  });
});

describe("a pull request while an assumption is open", () => {
  test("is denied before it runs, and allowed without one", async () => {
    const root = createKibiWorkspace({ mcp: true });
    const host = await boot();
    const { agent } = fakeAgent(root);
    await host.created(agent);
    const decide = () =>
      host.events.waterfall(
        "tools/pre-execute",
        {
          agent,
          name: "bash",
          arguments: { command: "gh pr create --fill" },
          callId: "pr",
        },
        async () => ({ kind: "allow" }),
      );
    expect(await decide()).toEqual({ kind: "allow" });
    assumeOnFirmRequirement(root);
    const denied = (await decide()) as { kind: string; reason?: string };
    expect(denied.kind).toBe("deny");
    expect(denied.reason).toContain("Should totals round down?");
  });
});
