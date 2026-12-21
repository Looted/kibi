:- use_module(library(plunit)).
:- use_module('../src/claim_mutants.pl').
:- use_module(kb_fixture).
:- use_module(test_helpers).

:- fixture_setups_fail_tests.

% One KB holds every fixture: property facts on svc.api.limit, the
% assumptions a scenario can state about it, and the scenarios.

:- dynamic mutants_kb_dir/1.

% Facts the current schema would refuse, as an older KB can still hold them.
cm_legacy_facts([
    cm_legacy_fact('F-L-SET', [operator=eq, value_type=set, value_set=foo]),
    cm_legacy_fact('F-L-INT-ATOM', [operator=lte, value_type=int, value_int=abc]),
    cm_legacy_fact('F-L-INT-OP', [operator=includes, value_type=int, value_int=5]),
    cm_legacy_fact('F-L-SET-OP', [operator=gt, value_type=set, value_set=[a]]),
    cm_legacy_fact('F-L-BOOL', [operator=lte, value_type=bool, value_bool=5]),
    cm_legacy_fact('F-L-STR-NUM', [operator=lte, value_type=string, value_string=5]),
    cm_legacy_fact('A-L-BOOL', [operator=eq, value_type=bool, value_bool=5]),
    cm_legacy_fact('A-L-INT-ATOM', [operator=eq, value_type=int, value_int=five]),
    cm_legacy_fact('A-L-INT-OP', [operator=includes, value_type=int, value_int=5]),
    cm_legacy_fact('A-L-SET', [operator=includes, value_type=set, value_set=a])
]).

cm_legacy_fact(Id, Fields, entity(fact, Id, "Legacy fixture",
                                  [fact_kind=property_value, subject_key='svc.api', property_key=limit|Fields])).

cm_legacy_facts_entities(Entities) :-
    cm_legacy_facts(Facts),
    maplist(cm_legacy_entity, Facts, Entities).

cm_legacy_entity(cm_legacy_fact(Id, Fields), Entity) :-
    cm_legacy_fact(Id, Fields, Entity).

mutants_kb_open :-
    retractall(mutants_kb_dir(_)),
    cm_legacy_facts_entities(Legacy),
    fixture_kb_open(Legacy, Dir),
    assertz(mutants_kb_dir(Dir)),
    catch(mutants_fixture, Error, (mutants_kb_close, throw(Error))).

mutants_kb_close :-
    retract(mutants_kb_dir(Dir)),
    fixture_kb_close(Dir).

cm_property_fact(Id, Extra) :-
    cm_property_fact(Id, "svc.api", Extra).

cm_property_fact(Id, Subject, Extra) :-
    fixture_entity(fact, Id, [fact_kind=property_value, subject_key=Subject, property_key="limit"|Extra]).

cm_int_fact(Id, Op, Value) :-
    cm_property_fact(Id, [operator=Op, value_type=int, value_int=Value]).

cm_set_fact(Id, Op, Members) :-
    cm_property_fact(Id, [operator=Op, value_type=set, value_set=Members]).

cm_scenario(Id, Extra, Assumes) :-
    fixture_entity(scenario, Id, Extra),
    forall(member(Fact, Assumes), fixture_rel(assumes, Id, Fact)).

