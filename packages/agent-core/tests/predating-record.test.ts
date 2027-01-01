/**
 * The edges of reading code history against a firm record: which commits and
 * lines are read, and when nothing is said.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  CODE_CONTRADICTION_VERSION,
  codeContradictionPath,
  serializeCodeContradiction,
} from "../src/code-contradictions";
import {
  clearCodeChangeMemo,
  codeHistoryBeforeRecord,
  codeOriginOf,
  contradictedCodeNote,
  isLaterRootCommit,
  isUncommittedRecord,
  recordedDefaultBranch,
} from "../src/code-drift";
import { firmStatementLines } from "../src/decision-guard";
import { firmEditStatementHash } from "../src/firm-edit-review";
import { codePredatingRecord, readEntitySummary } from "../src/knowledge-index";

const dirs: string[] = [];
afterEach(() => {
  clearCodeChangeMemo();
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

const STATEMENT = "A document file must be served inline to the browser.";

function git(root: string, args: string[], date?: string): string {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
      ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}),
    },
  }).trim();
}

function write(root: string, file: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

let month = 0;
/** Commits everything, a month after the last commit; returns the short sha. */
function commit(root: string, message: string): string {
  month += 1;
  const date = new Date(Date.UTC(2020, month, 1)).toISOString();
  git(root, ["add", "-A"]);
  git(root, ["commit", "-q", "--allow-empty", "-m", message], date);
  return git(root, ["rev-parse", "--short", "HEAD"]);
}

function repository(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-record-edges-"));
  dirs.push(root);
  git(root, ["init", "-q", "-b", "main"]);
  write(root, ".kb/manifest.json", "{}\n");
  return root;
}

const document = (id: string) =>
  `---\nid: ${id}\ntitle: Inline\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`;

const record = (root: string, id = "REQ-inline") =>
  write(root, `.kb/requirements/${id}.md`, document(id));

type Linked = {
  file: string;
  line?: number;
  endLine?: number;
  id?: string;
};

function link(root: string, linked: Linked[]): void {
  const symbols = linked.map(
    ({ file, line, endLine, id = "REQ-inline" }, at) =>
      `  - id: SYM-${at}\n    title: s${at}\n    sourceFile: ${file}\n${line === undefined ? "" : `    sourceLine: ${line}\n`}${endLine === undefined ? "" : `    sourceEndLine: ${endLine}\n`}    relationships:\n      - type: implements\n        target: ${id}\n`,
  );
  write(root, ".kb/symbols.yaml", `symbols:\n${symbols.join("")}`);
}

const predating = (root: string, id = "REQ-inline") =>
  codePredatingRecord(root, readEntitySummary(root, id));

/** Two functions far enough apart that their histories stay apart. */
const two = (top: string, bottom: string) =>
  `export function top() {\n  return "${top}";\n}\n\n\n\n\n\n\n\nexport function bottom() {\n  return "${bottom}";\n}\n`;

/** The top function changes, then the bottom one; then the record. */
function layered(): { root: string; top: string; bottom: string } {
  const root = repository();
  write(root, "src/two.ts", two("one", "one"));
  commit(root, "feat: both");
  write(root, "src/two.ts", two("alpha", "one"));
  const top = commit(root, "fix: top");
  write(root, "src/two.ts", two("alpha", "beta"));
  const bottom = commit(root, "fix: bottom");
  record(root);
  return { root, top, bottom };
}

