import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseSkillBundle } from "../src/skill-system/validation.js";

test("an empty front matter block does not read a later rule's body as fields", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "kibi-skill-fm-"));
  try {
    writeFileSync(
      path.join(dir, "SKILL.md"),
      "---\n---\n\nid: from-the-body\nname: Body\ndescription: Body\nversion: 1.0.0\nkibiCompatibility: '*'\n\n---\n\nmore\n",
    );
    expect(() => parseSkillBundle(dir)).toThrow("Missing required skill field");

    writeFileSync(
      path.join(dir, "SKILL.md"),
      "---\nid: s\nname: S\ndescription: S\nversion: 1.0.0\nkibiCompatibility: '*'\n---\nBody\n\n---\n\nmore\n",
    );
    expect(parseSkillBundle(dir).body).toBe("Body\n\n---\n\nmore\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("skill front matter is read after a byte order mark, and only from a mapping", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "kibi-skill-fm-"));
  const skill = path.join(dir, "SKILL.md");
  const fields =
    "id: s\nname: S\ndescription: S\nversion: 1.0.0\nkibiCompatibility: '*'";
  try {
    writeFileSync(skill, `\uFEFF---\n${fields}\n---\nBody\n`);
    expect(parseSkillBundle(dir)).toMatchObject({
      manifest: { id: "s" },
      body: "Body\n",
    });

    for (const text of [`${fields}\n`, "---\n- id\n- name\n---\nBody\n"]) {
      writeFileSync(skill, text);
      expect(() => parseSkillBundle(dir)).toThrow(
        "Missing required skill field",
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
