/**
 * Module resolution hook for `node --test` runs of a linked packed test: the
 * test file's `node:test` import resolves to a shim that names the running
 * test in the trace directory (see route-trace-node-test.mjs).
 */
const SHIM = new URL("./route-trace-node-test.mjs", import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (
    (specifier === "node:test" || specifier === "test") &&
    context.parentURL !== SHIM
  ) {
    return { url: SHIM, shortCircuit: true };
  }
  return next(specifier, context);
}
