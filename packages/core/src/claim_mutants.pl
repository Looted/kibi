%
% Mutants of a requirement's typed claims.  A mutant is the claim changed
% the way a slightly wrong requirement would read: another comparison
% operator, the bound moved by one, another set operator, or one member
% dropped.  Kibi decides each mutant exactly against the original:
%
%   - equivalent: no value tells the two apart (x eq 0 and x lte 0 on a
%     count), so the mutant is reported and never asks for a scenario;
%   - killed: a linked scenario, other than a draft, assumes values the
%     original decides one way and the mutant does not, and expects the
%     outcome the original predicts;
%   - survived: no scenario tells them apart.  The witness is the nearest
%     value on which they disagree, with the outcome the original predicts:
%     the test case a scenario would need.
%
% A mutation no value satisfies (x lt 0 on a count) says the requirement
% always refuses; nobody misreads a requirement that way, so it is left
% out.  Two mutations no value tells apart are one mutant.
%
% Mutants are generated per fact, never across facts, in a deterministic
% order.  Nothing here changes a proof status: the cases stage reports the
% mutants beside the cases.
:- module(claim_mutants, [
    fact_mutants/3,
    mutant_dict/2,
    claim_holds/2,
    claim_verdict/3,
    mutant_witnessed_by/3,
    resolve_observation/3
]).

:- use_module(library(crypto)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(ordsets)).
:- use_module(library(pairs)).
:- use_module('kb.pl').
:- use_module('intervals.pl', [numeric_constraint_entailed/3, numeric_constraint_holds/3,
                               numeric_constraint_negation/2]).
:- use_module('cases.pl', [claim_key_of/2, effective_operator/3, scenario_expects/2,
                           outcome_matches/2, draft_scenario/1,
                           observation_targets/3, observation_outcome/2,
                           observation_value/2, observed_members/2,
                           observation_expectation/3]).

% mutant(Id, ClaimKey, FactId, Subject-Property, Generator, Original,
%        Mutated, Status, Witness, Predicted, KilledBy)
%   Original and Mutated are claim(Type, Op, Value), a set's members as an
%   ordered set.  Status is equivalent, killed or survived.  Witness is a
%   value the two claims decide differently (none when equivalent),
%   Predicted the outcome the original claim gives it, KilledBy the
%   scenarios that tell them apart.

%% fact_mutants(+FactId, +ScenarioIds, -Mutants)
% Every mutant of the claim the property fact FactId states, judged against
% ScenarioIds.  A fact whose type or value Kibi cannot decide (a bool, a
% string, a set that is not a list) has none.
fact_mutants(FactId, ScenarioIds, Mutants) :-
    (   kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, Type, Value, _Unit, _Scope, Polarity),
        effective_operator(Polarity, AuthoredOp, Op),
        decidable_claim(Type, Op, Value, Original)
    ->  once(claim_key_of(FactId, ClaimKey)),
        candidate_values(Original, Candidates),
        signature(Original, Candidates, OriginalSignature),
        findall(Generator-Mutated, claim_mutation(Original, Generator, Mutated), Raw),
        foldl(keep_mutation(Candidates), Raw, []-[], Kept-_),
        reverse(Kept, Mutations),
        maplist(judge_mutant(ClaimKey, FactId, Subject-Property, Original,
                             Candidates-OriginalSignature, ScenarioIds),
                Mutations, Mutants)
    ;   Mutants = []
    ).

decidable_claim(Type, Op, Value, claim(Type, Op, Claimed)) :-
    (   Type == set
    ->  is_list(Value),
        set_operator(Op),
        list_to_ord_set(Value, Claimed)
    ;   % mutalog-disable-next-line goal_true: another type has no candidate values, so no mutant survives the vacuity filter either
        numeric_type(Type),
        number(Value),
        numeric_operator(Op),
        Claimed = Value
    ).

numeric_type(int).
numeric_type(number).

