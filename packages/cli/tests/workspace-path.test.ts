import { describe, expect, test } from "bun:test";
import { workspaceRelativePath } from "../src/workspace-path.js";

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
