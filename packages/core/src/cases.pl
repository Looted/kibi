%
% Edge cases derived from a requirement's typed claims.  A case is never
% authored: it is computed from a property fact the requirement grounds a
% claim on, so it cannot drift from the claim.  Each case names a value
% class of the fact's subject and property (a boundary, a count of zero,
% one or many, a member of a set, a value outside it), the outcome the
% claim predicts for it, and a stable id hashed from the claim key, the
% generator and the constraint.
%
% A scenario covers a case when the requirement specifies it, its expects
% matches the predicted outcome (rejection and error both refuse), and one
% of its assumes facts on the same subject and property entails the case
% constraint.  Cases are generated per fact, never across facts, in a
% deterministic order and capped per fact.
%
% A test can also record the inputs it ran and the outcome it saw (a case
% witness observation).  An observation witnesses a case when it names the
% case's subject and property (and its fact, when it names one), its value
% lies in the case constraint and the outcome it saw is the predicted one.
% One that lies in the class but saw another outcome contradicts the claim.
% An observation that names no fact is judged against all of the property's
% facts together: the requirement resolves it to the outcome the conjunction
% of their claims expects (expected) and the facts whose claims decide that
% (deciders), so one bound of a range does not contradict a value the other
% bound refuses.
% Nothing here changes a status: witnesses are reported beside the coverage.
:- module(cases, [
    requirement_cases/2,
    requirement_fact_cases/4,
    fact_cases/3,
    grounded_assumption/3,
    resolved_prediction/5,
    with_stated/4,
    case_covering_scenarios/3,
    case_dict/2,
    fact_case_waiver/2,
    case_limit/1,
    claim_key_of/2,
    effective_operator/3,
    scenario_expects/2,
    outcome_matches/2,
    draft_scenario/1,
    observation_witnesses_case/2,
    observation_contradicts_case/2,
    observation_expectation/3,
    observation_targets/3,
    observation_outcome/2,
    observation_value/2,
    observed_members/2
]).

:- use_module(library(crypto)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module('kb.pl').
:- use_module('intervals.pl', [numeric_constraint_entailed/2, numeric_constraint_entailed/3]).
:- use_module('checks.pl', [drafted_scenario_verdict/3]).

%% case_limit(-Limit)
% Most cases one fact yields.  Beyond it the requirement reports
% caseLimitReached and the rest are left out, in their deterministic order.
case_limit(12).

% case(Id, ClaimKey, FactId, Subject-Property, Generator, Constraint, Predicted)
%   Constraint is num(Type, Op, Value) on the property, member(Value),
%   non_member(Set) or excluded(Value) for a set property.
%   Predicted is success, rejection or unspecified.

%% requirement_cases(+ReqId, -Cases)
% Every case of every property fact a current requirement grounds a claim
% on with requires_property, sorted by claim key, fact and generation order,
% predicted as requirement_fact_cases/4 predicts it.
requirement_cases(ReqId, Cases) :-
    findall(FactId, kb_relationship(requires_property, ReqId, FactId), Facts0),
    sort(Facts0, Facts),
    findall(Case,
        (   member(FactId, Facts),
            requirement_fact_cases(ReqId, FactId, FactCases, _),
            member(Case, FactCases)
        ),
        Cases).

%% requirement_fact_cases(+ReqId, +FactId, -Cases, -LimitReached)
% The cases of one fact as ReqId may expect them: a value the fact alone
% admits is predicted as every claim on its property decides, as the test
% obligations are.
requirement_fact_cases(ReqId, FactId, Cases, LimitReached) :-
    fact_cases(FactId, Alone, LimitReached),
    maplist(resolved_case(ReqId), Alone, Cases).

resolved_case(ReqId, Case, case(Id, ClaimKey, FactId, Key, Generator, Constraint, Predicted)) :-
    Case = case(Id, ClaimKey, FactId, Key, Generator, Constraint, Stated),
    case_dict(Case, Dict),
    grounded_assumption(FactId, Dict.assumption, Assumption),
    resolved_prediction(ReqId, [Assumption], Stated, Predicted, _).

%% grounded_assumption(+FactId, +Assumption0, -Assumption)
% The assumption in the unit and scope of the fact it is drawn from, so that
% it compares with that fact as the fact compares with others.
grounded_assumption(FactId, Assumption0, Assumption) :-
    kb:fact_property_tuple(FactId, _, _, _, _, _, Unit, Scope, _),
    with_stated(unit, Unit, Assumption0, Assumption1),
    with_stated(scope, Scope, Assumption1, Assumption).

%% with_stated(+Key, +Value, +Assumption0, -Assumption)
with_stated(_, '', Assumption, Assumption) :- !.
with_stated(Key, Value, Assumption0, Assumption) :-
    put_dict(Key, Assumption0, Value, Assumption).

%% resolved_prediction(+EntityId, +Assumptions, +Stated, -Predicted, -Unresolved)
% The outcome one claim states, resolved over every fact and rule that speaks
% of the values assumed: success stands only when none refuses them.
resolved_prediction(EntityId, Assumptions, success, Predicted, Unresolved) :-
    !,
    drafted_scenario_verdict(EntityId, Assumptions, Verdict),
    verdict_prediction(Verdict, Predicted, Unresolved).
resolved_prediction(_, _, Predicted, Predicted, none).

verdict_prediction(admitted, success, none).
verdict_prediction(refused, rejection, none).
verdict_prediction(undecided(Reason), unspecified, Reason).

%% fact_cases(+FactId, -Cases, -LimitReached)
fact_cases(FactId, Cases, LimitReached) :-
    kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, ValueType, Value, _Unit, _Scope, Polarity),
    claim_key_of(FactId, ClaimKey),
    effective_operator(Polarity, AuthoredOp, Op),
    findall(Generator-Constraint-Predicted,
        fact_case(ValueType, Op, Value, Generator, Constraint, Predicted),
        Raw0),
    distinct_constraints(Raw0, Raw),
    case_limit(Limit),
    length(Raw, Count),
    (   Count > Limit
    ->  length(Kept, Limit),
        append(Kept, _, Raw),
        LimitReached = true
    ;   Kept = Raw,
        LimitReached = false
    ),
    findall(case(Id, ClaimKey, FactId, Subject-Property, Generator, Constraint, Predicted),
        (   member(Generator-Constraint-Predicted, Kept),
            case_id(ClaimKey, Generator, Constraint, Id)
        ),
        Cases).

