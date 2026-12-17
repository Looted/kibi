import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import {
  adoptUpsertOnlySymbolManifest,
  findUntrackedDocumentMatches,
  untrackedAuthoredSourceReasons,
} from "../../../src/commands/sync/untracked-targets.js";
import {
  createGitWorkspace,
  createTempDir,
  git,
  removeTempDir,
} from "../../helpers/in-process-workspace";

const tempDirs: string[] = [];

afterEach(() => {
  for (const directory of tempDirs.splice(0)) removeTempDir(directory);
});

function depsWith(
  overrides: Partial<{
    execFileSync: (file: string, args: readonly string[]) => string;
    existsSync: (path: string) => boolean;
    readFileSync: (path: string) => string;
  }>,
) {
  const files = new Map<string, string>([
    [
      "/ws/.kb/tests/test-untracked.md",
      "---\nid: TEST-UNTRACKED\ntitle: Untracked test\n---\n\nbody\n",
    ],
    [
      "/ws/.kb/requirements/REQ-OTHER.md",
      "---\nid: REQ-OTHER\ntitle: Other\n---\n\nbody\n",
    ],
  ]);
  return {
    execFileSync:
      overrides.execFileSync ??
      (() =>
        [
          "/ws/.kb/tests/test-untracked.md",
          "/ws/.kb/requirements/REQ-OTHER.md",
        ].join("\0")),
    existsSync: overrides.existsSync ?? ((file: string) => files.has(file)),
    readFileSync:
      overrides.readFileSync ??
      ((file: string) => {
        const content = files.get(file);
        if (content === undefined) throw new Error("missing file");
        return content;
      }),
  };
}

describe("findUntrackedDocumentMatches", () => {
  test("matches missing ids to untracked .kb documents by frontmatter id", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({}),
    });
    expect(matches.get("TEST-UNTRACKED")).toBe(".kb/tests/test-untracked.md");
  });

  test("returns no match for ids that are not on disk untracked", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-ABSENT"], {
      ...depsWith({}),
    });
    expect(matches.size).toBe(0);
  });

  test("normalizes windows separators in reported paths", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        execFileSync: () => "\\ws\\.kb\\tests\\test-untracked.md",
        existsSync: () => true,
        readFileSync: () =>
          "---\nid: TEST-UNTRACKED\ntitle: Untracked test\n---\nbody\n",
      }),
    });
    expect(matches.get("TEST-UNTRACKED")).toBe(".kb/tests/test-untracked.md");
  });

  test("survives git failures and returns no matches", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        execFileSync: () => {
          throw new Error("git not found");
        },
      }),
    });
    expect(matches.size).toBe(0);
  });

  test("survives unreadable documents", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: () => {
          throw new Error("EACCES");
        },
      }),
    });
    expect(matches.size).toBe(0);
  });

  test("ignores non-markdown untracked files", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        execFileSync: () => "/ws/.kb/tests/test-untracked.yaml",
      }),
    });
    expect(matches.size).toBe(0);
  });

  test("returns no matches when the missing list is empty", () => {
    const matches = findUntrackedDocumentMatches("/ws", [], depsWith({}));
    expect(matches.size).toBe(0);
  });

  test("requires the id inside frontmatter", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: () => "body with id: TEST-UNTRACKED but no frontmatter\n",
      }),
    });
    expect(matches.size).toBe(0);
  });
});

describe("findUntrackedDocumentMatches frontmatter id parsing", () => {
  test("accepts a double-quoted frontmatter id", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: () => '---\nid: "TEST-UNTRACKED"\ntitle: t\n---\n',
      }),
    });
    expect(matches.get("TEST-UNTRACKED")).toBe(".kb/tests/test-untracked.md");
  });

  test("accepts a single-quoted frontmatter id", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: () => "---\nid: 'TEST-UNTRACKED'\ntitle: t\n---\n",
      }),
    });
    expect(matches.get("TEST-UNTRACKED")).toBe(".kb/tests/test-untracked.md");
  });

  test("ignores an id that appears after the frontmatter closes", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: () => "---\ntitle: t\n---\nid: TEST-UNTRACKED\n",
      }),
    });
    expect(matches.size).toBe(0);
  });

  test("ignores an empty id value", () => {
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: () => "---\nid:\ntitle: t\n---\n",
      }),
    });
    expect(matches.size).toBe(0);
  });

  test("gives up when no id appears within the scanned frontmatter window", () => {
    const filler = `${"filler: value\n".repeat(100)}`;
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: () => `---\n${filler}id: TEST-UNTRACKED\n`,
      }),
    });
    expect(matches.size).toBe(0);
  });

  test("stops scanning additional files once every missing id matched", () => {
    const reads: string[] = [];
    const matches = findUntrackedDocumentMatches("/ws", ["TEST-UNTRACKED"], {
      ...depsWith({
        readFileSync: (file: string) => {
          reads.push(file);
          const files = new Map<string, string>([
            [
              "/ws/.kb/tests/test-untracked.md",
              "---\nid: TEST-UNTRACKED\ntitle: t\n---\n",
            ],
            [
              "/ws/.kb/requirements/REQ-OTHER.md",
              "---\nid: REQ-OTHER\ntitle: t\n---\n",
            ],
          ]);
          const content = files.get(file);
          if (content === undefined) throw new Error("missing file");
          return content;
        },
      }),
    });
    expect(matches.get("TEST-UNTRACKED")).toBe(".kb/tests/test-untracked.md");
    // The untracked listing order puts the matching document first, so the
    // second candidate is never opened once every missing id has matched.
    expect(reads).toEqual(["/ws/.kb/tests/test-untracked.md"]);
  });
});

