import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  bundledSkillsDirectory,
  registerKibiSkills,
  skillDirectorySource,
} from "../src/kibi-skills.js";

const DIRECTORY = "/pkg/skills";

describe("bundledSkillsDirectory", () => {
  test("is the skills directory next to the source or build directory", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-oc-skills-"));
    try {
      fs.mkdirSync(path.join(root, "dist"));
      expect(bundledSkillsDirectory(path.join(root, "dist"))).toBeUndefined();
      fs.mkdirSync(path.join(root, "skills"));
      expect(bundledSkillsDirectory(path.join(root, "dist"))).toBe(
        path.join(root, "skills"),
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("finds the skills this package ships, each named as its directory", () => {
    const directory = bundledSkillsDirectory();
    expect(directory).toBeDefined();
    const ids = fs
      .readdirSync(directory as string)
      .filter((name) => !name.startsWith("."));
    expect(ids).toContain("kibi-usage");
    expect(ids).toContain("kibi-decisions");
    for (const id of ids) {
      const text = fs.readFileSync(
        path.join(directory as string, id, "SKILL.md"),
        "utf8",
      );
      expect(text).toMatch(new RegExp(`^name: ${id}$`, "m"));
      expect(text).toMatch(/^description: /m);
    }
  });
});

describe("registerKibiSkills", () => {
  test("adds the directory to a config with no skills setting", () => {
    const config: Record<string, unknown> = { model: "x" };
    expect(registerKibiSkills(config, DIRECTORY)).toBe(true);
    expect(config).toEqual({ model: "x", skills: { paths: [DIRECTORY] } });
  });

  test("adds the directory to the paths of an object setting", () => {
    const config: Record<string, unknown> = {
      skills: { urls: ["https://x.dev/"] },
    };
    registerKibiSkills(config, DIRECTORY);
    expect(config.skills).toEqual({
      urls: ["https://x.dev/"],
      paths: [DIRECTORY],
    });
    registerKibiSkills(config, DIRECTORY);
    expect(config.skills).toEqual({
      urls: ["https://x.dev/"],
      paths: [DIRECTORY],
    });
    const named: Record<string, unknown> = { skills: { paths: ["./a"] } };
    registerKibiSkills(named, DIRECTORY);
    expect(named.skills).toEqual({ paths: ["./a", DIRECTORY] });
  });

  test("leaves a setting of an unknown shape, a non-object config and a missing directory alone", () => {
    // OpenCode's configuration has no list form of `skills`.
    const list: Record<string, unknown> = { skills: ["./mine"] };
    expect(registerKibiSkills(list, DIRECTORY)).toBe(false);
    expect(list.skills).toEqual(["./mine"]);
    const odd: Record<string, unknown> = { skills: "somewhere" };
    expect(registerKibiSkills(odd, DIRECTORY)).toBe(false);
    expect(odd.skills).toBe("somewhere");
    const badPaths: Record<string, unknown> = { skills: { paths: "x" } };
    expect(registerKibiSkills(badPaths, DIRECTORY)).toBe(false);
    expect(registerKibiSkills(null, DIRECTORY)).toBe(false);
    expect(registerKibiSkills([], DIRECTORY)).toBe(false);
    const config: Record<string, unknown> = {};
    expect(registerKibiSkills(config, undefined)).toBe(
      bundledSkillsDirectory() !== undefined,
    );
  });
});

describe("skillDirectorySource", () => {
  test("is the directory source OpenCode v2's skill domain takes", () => {
    expect(skillDirectorySource(DIRECTORY)).toEqual({
      type: "directory",
      path: DIRECTORY,
    });
  });
});