claim_key_of(FactId, Key) :-
    kb_entity(FactId, fact, Props),
    (   memberchk(claim_key=Raw, Props)
    ->  normalize_term_atom(Raw, Key)
    ;   Key = FactId
    ).

effective_operator(Polarity, Op, Effective) :-
    (   Polarity == forbid,
        negated_operator(Op, Negated)
    ->  Effective = Negated
    ;   Effective = Op
    ).

negated_operator(eq, neq).
negated_operator(neq, eq).
negated_operator(lt, gte).
negated_operator(gte, lt).
negated_operator(gt, lte).
negated_operator(lte, gt).
negated_operator(includes, excludes).
negated_operator(excludes, includes).

% Two generators can name the same value class (eq 0 is both the boundary
% and the zero count), or one class can sit inside another with the same
% outcome (eq 0 and eq 1 inside lt 8): the first one in generation order
% keeps it, so each case is a class a scenario must reach on its own.
distinct_constraints(Raw, Distinct) :-
    foldl(keep_new_case, Raw, [], Reversed),
    reverse(Reversed, Distinct).

keep_new_case(_-C-P, Kept, Kept) :-
    member(_-Earlier-P, Kept),
    subsumed_constraint(C, Earlier),
    !.
keep_new_case(Case, Kept, [Case|Kept]).

% Only numeric classes can repeat or nest: a set fact's members are unique.
subsumed_constraint(num(Type, Op, Value), num(Type, EarlierOp, EarlierValue)) :-
    integer_variables(Type, Var, IntVars),
    numeric_constraint_entailed([c(Op, Var, Value)], c(EarlierOp, Var, EarlierValue), IntVars).

%% fact_case(+ValueType, +Op, +Value, -Generator, -Constraint, -Predicted)
% Numeric facts: the bound itself and the nearest value past it, then the
% zero, one and many classes when the property is an integer count.
% Set facts: each member, then the value class outside the set.  A set
% fact whose value did not read as a list has none.
fact_case(set, Op, Members, member, member(Member), success) :-
    memberchk(Op, [eq, includes, subset_of]),
    member(Member, Members).
fact_case(set, Op, Members, non_member, non_member(Members), Predicted) :-
    is_list(Members),
    non_member_prediction(Op, Predicted).
fact_case(set, excludes, Members, excluded_member, excluded(Member), rejection) :-
    member(Member, Members).
