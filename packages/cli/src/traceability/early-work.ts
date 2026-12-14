/**
 * Work the commit gate starts before it knows it needs the answer, so its
 * separate swipl processes overlap instead of queueing. Each piece of work
 * is awaited where the sequential gate would have run it, which keeps the
 * order of findings, errors and early exits; whatever was started and not
 * taken is awaited and discarded by `settle`, so no process outlives the gate.
 */
export interface EarlyWork {
  /** Start `run` now; the returned function yields its outcome, once. */
  start<T>(
    run: () => Promise<T>,
    discard: (value: T) => Promise<void>,
  ): () => Promise<T>;
  /** Await everything started and discard what was never taken. Never throws. */
  settle(): Promise<void>;
}

export function createEarlyWork(): EarlyWork {
  const running = new Set<Promise<void>>();
  // One entry per finished piece of work: what to do if nobody took it.
  const finished = new Set<() => Promise<void>>();
  return {
    start<T>(
      run: () => Promise<T>,
      discard: (value: T) => Promise<void>,
    ): () => Promise<T> {
      let taken = false;
      const outcome = run();
      running.add(
        outcome.then(
          (value) => {
            finished.add(async () => {
              if (!taken) await discard(value);
            });
          },
          () => undefined,
        ),
      );
      return () => {
        taken = true;
        return outcome;
      };
    },
    async settle() {
      await Promise.all(running);
      for (const abandon of finished) {
        try {
          await abandon();
        } catch {
          // best-effort: the work is abandoned
        }
      }
    },
  };
}
