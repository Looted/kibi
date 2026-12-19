import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { evaluateDomain } from "../../src/operations/proof/code-certificates.js";
import {
  PYTHON_TRACE_PRELUDE,
  type RawCodeTrace,
  readTrace,
  relativeTrace,
  traceTouches,
} from "../../src/operations/proof/code-trace.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function workspace(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-domain-trace-"));
  roots.push(root);
  for (const [relative, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    writeFileSync(path.join(root, relative), content);
  }
  return root;
}

/** What the read of `file`'s `name` loaded, relative to the workspace. */
function traced(
  root: string,
  file: string,
  name: string,
  options: Omit<Parameters<typeof evaluateDomain>[3], "onTrace"> = {},
) {
  let raw: RawCodeTrace | undefined;
  const read = evaluateDomain(root, file, name, {
    ...options,
    onTrace: (trace) => {
      raw = trace;
    },
  });
  if (!read.ok || raw === undefined)
    throw new Error(`no trace: ${JSON.stringify(read)}`);
  return relativeTrace(raw, [root]);
}

const RUNNERS = [["bun"], ["node"]] as const;

describe("a TypeScript or JavaScript domain read observes what it loads", () => {
  for (const runners of RUNNERS)
    describe(`with ${runners[0]}`, () => {
      const options = { runners };

      test("imports, a data file read at import time, and a computed import()", () => {
        const root = workspace({
          "src/channels.ts": [
            'import { readFileSync } from "node:fs";',
            'import { KINDS } from "../lib/kinds.ts";',
            'const all = JSON.parse(readFileSync(new URL("../lib/all.json", import.meta.url), "utf8"));',
            'const more = await import(`../lib/${"more"}.ts`);',
            "export const CHANNELS = [...KINDS, ...all, ...more.MORE];",
          ].join("\n"),
          "lib/kinds.ts": 'export const KINDS = ["email"];\n',
          "lib/all.json": '["sms"]',
          "lib/more.ts": 'export const MORE = ["push"];\n',
          "lib/unused.ts": "export const UNUSED = 1;\n",
        });
        const trace = traced(root, "src/channels.ts", "CHANNELS", options);
        expect(trace.opaque).toBe(false);
        expect(trace.files).toEqual(
          expect.arrayContaining([
            "src/channels.ts",
            "lib/kinds.ts",
            "lib/all.json",
            "lib/more.ts",
          ]),
        );
        expect(trace.files).not.toContain("lib/unused.ts");
      });

      test("a listed directory, and a file probed that does not exist", () => {
        const root = workspace({
          "src/channels.ts": [
            'import { readdirSync, existsSync } from "node:fs";',
            'const here = new URL("../plugins", import.meta.url);',
            "const found = existsSync(new URL('../absent.json', import.meta.url));",
            "export const CHANNELS = readdirSync(here).concat(found ? ['x'] : []);",
          ].join("\n"),
          "plugins/email.ts": "",
        });
        const trace = traced(root, "src/channels.ts", "CHANNELS", options);
        expect(trace.directories).toContain("plugins");
        expect(trace.files).toContain("absent.json");
      });

      test("a child process, the network or a glob cannot be accounted for", () => {
        for (const body of [
          'import { execSync } from "node:child_process"; const out = execSync("echo hi").toString().split(" ");',
          'import { globSync } from "node:fs"; const out = globSync("*.ts");',
          "const out = await fetch('http://127.0.0.1:9/').catch(() => []);",
          "try { process.dlopen({ exports: {} }, '/nonexistent.node'); } catch {} const out = [];",
        ]) {
          const root = workspace({
            "src/channels.ts": `${body}\nexport const CHANNELS = ['a'];\n`,
          });
          expect(
            traced(root, "src/channels.ts", "CHANNELS", options).opaque,
          ).toBe(true);
        }
      });
    });

  test("Bun's own file, spawn and glob calls are observed", () => {
    const root = workspace({
      "src/channels.ts": [
        'const data = await Bun.file(new URL("../lib/all.json", import.meta.url)).json();',
        "export const CHANNELS = data;",
      ].join("\n"),
      "lib/all.json": '["sms"]',
      "src/spawned.ts":
        'Bun.spawnSync(["true"]);\nexport const CHANNELS = ["a"];\n',
      "src/globbed.ts":
        'for (const _ of new Bun.Glob("*.ts").scanSync(".")) {}\nexport const CHANNELS = ["a"];\n',
    });
    const options = { runners: ["bun"] } as const;
    expect(
      traced(root, "src/channels.ts", "CHANNELS", options).files,
    ).toContain("lib/all.json");
    expect(traced(root, "src/spawned.ts", "CHANNELS", options).opaque).toBe(
      true,
    );
    expect(traced(root, "src/globbed.ts", "CHANNELS", options).opaque).toBe(
      true,
    );
  });

  test("a symlinked file is recorded under both names", () => {
    const root = workspace({
      "real/all.json": '["sms"]',
      "src/channels.ts":
        'import { readFileSync } from "node:fs";\nexport const CHANNELS = JSON.parse(readFileSync(new URL("../link.json", import.meta.url), "utf8"));\n',
    });
    symlinkSync("real/all.json", path.join(root, "link.json"));
    const trace = traced(root, "src/channels.ts", "CHANNELS", {
      runners: ["node"],
    });
    expect(trace.files).toEqual(
      expect.arrayContaining(["link.json", "real/all.json"]),
    );
  });
});

