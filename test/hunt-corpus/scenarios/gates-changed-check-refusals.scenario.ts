import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject } from "../support.js";

const scenario: Scenario = {
  id: "gates-changed-check-refusals",
  findings: [26],
  summary: "check --changed refusals keep their codes and are not retryable",
  expect: {
    includes: ["GIT_REQUIRED", "VALIDATION_FAILED"],
    excludes: ['"code":"OPERATION_FAILED"', '"retryable":true'],
  },
  async run(context) {
    const outside = path.join(context.dir, "not-a-repository");
    mkdirSync(outside, { recursive: true });
    context.observe(
      "kb_check changed outside Git",
      await context.kibi(["check", "--input", "-"], {
        cwd: outside,
        input: '{"changed":true}',
      }),
    );
    const project = await newProject(context);
    project.repo.commitAll("init");
    context.observe(
      "kb_check changed with a path that does not exist",
      await project.route("check", { changed: true, sourceFiles: ["nope.ts"] }),
    );
    context.observe(
      "kibi check --changed nope.ts --format json",
      await project.kibi(["check", "--changed", "nope.ts", "--format", "json"]),
    );
  },
};
export default scenario;
