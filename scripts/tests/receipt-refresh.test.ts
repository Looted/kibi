import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  classifyChanges,
  commitIdentity,
  hasOpenRefreshPullRequest,
  ineligibility,
  main,
  parsePorcelainPaths,
  pullRequestBody,
} from "../receipt-refresh.ts";

type Run = Parameters<typeof main>[2] & {};

const dirs: string[] = [];
const restores: Array<() => void> = [];
afterEach(() => {
  for (const restore of restores.splice(0)) restore();
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "kibi-receipt-refresh-"));
  dirs.push(dir);
  return dir;
}

function capture(): { out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const stdout = spyOn(process.stdout, "write").mockImplementation(((
    chunk: string | Uint8Array,
  ) => {
    out.push(String(chunk));
    return true;
  }) as never);
  const stderr = spyOn(process.stderr, "write").mockImplementation(((
    chunk: string | Uint8Array,
  ) => {
    err.push(String(chunk));
    return true;
  }) as never);
  restores.push(
    () => stdout.mockRestore(),
    () => stderr.mockRestore(),
  );
  return { out, err };
}

describe("hasOpenRefreshPullRequest", () => {
  const pull = (ref: unknown) => ({ head: { ref } });

  test("is true when any open pull request comes from a refresh branch", () => {
    expect(
      hasOpenRefreshPullRequest([
        pull("feature/x"),
        pull("receipt-refresh/123"),
      ]),
    ).toBe(true);
  });

  test("is false for other branches, a look-alike prefix and malformed data", () => {
    expect(hasOpenRefreshPullRequest([])).toBe(false);
    expect(
      hasOpenRefreshPullRequest([
        pull("feature/receipt-refresh/1"),
        pull("receipt-refresh"),
        pull(7),
        { head: null },
        { head: "receipt-refresh/1" },
        null,
        "receipt-refresh/1",
      ]),
    ).toBe(false);
    expect(hasOpenRefreshPullRequest({ head: pull("receipt-refresh/1") })).toBe(
      false,
    );
    expect(hasOpenRefreshPullRequest(undefined)).toBe(false);
  });
});

describe("parsePorcelainPaths", () => {
  test("reads modified and untracked paths, sorted, skipping the status columns", () => {
    expect(
      parsePorcelainPaths(
        " M .kb/tests/TEST-b.md\0?? .kb/tests/TEST-a.md\0M  .kb/symbols.yaml\0",
      ),
    ).toStrictEqual([
      ".kb/symbols.yaml",
      ".kb/tests/TEST-a.md",
      ".kb/tests/TEST-b.md",
    ]);
  });

  test("keeps a rename's new path and drops its source entry", () => {
    expect(
      parsePorcelainPaths("R  .kb/tests/new.md\0.kb/tests/old.md\0"),
    ).toStrictEqual([".kb/tests/new.md"]);
    expect(
      parsePorcelainPaths("C  .kb/tests/copy.md\0.kb/tests/src.md\0"),
    ).toStrictEqual([".kb/tests/copy.md"]);
  });

  test("reads nothing from empty output", () => {
    expect(parsePorcelainPaths("")).toStrictEqual([]);
  });
});

describe("classifyChanges", () => {
  test("separates test receipt files from everything else", () => {
    expect(
      classifyChanges([
        ".kb/tests/TEST-a.md",
        ".kb/tests/nested/TEST-b.md",
        ".kb/tests/TEST-c.yaml",
        ".kb/requirements/REQ-a.md",
        ".kb/symbols.yaml",
      ]),
    ).toStrictEqual({
      files: [".kb/tests/TEST-a.md"],
      testIds: ["TEST-a"],
      unexpected: [
        ".kb/tests/nested/TEST-b.md",
        ".kb/tests/TEST-c.yaml",
        ".kb/requirements/REQ-a.md",
        ".kb/symbols.yaml",
      ],
    });
  });

  test("finds nothing in no changes", () => {
    expect(classifyChanges([])).toStrictEqual({
      files: [],
      testIds: [],
      unexpected: [],
    });
  });
});

