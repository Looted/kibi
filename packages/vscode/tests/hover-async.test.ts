import { describe, expect, mock, spyOn, test } from "bun:test";
import * as childProcess from "node:child_process";
import * as os from "node:os";
import type { KibiExec } from "../src/kibiCli";
import { getVscodeMockModule, resetVscodeMock } from "./shared/vscode-mock";

mock.module("vscode", () => getVscodeMockModule());
resetVscodeMock();

const { execKibi } = await import("../src/kibiCli");
const { KibiHoverProvider } = await import("../src/hoverProvider");

type Signal = AbortSignal | undefined;

/** A command that only ends when its signal aborts. */
const hang = (signal: Signal) =>
  new Promise<string>((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });

const relationships = (ids: string[]) =>
  JSON.stringify(
    ids.map((id) => ({ type: "implements", from: "SYM-a", to: id })),
  );

function hoverWith(
  exec: KibiExec,
  budgetMs?: number,
  onSymbol: (symbol: object) => void = () => {},
) {
  const cache = new Map<string, unknown>();
  const provider = new KibiHoverProvider(
    "/ws",
    {
      byFile: new Map([
        ["/f.ts", [{ id: "SYM-a", title: "a", sourceLine: 1 }]],
      ]),
    } as never,
    {
      get: (key: string) => cache.get(key),
      set: (key: string, value: unknown) => cache.set(key, value),
    } as never,
    {
      execCli: exec,
      buildMarkdown: (symbol, entities) => {
        onSymbol(symbol);
        return entities.map((entity) => entity.id).join(" ");
      },
      ...(budgetMs === undefined ? {} : { budgetMs }),
    },
  );
  const internals = provider as unknown as {
    entityDetailsCache: Map<string, unknown>;
  };
  const hover = async (token: object = { isCancellationRequested: false }) =>
    (await provider.provideHover(
      { uri: { fsPath: "/f.ts" } } as never,
      { line: 0, character: 0 } as never,
      token as never,
    )) as unknown as { contents: { value: string } } | null;
  return {
    hover,
    provider,
    cache,
    entityCache: internals.entityDetailsCache,
  };
}

function cancellable() {
  let listener = () => {};
  let disposed = 0;
  const token = {
    isCancellationRequested: false,
    onCancellationRequested: (stop: () => void) => {
      listener = stop;
      return { dispose: () => disposed++ };
    },
  };
  const cancel = () => {
    token.isCancellationRequested = true;
    listener();
  };
  return { token, cancel, disposed: () => disposed };
}

describe("a hover does not hold the extension host", () => {
  test("cancelling ends the running query and tries nothing further", async () => {
    const signals: Signal[] = [];
    const { hover, cache } = hoverWith(async (_file, _args, options) => {
      signals.push(options.signal);
      return hang(options.signal);
    });
    const { token, cancel, disposed } = cancellable();

    const pending = hover(token);
    cancel();

    expect(await pending).toBeNull();
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(true);
    expect(cache.size).toBe(0);
    expect(disposed()).toBe(1);
  });

  test("the budget ends a relationship query and nothing is cached", async () => {
    let calls = 0;
    const { hover, cache } = hoverWith(async (_file, _args, options) => {
      calls++;
      return hang(options.signal);
    }, 20);

    expect(await hover()).toBeNull();
    expect(calls).toBe(1);
    expect(cache.size).toBe(0);
  });

  test("past the budget the hover shows the entities that arrived", async () => {
    const asked: string[] = [];
    const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `REQ-${n}`);
    const { hover, entityCache } = hoverWith(async (_file, args, options) => {
      if (args.includes("--relationships")) return relationships(ids);
      const id = args[args.indexOf("--id") + 1] as string;
      asked.push(id);
      return id === "REQ-1" ? "{}" : hang(options.signal);
    }, 30);
    const lookups = spyOn(entityCache, "get");

    expect((await hover())?.contents.value).toBe("REQ-1");
    // Not even the cache is read for a batch past the budget.
    expect(lookups).toHaveBeenCalledTimes(4);
    // SYM-a and three requirements make the first batch; no later one starts.
    expect(asked).toEqual(["SYM-a", "REQ-1", "REQ-2", "REQ-3"]);
    expect([...entityCache.keys()]).toEqual(["entity:REQ-1"]);
  });

  test("a hover cancelled while links load asks for no details", async () => {
    const { token, cancel } = cancellable();
    const { hover, provider } = hoverWith(async () => {
      cancel();
      return relationships(["REQ-1"]);
    });
    const details = spyOn(
      provider as unknown as { fetchEntityDetails(): Promise<unknown> },
      "fetchEntityDetails",
    );

    expect(await hover(token)).toBeNull();
    expect(details).not.toHaveBeenCalled();
  });

  test("a full last batch is not followed by an empty one", async () => {
    const { provider } = hoverWith(async () => "{}");
    let checks = 0;
    const token = {
      get isCancellationRequested() {
        checks++;
        return false;
      },
    };

    await (
      provider as unknown as {
        fetchEntityDetails(
          links: object[],
          token: object,
          signal: AbortSignal,
        ): Promise<unknown>;
      }
    ).fetchEntityDetails(
      [
        { from: "REQ-1", to: "REQ-2" },
        { from: "REQ-3", to: "REQ-4" },
      ],
      token,
      new AbortController().signal,
    );

    // Cancellation is checked once before each batch of four.
    expect(checks).toBe(1);
  });

  test("an entity the CLI does not know is asked for only once", async () => {
    let asked = 0;
    const { hover } = hoverWith(async (_file, args) => {
      if (args.includes("--relationships")) return relationships(["REQ-1"]);
      asked++;
      return "[]";
    });

    await hover();
    await hover();

    // SYM-a and REQ-1, each cached as unknown.
    expect(asked).toBe(2);
  });

  test("the symbol under the cursor heads the hover", async () => {
    const headed: object[] = [];
    const { hover } = hoverWith(
      async (_file, args) =>
        args.includes("--relationships") ? relationships(["REQ-1"]) : "{}",
      undefined,
      (symbol) => headed.push(symbol),
    );

    await hover();

    expect(headed).toEqual([{ id: "SYM-a", title: "a", file: "", line: 1 }]);
  });

  test("details are queried four at a time and listed in order", async () => {
    let running = 0;
    let most = 0;
    const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `REQ-${n}`);
    const { hover } = hoverWith(async (_file, args) => {
      if (args.includes("--relationships")) return relationships(ids);
      most = Math.max(most, ++running);
      await Bun.sleep(2);
      running--;
      return "{}";
    });

    expect((await hover())?.contents.value).toBe(["SYM-a", ...ids].join(" "));
    expect(most).toBe(4);
  });

  test("a finished hover leaves no timer to abort its queries", async () => {
    let signal: Signal;
    const { hover } = hoverWith(async (_file, _args, options) => {
      signal = options.signal;
      return "[]";
    }, 10);

    expect(await hover()).toBeNull();
    await Bun.sleep(30);

    expect(signal?.aborted).toBe(false);
  });

  test("a symbol whose queries fail is cached as unlinked", async () => {
    let calls = 0;
    const { hover, cache } = hoverWith(async () => {
      calls++;
      throw new Error("unavailable");
    });

    expect(await hover()).toBeNull();
    expect(await hover()).toBeNull();
    expect(calls).toBe(2);
    expect(cache.size).toBe(1);
  });
});

