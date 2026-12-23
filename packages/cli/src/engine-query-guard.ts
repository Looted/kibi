/**
 * The check the engine runs before a client's goal: kibi_goal_guard walks the
 * term and refuses any predicate that is not on its allow list, also inside
 * meta-predicate arguments, and any variable goal. The goal travels encoded,
 * so its text does not decide how the check itself is cached or persisted.
 */
export function goalGuardCheck(goal: string): string {
  return `kibi_goal_guard:kibi_check_goal_base64('${Buffer.from(goal, "utf8").toString("base64")}')`;
}

/** What a client gets back for a goal the guard refused. */
export function goalRefusal(reason: string | undefined): Error {
  return new Error(
    `Kibi engine accepts only typed Kibi predicates; arbitrary Prolog goals are not exposed (${reason})`,
  );
}