describe("findUntrackedDocumentMatches against a real git workspace", () => {
  test("matches unstaged .kb documents and reports workspace-relative paths", () => {
    const workspace = createGitWorkspace();
    tempDirs.push(workspace);
    const docDir = path.join(workspace, ".kb", "requirements");
    mkdirSync(docDir, { recursive: true });
    writeFileSync(
      path.join(docDir, "REQ-REAL.md"),
      "---\nid: REQ-REAL\ntitle: Real\n---\n\nbody\n",
      "utf8",
    );

    const matches = findUntrackedDocumentMatches(workspace, ["REQ-REAL"]);
    expect(matches.get("REQ-REAL")).toBe(".kb/requirements/REQ-REAL.md");
  });

  test("ignores documents once they are staged", () => {
    const workspace = createGitWorkspace();
    tempDirs.push(workspace);
    const docDir = path.join(workspace, ".kb", "requirements");
    mkdirSync(docDir, { recursive: true });
    writeFileSync(
      path.join(docDir, "REQ-STAGED.md"),
      "---\nid: REQ-STAGED\ntitle: Staged\n---\n\nbody\n",
      "utf8",
    );
    git(workspace, "add .kb/requirements/REQ-STAGED.md");

    const matches = findUntrackedDocumentMatches(workspace, ["REQ-STAGED"]);
    expect(matches.size).toBe(0);
  });

  test("returns no matches outside a git repository", () => {
    const workspace = createTempDir("kibi-untracked-nogit-");
    tempDirs.push(workspace);

    const matches = findUntrackedDocumentMatches(workspace, ["REQ-REAL"]);
    expect(matches.size).toBe(0);
  });

  test("skips untracked .md entries that cannot be read as files", () => {
    const workspace = createGitWorkspace();
    tempDirs.push(workspace);
    // A directory named like a markdown file passes the existsSync check but
    // cannot be read as a document, so it must never break the scan.
    const oddDir = path.join(workspace, ".kb", "notes.md");
    mkdirSync(oddDir, { recursive: true });

    const matches = findUntrackedDocumentMatches(workspace, ["REQ-REAL"]);
    expect(matches.size).toBe(0);
  });
});

describe("findUntrackedDocumentMatches and symbol manifests", () => {
  test("matches a symbol declared in an untracked .kb/symbols.yaml", () => {
    const workspace = createGitWorkspace();
    tempDirs.push(workspace);
    mkdirSync(path.join(workspace, ".kb"), { recursive: true });
    writeFileSync(
      path.join(workspace, ".kb", "symbols.yaml"),
      "symbols:\n  - id: SYM-export-report\n    title: exportReport\n",
      "utf8",
    );
    const matches = findUntrackedDocumentMatches(workspace, [
      "SYM-export-report",
    ]);
    expect(matches.get("SYM-export-report")).toBe(".kb/symbols.yaml");
  });

  test("skips an untracked file a pending-source receipt makes visible to sync", () => {
    const workspace = createGitWorkspace();
    tempDirs.push(workspace);
    mkdirSync(path.join(workspace, ".kb", "recovery", "pending-sources"), {
      recursive: true,
    });
    writeFileSync(
      path.join(workspace, ".kb", "symbols.yaml"),
      "symbols:\n  - id: SYM-export-report\n",
      "utf8",
    );
    writeFileSync(
      path.join(
        workspace,
        ".kb",
        "recovery",
        "pending-sources",
        `${createHash("sha256").update(".kb/symbols.yaml").digest("hex")}.json`,
      ),
      '{"path":".kb/symbols.yaml"}\n',
      "utf8",
    );
    const matches = findUntrackedDocumentMatches(workspace, [
      "SYM-export-report",
    ]);
    expect(matches.size).toBe(0);
  });
});

