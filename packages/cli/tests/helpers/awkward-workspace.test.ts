import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, rmSync } from "node:fs";
import path from "node:path";
import {
  LOCALE_VARIABLES,
  MEMBER_FOLDER,
  PATH_FORMS,
  addUntracked,
  createAwkwardRepo,
  deleteLines,
  findProcesses,
  freezeProcesses,
  installKibi,
  pathForms,
  stemDifferingFromId,
  withoutLocale,
  writeRequirement,
  writeSilentPeer,
} from "./awkward-workspace.js";

const roots: string[] = [];
function repo() {
  const created = createAwkwardRepo();
  roots.push(created.root);
  return created;
}
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe("awkward fixture builders", () => {
  test("withoutLocale drops every locale variable and keeps the rest", () => {
    const env = withoutLocale({
      PATH: "/bin",
      ...Object.fromEntries(LOCALE_VARIABLES.map((name) => [name, "C.UTF-8"])),
    });
    expect(env).toEqual({ PATH: "/bin" });
  });

  test("pathForms spells one file three ways", () => {
    expect(PATH_FORMS).toEqual(["relative", "absolute", "backslash"]);
    expect(pathForms("/work/project", "src\\auth/login.ts")).toEqual({
      relative: "src/auth/login.ts",
      absolute: "/work/project/src/auth/login.ts",
      backslash: "src\\auth\\login.ts",
    });
  });

  test("a stem that differs from the id, whatever the id looks like", () => {
    expect(stemDifferingFromId("REQ-key-expiry")).toBe("key-expiry");
    expect(stemDifferingFromId("legacy")).toBe("legacy-file");
  });

  test("requirements default to a file name that is not the id", () => {
    const r = repo();
    const requirement = {
      id: "REQ-key-expiry",
      title: "Keys expire",
      statement: "Keys must expire.",
      frontMatter: ["firmness: firm"],
    };
    expect(writeRequirement(r, requirement)).toBe(
      ".kb/requirements/key-expiry.md",
    );
    expect(r.read(".kb/requirements/key-expiry.md")).toContain(
      "id: REQ-key-expiry\ntitle: Keys expire\nstatus: open\nsemantic_text: Keys must expire.\nfirmness: firm\n---",
    );
    expect(writeRequirement(r, requirement, { stemDiffersFromId: false })).toBe(
      ".kb/requirements/REQ-key-expiry.md",
    );
    expect(
      writeRequirement(r, { ...requirement, frontMatter: undefined }),
    ).toBe(".kb/requirements/key-expiry.md");
  });

  test("Kibi is installed in a member folder by default, or at the root on request", () => {
    const r = repo();
    const entry = path.join(r.root, "cli-entry");
    r.write("cli-entry", "#!/usr/bin/env node\n");
    const bin = installKibi(r, entry);
    expect(bin).toBe(
      path.join(r.root, MEMBER_FOLDER, "node_modules", ".bin", "kibi"),
    );
    expect(lstatSync(bin).isSymbolicLink()).toBe(true);
    expect(existsSync(path.join(r.root, "package.json"))).toBe(false);
    expect(r.read(`${MEMBER_FOLDER}/package.json`)).toContain("@getkibi/cli");
    const rootBin = installKibi(r, entry, { layout: "root" });
    expect(rootBin).toBe(path.join(r.root, "node_modules", ".bin", "kibi"));
  });

  test("a deletion-only edit removes matching lines and nothing else", () => {
    const r = repo();
    r.write("a.ts", "@Roles()\nexport class A {}\n");
    deleteLines(r, "a.ts", /^@Roles/);
    expect(r.read("a.ts")).toBe("export class A {}\n");
  });

  test("files can be left untracked while the rest is committed", () => {
    const r = repo();
    r.write("tracked.ts", "1\n");
    r.commitAll("base");
    addUntracked(r, { "new/untracked.ts": "2\n" });
    expect(r.git("status", "--short").trim()).toBe("?? new/");
    expect(r.git("ls-files").trim()).toBe("tracked.ts");
  });

  test("a silent peer stays alive and can be frozen and resumed", async () => {
    const r = repo();
    const script = writeSilentPeer(path.join(r.root, "peer"));
    const child = Bun.spawn(["node", script], {
      stdin: "pipe",
      stdout: "pipe",
    });
    try {
      expect(findProcesses(script)).toContain(child.pid);
      const thaw = freezeProcesses([child.pid]);
      thaw();
      expect(child.killed).toBe(false);
    } finally {
      child.kill("SIGKILL");
    }
    // A process that has already exited is not an error to resume.
    freezeProcesses([]);
    expect(findProcesses("no-such-process-marker-9f3a1c")).toEqual([]);
  });
});
