type AnyFunction = (...args: unknown[]) => unknown;

export type MarkerFiles = Readonly<{
  /** Names the test now running (or `""` for none). */
  set: (name: string) => void;
}>;

/**
 * Wraps a test registrar (`test`, `it`, and what `.each`, `.if` and the like
 * hand back) so the body of each test it registers names itself in the trace
 * directory while it runs, and clears the name when it ends. Hooks
 * (`beforeAll`, `beforeEach`, ...) are not wrapped, so a route entered there
 * carries no test name.
 */
export function markTests<T extends object>(target: T, files: MarkerFiles): T {
  return new Proxy(target, {
    apply(callee, self, args: unknown[]) {
      const at = args.findIndex(
        (arg, index) => index > 0 && typeof arg === "function",
      );
      if (typeof args[0] === "string" && at > 0) {
        const name = args[0];
        const body = args[at] as AnyFunction;
        const marked = function (this: unknown, ...given: unknown[]) {
          files.set(name);
          let result: unknown;
          try {
            result = body.apply(this, given);
          } catch (error) {
            files.set("");
            throw error;
          }
          if (result instanceof Promise) {
            return result.finally(() => files.set(""));
          }
          files.set("");
          return result;
        };
        Object.defineProperty(marked, "length", { value: body.length });
        args[at] = marked;
      }
      const result = Reflect.apply(callee as AnyFunction, self, args);
      return typeof result === "function" ? markTests(result, files) : result;
    },
    get(callee, property) {
      const value = Reflect.get(callee, property, callee);
      return typeof value === "function"
        ? markTests(value.bind(callee), files)
        : value;
    },
  });
}
