import { afterAll, beforeEach, expect, mock, test } from "bun:test";
import type { McpDeps } from "../../src/activation/mcp";
import { getVscodeMockModule, resetVscodeMock } from "../shared/vscode-mock";
type DisposableLike = { dispose: () => void };

let mockServerPath = "";
const showWarningMessage = mock<
  (message: string, ...items: unknown[]) => Promise<string | undefined>
>(async (_msg: string, ..._args: unknown[]) => undefined);
const showErrorMessage = mock<
  (message: string, ...items: unknown[]) => Promise<string | undefined>
>(async (_msg: string, ..._args: unknown[]) => undefined);
const executeCommand = mock(
  async (_cmd: string, ..._args: unknown[]) => undefined,
);
let mockExistsSync: ReturnType<typeof mock<(targetPath: string) => boolean>>;
let mockExecFileSync: ReturnType<
  typeof mock<(file: string, args: string[], options?: unknown) => string>
>;
let mockDeps: McpDeps;

const configChangeListeners: Array<
  (event: { affectsConfiguration: (section: string) => boolean }) => void
> = [];
const workspaceApi = {
  getConfiguration: mock((_section?: string) => ({
    get: <T>(key: string, defaultValue?: T) => {
      if (key === "mcp.serverPath") return mockServerPath as T;
      return defaultValue as T;
    },
  })),
  onDidChangeConfiguration: mock(
    (
      listener: (event: {
        affectsConfiguration: (section: string) => boolean;
      }) => void,
    ) => {
      configChangeListeners.push(listener);
      return { dispose() {} };
    },
  ),
};

const windowApi = {
  showWarningMessage,
  showErrorMessage,
};

const commandsApi = {
  registerCommand: mock((): DisposableLike => ({ dispose() {} })),
  executeCommand,
};

const registerMcpProviderCalls: Array<{
  id: string;
  provider: {
    onDidChangeMcpServerDefinitions?: (listener: () => void) => void;
    provideMcpServerDefinitions: () => Array<{
      label: string;
      command: string;
      args?: string[];
      env?: Record<string, string | number | null>;
      cwd?: { fsPath: string };
    }>;
  };
}> = [];
const registerMcpServerDefinitionProviderMock = mock(
  (
    id: string,
    provider: (typeof registerMcpProviderCalls)[number]["provider"],
  ): DisposableLike => {
    registerMcpProviderCalls.push({ id, provider });
    return { dispose() {} };
  },
);
const lmApi: {
  registerMcpServerDefinitionProvider?: typeof registerMcpServerDefinitionProviderMock;
} = {
  registerMcpServerDefinitionProvider: registerMcpServerDefinitionProviderMock,
};

resetVscodeMock({
  workspace: workspaceApi,
  window: windowApi,
  commands: commandsApi,
  lm: lmApi,
});

mock.module("vscode", () => getVscodeMockModule());
const {
  findKibiMcpInPath,
  registerMcpServerProvider,
  resolveKibiMcpServerCommand,
  validateMcpServerPath,
} = await import("../../src/activation/mcp");

let output: { appendLine: ReturnType<typeof mock<(value: string) => void>> };

beforeEach(() => {
  mockServerPath = "";
  output = { appendLine: mock((_value: string) => {}) };
  mockExistsSync = mock((_targetPath: string) => false);
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });
  mockDeps = {
    existsSync: (...args: unknown[]) => mockExistsSync(...(args as [string])),
    execFileSync: ((...args: unknown[]) =>
      mockExecFileSync(
        ...(args as [string, string[], unknown | undefined]),
      )) as McpDeps["execFileSync"],
  };
  workspaceApi.getConfiguration.mockClear();
  workspaceApi.onDidChangeConfiguration.mockClear();
  configChangeListeners.length = 0;
  registerMcpProviderCalls.length = 0;
  registerMcpServerDefinitionProviderMock.mockClear();
  lmApi.registerMcpServerDefinitionProvider =
    registerMcpServerDefinitionProviderMock;
  showWarningMessage.mockClear();
  showErrorMessage.mockClear();
  commandsApi.registerCommand.mockClear();
  executeCommand.mockReset();
  resetVscodeMock({
    workspace: workspaceApi,
    window: windowApi,
    commands: commandsApi,
    lm: lmApi,
  });
});

