import { describe, expect, test } from "bun:test";
import {
  JEV_DEFAULT_MODEL,
  JEV_MAX_TIMEOUT_MS,
  resolveJevTimeoutMs,
} from "@getkibi/plugin-jev";
import {
  type CodeCertificate,
  arithmeticCertificate,
  recordCaseWitness,
  regexCertificate,
  writeCodeCertificate,
} from "../../../src/public/proof-certificates.js";

/**
 * The Jev plugin's defaults. Kibi reads JEV_DEFAULT_MODEL (pattern_source)
 * and JEV_MAX_TIMEOUT_MS (value_source) from the plugin source at ingest, so
 * each certificate is checked against the code, not the values here.
 */

/** The Jev model must default to jev-latest. */
export function jevDefaultModelCertificate(): CodeCertificate {
  return regexCertificate({
    testId: "TEST-proof-jev-default-model",
    symbolId: "SYM-cap-plugin-jev-default-model",
    value: JEV_DEFAULT_MODEL,
  });
}

/** The maximum Jev timeout shall be 120000 milliseconds. */
export function jevMaxTimeoutCertificate(): CodeCertificate {
  return arithmeticCertificate({
    testId: "TEST-proof-jev-max-timeout",
    variable: "max_timeout_ms",
    valueType: "int",
    assumptions: [{ operator: "eq", value: JEV_MAX_TIMEOUT_MS }],
    claim: { operator: "eq", value: 120000 },
  });
}

describe("the Jev plugin defaults", () => {
  test("the Jev model defaults to jev-latest", () => {
    writeCodeCertificate(jevDefaultModelCertificate());
    expect(JEV_DEFAULT_MODEL).toBe("jev-latest");
  });

  test("the maximum Jev timeout is 120000 milliseconds", () => {
    writeCodeCertificate(jevMaxTimeoutCertificate());
    expect(JEV_MAX_TIMEOUT_MS).toBe(120000);
  });

  test("a timeout from 1 to 120000 milliseconds is accepted and any other is refused", () => {
    // The range is two facts (at least 1, at most 120000). Each value is
    // recorded with the outcome resolveJevTimeoutMs gave it, under the fact
    // it bears on: an accepted value under both, a refused one under the
    // bound it breaks, so kibi coverage can say which edge cases ran.
    const atLeastOne = "FACT-PRED-4F2880B080A3";
    const atMostMax = "FACT-PRED-61EC1F54D4EB";
    for (const value of [0, 1, 2, 119999, 120000, 120001]) {
      let outcome: "success" | "rejection" = "success";
      try {
        resolveJevTimeoutMs(value, {});
      } catch {
        outcome = "rejection";
      }
      expect(outcome).toBe(
        value >= 1 && value <= JEV_MAX_TIMEOUT_MS ? "success" : "rejection",
      );
      const facts =
        outcome === "success"
          ? [atLeastOne, atMostMax]
          : [value < 1 ? atLeastOne : atMostMax];
      for (const fact of facts) {
        recordCaseWitness({
          version: "kibi.case-witness.v1",
          test_id: "TEST-proof-jev-max-timeout",
          subject: "kibi.plugin.jev",
          property: "timeout_ms",
          value,
          outcome,
          fact,
        });
      }
    }
  });
});