fact_case(Type, Op, Value, Generator, num(Type, CaseOp, CaseValue), Predicted) :-
    numeric_value(Type, Value),
    numeric_case(Type, Op, Value, Generator, CaseOp, CaseValue),
    numeric_prediction(Type, Op, Value, CaseOp, CaseValue, Predicted).

upper_past(eq, gt).
upper_past(neq, gt).
upper_past(lte, gt).
upper_past(lt, gte).
lower_past(eq, lt).
lower_past(neq, lt).
lower_past(gte, lt).
lower_past(gt, lte).

numeric_type(int).
numeric_type(number).

numeric_value(Type, Value) :-
    numeric_type(Type),
    number(Value).

non_member_prediction(eq, rejection).
non_member_prediction(subset_of, rejection).
non_member_prediction(includes, unspecified).

% The boundary rows of x Op V: the bound itself, and each open side past
% it (x > V for an upper bound, x < V for a lower one), so any value that
% breaks the bound lands in the past-the-bound class.
numeric_case(_, Op, V, boundary, eq, V) :-
    memberchk(Op, [eq, neq, lte, gte]).
numeric_case(int, lt, V, boundary, eq, Inside) :- Inside is V - 1.
numeric_case(int, gt, V, boundary, eq, Inside) :- Inside is V + 1.
numeric_case(_, Op, V, boundary, PastOp, V) :-
    upper_past(Op, PastOp).
numeric_case(Type, Op, V, boundary, PastOp, V) :-
    lower_past(Op, PastOp),
    \+ (Type == int, no_count_below(PastOp, V)).
% Zero, one and many: the partition a one-item test hides.  It applies to
% an integer property bounded at one or more; a bound of zero is already
% split by its boundary rows.
% At a bound of one the boundary rows already hold the value one (as the
% bound, or as the row past it), so the one class starts at a bound of two.
numeric_case(int, _, V, cardinality, eq, 0) :- V >= 1.
numeric_case(int, _, V, cardinality, eq, 1) :- V >= 2.
numeric_case(int, _, V, cardinality, gte, 2) :- V >= 1.

% An integer property counts something: no count lies below zero, so
% x < V for V =< 0 and x =< V for V < 0 name no class.
no_count_below(PastOp, V) :-
    (   PastOp == lt
    ->  V =< 0
    ;   V < 0
    ).

% A case is predicted success when every value it admits satisfies the
% claim and rejection when none does.  A class that straddles the bound
% (x >= 2 against x <= 5) is not a case: its values on each side are the
% boundary rows already.
numeric_prediction(Type, Op, Value, CaseOp, CaseValue, Predicted) :-
    integer_variables(Type, Var, IntVars),
    (   numeric_constraint_entailed([c(CaseOp, Var, CaseValue)], c(Op, Var, Value), IntVars)
    ->  Predicted = success
    ;   negated_operator(Op, Negated),
        numeric_constraint_entailed([c(CaseOp, Var, CaseValue)], c(Negated, Var, Value), IntVars)
    ->  Predicted = rejection
    ).

integer_variables(Type, Var, IntVars) :-
    (   Type == int
    ->  IntVars = [Var]
    ;   IntVars = []
    ).

case_id(ClaimKey, Generator, Constraint, Id) :-
    format(string(Text), '~w|~w|~q', [ClaimKey, Generator, Constraint]),
    crypto_data_hash(Text, Hash, [algorithm(sha256), encoding(utf8)]),
    sub_atom(Hash, 0, 12, _, Prefix),
    upcase_atom(Prefix, Upper),
    atom_concat('CASE-', Upper, Id).

%% case_covering_scenarios(+ScenarioIds, +Case, -Covering)
% The requirement's scenarios, other than drafts, whose expects matches the
% case's predicted outcome and whose assumptions on the case's subject and
% property entail the case constraint.
case_covering_scenarios(ScenarioIds, case(_, _, _, Key, _, Constraint, Predicted), Covering) :-
    findall(ScenarioId,
        (   member(ScenarioId, ScenarioIds),
            \+ draft_scenario(ScenarioId),
            scenario_expects(ScenarioId, Expects),
            outcome_matches(Predicted, Expects),
            kb_relationship(assumes, ScenarioId, AssumedId),
            assumption_entails(AssumedId, Key, Constraint)
        ),
        Covering0),
    sort(Covering0, Covering).

