import type { Scenario } from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "write-supersede-drops-reason",
  findings: [5],
  summary:
    "kb_supersede honours dropsReason quoted in origin.ref and does not carry the ended reason",
  expect: {
    includes: ["cannot take more than that"],
    excludes: ["limit fraud loss across the day"],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    const input = {
      from: REFUND_CAP.id,
      to: "REQ-refund-cap-three",
      statement: "A customer must not be sent more than three refunds per day.",
      why: "Support asked for three because the refund queue is reviewed by hand and cannot take more than that.",
      origin: {
        kind: "human",
        ref: "make it three a day. fraud loss is not the reason any more, finance dropped that; support cannot review more by hand",
      },
      dropsReason: "fraud loss is not the reason any more",
    };
    context.observe("supersede plan", await project.route("supersede", input));
  },
};
export default scenario;
