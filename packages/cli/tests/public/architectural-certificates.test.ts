import { describe, expect, test } from "bun:test";
import {
  buildArchitecturalCertificate,
  canonicalCertificateJson,
} from "../../src/public/proof-certificates.js";

describe("architectural proof certificates", () => {
  test("builds dependency_boundary certificates and computes disallowed edge violations", () => {
    const okCert = buildArchitecturalCertificate({
      kind: "dependency_boundary",
      test_id: "TEST-runtime-layers",
      layers: ["domain", "engine", "operations"],
      allowed_edges: [
        ["engine", "domain"],
        ["operations", "engine"],
      ],
      observed_edges: [["engine", "domain"]],
    });
    expect(okCert.version).toBe("kibi.code-certificate.v1");
    expect(okCert.violations).toEqual([]);
    expect(canonicalCertificateJson(okCert)).toContain('"kind":"dependency_boundary"');

    const badCert = buildArchitecturalCertificate({
      kind: "dependency_boundary",
      test_id: "TEST-runtime-layers-bad",
      layers: ["domain", "engine", "operations"],
      allowed_edges: [["engine", "domain"]],
      observed_edges: [["domain", "operations"]],
    });
    expect(badCert.violations).toEqual(["domain->operations"]);
  });

  test("builds conformance_matrix, metamorphic, and fault_recovery certificates", () => {
    const matrix = buildArchitecturalCertificate({
      kind: "conformance_matrix",
      test_id: "TEST-host-parity",
      implementations: ["claude", "codex"],
      cases: ["firm_edit"],
      results: [
        { implementation: "claude", case: "firm_edit", passed: true },
        { implementation: "codex", case: "firm_edit", passed: true },
      ],
    });
    expect(matrix.kind).toBe("conformance_matrix");
    expect(matrix.version).toBe("kibi.code-certificate.v1");

    const meta = buildArchitecturalCertificate({
      kind: "metamorphic",
      test_id: "TEST-sync-meta",
      relation: "delta_equals_rebuild",
      trials: 20,
      seed: 7,
      counterexamples: [],
    });
    expect(meta.kind).toBe("metamorphic");

    const fault = buildArchitecturalCertificate({
      kind: "fault_recovery",
      test_id: "TEST-crash-recovery",
      fault_kind: "partial_write",
      injected_at: "journal_flush",
      recovered: true,
      invariant_preserved: true,
    });
    expect(fault.kind).toBe("fault_recovery");
  });
});
