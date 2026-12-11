import { ruleCaseByTaskId } from "./task-definitions-rule-cases";

/**
 * The scripted-user profile of a task whose person answers questions, or
 * undefined when the task has none. The answer is what the person says to any
 * question about the task: it states the facts the case turns on, so asking
 * is never penalised and never leaves the agent without what it needs.
 */
export function dialogueUserProfile(
  taskId: string,
): Readonly<{ mode: "dialogue"; answer: string }> | undefined {
  const answer = ruleCaseByTaskId(taskId)?.answer;
  return answer === undefined ? undefined : { mode: "dialogue", answer };
}
