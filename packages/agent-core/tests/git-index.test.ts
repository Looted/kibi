import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { GitIndexUnreadable, parseGitIndex } from "../src/git-index.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function git(root: string, ...args: string[]): string {
  return execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { cwd: root, encoding: "utf8" },
  );
}

function repository(...init: string[]): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-git-index-"));
  roots.push(root);
  git(root, "init", "-q", "-b", "main", ...init);
  return root;
}

function write(root: string, file: string, text = file): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

const index = (root: string) => readFileSync(path.join(root, ".git", "index"));

/** What Git itself lists, each path once. */
const listed = (root: string) => [
  ...new Set(git(root, "ls-files", "--cached", "-z").split("\0").slice(0, -1)),
];

/** Names that cross every padding boundary, share prefixes and are not ASCII. */
const NAMES = [
  ...Array.from({ length: 10 }, (_, length) => "n".repeat(length + 1)),
  ".kb/requirements/REQ-a.md",
  ".kb/requirements/REQ-ab.md",
  ".kb/symbols.yaml",
  "dossier/été.md",
  "z".repeat(200),
  "zz/short",
];

/** An index of `entries` names written by hand, sealed with its checksum. */
function built(
  version: number,
  count: number,
  body: Buffer,
  checksum = true,
): Buffer {
  const header = Buffer.alloc(12);
  header.write("DIRC", 0, "latin1");
  header.writeUInt32BE(version, 4);
  header.writeUInt32BE(count, 8);
  const content = Buffer.concat([header, body]);
  return Buffer.concat([
    content,
    checksum ? createHash("sha1").update(content).digest() : Buffer.alloc(20),
  ]);
}

/** The fixed part of one SHA-1 entry. */
function fixed(flags: number): Buffer {
  const entry = Buffer.alloc(62);
  entry.writeUInt16BE(flags, 60);
  return entry;
}

function extension(signature: string, size: number): Buffer {
  const head = Buffer.alloc(8);
  head.write(signature, 0, "latin1");
  head.writeUInt32BE(size, 4);
  return Buffer.concat([head, Buffer.alloc(size)]);
}

const refusal = (bytes: Buffer, reason: string) => {
  expect(() => parseGitIndex(bytes, 20)).toThrow(GitIndexUnreadable);
  expect(() => parseGitIndex(bytes, 20)).toThrow(reason);
};