describe("a Python domain read observes what it loads", () => {
  test("imports, an opened data file, a listed directory and a child process", () => {
    const root = workspace({
      "services/__init__.py": "",
      "services/channels.py": [
        "import json, os",
        "from common import (",
        "    kinds,",
        ")",
        "CHANNELS = list(kinds.KINDS) + json.load(open('data.json')) + os.listdir('plugins')",
      ].join("\n"),
      "common/__init__.py": "",
      "common/kinds.py": "KINDS = ['email']\n",
      "data.json": '["sms"]',
      "plugins/push.py": "",
    });
    const trace = traced(root, "services/channels.py", "CHANNELS");
    expect(trace.opaque).toBe(false);
    expect(trace.files).toEqual(
      expect.arrayContaining([
        "services/channels.py",
        "common/kinds.py",
        "data.json",
      ]),
    );
    expect(trace.directories).toContain("plugins");

    const spawned = workspace({
      "channels.py":
        "import subprocess\nCHANNELS = subprocess.run(['echo', 'a'], capture_output=True).stdout.split()\n",
      "listed.py":
        "import os\nCHANNELS = os.listdir(os.open('.', os.O_RDONLY))\n",
    });
    expect(traced(spawned, "channels.py", "CHANNELS").opaque).toBe(true);
    expect(traced(spawned, "listed.py", "CHANNELS").opaque).toBe(true);
  });
});

describe("a SWI-Prolog domain read lists the files it loaded", () => {
  const PREDICATE = (extra: string) =>
    `:- module(kinds, [kind/1]).\n${extra}\nkind(email).\nkind(sms).\n`;

  test("loaded files are observed", () => {
    const root = workspace({
      "prolog/kinds.pl": PREDICATE(":- use_module(helper).\n"),
      "prolog/helper.pl": ":- module(helper, []).\n",
    });
    const trace = traced(root, "prolog/kinds.pl", "kind/1", { arg: 1 });
    expect(trace.opaque).toBe(false);
    expect(trace.files).toEqual(
      expect.arrayContaining(["prolog/kinds.pl", "prolog/helper.pl"]),
    );
  });

  test("a workspace file that opens files cannot be accounted for", () => {
    const root = workspace({
      "prolog/kinds.pl": PREDICATE(":- open('data.txt', read, S), close(S).\n"),
      "data.txt": "x",
    });
    expect(traced(root, "prolog/kinds.pl", "kind/1", { arg: 1 }).opaque).toBe(
      true,
    );
  });
});

