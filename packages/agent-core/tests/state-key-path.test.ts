import { afterEach, describe, expect, test } from "bun:test";
import { stateKeyPath } from "../src/session-state-store.js";

const platform = Object.getOwnPropertyDescriptor(process, "platform");
const on = (value: NodeJS.Platform) =>
  Object.defineProperty(process, "platform", { value, configurable: true });
afterEach(() => {
  if (platform) Object.defineProperty(process, "platform", platform);
});

describe("the workspace spelling that keys hook state", () => {
  test("is one for either case of a Windows drive letter", () => {
    on("win32");
    expect(stateKeyPath("c:\\work\\app")).toBe("C:\\work\\app");
    expect(stateKeyPath("C:\\work\\app")).toBe("C:\\work\\app");
  });

  test("leaves the rest of a Windows path as written", () => {
    on("win32");
    expect(stateKeyPath("\\\\server\\c:")).toBe("\\\\server\\c:");
    expect(stateKeyPath("d:\\Work\\c:\\App")).toBe("D:\\Work\\c:\\App");
  });

  test.each(["linux", "darwin"] as const)("keeps every letter on %s", (os) => {
    on(os);
    expect(stateKeyPath("c:\\work")).toBe("c:\\work");
  });
});