mutants_fixture :-
    cm_property_fact('F-LTE5', [operator=lte, value_type=int, value_int=5,
                                claim_key="CLAIM-A", claim_text="limit at most 5"]),
    cm_int_fact('F-EQ0', eq, 0),
    cm_property_fact('F-NUM', [operator=lte, value_type=number, value_number=2.5]),
    cm_property_fact('F-NUMGTE', [operator=gte, value_type=number, value_number=2.5]),
    cm_int_fact('F-NEG', gt, -2),
    cm_int_fact('F-NEGLTE', lte, -3),
    cm_int_fact('F-LT5', lt, 5),
    cm_int_fact('F-GT5', gt, 5),
    cm_property_fact('F-NUMLT', [operator=lt, value_type=number, value_number=2.5]),
    cm_property_fact('F-NUMGT', [operator=gt, value_type=number, value_number=2.5]),
    cm_property_fact('F-NUMEQ', [operator=eq, value_type=number, value_number=2.5]),
    cm_set_fact('F-SETEQ3', eq, ["a", "b", "c"]),
    cm_set_fact('F-SETEXC3', excludes, ["x", "y", "z"]),
    cm_property_fact('F-FORBID', [operator=lt, value_type=int, value_int=5, polarity=forbid]),
    cm_set_fact('F-SETEQ', eq, ["b", "a"]),
    cm_set_fact('F-SETINC', includes, ["a"]),
    cm_set_fact('F-SETEXC', excludes, ["x"]),
    cm_property_fact('F-RANGE-GTE', "svc.range", [operator=gte, value_type=int, value_int=1]),
    cm_property_fact('F-RANGE-LTE', "svc.range", [operator=lte, value_type=int, value_int=120000]),
    cm_property_fact('F-STR', [operator=eq, value_type=string, value_string="x"]),
    cm_property_fact('F-BOOL', [operator=eq, value_type=bool, value_bool=true]),
    fixture_entity(fact, 'F-PLAIN', []),
    % Assumptions a scenario can state.
    cm_int_fact('A-EQ5', eq, 5),
    cm_int_fact('A-EQ6', eq, 6),
    cm_int_fact('A-GT9', gt, 9),
    cm_int_fact('A-GTE3', gte, 3),
    cm_property_fact('A-OTHER-EQ5', "svc.other", [operator=eq, value_type=int, value_int=5]),
    cm_property_fact('A-STR', [operator=eq, value_type=string, value_string="5"]),
    cm_property_fact('A-FORBID-GT5', [operator=gt, value_type=int, value_int=5, polarity=forbid]),
    cm_set_fact('A-SET-EQ-AB', eq, ["a", "b"]),
    cm_set_fact('A-SET-INC-A', includes, ["a"]),
    cm_set_fact('A-SET-INC-X', includes, ["x"]),
    cm_set_fact('A-SET-SUB-A', subset_of, ["a"]),
    cm_scenario('S-SUC5', [expects=success], ['A-EQ5']),
    cm_scenario('S-DEFAULT5', [], ['A-EQ5']),
    cm_scenario('S-DRAFT5', [status=draft, expects=success], ['A-EQ5']),
    cm_scenario('S-REJ6', [expects=rejection], ['A-EQ6']),
    cm_scenario('S-ERR9', [expects=error], ['A-GT9']),
    cm_scenario('S-WRONG6', [expects=success], ['A-EQ6']),
    cm_scenario('S-UNDECIDED', [expects=success], ['A-GTE3']),
    cm_scenario('S-OTHER', [expects=success], ['A-OTHER-EQ5']),
    cm_scenario('S-STR', [expects=success], ['A-STR']),
    cm_scenario('S-FORBID', [expects=success], ['A-FORBID-GT5']),
    cm_scenario('S-SET-AB', [expects=success], ['A-SET-EQ-AB']),
    cm_scenario('S-SET-INC-A', [expects=success], ['A-SET-INC-A']),
    cm_scenario('S-SET-INC-X', [expects=rejection], ['A-SET-INC-X']),
    cm_scenario('S-SET-SUB-A', [expects=success], ['A-SET-SUB-A']),
    cm_scenario('S-L-BOOL', [expects=success], ['A-L-BOOL']),
    cm_scenario('S-L-INT-ATOM', [expects=success], ['A-L-INT-ATOM']),
    cm_scenario('S-L-INT-OP', [expects=success], ['A-L-INT-OP']),
    cm_scenario('S-L-SET', [expects=success], ['A-L-SET']).

% Each mutant as Generator-Mutated-Status-Witness-Predicted-KilledBy.
mutant_rows(FactId, ScenarioIds, Rows) :-
    fact_mutants(FactId, ScenarioIds, Mutants),
    findall(G-M-S-W-P-K, member(mutant(_, _, _, _, G, _, M, S, W, P, K), Mutants), Rows).

