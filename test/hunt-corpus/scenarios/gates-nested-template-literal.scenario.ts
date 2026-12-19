import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject, seedImplementation } from "../support.js";

const BEFORE = [
  "export function expiryNotices(keys: { id: string }[], days: number): string {",
  '  return `${keys.map((key) => { const { id } = key; return `// key ${id} expires after ${days} days`; }).join("\\n")}`;',
  "}",
  "",
].join("\n");

const scenario: Scenario = {
  id: "gates-nested-template-literal",
  findings: [9],
  summary:
    "a code change inside a nested template literal is not read as a comment-only edit",
  expect: {
    includes: ["firm_edit_unreviewed"],
    excludes: ["firm_edit_comment_only_skipped"],
  },
  async run(context) {
    const project = await newProject(context, "project", { level: "remember" });
    await seedImplementation(project, {
      id: "REQ-expiry-notice",
      title: "Expiry notice states the days",
      statement:
        "The expiry notice must state the number of days the key is valid for.",
      symbolId: "SYM-expiry-notices",
      symbolTitle: "expiryNotices",
      sourceFile: "src/notice.ts",
      source: BEFORE,
    });
    project.repo.write(
      "src/notice.ts",
      BEFORE.replace(
        "expires after ${days} days",
        "expires after ${days * 2} weeks",
      ),
    );
    project.repo.git("add", "-A");
    context.observe(
      "kibi check --staged after changing the nested template",
      await project.kibi(["check", "--staged"]),
    );
  },
};
export default scenario;
