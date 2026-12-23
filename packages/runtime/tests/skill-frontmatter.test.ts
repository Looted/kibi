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
