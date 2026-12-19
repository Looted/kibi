import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject, recordFirm, searchData } from "../support.js";

const scenario: Scenario = {
  id: "search-card-says-statement-once",
  findings: [42],
  summary:
    "a short requirement statement is not repeated after its title in a search card line",
  expect: {
    includes: ["card line:"],
    excludes: [
      "Login must reject an empty user name — Login must reject an empty user name",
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
    const result = await project.route("search", {
      query: "what happens when the user name is empty at login",
    });
    const rows = searchData(result)?.results ?? [];
    const line =
      rows.length === 0 ? "unreadable" : rows.map((row) => row.line).join("\n");
    context.observe("search rows", `card line: ${line}`);
  },
};
export default scenario;