describe("adoptUpsertOnlySymbolManifest", () => {
  const MANIFEST =
    "symbols:\n  - id: SYM-export-report\n    title: exportReport\n  - id: SYM-export-csv\n    title: exportCsv\n";

  function receiptFile(workspace: string): string {
    return path.join(
      workspace,
      ".kb",
      "recovery",
      "pending-sources",
      `${createHash("sha256").update(".kb/symbols.yaml").digest("hex")}.json`,
    );
  }

  function manifestWorkspace(): string {
    const workspace = createGitWorkspace();
    tempDirs.push(workspace);
    mkdirSync(path.join(workspace, ".kb"), { recursive: true });
    writeFileSync(path.join(workspace, ".kb", "symbols.yaml"), MANIFEST);
    return workspace;
  }

  test("receipts an untracked manifest whose symbols the store already holds", async () => {
    const workspace = manifestWorkspace();
    const asked: string[][] = [];
    const adopted = await adoptUpsertOnlySymbolManifest(
      workspace,
      async (ids) => {
        asked.push([...ids]);
        return true;
      },
    );
    expect(adopted).toBe(true);
    expect(asked).toEqual([["SYM-export-report", "SYM-export-csv"]]);
    const receipt = JSON.parse(readFileSync(receiptFile(workspace), "utf8"));
    expect(receipt).toMatchObject({
      version: 1,
      path: ".kb/symbols.yaml",
      afterHash: createHash("sha256").update(MANIFEST).digest("hex"),
    });
  });

  test("leaves a hand-written manifest the store never saw outside the sync boundary", async () => {
    const workspace = manifestWorkspace();
    expect(
      await adoptUpsertOnlySymbolManifest(workspace, async () => false),
    ).toBe(false);
    expect(existsSync(receiptFile(workspace))).toBe(false);
  });

  test("never consults the store for a tracked, receipted or empty manifest", async () => {
    const refuse = async (): Promise<boolean> => {
      throw new Error("the store must not be consulted");
    };

    const tracked = manifestWorkspace();
    git(tracked, "add .kb/symbols.yaml");
    expect(await adoptUpsertOnlySymbolManifest(tracked, refuse)).toBe(false);
    expect(existsSync(receiptFile(tracked))).toBe(false);

    const receipted = manifestWorkspace();
    mkdirSync(path.dirname(receiptFile(receipted)), { recursive: true });
    writeFileSync(receiptFile(receipted), "{}\n");
    expect(await adoptUpsertOnlySymbolManifest(receipted, refuse)).toBe(false);
    expect(readFileSync(receiptFile(receipted), "utf8")).toBe("{}\n");

    const empty = manifestWorkspace();
    writeFileSync(path.join(empty, ".kb", "symbols.yaml"), "symbols: []\n");
    expect(await adoptUpsertOnlySymbolManifest(empty, refuse)).toBe(false);

    const missing = createGitWorkspace();
    tempDirs.push(missing);
    expect(await adoptUpsertOnlySymbolManifest(missing, refuse)).toBe(false);
  });
});

describe("untrackedAuthoredSourceReasons", () => {
  test("names each untracked authored file with its fix, and skips receipts and other files", () => {
    const reasons = untrackedAuthoredSourceReasons("/ws", {
      execFileSync: () =>
        [
          ".kb/requirements/REQ-b.md",
          ".kb/tests/TEST-a.md",
          ".kb/requirements/notes.txt",
          ".kb/requirements/REQ-receipt.md",
          "",
        ].join("\0"),
      // Only the receipt's path hashes to an existing receipt file.
      existsSync: (file: string) =>
        file.includes("pending-sources") &&
        file.endsWith(
          `${createHash("sha256").update(".kb/requirements/REQ-receipt.md").digest("hex")}.json`,
        ),
    });
    expect(reasons).toEqual([
      {
        code: "untracked_authored_source",
        path: ".kb/requirements/REQ-b.md",
        entityIds: [],
        detail:
          ".kb/requirements/REQ-b.md is not tracked by Git and no pending-source receipt covers it, so sync ignores it and what it declares is missing from the KB.",
        remediation:
          "Run `git add .kb/requirements/REQ-b.md` (staging is enough), then kibi sync.",
        blocking: false,
      },
      expect.objectContaining({ path: ".kb/tests/TEST-a.md" }),
    ]);
  });

  test("lists nothing when Git cannot answer", () => {
    expect(
      untrackedAuthoredSourceReasons("/ws", {
        execFileSync: () => {
          throw new Error("not a repository");
        },
      }),
    ).toEqual([]);
  });
});