:- begin_tests(claim_mutants_generation, [setup(mutants_kb_open), cleanup(mutants_kb_close)]).

% x lte 4 admits the counts x lt 5 does, so it is not a mutant of its own.
test(an_upper_bound_without_scenarios_yields_every_distinct_mutant) :-
    mutant_rows('F-LTE5', [], Rows),
    Rows == [
        relational-claim(int, eq, 5)-survived-4-success-[],
        relational-claim(int, neq, 5)-survived-5-success-[],
        relational-claim(int, lt, 5)-survived-5-success-[],
        relational-claim(int, gt, 5)-survived-5-success-[],
        relational-claim(int, gte, 5)-survived-4-success-[],
        constant-claim(int, lte, 6)-survived-6-rejection-[]
    ].

% x eq 0 and x lte 0 admit the same counts; x lt 0 and x eq -1 admit none;
% x gt 0 admits the counts x neq 0 does.
test(a_zero_count_drops_equivalent_vacuous_and_repeated_mutations) :-
    mutant_rows('F-EQ0', [], Rows),
    Rows == [
        relational-claim(int, neq, 0)-survived-0-success-[],
        relational-claim(int, lte, 0)-equivalent-none-none-[],
        relational-claim(int, gte, 0)-survived-1-rejection-[],
        constant-claim(int, eq, 1)-survived-0-success-[]
    ].

test(a_real_bound_is_told_apart_at_the_bound_itself) :-
    mutant_rows('F-NUM', [], Rows),
    Rows == [
        relational-claim(number, eq, 2.5)-survived-2.0-success-[],
        relational-claim(number, neq, 2.5)-survived-2.5-success-[],
        relational-claim(number, lt, 2.5)-survived-2.5-success-[],
        relational-claim(number, gt, 2.5)-survived-2.5-success-[],
        relational-claim(number, gte, 2.5)-survived-2.0-success-[],
        constant-claim(number, lte, 1.5)-survived-2.5-success-[],
        constant-claim(number, lte, 3.5)-survived-3.0-rejection-[]
    ].

% x eq 2.5 and x gte 2.5 differ first above the bound, half a step away.
test(a_real_lower_bound_is_told_apart_half_a_step_above_it) :-
    mutant_rows('F-NUMGTE', [], Rows),
    memberchk(relational-claim(number, eq, 2.5)-survived-Witness-success-[], Rows),
    Witness == 3.0.

% x lt 4 and x gt 6 hold only past the bounds next to the original's.
test(a_moved_count_bound_keeps_the_counts_past_it) :-
    mutant_rows('F-LT5', [], Below),
    memberchk(constant-claim(int, lt, 4)-survived-4-success-[], Below),
    mutant_rows('F-GT5', [], Above),
    memberchk(constant-claim(int, gt, 6)-survived-6-success-[], Above).

test(a_moved_real_bound_keeps_the_values_past_it) :-
    mutant_rows('F-NUMLT', [], Below),
    memberchk(constant-claim(number, lt, 1.5)-survived-2.0-success-[], Below),
    mutant_rows('F-NUMGT', [], Above),
    memberchk(constant-claim(number, gt, 3.5)-survived-3.0-success-[], Above),
    mutant_rows('F-NUMEQ', [], Exact),
    memberchk(constant-claim(number, eq, 1.5)-survived-2.5-success-[], Exact),
    memberchk(constant-claim(number, eq, 3.5)-survived-2.5-success-[], Exact).

% Every count exceeds -2: the only value left to judge on is zero.
test(a_bound_below_every_count_leaves_one_equivalent_mutant) :-
    mutant_rows('F-NEG', [], Rows),
    Rows == [relational-claim(int, neq, -2)-equivalent-none-none-[]].

% x lte -3 holds for no count; x neq -3 holds for every count,
% and zero, the nearest count, tells them apart.
test(a_claim_no_count_satisfies_is_told_apart_at_zero) :-
    mutant_rows('F-NEGLTE', [], Rows),
    memberchk(relational-claim(int, neq, -3)-survived-Witness-rejection-[], Rows),
    Witness == 0.

