import { appendFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as real from "node:test";
import { markTests } from "./route-trace-marker.mjs";

const directory = process.env.KIBI_ROUTE_TRACE;
const file = directory ? join(directory, "current-test") : undefined;
if (directory) appendFileSync(join(directory, "runners"), `${process.pid}\n`);
const files = {
  done: (name) => {
    if (directory) appendFileSync(join(directory, "done"), `${name}\n`);
  },
  inverted: () => {
    if (directory) writeFileSync(join(directory, "inverted"), "1");
  },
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
