/**
 * `node --import` preload for a linked packed test: routes the test file's
 * `node:test` import through the shim that marks the running test.
 */
import { register } from "node:module";

register("./route-trace-node-hooks.mjs", import.meta.url);
