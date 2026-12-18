import { pathForms } from "../../../packages/cli/tests/helpers/awkward-workspace.js";
import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject, recordFirm, searchData } from "../support.js";

const scenario: Scenario = {
  id: "search-absolute-and-backslash-paths",
  findings: [20],
  summary:
    "a file named by absolute or backslash path anchors kb_search like the relative path does",
  expect: {
    includes: [
      "absolute: anchors=src/auth/login.ts",
      "backslash: anchors=src/auth/login.ts",
      "same answer for every spelling: true",
    ],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, {
      statement: "Login must reject an empty user name.",
      why: "An empty user name reaches the directory lookup and matches every account.",
      quote: "login must reject an empty user name",
      symbol: "login",
      file: "src/auth/login.ts",
      source:
        "export function login(user: string): boolean {\n  return user.length > 0;\n}\n",
    });
    await project.sync();
    const lines: string[] = [];
    const shapes = new Set<string>();
    for (const [form, file] of Object.entries(
      pathForms(project.repo.root, "src/auth/login.ts"),
    )) {
      const result = await project.route("search", {
        query: `${file} empty user name`,
      });
      const data = searchData(result);
      let shape = `${form}: unreadable (exit ${result.code})`;
      let line = shape;
      if (data !== undefined) {
        const anchors = (data.queryAnalysis?.inferredSourceLocations ?? [])
          .map((entry) => entry.path)
          .join(",");
        const top = data.results?.[0]?.entity?.id ?? "none";
        shape = `weak=${data.queryAnalysis?.weak === true} uncovered=${(data.queryAnalysis?.uncoveredTerms ?? []).join(",")} top=${top} governing=${(data.answer?.governing ?? []).length}`;
        line = `${form}: anchors=${anchors} ${shape}`;
      }
      lines.push(line);
      shapes.add(shape);
    }
    lines.push(`same answer for every spelling: ${shapes.size === 1}`);
    context.observe("search by path spelling", lines.join("\n"));
  },
};
export default scenario;
