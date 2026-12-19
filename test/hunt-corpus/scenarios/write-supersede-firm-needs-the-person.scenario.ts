import type { Scenario } from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "write-supersede-firm-needs-the-person",
  findings: [2],
  summary:
    "kb_supersede does not close a firm requirement without the person's words, whatever firmness the new one carries",
  expect: {
    excludes: ['"outcome":"plan_applied"', "status: closed"],
  },
  async run(context) {
    const project = await newProject(context);
    context.observe("record firm", await recordFirm(project, REFUND_CAP));
    const input = {
      from: REFUND_CAP.id,
      to: "REQ-refund-cap-fifty",
      statement: "A customer must not be sent more than fifty refunds per day.",
      why: "The agent decided that the cap of five refunds was too strict for the test fixtures it wanted to run.",
      origin: { kind: "agent" },
      firmness: "default",
    };
    const plan = await project.route("supersede", input);
    context.observe("supersede plan", plan);
    const hash = /"planHash":"([0-9a-f]+)"/.exec(plan.stdout)?.[1];
    if (hash !== undefined) {
      context.observe(
        "supersede apply",
        await project.route("supersede", { ...input, approvedPlanHash: hash }),
      );
    }
    const status = project.repo
      .read(`.kb/requirements/${REFUND_CAP.id}.md`)
      .split("\n")
      .find((line) => line.startsWith("status:"));
    context.observe("old requirement", String(status));
  },
};
export default scenario;
