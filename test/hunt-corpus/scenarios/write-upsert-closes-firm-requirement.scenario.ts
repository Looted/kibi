import type { Scenario } from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "write-upsert-closes-firm-requirement",
  findings: [2],
  summary:
    "closing a firm requirement with kb_upsert is accepted (closed means done) and kibi query reports it as closed",
  expect: {
    includes: ['"status":"success"', "status: closed", "reported closed: true"],
    excludes: ["FIRM_DECISION_LOCKED"],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    context.observe(
      "upsert status closed",
      await project.route("upsert", {
        type: "req",
        id: REFUND_CAP.id,
        properties: { status: "closed" },
      }),
    );
    const status = project.repo
      .read(`.kb/requirements/${REFUND_CAP.id}.md`)
      .split("\n")
      .find((line) => line.startsWith("status:"));
    context.observe("requirement file", String(status));
    const query = await project.route("query", { id: REFUND_CAP.id });
    context.observe(
      "kibi query",
      `reported closed: ${/"status":"closed"/.test(query.stdout)}`,
    );
  },
};
export default scenario;