afterAll(() => {
  resetVscodeMock();
  mock.restore();
});

test("validateMcpServerPath: config path empty, auto-detection finds kibi-mcp in PATH", () => {
  mockExecFileSync = mock(() => "/usr/local/bin/kibi-mcp\n");
  mockExistsSync = mock(
    (targetPath: string) => targetPath === "/usr/local/bin/kibi-mcp",
  );

  validateMcpServerPath(output as never, "/workspace", mockDeps);

  expect(output.appendLine).toHaveBeenCalledWith(
    "Kibi MCP server path validated: /usr/local/bin/kibi-mcp",
  );
});

test("validateMcpServerPath: config path empty, auto-detection fails, shows warning", () => {
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });
  mockExistsSync = mock(() => false);

  validateMcpServerPath(output as never, "/workspace", mockDeps);

  expect(showWarningMessage).toHaveBeenCalledWith(
    expect.stringContaining("not configured"),
    "Open Settings",
  );
  expect(output.appendLine).toHaveBeenCalledWith(
    expect.stringContaining("not configured"),
  );
});

test("validateMcpServerPath: config path set and file exists, logs success", () => {
  const validPath = "/usr/local/bin/kibi-mcp";
  mockServerPath = validPath;
  mockExistsSync = mock((targetPath: string) => targetPath === validPath);

  validateMcpServerPath(output as never, "/workspace", mockDeps);

  expect(output.appendLine).toHaveBeenCalledWith(
    expect.stringContaining("validated"),
  );
});

test("validateMcpServerPath: config path set but file missing, shows error", () => {
  mockServerPath = "/nonexistent/kibi-mcp";
  mockExistsSync = mock(() => false);

  validateMcpServerPath(output as never, "/workspace", mockDeps);

  expect(showErrorMessage).toHaveBeenCalledWith(
    expect.stringContaining("not found"),
    "Open Settings",
  );
  expect(output.appendLine).toHaveBeenCalledWith(
    expect.stringContaining("not found at configured path"),
  );
});

test("validateMcpServerPath: config path whitespace-only triggers auto-detection", () => {
  mockServerPath = "   ";
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });
  mockExistsSync = mock(() => false);

  validateMcpServerPath(output as never, "/workspace", mockDeps);

  expect(showWarningMessage).toHaveBeenCalled();
});

test("findKibiMcpInPath: command found in PATH returns path", () => {
  mockExecFileSync = mock(() => "/usr/local/bin/kibi-mcp\n");
  mockExistsSync = mock(
    (targetPath: string) => targetPath === "/usr/local/bin/kibi-mcp",
  );

  const result = findKibiMcpInPath(mockDeps);

  expect(result).toBe("/usr/local/bin/kibi-mcp");
});

test("findKibiMcpInPath: command returns multiple paths, returns first existing one", () => {
  mockExecFileSync = mock(
    () => "/first/path/kibi-mcp\n/second/path/kibi-mcp\n",
  );
  mockExistsSync = mock(
    (targetPath: string) => targetPath === "/second/path/kibi-mcp",
  );

  const result = findKibiMcpInPath(mockDeps);

  expect(result).toBe("/second/path/kibi-mcp");
});

test("findKibiMcpInPath: command not found in PATH, checks common paths", () => {
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });
  mockExistsSync = mock((targetPath: string) =>
    targetPath.includes(".local/bin/kibi-mcp"),
  );

  const result = findKibiMcpInPath(mockDeps);

  expect(result).toContain(".local/bin/kibi-mcp");
});

test("findKibiMcpInPath: returns undefined when nothing is found", () => {
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });
  mockExistsSync = mock(() => false);

  const result = findKibiMcpInPath(mockDeps);

  expect(result).toBeUndefined();
});