describe("entity details", () => {
  const details = async (id: string, output: unknown) => {
    const asked: string[][] = [];
    const provider = new KibiHoverProvider("/ws", null, {} as never, {
      execCli: async (_file, args) => {
        asked.push(args);
        return JSON.stringify(output);
      },
    });
    const result = await (
      provider as unknown as {
        queryEntityViaCli(id: string, signal: AbortSignal): Promise<unknown>;
      }
    ).queryEntityViaCli(id, new AbortController().signal);
    return { result, asked };
  };

  test.each([
    ["REQ", "req"],
    ["SCEN", "scenario"],
    ["TEST", "test"],
    ["ADR", "adr"],
    ["FLAG", "flag"],
    ["EVENT", "event"],
    ["SYM", "symbol"],
  ])("a %s- id is queried as a %s", async (prefix, type) => {
    const id = `${prefix}-a`;
    const { result, asked } = await details(id, {});

    expect(asked).toEqual([["query", type, "--id", id, "--format", "json"]]);
    expect(result).toEqual({
      id,
      type,
      title: "",
      status: "unknown",
      tags: [],
    });
  });

  test.each(["FACT-a", "REQ", "REQa", "xREQ-a", "req-a", "a"])(
    "%p names no known type and is not queried",
    async (id) => {
      expect(await details(id, {})).toEqual({ result: null, asked: [] });
    },
  );

  test("what the CLI prints wins over the fallbacks", async () => {
    const entity = { id: "REQ-b", title: "T", status: "open", tags: ["x"] };

    for (const output of [entity, [entity, { id: "REQ-c" }]]) {
      expect((await details("REQ-a", output)).result).toEqual({
        ...entity,
        type: "req",
      });
    }
  });

  test("tags that are not a list are dropped", async () => {
    expect((await details("REQ-a", { tags: "x" })).result).toMatchObject({
      tags: [],
    });
  });

  test("an empty answer is no entity", async () => {
    expect((await details("REQ-a", [])).result).toBeNull();
    expect((await details("REQ-a", null)).result).toBeNull();
  });
});

describe("execKibi", () => {
  const options = { cwd: os.tmpdir(), encoding: "utf8" as const };
  const node = (script: string, signal?: AbortSignal) =>
    execKibi(process.execPath, ["-e", script], { ...options, signal });

  test("resolves to stdout of a command that reads stdin to its end", async () => {
    expect(
      await node(
        "process.stdin.on('end', () => process.stdout.write('done')).resume()",
      ),
    ).toBe("done");
  });

  test("rejects a command that fails or cannot start", async () => {
    await expect(node("process.exit(1)")).rejects.toThrow();
    await expect(
      execKibi("kibi-no-such-command", [], options),
    ).rejects.toThrow();
  });

  test("resolves when the process was given no stdin pipe", async () => {
    const spawned = spyOn(childProcess, "execFile").mockImplementation(((
      ...call: unknown[]
    ) => {
      const done = call[3] as (error: null, stdout: string) => void;
      queueMicrotask(() => done(null, "done"));
      return { stdin: null };
    }) as never);

    try {
      expect(await execKibi("kibi", [], options)).toBe("done");
    } finally {
      spawned.mockRestore();
    }
  });

  test("an abort ends a running command", async () => {
    const abort = new AbortController();
    const pending = node("setTimeout(() => {}, 60000)", abort.signal);
    setTimeout(() => abort.abort(), 20);

    await expect(pending).rejects.toThrow();
  });
});