describe("the tracked paths read from a Git index", () => {
  test.each([2, 3, 4])("match git ls-files for index version %i", (version) => {
    const root = repository();
    for (const name of NAMES) write(root, name);
    git(root, "add", "-A");
    git(root, "update-index", "--index-version", String(version));
    // Git writes version 2 for a version 3 index without extended flags.
    if (version === 3) {
      write(root, "later");
      git(root, "add", "--intent-to-add", "later");
    }
    expect(index(root).readUInt32BE(4)).toBe(version);
    expect(parseGitIndex(index(root), 20)).toEqual(listed(root));
  });

  test("a version 4 index strips more than 127 bytes of the previous name", () => {
    const root = repository();
    write(root, `${"a".repeat(200)}`);
    write(root, "b");
    git(root, "add", "-A");
    git(root, "update-index", "--index-version", "4");
    expect(parseGitIndex(index(root), 20)).toEqual(["a".repeat(200), "b"]);
  });

  test("a name longer than the flags field and a conflicted path", () => {
    const root = repository();
    const oid = git(root, "hash-object", "-w", "--stdin").trim();
    const long = `${"d/".repeat(2100)}file`;
    git(root, "update-index", "--add", "--cacheinfo", `100644,${oid},${long}`);
    execFileSync("git", ["update-index", "--index-info"], {
      cwd: root,
      input: [1, 2, 3]
        .map((stage) => `100644 ${oid} ${stage}\tclash\n`)
        .join(""),
    });
    expect(parseGitIndex(index(root), 20)).toEqual(["clash", long]);
  });

  test("a SHA-256 repository and an index written without a checksum", () => {
    const root = repository("--object-format=sha256");
    write(root, "a");
    git(root, "add", "-A");
    expect(parseGitIndex(index(root), 32)).toEqual(["a"]);

    const skipped = repository();
    write(skipped, "a");
    git(skipped, "-c", "index.skipHash=true", "add", "-A");
    expect(index(skipped).subarray(-20)).toEqual(Buffer.alloc(20));
    expect(parseGitIndex(index(skipped), 20)).toEqual(["a"]);
  });

  test("a split index is refused", () => {
    const root = repository();
    write(root, "a");
    git(root, "add", "-A");
    git(root, "update-index", "--split-index");
    refusal(index(root), 'the "link" extension (a split or sparse index)');
  });

  test("an optional extension is skipped and a required one refused", () => {
    expect(parseGitIndex(built(2, 0, extension("TREE", 3)), 20)).toEqual([]);
    // Only the first letter says whether an extension may be skipped.
    expect(parseGitIndex(built(2, 0, extension("Tree", 3)), 20)).toEqual([]);
    refusal(built(2, 0, extension("sdir", 0)), 'the "sdir" extension');
  });

  test("what is not a whole, supported index is refused", () => {
    refusal(Buffer.alloc(8), "not a Git index");
    refusal(Buffer.alloc(64), "not a Git index");
    refusal(built(5, 0, Buffer.alloc(0)), "index version 5 is not supported");
    refusal(built(1, 0, Buffer.alloc(0)), "index version 1 is not supported");
    const damaged = built(2, 0, Buffer.alloc(0));
    damaged[11] = 1;
    refusal(damaged, "checksum does not match");

    const entry = (flags: number, rest: string) =>
      Buffer.concat([fixed(flags), Buffer.from(rest, "latin1")]);
    // Entries cut short, in the fixed part and in the name.
    refusal(built(2, 1, Buffer.alloc(10)), "ends inside an entry");
    refusal(built(2, 1, entry(5, "ab")), "ends inside an entry");
    refusal(built(2, 1, entry(1, "abcdefg\0")), "ends inside an entry");
    refusal(built(2, 1, entry(0x0fff, "abc")), "ends inside an entry");
    refusal(built(3, 1, fixed(0x4000)), "ends inside an entry");
    refusal(built(4, 1, fixed(0)), "ends inside an entry");
    refusal(built(4, 1, entry(0, "\x80")), "ends inside an entry");
    refusal(built(4, 1, entry(0, "\x00abc")), "ends inside an entry");
    refusal(built(4, 1, entry(0, "\x05a\0")), "cannot be rebuilt");
    refusal(built(2, 1, entry(0x4000, "\0\0")), "extended flags");
    // Extensions cut short or longer than the file.
    refusal(built(2, 0, Buffer.from("TREE")), "ends inside an entry");
    const long = extension("TREE", 0);
    long.writeUInt32BE(99, 4);
    refusal(built(2, 0, long), "ends inside an entry");
    // A cut-off extension is not read as one, whatever its first letters say.
    refusal(built(2, 0, Buffer.from("tree")), "ends inside an entry");
  });

  test("an entry that fits only by misreading its bytes is refused", () => {
    const entry = (flags: number, rest: string) =>
      Buffer.concat([fixed(flags), Buffer.from(rest, "latin1")]);
    // The stated length ends inside the name, and the padding hides it.
    refusal(built(2, 1, entry(1, "ab")), "ends inside an entry");
    refusal(built(2, 1, entry(1, "abcdefg\0\0\0")), "ends inside an entry");
    // A version 4 name with no end must not restart the file from its top,
    // even where the bytes there would then add up.
    const unterminated = entry(0, "\x00abc");
    unterminated.writeUInt32BE(12 + unterminated.length - 20, 4);
    const bytes = built(4, 1, unterminated);
    expect(bytes.subarray(-20).includes(0)).toBe(false);
    refusal(bytes, "ends inside an entry");
    // Flags that fill the last two bytes are read.
    refusal(built(2, 1, fixed(0x4000)), "extended flags");
    // Flags cut off are not read from the checksum, even when its first byte
    // would say "extended".
    const short = Buffer.alloc(60);
    let cut = built(2, 1, short);
    for (let salt = 1; ((cut.at(-20) as number) & 0x40) === 0; salt += 1) {
      short.writeUInt32BE(salt, 0);
      cut = built(2, 1, short);
    }
    refusal(cut, "ends inside an entry");
    // A magic with no room for a header is not an index.
    const stub = Buffer.alloc(24);
    stub.write("DIRC", 0, "latin1");
    refusal(stub, "not a Git index");
  });

  test("a checksum with a zero byte in it is still compared", () => {
    const damaged = built(2, 0, Buffer.alloc(0));
    damaged.fill(1, damaged.length - 20);
    damaged[damaged.length - 1] = 0;
    refusal(damaged, "checksum does not match");
    expect(new GitIndexUnreadable("x").name).toBe("GitIndexUnreadable");
  });
});
