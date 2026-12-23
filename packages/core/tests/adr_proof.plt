:- module(adr_proof_tests, []).

:- use_module(library(plunit)).
:- use_module('../src/kb.pl').
:- use_module('../src/adr_proof.pl').
:- use_module('../src/requirement_proof.pl', [requirement_proof_context/4]).
:- use_module('../src/claim_obligations.pl', [claim_obligation/3]).
:- use_module('../src/rpc_server.pl').
:- use_module(kb_fixture).
:- use_module(proof_fixture).

:- begin_tests(adr_proof, [setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))]).

snapshot('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa').

context(Context) :-
    snapshot(Snapshot),
    requirement_proof_context(Snapshot, '2026-05-01T00:02:00Z', 604800, Context).

% An ADR with one scenario and one end-to-end test holding Receipts.
linked_adr(Adr, AdrProps, Receipts) :-
    atom_concat('SCEN-', Adr, Scenario),
    atom_concat('TEST-', Adr, Test),
    pf_entity(adr, Adr, AdrProps),
    pf_entity(scenario, Scenario, []),
    (   Receipts == []
    ->  TestProps = [verification_scope=end_to_end]
    ;   pf_receipts_json(Receipts, Json),
        TestProps = [verification_scope=end_to_end, proof_receipts=Json]
    ),
    pf_entity(test, Test, TestProps),
    fixture_rel(specified_by, Adr, Scenario),
    fixture_rel(verified_by, Scenario, Test).

test(links_alone_earn_nothing) :-
    linked_adr('ADR-links-only', [firmness=firm], []),
    context(Context),
    adr_proof_status('ADR-links-only', Context, Report),
    assertion(Report.requiredEvidence == tested),
    assertion(Report.evidenceLevel == asserted),
    assertion(Report.proofStatus == incomplete),
    assertion(Report.gaps == [missing_proof_receipt]).

test(passing_receipt_makes_a_firm_adr_tested) :-
    pf_receipt([test_id='TEST-ADR-passing'], Receipt),
    linked_adr('ADR-passing', [firmness=firm], [Receipt]),
    context(Context),
    adr_proof_status('ADR-passing', Context, Report),
    assertion(Report.evidenceLevel == tested),
    assertion(Report.proofStatus == satisfied),
    assertion(Report.passingE2eTests == ['TEST-ADR-passing']),
    assertion(Report.gaps == []).

test(failed_receipt_is_a_gap) :-
    pf_receipt([test_id='TEST-ADR-failed', outcome=failed, run_outcome=failed], Receipt),
    linked_adr('ADR-failed', [firmness=firm], [Receipt]),
    context(Context),
    adr_proof_status('ADR-failed', Context, Report),
    assertion(Report.proofStatus == incomplete),
    assertion(Report.gaps == [failed_proof_receipt]).

test(without_a_snapshot_no_receipt_counts) :-
    pf_receipt([test_id='TEST-ADR-nosnap'], Receipt),
    linked_adr('ADR-nosnap', [firmness=firm], [Receipt]),
    adr_proof_status('ADR-nosnap', Report),
    assertion(Report.proofStatus == incomplete),
    assertion(Report.gaps == [proof_snapshot_unavailable]).

test(proved_floor_is_not_met_by_tested_receipts) :-
    pf_receipt([test_id='TEST-ADR-floor'], Receipt),
    linked_adr('ADR-floor', [required_evidence=proved], [Receipt]),
    context(Context),
    adr_proof_status('ADR-floor', Context, Report),
    assertion(Report.evidenceLevel == tested),
    assertion(Report.requiredEvidence == proved),
    assertion(Report.proofStatus == incomplete),
    assertion(Report.gaps == [unproved_claims]).

