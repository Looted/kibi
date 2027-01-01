import { afterEach, describe, expect, mock, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { formatLensTitle } from "../../src/helpers";
import {
  type VscodeMockOverrides,
  getVscodeMockModule,
  resetVscodeMock as resetState,
} from "../shared/vscode-mock";

function resetVscodeMock(overrides: VscodeMockOverrides = {}): void {
  resetState(overrides);
  mock.module("vscode", () => getVscodeMockModule());
}

resetVscodeMock();

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
  resetVscodeMock();
});

function workspaceRoot(): string {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "kibi-vsc-ext-mut-")),
  );
  roots.push(root);
  fs.mkdirSync(path.join(root, ".kb"));
  return root;
}

type Tagged = { tag: string; dispose(): void };

/** A mock whose registrations are tagged, so subscriptions can be named. */
function taggedMock(options: {
  root?: string;
  failTraceability?: boolean;
  withoutMcpApi?: boolean;
  changeListeners?: Array<() => void>;
  warnings?: string[];
  treeEvents?: {
    fileChanged?: () => void;
    refreshes: number;
  };
}) {
  const lines: string[] = [];
  const channels: string[] = [];
  const tagged = (tag: string): Tagged => ({ tag, dispose() {} });
  const fail = () => {
    throw new Error("unavailable");
  };
  const folders = options.root
    ? [{ uri: { fsPath: options.root, path: options.root, scheme: "file" } }]
    : undefined;
  resetVscodeMock({
    window: {
      createOutputChannel: (name: string) => {
        channels.push(name);
        return {
          ...tagged("output"),
          appendLine: (l: string) => lines.push(l),
        };
      },
      createTreeView: (
        _id: string,
        view: {
          treeDataProvider: {
            onDidChangeTreeData(listener: () => void): void;
          };
        },
      ) => {
        const events = options.treeEvents;
        view.treeDataProvider.onDidChangeTreeData(() => {
          if (events) events.refreshes++;
        });
        return tagged("treeView");
      },
      showWarningMessage: async (message: string) => {
        options.warnings?.push(message);
        return undefined;
      },
    },
    workspace: {
      workspaceFolders: folders,
      getConfiguration: () => ({
        get: <T>(key: string, defaultValue?: T) =>
          (key === "mcp.serverPath"
            ? "/nonexistent/kibi-mcp"
            : defaultValue) as T,
      }),
      createFileSystemWatcher: (pattern: { pattern: string }) => ({
        ...tagged(`watch:${pattern.pattern}`),
        onDidChange(listener: () => void) {
          // The tree watcher is the one that also sees entity documents.
          if (options.treeEvents && pattern.pattern.includes("requirements/")) {
            options.treeEvents.fileChanged = listener;
          }
        },
        onDidCreate() {},
        onDidDelete() {},
      }),
      onDidOpenTextDocument: () => tagged("onOpen"),
      onDidChangeWorkspaceFolders: (listener: () => void) => {
        options.changeListeners?.push(listener);
        return tagged("onFolders");
      },
    },
    commands: {
      registerCommand: (id: string) => tagged(id),
    },
    ...(options.withoutMcpApi
      ? { lm: { registerMcpServerDefinitionProvider: undefined } }
      : {}),
    languages: options.failTraceability
      ? {
          registerCodeActionsProvider: fail,
          registerCodeLensProvider: fail,
          registerHoverProvider: fail,
        }
      : {
          registerCodeActionsProvider: () => tagged("codeActions"),
          registerCodeLensProvider: () => tagged("codeLens"),
          registerHoverProvider: () => tagged("hover"),
        },
  });
  return { lines, channels };
}

async function freshExtension() {
  return await import(
    `../../src/extension?mutation=${Date.now()}-${Math.random()}`
  );
}

type Subscription = { tag?: string; dispose(): void };

/** The tag of each registration; an untagged one by its dispose function. */
function tags(subscriptions: Subscription[]): string[] {
  return subscriptions.map((entry) => entry.tag ?? entry.dispose.name);
}

/** Drops the tree's pending refresh: the debounce's `cancel`. */
const PENDING_REFRESH = "cancel";
/** The MCP server provider registration is a composite disposable. */
const MCP_PROVIDER = "dispose";