numeric_operator(Op) :- memberchk(Op, [eq, neq, lt, lte, gt, gte]).

set_operator(Op) :- memberchk(Op, [eq, includes, subset_of, excludes]).

%% claim_mutation(+Original, -Generator, -Mutated)
% Numeric claims: every other comparison operator on the same bound, then
% the bound moved down and up by one.  Set claims: every other set
% operator on the same members, then each member dropped in turn.
claim_mutation(claim(Type, Op, Value), Generator, claim(Type, MutatedOp, MutatedValue)) :-
    (   Type == set
    ->  set_mutation(Op, Value, Generator, MutatedOp, MutatedValue)
    ;   numeric_mutation(Op, Value, Generator, MutatedOp, MutatedValue)
    ).

numeric_mutation(Op, Value, relational, Other, Value) :-
    member(Other, [eq, neq, lt, lte, gt, gte]),
    Other \== Op.
numeric_mutation(Op, Value, constant, Op, Moved) :-
    member(Delta, [-1, 1]),
    Moved is Value + Delta.

set_mutation(Op, Members, relational, Other, Members) :-
    member(Other, [eq, includes, subset_of, excludes]),
    Other \== Op.
set_mutation(Op, Members, drop_member, Op, Rest) :-
    select(_, Members, Rest).

% A mutation no candidate satisfies is left out, and so is one whose
% outcomes on every candidate repeat an earlier mutation's.
keep_mutation(Candidates, Generator-Mutated, Kept-Seen, NewKept-NewSeen) :-
    signature(Mutated, Candidates, Signature),
    (   (   \+ memberchk(success, Signature)
        ;   memberchk(Signature, Seen)
        )
    ->  NewKept = Kept,
        NewSeen = Seen
    ;   NewKept = [Generator-Mutated|Kept],
        NewSeen = [Signature|Seen]
    ).

judge_mutant(ClaimKey, FactId, Key, Original, Candidates-OriginalSignature, ScenarioIds,
             Generator-Mutated,
             mutant(Id, ClaimKey, FactId, Key, Generator, Original, Mutated, Status, Witness, Predicted, KilledBy)) :-
    mutant_id(ClaimKey, Mutated, Id),
    signature(Mutated, Candidates, Signature),
    (   first_difference(Candidates, OriginalSignature, Signature, Witness, Predicted)
    ->  killing_scenarios(ScenarioIds, Key, Original, Mutated, KilledBy),
        (   KilledBy == [] -> Status = survived ; Status = killed )
    ;   Status = equivalent,
        Witness = none,
        Predicted = none,
        KilledBy = []
    ).

first_difference([Value|Values], [Left|Lefts], [Right|Rights], Witness, Predicted) :-
    (   Left \== Right
    ->  Witness = Value,
        Predicted = Left
    ;   first_difference(Values, Lefts, Rights, Witness, Predicted)
    ).

mutant_id(ClaimKey, claim(Type, Op, Value), Id) :-
    format(string(Text), '~w|~w|~w|~q', [ClaimKey, Type, Op, Value]),
    crypto_data_hash(Text, Hash, [algorithm(sha256), encoding(utf8)]),
    sub_atom(Hash, 0, 12, _, Prefix),
    upcase_atom(Prefix, Upper),
    atom_concat('MUT-', Upper, Id).

signature(Claim, Candidates, Signature) :-
    maplist(claim_outcome(Claim), Candidates, Signature).

claim_outcome(Claim, Value, Outcome) :-
    (   claim_holds(Claim, Value) -> Outcome = success ; Outcome = rejection ).

%% claim_holds(+Claim, +Value)
% Value satisfies Claim: a number for a numeric claim, an ordered set of
% members for a set claim.
claim_holds(claim(Type, Op, Bound), Value) :-
    (   Type == set
    ->  set_holds(Op, Value, Bound)
    ;   numeric_constraint_holds(Op, Value, Bound)
    ).

