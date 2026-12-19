import { deleteLines } from "../../../packages/cli/tests/helpers/awkward-workspace.js";
import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject, seedImplementation } from "../support.js";

const SOURCE = `function Roles(...roles: string[]): any { return () => {}; }
export class UsersController {
  list(): string[] { return []; }
  @Roles("admin")
  remove(id: string): boolean {
    return id.length > 0;
  }
}
`;

const scenario: Scenario = {
  id: "gates-delete-leading-decorator",
  findings: [8],
  summary:
    "deleting the decorator above a declaration is a firm edit of that declaration",
  expect: {
    includes: ["firm_edit_unreviewed", "UsersController.remove"],
    excludes: ["No violations found in staged symbols"],
  },
  async run(context) {
    const project = await newProject(context, "project", { level: "remember" });
    await seedImplementation(project, {
      id: "REQ-admin-delete",
      title: "Only admins delete users",
      statement: "Only admins may delete users.",
      symbolId: "SYM-users-remove",
      symbolTitle: "UsersController.remove",
      sourceFile: "src/users.ts",
      source: SOURCE,
    });
    deleteLines(project.repo, "src/users.ts", /@Roles\("admin"\)/);
    project.repo.git("add", "-A");
    context.observe(
      "kibi check --staged after deleting the decorator",
      await project.kibi(["check", "--staged"]),
    );
  },
};
export default scenario;