test("findKibiMcpInPath: checks all common installation paths", () => {
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });

  const checkedPaths: string[] = [];
  mockExistsSync = mock((targetPath: string) => {
    checkedPaths.push(targetPath);
    return false;
  });

  findKibiMcpInPath(mockDeps);

  expect(checkedPaths).toContain("/usr/local/bin/kibi-mcp");
  expect(checkedPaths).toContain("/usr/bin/kibi-mcp");
});

test("findKibiMcpInPath: returns .bun/bin path when that exists", () => {
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });
  mockExistsSync = mock((targetPath: string) =>
    targetPath.includes(".bun/bin/kibi-mcp"),
  );

  const result = findKibiMcpInPath(mockDeps);

  expect(result).toContain(".bun/bin/kibi-mcp");
});

test("validateMcpServerPath: Open Settings warning selection executes command", async () => {
  mockExecFileSync = mock(() => {
    throw new Error("not found");
  });
  mockExistsSync = mock(() => false);
  showWarningMessage.mockImplementation(async () => "Open Settings");

  validateMcpServerPath(output as never, "/workspace", mockDeps);

  await new Promise((resolve) => setTimeout(resolve, 10));

  expect(executeCommand).toHaveBeenCalledWith(
    "workbench.action.openSettings",
    "kibi.mcp.serverPath",
  );
});

test("validateMcpServerPath: Open Settings error selection executes command", async () => {
  mockServerPath = "/nonexistent/kibi-mcp";
  mockExistsSync = mock(() => false);
  showErrorMessage.mockImplementation(async () => "Open Settings");

  validateMcpServerPath(output as never, "/workspace", mockDeps);

  await new Promise((resolve) => setTimeout(resolve, 10));

  expect(executeCommand).toHaveBeenCalledWith(
    "workbench.action.openSettings",
    "kibi.mcp.serverPath",
  );
});

test("resolveKibiMcpServerCommand: prefers explicit serverPath, then project-local bin, then PATH", () => {
  const ws = "/repo";
  mockServerPath = "/custom/kibi-mcp.mjs";
  mockExistsSync = mock((targetPath: string) => targetPath === mockServerPath);
  expect(resolveKibiMcpServerCommand(ws, mockDeps)).toEqual({
    command: "node",
    args: ["/custom/kibi-mcp.mjs"],
  });

  mockServerPath = "";
  const localBin = "/repo/node_modules/.bin/kibi-mcp";
  mockExistsSync = mock((targetPath: string) => targetPath === localBin);
  expect(
    resolveKibiMcpServerCommand(ws, { ...mockDeps, platform: "linux" }),
  ).toEqual({
    command: localBin,
    args: [],
  });

  mockExistsSync = mock(
    (targetPath: string) => targetPath === "/usr/local/bin/kibi-mcp",
  );
  mockExecFileSync = mock(() => "/usr/local/bin/kibi-mcp\n");
  expect(
    resolveKibiMcpServerCommand(ws, { ...mockDeps, platform: "linux" }),
  ).toEqual({
    command: "/usr/local/bin/kibi-mcp",
    args: [],
  });
});