/** Runs `run` with a git that fails its first `rev-list --count a..b`. */
function withFirstRangeCountFailing<T>(skip: number, run: () => T): T {
  const real = execFileSync("sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).trim();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-git-fail-"));
  dirs.push(bin);
  const seen = path.join(bin, "seen");
  fs.writeFileSync(
    path.join(bin, "git"),
    `#!/bin/sh\ncase "$*" in\n  *"rev-list --count "*..*" --"*) ;;\n  *"rev-list --count "*..HEAD) ;;\n  *"rev-list --count "*..*)\n    echo x >> '${seen}'\n    [ "$(wc -l < '${seen}')" -eq ${skip + 1} ] && exit 1 ;;\nesac\nexec '${real}' "$@"\n`,
    { mode: 0o755 },
  );
  const saved = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${saved ?? ""}`;
  try {
    return run();
  } finally {
    process.env.PATH = saved;
  }
}

describe("the code history read for a record", () => {
  const history = (root: string) =>
    codeHistoryBeforeRecord(
      root,
      "REQ-inline",
      document("REQ-inline"),
      "src/two.ts",
    );

  test("says nothing of code committed together with its record", () => {
    const root = repository();
    // An earlier commit, so the record's commit has a parent to be read from.
    commit(root, "chore: start");
    write(root, "src/two.ts", two("one", "one"));
    record(root);
    commit(root, "feat: code and rule at once");
    expect(history(root)).toBeUndefined();
  });

  test("says nothing, and does not throw, where Git cannot count", () => {
    const root = repository();
    write(root, "src/two.ts", two("one", "one"));
    commit(root, "feat: both");
    record(root);
    commit(root, "docs: rule");
    expect(history(root)).toBeDefined();
    for (const skip of [0, 1]) {
      clearCodeChangeMemo();
      expect(
        withFirstRangeCountFailing(skip, () => history(root)),
      ).toBeUndefined();
    }
  });
});

describe("code on a branch that is not merged", () => {
  const history = (root: string) =>
    codeHistoryBeforeRecord(
      root,
      "REQ-inline",
      document("REQ-inline"),
      "src/two.ts",
    );

  /** Code committed on top of the first commit, and then its record. */
  function branchWork(): { root: string; base: string; code: string } {
    const root = repository();
    const base = commit(root, "chore: start");
    write(root, "src/two.ts", two("one", "one"));
    const code = commit(root, "feat: both");
    record(root);
    commit(root, "docs: rule");
    return { root, base, code };
  }

  const origin = (root: string, branch: string, at: string) =>
    git(root, ["update-ref", `refs/remotes/origin/${branch}`, at]);

  const originHead = (root: string, branch: string) =>
    git(root, [
      "symbolic-ref",
      "refs/remotes/origin/HEAD",
      `refs/remotes/origin/${branch}`,
    ]);

  test("says nothing of a commit the default branch does not have", () => {
    for (const branch of ["main", "develop"]) {
      const { root, base } = branchWork();
      origin(root, branch, base);
      originHead(root, branch);
      clearCodeChangeMemo();
      expect(history(root)).toBeUndefined();
    }
  });

  test("cites a commit that is merged into the default branch", () => {
    const { root, base, code } = branchWork();
    origin(root, "main", base);
    origin(root, "develop", code);
    originHead(root, "develop");
    expect(history(root)?.commit).toBe(code);
  });

  test("cites the commit beside a stale main or master and no origin/HEAD", () => {
    for (const branch of ["main", "master"]) {
      const { root, base, code } = branchWork();
      origin(root, branch, base);
      clearCodeChangeMemo();
      expect(history(root)?.commit).toBe(code);
    }
  });

  test("cites the commit where origin/HEAD names a branch that is gone", () => {
    const { root, base, code } = branchWork();
    origin(root, "main", base);
    originHead(root, "gone");
    expect(history(root)?.commit).toBe(code);
  });

  test("cites the commit where origin/HEAD names no branch", () => {
    const { root, base, code } = branchWork();
    origin(root, "HEAD", base);
    expect(history(root)?.commit).toBe(code);
  });

  test("cites the commit where the clone has no remote", () => {
    const { root, code } = branchWork();
    expect(history(root)?.commit).toBe(code);
  });

  test("records the default branch of the remote asked about", () => {
    const { root, base } = branchWork();
    git(root, ["update-ref", "refs/remotes/upstream/trunk", base]);
    git(root, [
      "symbolic-ref",
      "refs/remotes/upstream/HEAD",
      "refs/remotes/upstream/trunk",
    ]);
    expect(recordedDefaultBranch(root, "upstream")).toBe(
      "refs/remotes/upstream/trunk",
    );
    expect(recordedDefaultBranch(root)).toBeUndefined();
  });
});

describe("the commit behind some code", () => {
  test("is read from the lines given, and keeps its subject whole", () => {
    const root = repository();
    write(root, "src/two.ts", two("one", "one"));
    commit(root, "feat: both");
    write(root, "src/two.ts", two("alpha", "one"));
    const top = commit(root, "fix: top\x1fpart");
    write(root, "src/two.ts", two("alpha", "beta"));
    const bottom = commit(root, "fix: bottom");
    expect(
      codeOriginOf(root, "src/two.ts", [{ line: 1, endLine: 3 }], ""),
    ).toMatchObject({ commit: top, subject: "fix: top\x1fpart" });
    expect(codeOriginOf(root, "src/two.ts", [], "")?.commit).toBe(bottom);
    for (const nothing of ["", "   ", "src/none.ts"])
      expect(codeOriginOf(root, nothing, [], "")).toBeUndefined();
  });

  test("of contradicted code prefers its lines and the requirement's terms", () => {
    const root = repository();
    const body = (...lines: string[]) =>
      two("one", "one").replace('  return "one";\n', `${lines.join("\n")}\n`);
    const save = (text: string, message: string) => {
      write(root, "src/two.ts", text);
      return commit(root, message);
    };
    save(body("  a();"), "feat: both");
    const inline = save(body("  a();", "  inline();"), "fix: serve inline");
    const here = save(
      body("  a();", "  inline();", "  strykerHere();"),
      "fix: reword",
    );
    const lines = ["  a();", "  inline();", "  strykerHere();", "  plain();"];
    const plain = save(body(...lines), "fix: plain");
    const bottom = save(
      body(...lines).replace('return "one"', 'return "beta"'),
      "fix: bottom",
    );
    const contradiction = {
      requirementId: "REQ-inline",
      sourceFile: "src/two.ts",
      startLine: 1,
      endLine: 6,
    };
    // Without a requirement document, the newest change of those lines.
    expect(contradictedCodeNote(root, contradiction)).toContain(plain);
    expect(contradictedCodeNote(root, contradiction)).not.toContain(here);
    expect(contradictedCodeNote(root, contradiction)).not.toContain(bottom);
    record(root);
    clearCodeChangeMemo();
    expect(contradictedCodeNote(root, contradiction)).toContain(inline);
  });

  test("a record is uncommitted only for a requirement no commit holds", () => {
    const root = repository();
    record(root);
    commit(root, "docs: rule");
    record(root, "REQ-draft");
    const uncommitted = (id: string) =>
      isUncommittedRecord(root, id, document(id));
    expect(uncommitted("REQ-inline")).toBe(false);
    expect(uncommitted("REQ-draft")).toBe(true);
    expect(uncommitted("ADR-draft")).toBe(false);
  });
});

describe("code that predates a current firm record", () => {
  test("is read from each symbol's lines, or its file when it has none", () => {
    const { root, top, bottom } = layered();
    link(root, [{ file: "src/two.ts", line: 1, endLine: 3 }]);
    commit(root, "docs: rule");
    expect(predating(root)?.commit).toBe(top);
    // With only a start line the whole file is read.
    clearCodeChangeMemo();
    link(root, [{ file: "src/two.ts", line: 1 }]);
    expect(predating(root)?.commit).toBe(bottom);
  });

  test("tries the next symbol, up to four", () => {
    const { root, bottom } = layered();
    const none = { file: "src/untracked.ts" };
    link(root, [none, none, none, { file: "src/two.ts" }]);
    commit(root, "docs: rule");
    expect(predating(root)?.commit).toBe(bottom);
    clearCodeChangeMemo();
    link(root, [none, none, none, none, { file: "src/two.ts" }]);
    expect(predating(root)).toBeUndefined();
  });

  test("says nothing of what is not a current requirement, or is in doubt", () => {
    const { root } = layered();
    link(root, [
      { file: "src/two.ts" },
      { file: "src/two.ts", id: "ADR-inline" },
      { file: "src/two.ts", id: "REQ-undocumented" },
    ]);
    commit(root, "docs: rule");
    const summary = readEntitySummary(root, "REQ-inline");
    const of = (change: object) =>
      codePredatingRecord(root, {
        id: "REQ-inline",
        firmness: "firm",
        status: "open",
        ...change,
      } as typeof summary);
    expect(of({})).toBeDefined();
    expect(of({ firmness: "default" })).toBeUndefined();
    expect(of({ status: "superseded" })).toBeUndefined();
    expect(of({ supersededBy: "REQ-next" })).toBeUndefined();
    expect(of({ contradicted: {} })).toBeUndefined();
    expect(of({ codeChanged: {} })).toBeUndefined();
    expect(of({ id: "ADR-inline" })).toBeUndefined();
    expect(of({ id: "REQ-undocumented" })).toBeUndefined();
  });
});

function contradict(root: string, note: string, sourceFile = "src/two.ts") {
  const file = codeContradictionPath("REQ-inline", sourceFile, "top") as string;
  write(
    root,
    file,
    serializeCodeContradiction({
      version: CODE_CONTRADICTION_VERSION,
      requirementId: "REQ-inline",
      sourceFile,
      symbol: "top",
      note,
      statementHash: firmEditStatementHash(STATEMENT),
      codeHash: "sha256:x",
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-12-02T00:00:00.000Z",
    }),
  );
}

describe("a contradicted rule", () => {
  test("says which commit made the code, when Git can", () => {
    const { root, top } = layered();
    commit(root, "docs: rule");
    contradict(root, "it returns alpha");
    expect(readEntitySummary(root, "REQ-inline").contradicted?.madeBy).toBe(
      ` (current behaviour from ${top} "fix: top")`,
    );
    const bare = repository();
    record(bare);
    contradict(bare, "it returns alpha");
    expect(
      readEntitySummary(bare, "REQ-inline").contradicted,
    ).not.toHaveProperty("madeBy");
  });

  test("its note is shown on one line, with that commit", () => {
    const { root, top } = layered();
    commit(root, "docs: rule");
    contradict(root, "  it returns\n alpha \n");
    expect(firmStatementLines(root, ["REQ-inline"]).join("\n")).toContain(
      `(in doubt: recorded as contradicted by top in src/two.ts (current behaviour from ${top} "fix: top"): it returns alpha)`,
    );
  });
});

describe("the code history shown before an edit", () => {
  const lines = (root: string, targets: object[]) =>
    firmStatementLines(
      root,
      ["REQ-inline"],
      "src/two.ts",
      targets as never,
    ).join("\n");

  test("follows only the edited lines of this requirement", () => {
    const { root, top, bottom } = layered();
    commit(root, "docs: rule");
    const own = lines(root, [
      { requirementId: "REQ-inline", line: 1, endLine: 3 },
      { requirementId: "REQ-other", line: 11, endLine: 13 },
    ]);
    expect(own).toContain(`last changed in ${top} "fix: top"`);
    expect(own).not.toContain(bottom);
    expect(own).not.toContain("is not committed yet");
  });

  test("says nothing of a committed rule whose code changed without effect", () => {
    const root = repository();
    write(root, "src/two.ts", two("one", "one"));
    commit(root, "feat: both");
    record(root);
    commit(root, "docs: rule");
    write(root, "src/two.ts", `${two("one", "one")}\n\n`);
    commit(root, "style: blank lines");
    expect(lines(root, [])).not.toContain("Code history");
  });
});

describe("code that an import brought in", () => {
  const stated = (origin: string) =>
    document("REQ-inline").replace("---\n\n", `${origin}\n---\n\n`);

  /** One root commit holds the code; its record is committed after it. */
  function imported(origin: string): {
    root: string;
    sha: string;
    history: () => ReturnType<typeof codeHistoryBeforeRecord>;
  } {
    const root = repository();
    write(root, "src/two.ts", two("one", "one"));
    const sha = commit(root, "Initial commit");
    write(root, ".kb/requirements/REQ-inline.md", stated(origin));
    commit(root, "docs: rule");
    const history = () =>
      codeHistoryBeforeRecord(root, "REQ-inline", stated(origin), "src/two.ts");
    return { root, sha, history };
  }

  const before = "2019-01-01T00:00:00.000Z";
  const after = "2030-01-01T00:00:00.000Z";

  test("is not older than a rule stated before the import", () => {
    for (const origin of [
      `origin:\n  kind: human\n  recorded_at: '${before}'`,
      `origin:\n  kind: human\n  recorded_at: ${before}\n  ref: a chat`,
      `origin: {kind: human, recorded_at: "${before}"}`,
      `origin: {recorded_at: '${before}', kind: human}`,
      `origin:{recorded_at: ${before}}`,
      `origin:  {recorded_at: ${before}}`,
      `origin:  \n  recorded_at: ${before}`,
      `origin:\n  kind: human\n  ref: a chat\n  recorded_at: ${before}`,
      `origin:\n  recorded_at:${before}`,
      `origin:\n  recorded_at:  ${before}`,
    ]) {
      clearCodeChangeMemo();
      expect(imported(origin).history()).toBeUndefined();
    }
  }, 60_000);

  test("is older than a rule stated after it, or with no time of its own", () => {
    for (const origin of [
      `origin:\n  kind: human\n  recorded_at: '${after}'`,
      "origin:\n  kind: human",
      "origin: {kind: human}",
      "origin:\n  kind: human\n  recorded_at: soon",
      // Another field's time is not the origin's.
      `origin:\n  kind: human\nrecorded_at: '${before}'`,
      `xorigin: {recorded_at: ${before}}`,
    ]) {
      clearCodeChangeMemo();
      const { sha, history } = imported(origin);
      expect(history()?.commit).toBe(sha);
    }
  }, 60_000);

  test("reads the origin from the front matter alone", () => {
    const { root, sha } = imported("title2: none");
    const quoting = `${stated("title2: none")}\norigin:\n  recorded_at: ${before}\n`;
    clearCodeChangeMemo();
    expect(
      codeHistoryBeforeRecord(root, "REQ-inline", quoting, "src/two.ts")
        ?.commit,
    ).toBe(sha);
  });

  test("is judged only for a root commit made after the rule", () => {
    const { root, sha } = imported("title2: none");
    const authored = git(root, ["show", "-s", "--format=%aI", sha]);
    const at = (time: string) => stated(`origin:\n  recorded_at: ${time}`);
    expect(isLaterRootCommit(root, sha, at(before))).toBe(true);
    expect(isLaterRootCommit(root, sha, at(authored))).toBe(false);
    expect(isLaterRootCommit(root, "deadbeef", at(before))).toBe(false);
    expect(isLaterRootCommit(root, "HEAD", at(before))).toBe(false);
  });

  test("leaves a later change of an existing file as older than the rule", () => {
    const root = repository();
    write(root, "src/two.ts", two("one", "one"));
    commit(root, "Initial commit");
    write(root, "src/two.ts", two("manual", "one"));
    const fix = commit(root, "fix: block redirects");
    const origin = `origin:\n  kind: human\n  recorded_at: '${before}'`;
    write(root, ".kb/requirements/REQ-inline.md", stated(origin));
    commit(root, "docs: rule");
    expect(
      codeHistoryBeforeRecord(root, "REQ-inline", stated(origin), "src/two.ts")
        ?.commit,
    ).toBe(fix);
  });

  test("is older than a statement restated after the import", () => {
    const origin = `origin:\n  kind: human\n  recorded_at: '${before}'`;
    const { root, sha } = imported(origin);
    const restated = stated(origin).replaceAll("inline", "attached");
    write(root, ".kb/requirements/REQ-inline.md", restated);
    commit(root, "docs: restate the rule");
    expect(
      codeHistoryBeforeRecord(root, "REQ-inline", restated, "src/two.ts")
        ?.commit,
    ).toBe(sha);
  });
});