test(a_forbidden_claim_is_mutated_as_the_claim_it_leaves) :-
    fact_mutants('F-FORBID', [], [First|_]),
    First = mutant(_, _, _, _, _, Original, _, _, _, _, _),
    Original == claim(int, gte, 5).

test(a_set_claim_swaps_operators_and_drops_members) :-
    mutant_rows('F-SETEQ', [], Rows),
    Rows == [
        relational-claim(set, includes, [a, b])-survived-['<a value outside the set>', a, b]-rejection-[],
        relational-claim(set, subset_of, [a, b])-survived-[]-rejection-[],
        relational-claim(set, excludes, [a, b])-survived-[]-rejection-[],
        drop_member-claim(set, eq, [b])-survived-[b]-rejection-[],
        drop_member-claim(set, eq, [a])-survived-[a]-rejection-[]
    ].

test(an_excludes_claim_drops_its_only_member_to_a_claim_that_always_holds) :-
    mutant_rows('F-SETEXC', [], Rows),
    Rows == [
        relational-claim(set, eq, [x])-survived-[]-success-[],
        relational-claim(set, includes, [x])-survived-[]-success-[],
        relational-claim(set, subset_of, [x])-survived-['<a value outside the set>']-success-[],
        drop_member-claim(set, excludes, [])-survived-[x]-rejection-[]
    ].

% With three members the witness of a dropped member is one member alone
% or all but one, never all or none.
test(a_dropped_member_among_three_is_told_apart_by_the_members_left) :-
    mutant_rows('F-SETEXC3', [], Excludes),
    memberchk(drop_member-claim(set, excludes, [y, z])-survived-ExcludesWitness-rejection-[], Excludes),
    ExcludesWitness == [x],
    mutant_rows('F-SETEQ3', [], Eq),
    memberchk(drop_member-claim(set, eq, [b, c])-survived-EqWitness-rejection-[], Eq),
    EqWitness == [b, c].

test(facts_kibi_cannot_decide_have_no_mutants) :-
    forall(member(FactId, ['F-STR', 'F-BOOL', 'F-PLAIN', 'F-L-SET', 'F-L-INT-ATOM', 'F-L-INT-OP',
                           'F-L-SET-OP', 'F-L-BOOL', 'F-L-STR-NUM', 'F-MISSING']),
           (   fact_mutants(FactId, [], Mutants),
               Mutants == []
           )).

test(a_mutant_id_is_stable_and_hashed_from_the_claim_key) :-
    fact_mutants('F-LTE5', [], [mutant(Id, ClaimKey, FactId, Key, _, _, _, _, _, _, _)|_]),
    ClaimKey == 'CLAIM-A',
    FactId == 'F-LTE5',
    Key == 'svc.api'-limit,
    Id == 'MUT-67BCF74A07C4',
    fact_mutants('F-LTE5', [], [mutant(Again, _, _, _, _, _, _, _, _, _, _)|_]),
    Again == Id.

test(fact_mutants_answers_once) :-
    deterministic(fact_mutants('F-LTE5', [], _)),
    deterministic(fact_mutants('F-STR', [], _)).

:- end_tests(claim_mutants_generation).

:- begin_tests(claim_mutants_killing, [setup(mutants_kb_open), cleanup(mutants_kb_close)]).

all_scenarios(['S-SUC5', 'S-DEFAULT5', 'S-DRAFT5', 'S-REJ6', 'S-ERR9', 'S-WRONG6', 'S-UNDECIDED',
               'S-OTHER', 'S-STR', 'S-FORBID', 'S-SET-AB', 'S-SET-INC-A', 'S-SET-INC-X', 'S-SET-SUB-A',
               'S-L-BOOL', 'S-L-INT-ATOM', 'S-L-INT-OP', 'S-L-SET']).

