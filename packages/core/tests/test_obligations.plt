:- begin_tests(test_obligations).

:- use_module('../src/kb.pl').
:- use_module('../src/test_obligations.pl').
:- use_module('../src/rpc_server.pl').
:- use_module('../src/cases.pl').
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


% --- Coverage needs a scenario that exercises the obligation ---

predicate_fact(Id, Name, Args, Polarity) :-
    atom_string(Id, Key),
    fixture_entity(fact, Id, [fact_kind=predicate, predicate_name=Name, predicate_args=Args,
                              polarity=Polarity, canonical_key=Key]).

scenario(Req, Id, Expects, Assumes) :-
    fixture_entity(scenario, Id, [status=active, expects=Expects]),
    fixture_rel(specified_by, Req, Id),
    forall(member(Fact, Assumes), fixture_rel(assumes, Id, Fact)).

rule_requirement(Req, Body, Exceptions) :-
    fixture_entity(req, Req, []),
    format(string(Json),
           '{"version":"kibi.logic.v1","kind":"rule","modality":"permit","head":{"kind":"atom","name":"access","args":[{"kind":"var","name":"U","type":"user"}]},"body":~w,"exceptions":~w,"variables":[{"name":"U","type":"user"}]}',
           [Body, Exceptions]),
    fixture_entity(fact, 'FACT-rule', [fact_kind=rule, rule_name="r", rule_schema_id="S",
                                       rule_hash="h", semantic_key="k", rule_ir=Json,
                                       claim_key="CLAIM-RULE", claim_text="rule"]),
    fixture_rel(requires_rule, Req, 'FACT-rule').

user_atom(Name, Json) :-
    format(string(Json), '{"kind":"atom","name":"~w","args":[{"kind":"var","name":"U","type":"user"}]}', [Name]).

access_rule(Req) :-
    user_atom(authenticated, A),
    user_atom(active, B),
    user_atom(suspended, C),
    format(string(Body), '{"kind":"all","items":[~s,~s]}', [A, B]),
    format(string(Exceptions), '[~s]', [C]),
    rule_requirement(Req, Body, Exceptions),
    predicate_fact('auth', "authenticated", ["ann"], assert),
    predicate_fact('not-auth', "authenticated", ["ann"], deny),
    predicate_fact('active', "active", ["ann"], assert),
    predicate_fact('not-active', "active", ["ann"], deny),
    predicate_fact('suspended', "suspended", ["ann"], assert),
    predicate_fact('bob-active', "active", ["bob"], assert).

states(Req, Dimension, States) :-
    requirement_test_obligations(Req, _{limit: 200, dimensions: [Dimension]}, Report),
    findall(Key-Coverage,
            (   member(O, Report.obligations),
                obligation_key(O, Key),
                Coverage = O.coverage
            ),
            States0),
    msort(States0, States).

obligation_key(O, Key) :-
    (   O.generator == mcdc_clause_flip,
        sub_string(O.description, Start, _, _, "("),
        sub_string(O.description, End, _, _, " = ")
    ->  From is Start + 1,
        Size is End - From,
        sub_atom(O.description, From, Size, _, Key)
    ;   Key = O.generator
    ).