set_holds(eq, Set, Set).
set_holds(includes, Set, Members) :-
    % mutalog-disable-next-line cut_insert: ord_subset/2 has one answer and the operators are distinct
    ord_subset(Members, Set).
set_holds(subset_of, Set, Members) :-
    % mutalog-disable-next-line cut_insert: ord_subset/2 has one answer and the operators are distinct
    ord_subset(Set, Members).
set_holds(excludes, Set, Members) :-
    ord_disjoint(Set, Members).

%% candidate_values(+Original, -Candidates)
% The values every mutant of Original is judged on, nearest the original
% bound first.  Each claim here compares one value with a bound within one
% of the original's, so the bounds, the values beside them, the midpoints
% between them and zero (where a count starts) separate every two claims
% that some value separates.  For a set, every claim depends only on which
% members are present and whether some other value is: no member, one,
% all but one or all of them, each with and without an outside value.
candidate_values(claim(Type, _, Bound), Candidates) :-
    (   Type == set
    ->  findall(Set, set_candidate(Bound, Set), Sets),
        list_to_set(Sets, Candidates)
    ;   numeric_candidates(Type, Bound, Candidates)
    ).

numeric_candidates(Type, Bound, Candidates) :-
    findall(Distance-Value,
        (   numeric_candidate(Type, Bound, Value),
            Distance is abs(Value - Bound)
        ),
        Pairs),
    sort(Pairs, Sorted),
    pairs_values(Sorted, Values),
    list_to_set(Values, Candidates).

% The bounds a mutant compares with are the original's and the values one
% either side of it.  Each bound, the values between two of them and one
% value past the outermost bounds on each side separate every two claims
% that some value separates.  An int property counts something: its values
% are whole and never below zero, the domain cases.pl generates over, so a
% candidate below zero becomes zero.
numeric_candidate(Type, Bound, Value) :-
    candidate_offset(Type, Offset),
    % mutalog-disable-next-line arith: the offsets are symmetric about zero
    Value0 is Bound + Offset,
    in_domain(Type, Value0, Value).

candidate_offset(Type, Offset) :-
    inner_offsets(Type, Offsets),
    member(Offset, Offsets).
candidate_offset(Type, Offset) :-
    outer_offsets(Type, Offsets),
    member(Offset, Offsets).

inner_offsets(int, [-1, 0, 1]).
inner_offsets(number, [-1, -0.5, 0, 0.5, 1]).

% mutalog-disable-next-line literal: any value past the outermost bounds stands for all of them
outer_offsets(int, [-2, 2]).
% mutalog-disable-next-line literal: any value past the outermost bounds stands for all of them
outer_offsets(number, [-1.5, 1.5]).

in_domain(int, Value0, Value) :-
    % mutalog-disable-next-line cut_insert: the type is bound and the clauses' types are distinct
    Value is max(0, Value0).
in_domain(number, Value, Value).

outside_member('<a value outside the set>').

set_candidate(Members, Set) :-
    present_members(Members, Chosen),
    outside_member(Outside),
    (   Set = Chosen
    ;   ord_add_element(Chosen, Outside, Set)
    ).

present_members(_, []).
present_members(Members, [Member]) :-
    member(Member, Members).
present_members(Members, Rest) :-
    select(_, Members, Rest).
present_members(Members, Members).

%% killing_scenarios(+ScenarioIds, +Key, +Original, +Mutated, -KilledBy)
% The scenarios, other than drafts, whose assumption on Key lets the
% original claim decide the outcome they expect while the mutant does not
% decide it the same way.
killing_scenarios(ScenarioIds, Key, Original, Mutated, KilledBy) :-
    findall(ScenarioId,
        (   member(ScenarioId, ScenarioIds),
            \+ draft_scenario(ScenarioId),
            scenario_expects(ScenarioId, Expects),
            kb_relationship(assumes, ScenarioId, AssumedId),
            assumed_region(AssumedId, Key, Original, Region),
            claim_verdict(Original, Region, Verdict),
            verdict_outcome(Verdict, Predicted),
            outcome_matches(Predicted, Expects),
            claim_verdict(Mutated, Region, MutantVerdict),
            MutantVerdict \== Verdict
        ),
        KilledBy0),
    sort(KilledBy0, KilledBy).