killed_by(FactId, Mutated, KilledBy) :-
    all_scenarios(Scenarios),
    mutant_rows(FactId, Scenarios, Rows),
    memberchk(_-Mutated-Status-_-_-KilledBy, Rows),
    (   KilledBy == [] -> Status == survived ; Status == killed ).

test(a_scenario_at_the_bound_kills_a_mutant_that_refuses_it) :-
    killed_by('F-LTE5', claim(int, lt, 5), KilledBy),
    KilledBy == ['S-DEFAULT5', 'S-FORBID', 'S-SUC5'].

test(a_rejection_scenario_past_the_bound_kills_a_mutant_that_accepts_it) :-
    killed_by('F-LTE5', claim(int, lte, 6), KilledBy),
    KilledBy == ['S-REJ6'].

test(an_error_scenario_counts_as_a_rejection) :-
    killed_by('F-LTE5', claim(int, gte, 5), KilledBy),
    KilledBy == ['S-ERR9', 'S-FORBID', 'S-REJ6'].

test(a_mutant_that_agrees_on_every_scenario_survives) :-
    mutant_rows('F-LTE5', ['S-SUC5', 'S-REJ6'], Rows),
    memberchk(relational-claim(int, eq, 5)-Status-4-success-KilledBy, Rows),
    Status == survived,
    KilledBy == [].

% An assumption that admits values on both sides of where the mutant
% changes leaves it undecided, which tells it apart from the claim.
test(a_wide_assumption_kills_a_mutant_it_leaves_undecided) :-
    killed_by('F-LTE5', claim(int, eq, 5), KilledBy),
    KilledBy == ['S-FORBID'].

test(drafts_wrong_expects_undecided_claims_and_other_properties_never_kill) :-
    killed_by('F-LTE5', claim(int, neq, 5), Neq),
    \+ memberchk('S-DRAFT5', Neq),
    \+ memberchk('S-WRONG6', Neq),
    \+ memberchk('S-UNDECIDED', Neq),
    \+ memberchk('S-OTHER', Neq),
    \+ memberchk('S-STR', Neq),
    killed_by('F-LTE5', claim(int, lte, 6), Lte6),
    \+ memberchk('S-L-BOOL', Lte6),
    \+ memberchk('S-L-INT-ATOM', Lte6),
    \+ memberchk('S-L-INT-OP', Lte6).

test(only_exact_and_includes_set_assumptions_kill) :-
    killed_by('F-SETINC', claim(set, eq, [a]), KilledBy),
    \+ memberchk('S-SET-SUB-A', KilledBy),
    \+ memberchk('S-L-SET', KilledBy).

test(a_set_scenario_kills_by_its_assumed_members) :-
    killed_by('F-SETEQ', claim(set, eq, [b]), DropA),
    DropA == ['S-SET-AB'],
    killed_by('F-SETINC', claim(set, excludes, [a]), Excludes),
    Excludes == ['S-SET-AB', 'S-SET-INC-A'],
    killed_by('F-SETEXC', claim(set, excludes, []), Free),
    Free == ['S-SET-INC-X'].

:- end_tests(claim_mutants_killing).

:- begin_tests(claim_mutants_verdicts).

test(a_numeric_region_decides_true_false_or_undecided) :-
    claim_verdict(claim(int, lte, 5), num(eq, 5), True),
    True == true,
    claim_verdict(claim(int, lte, 5), num(gt, 5), False),
    False == false,
    claim_verdict(claim(int, lte, 5), num(gte, 3), Undecided),
    Undecided == undecided.

test(a_count_region_starts_at_zero) :-
    claim_verdict(claim(int, gte, 0), num(lt, 3), Count),
    Count == true,
    claim_verdict(claim(number, gte, 0), num(lt, 3), Real),
    Real == undecided,
    claim_verdict(claim(int, gte, 1), num(lt, 3), AboveZero),
    AboveZero == undecided.

test(an_exact_set_region_is_always_decided) :-
    claim_verdict(claim(set, eq, [a, b]), eq([a, b]), True),
    True == true,
    claim_verdict(claim(set, eq, [a, b]), eq([a]), False),
    False == false.

