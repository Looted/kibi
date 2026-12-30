import { describe, expect, test } from "bun:test";
import path from "node:path";
import {
  withWorkspaceRelativePaths,
  workspaceRelativePath,
} from "../src/workspace-path.js";

describe("workspaceRelativePath", () => {
  const root = "/work/app";

  test("a relative path is kept, with slashes and without leading ./", () => {
    expect(workspaceRelativePath(root, "src/a.ts")).toBe("src/a.ts");
    expect(workspaceRelativePath(root, "./src/a.ts")).toBe("src/a.ts");
    expect(workspaceRelativePath(root, "././src/a.ts")).toBe("src/a.ts");
    expect(workspaceRelativePath(root, "src\\a.ts")).toBe("src/a.ts");
    expect(workspaceRelativePath(root, ".\\src\\a.ts")).toBe("src/a.ts");
    expect(workspaceRelativePath(root, "a.ts")).toBe("a.ts");
  });

  test("an absolute path under the root becomes relative to it", () => {
    expect(workspaceRelativePath(root, "/work/app/src/a.ts")).toBe("src/a.ts");
    expect(workspaceRelativePath("/work/app/", "/work/app/src/a.ts")).toBe(
      "src/a.ts",
    );
    expect(workspaceRelativePath(root, "/work/app/src\\a.ts")).toBe("src/a.ts");
  });

  test("an absolute path outside the root, or only sharing its prefix, is null", () => {
    expect(workspaceRelativePath(root, "/elsewhere/a.ts")).toBeNull();
    expect(workspaceRelativePath(root, "/work/application/a.ts")).toBeNull();
    expect(workspaceRelativePath(root, "/work/app")).toBeNull();
    expect(workspaceRelativePath(root, "C:\\proj\\a.ts")).toBeNull();
  });

  test("a drive-like or ./ segment inside a relative path does not change it", () => {
    expect(workspaceRelativePath(root, "dir/C:/x.ts")).toBe("dir/C:/x.ts");
    expect(workspaceRelativePath(root, "sub/./x.ts")).toBe("sub/./x.ts");
  });

  test("a workspace at the filesystem root, or with a backslash in its path", () => {
    expect(workspaceRelativePath("/", "/src/a.ts")).toBe("src/a.ts");
    expect(workspaceRelativePath("/work/ap\\p", "/work/ap\\p/a.ts")).toBe(
      "a.ts",
    );
    expect(workspaceRelativePath("/work/app", "/work/ap/p/a.ts")).toBeNull();
  });
});

describe("withWorkspaceRelativePaths", () => {
  const root = "/work/app";

  test("writes each absolute path inside the workspace relative to it", () => {
    expect(
      withWorkspaceRelativePaths(root, {
        code: [{ file: "/work/app/src/a.ts", symbol: "a" }],
        implementedBy: [{ sourceFile: "/work/app/src/a.ts" }],
        document: { path: "/work/app/.kb/facts/F.md" },
        properties: { proof_bindings: [{ source_file: "/work/app/t.ts" }] },
        sourceFiles: ["/work/app/src/a.ts", "src/b.ts"],
      }),
    ).toEqual({
      code: [{ file: "src/a.ts", symbol: "a" }],
      implementedBy: [{ sourceFile: "src/a.ts" }],
      document: { path: ".kb/facts/F.md" },
      properties: { proof_bindings: [{ source_file: "t.ts" }] },
      sourceFiles: ["src/a.ts", "src/b.ts"],
    });
  });

  test("leaves every other value as it is", () => {
    const input = {
      path: "/elsewhere/a.md",
      file: "/work/app/../out/a.ts",
      sourceFile: "./src\\a.ts",
      body: "/work/app/src/a.ts",
      paths: ["/work/app", 3, null],
      dryRun: true,
    };
    expect(withWorkspaceRelativePaths(root, input)).toEqual(input);
  });

  test("leaves a plan as it is, since its hash covers its bytes", () => {
    const input = {
      plan: {
        sourceWrites: [{ path: "/work/app/a.md" }],
        steps: [{ document: { path: "/work/app/b.md" } }],
      },
      approvedPlanHash: "abc",
    };
    expect(withWorkspaceRelativePaths(root, input)).toEqual(input);
  });

  test("leaves a file name with a backslash as sent", () => {
    const input = {
      file: "/work/app/src/a\\b.ts",
      sourceFile: "/work/app/src\\c.ts",
    };
    expect(withWorkspaceRelativePaths(root, input)).toEqual(input);
  });

  test("reads a backslash as a separator where the platform does", () => {
    const separator = path.sep;
    Object.defineProperty(path, "sep", { value: "\\" });
    try {
      expect(
        withWorkspaceRelativePaths(root, { file: "/work/app/src\\a.ts" }),
      ).toStrictEqual({ file: "src/a.ts" });
    } finally {
      Object.defineProperty(path, "sep", { value: separator });
    }
  });

  test("returns a value that holds nothing as it is", () => {
    for (const value of [null, undefined, 3, true, {}, []])
      expect(withWorkspaceRelativePaths(root, value, "file")).toBe(value);
  });

  test("returns an input with nothing to rewrite, and its parts, as they are", () => {
    const kept = { sourceFiles: ["src/a.ts"], plan: { path: "/work/app/p" } };
    expect(withWorkspaceRelativePaths(root, kept)).toBe(kept);
    const list = ["src/a.ts"];
    expect(withWorkspaceRelativePaths(root, list, "files")).toBe(list);
    const mixed = withWorkspaceRelativePaths(root, {
      kept,
      file: "/work/app/a.ts",
    }) as { kept: unknown; file: string };
    expect(mixed.kept).toBe(kept);
    expect(mixed.file).toBe("a.ts");
  });

  test("rewrites only the values a path property names", () => {
    const input = {
      filename: "/work/app/a.ts",
      pathology: "/work/app/a.ts",
      note: "/work/app/a.ts",
      list: ["/work/app/a.ts"],
    };
    expect(withWorkspaceRelativePaths(root, input)).toBe(input);
    expect(withWorkspaceRelativePaths(root, "/work/app/a.ts")).toBe(
      "/work/app/a.ts",
    );
    expect(
      withWorkspaceRelativePaths(root, {
        PATHS: ["/work/app/a.ts"],
        oldPath: "/work/app/b.ts",
      }),
    ).toStrictEqual({ PATHS: ["a.ts"], oldPath: "b.ts" });
  });
});