describe("the observation's helpers", () => {
  test("a trace is read only when it has its three parts", () => {
    const trace = { files: ["a"], directories: [], opaque: false };
    expect(readTrace(trace, "js", "/w")).toEqual({ ...trace, trees: [] });
    expect(readTrace({ ...trace, trees: ["a"] }, "js", "/w")?.trees).toEqual([
      "a",
    ]);
    expect(readTrace({ ...trace, trees: [1] }, "js", "/w")).toBeUndefined();
    for (const bad of [
      undefined,
      null,
      "x",
      { ...trace, files: "a" },
      { ...trace, directories: [1] },
      { ...trace, opaque: "no" },
    ])
      expect(readTrace(bad, "js", "/w")).toBeUndefined();
  });

  test("paths become relative to the roots the code was read from", () => {
    const root = workspace({ "a.txt": "" });
    const outside = workspace({});
    const trace = relativeTrace(
      {
        files: [
          path.join(root, "src", "a.ts"),
          path.join(outside, "b.ts"),
          "/usr/lib/c.py",
          path.join(root, "..a", "d.ts"),
        ],
        directories: [root, path.join(root, "src")],
        opaque: false,
      },
      [root, path.join(root, "missing", "..", "nowhere")],
    );
    expect([...trace.files].sort()).toEqual(["..a/d.ts", "src/a.ts"]);
    expect([...trace.directories].sort()).toEqual(["", "src"]);
    expect(
      relativeTrace({ files: [], directories: [], opaque: true }, [
        path.join(root, "gone"),
      ]).opaque,
    ).toBe(true);
  });

  test("an unobserved read may depend on any staged file outside the knowledge base", () => {
    for (const file of ["a.ts", "data.db", "docs/x.md", "Makefile", "logo.png"])
      expect(traceTouches(undefined, new Set([file]))).toBe(true);
    for (const file of [".kb/requirements/REQ-a.md", ".kb/symbols.yaml"])
      expect(traceTouches(undefined, new Set([file]))).toBe(false);
  });

  test("a trace is touched by a file it opened or one beside a listed directory", () => {
    const trace = {
      files: ["lib/all.json"],
      directories: ["plugins", ""],
      opaque: false,
    };
    expect(traceTouches(trace, new Set(["lib/all.json"]))).toBe(true);
    expect(traceTouches(trace, new Set(["plugins/new.ts"]))).toBe(true);
    expect(traceTouches(trace, new Set(["top.ts"]))).toBe(true);
    // A directory listed covers what lies under it at any depth.
    expect(traceTouches(trace, new Set(["plugins/deep/er/new.ts"]))).toBe(true);
    const narrow = {
      files: ["lib/all.json", "absent"],
      directories: ["plugins"],
      opaque: false,
    };
    expect(traceTouches(narrow, new Set(["plugins2/x.ts", "pluginsx"]))).toBe(
      false,
    );
    // A probed path that does not exist matches when staged there or under it.
    expect(traceTouches(narrow, new Set(["absent"]))).toBe(true);
    expect(traceTouches(narrow, new Set(["absent/deeper.ts"]))).toBe(true);
    expect(
      traceTouches({ ...trace, directories: [], files: [] }, new Set(["x.ts"])),
    ).toBe(false);
    expect(traceTouches({ ...trace, opaque: true }, new Set(["x.ts"]))).toBe(
      true,
    );
    expect(traceTouches({ ...trace, opaque: true }, new Set(["x.md"]))).toBe(
      true,
    );
    expect(
      traceTouches({ ...trace, opaque: true }, new Set([".kb/x.md"])),
    ).toBe(false);
    expect(traceTouches(undefined, new Set(["x.json"]))).toBe(true);
    expect(traceTouches(undefined, new Set())).toBe(false);
  });

  test("an unreadable Prolog file is opaque, and an opaque trace stays opaque", () => {
    const raw = {
      files: [path.join(tmpdir(), "kibi-no-such-file.pl")],
      directories: [],
      opaque: false,
    };
    // A file that cannot be read cannot be shown to read nothing.
    expect(readTrace(raw, "prolog", tmpdir())?.opaque).toBe(true);
    expect(
      readTrace({ ...raw, opaque: true }, "prolog", tmpdir())?.opaque,
    ).toBe(true);
    // Only a Prolog read is checked for files it opens.
    expect(readTrace(raw, "python", tmpdir())?.opaque).toBe(false);
  });
});