test(an_includes_region_decides_only_when_every_extension_agrees) :-
    claim_verdict(claim(set, includes, [a]), includes([a]), Includes),
    Includes == true,
    claim_verdict(claim(set, excludes, [a]), includes([a]), Excludes),
    Excludes == false,
    claim_verdict(claim(set, subset_of, [a, b]), includes([a]), Subset),
    Subset == undecided,
    claim_verdict(claim(set, eq, [a, b]), includes([c]), Outside),
    Outside == false.

test(claim_holds_compares_numbers_and_ordered_sets) :-
    claim_holds(claim(int, lt, 5), 4),
    \+ claim_holds(claim(int, lt, 5), 5),
    claim_holds(claim(set, subset_of, [a, b]), [a]),
    \+ claim_holds(claim(set, includes, [a, b]), [a]),
    claim_holds(claim(set, excludes, [a]), [b]),
    \+ claim_holds(claim(set, eq, [a]), [a, b]).

:- end_tests(claim_mutants_verdicts).

:- begin_tests(claim_mutants_reporting, [setup(mutants_kb_open), cleanup(mutants_kb_close)]).

test(a_surviving_mutant_reports_the_scenario_it_needs) :-
    fact_mutants('F-LTE5', [], [First|_]),
    mutant_dict(First, Dict),
    get_dict(assumption, Dict, Assumption),
    dict_pairs(Assumption, _, Pairs),
    ground(Pairs),
    % Unification, not ==: two equal dicts differ in their unbound tags.
    Dict = _{
        mutantId: 'MUT-67BCF74A07C4',
        claimKey: 'CLAIM-A',
        factId: 'F-LTE5',
        subjectKey: 'svc.api',
        propertyKey: limit,
        generator: relational,
        original: "lte 5",
        mutation: "eq 5",
        status: survived,
        scenarios: [],
        predicted: success,
        assumption: _{fact_kind: property_value, subject_key: 'svc.api', property_key: limit,
                      operator: eq, value_type: int, value: 4}
    }.

test(an_equivalent_mutant_reports_no_assumption) :-
    fact_mutants('F-EQ0', [], Mutants),
    member(Mutant, Mutants),
    arg(8, Mutant, equivalent),
    !,
    mutant_dict(Mutant, Dict),
    \+ get_dict(assumption, Dict, _),
    \+ get_dict(predicted, Dict, _),
    get_dict(mutation, Dict, Text),
    Text == "lte 0".

test(a_set_mutant_reports_its_members) :-
    fact_mutants('F-SETEQ', [], [First|_]),
    mutant_dict(First, Dict),
    get_dict(original, Dict, Original),
    Original == "eq [a, b]",
    get_dict(mutation, Dict, Mutation),
    Mutation == "includes [a, b]".

:- end_tests(claim_mutants_reporting).

:- begin_tests(claim_mutants_witnesses).

% A survivor of lte 5 that is lt 5: only 5 tells them apart, and the
% original gives it success.
mutant_of(Original, Mutated,
          mutant('MUT-1', 'K-1', 'F-1', 'svc.api'-limit, relational, Original, Mutated, survived, 0, success, [])).

obs(Test, Value, Outcome, _{testId: Test, subject: "svc.api", property: "limit", value: Value, outcome: Outcome}).

witnessed_by(Original, Mutated, Observations, Tests) :-
    mutant_of(Original, Mutated, Mutant),
    mutant_witnessed_by(Mutant, Observations, Tests).

test(an_observation_in_the_distinguishing_region_with_the_original_outcome_witnesses) :-
    obs('T-B', 5, "success", B),
    obs('T-A', 5.0, success, A),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [B, A, B], Tests),
    Tests == ['T-A', 'T-B'].

test(an_observation_the_two_claims_decide_alike_witnesses_nothing) :-
    obs('T-1', 4, "success", Inside),
    obs('T-2', 6, "rejection", Outside),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Inside, Outside], []).