draft_scenario(ScenarioId) :-
    kb_entity(ScenarioId, scenario, Props),
    memberchk(status=Raw, Props),
    normalize_term_atom(Raw, draft).

scenario_expects(ScenarioId, Expects) :-
    kb_entity(ScenarioId, scenario, Props),
    (   memberchk(expects=Raw, Props)
    ->  normalize_term_atom(Raw, Expects)
    ;   Expects = success
    ).

outcome_matches(success, success).
outcome_matches(rejection, rejection).
outcome_matches(rejection, error).

assumption_entails(FactId, Subject-Property, Constraint) :-
    kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, ValueType, Value, _, _, Polarity),
    effective_operator(Polarity, AuthoredOp, Op),
    constraint_entailed(ValueType, Op, Value, Constraint).

constraint_entailed(Type, Op, Value, Constraint) :-
    (   Constraint = num(_, CaseOp, CaseValue)
    ->  numeric_value(Type, Value),
        integer_variables(Type, Var, IntVars),
        numeric_constraint_entailed([c(Op, Var, Value)], c(CaseOp, Var, CaseValue), IntVars)
    ;   Type == set,
        memberchk(Op, [eq, includes]),
        set_constraint_entailed(Constraint, Value)
    ).

% A set that includes the members Members lands in member(M) and
% excluded(M) when it names M, and in non_member(Allowed) when it names a
% value outside Allowed.
set_constraint_entailed(Constraint, Members) :-
    (   Constraint = non_member(Allowed)
    ->  subtract(Members, Allowed, Outside),
        Outside \== []
    ;   arg(1, Constraint, Member),
        memberchk(Member, Members)
    ).

%% case_dict(+Case, -Dict)
% The case as reported, with the assumption a scenario would state to land
% in it and the expects it would declare.
case_dict(case(Id, ClaimKey, FactId, Subject-Property, Generator, Constraint, Predicted), Dict) :-
    constraint_text(Constraint, Text),
    constraint_assumption(Subject, Property, Constraint, Assumption),
    Dict = _{
        caseId: Id,
        claimKey: ClaimKey,
        factId: FactId,
        subjectKey: Subject,
        propertyKey: Property,
        generator: Generator,
        constraint: Text,
        predicted: Predicted,
        assumption: Assumption
    }.

constraint_assumption(Subject, Property, Constraint, Assumption) :-
    assumed_value(Constraint, Op, Type, Value),
    Assumption = _{fact_kind: property_value, subject_key: Subject, property_key: Property,
                   operator: Op, value_type: Type, value: Value}.

assumed_value(num(Type, Op, Value), Op, Type, Value).
assumed_value(member(Member), includes, set, [Member]).
assumed_value(non_member(_), includes, set, ['<a value outside the set>']).
assumed_value(excluded(Member), includes, set, [Member]).

%% fact_case_waiver(+FactId, -Waiver)
% A grounding fact whose cases a person accepted as covered some other way
% (a unit suite that walks every member, a value class the system cannot
% produce) records why in case_waiver and who accepted it in
% case_waiver_approved_by.  Only an approved waiver counts.  Waiver is _{}
% when none is recorded.
fact_case_waiver(FactId, Waiver) :-
    (   kb_entity(FactId, fact, Props),
        memberchk(case_waiver=RawReason, Props),
        normalize_term_atom(RawReason, Reason),
        Reason \== ''
    ->  atom_string(Reason, ReasonText),
        (   memberchk(case_waiver_approved_by=RawBy, Props),
            normalize_term_atom(RawBy, By),
            By \== ''
        ->  atom_string(By, ByText),
            Waiver = _{reason: ReasonText, approvedBy: ByText}
        ;   Waiver = _{reason: ReasonText}
        )
    ;   Waiver = _{}
    ).

constraint_text(Constraint, Text) :-
    constraint_format(Constraint, Format, Args),
    format(string(Text), Format, Args).

constraint_format(num(_, Op, Value), '~w ~w', [Op, Value]).
constraint_format(member(Member), 'includes ~w', [Member]).
constraint_format(excluded(Member), 'includes ~w', [Member]).
constraint_format(non_member(Allowed), 'includes a value outside [~w]', [Joined]) :-
    atomic_list_concat(Allowed, ', ', Joined).

% An observation is a dict with subject, property, value and outcome, and
% fact when the test names the fact it observed.  Text arrives as strings or
% atoms, so every comparison is on the printed form.
text_atom(Text, Atom) :- format(atom(Atom), '~w', [Text]).