test("registerMcpServerProvider: registers provider, gates on .kb/manifest.json, and fires on config change", () => {
  const ws = "/repo";
  const localBin = "/repo/node_modules/.bin/kibi-mcp";
  let hasManifest = true;
  mockExistsSync = mock(
    (targetPath: string) =>
      (hasManifest && targetPath === "/repo/.kb/manifest.json") ||
      targetPath === localBin,
  );

  const disposable = registerMcpServerProvider(output as never, ws, {
    ...mockDeps,
    platform: "linux",
  });
  expect(disposable).toBeDefined();

  expect(registerMcpProviderCalls).toHaveLength(1);
  expect(registerMcpProviderCalls[0]?.id).toBe("kibi.mcpProvider");

  const provider = registerMcpProviderCalls[0]?.provider;
  const defs = provider?.provideMcpServerDefinitions() ?? [];
  expect(defs).toHaveLength(1);
  expect(defs[0]?.label).toBe("Kibi");
  expect(defs[0]?.command).toBe(localBin);
  expect(defs[0]?.env).toEqual({
    KIBI_MCP_ATTACH_ROOT: ws,
    KIBI_MCP_HOST: "vscode",
  });
  expect(defs[0]?.cwd?.fsPath).toBe(ws);

  // Silent outside Kibi workspaces (no .kb/manifest.json)
  hasManifest = false;
  expect(provider?.provideMcpServerDefinitions()).toEqual([]);

  // Fires onDidChangeMcpServerDefinitions when kibi.mcp.serverPath changes
  let changeEvents = 0;
  provider?.onDidChangeMcpServerDefinitions?.(() => {
    changeEvents += 1;
  });
  for (const listener of configChangeListeners) {
    listener({
      affectsConfiguration: (section: string) => section === "other.setting",
    });
  }
  expect(changeEvents).toBe(0);
  for (const listener of configChangeListeners) {
    listener({
      affectsConfiguration: (section: string) =>
        section === "kibi.mcp.serverPath",
    });
  }
  expect(changeEvents).toBe(1);

  disposable?.dispose();
});

test("registerMcpServerProvider: skips gracefully when vscode.lm API is unavailable", () => {
  const disposable = registerMcpServerProvider(output as never, "/repo", {
    ...mockDeps,
    vscodeApi: {},
  });
  expect(disposable).toBeUndefined();
  expect(output.appendLine).toHaveBeenCalledWith(
    expect.stringContaining("unavailable"),
  );
});

test("resolveKibiMcpServerCommand: reads the kibi settings and trims the configured path", () => {
  mockServerPath = "  /custom/kibi-mcp.mjs  ";
  const asked: string[] = [];
  mockExistsSync = mock((targetPath: string) => {
    asked.push(targetPath);
    return targetPath === "/custom/kibi-mcp.mjs";
  });
  expect(resolveKibiMcpServerCommand("/repo", mockDeps)).toEqual({
    command: "node",
    args: ["/custom/kibi-mcp.mjs"],
  });
  expect(workspaceApi.getConfiguration).toHaveBeenCalledWith("kibi");
  expect(asked[0]).toBe("/custom/kibi-mcp.mjs");
});

test("resolveKibiMcpServerCommand: no setting at all, or one naming a missing file, falls through to the local bin", () => {
  const localBin = "/repo/node_modules/.bin/kibi-mcp";
  mockExistsSync = mock((targetPath: string) => targetPath === localBin);
  mockServerPath = undefined as unknown as string;
  expect(
    resolveKibiMcpServerCommand("/repo", { ...mockDeps, platform: "linux" }),
  ).toEqual({ command: localBin, args: [] });
  mockServerPath = "/missing/kibi-mcp";
  expect(
    resolveKibiMcpServerCommand("/repo", { ...mockDeps, platform: "linux" }),
  ).toEqual({ command: localBin, args: [] });
});

test("resolveKibiMcpServerCommand: looks for the .cmd shim first on Windows and never elsewhere", () => {
  const only = (file: string) =>
    mock(
      (targetPath: string) => targetPath === `/repo/node_modules/.bin/${file}`,
    );
  mockExistsSync = only("kibi-mcp.cmd");
  expect(
    resolveKibiMcpServerCommand("/repo", { ...mockDeps, platform: "win32" }),
  ).toEqual({ command: "/repo/node_modules/.bin/kibi-mcp.cmd", args: [] });
  mockExistsSync = only("kibi-mcp");
  expect(
    resolveKibiMcpServerCommand("/repo", { ...mockDeps, platform: "win32" }),
  ).toEqual({ command: "/repo/node_modules/.bin/kibi-mcp", args: [] });
  // Elsewhere the shim is not a candidate: nothing is found.
  mockExistsSync = only("kibi-mcp.cmd");
  expect(
    resolveKibiMcpServerCommand("/repo", { ...mockDeps, platform: "linux" }),
  ).toBeUndefined();
});

