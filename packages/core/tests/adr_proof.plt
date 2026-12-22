:- begin_tests(adr_proof).

:- use_module('../src/kb.pl').
:- use_module('../src/adr_proof.pl').
:- use_module('../src/code_certificates.pl').
:- use_module('../src/rpc_server.pl').
:- use_module(kb_fixture).

test(firm_adr_defaults_to_tested_and_detects_gaps, [
    setup(fixture_kb_open(Dir)),
    cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(adr, 'ADR-layer-dag', [firmness=firm]),
    adr_proof_status('ADR-layer-dag', Report),
    assertion(Report.requiredEvidence == tested),
    assertion(Report.proofStatus == incomplete),
    assertion(memberchk(missing_scenario, Report.gaps)),
    assertion(memberchk(missing_test, Report.gaps)),

    % Linking scenario and test satisfies the ADR proof ladder
    fixture_entity(scenario, 'SCEN-adr-layer-dag', []),
    fixture_entity(test, 'TEST-adr-layer-dag', []),
    fixture_rel(specified_by, 'ADR-layer-dag', 'SCEN-adr-layer-dag'),
    fixture_rel(verified_by, 'SCEN-adr-layer-dag', 'TEST-adr-layer-dag'),
    adr_proof_status('ADR-layer-dag', Report2),
    assertion(Report2.proofStatus == satisfied),
    assertion(Report2.gaps == []),

    % Typed RPC returns the same report
    dispatch_rpc_json('{"method":"adr_proof_status","params":{"adrId":"ADR-layer-dag"}}', Status, Resp),
    assertion(Status == 'T'),
    assertion(Resp.ok == true),
    assertion(Resp.result.proofStatus == satisfied).

test(proof_exempt_and_retired_adrs, [
    setup(fixture_kb_open(Dir)),
    cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(adr, 'ADR-historical-rationale', [
        firmness=firm,
        proof_exempt=true,
        proof_exempt_reason="Historical architecture context only"
    ]),
    adr_proof_status('ADR-historical-rationale', R1),
    assertion(R1.proofStatus == exempt),
    assertion(R1.gaps == []),

    fixture_entity(adr, 'ADR-old-choice', [
        status=superseded,
        firmness=firm
    ]),
    adr_proof_status('ADR-old-choice', R2),
    assertion(R2.proofStatus == retired),
    assertion(R2.gaps == []),

    adr_proof_summary(['ADR-historical-rationale', 'ADR-old-choice'], Summary),
    assertion(Summary.total == 2),
    assertion(Summary.exempt == 1),
    assertion(Summary.retired == 1).

test(dependency_boundary_certificate_accepts_valid_and_rejects_disallowed_edge) :-
    Valid = _{
        version: "kibi.code-certificate.v1",
        kind: "dependency_boundary",
        test_id: "TEST-runtime-layers",
        layers: ["domain", "engine", "operations"],
        allowed_edges: [["engine", "domain"], ["operations", "engine"], ["operations", "domain"]],
        observed_edges: [["engine", "domain"], ["operations", "engine"]],
        violations: []
    },
    code_certificate_check(Valid, ok),

    Disallowed = Valid.put(observed_edges, [["domain", "operations"]]),
    code_certificate_check(Disallowed, rejected(Reason)),
    assertion(sub_string(Reason, _, _, _, "disallowed edge")).

test(conformance_matrix_certificate_accepts_full_and_rejects_missing_cell) :-
    Valid = _{
        version: "kibi.code-certificate.v1",
        kind: "conformance_matrix",
        test_id: "TEST-host-parity",
        implementations: ["claude", "codex"],
        cases: ["firm_edit_guard", "direct_kb_block"],
        results: [
            _{implementation: "claude", case: "firm_edit_guard", passed: true},
            _{implementation: "claude", case: "direct_kb_block", passed: true},
            _{implementation: "codex", case: "firm_edit_guard", passed: true},
            _{implementation: "codex", case: "direct_kb_block", passed: true}
        ]
    },
    code_certificate_check(Valid, ok),

    Missing = Valid.put(results, [
        _{implementation: "claude", case: "firm_edit_guard", passed: true}
    ]),
    code_certificate_check(Missing, rejected(Reason)),
    assertion(sub_string(Reason, _, _, _, "missing passing result")).

test(metamorphic_and_fault_recovery_certificates) :-
    MetaOk = _{
        version: "kibi.code-certificate.v1",
        kind: "metamorphic",
        test_id: "TEST-sync-delta-vs-rebuild",
        relation: "delta_sync_equals_full_rebuild",
        trials: 25,
        seed: 42,
        counterexamples: []
    },
    code_certificate_check(MetaOk, ok),
    MetaFail = MetaOk.put(counterexamples, [_{input: "x"}]),
    code_certificate_check(MetaFail, rejected(_)),

    FaultOk = _{
        version: "kibi.code-certificate.v1",
        kind: "fault_recovery",
        test_id: "TEST-journal-crash-recovery",
        fault_kind: "partial_write_crash",
        injected_at: "journal_commit",
        recovered: true,
        invariant_preserved: true
    },
    code_certificate_check(FaultOk, ok),
    FaultFail = FaultOk.put(recovered, false),
    code_certificate_check(FaultFail, rejected(_)).

:- end_tests(adr_proof).