test(one_rejection_scenario_covers_only_the_flip_it_exercises, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    access_rule('REQ'),
    % Assuming the rule itself states no clause value.
    scenario('REQ', 'S-RULE', rejection, ['FACT-rule']),
    states('REQ', logic_mcdc, None),
    assertion(\+ memberchk(_-covered, None)),
    scenario('REQ', 'S-ANON', rejection, ['not-auth', 'active']),
    states('REQ', logic_mcdc, One),
    assertion(One == ['default:active/1'-uncovered,
                      'default:authenticated/1'-covered,
                      mcdc_all_true-uncovered,
                      unless_exception_override-uncovered]),
    scenario('REQ', 'S-SUSPENDED', rejection, ['auth', 'active', 'suspended']),
    scenario('REQ', 'S-OK', success, ['auth', 'active']),
    states('REQ', logic_mcdc, Three),
    assertion(memberchk(unless_exception_override-covered, Three)),
    assertion(memberchk(mcdc_all_true-covered, Three)),
    assertion(memberchk('default:active/1'-uncovered, Three)).

test(clause_values_must_belong_to_one_binding, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    access_rule('REQ'),
    scenario('REQ', 'S-TWO-USERS', rejection, ['not-auth', 'bob-active']),
    states('REQ', logic_mcdc, States),
    assertion(\+ memberchk(_-covered, States)).

test(any_not_and_inexpressible_clauses, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    user_atom(admin, A),
    user_atom(banned, B),
    format(string(Body), '{"kind":"any","items":[~s,{"kind":"not","item":~s}]}', [A, B]),
    rule_requirement('REQ', Body, "[]"),
    predicate_fact('not-admin', "admin", ["ann"], deny),
    predicate_fact('banned', "banned", ["ann"], assert),
    scenario('REQ', 'S-NONE', rejection, ['not-admin', 'banned']),
    states('REQ', logic_mcdc, States),
    assertion(memberchk(mcdc_all_false-covered, States)),
    assertion(\+ memberchk(mcdc_clause_flip-covered, States)).

test(a_compare_clause_is_unspecified_not_covered, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    Body = '{"kind":"compare","operator":"gt","left":{"kind":"var","name":"U","type":"user"},"right":{"kind":"number","value":1}}',
    rule_requirement('REQ', Body, "[]"),
    scenario('REQ', 'S-REJ', rejection, ['FACT-rule']),
    requirement_test_obligations('REQ', _{}, Report),
    assertion(Report.unspecifiedCount == 2),
    assertion(Report.coveredCount == 0).

string_claim(Req, Operator, Value) :-
    fixture_entity(req, Req, []),
    fixture_entity(fact, 'FACT-name', [fact_kind=property_value, subject_key="user.role",
                                       property_key="name", operator=Operator, value_type=string,
                                       value_string=Value, claim_key="CLAIM-NAME", claim_text="t"]),
    fixture_rel(requires_property, Req, 'FACT-name').

test(a_neq_or_matches_claim_predicts_nothing, [
    forall(member(Operator, [neq, matches])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    string_claim('REQ', Operator, "root"),
    requirement_test_obligations('REQ', _{}, Report),
    assertion(Report.totalObligations == 3),
    assertion(Report.unspecifiedCount == 3),
    forall(member(O, Report.obligations), assertion(O.predicted == unspecified)).

test(a_string_scenario_covers_only_the_class_it_assumes, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    string_claim('REQ', eq, "root"),
    fixture_entity(fact, 'FACT-blank', [fact_kind=property_value, subject_key="user.role",
                                        property_key="name", operator=eq, value_type=string,
                                        value_string="   "]),
    scenario('REQ', 'S-BLANK', rejection, ['FACT-blank']),
    states('REQ', string_regex, States),
    assertion(States == [string_delimiter_negative-uncovered,
                         string_empty-uncovered,
                         string_whitespace-covered]).

order_claim(Req, Property, Operator, Members) :-
    fixture_entity(req, Req, []),
    set_fact('FACT-order', Property, Operator, Members),
    fixture_rel(requires_property, Req, 'FACT-order').

set_fact(Id, Property, Operator, Members) :-
    atom_string(Id, Key),
    fixture_entity(fact, Id, [fact_kind=property_value, subject_key="job", property_key=Property,
                              operator=Operator, value_type=set, value_set=Members,
                              claim_key=Key, claim_text="t"]).

test(arrows_split_only_at_the_arrow, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    order_claim('REQ', "transitions", eq,
                ["in-review -> done", "a \u2192 b",
                 "check (sh scripts/proof-gate.sh) -> push of the merge"]),
    requirement_test_obligations('REQ', _{limit: 200, dimensions: [state_order]}, Report),
    findall(D, (member(O, Report.obligations), O.generator == state_allowed_transition, D = O.description), Allowed0),
    msort(Allowed0, Allowed),
    assertion(Allowed == ["Allowed state transition on job: a -> b",
                          "Allowed state transition on job: check (sh scripts/proof-gate.sh) -> push of the merge",
                          "Allowed state transition on job: in-review -> done"]).

test(a_declared_reverse_transition_is_not_forbidden, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    order_claim('REQ', "transitions", eq, ["in-review -> done", "done\u2192in-review"]),
    requirement_test_obligations('REQ', _{}, Report),
    findall(G, (member(O, Report.obligations), G = O.generator), Generators),
    assertion(\+ memberchk(state_forbidden_transition, Generators)).

test(an_order_scenario_covers_only_the_pair_it_assumes, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    order_claim('REQ', "transitions", eq, ["open -> in-review", "in-review -> done"]),
    set_fact('F-REVERSE', "transitions", includes, ["done -> in-review"]),
    scenario('REQ', 'S-WHOLE', success, ['FACT-order']),
    scenario('REQ', 'S-WHOLE-REJ', rejection, ['FACT-order']),
    scenario('REQ', 'S-REVERSE', rejection, ['F-REVERSE']),
    requirement_test_obligations('REQ', _{limit: 200, dimensions: [state_order]}, Report),
    findall(S, (member(O, Report.obligations), O.coverage == covered, member(S, O.scenarios)), Covering),
    assertion(Covering == ['S-REVERSE']),
    assertion(Report.coveredCount == 1).

test(a_missing_predecessor_is_unspecified, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    order_claim('REQ', "precedes", includes, ["auth -> run-job"]),
    set_fact('F-ORDERED', "precedes", includes, ["auth -> run-job"]),
    set_fact('F-INVERTED', "precedes", includes, ["run-job -> auth"]),
    scenario('REQ', 'S-OK', success, ['F-ORDERED']),
    scenario('REQ', 'S-INV', rejection, ['F-INVERTED']),
    states('REQ', state_order, States),
    assertion(States == [precedes_inverted_order-covered,
                         precedes_missing_predecessor-unspecified,
                         precedes_valid_order-covered]).

test(a_mixed_pair_is_covered_by_a_rejecting_scenario_in_both_classes, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    forall(member(Id-Subject-Value, ['F-A'-"a"-3, 'F-B'-"b"-5]),
           ( atom_string(Id, Key),
             fixture_entity(fact, Id, [fact_kind=property_value, subject_key=Subject,
                                       property_key="n", operator=lte, value_type=int,
                                       value_int=Value, claim_key=Key, claim_text="t"]),
             fixture_rel(requires_property, 'REQ', Id) )),
    forall(member(Id-Subject-Value, ['V-A'-"a"-3, 'V-B'-"b"-6]),
           fixture_entity(fact, Id, [fact_kind=property_value, subject_key=Subject,
                                     property_key="n", operator=eq, value_type=int,
                                     value_int=Value])),
    scenario('REQ', 'S', rejection, ['V-A', 'V-B']),
    requirement_test_obligations('REQ', _{dimensions: [pairwise]}, Report),
    assertion(Report.coveredCount == 1),
    forall(( member(O, Report.obligations), O.coverage == covered ),
           assertion(O.predicted == rejection)).

test(preview_limit_reached_compares_with_the_requested_limit, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    string_claim('REQ', eq, "root"),
    requirement_test_obligations('REQ', _{limit: 3}, All),
    assertion(All.previewLimitReached == false),
    requirement_test_obligations('REQ', _{limit: 2}, Some),
    assertion(Some.previewLimitReached == true).

test(rpc_refuses_an_unknown_entity, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    dispatch_rpc_json('{"method":"derive_obligations","params":{"entityId":"REQ-absent"}}', Status, Response),
    assertion(Status == 'F'),
    assertion(Response.error.code == entity_not_found).

test(rpc_refuses_unknown_dimensions, [
    forall(member(Dimensions, ['["bogus"]', '[1]', '"pairwise"'])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    format(atom(Request), '{"method":"derive_obligations","params":{"entityId":"REQ","dimensions":~w}}', [Dimensions]),
    dispatch_rpc_json(Request, Status, Response),
    assertion(Status == 'F'),
    assertion(Response.error.code == invalid_params),
    assertion(Response.error.details.param == dimensions).

test(negative_literals_and_constant_arguments_must_match, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    Body = '{"kind":"atom","name":"allowed","polarity":"negative","args":[{"kind":"const","value":"ann","type":"user"},{"kind":"number","value":2}]}',
    rule_requirement('REQ', Body, "[]"),
    predicate_fact('other', "allowed", ["bob", "2"], deny),
    predicate_fact('denied', "allowed", ["ann", "2"], deny),
    scenario('REQ', 'S-OTHER', success, ['other']),
    states('REQ', logic_mcdc, Unrelated),
    assertion(\+ memberchk(_-covered, Unrelated)),
    scenario('REQ', 'S-DENIED', success, ['denied']),
    states('REQ', logic_mcdc, States),
    assertion(States == [mcdc_condition_false-uncovered, mcdc_condition_true-covered]).

% --- Waivers, identity and condition-level MC/DC ---

bound_fact(Req, Id, Subject, Value, Extra) :-
    atom_string(Id, Key),
    fixture_entity(fact, Id, [fact_kind=property_value, subject_key=Subject, property_key="n",
                              operator=lte, value_type=int, value_int=Value,
                              claim_key=Key, claim_text="t"|Extra]),
    fixture_rel(requires_property, Req, Id).

test(a_pair_with_a_waived_value_is_waived, [
    forall(member(SecondWaiver, [[case_waiver="unit suite", case_waiver_approved_by="m"], []])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    bound_fact('REQ', 'F-A', "a.x", 3, [case_waiver="unit suite", case_waiver_approved_by="m"]),
    bound_fact('REQ', 'F-B', "b.y", 5, SecondWaiver),
    requirement_test_obligations('REQ', _{dimensions: [pairwise]}, Report),
    assertion(Report.totalObligations > 0),
    assertion(Report.waivedCount == Report.totalObligations).

test(one_claim_on_two_subjects_keeps_both_sets_of_obligations, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    forall(member(Id-Subject, ['F-A'-"a.x", 'F-B'-"b.y"]),
           ( fixture_entity(fact, Id, [fact_kind=property_value, subject_key=Subject,
                                       property_key="n", operator=lte, value_type=int,
                                       value_int=3, claim_key="CLAIM-SAME", claim_text="t"]),
             fixture_rel(requires_property, 'REQ', Id) )),
    requirement_test_obligations('REQ', _{limit: 200, dimensions: [numeric_boundary]}, Report),
    findall(S, (member(O, Report.obligations), S = O.subjectKey), Subjects),
    msort(Subjects, Sorted),
    assertion(Sorted == ['a.x', 'a.x', 'a.x', 'a.x', 'b.y', 'b.y', 'b.y', 'b.y']).

test(two_rules_of_one_claim_keep_both_sets_of_obligations, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    forall(member(Id-Shape, ['R-A'-all([admin, active]), 'R-B'-all([owner, active])]),
           ( body_json(Shape, Body),
             rule_fact(Id, "rule", "permit", Body, "[]"),
             fixture_rel(requires_rule, 'REQ', Id) )),
    requirement_test_obligations('REQ', _{}, Report),
    assertion(Report.totalObligations == 6).

rule_fact(Id, Kind, Modality, Body, Exceptions) :-
    (   Kind == "constraint"
    ->  Head = ''
    ;   Head = '"head":{"kind":"atom","name":"access","args":[{"kind":"var","name":"U","type":"user"}]},'
    ),
    format(string(Json),
           '{"version":"kibi.logic.v1","kind":"~w","modality":"~w",~w"body":~w,"exceptions":~w,"variables":[{"name":"U","type":"user"}]}',
           [Kind, Modality, Head, Body, Exceptions]),
    fixture_entity(fact, Id, [fact_kind=rule, rule_name="r", rule_schema_id="S",
                              rule_hash="h", semantic_key="k", rule_ir=Json,
                              claim_key="CLAIM-RULE", claim_text="rule"]).

% Body text for all/any over user atoms, e.g. all([any([x, y]), z]).
body_json(Items, Kind, Json) :-
    maplist(body_json, Items, Parts),
    atomic_list_concat(Parts, ',', Joined),
    format(string(Json), '{"kind":"~w","items":[~w]}', [Kind, Joined]).

body_json(all(Items), Json) :- !, body_json(Items, all, Json).
body_json(any(Items), Json) :- !, body_json(Items, any, Json).
body_json(not(Name), Json) :- !,
    format(string(Json), '{"kind":"atom","name":"~w","polarity":"negative","args":[{"kind":"var","name":"U","type":"user"}]}', [Name]).
body_json(compare, '{"kind":"compare","operator":"gt","left":{"kind":"var","name":"U","type":"user"},"right":{"kind":"number","value":1}}') :- !.
body_json(Name, Json) :- user_atom(Name, Json).

condition_requirement(Shape) :-
    body_json(Shape, Body),
    rule_requirement('REQ', Body, "[]").

mcdc_report(Report) :-
    requirement_test_obligations('REQ', _{limit: 200, dimensions: [logic_mcdc]}, Report).

test(mcdc_asks_every_condition_of_a_nested_rule_to_decide_alone, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    condition_requirement(all([any([x, y]), z])),
    mcdc_report(Before),
    % x alone, y alone, neither; z with and without.
    assertion(Before.totalObligations == 5),
    forall(member(Name, [x, y, z]),
           ( atom_concat('yes-', Name, Yes), atom_string(Name, Text), predicate_fact(Yes, Text, ["ann"], assert) )),
    predicate_fact('no-x', "x", ["ann"], deny),
    predicate_fact('no-y', "y", ["ann"], deny),
    scenario('REQ', 'S-X', success, ['yes-x', 'no-y', 'yes-z']),
    mcdc_report(One),
    assertion(One.coveredCount == 2),
    scenario('REQ', 'S-NEITHER', rejection, ['no-x', 'no-y', 'yes-z']),
    mcdc_report(Two),
    assertion(Two.coveredCount == 3),
    assertion(Two.uncoveredCount == 2).

test(a_repeated_atom_is_one_condition, [
    forall(member(Shape-Total, [any([x, x])-2, all([x, x])-2, any([x, all([x, y])])-2,
                                any([x, not(x)])-0, all([x, not(x)])-0])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    condition_requirement(Shape),
    predicate_fact('yes-x', "x", ["ann"], assert),
    predicate_fact('no-x', "x", ["ann"], deny),
    scenario('REQ', 'S-YES', success, ['yes-x']),
    scenario('REQ', 'S-NO', rejection, ['no-x']),
    mcdc_report(Report),
    assertion(Report.totalObligations == Total),
    assertion(Report.coveredCount == Total).

test(an_exception_is_decided_condition_by_condition, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    user_atom(a, Body),
    body_json(any([s, t]), Exception),
    format(string(Exceptions), '[~w]', [Exception]),
    rule_requirement('REQ', Body, Exceptions),
    mcdc_report(Report),
    findall(G, (member(O, Report.obligations), G = O.generator), Generators0),
    msort(Generators0, Generators),
    assertion(Generators == [mcdc_condition_false, mcdc_condition_true,
                             unless_exception_override, unless_exception_override]).

test(many_disjunctions_before_a_compare_answer_at_once, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    findall(any([P, Q]),
            ( between(1, 24, I), atom_concat(p, I, P), atom_concat(q, I, Q) ),
            Groups),
    append(Groups, [compare], Items),
    condition_requirement(all(Items)),
    forall(between(1, 24, I),
           forall(member(Letter, [p, q]),
                  ( atom_concat(Letter, I, Name), atom_concat('F-', Name, Id), atom_string(Name, Text),
                    predicate_fact(Id, Text, ["ann"], assert) ))),
    findall(Id, (between(1, 24, I), member(Letter, ['F-p', 'F-q']), atom_concat(Letter, I, Id)), Assumed),
    scenario('REQ', 'S', success, Assumed),
    call_with_time_limit(10, mcdc_report(Report)),
    assertion(Report.unspecifiedCount == Report.totalObligations).

test(a_rule_that_does_not_apply_predicts_what_its_modality_says, [
    forall(member(Kind-Modality-Trigger-NonTrigger,
                  ["rule"-"oblige"-success-unspecified,
                   "rule"-"assert"-success-unspecified,
                   "rule"-"permit"-success-rejection,
                   "rule"-"forbid"-rejection-success,
                   "rule"-"deny"-rejection-success,
                   "constraint"-"oblige"-success-rejection,
                   "constraint"-"forbid"-rejection-success])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    user_atom(a, Body),
    rule_fact('F-R', Kind, Modality, Body, "[]"),
    fixture_rel(requires_rule, 'REQ', 'F-R'),
    mcdc_report(Report),
    findall(G-P, (member(O, Report.obligations), G = O.generator, P = O.predicted), Pairs0),
    msort(Pairs0, Pairs),
    assertion(Pairs == [mcdc_condition_false-NonTrigger, mcdc_condition_true-Trigger]).

test(an_excepted_case_of_a_constraint_is_not_predicted_to_be_refused, [
    forall(member(Modality-Predicted, ["oblige"-unspecified, "assert"-unspecified,
                                       "permit"-unspecified, "forbid"-success, "deny"-success])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    user_atom(valid, Body),
    user_atom(legacy, Exception),
    format(string(Exceptions), '[~w]', [Exception]),
    rule_fact('F-R', "constraint", Modality, Body, Exceptions),
    fixture_rel(requires_rule, 'REQ', 'F-R'),
    mcdc_report(Report),
    findall(P-D, (member(O, Report.obligations), O.generator == unless_exception_override,
                  P = O.predicted, D = O.description),
            Overrides),
    assertion(Overrides == [Predicted-"Exception override: the rule body holds and an unless-clause (default:legacy/1 = true) triggers"]).

test(an_override_of_a_body_the_exception_refutes_claims_no_holding_body, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    body_json(not(b), Body),
    user_atom(b, Exception),
    format(string(Exceptions), '[~w]', [Exception]),
    rule_requirement('REQ', Body, Exceptions),
    mcdc_report(Report),
    findall(D, (member(O, Report.obligations), O.generator == unless_exception_override,
                D = O.description),
            Descriptions),
    assertion(Descriptions == ["Exception override: an unless-clause (default:b/1 = true) triggers"]).

% The witnesses fix legacy, not which of the two unless-clauses applies.
test(a_constraint_case_that_may_be_excepted_is_not_predicted_to_be_refused, [
    forall(member(Body0-Clauses-Expected,
                  [valid-[all([legacy, imported]), all([legacy, archived])]
                       -["legacy"-unspecified],
                   x-[all([not(x), y])]-["x"-unspecified]])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    body_json(Body0, Body),
    maplist(body_json, Clauses, ClauseJson),
    atomic_list_concat(ClauseJson, ',', Joined),
    format(string(Exceptions), '[~w]', [Joined]),
    rule_fact('F-R', "constraint", "oblige", Body, Exceptions),
    fixture_rel(requires_rule, 'REQ', 'F-R'),
    mcdc_report(Report),
    forall(member(Name-Predicted, Expected),
           ( findall(P, (member(O, Report.obligations), P = O.predicted, P \== success,
                         format(string(Label), "default:~w/1 =", [Name]),
                         sub_string(O.description, _, _, _, Label)),
                     Ps),
             assertion(Ps \== []),
             assertion(forall(member(P, Ps), P == Predicted)) )).

% A scenario that assumes what an uncovered obligation lists, and expects its
% prediction, covers it.
assume_listed(Req, Index, Obligation) :-
    format(atom(ScenId), 'S-LISTED-~w', [Index]),
    findall(FactId,
        (   nth0(Position, Obligation.assumptions, Assumption),
            format(atom(FactId), 'F-LISTED-~w-~w', [Index, Position]),
            assumption_fact(FactId, Assumption)
        ),
        FactIds),
    scenario(Req, ScenId, Obligation.predicted, FactIds).

assumption_fact(Id, Assumption) :-
    Assumption.fact_kind == predicate,
    !,
    atom_string(Name, Assumption.predicate_name),
    atom_string(Name, NameText),
    predicate_fact(Id, NameText, Assumption.predicate_args, Assumption.polarity).
assumption_fact(Id, Assumption) :-
    atom_concat(value_, Assumption.value_type, ValueKey),
    Value = Assumption.value,
    format(string(Subject), '~w', [Assumption.subject_key]),
    format(string(Property), '~w', [Assumption.property_key]),
    fixture_entity(fact, Id, [
        fact_kind=property_value,
        subject_key=Subject,
        property_key=Property,
        operator=Assumption.operator,
        value_type=Assumption.value_type,
        ValueKey=Value
    ]).

still_uncovered(Obligation) :-
    get_dict(coverage, Obligation, uncovered).

listed_assumptions_cover(Req) :-
    requirement_test_obligations(Req, _{limit: 200}, Before),
    include(still_uncovered, Before.obligations, Uncovered),
    assertion(Uncovered \== []),
    forall(nth0(Index, Uncovered, Obligation),
           assume_listed(Req, Index, Obligation)),
    requirement_test_obligations(Req, _{limit: 200, uncoveredOnly: true}, After),
    assertion(After.obligations == []),
    assertion(After.matchingObligations == 0),
    assertion(After.totalObligations == Before.totalObligations).

% The MC/DC witnesses of the rule fact, as mcdc_rule_obligations builds them.
rule_witnesses(FactId, Witnesses) :-
    once(mcdc_witnesses(FactId, Witnesses)).

mcdc_witnesses(FactId, Witnesses) :-
    once(kb:kb_entity(FactId, fact, Props)),
    once(logic_ir:logic_rule_from_props(Props, rule(_, _, _, Body, Exceptions, _, _, _, _, _))),
    test_obligations:expression_formula(Body, BodyFormula),
    maplist(test_obligations:expression_formula, Exceptions, Unless),
    maplist(test_obligations:negated, Unless, NoneHolds),
    test_obligations:canonical(all([BodyFormula|NoneHolds]), Decision),
    test_obligations:conditions([BodyFormula|Unless], Conditions),
    test_obligations:unstated_defaults(BodyFormula, Unless, Defaults),
    findall(witness(Vector, Defaults),
            ( member(Condition, Conditions),
              test_obligations:condition_witness(Decision, Condition, _, _, Vector) ),
            Witnesses).

% What a witness assumes, stated as facts, exercises that witness.
test(a_witness_is_exercised_by_the_assumptions_it_lists, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    body_json(all([any([x, not(y)]), z]), Body),
    body_json(any([s, t]), Exception),
    format(string(Exceptions), '[~w]', [Exception]),
    rule_requirement('REQ', Body, Exceptions),
    rule_witnesses('FACT-rule', Witnesses),
    assertion((member(witness(Open, _), Witnesses), memberchk(any(_), Open))),
    forall(nth0(Index, Witnesses, Witness),
           ( test_obligations:rule_assumptions(Witness, Assumptions),
             assertion(Assumptions \== []),
             format(atom(ScenId), 'S-~w', [Index]),
             findall(Id,
                     ( nth0(Position, Assumptions, Assumption),
                       format(atom(Id), 'F-~w-~w', [Index, Position]),
                       assumption_fact(Id, Assumption) ),
                     Ids),
             scenario('REQ', ScenId, success, Ids),
             assertion(test_obligations:rule_exercised(Witness, ScenId)) )).

% permit open(root) when enabled(root) and (admin(root) or member(X))
% unless admin(X): where enabled(root) is false, stating admin(root) would
% also raise the exception, so the witness states another disjunct.
test(a_disjunct_that_raises_the_exception_is_not_chosen, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    Root = '{"kind":"const","value":"root","type":"user"}',
    Variable = '{"kind":"var","name":"X","type":"user"}',
    format(string(Json),
           '{"version":"kibi.logic.v1","kind":"rule","modality":"permit","head":{"kind":"atom","name":"open","args":[~w]},"body":{"kind":"all","items":[{"kind":"atom","name":"enabled","args":[~w]},{"kind":"any","items":[{"kind":"atom","name":"admin","args":[~w]},{"kind":"atom","name":"member","args":[~w]}]}]},"exceptions":[{"kind":"atom","name":"admin","args":[~w]}],"variables":[{"name":"X","type":"user"}]}',
           [Root, Root, Root, Variable, Variable]),
    fixture_entity(req, 'REQ', []),
    fixture_entity(fact, 'FACT-rule', [fact_kind=rule, rule_name="r", rule_schema_id="S",
                                       rule_hash="h", semantic_key="k", rule_ir=Json,
                                       claim_key="CLAIM-RULE", claim_text="rule"]),
    fixture_rel(requires_rule, 'REQ', 'FACT-rule'),
    rule_witnesses('FACT-rule', Witnesses),
    forall(nth0(Index, Witnesses, Witness),
           ( test_obligations:rule_assumptions(Witness, Assumptions),
             ( Assumptions == [] -> true
             ; assumed_exercises('REQ', Index, Assumptions, Witness) ) )),
    findall(Names,
            ( member(Witness, Witnesses),
              test_obligations:rule_assumptions(Witness, Assumptions),
              findall(Name, ( member(A, Assumptions), Name = A.predicate_name ), Names),
              memberchk(member, Names) ),
            Member),
    assertion(Member \== []).

assumed_exercises(Req, Index, Assumptions, Witness) :-
    format(atom(ScenId), 'S-~w', [Index]),
    findall(Id,
            ( nth0(Position, Assumptions, Assumption),
              format(atom(Id), 'F-~w-~w', [Index, Position]),
              assumption_fact(Id, Assumption) ),
            Ids),
    scenario(Req, ScenId, success, Ids),
    assertion(test_obligations:rule_exercised(Witness, ScenId)).

test(a_witness_predicates_cannot_state_assumes_nothing, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    condition_requirement(all([x, compare])),
    mcdc_report(Report),
    forall(member(O, Report.obligations), assertion(O.assumptions == [])).

test(listed_predicate_assumptions_cover_their_obligations, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    user_atom(authenticated, A),
    user_atom(active, B),
    user_atom(suspended, C),
    format(string(Body), '{"kind":"all","items":[~s,~s]}', [A, B]),
    format(string(Exceptions), '[~s]', [C]),
    rule_requirement('REQ', Body, Exceptions),
    listed_assumptions_cover('REQ').

test(listed_assumptions_cover_disjunctions_and_negations, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    user_atom(admin, A),
    user_atom(banned, B),
    format(string(Body), '{"kind":"any","items":[~s,{"kind":"not","item":~s}]}', [A, B]),
    rule_requirement('REQ', Body, "[]"),
    listed_assumptions_cover('REQ').

test(listed_value_assumptions_cover_string_and_order_obligations, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    fixture_entity(fact, 'F-MODE', [fact_kind=property_value, subject_key="job",
        property_key="mode", operator=eq, value_type=string, value_string="strict",
        claim_key="CLAIM-MODE", claim_text="mode is strict"]),
    fixture_entity(fact, 'F-ORDER', [fact_kind=property_value, subject_key="job",
        property_key="transitions", operator=eq, value_type=set,
        value_set=["queued -> sent"], claim_key="CLAIM-ORDER", claim_text="order"]),
    fixture_rel(requires_property, 'REQ', 'F-MODE'),
    fixture_rel(requires_property, 'REQ', 'F-ORDER'),
    listed_assumptions_cover('REQ').

% --- A drafted outcome is what every fact on the property allows ---

count_fact(Req, Id, Operator, Value, Extra) :-
    atom_string(Id, Key),
    fixture_entity(fact, Id, [fact_kind=property_value, subject_key="batch", property_key="n",
                              operator=Operator, value_type=int, value_int=Value,
                              claim_key=Key, claim_text="t"|Extra]),
    fixture_rel(requires_property, Req, Id).

constrains_batch(Req) :-
    atom_concat('FACT-subject-', Req, Id),
    fixture_entity(fact, Id, [fact_kind=subject, subject_key="batch"]),
    fixture_rel(constrains, Req, Id).

predicted(Req, Dimension, Predicted) :-
    requirement_test_obligations(Req, _{limit: 200, dimensions: [Dimension]}, Report),
    findall(Text-Outcome,
            ( member(O, Report.obligations), Text = O.description, Outcome = O.predicted ),
            Predicted).

% Scenarios drafted as the obligations state them: scenario-feasibility
% refuses none.
drafts_are_feasible(Req) :-
    requirement_test_obligations(Req, _{limit: 200}, Report),
    forall(( member(O, Report.obligations), O.predicted \== unspecified, O.assumptions \== [] ),
           draft(Req, O)),
    findall(Scenario-Reason, checks:infeasible_scenario(Scenario, _, _, _, Reason), Refused),
    assertion(Refused == []).

draft(Req, Obligation) :-
    Id = Obligation.obligationId,
    findall(Fact,
            ( nth1(N, Obligation.assumptions, Assumption),
              format(atom(Fact), '~w-~w', [Id, N]),
              assumed_fact(Fact, Assumption)
            ),
            Facts),
    scenario(Req, Id, Obligation.predicted, Facts).

assumed_fact(Id, Assumption) :-
    _{value_type: Type, value: Value} :< Assumption,
    dict_pairs(Assumption, _, Pairs0),
    exclude([Key-_]>>memberchk(Key, [value, value_type]), Pairs0, Pairs),
    findall(Key=Kept,
            ( member(Key-Stated, Pairs), stored_as(Key, Stated, Kept) ),
            Properties),
    atom_concat(value_, Type, ValueKey),
    atom_string(Id, Key),
    append(Properties, [value_type=Type, ValueKey=Value, claim_key=Key, claim_text="t"], All),
    fixture_entity(fact, Id, All).

stored_as(Key, Value, Value) :-
    memberchk(Key, [fact_kind, operator]),
    !.
stored_as(_, Value, Text) :-
    format(string(Text), '~w', [Value]).

test(a_value_another_fact_refuses_is_predicted_as_refused, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-one', []),
    count_fact('REQ-one', 'FACT-min', gte, 1, []),
    count_fact('REQ-one', 'FACT-max', lte, 1, []),
    predicted('REQ-one', numeric_boundary, Predicted),
    assertion(memberchk("eq 0"-rejection, Predicted)),
    assertion(memberchk("gte 2"-rejection, Predicted)),
    assertion(memberchk("eq 1"-success, Predicted)),
    assertion(\+ memberchk("eq 0"-success, Predicted)),
    predicted('REQ-one', pairwise, Pairs),
    assertion(memberchk("2-wise: (batch.n eq 1) AND (batch.n eq 1)"-success, Pairs)),
    drafts_are_feasible('REQ-one').

test(a_value_another_requirement_refuses_has_no_outcome, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-here', []),
    fixture_entity(req, 'REQ-there', []),
    count_fact('REQ-here', 'FACT-here', lte, 5, []),
    count_fact('REQ-there', 'FACT-there', gte, 1, []),
    constrains_batch('REQ-there'),
    requirement_test_obligations('REQ-here', _{limit: 200, dimensions: [numeric_boundary]}, Report),
    once(( member(Zero, Report.obligations), Zero.description == "eq 0" )),
    assertion(Zero.predicted == unspecified),
    assertion(Zero.coverage == unspecified),
    assertion(Zero.unresolved == "REQ-there refuses this value"),
    drafts_are_feasible('REQ-here').

test(contradicting_and_time_bounded_facts_predict_no_success, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-clash', []),
    count_fact('REQ-clash', 'FACT-two', eq, 2, []),
    count_fact('REQ-clash', 'FACT-three', eq, 3, []),
    predicted('REQ-clash', numeric_boundary, Clashing),
    assertion(\+ memberchk(_-success, Clashing)),
    fixture_entity(req, 'REQ-later', []),
    fixture_entity(fact, 'FACT-now', [fact_kind=property_value, subject_key="job", property_key="m",
                                      operator=lte, value_type=int, value_int=9,
                                      claim_key="CLAIM-NOW", claim_text="t"]),
    fixture_entity(fact, 'FACT-later', [fact_kind=property_value, subject_key="job", property_key="m",
                                        operator=gte, value_type=int, value_int=1,
                                        valid_from="2031-01-01T00:00:00Z",
                                        claim_key="CLAIM-LATER", claim_text="t"]),
    fixture_rel(requires_property, 'REQ-later', 'FACT-now'),
    fixture_rel(requires_property, 'REQ-later', 'FACT-later'),
    requirement_test_obligations('REQ-later', _{limit: 200, dimensions: [numeric_boundary]}, Report),
    once(( member(Zero, Report.obligations), Zero.factIds == ['FACT-now'], Zero.description == "eq 0" )),
    assertion(Zero.predicted == unspecified),
    assertion(sub_string(Zero.unresolved, _, _, _, "certain times")),
    drafts_are_feasible('REQ-later').

test(scopes_and_units_are_those_of_the_fact, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-scoped', []),
    count_fact('REQ-scoped', 'FACT-small', lte, 1, [scope="small", unit="s"]),
    count_fact('REQ-scoped', 'FACT-large', gte, 5, [scope="large", unit="s"]),
    requirement_test_obligations('REQ-scoped', _{limit: 200, dimensions: [numeric_boundary]}, Report),
    forall(member(O, Report.obligations),
           ( O.assumptions = [A], assertion(A.unit == s), assertion(memberchk(A.scope, [small, large])) )),
    once(( member(Zero, Report.obligations), Zero.factIds == ['FACT-small'], Zero.description == "eq 0" )),
    assertion(Zero.predicted == success),
    drafts_are_feasible('REQ-scoped').

test(a_set_member_another_fact_refuses_is_predicted_as_refused, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-set', []),
    set_fact('FACT-allowed', "transitions", eq, ["a -> b"]),
    set_fact('FACT-barred', "transitions", excludes, ["a -> b"]),
    set_fact('FACT-some', "tags", includes, ["x", "y"]),
    set_fact('FACT-within', "tags", subset_of, ["x", "z"]),
    forall(member(Fact, ['FACT-allowed', 'FACT-barred', 'FACT-some', 'FACT-within']),
           fixture_rel(requires_property, 'REQ-set', Fact)),
    requirement_test_obligations('REQ-set', _{limit: 200}, Report),
    forall(member(O, Report.obligations),
           ( O.generator == state_allowed_transition -> assertion(O.predicted == rejection) ; true )),
    findall(Member-Outcome,
            ( member(O, Report.obligations), O.factIds == ['FACT-some'], O.generator == member,
              O.assumptions = [A], A.value = [Member], Outcome = O.predicted ),
            Members0),
    msort(Members0, Members),
    assertion(Members == [x-success, y-rejection]).

test(a_rule_of_the_requirement_refuses_values_too, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ-rule', []),
    count_fact('REQ-rule', 'FACT-most', lte, 20, []),
    N = '{"kind":"var","name":"N","type":"int"}',
    format(string(Json),
           '{"version":"kibi.logic.v1","kind":"rule","modality":"forbid","head":{"kind":"atom","name":"run","args":[]},"body":{"kind":"all","items":[{"kind":"atom","namespace":"batch","name":"n","args":[~w]},{"kind":"compare","operator":"gt","left":~w,"right":{"kind":"number","value":10}}]},"exceptions":[],"variables":[{"name":"N","type":"int"}]}',
           [N, N]),
    fixture_entity(fact, 'FACT-cap', [fact_kind=rule, rule_name="cap", rule_schema_id="S",
                                      rule_hash="h", semantic_key="k", rule_ir=Json,
                                      claim_key="CLAIM-CAP", claim_text="rule"]),
    fixture_rel(requires_rule, 'REQ-rule', 'FACT-cap'),
    predicted('REQ-rule', numeric_boundary, Predicted),
    assertion(memberchk("eq 20"-rejection, Predicted)),
    assertion(memberchk("eq 0"-success, Predicted)),
    drafts_are_feasible('REQ-rule').

% --- A rule witness is resolved against the other rules ---

open_rule(Req, Id, Kind, Modality, Body) :-
    body_json(Body, Json),
    (   Kind == constraint
    ->  Head = ''
    ;   Head = '"head":{"kind":"atom","name":"access","args":[{"kind":"var","name":"U","type":"user"}]},'
    ),
    format(string(Ir),
           '{"version":"kibi.logic.v1","kind":"~w","modality":"~w",~w"body":~w,"exceptions":[],"variables":[{"name":"U","type":"user"}]}',
           [Kind, Modality, Head, Json]),
    atom_string(Id, Key),
    fixture_entity(fact, Id, [fact_kind=rule, rule_name="r", rule_schema_id="S",
                              rule_hash="h", semantic_key="k", rule_ir=Ir,
                              claim_key=Key, claim_text="rule"]),
    fixture_rel(requires_rule, Req, Id).

% The outcome of each witness of Id's obligations, by the facts it states.
rule_outcomes(Req, Id, Outcomes) :-
    requirement_test_obligations(Req, _{limit: 200, dimensions: [logic_mcdc]}, Report),
    findall(Stated-Outcome,
            ( member(O, Report.obligations), O.factIds == [Id],
              findall(Name-Polarity,
                      ( member(A, O.assumptions),
                        atom_string(Name, A.predicate_name), Polarity = A.polarity ),
                      Stated0),
              msort(Stated0, Stated),
              Outcome = O.predicted ),
            Outcomes0),
    msort(Outcomes0, Outcomes).

test(a_rule_of_the_opposite_outcome_leaves_a_witness_open, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    open_rule('REQ', 'R-permit', rule, permit, any([admin, owner])),
    open_rule('REQ', 'R-forbid', rule, forbid, admin),
    rule_outcomes('REQ', 'R-permit', Permit),
    assertion(memberchk([admin-assert, owner-deny]-unspecified, Permit)),
    assertion(memberchk([admin-deny, owner-assert]-success, Permit)),
    assertion(memberchk([admin-deny, owner-deny]-rejection, Permit)),
    rule_outcomes('REQ', 'R-forbid', Forbid),
    assertion(memberchk([admin-assert]-unspecified, Forbid)),
    % Nothing permits a user who is not an admin and states no owner.
    assertion(memberchk([admin-deny]-unspecified, Forbid)),
    requirement_test_obligations('REQ', _{limit: 200}, Report),
    once(( member(O, Report.obligations), sub_string(O.get(unresolved, ""), _, _, _, "R-forbid") )).

test(oblige_assert_and_constraint_rules_are_resolved_alike, [
    forall(member(Kind-Modality, [rule-oblige, rule-assert, constraint-permit])),
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    open_rule('REQ', 'R-one', Kind, Modality, admin),
    open_rule('REQ', 'R-forbid', rule, forbid, admin),
    rule_outcomes('REQ', 'R-one', One),
    assertion(memberchk([admin-assert]-unspecified, One)),
    rule_outcomes('REQ', 'R-forbid', Forbid),
    (   Kind == rule
    ->  assertion(memberchk([admin-assert]-unspecified, Forbid))
    ;   % A met constraint allows nothing by itself.
        assertion(memberchk([admin-assert]-rejection, Forbid))
    ).

test(another_requirements_rule_leaves_a_predicted_success_open, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    fixture_entity(req, 'REQ-other', []),
    fixture_entity(req, 'REQ-old', [status=deprecated]),
    open_rule('REQ', 'R-permit', rule, permit, admin),
    open_rule('REQ-old', 'R-old', rule, forbid, admin),
    rule_outcomes('REQ', 'R-permit', Alone),
    assertion(memberchk([admin-assert]-success, Alone)),
    open_rule('REQ-other', 'R-other', rule, forbid, admin),
    open_rule('REQ-other', 'R-apart', rule, forbid, owner),
    rule_outcomes('REQ', 'R-permit', Both),
    assertion(memberchk([admin-assert]-unspecified, Both)),
    assertion(memberchk([admin-deny]-rejection, Both)).

test(a_rule_on_a_condition_the_facts_cannot_state_leaves_success_open, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    open_rule('REQ', 'R-permit', rule, permit, admin),
    open_rule('REQ', 'R-counted', rule, forbid, all([admin, compare])),
    rule_outcomes('REQ', 'R-permit', Outcomes),
    assertion(memberchk([admin-assert]-unspecified, Outcomes)),
    requirement_test_obligations('REQ', _{limit: 200}, Report),
    once(( member(O, Report.obligations),
           sub_string(O.get(unresolved, ""), _, _, _, "cannot state") )).

% No two obligations assume the same facts and expect opposite outcomes.
test(one_set_of_facts_is_never_drafted_both_ways) :-
    Facts = [_{fact_kind: predicate, predicate_name: p}],
    test_obligations:consistent_outcomes(
        [ _{assumptions: Facts, predicted: success, coverage: uncovered, scenarios: []},
          _{assumptions: Facts, predicted: rejection, coverage: covered, scenarios: ['S']},
          _{assumptions: [], predicted: success, coverage: uncovered, scenarios: []}
        ],
        [First, Second, Third]),
    assertion(First.predicted == unspecified),
    assertion(Second.coverage-Second.scenarios == unspecified-[]),
    assertion(Third.predicted == success).

% A rule whose head names one user, and a constraint with an exception.
headed_rule(Req, Id, Modality, Argument, Body) :-
    body_json(Body, Json),
    format(string(Ir),
           '{"version":"kibi.logic.v1","kind":"rule","modality":"~w","head":{"kind":"atom","name":"access","args":[~w]},"body":~w,"exceptions":[],"variables":[{"name":"U","type":"user"}]}',
           [Modality, Argument, Json]),
    atom_string(Id, Key),
    fixture_entity(fact, Id, [fact_kind=rule, rule_name="r", rule_schema_id="S",
                              rule_hash="h", semantic_key="k", rule_ir=Ir,
                              claim_key=Key, claim_text="rule"]),
    fixture_rel(requires_rule, Req, Id).

test(rules_of_another_head_are_left_alone, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    Root = '{"kind":"const","value":"root","type":"user"}',
    Guest = '{"kind":"const","value":"guest","type":"user"}',
    Anyone = '{"kind":"var","name":"U","type":"user"}',
    fixture_entity(req, 'REQ', []),
    headed_rule('REQ', 'R-root', permit, Root, admin),
    headed_rule('REQ', 'R-guest', forbid, Guest, admin),
    rule_outcomes('REQ', 'R-root', Apart),
    assertion(memberchk([admin-assert]-success, Apart)),
    headed_rule('REQ', 'R-anyone', forbid, Anyone, admin),
    % The forbid rule reads the user it acts on, root here, of whom the facts
    % say nothing; a user of its own may be root.
    rule_outcomes('REQ', 'R-root', Met),
    assertion(memberchk([admin-assert]-success, Met)),
    rule_outcomes('REQ', 'R-anyone', Anywhere),
    assertion(memberchk([admin-assert]-unspecified, Anywhere)).

test(an_excepted_constraint_objects_to_nothing, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    fixture_entity(req, 'REQ', []),
    open_rule('REQ', 'R-permit', rule, permit, admin),
    body_json(owner, Body),
    body_json(admin, Exception),
    format(string(Ir),
           '{"version":"kibi.logic.v1","kind":"constraint","modality":"permit","body":~w,"exceptions":[~w],"variables":[{"name":"U","type":"user"}]}',
           [Body, Exception]),
    fixture_entity(fact, 'R-owned', [fact_kind=rule, rule_name="r", rule_schema_id="S",
                                     rule_hash="h", semantic_key="o", rule_ir=Ir,
                                     claim_key="CLAIM-OWNED", claim_text="rule"]),
    fixture_rel(requires_rule, 'REQ', 'R-owned'),
    rule_outcomes('REQ', 'R-permit', Outcomes),
    assertion(memberchk([admin-assert]-success, Outcomes)).

% A quiet default that names a constant is raised only by that constant.
test(a_default_on_a_constant_is_raised_by_that_constant_alone) :-
    Root = const(root, user),
    Guest = const(guest, user),
    Vector = [ lit(neg, atom(default, holds, [Root, var('X', user)])),
               lit(pos, atom(default, seen, [var('X', user)])),
               any([ lit(pos, atom(default, holds, [Guest, Root])),
                     lit(pos, atom(default, holds, [Root, Guest])) ]) ],
    Vector = [Quiet|_],
    test_obligations:rule_assumptions(witness(Vector, [Quiet]), Facts),
    findall(Args, ( member(Fact, Facts), Args = Fact.predicate_args ), Stated),
    assertion(memberchk([guest, root], Stated)).

test(an_obligation_past_the_search_bound_is_marked) :-
    test_obligations:with_search_limit(limit, _{predicted: success}, Marked),
    assertion(Marked.searchLimitReached == true).

% --- The search for a witness's facts is bounded ---

pred(Name, Argument, lit(pos, atom(default, Name, [Argument]))).

named(Format, N, Name) :- format(atom(Name), Format, [N]).

% enabled(root), admin(root) or member(X), Raising clauses that offer an
% admin before something else, and Plain unrelated clauses, unless admin(X).
wide_witness(Plain, Raising, witness(Vector, [Quiet])) :-
    Root = const(root, user),
    X = var('X', user),
    Quiet = lit(neg, atom(default, admin, [X])),
    pred(enabled, Root, Enabled),
    pred(admin, Root, Admin),
    pred(member, X, Member),
    findall(any([Left, Right]),
            ( between(1, Raising, N),
              named('u~w', N, User), pred(admin, const(User, user), Left),
              named('spare~w', N, Spare), pred(Spare, Root, Right) ),
            Shared),
    findall(any([Left, Right]),
            ( between(1, Plain, N),
              named('opt~w', N, Opt), pred(Opt, Root, Left),
              named('alt~w', N, Alt), pred(Alt, Root, Right) ),
            Others),
    append([[Enabled, any([Admin, Member]), Quiet], Shared, Others], Vector).

test(forty_disjunctions_are_searched_quickly,
     [forall(member(Raising-Plain, [0-40, 40-0, 20-20]))]) :-
    wide_witness(Plain, Raising, Witness),
    call_with_time_limit(10,
                         test_obligations:rule_assumptions(Witness, Facts, Search)),
    assertion(Search == complete),
    length(Facts, Count),
    assertion(Count =:= 2 + Plain + Raising).

% As the report asks it, for every witness of a rule near its size limit.
test(a_rule_near_its_size_limit_is_answered_quickly, [
    setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))
]) :-
    findall(any([A, B]),
            ( between(1, 26, N), named('opt~w', N, A), named('alt~w', N, B) ),
            Clauses),
    body_json(all([any([x, y])|Clauses]), Body),
    body_json(any([x, z]), Exception),
    format(string(Exceptions), '[~w]', [Exception]),
    rule_requirement('REQ', Body, Exceptions),
    call_with_time_limit(60, mcdc_report(Report)),
    assertion(Report.totalObligations > 50).

% Nine pigeons, eight holes: no facts exist, and finding that out takes more
% steps than a search may take.
test(a_search_past_its_bound_says_so) :-
    findall(any(Holes),
            ( between(1, 9, Pigeon),
              findall(all(Literals),
                      ( between(1, 8, Hole), pigeon(Pigeon, Hole, Literals) ),
                      Holes) ),
            Vector),
    call_with_time_limit(60,
                         test_obligations:rule_assumptions(witness(Vector, []), Facts, Search)),
    assertion(Facts-Search == []-limit).

% The pigeon in the hole: the hole holds it and denies every other one.
pigeon(Pigeon, Hole, Literals) :-
    findall(lit(Sign, atom(default, held, [const(Key, t)])),
            ( between(1, 9, Other),
              format(atom(Key), '~w-~w', [Other, Hole]),
              ( Other == Pigeon -> Sign = pos ; Sign = neg ) ),
            Literals).

% A group of alternatives with a variable of its own is settled once: failing
% a later condition does not retry every choice made for the groups before it,
% which used to pass the search bound and leave the witness unanswered.
test(independent_alternative_groups_are_settled_once) :-
    findall(any([ lit(pos, atom(app, p, [var(Name, t)])),
                  lit(pos, atom(app, q, [var(Name, t)])) ]),
            ( between(1, 12, I), format(atom(Name), 'x~w', [I]) ),
            Groups),
    append(Groups, [lit(pos, atom(app, z, [var(last, t)]))], Vector),
    findall(holds(app, Predicate, [Value], assert),
            ( member(Predicate, [p, q]), member(Value, [a, b, c]) ),
            Facts),
    test_obligations:bounded(
        test_obligations:exercises(Facts, witness(Vector, []), _), Unmet),
    assertion(Unmet == none),
    test_obligations:bounded(
        test_obligations:exercises([holds(app, z, [a], assert)|Facts],
                                   witness(Vector, []), _), Met),
    assertion(Met == found).

% Conditions a variable links, directly or through another, are still settled
% together.
test(conditions_that_share_a_variable_are_settled_together) :-
    P = lit(pos, atom(app, p, [var(x, t)])),
    Q = lit(pos, atom(app, q, [var(y, t)])),
    Link = lit(pos, atom(app, r, [var(x, t), var(y, t)])),
    test_obligations:independent_groups([P, Q, Link], _, Groups),
    assertion(Groups == [[P, Q, Link]]),
    Facts = [ holds(app, p, [a], assert), holds(app, p, [b], assert),
              holds(app, q, [c], assert), holds(app, r, [b, c], assert) ],
    assertion(test_obligations:exercises(Facts, witness([P, Q, Link], []), _)),
    assertion(\+ test_obligations:exercises(
        [ holds(app, p, [a], assert), holds(app, q, [c], assert),
          holds(app, r, [b, c], assert) ],
        witness([P, Q, Link], []), _)).

% Whether another rule applies is decided by the same search, so independent
% groups no longer leave it undecided.
test(independent_alternative_groups_decide_whether_a_rule_applies) :-
    findall(any([ lit(pos, atom(app, p, [var(Name, t)])),
                  lit(pos, atom(app, q, [var(Name, t)])) ]),
            ( between(1, 12, I), format(atom(Name), 'x~w', [I]) ),
            Groups),
    append(Groups, [lit(pos, atom(app, z, [var(last, t)]))], Items),
    findall(holds(app, Predicate, [Value], assert),
            ( member(Predicate, [p, q]), member(Value, [a, b, c]) ),
            Facts),
    test_obligations:applies(all(Items), [], Facts, [], Applies),
    assertion(Applies == no).

% An admin not stated unverified is forbidden: the unless-clause "not
% verified" holds its quiet value, so verified is taken as given.
unless_rule(Kind, Body) :-
    body_json(Body, BodyJson),
    body_json(not(verified), Exception),
    format(string(Exceptions), '[~w]', [Exception]),
    atom_string(Kind, KindText),
    (   Kind == rule -> Modality = "forbid" ; Modality = "permit" ),
    rule_fact('R-unless', KindText, Modality, BodyJson, Exceptions),
    fixture_rel(requires_rule, 'REQ', 'R-unless').

test(a_negated_unless_clause_holds_its_quiet_value_in_another_rule,
     [forall(member(Kind-Body, [rule-admin, constraint-owner])),
      setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))]) :-
    fixture_entity(req, 'REQ', []),
    open_rule('REQ', 'R-permit', rule, permit, admin),
    unless_rule(Kind, Body),
    rule_outcomes('REQ', 'R-permit', Outcomes),
    assertion(memberchk([admin-assert]-unspecified, Outcomes)).

% x > 5 and x < 3 never hold together, so no witness asks for both.
compare_json(Operator, Value, Json) :-
    format(string(Json),
           '{"kind":"compare","operator":"~w","left":{"kind":"var","name":"N","type":"int"},"right":{"kind":"number","value":~w}}',
           [Operator, Value]).

compare_rule(Kind, Comparisons) :-
    fixture_entity(req, 'REQ', []),
    atomic_list_concat(Comparisons, ',', Joined),
    format(string(Body),
           '{"kind":"all","items":[{"kind":"atom","name":"sized","args":[{"kind":"var","name":"N","type":"int"}]},{"kind":"~w","items":[~w]}]}',
           [Kind, Joined]),
    format(string(Json),
           '{"version":"kibi.logic.v1","kind":"rule","modality":"permit","head":{"kind":"atom","name":"run","args":[]},"body":~w,"exceptions":[],"variables":[{"name":"N","type":"int"}]}',
           [Body]),
    fixture_entity(fact, 'R-compare', [fact_kind=rule, rule_name="r", rule_schema_id="S",
                                       rule_hash="h", semantic_key="c", rule_ir=Json,
                                       claim_key="CLAIM-CMP", claim_text="rule"]),
    fixture_rel(requires_rule, 'REQ', 'R-compare').

compare_witnesses(Count) :-
    requirement_test_obligations('REQ', _{limit: 200, dimensions: [logic_mcdc]}, Report),
    Count = Report.totalObligations.

test(comparisons_no_value_satisfies_are_never_asked_together,
     [forall(member((Low-L)-(High-H), [(gt-5)-(lt-3), (gte-5)-(lt-3), (gt-5)-(lte-3),
                                       (gt-5)-(lt-6), (eq-4)-(neq-4)])),
      setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))]) :-
    compare_json(Low, L, First),
    compare_json(High, H, Second),
    compare_rule(all, [First, Second]),
    compare_witnesses(Count),
    % The body never holds, so no condition can change the decision.
    assertion(Count == 0).

test(comparisons_that_leave_a_value_are_still_asked,
     [setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))]) :-
    compare_json(gt, 3, Above),
    compare_json(lt, 5, Below),
    compare_rule(all, [Above, Below]),
    compare_witnesses(Count),
    assertion(Count == 4).

test(comparisons_no_text_or_count_satisfies_are_never_asked_together,
     [forall(member(First-Second,
                    [ '{"kind":"compare","operator":"eq","left":{"kind":"var","name":"N","type":"int"},"right":{"kind":"const","value":"red","type":"colour"}}'-
                      '{"kind":"compare","operator":"eq","left":{"kind":"var","name":"N","type":"int"},"right":{"kind":"const","value":"blue","type":"colour"}}',
                      '{"kind":"compare","operator":"eq","left":{"kind":"const","value":"red","type":"colour"},"right":{"kind":"var","name":"N","type":"int"}}'-
                      '{"kind":"compare","operator":"neq","left":{"kind":"var","name":"N","type":"int"},"right":{"kind":"const","value":"red","type":"colour"}}',
                      '{"kind":"count","atom":{"kind":"atom","name":"item","args":[]},"operator":"gt","value":2}'-
                      '{"kind":"count","atom":{"kind":"atom","name":"item","args":[]},"operator":"lt","value":2}',
                      '{"kind":"compare","operator":"lt","left":{"kind":"number","value":5},"right":{"kind":"var","name":"N","type":"int"}}'-
                      '{"kind":"compare","operator":"lt","left":{"kind":"var","name":"N","type":"int"},"right":{"kind":"number","value":3}}'
                    ])),
      setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))]) :-
    compare_rule(all, [First, Second]),
    compare_witnesses(Count),
    assertion(Count == 0).

% A case is predicted as the obligation drafted from it is.
test(cases_and_obligations_predict_alike,
     [setup(fixture_kb_open(Dir)), cleanup(fixture_kb_close(Dir))]) :-
    fixture_entity(req, 'REQ', []),
    count_fact('REQ', 'FACT-most', lte, 5, []),
    count_fact('REQ', 'FACT-under', lt, 10, []),
    predicted('REQ', numeric_boundary, Obligations),
    % Under 10 alone admits 9, which at most 5 refuses.
    assertion(memberchk("eq 9"-rejection, Obligations)),
    cases:requirement_cases('REQ', Cases),
    findall(Text-Outcome,
            ( member(Case, Cases), cases:case_dict(Case, Dict),
              Text = Dict.constraint, Outcome = Dict.predicted ),
            FromCases0),
    msort(FromCases0, FromCases),
    msort(Obligations, FromObligations),
    assertion(FromCases == FromObligations).

:- end_tests(test_obligations).