describe("pullRequestBody", () => {
  test("lists the refreshed tests and links the run", () => {
    const body = pullRequestBody(
      ["TEST-a", "TEST-b"],
      "https://github.com/o/r/actions/runs/9",
    );
    expect(body).toContain("Refreshed tests (2):");
    expect(body).toContain("- TEST-a\n- TEST-b\n");
    expect(body).toContain("Run: https://github.com/o/r/actions/runs/9");
    expect(body).toContain("--expiring-within 48");
    expect(body.endsWith("\n")).toBe(true);
  });

  test("omits the run line when there is no run", () => {
    expect(pullRequestBody(["TEST-a"])).not.toContain("Run:");
  });
});

describe("commitIdentity", () => {
  test("uses the display name and the noreply address of the token's owner", () => {
    expect(
      commitIdentity({ login: "octo", id: 42, name: " Octo Cat " }),
    ).toStrictEqual({
      name: "Octo Cat",
      email: "42+octo@users.noreply.github.com",
    });
  });

  test("falls back to the login without a display name", () => {
    for (const name of [null, "", "  ", undefined, 5])
      expect(commitIdentity({ login: "octo", id: 42, name }).name).toBe("octo");
  });

  test("refuses a response without a login or a numeric id", () => {
    for (const bad of [
      null,
      [],
      {},
      { login: "", id: 1 },
      { login: "octo" },
      { login: "octo", id: "1" },
      { id: 1 },
    ])
      expect(() => commitIdentity(bad)).toThrow(
        "gh api user did not return a login and a numeric id",
      );
  });
});