test(an_observation_against_the_original_claim_witnesses_nothing) :-
    obs('T-1', 5, "rejection", Rejected),
    obs('T-2', 5, "error", Errored),
    obs('T-3', 5, "bogus", Bogus),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Rejected, Errored, Bogus], []).

test(a_rejection_the_original_predicts_is_witnessed_by_a_rejection_or_error) :-
    obs('T-1', 5, "rejection", Rejected),
    obs('T-2', 5, "error", Errored),
    obs('T-3', 5, "success", Succeeded),
    witnessed_by(claim(int, gt, 4), claim(int, gt, 5), [Rejected, Errored, Succeeded], ['T-3']),
    witnessed_by(claim(int, lt, 5), claim(int, lte, 5), [Rejected, Errored, Succeeded], ['T-1', 'T-2']).

test(an_int_claim_is_observed_on_whole_numbers_only) :-
    obs('T-1', 4.5, "success", Fraction),
    witnessed_by(claim(int, lte, 4), claim(int, lt, 4), [Fraction], []),
    obs('T-4', 4.5, "rejection", Rejected),
    witnessed_by(claim(int, lte, 4), claim(int, lte, 5), [Rejected], []),
    witnessed_by(claim(number, lte, 4), claim(number, lte, 5), [Rejected], ['T-4']),
    witnessed_by(claim(number, lte, 4), claim(number, lt, 4), [Fraction], []),
    obs('T-2', 4.0, "success", Whole),
    witnessed_by(claim(number, lte, 4), claim(number, lt, 4), [Whole], ['T-2']),
    obs('T-3', 4, "success", Four),
    witnessed_by(claim(number, lte, 4), claim(number, lt, 4), [Four], ['T-3']).

test(a_number_claim_is_observed_on_fractions) :-
    obs('T-1', 4.5, "rejection", Fraction),
    witnessed_by(claim(number, lt, 5), claim(number, lt, 4), [Fraction], []),
    obs('T-2', 4.5, "success", Fine),
    witnessed_by(claim(number, lt, 5), claim(number, lt, 4), [Fine], ['T-2']).

test(a_value_that_is_no_number_is_no_witness_of_a_numeric_claim) :-
    obs('T-1', "5", "success", Text),
    obs('T-2', [5], "success", List),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Text, List], []).

test(a_set_observation_is_judged_on_its_members) :-
    obs('T-1', ["csv", "json"], "success", Both),
    obs('T-2', [csv], "success", One),
    obs('T-3', ["csv"], "rejection", Refused),
    obs('T-4', "csv", "success", NotASet),
    witnessed_by(claim(set, includes, [csv]), claim(set, eq, [csv]), [Both, One, Refused, NotASet], ['T-1']),
    witnessed_by(claim(set, eq, [csv]), claim(set, includes, [csv]), [Both], []).

test(an_observation_on_another_property_or_fact_witnesses_nothing) :-
    Base = _{testId: 'T-1', subject: "svc.api", property: "limit", value: 5, outcome: "success"},
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Base.put(property, "rate")], []),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Base.put(subject, "svc.x")], []),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Base.put(fact, "F-2")], []),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Base.put(fact, "F-1")], ['T-1']),
    del_dict(testId, Base, _, Anonymous),
    witnessed_by(claim(int, lte, 5), claim(int, lt, 5), [Anonymous], []).

:- end_tests(claim_mutants_witnesses).

:- begin_tests(claim_mutants_combined_witnesses, [setup(mutants_kb_open), cleanup(mutants_kb_close)]).

% svc.range.limit is a range: gte 1 and lte 120000.  An observation that
% names no fact is judged against both claims together.
range_obs(Test, Value, Outcome, _{testId: Test, subject: "svc.range", property: "limit", value: Value, outcome: Outcome}).

range_mutant(Original, Mutated,
             mutant('MUT-R', 'K-R', 'F-RANGE-GTE', 'svc.range'-limit, relational, Original, Mutated, survived, 0, success, [])).

