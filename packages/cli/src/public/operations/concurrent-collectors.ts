/**
 * Helpers for a check that starts its independent collectors together, so the
 * TypeScript work of one runs while the engine answers another's queries. The
 * engine answers one query at a time and the client queues the rest; these
 * helpers keep what a caller sees (the order of the results, which failure is
 * reported) the same as when the collectors ran one after the other.
 */

/**
 * Starts one collector. A collector that throws before its first await
 * rejects like one that fails later, so every failure is handled the same way.
 * The failure is reported where the collectors are settled; until then, while
 * the rest are still being started, the rejection counts as handled.
 */
export function startCollector<T>(run: () => T | PromiseLike<T>): Promise<T> {
  return derived(
    new Promise<T>((resolve) => {
      resolve(run());
    }),
  );
}

/**
 * Lets the engine client write the queries the collectors started so far
 * before the caller runs more synchronous work: a request leaves the client
 * only when the event loop turns, so work that does not yield would hold the
 * engine idle.
 */
export function yieldToEngine(): Promise<void> {
  return new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

/**
 * Waits until every started collector has finished, then throws the failure
 * of the first one in `started` order, which is the one a sequential run
 * reports. Waiting for all of them leaves no collector running (or rejected
 * without a handler) after the caller returns.
 */
export async function settleInOrder(
  started: readonly PromiseLike<unknown>[],
): Promise<void> {
  const outcomes = await Promise.allSettled(started);
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") throw outcome.reason;
  }
}

/**
 * A promise whose rejection is reported by whoever awaits it later; it is
 * marked handled now so that it does not count as unhandled meanwhile.
 */
export function derived<T>(promise: Promise<T>): Promise<T> {
  promise.catch(() => undefined);
  return promise;
}

/** The engine requests of the port, which return a promise. */
const ENGINE_REQUESTS: ReadonlySet<PropertyKey> = new Set([
  "query",
  "queryEntities",
  "searchEntities",
  "queryStatusJson",
  "save",
  "storageStatus",
]);

/** A failure that says the engine connection is gone, not that a request was wrong. */
const CONNECTION_LOSS =
  /connection closed|is not connected|\bEPIPE\b|ECONNRESET|shutting down/;

/**
 * The port with a rule for collectors that run together: once one request
 * fails because the engine connection was lost, requests made after it fail
 * with that same error instead of reconnecting, so the other collectors do
 * not start a daemon that stopped or wait on one that is gone, and the check
 * reports the loss at once. A failure of any other kind changes nothing.
 */
export function failAfterConnectionLoss<T extends object>(port: T): T {
  let lost: Error | undefined;
  return new Proxy(port, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      if (typeof value !== "function" || !ENGINE_REQUESTS.has(key))
        return value;
      return (...args: unknown[]): Promise<unknown> => {
        if (lost !== undefined) return Promise.reject(lost);
        return Promise.resolve(value.apply(target, args)).catch(
          (error: unknown) => {
            if (error instanceof Error && CONNECTION_LOSS.test(error.message))
              lost ??= error;
            throw error;
          },
        );
      };
    },
  });
}
