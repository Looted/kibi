import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject } from "../support.js";

const scenario: Scenario = {
  id: "write-record-reason-in-properties",
  findings: [7, 24],
  summary:
    "kb_record names a reason sent in properties as misplaced, not as missing, and keeps it in the retry",
  expect: {
    includes: ["Warehouse boxes fit three items."],
    excludes: ["<why it exists, in their words>"],
  },
  async run(context) {
    const project = await newProject(context);
    project.repo.write("src/quota.ts", "export const MAX_ITEMS = 3;\n");
    context.observe(
      "kibi record with the reason in properties",
      await project.route("record", {
        statement: "A basket must not hold more than three items.",
        properties: { why: "Warehouse boxes fit three items." },
        saidBy: "agent",
        code: ["src/quota.ts:MAX_ITEMS"],
      }),
    );
  },
};
export default scenario;
