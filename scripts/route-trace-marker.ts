type AnyFunction = (...args: unknown[]) => unknown;

export type MarkerFiles = Readonly<{
  /** Names the test now running (or `""` for none). */
  set: (name: string) => void;
  /** Notes that the body of the named test returned without throwing. */
  done: (name: string) => void;
  /** Notes that a test ran under a modifier that inverts or voids its result. */
  inverted: () => void;
}>;

/** Registrar modifiers that make a throwing body a pass or a body not count. */
const INVERTING = /^(?:failing|fails|todo|skip|expectFailure)$/;

/** Options of a registered test that invert or void it (`node:test`). */
function invertingOptions(args: readonly unknown[]): boolean {
  return args.some(
    (arg, index) =>
      index > 0 &&
      typeof arg === "object" &&
      arg !== null &&
      ["expectFailure", "todo", "skip"].some((key) =>
        Boolean((arg as Record<string, unknown>)[key]),
      ),
  );
}

/**
 * Wraps a test registrar (`test`, `it`, and what `.each`, `.if` and the like
 * hand back) so the body of each test it registers names itself in the trace
 * directory while it runs, and clears the name when it ends. Hooks
 * (`beforeAll`, `beforeEach`, ...) are not wrapped, so a route entered there
 * carries no test name.
 */
export function markTests<T extends object>(
  target: T,
  files: MarkerFiles,
  chain: readonly string[] = [],
): T {
  return new Proxy(target, {
    apply(callee, self, args: unknown[]) {
      const at = args.findIndex(
        (arg, index) => index > 0 && typeof arg === "function",
      );
      if (typeof args[0] === "string" && at > 0) {
        const name = args[0];
        const body = args[at] as AnyFunction;
        const inverted = chain.some((word) => INVERTING.test(word)) ||
          invertingOptions(args);
        const marked = function (this: unknown, ...given: unknown[]) {
          files.set(name);
          if (inverted) files.inverted();
          let result: unknown;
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
      const result = Reflect.apply(callee as AnyFunction, self, args);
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
