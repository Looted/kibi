import type {
  CliResult,
  Scenario,
} from "../../../scripts/differential/types.js";
import { REFUND_CAP, newProject, recordFirm } from "../support.js";

const scenario: Scenario = {
  id: "hosts-stop-counts-supersede-as-kb-write",
  findings: [12],
  summary:
    "the Codex Stop hook counts kb_supersede as a knowledge-base write, as it does kb_record",
  expect: {
    includes: ["stop after kb_supersede: does not say nothing was recorded"],
    excludes: ["stop after kb_supersede: says nothing was recorded"],
  },
  async run(context) {
    const project = await newProject(context);
    await recordFirm(project, REFUND_CAP);
    project.repo.commitAll("base");
    await project.sync();
    const cwd = project.repo.root;
    const session = "hunt-session";
    const hook = (payload: Record<string, unknown>): Promise<CliResult> =>
      context.codexHook({ session_id: session, cwd, ...payload }, { cwd });
    await hook({ hook_event_name: "SessionStart", source: "startup" });
    await hook({
      hook_event_name: "PostToolUse",
      tool_name: "Edit",
      tool_input: {
        file_path: `${cwd}/src/quota.ts`,
        old_string: "= 5",
        new_string: "= 3",
      },
      tool_response: { success: true },
    });
    await hook({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_supersede",
      tool_input: {
        from: REFUND_CAP.id,
        to: "REQ-refund-cap-three",
        statement: "x",
        why: "y",
        approvedPlanHash: "z",
      },
      tool_response: {
        content: [{ type: "text", text: '{"status":"success"}' }],
      },
    });
    const stop = await hook({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    context.observe("Stop hook output", stop);
    const said =
      /recorded nothing|nothing (was )?recorded|did not record/i.test(
        `${stop.stdout}${stop.stderr}`,
      );
    context.observe(
      "verdict",
      `stop after kb_supersede: ${said ? "says nothing was recorded" : "does not say nothing was recorded"}`,
    );
  },
};
export default scenario;