describe("an evaluator that prints no trace", () => {
  test("the read is still a read, without a trace", () => {
    const root = workspace({ "channels.py": "CHANNELS = ['a']\n" });
    const fake = path.join(root, "fake-python");
    writeFileSync(fake, `#!/bin/sh\necho '{"count":1,"members":["a"]}'\n`);
    chmodSync(fake, 0o755);
    const previous = process.env.KIBI_PYTHON;
    process.env.KIBI_PYTHON = fake;
    const told: unknown[] = [];
    try {
      expect(
        evaluateDomain(root, "channels.py", "CHANNELS", {
          onTrace: (trace) => told.push(trace),
        }),
      ).toStrictEqual({ ok: true, count: 1, members: ["a"] });
      expect(told).toStrictEqual([]);
    } finally {
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "KIBI_PYTHON");
      else process.env.KIBI_PYTHON = previous;
    }
  });
});

describe("probes and listings are observed", () => {
  test("a JS read records every probed path and listing, recursive ones included", () => {
    const root = workspace({
      "src/channels.ts": [
        'import { existsSync, readdirSync, statSync } from "node:fs";',
        "const here = (p: string) => new URL(`../${p}`, import.meta.url);",
        'const dir = existsSync(here("channels")) ? readdirSync(here("channels"), { recursive: true }) : [];',
        'statSync(here("missing.json"), { throwIfNoEntry: false });',
        "export const CHANNELS = dir.map(String);",
      ].join("\n"),
      "channels/kinds/email.json": "",
    });
    for (const runners of RUNNERS) {
      const trace = traced(root, "src/channels.ts", "CHANNELS", { runners });
      expect(trace.files).toEqual(
        expect.arrayContaining(["channels", "missing.json"]),
      );
      expect(trace.directories).toContain("channels");
    }
  });

  test("a Python read records exists, isfile and isdir probes and listings, not the import system's", () => {
    const root = workspace({
      "services/__init__.py": "",
      "services/channels.py": [
        "import os",
        "ABSENT = os.path.exists('absent.json')",
        "KIND = os.path.isdir('kinds')",
        "FILE = os.path.isfile('data.json')",
        "ACCESS = os.access('access.json', os.R_OK)",
        "LISTED = os.listdir('kinds')",
        "CHANNELS = ['a']",
      ].join("\n"),
      "kinds/email.json": "",
      "data.json": "",
    });
    const trace = traced(root, "services/channels.py", "CHANNELS");
    expect(trace.files).toEqual(
      expect.arrayContaining([
        "absent.json",
        "kinds",
        "data.json",
        "access.json",
      ]),
    );
    expect(trace.directories).toEqual(["kinds"]);
  });
});

describe("a SWI-Prolog read is opaque unless it uses only pure libraries", () => {
  const read = (source: string) => {
    const root = workspace({
      "prolog/kinds.pl": `:- module(kinds, [kind/1]).\n${source}\nkind(email).\n`,
    });
    return traced(root, "prolog/kinds.pl", "kind/1", { arg: 1 }).opaque;
  };

  test("pure libraries and no file built-ins are observed", () => {
    expect(
      read(
        ":- use_module(library(lists)).\n:- use_module(library(dcg/basics)).\n:- use_module(library(aggregate)).\nx(L) :- include([X]>>(X > 1), [1,2], L).",
      ),
    ).toBe(false);
  });

  test("any other library, or a built-in that reads, is opaque", () => {
    for (const source of [
      ":- use_module(library(pure_input)).",
      ":- use_module(library(sgml)).",
      ":- use_module(library(readutil)).",
      ":- use_module(library(unknown_library)).",
      "x :- phrase_from_file(foo, 'a.txt').",
      "x :- load_structure('a.xml', _, []).",
      "x :- read_term(user_input, _, []).",
      "x :- consult('prolog/kinds.pl').",
    ])
      expect(read(source)).toBe(true);
  });
});

