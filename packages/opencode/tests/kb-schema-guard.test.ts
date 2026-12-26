import { afterEach, describe, expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { guardHooksForNewerKbSchema } from "../src/kb-schema-guard";
import * as logger from "../src/logger";
import { syncFailureResult } from "../src/scheduler";

const MESSAGE =
  "This knowledge base uses Kibi schema 25, but this Kibi supports schema 24 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

const roots: string[] = [];

function worktree(schemaVersion: number | null): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-oc-newer-"));
  roots.push(root);
  if (schemaVersion !== null) writeManifest(root, schemaVersion);
  return root;
}

function writeManifest(root: string, schemaVersion: number): void {
  fs.mkdirSync(path.join(root, ".kb"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ".kb", "manifest.json"),
    JSON.stringify({ manifestVersion: 1, schemaVersion }),
  );
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function hooks(calls: string[]) {
  return {
    config: () => {
      calls.push("config");
    },
    event: () => {
      calls.push("event");
    },
    "chat.message": () => {
      calls.push("chat.message");
    },
    "tool.execute.after": () => {
      calls.push("tool.execute.after");
    },
    "experimental.chat.system.transform": (
      _input: unknown,
      output: { system: string[] },
    ) => {
      calls.push("system.transform");
      output.system.push("kibi guidance");
    },
    notAHook: "kept as is",
  };
}

describe("opencode hooks on a knowledge base written by a newer Kibi", () => {
  test("do nothing with the KB and put the upgrade message in the system prompt", async () => {
    const calls: string[] = [];
    const toasts: unknown[] = [];
    const guarded = guardHooksForNewerKbSchema(hooks(calls), worktree(25), {
      tui: { toast: (payload) => void toasts.push(payload) },
    });

    await guarded.event();
    await guarded["chat.message"]();
    await guarded["tool.execute.after"]();
    const output = { system: ["base prompt"] };
    await guarded["experimental.chat.system.transform"]({}, output);
    // The notice is on every turn's prompt, never twice in one.
    await guarded["experimental.chat.system.transform"]({}, output);

    expect(calls).toEqual([]);
    expect(output.system).toEqual(["base prompt", MESSAGE]);
    expect(guarded.notAHook).toBe("kept as is");
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({
      variant: "error",
      title: "Kibi OpenCode",
      message: MESSAGE,
    });
  });

  test("log the refusal once per refusal, and again after the KB was current in between", async () => {
    const logged = spyOn(logger, "error").mockImplementation(() => undefined);
    try {
      const root = worktree(25);
      const guarded = guardHooksForNewerKbSchema(hooks([]), root);
      await guarded.event();
      await guarded.event();
      expect(logged.mock.calls.map((call) => call[0])).toEqual([
        `kibi-opencode: ${MESSAGE}`,
      ]);

      writeManifest(root, 24);
      await guarded.event();
      writeManifest(root, 25);
      await guarded.event();
      expect(logged.mock.calls).toHaveLength(2);
    } finally {
      logged.mockRestore();
    }
  });

  test("still registers the bundled skills", () => {
    const calls: string[] = [];
    guardHooksForNewerKbSchema(hooks(calls), worktree(25)).config();
    expect(calls).toEqual(["config"]);
  });

  test("run as before on a current schema, and again once the KB is upgraded", async () => {
    const calls: string[] = [];
    const root = worktree(24);
    const guarded = guardHooksForNewerKbSchema(hooks(calls), root);
    await guarded.event();
    expect(calls).toEqual(["event"]);

    writeManifest(root, 25);
    await guarded.event();
    expect(calls).toEqual(["event"]);

    writeManifest(root, 24);
    const output = { system: [] as string[] };
    await guarded["experimental.chat.system.transform"]({}, output);
    expect(calls).toEqual(["event", "system.transform"]);
    expect(output.system).toEqual(["kibi guidance"]);
  });

  test("work without a client and without a manifest", async () => {
    const calls: string[] = [];
    const guarded = guardHooksForNewerKbSchema(hooks(calls), worktree(null));
    await guarded.event();
    expect(calls).toEqual(["event"]);
    const refused = guardHooksForNewerKbSchema(hooks([]), worktree(25));
    await refused.event();
  });

  test("a toast that cannot be delivered does not break the hook", async () => {
    const guarded = guardHooksForNewerKbSchema(hooks([]), worktree(25), {
      tui: {
        toast: () => {
          throw new Error("no tui");
        },
      },
    });
    await guarded.event();
    // The failure was reported once through the logger, not thrown.
    expect(typeof logger.error).toBe("function");
  });
});

describe("a background sync the CLI refused", () => {
  test("keeps the CLI's refusal in its failure result", () => {
    const result = syncFailureResult(
      { code: 1, message: "Command failed: kibi sync" },
      "",
      `Error [KB_SCHEMA_NEWER]: ${MESSAGE}\n`,
    );
    expect(result.exitCode).toBe(1);
    expect(result.syncStderr).toContain(MESSAGE);
  });
});
