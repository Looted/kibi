import { rmSync } from "node:fs";
import path from "node:path";
import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject } from "../support.js";

const scenario: Scenario = {
  id: "gates-file-replaced-by-directory",
  findings: [28],
  summary:
    "the staged check handles a tracked file replaced by a directory, and untracked files beside it",
  expect: {
    includes: ["src/dirfile", "exit "],
    excludes: ["Error running staged validation"],
  },
  async run(context) {
    const project = await newProject(context);
    const { repo } = project;
    repo.write("src/dirfile", "export const a = 1;\n");
    repo.write("src/kept.ts", "export const b = 2;\n");
    repo.commitAll("base");
    rmSync(path.join(repo.root, "src/dirfile"));
    repo.write("src/dirfile/inner.ts", "export const c = 3;\n");
    repo.write("src/untracked.ts", "export const d = 4;\n");
    repo.git("add", "src/dirfile");
    const result = await project.route("check", { changed: true });
    const parsed = (() => {
      try {
        return JSON.parse(result.stdout) as {
          data?: { staged?: { files?: unknown[] } };
        };
      } catch {
        return undefined;
      }
    })();
    context.observe("kb_check changed: exit status", `exit ${result.code}`);
    context.observe(
      "staged files",
      parsed?.data?.staged?.files === undefined
        ? result.stdout + result.stderr
        : JSON.stringify(parsed.data.staged.files, null, 1),
    );
  },
};
export default scenario;