describe("activate", () => {
  test("a KB written by a newer Kibi gets the upgrade message and no features", async () => {
    const root = workspaceRoot();
    fs.writeFileSync(
      path.join(root, ".kb", "manifest.json"),
      JSON.stringify({ manifestVersion: 1, schemaVersion: 25 }),
    );
    const warnings: string[] = [];
    const { lines } = taggedMock({ root, warnings });
    const { activate } = await freshExtension();
    const context = { subscriptions: [] as Subscription[] };
    activate(context as never);

    const message =
      "This knowledge base uses Kibi schema 25, but this Kibi supports schema 24 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";
    expect(warnings).toEqual([message]);
    expect(lines).toContain(message);
    expect(lines).not.toContain("Kibi extension activation complete.");
    expect(tags(context.subscriptions)).toEqual(["output"]);
  });

  test("a fresh load initializes the workspace and registers everything", async () => {
    const root = workspaceRoot();
    const { lines, channels } = taggedMock({ root });
    const { activate } = await freshExtension();
    const context = { subscriptions: [] as Subscription[] };
    activate(context as never);

    expect(channels).toEqual(["Kibi"]);
    expect(lines[0]).toBe("Activating Kibi extension...");
    expect(lines).toContain(
      "Kibi MCP server not found at configured path: /nonexistent/kibi-mcp",
    );
    expect(lines.at(-1)).toBe("Kibi extension activation complete.");
    expect(tags(context.subscriptions)).toEqual([
      "output",
      // The tree view subscribes it as it registers, ahead of the rest.
      PENDING_REFRESH,
      "watch:.kb/{symbols.yaml,symbol-coordinates.yaml}",
      "watch:.kb/{symbols.yaml,symbol-coordinates.yaml}",
      "watch:.kb/branches/*/CURRENT",
      "onOpen",
      "kibi.showSignoff",
      "watch:.kb/briefs/signoff/latest.json",
      "watch:.kb/{branches/*/CURRENT,symbols.yaml,symbol-coordinates.yaml,requirements/*.md,scenarios/*.md,tests/*.md,adr/*.md,flags/*.md,events/*.md,facts/*.md,relationships/*.yaml}",
      "treeView",
      "kibi.refreshTree",
      "kibi.openEntity",
      "kibi.openEntityById",
      "kibi.openTreeItemSource",
      "kibi.focusKnowledgeBase",
      "kibi.browseLinkedEntities",
      "codeActions",
      "codeLens",
      "hover",
      MCP_PROVIDER,
    ]);
  });

  test("disposing the subscriptions drops the tree's pending refresh", async () => {
    const root = workspaceRoot();
    const treeEvents: { fileChanged?: () => void; refreshes: number } = {
      refreshes: 0,
    };
    taggedMock({ root, treeEvents });
    const { activate } = await freshExtension();
    const context = { subscriptions: [] as Subscription[] };
    activate(context as never);
    const pastDebounce = () =>
      new Promise((resolve) => setTimeout(resolve, 600));

    treeEvents.fileChanged?.();
    await pastDebounce();
    expect(treeEvents.refreshes).toBe(1);

    treeEvents.fileChanged?.();
    for (const subscription of context.subscriptions) subscription.dispose();
    await pastDebounce();
    expect(treeEvents.refreshes).toBe(1);
  });

  test("a host without the MCP provider API subscribes no registration for it", async () => {
    const root = workspaceRoot();
    taggedMock({ root, withoutMcpApi: true });
    const { activate } = await freshExtension();
    const context = { subscriptions: [] as Subscription[] };
    activate(context as never);
    expect(tags(context.subscriptions)).not.toContain(MCP_PROVIDER);
    expect(tags(context.subscriptions).at(-1)).toBe("hover");
  });

  test("failed traceability parts leave no empty subscriptions", async () => {
    const root = workspaceRoot();
    taggedMock({ root, failTraceability: true });
    const { activate } = await freshExtension();
    const context = { subscriptions: [] as Subscription[] };
    activate(context as never);
    expect(tags(context.subscriptions).slice(-3)).toEqual([
      "kibi.focusKnowledgeBase",
      "kibi.browseLinkedEntities",
      MCP_PROVIDER,
    ]);
    // No traceability registration, not even an empty one, was subscribed.
    expect(context.subscriptions.every((entry) => entry !== undefined)).toBe(
      true,
    );
    // The subscriptions before the navigation commands are the ones of a full
    // activation, the tree's pending refresh among them.
    expect(tags(context.subscriptions)).toContain(PENDING_REFRESH);
    expect(context.subscriptions).toHaveLength(17);
  });

  test("without a workspace it waits for a folder that resolves", async () => {
    const changeListeners: Array<() => void> = [];
    const { lines } = taggedMock({ changeListeners });
    const { activate } = await freshExtension();
    const context = { subscriptions: [] as Subscription[] };
    activate(context as never);
    expect(tags(context.subscriptions)).toEqual(["output", "onFolders"]);
    expect(lines.at(-1)).toBe(
      "Workspace folder not available. Deferring activation until workspace opens...",
    );

    // A change that still resolves no workspace initializes nothing.
    changeListeners[0]?.();
    expect(tags(context.subscriptions)).toEqual(["output", "onFolders"]);
  });
});

describe("deactivate", () => {
  test("has nothing to release", async () => {
    const { deactivate } = await freshExtension();
    expect(deactivate()).toBeUndefined();
  });
});

describe("formatLensTitle labels", () => {
  test("the other category and unknown ones get plain labels", () => {
    expect(formatLensTitle({ other: ["X-1"] }, [])).toBe(" 1 other");
    expect(formatLensTitle({ widgets: ["W-1"] }, [])).toBe(" 1 widget");
  });
});
