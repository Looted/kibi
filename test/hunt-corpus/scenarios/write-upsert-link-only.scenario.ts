import type { Scenario } from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "write-upsert-link-only",
  findings: [23],
  summary: "an update that only adds a link needs no properties key",
  expect: {
    includes: ['"status":"success"'],
    excludes: ["must have required property 'properties'"],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    context.observe(
      "upsert a link without properties",
      await project.route("upsert", {
        type: "req",
        id: REFUND_CAP.id,
        relationships: [
          { type: "relates_to", from: REFUND_CAP.id, to: REFUND_CAP.id },
        ],
      }),
    );
  },
};
export default scenario;
