/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * Scoring for a host that has other work to do. The native runtime runs a
 * batch synchronously, on the thread that calls it, and a fault in it ends the
 * process it is in, so the model lives in a child process of the host: the
 * host's event loop never waits for a batch, and a crash fails only the batch.
 * A worker thread would give the first and not the second.
 */

import { type ChildProcess, fork } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { IDLE_RELEASE_MS } from "./config.js";
import { SCORER_IDENTITY, type ScoreReply } from "./shared.js";

/** What the scoring process sends back for one batch. */
export type ScorerMessage =
  | Readonly<{ reply: ScoreReply }>
  | Readonly<{ error: string }>;

/**
 * The part of the asker's time limit that the queue may fill. The rest covers
 * connecting, sending and a batch that is slower than the ones before it.
 */
export const QUEUE_SHARE = 0.8;

/** What a batch is taken to cost until one has been timed. */
export const FIRST_BATCH_ESTIMATE_MS = 500;

/** A batch that takes this long is stuck; its process is ended. */
export const STUCK_BATCH_MS = 60 * 1000;

export type ScorerHostOptions = Readonly<{
  /** How long an asker waits for its answer. */
  timeoutMs: number;
  /** The module the scoring process runs. */
  entry?: string;
  idleMs?: number;
  stuckMs?: number;
}>;

export type ScorerHost = ((
  request: unknown,
  /** Aborted when nobody waits for the answer any more. */
  gone?: AbortSignal,
) => Promise<ScoreReply>) & {
  /** Fails what waits and ends the scoring process. */
  close(): void;
};

type Job = Readonly<{
  request: object;
  resolve: (reply: ScoreReply) => void;
  reject: (error: Error) => void;
}>;

type Scoring = {
  readonly child: ChildProcess;
  /** Whether it has answered a batch, and so has loaded the model. */
  warm: boolean;
};

function defaultEntry(): string {
  const module = fileURLToPath(import.meta.url);
  return path.join(
    path.dirname(module),
    `scorer-process${path.extname(module)}`,
  );
}

/**
 * Score in one child process, one batch at a time. A batch is refused at once
 * when the ones ahead of it would take longer than its asker waits, dropped
 * from the queue when its asker is gone, and the process, with its model, is
 * ended after the idle time.
 */
export function createScorerHost(options: ScorerHostOptions): ScorerHost {
  const entry = options.entry ?? defaultEntry();
  const idleMs = options.idleMs ?? IDLE_RELEASE_MS;
  const stuckMs = options.stuckMs ?? STUCK_BATCH_MS;
  const budgetMs = options.timeoutMs * QUEUE_SHARE;
  const queue: Job[] = [];
  let scoring: Scoring | undefined;
  let running: { job: Job; timer: ReturnType<typeof setTimeout> } | undefined;
  /** When the running batch was handed to the process. */
  let sentAt = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  /** The usual time of a batch in a process that has loaded the model. */
  let estimateMs: number | undefined;

  const end = () => {
    scoring?.child.kill("SIGKILL");
    scoring = undefined;
  };

  const settle = (outcome: ScorerMessage) => {
    const done = running;
    if (done === undefined) return;
    running = undefined;
    clearTimeout(done.timer);
    if ("reply" in outcome) done.job.resolve(outcome.reply);
    else done.job.reject(new Error(outcome.error));
    next();
  };

  const start = (): Scoring => {
    const child = fork(entry, {
      stdio: ["ignore", "ignore", "inherit", "ipc"],
      // Without it Windows opens a console for a child of a detached daemon.
      ...({ windowsHide: true } as object),
    });
    const started: Scoring = { child, warm: false };
    // Neither the process nor its channel keeps the host alive; a batch under
    // way does, by its timer.
    child.unref();
    // Bun's channel has no unref of its own.
    child.channel?.unref?.();
    /** The process ended or never started: the batch in it failed. */
    const lost = (why: string) => {
      if (scoring !== started) return;
      end();
      settle({ error: `the scoring process ${why}` });
    };
    child.on("message", (message) => {
      // rationale: a reply an ended process left in the channel must not
      // answer its successor's batch; no test can time one.
      // Stryker disable next-line ConditionalExpression
      if (scoring !== started) return;
      const outcome = message as ScorerMessage;
      // A batch the process refused says nothing of what scoring one costs.
      if ("reply" in outcome) {
        const took = Date.now() - sentAt;
        // The first batch also loaded the model, which the next ones do not.
        if (started.warm)
          estimateMs =
            estimateMs === undefined ? took : (estimateMs + took) / 2;
        started.warm = true;
      }
      settle(outcome);
    });
    // rationale: under node, which the engine runs on, this event alone
    // reports a process that never started; bun, which runs the tests, throws
    // from the send instead.
    // Stryker disable next-line ArrowFunction,StringLiteral
    child.on("error", (error) => lost(`failed: ${error.message}`));
    child.on("exit", (code, signal) => lost(`ended (${signal ?? code})`));
    return started;
  };

  const next = (): void => {
    if (running !== undefined) return;
    clearTimeout(idle);
    const job = queue.shift();
    if (job === undefined) {
      idle = setTimeout(end, idleMs);
      idle.unref();
      return;
    }
    const timer = setTimeout(() => {
      end();
      settle({ error: "the scoring process did not answer" });
    }, stuckMs);
    running = { job, timer };
    sentAt = Date.now();
    try {
      scoring ??= start();
      // A send that fails is followed by the process's error or exit.
      scoring.child.send(job.request, () => {});
    } catch (error) {
      end();
      settle({ error: `the scoring process failed: ${String(error)}` });
    }
  };

  const score = (request: unknown, gone?: AbortSignal) =>
    new Promise<ScoreReply>((resolve, reject) => {
      // Refused before the queue: its asker must not wait out other batches
      // to hear it. The scoring process reads the rest of the batch.
      if (
        (request as { identity?: unknown } | null | undefined)?.identity !==
        SCORER_IDENTITY
      )
        throw new Error("the scorer here is of another build");
      if (gone?.aborted) throw new Error("nobody waits for this batch");
      const ahead = queue.length + (running === undefined ? 0 : 1);
      // One batch is always taken: its asker may still be there in time.
      if (
        ahead > 0 &&
        (ahead + 1) * (estimateMs ?? FIRST_BATCH_ESTIMATE_MS) > budgetMs
      )
        throw new Error("too many batches wait to be scored here");
      // The scoring process reads the batch, and says why it may not.
      const job: Job = { request: request as object, resolve, reject };
      gone?.addEventListener("abort", () => {
        const at = queue.indexOf(job);
        if (at < 0) return;
        queue.splice(at, 1);
        reject(new Error("nobody waits for this batch"));
      });
      queue.push(job);
      next();
    });

  return Object.assign(score, {
    close() {
      for (const job of queue.splice(0))
        job.reject(new Error("the scorer here is closed"));
      settle({ error: "the scorer here is closed" });
      clearTimeout(idle);
      end();
    },
  });
}

/** The parts of a process the scoring side talks to its host through. */
export type ScorerChannel = Readonly<{
  on(event: "message", listener: (request: unknown) => void): unknown;
  on(event: "disconnect", listener: () => void): unknown;
  send(message: ScorerMessage): unknown;
  exit(code?: number): unknown;
}>;

/** Answers each batch the host sends, and ends when the host is gone. */
export function serveScoring(
  channel: ScorerChannel,
  service: (request: unknown) => Promise<ScoreReply>,
): void {
  channel.on("message", async (request) => {
    try {
      channel.send({ reply: await service(request) });
    } catch (error) {
      channel.send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
  channel.on("disconnect", () => channel.exit(0));
}
