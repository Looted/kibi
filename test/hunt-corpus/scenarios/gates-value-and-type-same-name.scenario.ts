import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject } from "../support.js";

const scenario: Scenario = {
  id: "gates-value-and-type-same-name",
  findings: [10],
  summary:
    "the commit gate judges a TypeScript file that declares a value and a type of one name",
  expect: {
    excludes: [
      "Ambiguous declaration locator",
      "Error running staged validation",
    ],
  },
  async run(context) {
    const project = await newProject(context);
    const { repo } = project;
    repo.commitAll("init");
    repo.write(
      "src/user.ts",
      'import { z } from "zod";\nexport const User = z.object({ name: z.string() });\nexport type User = z.infer<typeof User>;\n',
    );
    repo.write(
      "src/klass.ts",
      "export class K {}\nexport interface K { name: string }\n",
    );
    repo.git("add", "-A");
    context.observe(
      "kibi check --staged",
      await project.kibi(["check", "--staged"]),
    );
  },
};
export default scenario;
