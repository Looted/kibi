/**
 * What a client gets back for a goal that did not pass the engine's check:
 * kibi_goal_guard refused it, or the check itself failed (out of memory, a
 * lost session), which says nothing about whether the goal is allowed.
 */
export function goalCheckFailure(reason: string | undefined): Error {
  return reason?.includes("kibi_engine_goal")
    ? new Error(
        `Kibi engine accepts only typed Kibi predicates; arbitrary Prolog goals are not exposed (${reason})`,
      )
    : new Error(`Kibi engine could not check the goal: ${reason}`);
}