resolved(Value, Outcome, Expected-Deciders) :-
    range_obs('T-1', Value, Outcome, Obs),
    resolve_observation(Obs, ['F-RANGE-GTE', 'F-RANGE-LTE'], Resolved),
    get_dict(expected, Resolved, Expected),
    get_dict(deciders, Resolved, Deciders).

test(a_value_one_claim_refuses_is_expected_rejected_by_that_fact) :-
    resolved(0, "rejection", Below),
    Below == rejection-['F-RANGE-GTE'],
    resolved(200000, "rejection", Above),
    Above == rejection-['F-RANGE-LTE'].

test(a_value_every_claim_accepts_is_expected_to_succeed_on_all) :-
    resolved(5, "success", Inside),
    Inside == success-['F-RANGE-GTE', 'F-RANGE-LTE'].

test(a_named_observation_or_one_no_claim_judges_is_left_as_it_is) :-
    range_obs('T-1', 0, "rejection", Obs),
    Named = Obs.put(fact, "F-RANGE-LTE"),
    resolve_observation(Named, ['F-RANGE-GTE', 'F-RANGE-LTE'], Named),
    resolve_observation(Obs, [], Obs),
    resolve_observation(Obs, ['F-STR', 'F-LTE5'], Obs),
    resolve_observation(Obs.put(value, "0"), ['F-RANGE-GTE'], _{testId: 'T-1', subject: "svc.range",
        property: "limit", value: "0", outcome: "rejection"}),
    resolve_observation(Obs.put(property, "rate"), ['F-RANGE-GTE'], Other),
    \+ get_dict(expected, Other, _).

test(a_survivor_is_witnessed_apart_only_by_the_combined_outcome) :-
    % Dropping the lower bound of gte 1 is told apart by 0, which the range refuses.
    range_mutant(claim(int, gte, 1), claim(int, gte, 0), Mutant),
    forall(member(Outcome-Tests, ["rejection"-['T-1'], "error"-['T-1'], "success"-[]]),
           (   range_obs('T-1', 0, Outcome, Obs),
               resolve_observation(Obs, ['F-RANGE-GTE', 'F-RANGE-LTE'], Resolved),
               mutant_witnessed_by(Mutant, [Resolved], Found),
               Found == Tests
           )).

test(an_unnamed_observation_witnesses_by_the_combined_outcome_not_the_mutated_claims) :-
    % lte 5 against lt 5 differ at 5.  The range accepts 5 together, so an
    % unnamed rejection of 5 is no witness, and a success is.
    range_obs('T-1', 5, "rejection", Rejected),
    range_obs('T-2', 5, "success", Succeeded),
    range_mutant(claim(int, lte, 5), claim(int, lt, 5), Mutant),
    forall(member(Obs, [Rejected, Succeeded]),
           (   resolve_observation(Obs, ['F-RANGE-GTE', 'F-RANGE-LTE'], Resolved),
               mutant_witnessed_by(Mutant, [Resolved], Found),
               get_dict(testId, Obs, Test),
               (   Test == 'T-2' -> Found == ['T-2'] ; Found == [] )
           )).

test(the_combined_outcome_replaces_the_original_claims_own_for_an_unnamed_observation) :-
    % lte 0 against lt 0 differ at 0, which lte 0 alone accepts; the range
    % refuses it, so an unnamed rejection of 0 is the outcome to see.
    range_mutant(claim(int, lte, 0), claim(int, lt, 0), Mutant),
    forall(member(Outcome-Tests, ["rejection"-['T-1'], "success"-[]]),
           (   range_obs('T-1', 0, Outcome, Obs),
               resolve_observation(Obs, ['F-RANGE-GTE', 'F-RANGE-LTE'], Resolved),
               mutant_witnessed_by(Mutant, [Resolved], Found),
               Found == Tests
           )),
    % A named observation keeps the original claim's own outcome.
    range_obs('T-1', 0, "success", Named0),
    Named = Named0.put(fact, "F-RANGE-GTE"),
    mutant_witnessed_by(Mutant, [Named], ['T-1']).

:- end_tests(claim_mutants_combined_witnesses).
