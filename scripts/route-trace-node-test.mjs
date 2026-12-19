import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as real from "node:test";
import { markTests } from "./route-trace-marker.ts";

const directory = process.env.KIBI_ROUTE_TRACE;
const file = directory ? join(directory, "current-test") : undefined;
const files = {
  set: (name) => {
    if (file === undefined) return;
    if (name === "") rmSync(file, { force: true });
    else writeFileSync(file, name);
  },
};

export const test = markTests(real.test, files);
export const it = markTests(real.it, files);
export * from "node:test";
export default test;
