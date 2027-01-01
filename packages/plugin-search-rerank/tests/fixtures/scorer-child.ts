/**
 * A scoring process for tests: it answers over the same channel as the real
 * one, and the question says how it behaves. Its scores are the number of
 * batches it has answered and its process id, so a test can tell processes
 * apart.
 */
import { type ScorerChannel, serveScoring } from "../../src/host.js";
import type { ScoreRequest } from "../../src/shared.js";

let answered = 0;

serveScoring(process as unknown as ScorerChannel, async (request) => {
  const { query } = request as ScoreRequest;
  const [what, value] = query.split(":");
  // The way a fault in the native runtime ends a process.
  if (what === "crash") process.abort();
  if (what === "hang") await new Promise(() => {});
  if (what === "slow")
    await new Promise((resolve) => setTimeout(resolve, Number(value)));
  if (what === "fail") throw new Error("no score");
  if (what === "throw") throw "not an error";
  answered += 1;
  return { scores: [answered, process.pid] };
});
