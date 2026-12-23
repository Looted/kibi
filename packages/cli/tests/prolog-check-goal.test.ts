/// <reference types="bun-types" />
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import path from "node:path";
import { PrologProcess, resolveKbPlPath } from "../src/prolog.js";

describe("PrologProcess.checkGoal", () => {
  const prolog = new PrologProcess({ timeout: 60_000 });

  beforeAll(async () => {
    await prolog.start();
    const guard = path.join(path.dirname(resolveKbPlPath()), "goal_guard.pl");
    await prolog.query(`use_module('${guard.replaceAll("\\", "/")}')`);
  });

  afterAll(async () => {
    await prolog.terminate();
  });

  test("answers for the text it is given, on either connection", async () => {
    for (const readOnly of [true, false]) {
      expect((await prolog.checkGoal("atom(é)", readOnly)).success).toBe(true);
      const refused = await prolog.checkGoal("shell(ls)", readOnly);
      expect(refused.success).toBe(false);
      expect(refused.error).toContain("kibi_engine_goal");
    }
  });

  test("runs nothing from the text", async () => {
    const before = await prolog.checkGoal("atom_length(abc, N)", true);
    expect(before).toStrictEqual({ success: true, bindings: {} });
  });

  test("a goal that runs does so in module user", async () => {
    const answer = await prolog.query("context_module(M)");
    expect(answer.bindings).toEqual({ M: "user" });
  });
});
