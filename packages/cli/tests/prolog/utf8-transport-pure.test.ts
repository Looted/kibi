import { describe, expect, test } from "bun:test";
import {
  PROLOG_UTF8_STREAMS_GOAL,
  decodeGoalFromEnvGoal,
  encodeGoalForEnv,
  utf8ChunkDecoder,
  utf8LocaleEnv,
} from "../../src/prolog/utf8-transport.js";

describe("utf8 transport helpers", () => {
  test("the streams goal sets every stream to UTF-8", () => {
    expect(PROLOG_UTF8_STREAMS_GOAL).toBe(
      "(member(Locale, ['C.UTF-8', 'en_US.UTF-8', 'UTF-8']), catch(setlocale(ctype, _, Locale), _, fail) -> true ; true), set_prolog_flag(encoding, utf8), set_stream(user_input, encoding(utf8)), set_stream(user_output, encoding(utf8)), set_stream(user_error, encoding(utf8)), set_stream(user_output, newline(posix)), set_stream(user_error, newline(posix))",
    );
  });

  test("encodes goals as base64 of their UTF-8 bytes", () => {
    expect(encodeGoalForEnv("zażółć")).toBe("emHFvMOzxYLEhw==");
    expect(
      Buffer.from(encodeGoalForEnv("漢字"), "base64").toString("utf8"),
    ).toBe("漢字");
  });

  test("decodes the env goal into the named atom", () => {
    expect(decodeGoalFromEnvGoal("KIBI_GOAL", "Goal")).toBe(
      "getenv('KIBI_GOAL', GoalEncoded), base64_encoded(Goal, GoalEncoded, [encoding(utf8), as(atom)])",
    );
  });

  test("keeps characters split across chunks whole", () => {
    const bytes = Buffer.from("a§b", "utf8");
    const decode = utf8ChunkDecoder();
    expect(decode(bytes.subarray(0, 2))).toBe("a");
    expect(decode(bytes.subarray(2))).toBe("§b");
  });
});

describe("the locale step of the streams goal", () => {
  test("tries C.UTF-8, then en_US.UTF-8, then UTF-8, and stays silent when none exists", () => {
    const step = PROLOG_UTF8_STREAMS_GOAL.slice(
      0,
      PROLOG_UTF8_STREAMS_GOAL.indexOf(", set_prolog_flag(encoding"),
    );
    expect(step).toBe(
      "(member(Locale, ['C.UTF-8', 'en_US.UTF-8', 'UTF-8']), catch(setlocale(ctype, _, Locale), _, fail) -> true ; true)",
    );
    expect(step.indexOf("'C.UTF-8'")).toBeLessThan(
      step.indexOf("'en_US.UTF-8'"),
    );
    expect(step.indexOf("'en_US.UTF-8'")).toBeLessThan(step.indexOf("'UTF-8'"));
  });
});

describe("the locale a SWI-Prolog child starts under", () => {
  test.each([
    ["no locale variable", {}],
    ["an empty LC_ALL and LANG", { LC_ALL: "", LANG: "" }],
    ["LANG=C", { LANG: "C" }],
    ["LANG=POSIX", { LANG: "POSIX" }],
    ["LC_CTYPE=C over a UTF-8 LANG", { LC_CTYPE: "C", LANG: "en_US.UTF-8" }],
  ])("%s gets a UTF-8 character type, LC_ALL left alone", (_label, env) => {
    expect(utf8LocaleEnv(env, "linux")).toEqual({ LC_CTYPE: "C.UTF-8" });
  });

  test("an LC_ALL that is not UTF-8 is replaced, as it overrides every other variable", () => {
    expect(
      utf8LocaleEnv({ LC_ALL: "C", LC_CTYPE: "C.UTF-8" }, "linux"),
    ).toEqual({ LC_ALL: "C.UTF-8", LC_CTYPE: "C.UTF-8" });
  });

  test.each([
    [{ LC_ALL: "C.UTF-8" }],
    [{ LC_ALL: "", LC_CTYPE: "C.UTF-8" }],
    [{ LC_CTYPE: "en_US.utf8" }],
    [{ LANG: "pl_PL.UTF-8" }],
    [{ LANG: "C", LC_ALL: "UTF-8" }],
  ])("%j already selects UTF-8 and is left alone", (env) => {
    expect(utf8LocaleEnv(env, "linux")).toEqual({});
  });

  test("macOS, which has no C.UTF-8, gets en_US.UTF-8; Windows is left alone", () => {
    expect(utf8LocaleEnv({}, "darwin")).toEqual({
      LC_CTYPE: "en_US.UTF-8",
    });
    expect(utf8LocaleEnv({ LC_ALL: "C" }, "darwin")).toEqual({
      LC_ALL: "en_US.UTF-8",
      LC_CTYPE: "en_US.UTF-8",
    });
    expect(utf8LocaleEnv({}, "win32")).toEqual({});
  });

  test("defaults to the environment and platform of this process", () => {
    expect(utf8LocaleEnv()).toEqual(
      utf8LocaleEnv(process.env, process.platform),
    );
  });
});