test(floor_defaults_follow_firmness) :-
    pf_entity(adr, 'ADR-default', [firmness=default]),
    pf_entity(adr, 'ADR-exploratory', [firmness=exploratory]),
    pf_entity(adr, 'ADR-agent', [origin="{\"kind\":\"agent\"}"]),
    pf_entity(adr, 'ADR-person', []),
    pf_entity(adr, 'ADR-approved', [origin="{\"kind\":\"agent\",\"approved_by\":\"maintainer\"}"]),
    findall(Id-Level,
        (   member(Id, ['ADR-default', 'ADR-exploratory', 'ADR-agent', 'ADR-person',
                       'ADR-approved']),
            adr_required_evidence(Id, Level)
        ),
        Levels),
    assertion(Levels == ['ADR-default'-unverified, 'ADR-exploratory'-unverified,
                         'ADR-agent'-unverified, 'ADR-person'-tested,
                         'ADR-approved'-unverified]).

test(exempt_needs_a_reason) :-
    pf_entity(adr, 'ADR-exempt', [firmness=firm, proof_exempt=true,
                                  proof_exempt_reason="Historical context only"]),
    pf_entity(adr, 'ADR-no-reason', [firmness=firm, proof_exempt=true]),
    adr_proof_status('ADR-exempt', Exempt),
    assertion(Exempt.proofStatus == exempt),
    assertion(Exempt.exemptReason == "Historical context only"),
    adr_proof_status('ADR-no-reason', NoReason),
    assertion(NoReason.proofStatus == incomplete).

test(superseded_adrs_are_retired) :-
    pf_entity(adr, 'ADR-old', [status=superseded, firmness=firm]),
    pf_entity(adr, 'ADR-replaced', [status=accepted, firmness=firm]),
    pf_entity(adr, 'ADR-new', [status=accepted]),
    fixture_rel(supersedes, 'ADR-new', 'ADR-replaced'),
    adr_proof_status('ADR-old', Old),
    assertion(Old.proofStatus == retired),
    adr_proof_status('ADR-replaced', Replaced),
    assertion(Replaced.proofStatus == retired),
    adr_proof_summary(['ADR-old', 'ADR-replaced', 'ADR-new'], Summary),
    assertion(Summary.total == 3),
    assertion(Summary.retired == 2),
    assertion(Summary.incomplete == 1).

test(an_adr_claim_has_an_obligation_a_certificate_can_decide) :-
    Claim = 'CLAIM-AAAAAAAAAAAAAAAA',
    pf_entity(adr, 'ADR-claim', [
        status=accepted,
        semantic_inventory="[{\"claim_key\":\"CLAIM-AAAAAAAAAAAAAAAA\",\"status\":\"modeled\"}]"
    ]),
    pf_entity(fact, 'FACT-ADR-SET', [fact_kind=property_value, value_type=set,
        operator=eq, property_key=hosts, value_set=[claude, codex], claim_key=Claim]),
    fixture_rel(requires_property, 'ADR-claim', 'FACT-ADR-SET'),
    claim_obligation('ADR-claim'-Claim, exhaustive, Result),
    assertion(Result = obligation('FACT-ADR-SET', _)).

test(rpc_takes_the_receipt_parameters) :-
    pf_receipt([test_id='TEST-ADR-rpc'], Receipt),
    linked_adr('ADR-rpc', [firmness=firm], [Receipt]),
    snapshot(Snapshot),
    format(string(Request),
        '{"method":"adr_proof_status","params":{"adrId":"ADR-rpc","verificationSnapshot":"~w","checkedAt":"2026-05-01T00:02:00Z"}}',
        [Snapshot]),
    dispatch_rpc_json(Request, Status, Response),
    assertion(Status == 'T'),
    assertion(Response.result.proofStatus == satisfied),
    dispatch_rpc_json('{"method":"adr_proof_status","params":{"adrId":"ADR-rpc"}}', _, NoSnapshot),
    assertion(NoSnapshot.result.proofStatus == incomplete),
    dispatch_rpc_json('{"method":"adr_proof_status","params":{"adrId":"ADR-missing"}}', Missing, _),
    assertion(Missing == 'F').

:- end_tests(adr_proof).
