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

const FIELDS =
  "id: s\nname: S\ndescription: S\nversion: 1.0.0\nkibiCompatibility: '*'";

function withSkill(run: (write: (text: string) => string) => void): void {
  const dir = mkdtempSync(path.join(tmpdir(), "kibi-skill-fm-"));
  try {
    run((text) => {
      writeFileSync(path.join(dir, "SKILL.md"), text);
      return dir;
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test.each([
  [
    "trailing spaces after both lines",
    `---  \n${FIELDS}\n---  \nBody\n`,
    "Body\n",
  ],
  [
    "CRLF line ends",
    `---\r\n${FIELDS.replaceAll("\n", "\r\n")}\r\n---\r\nBody\r\n`,
    "Body\r\n",
  ],
  ["a closing line at the end of the file", `---\n${FIELDS}\n---`, ""],
  ["a `...` closing line", `---\n${FIELDS}\n...\nBody\n`, "Body\n"],
  [
    "a key that starts with dashes",
    `---\n${FIELDS}\n---x: 1\n---\nBody\n`,
    "Body\n",
  ],
  [
    "an empty rule pair in the body",
    `---\n${FIELDS}\n---\n---\n---\n`,
    "---\n---\n",
  ],
])("skill front matter is read with %s", (_name, text, body) => {
  withSkill((write) => {
    expect(parseSkillBundle(write(text))).toMatchObject({
      manifest: { id: "s", description: "S" },
      body,
    });
  });
});

test.each([
  ["text before the block", `intro\n---\n${FIELDS}\n---\n`],
  ["a longer opening rule", `----\n${FIELDS}\n---\n`],
  ["an empty block with trailing spaces", `---  \n---  \n${FIELDS}\n---\n`],
])("skill front matter is not read from %s", (_name, text) => {
  withSkill((write) => {
    expect(() => parseSkillBundle(write(text))).toThrow(
      "Missing required skill field",
    );
  });
});

test("a bare date in skill front matter is a date, not text", () => {
  withSkill((write) => {
    const dir = write(
      `---\n${FIELDS.replace("description: S", "description: 2026-10-07")}\n---\n`,
    );
    expect(() => parseSkillBundle(dir)).toThrow(
      "Missing required skill field: description",
    );
  });
});

for (const [what, line] of [
  ["a line that lost its key", ": stray"],
  ["a null key", "~: stray"],
] as const) {
  test(`skill front matter with ${what} is refused, as the CLI refuses it`, () => {
    withSkill((write) => {
      const dir = write(`---\n${FIELDS}\n${line}\n---\nBody\n`);
      expect(() => parseSkillBundle(dir)).toThrow(
        "incomplete explicit mapping pair",
      );
    });
  });
}
