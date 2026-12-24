import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { getVscodeMockModule, resetVscodeMock } from "./shared/vscode-mock";

mock.module("vscode", () => getVscodeMockModule());

resetVscodeMock();

const { queryRelationshipsViaCli } = await import("../src/symbolIndex");
const { KibiHoverProvider } = await import("../src/hoverProvider");
const { findKibiMcpInPath } = await import("../src/activation/mcp");

// Real child processes: a stand-in CLI records the arguments each one got.
describe.skipIf(process.platform === "win32")(
  "ids with shell syntax reach the CLI as one argument",
  () => {
    let root: string;
    let log: string;
    let marker: string;
    let hostile: string;
    const originalPath = process.env.PATH;

    beforeAll(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-no-shell-"));
      log = path.join(root, "argv.log");
      marker = path.join(root, "pwned");
      hostile = `a; touch ${marker} $(touch ${marker}) \`touch ${marker}\` "'&|>${marker}`;
      const cli = `#!/usr/bin/env node
const argv = process.argv.slice(2);
require("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify(argv) + "\\n");
const id = argv[2];
process.stdout.write(JSON.stringify(argv[1] === "--relationships"
  ? [{ type: "implements", from: id, to: "REQ-" + id }]
  : {}));
`;
      for (const dir of ["bin", path.join("packages", "cli", "bin")]) {
        fs.mkdirSync(path.join(root, dir), { recursive: true });
        fs.writeFileSync(path.join(root, dir, "kibi"), cli, { mode: 0o755 });
      }
      process.env.PATH = `${path.join(root, "bin")}${path.delimiter}${originalPath}`;
    });

    afterAll(() => {
      process.env.PATH = originalPath;
      fs.rmSync(root, { recursive: true, force: true });
    });

    const received = (): string[][] => {
      const lines = fs.readFileSync(log, "utf8").trim().split("\n");
      fs.rmSync(log);
      return lines.map((line) => JSON.parse(line) as string[]);
    };

    test("the kibi-mcp lookup finds the server on PATH", () => {
      const server = path.join(root, "bin", "kibi-mcp");
      fs.writeFileSync(server, "#!/bin/sh\n", { mode: 0o755 });

      expect(findKibiMcpInPath()).toBe(server);
    });

    test("the relationship query behind the Code Lens", () => {
      expect(queryRelationshipsViaCli(hostile, root)).toEqual([
        { type: "implements", from: hostile, to: `REQ-${hostile}` },
      ]);
      expect(received()).toEqual([
        ["query", "--relationships", hostile, "--format", "json"],
      ]);
      expect(fs.existsSync(marker)).toBe(false);
    });

    const hover = async (workspace: string) => {
      const provider = new KibiHoverProvider(
        workspace,
        {
          byFile: new Map([
            ["/f.ts", [{ id: hostile, title: "f", sourceLine: 1 }]],
          ]),
        } as never,
        {
          get: () => undefined,
          set: () => undefined,
          getInflight: () => undefined,
          setInflight: () => undefined,
          deleteInflight: () => undefined,
        } as never,
      );

      await provider.provideHover(
        { uri: { fsPath: "/f.ts" } } as never,
        { line: 0, character: 0 } as never,
        { isCancellationRequested: false } as never,
      );
    };

    // The second relationship end is `REQ-…`, so its details are queried.
    const hoverQueries = () => [
      ["query", "--relationships", hostile, "--format", "json"],
      ["query", "req", "--id", `REQ-${hostile}`, "--format", "json"],
    ];

    test("the relationship and entity queries behind a hover", async () => {
      await hover(root);

      expect(received()).toEqual(hoverQueries());
      expect(fs.existsSync(marker)).toBe(false);
    });

    test("a hover outside a source checkout uses kibi from PATH", async () => {
      const plain = path.join(root, "plain");
      fs.mkdirSync(plain);

      await hover(plain);

      expect(received()).toEqual(hoverQueries());
    });
  },
);
