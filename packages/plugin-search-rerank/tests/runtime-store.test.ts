// executable_for TEST-search-rerank-runtime
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";

import {
  RUNTIME_BINARIES,
  RUNTIME_PACKAGES,
  type RuntimePackage,
  binaryPath,
  runtimeTarballUrl,
} from "../src/config.js";
import {
  HOST_PLATFORM,
  extractTarball,
  installRuntime,
  isRuntimePresent,
  runtimeDirectory,
  runtimeEntry,
  unsupportedPlatform,
} from "../src/runtime-store.js";
import { loadOrt } from "../src/runtime.js";
import { installFake } from "./fake-runtime.js";
import { isolateHome } from "./isolate-home.js";

isolateHome();

type Entry = Readonly<{ name: string; body?: string | Buffer; type?: string }>;

/** A gzipped ustar archive, as the registry serves packages. */
function tarball(entries: readonly Entry[], ended = true): Buffer {
  const blocks: Buffer[] = [];
  for (const { name, body = "", type = "0" } of entries) {
    const data = Buffer.from(body);
    const header = Buffer.alloc(512);
    header.write(name, 0);
    header.write(`${data.length.toString(8).padStart(11, "0")}\0`, 124);
    header.write(type, 156);
    blocks.push(header, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  if (ended) blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

const PLATFORM = "linux-arm64";
const binaries = Object.entries(
  RUNTIME_BINARIES[PLATFORM] as Record<string, number>,
).map(([name, size]) => ({
  name: `package/${binaryPath(PLATFORM, name)}`,
  body: Buffer.alloc(size),
}));
const NODE_ENTRIES: Entry[] = [
  { name: "package/package.json", body: "{}" },
  {
    name: "package/dist/index.js",
    body: 'exports.InferenceSession = {}; exports.common = require("onnxruntime-common").name;',
  },
  // Exactly one block, so no padding follows.
  { name: "package/dist/binding.js", body: " ".repeat(512), type: "\0" },
  { name: "package/dist/link.js", body: "x", type: "2" },
  { name: "package/script/install.js", body: "throw 1" },
  { name: "package/bin/napi-v6/linux/x64/onnxruntime_binding.node", body: "x" },
  ...binaries,
];
const COMMON_ENTRIES: Entry[] = [
  {
    name: "package/package.json",
    body: JSON.stringify({ exports: { require: "./dist/cjs/index.js" } }),
  },
  { name: "package/dist/cjs/index.js", body: 'exports.name = "common";' },
  { name: "package/dist/esm/index.js", body: "export {};" },
];

const archives = {
  "onnxruntime-node": tarball(NODE_ENTRIES),
  "onnxruntime-common": tarball(COMMON_ENTRIES),
};
const pin = (name: keyof typeof archives, body = archives[name]) => ({
  ...(RUNTIME_PACKAGES.find((entry) => entry.name === name) as RuntimePackage),
  size: body.length,
  integrity: `sha512-${createHash("sha512").update(body).digest("base64")}`,
});
const PACKAGES = [pin("onnxruntime-node"), pin("onnxruntime-common")];

function serve(override: Partial<Record<string, Response>> = {}) {
  const asked: string[] = [];
  const fetcher = (async (url: string) => {
    asked.push(url);
    const name = url.includes("/onnxruntime-node/")
      ? "onnxruntime-node"
      : "onnxruntime-common";
    return override[name] ?? new Response(new Uint8Array(archives[name]));
  }) as unknown as typeof fetch;
  return { asked, fetcher };
}

let cache: string;
let directory: string;
beforeEach(() => {
  cache = mkdtempSync(path.join(os.tmpdir(), "rerank-runtime-"));
  directory = runtimeDirectory({ XDG_CACHE_HOME: cache }, PLATFORM);
});
afterEach(() => rmSync(cache, { recursive: true, force: true }));

const install = (
  fetcher: typeof fetch,
  packages: readonly RuntimePackage[] = PACKAGES,
) =>
  installRuntime(directory, {
    fetch: fetcher,
    packages,
    platform: PLATFORM,
  });
const left = () =>
  existsSync(path.join(cache, "kibi", "runtimes"))
    ? readdirSync(path.join(cache, "kibi", "runtimes"))
    : [];

describe("the pinned runtime", () => {
  test("is in no install: no package depends on it and the lockfile has none", () => {
    const read = (file: string) =>
      readFileSync(path.join(import.meta.dir, "..", file), "utf8");
    expect(read("package.json")).not.toContain('"onnxruntime');
    expect(read("../../bun.lock")).not.toContain("onnxruntime");
  });

  test("pins one version of each package and its tarball's sha512", () => {
    expect(
      RUNTIME_PACKAGES.map(({ name, size, integrity }) => [
        runtimeTarballUrl(name),
        size,
        integrity,
      ]),
    ).toEqual([
      [
        "https://registry.npmjs.org/onnxruntime-node/-/onnxruntime-node-1.31.1.tgz",
        115_391_311,
        "sha512-ijnSghbDHVWaQ2nDPmVccPlCHI8kH1Mx1aJ4a/qzRP16bBcVs4E3EqZQKZCkhWnbqN1tuQWxagimFtDpbPYYQw==",
      ],
      [
        "https://registry.npmjs.org/onnxruntime-common/-/onnxruntime-common-1.31.1.tgz",
        72_322,
        "sha512-F+nnYNiQtmNJ95V6R/isBJqiVpdANCrsMEg1OaF+Bkbl3GAtzWLR7Ng17Ld0QtYtYJyotOHPJzOQn1Y6PLZjpg==",
      ],
    ]);
  });

  test("takes only the entry, its JavaScript and this platform's CPU binaries", () => {
    const [node, common] = RUNTIME_PACKAGES as [RuntimePackage, RuntimePackage];
    const wanted = (platform: string) =>
      [
        "package/package.json",
        "package/dist/backend.js",
        "package/dist/backend.js.map",
        "package/dist/cjs/index.js",
        "package/script/install.js",
        "package/bin/napi-v6/linux/x64/libonnxruntime.so.1",
        "package/bin/napi-v6/linux/x64/onnxruntime_binding.node",
        "package/bin/napi-v6/linux/x64/libonnxruntime_providers_cuda.so",
        "package/bin/napi-v6/win32/x64/onnxruntime.dll",
        "package/bin/napi-v6/win32/x64/DirectML.dll",
        "package/bin/napi-v6/darwin/arm64/libonnxruntime.1.31.1.dylib",
        "package/bin/napi-v6/darwin/arm64/libonnxruntime.1.dylib",
        "xpackage/package.json",
      ].filter((entry) => node.wanted(entry, platform));
    const js = ["package/package.json", "package/dist/backend.js"];
    expect(wanted("linux-x64")).toEqual([
      ...js,
      "package/bin/napi-v6/linux/x64/libonnxruntime.so.1",
      "package/bin/napi-v6/linux/x64/onnxruntime_binding.node",
    ]);
    expect(wanted("win32-x64")).toEqual([
      ...js,
      "package/bin/napi-v6/win32/x64/onnxruntime.dll",
    ]);
    expect(wanted("darwin-arm64")).toEqual([
      ...js,
      "package/bin/napi-v6/darwin/arm64/libonnxruntime.1.dylib",
    ]);
    expect(wanted("darwin-x64")).toEqual(js);
    for (const [entry, expected] of [
      ["package/package.json", true],
      ["package/dist/cjs/index.js", true],
      ["package/dist/cjs/package.json", true],
      ["package/dist/cjs/index.js.map", false],
      ["package/dist/cjs/index.d.ts", false],
      ["package/dist/esm/index.js", false],
      ["package/dist/cjs/../../x.js", false],
      ["xpackage/package.json", false],
    ] as const)
      expect(common.wanted(entry, "linux-x64")).toBe(expected);
  });

  test("pins each platform's CPU binaries by size and the file it loads", () => {
    const linux = "libonnxruntime.so.1";
    const binding = "onnxruntime_binding.node";
    expect(RUNTIME_BINARIES).toEqual({
      "linux-x64": { [linux]: 47_552_704, [binding]: 519_712 },
      "linux-arm64": { [linux]: 25_266_408, [binding]: 551_752 },
      "win32-x64": { "onnxruntime.dll": 31_736_672, [binding]: 358_200 },
      "win32-arm64": { "onnxruntime.dll": 32_835_936, [binding]: 504_160 },
      "darwin-arm64": {
        "libonnxruntime.1.dylib": 45_331_560,
        [binding]: 323_512,
      },
    });
    expect(runtimeEntry("/c")).toBe(
      "/c/node_modules/onnxruntime-node/dist/index.js",
    );
  });

  test("has a build for every platform but the Intel Mac", () => {
    for (const platform of [
      "linux-x64",
      "linux-arm64",
      "win32-x64",
      "win32-arm64",
      "darwin-arm64",
    ])
      expect(unsupportedPlatform(platform)).toBeUndefined();
    expect(unsupportedPlatform("darwin-x64")).toBe(
      "onnxruntime-node 1.31.1 has no build for darwin-x64",
    );
    expect(unsupportedPlatform("toString")).toContain("no build");
    expect(HOST_PLATFORM).toBe(`${process.platform}-${process.arch}`);
    expect(runtimeDirectory({ XDG_CACHE_HOME: "/c" }, "win32-x64")).toBe(
      "/c/kibi/runtimes/onnxruntime-node-1.31.1-win32-x64",
    );
    expect(runtimeDirectory({ XDG_CACHE_HOME: "/c" })).toEndWith(HOST_PLATFORM);
  });

  test("is present only with the entry and every binary at its size", () => {
    expect(isRuntimePresent(directory, PLATFORM)).toBe(false);
    installFake(directory, PLATFORM);
    expect(isRuntimePresent(directory, PLATFORM)).toBe(true);
    expect(isRuntimePresent(directory, "darwin-x64")).toBe(false);
    const [name] = Object.keys(RUNTIME_BINARIES[PLATFORM] as object);
    truncateSync(
      path.join(
        directory,
        "node_modules/onnxruntime-node",
        binaryPath(PLATFORM, name as string),
      ),
      1,
    );
    expect(isRuntimePresent(directory, PLATFORM)).toBe(false);
    installFake(directory, PLATFORM);
    rmSync(runtimeEntry(directory));
    expect(isRuntimePresent(directory, PLATFORM)).toBe(false);
  });
});

describe("installing the runtime", () => {
  test("verifies, writes only what the platform needs and can be loaded", async () => {
    const { asked, fetcher } = serve();
    await install(fetcher);
    expect(asked).toEqual([
      runtimeTarballUrl("onnxruntime-node"),
      runtimeTarballUrl("onnxruntime-common"),
    ]);
    expect(isRuntimePresent(directory, PLATFORM)).toBe(true);
    expect(left()).toEqual([path.basename(directory)]);
    expect(readdirSync(directory)).toEqual(["node_modules"]);
    const node = path.join(directory, "node_modules", "onnxruntime-node");
    expect(readdirSync(node).sort()).toEqual(["bin", "dist", "package.json"]);
    expect(readdirSync(path.join(node, "dist")).sort()).toEqual([
      "binding.js",
      "index.js",
    ]);
    expect(readdirSync(path.join(node, "bin/napi-v6/linux"))).toEqual([
      "arm64",
    ]);
    expect(readFileSync(path.join(node, "dist/binding.js"), "utf8")).toBe(
      " ".repeat(512),
    );
    expect(statSync(path.join(node, "dist/index.js")).mode & 0o777).toBe(0o600);
    expect(statSync(path.join(node, "dist")).mode & 0o777).toBe(0o700);
    expect(loadOrt(directory) as unknown).toMatchObject({ common: "common" });
    // A second install asks for nothing.
    await install(fetcher);
    expect(asked).toHaveLength(2);
  });

  test("replaces an incomplete tree", async () => {
    installFake(directory, PLATFORM);
    rmSync(runtimeEntry(directory));
    writeFileSync(path.join(directory, "stale"), "");
    await install(serve().fetcher);
    expect(isRuntimePresent(directory, PLATFORM)).toBe(true);
    expect(existsSync(path.join(directory, "stale"))).toBe(false);
  });

  for (const [what, response] of [
    ["another tarball", new Response(new Uint8Array(tarball([])))],
    ["an HTTP failure", new Response("no", { status: 503 })],
  ] as const) {
    test(`installs nothing from ${what}`, async () => {
      const { fetcher } = serve({ "onnxruntime-common": response });
      await expect(install(fetcher)).rejects.toThrow("onnxruntime-common");
      expect(left()).toEqual([]);
    });
  }

  test("reads no entry before every tarball is verified", async () => {
    // Its digest is pinned, but it is not an archive: reading it would fail.
    const broken = Buffer.from("not an archive");
    const { fetcher } = serve({
      "onnxruntime-node": new Response(new Uint8Array(broken)),
      "onnxruntime-common": new Response("tampered"),
    });
    await expect(
      install(fetcher, [pin("onnxruntime-node", broken), PACKAGES[1] as never]),
    ).rejects.toThrow("onnxruntime-common");
    expect(left()).toEqual([]);
  });

  test("installs nothing when a binary is missing from the archive", async () => {
    const short = tarball(NODE_ENTRIES.slice(0, -1));
    const { fetcher } = serve({
      "onnxruntime-node": new Response(new Uint8Array(short)),
    });
    await expect(
      install(fetcher, [
        pin("onnxruntime-node", short),
        PACKAGES[1] as RuntimePackage,
      ]),
    ).rejects.toThrow(`lack the files of ${PLATFORM}`);
    expect(left()).toEqual([]);
  });

  test("asks for nothing on a platform without a build", async () => {
    const { asked, fetcher } = serve();
    await expect(
      installRuntime(directory, { fetch: fetcher, platform: "darwin-x64" }),
    ).rejects.toThrow("no build for darwin-x64");
    expect(asked).toEqual([]);
  });

  test("uses the pinned packages and this platform unless told otherwise", async () => {
    const { asked, fetcher } = serve();
    const host = runtimeDirectory({ XDG_CACHE_HOME: cache });
    await expect(installRuntime(host, { fetch: fetcher })).rejects.toThrow(
      "does not match the pinned digest",
    );
    expect(asked).toEqual([runtimeTarballUrl("onnxruntime-node")]);
  });

  test("reports an archive that is cut short or unreadable", async () => {
    const file = path.join(cache, "cut.tgz");
    writeFileSync(file, tarball([{ name: "package/a", body: "a" }], false));
    const out = path.join(cache, "out");
    await expect(extractTarball(file, out, () => true)).rejects.toThrow(
      "cut short",
    );
    writeFileSync(file, "plain text");
    await expect(extractTarball(file, out, () => true)).rejects.toThrow();
    await expect(
      extractTarball(path.join(cache, "none"), out, () => true),
    ).rejects.toThrow("ENOENT");
  });
});

describe("installers that run together", () => {
  const taken = (code: string) =>
    Object.assign(new Error(code), { code }) as NodeJS.ErrnoException;
  /** A finished install of another process, told apart by a file of its own. */
  const finish = () => {
    installFake(directory, PLATFORM);
    writeFileSync(path.join(directory, "theirs"), "");
  };
  const run = (
    rename: typeof renameSync,
    onProgress?: () => void,
    fetcher = serve().fetcher,
  ) =>
    installRuntime(directory, {
      fetch: fetcher,
      packages: PACKAGES,
      platform: PLATFORM,
      rename,
      ...(onProgress ? { onProgress } : {}),
    });
  const theirs = () => existsSync(path.join(directory, "theirs"));

  test("keeps the install that finished first", async () => {
    const { fetcher } = serve();
    let progress = 0;
    await run(
      renameSync,
      () => {
        progress += 1;
        finish();
      },
      fetcher,
    );
    expect(progress).toBeGreaterThan(1);
    expect(theirs()).toBe(true);
    expect(left()).toEqual([path.basename(directory)]);
  });

  test("both succeed when started at once", async () => {
    await Promise.all([install(serve().fetcher), install(serve().fetcher)]);
    expect(isRuntimePresent(directory, PLATFORM)).toBe(true);
    expect(left()).toEqual([path.basename(directory)]);
  });

  test("puts back an install that finished as it was moved aside", async () => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, "incomplete"), "");
    await run(((from: string, to: string) => {
      if (to.endsWith(".old.part")) finish();
      renameSync(from, to);
    }) as typeof renameSync);
    expect(theirs()).toBe(true);
    expect(left()).toEqual([path.basename(directory)]);
  });

  test("goes on when another installer moved the broken tree first", async () => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, "incomplete"), "");
    await run(((from: string, to: string) => {
      if (to.endsWith(".old.part")) {
        rmSync(from, { recursive: true });
        throw taken("ENOENT");
      }
      renameSync(from, to);
    }) as typeof renameSync);
    expect(isRuntimePresent(directory, PLATFORM)).toBe(true);
    expect(left()).toEqual([path.basename(directory)]);
  });

  test("takes a destination that is there for another's win", async () => {
    for (const code of ["EEXIST", "EPERM", "EACCES"]) {
      finish();
      rmSync(runtimeEntry(directory));
      await run(((from: string, to: string) => {
        if (to !== directory) return renameSync(from, to);
        finish();
        throw taken(code);
      }) as typeof renameSync);
      expect(theirs()).toBe(true);
      rmSync(directory, { recursive: true });
    }
  });

  test("installs with one rename and never moves a finished install", async () => {
    const moved: [string, string][] = [];
    const recording = ((from: string, to: string) => {
      moved.push([from, to]);
      renameSync(from, to);
    }) as typeof renameSync;
    await run(recording);
    expect(moved).toEqual([[expect.stringMatching(/\.part$/), directory]]);

    rmSync(directory, { recursive: true });
    moved.length = 0;
    await run(recording, finish);
    expect(moved).toEqual([[expect.stringMatching(/\.part$/), directory]]);
    expect(theirs()).toBe(true);
  });

  test("moves nothing more once it has put a finished install back", async () => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, "incomplete"), "");
    const moved: string[] = [];
    await run(((from: string, to: string) => {
      if (to.endsWith(".old.part")) finish();
      moved.push(to.endsWith(".old.part") ? "aside" : "into place");
      renameSync(from, to);
    }) as typeof renameSync);
    expect(moved).toEqual(["into place", "aside", "into place"]);
    expect(theirs()).toBe(true);
  });

  /** Renames for real, except that the first move into place fails. */
  const failingOnce = (code: string) => {
    let failed = false;
    return ((from: string, to: string) => {
      if (!failed && to === directory) {
        failed = true;
        throw taken(code);
      }
      renameSync(from, to);
    }) as typeof renameSync;
  };

  test("does not take another failure for a win because a tree is there", async () => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, "incomplete"), "");
    await expect(run(failingOnce("EIO"))).rejects.toThrow("EIO");
    expect(left()).toEqual([path.basename(directory)]);
  });

  test("reports a refused rename when nothing is at the destination", async () => {
    for (const code of ["ENOTEMPTY", "EEXIST", "EPERM", "EACCES"]) {
      await expect(run(failingOnce(code))).rejects.toThrow(code);
      expect(left()).toEqual([]);
    }
  });

  test("reports any other rename failure", async () => {
    await expect(
      run((() => {
        throw taken("EPERM");
      }) as typeof renameSync),
    ).rejects.toThrow("EPERM");
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, "incomplete"), "");
    await expect(
      run(((_: string, to: string) => {
        throw taken(to === directory ? "ENOTEMPTY" : "EIO");
      }) as typeof renameSync),
    ).rejects.toThrow("EIO");
    expect(left()).toEqual([path.basename(directory)]);
  });
});

describe("an archive entry that names a place outside", () => {
  test("is refused even when its parent steps stay inside", async () => {
    const file = path.join(cache, "bad.tgz");
    const out = path.join(cache, "out");
    writeFileSync(file, tarball([{ name: "package/dist/../x", body: "x" }]));
    await expect(extractTarball(file, out, () => true)).rejects.toThrow(
      "leaves its directory",
    );
    expect(existsSync(out)).toBe(false);
  });

  test("is refused, and nothing is written", async () => {
    const file = path.join(cache, "bad.tgz");
    const out = path.join(cache, "out");
    for (const name of [
      "package/../escaped",
      "package/dist/..",
      "package/dist\\..\\..\\escaped.js",
      "package//etc/escaped",
      "package/",
    ]) {
      writeFileSync(file, tarball([{ name, body: "x" }]));
      await expect(extractTarball(file, out, () => true)).rejects.toThrow(
        "leaves its directory",
      );
    }
    expect(existsSync(path.join(cache, "escaped"))).toBe(false);
    expect(existsSync(out)).toBe(false);
  });
});
