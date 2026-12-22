:- begin_tests(test_obligations).

:- use_module('../src/kb.pl').
:- use_module('../src/test_obligations.pl').
:- use_module('../src/rpc_server.pl').
:- use_module(kb_fixture).

test(numeric_boundaries_and_cardinality, [
    setup(fixture_kb_open(Dir)),
    cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-obl-num', []),
    fixture_entity(fact, 'FACT-obl-max', [
        fact_kind=property_value,
        subject_key="retry.policy",
        property_key="max_attempts",
        operator=lte,
        value_type=int,
        value_int=3,
        claim_key="CLAIM-RETRY-MAX",
        claim_text="max attempts at most 3"
    ]),
    fixture_rel(requires_property, 'REQ-obl-num', 'FACT-obl-max'),
    requirement_test_obligations('REQ-obl-num', _{limit: 12, offset: 0}, Report),
    assertion(Report.byDimension.numeric_boundary >= 4),
    assertion(Report.totalObligations == Report.byDimension.numeric_boundary),
    forall(member(O, Report.obligations), (
        sub_atom(O.obligationId, 0, 4, _, 'OBL-'),
        O.dimension == numeric_boundary
    )).

test(logic_ir_mcdc_and_unless_exceptions, [
    setup(fixture_kb_open(Dir)),
    cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-obl-mcdc', []),
    RuleJson = "{\"version\":\"kibi.logic.v1\",\"kind\":\"rule\",\"modality\":\"permit\",\"head\":{\"kind\":\"atom\",\"name\":\"access\",\"args\":[{\"kind\":\"var\",\"name\":\"U\",\"type\":\"user\"}]},\"body\":{\"kind\":\"all\",\"items\":[{\"kind\":\"atom\",\"name\":\"authenticated\",\"args\":[{\"kind\":\"var\",\"name\":\"U\",\"type\":\"user\"}]},{\"kind\":\"atom\",\"name\":\"active\",\"args\":[{\"kind\":\"var\",\"name\":\"U\",\"type\":\"user\"}]}]},\"exceptions\":[{\"kind\":\"atom\",\"name\":\"suspended\",\"args\":[{\"kind\":\"var\",\"name\":\"U\",\"type\":\"user\"}]}],\"variables\":[{\"name\":\"U\",\"type\":\"user\"}]}",
    fixture_entity(fact, 'FACT-obl-rule', [
        fact_kind=rule,
        rule_name="access_permit",
        rule_schema_id="FACT-RULE-SCHEMA-ACCESS",
        rule_hash="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        semantic_key="access.permit",
        rule_ir=RuleJson,
        claim_key="CLAIM-ACCESS-RULE",
        claim_text="authenticated and active user permitted unless suspended"
    ]),
    fixture_rel(requires_rule, 'REQ-obl-mcdc', 'FACT-obl-rule'),
    requirement_test_obligations('REQ-obl-mcdc', _{limit: 20, offset: 0}, Report),
    % 1 all_true + 2 conjunct flips + 1 unless exception override = 4
    assertion(Report.byDimension.logic_mcdc == 4),
    findall(G, (member(O, Report.obligations), G = O.generator), Gens),
    assertion(memberchk(mcdc_all_true, Gens)),
    assertion(memberchk(mcdc_clause_flip, Gens)),
    assertion(memberchk(unless_exception_override, Gens)).

test(pairwise_interactions_and_infeasibility_pruning, [
    setup(fixture_kb_open(Dir)),
    cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-obl-pair', []),
    % Two facts on the SAME subject+property: min >= 1 and max <= 10.
    % Infeasible pairs (eq 1 AND eq 10, eq 1 AND gt 10, lt 1 AND eq 10, lt 1 AND gt 10)
    % are pruned by intervals:numeric_constraints_satisfiable/2!
    fixture_entity(fact, 'FACT-obl-min', [
        fact_kind=property_value,
        subject_key="batch.size",
        property_key="count",
        operator=gte,
        value_type=int,
        value_int=1,
        claim_key="CLAIM-BATCH-MIN",
        claim_text="batch size at least 1"
    ]),
    fixture_entity(fact, 'FACT-obl-max2', [
        fact_kind=property_value,
        subject_key="batch.size",
        property_key="count",
        operator=lte,
        value_type=int,
        value_int=10,
        claim_key="CLAIM-BATCH-MAX",
        claim_text="batch size at most 10"
    ]),
    fixture_rel(requires_property, 'REQ-obl-pair', 'FACT-obl-min'),
    fixture_rel(requires_property, 'REQ-obl-pair', 'FACT-obl-max2'),
    requirement_test_obligations('REQ-obl-pair', _{limit: 50, offset: 0, dimensions: [pairwise]}, Report),
    assertion(Report.byDimension.pairwise == 0),

    % Independent second property yields feasible cross-fact 2-wise pairs
    fixture_entity(fact, 'FACT-obl-timeout', [
        fact_kind=property_value,
        subject_key="batch.timeout",
        property_key="seconds",
        operator=lte,
        value_type=int,
        value_int=30,
        claim_key="CLAIM-BATCH-TIMEOUT",
        claim_text="batch timeout at most 30s"
    ]),
    fixture_rel(requires_property, 'REQ-obl-pair', 'FACT-obl-timeout'),
    requirement_test_obligations('REQ-obl-pair', _{limit: 50, offset: 0, dimensions: [pairwise]}, Report2),
    assertion(Report2.byDimension.pairwise >= 4).

test(string_regex_and_state_order_negatives, [
    setup(fixture_kb_open(Dir)),
    cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-obl-str-ord', []),
    fixture_entity(fact, 'FACT-obl-str', [
        fact_kind=property_value,
        subject_key="token.prefix",
        property_key="prefix",
        operator=eq,
        value_type=string,
        value_string="kibi",
        claim_key="CLAIM-TOKEN-PREFIX",
        claim_text="token prefix equals kibi"
    ]),
    fixture_entity(fact, 'FACT-obl-prec', [
        fact_kind=property_value,
        subject_key="pipeline.order",
        property_key="precedes",
        operator=includes,
        value_type=set,
        value_set=["auth -> execute"],
        claim_key="CLAIM-PIPELINE-ORDER",
        claim_text="auth precedes execute"
    ]),
    fixture_entity(fact, 'FACT-obl-trans', [
        fact_kind=property_value,
        subject_key="job.state",
        property_key="transitions",
        operator=eq,
        value_type=set,
        value_set=["pending -> running", "running -> done"],
        claim_key="CLAIM-JOB-TRANSITIONS",
        claim_text="job state transitions"
    ]),
    fixture_rel(requires_property, 'REQ-obl-str-ord', 'FACT-obl-str'),
    fixture_rel(requires_property, 'REQ-obl-str-ord', 'FACT-obl-prec'),
    fixture_rel(requires_property, 'REQ-obl-str-ord', 'FACT-obl-trans'),
    requirement_test_obligations('REQ-obl-str-ord', _{limit: 50, offset: 0}, Report),
    assertion(Report.byDimension.string_regex == 3),
    assertion(Report.byDimension.state_order >= 7),
    findall(G, (member(O, Report.obligations), G = O.generator), Gens),
    assertion(memberchk(string_empty, Gens)),
    assertion(memberchk(string_delimiter_negative, Gens)),
    assertion(memberchk(precedes_inverted_order, Gens)),
    assertion(memberchk(state_forbidden_transition, Gens)).

test(preview_limit_and_rpc_pagination, [
    setup(fixture_kb_open(Dir)),
    cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-obl-page', []),
    fixture_entity(fact, 'FACT-obl-set', [
        fact_kind=property_value,
        subject_key="auth.roles",
        property_key="allowed",
        operator=eq,
        value_type=set,
        value_set=["a","b","c","d","e","f","g","h","i","j","k"],
        claim_key="CLAIM-AUTH-ROLES",
        claim_text="allowed roles"
    ]),
    fixture_entity(fact, 'FACT-obl-num2', [
        fact_kind=property_value,
        subject_key="auth.limit",
        property_key="max",
        operator=lte,
        value_type=int,
        value_int=5,
        claim_key="CLAIM-AUTH-LIMIT",
        claim_text="auth limit at most 5"
    ]),
    fixture_rel(requires_property, 'REQ-obl-page', 'FACT-obl-set'),
    fixture_rel(requires_property, 'REQ-obl-page', 'FACT-obl-num2'),

    % Default preview limit is 12 with totalObligations > 12 and hasMore = true
    dispatch_rpc_json('{"method":"derive_obligations","params":{"entityId":"REQ-obl-page"}}', Status, Resp),
    assertion(Status == 'T'),
    assertion(Resp.ok == true),
    assertion(Resp.result.limit == 12),
    assertion(length(Resp.result.obligations, 12)),
    assertion(Resp.result.totalObligations > 12),
    assertion(Resp.result.previewLimitReached == true),
    assertion(Resp.result.hasMore == true),

    % Second page via offset=12
    dispatch_rpc_json('{"method":"derive_obligations","params":{"entityId":"REQ-obl-page","limit":12,"offset":12}}', Status2, Resp2),
    assertion(Status2 == 'T'),
    assertion(Resp2.ok == true),
    assertion(Resp2.result.offset == 12),
    length(Resp2.result.obligations, Len2),
    assertion(Len2 > 0).

:- end_tests(test_obligations).