verdict_outcome(true, success).
verdict_outcome(false, rejection).

% An assumption on the same subject and property, as the values it admits:
% num(Op, Value) for a numeric claim, Op(Members) for a set claim.  A
% region Kibi cannot read (a value that is no number, an operator it does
% not compare with, a set operator other than eq and includes) decides
% nothing, so it kills nothing.
assumed_region(AssumedId, Subject-Property, claim(Type, _, _), Region) :-
    kb:fact_property_tuple(AssumedId, Subject, Property, AuthoredOp, AssumedType, Value, _, _, Polarity),
    effective_operator(Polarity, AuthoredOp, Op),
    (   numeric_type(Type)
    ->  numeric_type(AssumedType),
        Region = num(Op, Value)
    ;   is_list(Value),
        list_to_ord_set(Value, Members),
        Region =.. [Op, Members]
    ).

%% claim_verdict(+Claim, +Region, -Verdict)
% true when every value Region admits satisfies Claim, false when none
% does, undecided otherwise.
claim_verdict(Claim, Region, Verdict) :-
    region_verdict(Region, Claim, Verdict).

region_verdict(num(RegionOp, RegionValue), claim(Type, Op, Bound), Verdict) :-
    % mutalog-disable-next-line cut_insert: the type is bound and the clauses' types are distinct
    integer_domain(Type, Var, Domain, IntVars),
    Premises = [c(RegionOp, Var, RegionValue)|Domain],
    (   numeric_constraint_entailed(Premises, c(Op, Var, Bound), IntVars)
    ->  Verdict = true
    ;   numeric_constraint_negation(c(Op, Var, Bound), Negated),
        numeric_constraint_entailed(Premises, Negated, IntVars)
    ->  Verdict = false
    ;   Verdict = undecided
    ).
region_verdict(eq(Set), Claim, Verdict) :-
    % mutalog-disable-next-line cut_insert: claim_truth/3 has one answer
    claim_truth(Claim, Set, Verdict).
% An includes assumption admits its members plus anything else.  Every set
% operator is monotone or antitone in the set, so the assumed members alone
% and the assumed members with every other value decide it.
region_verdict(includes(Assumed), claim(set, Op, Members), Verdict) :-
    % mutalog-disable-next-line goal_true: an unbound value sorts before every member and equals none, as the outside value does
    outside_member(Outside),
    ord_union([Assumed, Members, [Outside]], Largest),
    claim_truth(claim(set, Op, Members), Assumed, Smallest),
    claim_truth(claim(set, Op, Members), Largest, Biggest),
    (   Smallest == Biggest -> Verdict = Smallest ; Verdict = undecided ).

claim_truth(Claim, Value, Truth) :-
    (   claim_holds(Claim, Value) -> Truth = true ; Truth = false ).

integer_domain(int, Var, [c(gte, Var, 0)], [Var]).
% mutalog-disable-next-line literal: [_] names no variable, so it equals []
integer_domain(number, _Var, [], []).

%% mutant_dict(+Mutant, -Dict)
% The mutant as reported.  A mutant that is not equivalent carries the
% assumption a scenario would state to kill it and the expects it would
% declare.
mutant_dict(mutant(Id, ClaimKey, FactId, Subject-Property, Generator, Original, Mutated,
                   Status, Witness, Predicted, KilledBy), Dict) :-
    claim_text(Original, OriginalText),
    claim_text(Mutated, MutatedText),
    Dict0 = _{
        mutantId: Id,
        claimKey: ClaimKey,
        factId: FactId,
        subjectKey: Subject,
        propertyKey: Property,
        generator: Generator,
        original: OriginalText,
        mutation: MutatedText,
        status: Status,
        scenarios: KilledBy
    },
    (   Status == equivalent
    ->  Dict = Dict0
    ;   Original = claim(Type, _, _),
        Assumption = _{fact_kind: property_value, subject_key: Subject, property_key: Property,
                       operator: eq, value_type: Type, value: Witness},
        Dict = Dict0.put(_{predicted: Predicted, assumption: Assumption})
    ).