describe("recursive listings, autoloaded Prolog libraries and Windows probes", () => {
  test("a recursive listing is recorded as a tree", () => {
    const root = workspace({
      "src/channels.ts": [
        'import { readdirSync } from "node:fs";',
        'export const CHANNELS = readdirSync(new URL("../channels", import.meta.url), { recursive: true }).map(String);',
        'readdirSync(new URL("../plain", import.meta.url));',
      ].join("\n"),
      "channels/kinds/email.json": "",
      "plain/a.json": "",
    });
    for (const runners of RUNNERS) {
      const trace = traced(root, "src/channels.ts", "CHANNELS", { runners });
      expect(trace.trees).toEqual(["channels"]);
      expect(trace.directories).toEqual(
        expect.arrayContaining(["channels", "plain"]),
      );
    }
  });

  const prolog = (source: string, files: Record<string, string> = {}) => {
    const root = workspace({
      "prolog/kinds.pl": `:- module(kinds, [kind/1]).\n${source}\n`,
      "data.csv": "email\n",
      "d/a.txt": "",
      "d.yaml": "a: 1\n",
      ...files,
    });
    return traced(root, "prolog/kinds.pl", "kind/1", { arg: 1 }).opaque;
  };

  test("a library loaded without a directive is judged by what was loaded", () => {
    expect(prolog("kind(C) :- csv_read_file('data.csv', [row(C)|_]).")).toBe(
      true,
    );
    expect(prolog("kind(C) :- directory_member('d', _, []), C = email.")).toBe(
      true,
    );
    // A runtime without the yaml package (the bundled one) cannot read it at all.
    try {
      expect(prolog("kind(C) :- yaml_read('d.yaml', _), C = email.")).toBe(
        true,
      );
    } catch (error) {
      if (!String(error).includes("Unknown procedure")) throw error;
    }
    // Pure libraries, loaded or autoloaded, are accounted for.
    expect(
      prolog(
        "kind(C) :- sum_list([1], _), msort([b,a], _), aggregate_all(count, member(_, [a]), _), C = email.",
      ),
    ).toBe(false);
  });

  test("libraries under library/ext/<package> are named without it", () => {
    // SWI-Prolog 10 keeps json, clib and other packages there.
    expect(
      readTrace(
        {
          files: [
            "/x/lib/swipl/library/ext/json/http/json.pl",
            "/x/lib/swipl/library/ext/json/json.pl",
            "/x/lib/swipl/library/debug.pl",
          ],
          directories: [],
          opaque: false,
        },
        "prolog",
        "/w",
      )?.opaque,
    ).toBe(false);
    expect(
      readTrace(
        {
          files: ["/x/lib/swipl/library/ext/clib/process.pl"],
          directories: [],
          opaque: false,
        },
        "prolog",
        "/w",
      )?.opaque,
    ).toBe(true);
  });

  test("a system file outside the library directory is opaque", () => {
    const other = workspace({ "elsewhere.pl": ":- module(elsewhere, []).\n" });
    expect(
      prolog(`:- use_module('${other}/elsewhere.pl').\nkind(email).`),
    ).toBe(true);
  });

  test("a Python read records the C-bound path probes of ntpath", () => {
    // ntpath binds exists, isfile and isdir without os.stat on Windows; a
    // stand-in that never calls os.stat plays that binding.
    const script = [
      PYTHON_TRACE_PRELUDE,
      "import json, os, sys",
      "import posixpath",
      "originals = [(posixpath, n, getattr(posixpath, n)) for n in ('exists', 'isfile', 'isdir', 'lexists')]",
      "for n in ('exists', 'isfile', 'isdir', 'lexists'):",
      "    setattr(posixpath, n, lambda p: True)",
      "_kibi_originals.clear()",
      "for n in ('exists', 'isfile', 'isdir', 'lexists'):",
      "    _kibi_probe(posixpath, n)",
      "os.path.exists('probe-exists.json'); os.path.isfile('probe-file.json'); os.path.isdir('probe-dir'); os.path.lexists('probe-lexists')",
      "trace = _kibi_trace_finish()",
      "print(json.dumps({'files': [os.path.basename(f) for f in trace['files']], 'restored': [getattr(o, n)('x') for o, n, _ in originals]}))",
    ].join("\n");
    const run = spawnSync("python3", ["-I", "-c", script], {
      encoding: "utf8",
    });
    const out = JSON.parse(run.stdout) as {
      files: string[];
      restored: boolean[];
    };
    expect(out.files).toEqual(
      expect.arrayContaining([
        "probe-exists.json",
        "probe-file.json",
        "probe-dir",
        "probe-lexists",
      ]),
    );
    // The stand-ins are put back, not the wrappers.
    expect(out.restored).toEqual([true, true, true, true]);
  });
});
