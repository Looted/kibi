/**
 * @typedef {Readonly<{
 *   set: (name: string) => void;
 *   done: (name: string) => void;
 *   inverted: () => void;
 * }>} MarkerFiles
 */

/** Registrar modifiers that make a throwing body a pass or a body not count. */
const INVERTING = /^(?:failing|fails|todo|skip|expectFailure)$/;

/**
 * Options of a registered test that invert or void it (`node:test`).
 * @param {readonly unknown[]} args
 * @returns {boolean}
 */
function invertingOptions(args) {
  return args.some(
    (arg, index) =>
      index > 0 &&
      typeof arg === "object" &&
      arg !== null &&
      ["expectFailure", "todo", "skip"].some((key) =>
        Boolean(/** @type {Record<string, unknown>} */ (arg)[key]),
      ),
  );
}

/**
 * Wraps a test registrar (`test`, `it`, and what `.each`, `.if` and the like
 * hand back) so the body of each test it registers names itself in the trace
 * directory while it runs, and clears the name when it ends. Hooks
 * (`beforeAll`, `beforeEach`, ...) are not wrapped, so a route entered there
 * carries no test name.
 *
 * @template {object} T
 * @param {T} target
 * @param {MarkerFiles} files
 * @param {readonly string[]} [chain]
 * @returns {T}
 */
export function markTests(target, files, chain = []) {
  return new Proxy(target, {
    apply(callee, self, args) {
      const at = args.findIndex(
        (arg, index) => index > 0 && typeof arg === "function",
      );
      if (typeof args[0] === "string" && at > 0) {
        const name = args[0];
        const body = /** @type {(...rest: unknown[]) => unknown} */ (args[at]);
        const inverted =
          chain.some((word) => INVERTING.test(word)) || invertingOptions(args);
        const marked = function (/** @type {unknown[]} */ ...given) {
          files.set(name);
          if (inverted) files.inverted();
          let result;
          try {
            result = body.apply(this, given);
          } catch (error) {
            files.set("");
            throw error;
          }
          if (result instanceof Promise) {
            return result
              .then((value) => {
                files.done(name);
                return value;
              })
              .finally(() => files.set(""));
          }
          files.done(name);
          files.set("");
          return result;
        };
        Object.defineProperty(marked, "length", { value: body.length });
        args[at] = marked;
      }
      const result = Reflect.apply(
        /** @type {(...rest: unknown[]) => unknown} */ (callee),
        self,
        args,
      );
      return typeof result === "function"
        ? markTests(result, files, chain)
        : result;
    },
    get(callee, property) {
      const value = Reflect.get(callee, property, callee);
      return typeof value === "function"
        ? markTests(value.bind(callee), files, [...chain, String(property)])
        : value;
    },
  });
}
