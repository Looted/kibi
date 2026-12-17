import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkCodexHookTrust } from "../../src/commands/doctor.js";
import {
  codexHome,
  readCodexHookTrust,
} from "../../src/plugins/codex-hook-trust.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

function config(text: string): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-codex-trust-"));
  roots.push(root);
  const file = path.join(root, "config.toml");
  writeFileSync(file, text);
  return file;
}

const hook = (event: string, hash = "sha256:abc") =>
  `[hooks.state."kibi-codex@kibi:hooks/hooks.json:${event}:0:0"]\ntrusted_hash = "${hash}"\ntrusted_content_hash = "sha256:def"\n`;
const PLUGIN = '[plugins."kibi-codex@kibi"]\nenabled = true\n';

describe("codexHome", () => {
  test("is CODEX_HOME, else ~/.codex", () => {
    expect(codexHome({ CODEX_HOME: "/c" }, "/h")).toBe("/c");
    expect(codexHome({ CODEX_HOME: "" }, "/h")).toBe(path.join("/h", ".codex"));
    expect(codexHome({}, "/h")).toBe(path.join("/h", ".codex"));
    expect(typeof codexHome()).toBe("string");
  });
});

describe("readCodexHookTrust", () => {
  test("is undefined without a readable config file", () => {
    expect(readCodexHookTrust("/nonexistent/config.toml")).toBeUndefined();
    const dir = mkdtempSync(path.join(tmpdir(), "kibi-codex-trust-"));
    roots.push(dir);
    expect(readCodexHookTrust(dir)).toBeUndefined();
  });

  test("counts the trusted Kibi hooks of an enabled plugin", () => {
    const file = config(
      `model = "x"\n${PLUGIN}\n${hook("pre_tool_use")}\n${hook("stop")}\n[hooks.state."other@m:hooks/hooks.json:stop:0:0"]\ntrusted_hash = "sha256:z"\n[hooks.state."kibi-codex@kibi:hooks/hooks.json:session_start:0:0"]\nenabled = true\n`,
    );
    expect(readCodexHookTrust(file)).toEqual({
      configPath: file,
      installed: true,
      trustedHooks: 2,
    });
  });

  test("ignores a disabled or other plugin and tolerates CRLF and comments", () => {
    const file = config(
      '[plugins."kibi-codex@kibi"] # note\r\nenabled = false\r\n[plugins."other@m"]\r\nenabled = true\r\n[[array]]\r\n',
    );
    expect(readCodexHookTrust(file)).toEqual({
      configPath: file,
      installed: false,
      trustedHooks: 0,
    });
  });
});

describe("checkCodexHookTrust", () => {
  const trust = (installed: boolean, trustedHooks: number) => ({
    configPath: "/c/config.toml",
    installed,
    trustedHooks,
  });

  test("is quiet when the plugin is not enabled or the config is absent", () => {
    for (const input of [undefined, trust(false, 0)]) {
      const result = checkCodexHookTrust(input);
      expect(result.passed).toBe(true);
      expect(result.warning).toBeUndefined();
      expect(result.message).toContain("not enabled");
    }
  });

  test("warns when an enabled plugin has no trusted hook, with the way to trust them", () => {
    const result = checkCodexHookTrust(trust(true, 0));
    expect(result.passed).toBe(true);
    expect(result.warning).toBe(true);
    expect(result.message).toContain("none of its hooks is trusted");
    expect(result.remediation).toContain("Trust all and continue");
    expect(result.remediation).toContain("--dangerously-bypass-hook-trust");
  });

  test("warns about a partial trust and passes with all five", () => {
    const partial = checkCodexHookTrust(trust(true, 3));
    expect(partial.warning).toBe(true);
    expect(partial.message).toBe(
      "Only 3 of 5 Kibi hooks are trusted, so Codex skips the rest silently",
    );
    const full = checkCodexHookTrust(trust(true, 5));
    expect(full.warning).toBeUndefined();
    expect(full.message).toContain("5 hooks trusted");
  });

  test("reads the machine's config by default", () => {
    expect(checkCodexHookTrust().passed).toBe(true);
  });
});
