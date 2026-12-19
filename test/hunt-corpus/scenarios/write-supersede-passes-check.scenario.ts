import type { Scenario } from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "write-supersede-passes-check",
  findings: [3, 22],
  summary:
    "a requirement written by kb_supersede passes kibi check, and the moved symbol keeps its coordinates",
  expect: {
    includes: [
      '"outcome":"plan_applied"',
      "## check supersedes-reason-missing\n(exit 0)",
    ],
    excludes: ["symbol-coordinates-missing"],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    const input = {
      from: REFUND_CAP.id,
      to: "REQ-refund-cap-three",
      statement: "A customer must not be sent more than three refunds per day.",
      why: "Finance lowered the cap after the fraud review because three refunds a day bound the fraud loss.",
      origin: {
        kind: "human",
        ref: "make it three a day, finance lowered the cap after the fraud review",
      },
    };
    const plan = await project.route("supersede", input);
    const hash = /"planHash":"([0-9a-f]+)"/.exec(plan.stdout)?.[1];
    context.observe(
      "supersede apply",
      hash === undefined
        ? plan
        : await project.route("supersede", {
            ...input,
            approvedPlanHash: hash,
          }),
    );
    context.observe(
      "check supersedes-reason-missing",
      await project.kibi(["check", "--rules", "supersedes-reason-missing"]),
    );
    context.observe("check", await project.kibi(["check"]));
  },
};
export default scenario;