test("registerMcpServerProvider: offers no server when none can be resolved", () => {
  mockExistsSync = mock(
    (targetPath: string) => targetPath === "/repo/.kb/manifest.json",
  );
  registerMcpServerProvider(output as never, "/repo", {
    ...mockDeps,
    platform: "linux",
  });
  expect(
    registerMcpProviderCalls[0]?.provider.provideMcpServerDefinitions(),
  ).toStrictEqual([]);
});

test("registerMcpServerProvider: builds the definition with the host's constructor, else a plain one", () => {
  const localBin = "/repo/node_modules/.bin/kibi-mcp";
  mockExistsSync = mock(
    (targetPath: string) =>
      targetPath === "/repo/.kb/manifest.json" || targetPath === localBin,
  );
  const registrations: Array<{
    provider: (typeof registerMcpProviderCalls)[number]["provider"];
  }> = [];
  const register = (
    _id: string,
    provider: (typeof registerMcpProviderCalls)[number]["provider"],
  ) => {
    registrations.push({ provider });
    return { dispose() {} };
  };
  const env = { KIBI_MCP_ATTACH_ROOT: "/repo", KIBI_MCP_HOST: "vscode" };

  registerMcpServerProvider(output as never, "/repo", {
    ...mockDeps,
    platform: "linux",
    vscodeApi: {
      lm: { registerMcpServerDefinitionProvider: register as never },
    },
  });
  const plain = registrations[0]?.provider.provideMcpServerDefinitions();
  expect(plain).toHaveLength(1);
  expect(plain?.[0]).toMatchObject({
    label: "Kibi",
    command: localBin,
    args: [],
    env,
  });
  expect(plain?.[0]?.cwd?.fsPath).toBe("/repo");
  expect(plain?.[0]?.constructor).toBe(Object);

  class Host {
    cwd?: { fsPath: string };
    constructor(
      public label: string,
      public command: string,
      public args: string[],
      public env: Record<string, string>,
    ) {}
  }
  registerMcpServerProvider(output as never, "/repo", {
    ...mockDeps,
    platform: "linux",
    vscodeApi: {
      lm: { registerMcpServerDefinitionProvider: register as never },
      McpStdioServerDefinition: Host as never,
    },
  });
  const built = registrations[1]?.provider.provideMcpServerDefinitions();
  expect(built?.[0]).toBeInstanceOf(Host);
  expect(built?.[0]).toMatchObject({
    label: "Kibi",
    command: localBin,
    args: [],
    env,
  });
  expect(built?.[0]?.cwd?.fsPath).toBe("/repo");
});

test("registerMcpServerProvider: disposing it releases the registration, the setting listener and the emitter", () => {
  mockExistsSync = mock(() => false);
  const released: string[] = [];
  const registration = { dispose: () => released.push("registration") };
  registerMcpServerDefinitionProviderMock.mockImplementationOnce(
    (id, provider) => {
      registerMcpProviderCalls.push({ id, provider });
      return registration;
    },
  );
  workspaceApi.onDidChangeConfiguration.mockImplementationOnce(((
    listener: (event: {
      affectsConfiguration: (section: string) => boolean;
    }) => void,
  ) => {
    configChangeListeners.push(listener);
    return { dispose: () => released.push("listener") };
  }) as never);
  const disposable = registerMcpServerProvider(output as never, "/repo", {
    ...mockDeps,
  });
  let fired = 0;
  registerMcpProviderCalls[0]?.provider.onDidChangeMcpServerDefinitions?.(
    () => {
      fired += 1;
    },
  );
  disposable?.dispose();
  expect(released).toStrictEqual(["registration", "listener"]);
  // The emitter dropped its listeners.
  for (const listener of configChangeListeners)
    listener({ affectsConfiguration: () => true });
  expect(fired).toBe(0);
});

test("registerMcpServerProvider: a settings listener that returns no handle is disposed without one", () => {
  workspaceApi.onDidChangeConfiguration.mockImplementationOnce(
    (() => undefined) as never,
  );
  const disposable = registerMcpServerProvider(output as never, "/repo", {
    ...mockDeps,
  });
  expect(disposable).toBeDefined();
  expect(() => disposable?.dispose()).not.toThrow();
});