describe("main", () => {
  function recorder(
    answer: (command: string, args: readonly string[]) => string,
  ) {
    const calls: Array<[string, readonly string[]]> = [];
    const exec: Run = async (command, args) => {
      calls.push([command, args]);
      return answer(command, args);
    };
    return { calls, exec };
  }

  function env(extra: Record<string, string> = {}) {
    const dir = tempDir();
    const output = path.join(dir, "output");
    writeFileSync(output, "");
    return {
      dir,
      output,
      env: {
        GH_TOKEN: "token",
        GH_REPO: "o/r",
        GITHUB_OUTPUT: output,
        RUNNER_TEMP: dir,
        ...extra,
      } as NodeJS.ProcessEnv,
    };
  }

  describe("pending", () => {
    test("reports an open refresh pull request, across pages", async () => {
      const io = capture();
      const { env: e, output } = env();
      const { calls, exec } = recorder(() =>
        JSON.stringify([
          [{ head: { ref: "feature/a" } }],
          [{ head: { ref: "receipt-refresh/7" } }],
        ]),
      );
      expect(await main(["pending"], e, exec)).toBe(0);
      expect(readFileSync(output, "utf8")).toBe("exists=true\n");
      expect(calls).toStrictEqual([
        [
          "gh",
          [
            "api",
            "--paginate",
            "--slurp",
            "repos/o/r/pulls?state=open&base=develop&per_page=100",
          ],
        ],
      ]);
      expect(io.out.join("")).toContain("already exists");
    });

    test("reports none, for the configured base, and accepts an unpaged list", async () => {
      const io = capture();
      const { env: e, output } = env({ BASE: "main" });
      const { calls, exec } = recorder(() =>
        JSON.stringify([{ head: { ref: "feature/a" } }]),
      );
      expect(await main(["pending"], e, exec)).toBe(0);
      expect(readFileSync(output, "utf8")).toBe("exists=false\n");
      expect(calls[0]?.[1][3]).toContain("base=main");
      expect(io.out.join("")).toContain(
        "no open receipt-refresh/ pull request",
      );
    });

    test("treats a response that is not a list as none", async () => {
      capture();
      const { env: e, output } = env();
      expect(await main(["pending"], e, recorder(() => "{}").exec)).toBe(0);
      expect(readFileSync(output, "utf8")).toBe("exists=false\n");
    });

    test("fails when the token secret is empty or the repository is unset", async () => {
      const io = capture();
      const noToken = env({ GH_TOKEN: "" });
      expect(
        await main(["pending"], noToken.env, recorder(() => "[]").exec),
      ).toBe(1);
      expect(io.err.join("")).toContain("KIBI_MERGE_TOKEN secret is not set");
      const noRepo = env();
      noRepo.env.GH_REPO = undefined;
      expect(
        await main(["pending"], noRepo.env, recorder(() => "[]").exec),
      ).toBe(1);
      expect(io.err.join("")).toContain("GH_REPO is not set");
    });

    test("fails when gh fails, and works without GITHUB_OUTPUT", async () => {
      const io = capture();
      const { env: e } = env();
      const failing: Run = async () => {
        throw new Error("gh: HTTP 401");
      };
      expect(await main(["pending"], e, failing)).toBe(1);
      expect(io.err.join("")).toContain("gh: HTTP 401");
      e.GITHUB_OUTPUT = undefined;
      expect(await main(["pending"], e, recorder(() => "[]").exec)).toBe(0);
    });
  });

  describe("identity", () => {
    test("sets git's identity from the token's owner", async () => {
      const io = capture();
      const { calls, exec } = recorder((command) =>
        command === "gh" ? JSON.stringify({ login: "octo", id: 42 }) : "",
      );
      expect(await main(["identity"], {}, exec)).toBe(0);
      expect(calls).toStrictEqual([
        ["gh", ["api", "user"]],
        ["git", ["config", "user.name", "octo"]],
        ["git", ["config", "user.email", "42+octo@users.noreply.github.com"]],
      ]);
      expect(io.out.join("")).toContain(
        "committing as octo <42+octo@users.noreply.github.com>",
      );
    });

    test("sets it in the named checkout", async () => {
      capture();
      const { calls, exec } = recorder((command) =>
        command === "gh" ? JSON.stringify({ login: "octo", id: 42 }) : "",
      );
      expect(await main(["identity", "pr"], {}, exec)).toBe(0);
      expect(calls.slice(1).map(([, args]) => args.slice(0, 4))).toStrictEqual([
        ["-C", "pr", "config", "user.name"],
        ["-C", "pr", "config", "user.email"],
      ]);
    });

    test("sets nothing when the response has no login", async () => {
      capture();
      const { calls, exec } = recorder(() => "{}");
      expect(await main(["identity"], {}, exec)).toBe(1);
      expect(calls).toHaveLength(1);
    });
  });

  describe("collect", () => {
    const statusArgs = [
      "status",
      "--porcelain=v1",
      "-z",
      "--untracked-files=all",
      "--",
      ".kb",
    ];

    test("writes the receipt files, the body and the output for changed receipts", async () => {
      capture();
      const {
        dir,
        env: e,
        output,
      } = env({
        GITHUB_SERVER_URL: "https://github.com",
        GITHUB_REPOSITORY: "o/r",
        GITHUB_RUN_ID: "9",
      });
      const { calls, exec } = recorder(
        () => " M .kb/tests/TEST-b.md\0 M .kb/tests/TEST-a.md\0",
      );
      expect(await main(["collect"], e, exec)).toBe(0);
      expect(calls).toStrictEqual([["git", statusArgs]]);
      expect(readFileSync(output, "utf8")).toBe("changed=true\n");
      expect(
        readFileSync(path.join(dir, "receipt-refresh", "files.txt"), "utf8"),
      ).toBe(".kb/tests/TEST-a.md\n.kb/tests/TEST-b.md\n");
      const body = readFileSync(
        path.join(dir, "receipt-refresh", "body.md"),
        "utf8",
      );
      expect(body).toContain("- TEST-a\n- TEST-b\n");
      expect(body).toContain("https://github.com/o/r/actions/runs/9");
    });

    test("writes a body without a run link outside Actions", async () => {
      capture();
      const { dir, env: e } = env();
      await main(
        ["collect"],
        e,
        recorder(() => " M .kb/tests/TEST-a.md\0").exec,
      );
      expect(
        readFileSync(path.join(dir, "receipt-refresh", "body.md"), "utf8"),
      ).not.toContain("Run:");
    });

    test("reports no change and writes no files", async () => {
      const io = capture();
      const { env: e, output } = env();
      expect(await main(["collect"], e, recorder(() => "").exec)).toBe(0);
      expect(readFileSync(output, "utf8")).toBe("changed=false\n");
      expect(io.out.join("")).toContain("nothing to propose");
    });

    test("refuses a change that is not a receipt, naming it", async () => {
      const io = capture();
      const { env: e, output } = env();
      const status = " M .kb/tests/TEST-a.md\0 M .kb/symbols.yaml\0";
      expect(await main(["collect"], e, recorder(() => status).exec)).toBe(1);
      expect(io.err.join("")).toContain(".kb/symbols.yaml");
      expect(readFileSync(output, "utf8")).toBe("");
    });

    test("fails without RUNNER_TEMP", async () => {
      const io = capture();
      const { env: e } = env();
      e.RUNNER_TEMP = undefined;
      expect(
        await main(
          ["collect"],
          e,
          recorder(() => " M .kb/tests/TEST-a.md\0").exec,
        ),
      ).toBe(1);
      expect(io.err.join("")).toContain("RUNNER_TEMP is not set");
    });
  });

  describe("eligible", () => {
    const sha = "a".repeat(40);
    const pr = (extra: Record<string, unknown> = {}) => ({
      state: "open",
      head: { sha, repo: { full_name: "o/r" } },
      labels: [{ name: "train" }],
      ...extra,
    });

    test("only an open, labelled pull request of this repository at that head", () => {
      expect(ineligibility(pr(), "o/r", sha)).toBeNull();
      for (const [pull, why] of [
        [pr({ state: "closed" }), "it is not open"],
        [null, "it is not open"],
        [
          pr({ head: { sha, repo: { full_name: "x/r" } } }),
          "it comes from another repository",
        ],
        [pr({ head: { sha, repo: null } }), "it comes from another repository"],
        [pr({ head: null }), "it comes from another repository"],
        [
          pr({ labels: [{ name: "other" }] }),
          "it does not carry the train label",
        ],
        [pr({ labels: undefined }), "it does not carry the train label"],
        [
          pr({ head: { sha: "b".repeat(40), repo: { full_name: "o/r" } } }),
          "its head is not the one to re-prove",
        ],
      ] as const)
        expect(ineligibility(pull, "o/r", sha)).toBe(why);
    });

    test("writes the verdict, asking GitHub only for well-formed inputs", async () => {
      const io = capture();
      const { env: e, output } = env({ PULL: "7", HEAD_SHA: sha });
      const { calls, exec } = recorder(() => JSON.stringify(pr()));
      expect(await main(["eligible"], e, exec)).toBe(0);
      expect(calls).toStrictEqual([["gh", ["api", "repos/o/r/pulls/7"]]]);
      expect(readFileSync(output, "utf8")).toBe("eligible=true\n");
      for (const [PULL, HEAD_SHA] of [
        ["7/../8", sha],
        ["", sha],
        [undefined, sha],
        ["7", "main"],
        ["7", sha.slice(1)],
        ["7", undefined],
      ]) {
        const bad = env();
        bad.env.PULL = PULL;
        bad.env.HEAD_SHA = HEAD_SHA;
        const none = recorder(() => "");
        expect(await main(["eligible"], bad.env, none.exec)).toBe(0);
        expect(none.calls).toStrictEqual([]);
        expect(readFileSync(bad.output, "utf8")).toBe("eligible=false\n");
      }
      expect(io.out.join("")).toContain("nothing to do: `head` is not");
    });
  });

  describe("apply", () => {
    const doc = (receipt: string, title = "T") =>
      `---\ntitle: ${title}\nproof_receipts:\n  - receipt_id: ${receipt}\n---\n`;

    function tree(files: Record<string, string>): string {
      const dir = tempDir();
      for (const [file, content] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        writeFileSync(path.join(dir, file), content);
      }
      return dir;
    }

    const read = (dir: string, file: string) =>
      readFileSync(path.join(dir, file), "utf8");
    const run = (from: string, to: string) =>
      main(["apply", from, to], {}, recorder(() => "").exec);

    test("copies refreshed receipts over the checkout", async () => {
      const io = capture();
      const from = tree({
        ".kb/tests/TEST-a.md": doc("new-a"),
        ".kb/tests/TEST-b.md": doc("new-b"),
      });
      const to = tree({
        ".kb/tests/TEST-a.md": doc("old-a"),
        ".kb/tests/TEST-b.md": doc("old-b"),
      });
      expect(await run(from, to)).toBe(0);
      expect(read(to, ".kb/tests/TEST-a.md")).toBe(doc("new-a"));
      expect(read(to, ".kb/tests/TEST-b.md")).toBe(doc("new-b"));
      expect(io.out.join("")).toContain("2 receipt file(s) applied");
    });

    test("copies nothing when any file is not a receipt refresh of the checkout", async () => {
      const io = capture();
      const good = { ".kb/tests/TEST-a.md": doc("new") };
      const to = tree({
        ".kb/tests/TEST-a.md": doc("old"),
        ".kb/tests/TEST-z.md": doc("old"),
      });
      const outside = tree({ "victim.md": doc("old") });
      symlinkSync(
        path.join(outside, "victim.md"),
        path.join(to, ".kb", "tests", "TEST-link.md"),
      );
      for (const [files, message] of [
        [{ "scripts/x.ts": "x" }, "scripts/x.ts is not a test's receipt file"],
        [
          { ".kb/tests/nested/TEST-a.md": doc("new") },
          "nested/TEST-a.md is not a test's receipt file",
        ],
        [
          { ".kb/tests/TEST-new.md": doc("new") },
          "TEST-new.md is not a file of the checkout",
        ],
        [
          { ".kb/tests/TEST-link.md": doc("new") },
          "TEST-link.md is not a file of the checkout",
        ],
        [
          { ".kb/tests/TEST-z.md": doc("new", "Changed") },
          "TEST-z.md changes more than its proof receipts",
        ],
      ] as const) {
        expect(await run(tree({ ...good, ...files }), to)).toBe(1);
        expect(io.err.join("")).toContain(message);
      }
      // A link in the downloaded files is not followed either.
      const linked = tree({});
      mkdirSync(path.join(linked, ".kb", "tests"), { recursive: true });
      symlinkSync(
        path.join(outside, "victim.md"),
        path.join(linked, ".kb", "tests", "TEST-a.md"),
      );
      expect(await run(linked, to)).toBe(1);
      expect(read(to, ".kb/tests/TEST-a.md")).toBe(doc("old"));
      expect(read(outside, "victim.md")).toBe(doc("old"));
    });

    test("needs both directories", async () => {
      const io = capture();
      expect(await main(["apply", "x"], {}, recorder(() => "").exec)).toBe(1);
      expect(await main(["apply"], {}, recorder(() => "").exec)).toBe(1);
      expect(io.err.join("")).toContain("apply needs <from> and <to>");
    });
  });

  test("prints usage for an unknown command", async () => {
    const io = capture();
    expect(await main(["nope"], {}, recorder(() => "").exec)).toBe(2);
    expect(await main([], {}, recorder(() => "").exec)).toBe(2);
    expect(io.err.join("")).toContain("usage: receipt-refresh.ts");
  });

  test("runs real commands by default", async () => {
    const io = capture();
    const { dir, env: e } = env();
    execFileSync("git", ["init", "--quiet", dir]);
    const cwd = process.cwd();
    process.chdir(dir);
    restores.push(() => process.chdir(cwd));
    expect(await main(["collect"], e)).toBe(0);
    expect(io.out.join("")).toContain("nothing to propose");
  });
});
