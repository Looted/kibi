import type { Scenario } from "../../../scripts/differential/types.js";
import {
  REFUND_CAP,
  newProject,
  outcome,
  recordFirm,
  searchData,
} from "../support.js";

const scenario: Scenario = {
  id: "search-quarantined-requirement",
  findings: [17],
  summary:
    "a requirement whose source is quarantined stays visible to kb_search and the search never says run kibi sync",
  expect: {
    includes: [REFUND_CAP.id],
    excludes: ["Run `kibi sync` before relying on these results"],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    project.repo.commitAll("record");
    await project.sync();
    const file = `.kb/requirements/${REFUND_CAP.id}.md`;
    project.repo.write(
      file,
      project.repo.read(file).replace("status: open", "status: [open"),
    );
    context.observe(
      "kibi sync with a broken front matter",
      await project.sync(),
    );
    const search = await project.route("search", {
      query: "how many refunds can a customer be sent in a day",
    });
    const data = searchData(search);
    const projection =
      data === undefined
        ? outcome(search)
        : JSON.stringify({
            ids: (data.results ?? []).map((row) => row.entity?.id),
            governing: (data.answer?.governing ?? []).map((row) => row.id),
            notes: data.notes ?? [],
          });
    context.observe("kb_search", projection);
  },
};
export default scenario;
