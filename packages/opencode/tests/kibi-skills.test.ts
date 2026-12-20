import { afterEach, describe, expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  bundledSkills,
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

describe("bundledSkills", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0))
      fs.rmSync(root, { recursive: true, force: true });
  });
  const skills = (files: Record<string, string>) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-oc-bundled-"));
    roots.push(root);
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.join(root, name), { recursive: true });
      fs.writeFileSync(path.join(root, name, "SKILL.md"), text);
    }
    return root;
  };

  test("lists the named skills by id, with their description, location and body", () => {
    const root = skills({
      b: "---\nname: beta\ndescription: Second one\n---\nBody B\n",
      a: "---\r\nname: alpha\r\ndescription: First\r\n---\r\nBody A\r\n",
    });
    expect(bundledSkills(root)).toStrictEqual([
      {
        id: "alpha",
        name: "alpha",
        description: "First",
        path: path.join(root, "a", "SKILL.md"),
        content: "Body A\r\n",
      },
      {
        id: "beta",
        name: "beta",
        description: "Second one",
        path: path.join(root, "b", "SKILL.md"),
        content: "Body B\n",
      },
    ]);
  });

  test("leaves out what is not a named skill", () => {
    const root = skills({
      noname: "---\ndescription: d\n---\nbody\n",
      emptyname: "---\nname:   \n---\nbody\n",
      nofront: "name: x\nplain text\n",
      late: "intro\n---\nname: late\n---\nbody\n",
      ok: "---\nname: ok\n---\nbody\n",
    });
    fs.mkdirSync(path.join(root, "nothing-here"));
    fs.writeFileSync(path.join(root, "stray.txt"), "x");
    expect(bundledSkills(root).map((skill) => skill.id)).toStrictEqual(["ok"]);
  });

  test("a skill with no description has none, and may end at its closing rule", () => {
    const root = skills({ bare: "---\nname: bare\n---" });
    expect(bundledSkills(root)).toStrictEqual([
      {
        id: "bare",
        name: "bare",
        path: path.join(root, "bare", "SKILL.md"),
        content: "",
      },
    ]);
  });

  test("trims unquoted values", () => {
    const root = skills({
      pad: "---\nname:   padded  \ndescription:\tspaced \t\n---\nx\n",
    });
    const [skill] = bundledSkills(root);
    expect(skill?.id).toBe("padded");
    expect(skill?.description).toBe("spaced");
  });

  test("reads quoted and padded values as their text", () => {
    const root = skills({
      one: '---\nname:  "quoted \\"name\\""  \ndescription: \'single quoted\'\n---\nx\n',
      two: "---\nname: 123\ndescription: say 'hi'\n---\nx\n",
      three: "---\nname: unclosed\ndescription: 'a' b\n---\nx\n",
      four: '---\nname: broken\ndescription: "no end\n---\nx\n',
    });
    const byId = new Map(bundledSkills(root).map((skill) => [skill.id, skill]));
    expect([...byId.keys()].sort()).toStrictEqual(
      ['quoted "name"', "123", "broken", "unclosed"].sort(),
    );
    expect(byId.get('quoted "name"')?.description).toBe("single quoted");
    expect(byId.get("123")?.description).toBe("say 'hi'");
    expect(byId.get("unclosed")?.description).toBe("'a' b");
    expect(byId.get("broken")?.description).toBe('"no end');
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

  test("a config the directory is already named in, or that names no skills, is left true or untouched", () => {
    const named: Record<string, unknown> = { skills: { paths: [DIRECTORY] } };
    expect(registerKibiSkills(named, DIRECTORY)).toBe(true);
    expect(named.skills).toEqual({ paths: [DIRECTORY] });
    const urls: Record<string, unknown> = { skills: { urls: [] } };
    expect(registerKibiSkills(urls, DIRECTORY)).toBe(true);
  });

  test("without a bundled directory nothing is registered", () => {
    const exists = spyOn(fs, "existsSync").mockReturnValue(false);
    try {
      const config: Record<string, unknown> = { model: "x" };
      expect(registerKibiSkills(config, undefined)).toBe(false);
      expect(config).toStrictEqual({ model: "x" });
    } finally {
      exists.mockRestore();
    }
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