claim_text(claim(Type, Op, Value), Text) :-
    (   Type == set
    ->  atomic_list_concat(Value, ', ', Joined),
        format(string(Text), '~w [~w]', [Op, Joined])
    ;   format(string(Text), '~w ~w', [Op, Value])
    ).

%% mutant_witnessed_by(+Mutant, +Observations, -TestIds)
% The tests whose observations tell the mutant apart from the original claim
% by input: an observed value the two claims decide differently, with the
% outcome the original claim gives it.  Observations carry testId.  TestIds
% is sorted.
mutant_witnessed_by(mutant(_, _, FactId, Key, _, Original, Mutated, _, _, _, _), Observations, TestIds) :-
    findall(TestId,
        (   member(Obs, Observations),
            get_dict(testId, Obs, TestId),
            observation_targets(Obs, FactId, Key),
            observation_value(Obs, Raw),
            observed_claim_value(Original, Raw, Value),
            claim_outcome(Original, Value, Outcome),
            claim_outcome(Mutated, Value, MutantOutcome),
            Outcome \== MutantOutcome,
            observation_outcome(Obs, Observed),
            observation_expected_outcome(Obs, Outcome, Expected),
            outcome_matches(Expected, Observed)
        ),
        TestIds0),
    sort(TestIds0, TestIds).

% An observation that names no fact is judged against all of the property's
% facts together, so the outcome it must show is the combined one; a named
% one shows the original claim's.
observation_expected_outcome(Obs, Own, Expected) :-
    (   observation_expectation(Obs, Combined, _)
    ->  Expected = Combined
    ;   Expected = Own
    ).

%% resolve_observation(+Observation, +FactIds, -Resolved)
% An observation that names no fact gains the outcome all of the claims of
% FactIds on its subject and property together expect for its value
% (expected: rejection when any claim refuses it, success when all accept
% it) and the facts that decide that (deciders: the refusing facts, or all
% when it succeeds).  A named observation, or one no claim can judge, is
% left as it is.
resolve_observation(Obs, FactIds, Resolved) :-
    findall(FactId-Holds,
        (   \+ get_dict(fact, Obs, _),
            member(FactId, FactIds),
            kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, Type, Value, _, _, Polarity),
            observation_targets(Obs, _, Subject-Property),
            effective_operator(Polarity, AuthoredOp, Op),
            decidable_claim(Type, Op, Value, Claim),
            observation_value(Obs, Raw),
            observed_claim_value(Claim, Raw, Observed),
            claim_truth(Claim, Observed, Holds)
        ),
        Verdicts),
    (   Verdicts == []
    ->  Resolved = Obs
    ;   findall(Refuser, member(Refuser-false, Verdicts), Refusers),
        (   Refusers == []
        ->  pairs_keys(Verdicts, Deciders),
            Expected = success
        ;   Deciders = Refusers,
            Expected = rejection
        ),
        Resolved = Obs.put(_{expected: Expected, deciders: Deciders})
    ).

% A numeric claim compares numbers (whole ones for an int property); a set
% claim compares the set of members, as atoms like the claim's.
observed_claim_value(claim(Type, _, _), Raw, Value) :-
    (   Type == set
    ->  observed_members(Raw, Value)
    ;   number(Raw),
        (   Type == int
        ->  Raw =:= round(Raw)
        ;   true
        ),
        Value = Raw
    ).
