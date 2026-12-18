import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as runtime from "@getkibi/runtime";

import { loadDefaultEnvFile } from "../src/env.js";
import { KIBI_ICONS } from "../src/server/icons.js";
import { resolveEnvFilePath } from "../src/workspace.js";

const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

const LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 308 309"><rect width="308" height="309" rx="64" fill="#1D1E23"/><ellipse cx="113.3" cy="150.9" rx="51.3" ry="51.5" fill="#A2D3F4"/><path d="M228.1 197.8L227.6 165.5H156.5L95.4 165.3V135.1H156.5L227.5 135.1V101.2H252.2V197.8Z" fill="#A2D3F4"/></svg>';

describe("server icon", () => {
  test("is the Kibi mark as a theme-agnostic SVG data URL and a 128px PNG", () => {
    expect(KIBI_ICONS).toHaveLength(2);
    expect(KIBI_ICONS[0]).toStrictEqual({
      src: `data:image/svg+xml;base64,${Buffer.from(LOGO, "utf8").toString("base64")}`,
      mimeType: "image/svg+xml",
      sizes: ["any"],
    });
    const png = KIBI_ICONS[1];
    expect(png?.mimeType).toBe("image/png");
    expect(png?.sizes).toStrictEqual(["128x128"]);
    expect(png?.theme).toBeUndefined();
    const prefix = "data:image/png;base64,";
    expect(png?.src.startsWith(prefix)).toBe(true);
    const bytes = Buffer.from(png?.src.slice(prefix.length) ?? "", "base64");
    // PNG signature, then the IHDR chunk's width and height.
    expect(bytes.subarray(0, 8)).toStrictEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect(bytes.subarray(12, 16).toString("latin1")).toBe("IHDR");
    expect(bytes.readUInt32BE(16)).toBe(128);
    expect(bytes.readUInt32BE(20)).toBe(128);
  });
});

describe("environment loading", () => {
  test("the default load reports every key it loaded", () => {
    const result = (user: string[], project: string[], legacy: string[]) =>
      ({
        keysLoadedFromUser: user,
        keysLoadedFromProject: project,
        keysLoadedFromLegacy: legacy,
        projectEnvPath: "/ws/.env.kibi",
      }) as never;
    const bootstrap = spyOn(runtime, "bootstrapKibiEnvironment");
    spies.push(bootstrap);
    bootstrap.mockReturnValueOnce(result([], [], []));
    expect(loadDefaultEnvFile()).toStrictEqual({
      loaded: false,
      envFilePath: "/ws/.env.kibi",
      keysLoaded: [],
    });
    bootstrap.mockReturnValueOnce(result(["U"], ["P"], ["L"]));
    expect(loadDefaultEnvFile()).toStrictEqual({
      loaded: true,
      envFilePath: "/ws/.env.kibi",
      keysLoaded: ["U", "P", "L"],
    });
  });

  test("an absolute env file name is kept as written", () => {
    expect(resolveEnvFilePath("/a/../.env", "/ws")).toBe("/a/../.env");
    expect(resolveEnvFilePath("x/../.env", "/ws")).toBe("/ws/.env");
  });
});
