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

:- end_tests(test_obligations).