%% observation_targets(+Observation, +FactId, +Subject-Property)
% The observation is about this property, and about this fact when it names one.
observation_targets(Obs, FactId, Subject-Property) :-
    get_dict(subject, Obs, ObsSubject),
    text_atom(ObsSubject, Subject),
    get_dict(property, Obs, ObsProperty),
    text_atom(ObsProperty, Property),
    (   get_dict(fact, Obs, ObsFact)
    ->  text_atom(ObsFact, FactId)
    ;   true
    ).

%% observation_outcome(+Observation, -Outcome)
% success, rejection or error, as an atom.
observation_outcome(Obs, Outcome) :-
    get_dict(outcome, Obs, Raw),
    text_atom(Raw, Outcome).

%% observation_value(+Observation, -Value)
observation_value(Obs, Value) :-
    get_dict(value, Obs, Value).

%% observed_members(+Value, -Members)
% The members a set-valued observation names, as an ordered set of atoms.
observed_members(Value, Members) :-
    maplist(text_atom, Value, Atoms),
    sort(Atoms, Members).

%% observation_witnesses_case(+Observation, +Case)
% The observation lies in the case's class and the outcome it saw is the one
% the case predicts (error counts as rejection).  A case no claim decides
% (unspecified) is witnessed by the value alone.
observation_witnesses_case(Obs, Case) :-
    observation_in_case(Obs, Case, Predicted),
    (   Predicted == unspecified
    ->  true
    ;   observation_outcome(Obs, Outcome),
        outcome_matches(Predicted, Outcome)
    ),
    (   observation_expectation(Obs, Expected, _)
    ->  observation_outcome(Obs, Observed),
        outcome_matches(Expected, Observed)
    ;   true
    ).

%% observation_contradicts_case(+Observation, +Case)
% The observation lies in the case's class but the outcome it saw is not the
% one the claim predicts: the test saw the code disagree with the claim.  An
% observation that names no fact is resolved against the facts together: it
% contradicts only when it disagrees with their combined expected outcome,
% and then only the cases of the facts that decide that outcome.
observation_contradicts_case(Obs, Case) :-
    observation_in_case(Obs, Case, Predicted),
    Predicted \== unspecified,
    observation_outcome(Obs, Outcome),
    (   observation_expectation(Obs, Expected, Deciders)
    ->  arg(3, Case, FactId),
        memberchk(FactId, Deciders),
        \+ outcome_matches(Expected, Outcome)
    ;   \+ outcome_matches(Predicted, Outcome)
    ).

%% observation_expectation(+Observation, -Expected, -Deciders)
% The combined expectation the requirement resolved for an observation that
% names no fact: the outcome all of the property's claims together give its
% value, and the facts whose claims decide it.
observation_expectation(Obs, Expected, Deciders) :-
    \+ get_dict(fact, Obs, _),
    get_dict(expected, Obs, Expected),
    get_dict(deciders, Obs, Deciders).

observation_in_case(Obs, case(_, _, FactId, Key, _, Constraint, Predicted), Predicted) :-
    observation_targets(Obs, FactId, Key),
    observation_value(Obs, Value),
    value_in_constraint(Constraint, Value).

% A numeric class holds the numbers that satisfy it; an int property holds
% whole numbers only.  A set class holds the sets that name the member (or,
% for non_member, a value outside the allowed ones).
value_in_constraint(Constraint, Value) :-
    (   Constraint = num(Type, Op, Bound)
    ->  number(Value),
        (   Type == int
        ->  Value =:= round(Value)
        ;   true
        ),
        numeric_constraint_entailed([c(eq, Var, Value)], c(Op, Var, Bound))
    ;   observed_members(Value, Members),
        constraint_atoms(Constraint, Normalized),
        set_constraint_entailed(Normalized, Members)
    ).

constraint_atoms(non_member(Allowed), non_member(Atoms)) :-
    % mutalog-disable-next-line cut_insert: the constraint kinds are distinct and the clauses' first arguments tell them apart
    maplist(text_atom, Allowed, Atoms).
constraint_atoms(member(Member), member(Atom)) :-
    % mutalog-disable-next-line cut_insert: the constraint kinds are distinct and the clauses' first arguments tell them apart
    text_atom(Member, Atom).
constraint_atoms(excluded(Member), excluded(Atom)) :-
    text_atom(Member, Atom).
