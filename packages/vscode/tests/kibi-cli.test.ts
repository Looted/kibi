import { afterEach, describe, expect, test } from "bun:test";
import { type KibiExec, isCmdSafeArgument, queryKibi } from "../src/kibiCli";

const originalPlatform = process.platform;
const setPlatform = (value: NodeJS.Platform) =>
  Object.defineProperty(process, "platform", { value });

afterEach(() => setPlatform(originalPlatform));

/** Every candidate fails, so all of them are tried and recorded. */
async function attempts(args: string[]) {
  const calls: Array<Parameters<KibiExec>> = [];
  const result = await queryKibi(args, "/ws", async (...call) => {
    calls.push(call);
    throw new Error("unavailable");
  });
  expect(result).toBeUndefined();
  return calls;
}

const query = (id: string) => ["query", "--relationships", id];
const options = {
  cwd: "/ws",
  encoding: "utf8" as const,
  timeout: 10000,
};

describe("isCmdSafeArgument", () => {
  test.each([
    "SYM-mcp-find-kibi-mcp-in-path",
    "REQ-001",
    "a.b_c:d#e/f",
    "--format",
  ])("accepts %p", (arg) => {
    expect(isCmdSafeArgument(arg)).toBe(true);
  });

  test.each([..."&|<>^%!\"'() ;,=`$*?\\\n\r\t"].map((c) => `a${c}b`))(
    "refuses %p",
    (arg) => {
      expect(isCmdSafeArgument(arg)).toBe(false);
    },
  );

  test("refuses an empty argument", () => {
    expect(isCmdSafeArgument("")).toBe(false);
  });
});

describe("queryKibi candidates", () => {
  test("on Windows a plain id also tries the kibi.cmd shim through a shell", async () => {
    setPlatform("win32");
    const args = query("SYM-a");

    expect(await attempts(args)).toEqual([
      ["kibi", args, options],
      [
        "kibi.cmd",
        args,
        {
          ...options,
          shell: true,
          env: { ...process.env, NoDefaultCurrentDirectoryInExePath: "1" },
        },
      ],
      ["bun", ["run", "packages/cli/bin/kibi", ...args], options],
    ] as never);
  });

  test.each(["a&calc", 'a"b', "a b", "%PATH%"])(
    "on Windows the id %p never reaches a shell",
    async (id) => {
      setPlatform("win32");

      const calls = await attempts(query(id));

      expect(calls.map(([file]) => file)).toEqual(["kibi", "bun"]);
      expect(calls.some(([, , used]) => "shell" in used)).toBe(false);
    },
  );

  test.each(["linux", "darwin"] as const)(
    "never uses a shell on %s",
    async (os) => {
      setPlatform(os);

      const calls = await attempts(query("SYM-a"));

      expect(calls.map(([file]) => file)).toEqual(["kibi", "bun"]);
      expect(calls.some(([, , used]) => "shell" in used)).toBe(false);
    },
  );

  test("returns the shim's answer when kibi.exe is missing", async () => {
    setPlatform("win32");
    const answer = await queryKibi<number[]>(
      query("SYM-a"),
      "/ws",
      async (file) => {
        if (file !== "kibi.cmd") throw new Error("unavailable");
        return "[1]";
      },
    );

    expect(answer).toEqual([1]);
  });
});
