% Multi-dimensional test obligation solver for Kibi requirements.
%
% Composes cases.pl (numeric/set boundaries and cardinality), logic_ir.pl
% (kibi.logic.v1 MC/DC clause-flip and unless-exception witnesses), intervals.pl
% (exact numeric satisfiability pruning for 2-wise cross-fact interactions),
% and string and state-order (precedes/transitions) negative classes into
% deterministic OBL-<12HEX> test obligations.
%
% An obligation is covered only by a scenario that exercises it: one of its
% assumed facts states the values the obligation is about.  An obligation no
% scenario fact can state is unspecified, never covered.
%
% A page holds at most 12 obligations unless the caller asks for more (up to
% 200), and always reports totalObligations.

:- module(test_obligations, [
    obligation_preview_limit/1,
    requirement_test_obligations/3,
    obligation_coverage_summary/2,
    obligation_id/5,
    mcdc_rule_obligations/3,
    pairwise_fact_obligations/3,
    string_and_order_obligations/2
]).

:- use_module(library(apply), [include/3, maplist/2, maplist/3]).
:- use_module(library(crypto), [crypto_data_hash/3]).
:- use_module(library(lists), [member/2, append/3, nth0/3, reverse/2]).
:- use_module('kb.pl', [
    kb_entity/3,
    kb_relationship/3,
    normalize_term_atom/2
]).
:- use_module('cases.pl', [
    fact_cases/3,
    case_covering_scenarios/3,
    case_dict/2,
    fact_case_waiver/2,
    claim_key_of/2,
    effective_operator/3,
    draft_scenario/1,
    scenario_expects/2,
    outcome_matches/2
]).
:- use_module('claim_obligations.pl', [edge_member/2]).
:- use_module('logic_ir.pl', [logic_rule_from_props/2]).
:- use_module('intervals.pl', [numeric_constraints_satisfiable/2]).

%% obligation_preview_limit(-Limit)
% Page size when the caller asks for none.
obligation_preview_limit(12).

%% obligation_id(+Dimension, +ClaimKey, +Generator, +Spec, -Id)
% Deterministic OBL-<12HEX> identifier hashed from the obligation's canonical tuple.
obligation_id(Dimension, ClaimKey, Generator, Spec, Id) :-
    format(string(Text), '~w|~w|~w|~q', [Dimension, ClaimKey, Generator, Spec]),
    crypto_data_hash(Text, Hash, [algorithm(sha256), encoding(utf8)]),
    sub_atom(Hash, 0, 12, _, Prefix),
    upcase_atom(Prefix, Upper),
    atom_concat('OBL-', Upper, Id).

%% obligation_coverage_summary(+EntityId, -Summary)
% Compact obligation coverage breakdown across all dimensions.
obligation_coverage_summary(EntityId, Summary) :-
    requirement_test_obligations(EntityId, _{limit: 12, offset: 0}, Report),
    Summary = _{
        entityId: EntityId,
        totalObligations: Report.totalObligations,
        covered: Report.coveredCount,
        uncovered: Report.uncoveredCount,
        waived: Report.waivedCount,
        unspecified: Report.unspecifiedCount,
        previewLimitReached: Report.previewLimitReached,
        byDimension: Report.byDimension
    }.

%% requirement_test_obligations(+EntityId, +Options, -Report)
% Derive all multi-dimensional test obligations for a requirement.
% Options is a dict supporting optional keys:
%   - limit: integer (default 12; capped at 200)
%   - offset: integer (default 0)
%   - dimensions: list of dimension atoms/strings to include
%   - uncoveredOnly: true pages only the uncovered obligations; the counts
%     keep describing all of them
requirement_test_obligations(EntityId, Options, Report) :-
    obligation_preview_limit(DefaultLimit),
    option_int(Options, limit, DefaultLimit, Limit0),
    option_int(Options, offset, 0, Offset0),
    Limit is max(0, min(Limit0, 200)),
    Offset is max(0, Offset0),
    option_dimensions(Options, DimFilter),

    findall(ScenId, kb_relationship(specified_by, EntityId, ScenId), ScenIds0),
    sort(ScenIds0, ScenIds),

    findall(FactId, kb_relationship(requires_property, EntityId, FactId), PropFacts0),
    sort(PropFacts0, PropFacts),
    findall(RuleFactId, kb_relationship(requires_rule, EntityId, RuleFactId), RuleFacts0),
    sort(RuleFacts0, RuleFacts),

    % Dimension 1: Numeric & set boundaries / cardinality (from cases.pl)
    findall(Obl,
        (   member(FactId, PropFacts),
            numeric_boundary_obligation(FactId, ScenIds, Obl)
        ),
        DimNumeric),

    % Dimension 2: LogicIR MC/DC clause flips & unless exception overrides
    findall(Obl,
        (   member(RuleFactId, RuleFacts),
            mcdc_rule_obligations(RuleFactId, ScenIds, RuleObls),
            member(Obl, RuleObls)
        ),
        DimMcdc),

    % Dimension 3: Feasible 2-wise cross-fact interactions
    pairwise_fact_obligations(PropFacts, ScenIds, DimPairwise),

    % Dimension 4: String/regex boundary negatives & state_machine/precedes order negatives
    findall(Obl,
        (   member(FactId, PropFacts),
            string_and_order_obligations_for_fact(FactId, ScenIds, FactSO),
            member(Obl, FactSO)
        ),
        DimStringOrder),
    partition_string_vs_order(DimStringOrder, DimString, DimOrder),

    append([DimNumeric, DimMcdc, DimPairwise, DimString, DimOrder], AllRaw),
    filter_by_dimensions(DimFilter, AllRaw, Filtered),
    dedupe_obligations_by_id(Filtered, AllObligations),

    length(AllObligations, Total),
    (   is_dict(Options), get_dict(uncoveredOnly, Options, true)
    ->  include(uncovered_obligation, AllObligations, Paged)
    ;   Paged = AllObligations
    ),
    length(Paged, Matching),
    count_coverage(AllObligations, covered, CoveredCount),
    count_coverage(AllObligations, uncovered, UncoveredCount),
    count_coverage(AllObligations, waived, WaivedCount),
    count_coverage(AllObligations, unspecified, UnspecifiedCount),

    count_dimension(AllObligations, numeric_boundary, NumCount),
    count_dimension(AllObligations, logic_mcdc, McdcCount),
    count_dimension(AllObligations, pairwise, PairCount),
    count_dimension(AllObligations, string_regex, StrCount),
    count_dimension(AllObligations, state_order, OrderCount),

    (   Total > Limit -> PreviewLimitReached = true ; PreviewLimitReached = false ),

    slice_obligations(Paged, Offset, Limit, Page),
    length(Page, PageLen),
    (   Offset + PageLen < Matching -> HasMore = true ; HasMore = false ),

    Report = _{
        entityId: EntityId,
        obligations: Page,
        totalObligations: Total,
        matchingObligations: Matching,
        coveredCount: CoveredCount,
        uncoveredCount: UncoveredCount,
        waivedCount: WaivedCount,
        unspecifiedCount: UnspecifiedCount,
        offset: Offset,
        limit: Limit,
        hasMore: HasMore,
        previewLimitReached: PreviewLimitReached,
        byDimension: _{
            numeric_boundary: NumCount,
            logic_mcdc: McdcCount,
            pairwise: PairCount,
            string_regex: StrCount,
            state_order: OrderCount
        }
    }.

% ---------------------------------------------------------------------------
% Dimension 1: Numeric / set boundaries and cardinality (delegates to cases.pl)
% ---------------------------------------------------------------------------
numeric_boundary_obligation(FactId, ScenIds, Obl) :-
    fact_cases(FactId, Cases, _),
    fact_case_waiver(FactId, Waiver),
    member(Case, Cases),
    Case = case(CaseId, ClaimKey, FactId, Subject-Property, Generator, Constraint, Predicted),
    case_dict(Case, CDict),
    case_covering_scenarios(ScenIds, Case, Covering),
    obligation_coverage_state(Covering, Predicted, expressible, Waiver, Coverage),
    obligation_id(numeric_boundary, ClaimKey, Generator, Constraint, OblId),
    Obl = _{
        obligationId: OblId,
        caseId: CaseId,
        dimension: numeric_boundary,
        claimKey: ClaimKey,
        factIds: [FactId],
        subjectKey: Subject,
        propertyKey: Property,
        generator: Generator,
        description: CDict.constraint,
        predicted: Predicted,
        coverage: Coverage,
        scenarios: Covering,
        assumption: CDict.assumption,
        assumptions: [CDict.assumption]
    }.

% ---------------------------------------------------------------------------
% Dimension 2: LogicIR (kibi.logic.v1) MC/DC & unless-exception obligations
% ---------------------------------------------------------------------------
%% mcdc_rule_obligations(+RuleFactId, +ScenIds, -Obligations)
mcdc_rule_obligations(RuleFactId, ScenIds, Obligations) :-
    (   kb_entity(RuleFactId, fact, Props),
        logic_rule_from_props(Props, Rule)
    ->  claim_key_of(RuleFactId, ClaimKey),
        fact_case_waiver(RuleFactId, Waiver),
        Rule = rule(_Kind, Modality, _Head, Body, Exceptions, _Scope, _From, _To, _Schema, _Vars),
        modality_predicted(Modality, TriggerOutcome, NonTriggerOutcome),
        body_mcdc_specs(Body, TriggerOutcome, NonTriggerOutcome, BodySpecs),
        exception_specs(Exceptions, TriggerOutcome, NonTriggerOutcome, ExcSpecs),
        append(BodySpecs, ExcSpecs, AllSpecs),
        findall(Obl,
            (   member(spec(Generator, Desc, Predicted, KeyTerm), AllSpecs),
                obligation_id(logic_mcdc, ClaimKey, Generator, KeyTerm, OblId),
                rule_witness(KeyTerm, Body, Exceptions, Witness),
                witness_scenarios(ScenIds, Predicted, rule_exercised(Witness), Covering),
                witness_state(rule_expressible(Witness), Expressible),
                obligation_coverage_state(Covering, Predicted, Expressible, Waiver, Coverage),
                rule_assumptions(Witness, Assumptions),
                Obl = _{
                    obligationId: OblId,
                    dimension: logic_mcdc,
                    claimKey: ClaimKey,
                    factIds: [RuleFactId],
                    generator: Generator,
                    description: Desc,
                    predicted: Predicted,
                    coverage: Coverage,
                    scenarios: Covering,
                    assumptions: Assumptions
                }
            ),
            Obligations)
    ;   Obligations = []
    ).

modality_predicted(forbid, rejection, success) :- !.
modality_predicted(deny, rejection, success) :- !.
modality_predicted(_, success, rejection).

body_mcdc_specs(none, _, _, []) :- !.
body_mcdc_specs(all(Items), Trigger, NonTrigger, [AllTrue|Flips]) :- !,
    length(Items, Count),
    format(string(AllDesc), 'MC/DC all-true: all ~w conjunction clauses hold', [Count]),
    AllTrue = spec(mcdc_all_true, AllDesc, Trigger, all_true(Count)),
    findall(spec(mcdc_clause_flip, FlipDesc, NonTrigger, flip_conjunct(Idx, Label)),
        (   nth0(Idx, Items, Clause),
            expr_label(Clause, Label),
            format(string(FlipDesc), 'MC/DC flip conjunct #~w (~w = false, all other conjuncts = true)', [Idx, Label])
        ),
        Flips).
body_mcdc_specs(any(Items), Trigger, NonTrigger, Specs) :- !,
    length(Items, Count),
    findall(spec(mcdc_clause_flip, FlipDesc, Trigger, flip_disjunct(Idx, Label)),
        (   nth0(Idx, Items, Clause),
            expr_label(Clause, Label),
            format(string(FlipDesc), 'MC/DC flip disjunct #~w (~w = true, all other disjuncts = false)', [Idx, Label])
        ),
        Flips),
    format(string(NoneDesc), 'MC/DC all-false: all ~w disjunction clauses fail', [Count]),
    AllFalse = spec(mcdc_all_false, NoneDesc, NonTrigger, all_false(Count)),
    append(Flips, [AllFalse], Specs).
body_mcdc_specs(Expr, Trigger, NonTrigger, [PosSpec, NegSpec]) :-
    expr_label(Expr, Label),
    format(string(PosDesc), 'Rule condition holds (~w = true)', [Label]),
    format(string(NegDesc), 'Rule condition fails (~w = false)', [Label]),
    PosSpec = spec(mcdc_condition_true, PosDesc, Trigger, cond_true(Label)),
    NegSpec = spec(mcdc_condition_false, NegDesc, NonTrigger, cond_false(Label)).

exception_specs(Exceptions, _Trigger, NonTrigger, Specs) :-
    findall(spec(unless_exception_override, Desc, NonTrigger, exception_override(Idx, Label)),
        (   nth0(Idx, Exceptions, Exc),
            expr_label(Exc, Label),
            format(string(Desc), 'Exception override #~w: rule body holds and unless-clause (~w) triggers', [Idx, Label])
        ),
        Specs).

expr_label(atom(Ns, Name, Args, Polarity, _), Label) :- !,
    length(Args, Arity),
    (   Polarity == negative -> Prefix = 'not ' ; Prefix = '' ),
    format(atom(Label), '~w~w:~w/~w', [Prefix, Ns, Name, Arity]).
expr_label(not(Inner), Label) :- !,
    expr_label(Inner, InnerLabel),
    format(atom(Label), 'not(~w)', [InnerLabel]).
expr_label(compare(Op, _, _), Label) :- !,
    format(atom(Label), 'compare(~w)', [Op]).
expr_label(count(Atom, Op, Val), Label) :- !,
    expr_label(Atom, ALabel),
    format(atom(Label), 'count(~w ~w ~w)', [ALabel, Op, Val]).
expr_label(temporal(Rel, _, _), Label) :- !,
    format(atom(Label), 'temporal(~w)', [Rel]).
expr_label(all(Items), Label) :- !,
    length(Items, N),
    format(atom(Label), 'all(~w)', [N]).
expr_label(any(Items), Label) :- !,
    length(Items, N),
    format(atom(Label), 'any(~w)', [N]).
expr_label(Other, Label) :-
    format(atom(Label), '~q', [Other]).

% A witness names the value each body clause must take and the exception (if
% any) that must hold; no other exception may hold.
rule_witness(all_true(_), all(Items), Exceptions, witness(Required, Exceptions)) :-
    findall(Item-true, member(Item, Items), Required).
rule_witness(flip_conjunct(Index, _), all(Items), Exceptions, witness(Required, Exceptions)) :-
    flipped(Items, Index, false, true, Required).
rule_witness(flip_disjunct(Index, _), any(Items), Exceptions, witness(Required, Exceptions)) :-
    flipped(Items, Index, true, false, Required).
rule_witness(all_false(_), any(Items), Exceptions, witness(Required, Exceptions)) :-
    findall(Item-false, member(Item, Items), Required).
rule_witness(cond_true(_), Body, Exceptions, witness([Body-true], Exceptions)).
rule_witness(cond_false(_), Body, Exceptions, witness([Body-false], Exceptions)).
rule_witness(exception_override(Index, _), Body, Exceptions, witness(Required, Others)) :-
    nth0(Index, Exceptions, Exception, Others),
    (   Body == none
    ->  Required = [Exception-true]
    ;   Required = [Body-true, Exception-true]
    ).

flipped(Items, Index, Flipped, Other, Required) :-
    findall(Item-Value,
        (   nth0(Position, Items, Item),
            (   Position =:= Index -> Value = Flipped ; Value = Other )
        ),
        Required).

% Predicate facts can state the value of an atom and of not/all/any over
% atoms.  They state nothing about compare, count or temporal expressions.
rule_expressible(witness(Required, _)) :-
    maplist(expressible_value, Required).

expressible_value(Expr-Value) :- expressible(Expr, Value).

expressible(atom(_, _, Args, _, _), _) :-
    maplist(rule_argument(_), Args, _).
expressible(not(Inner), Value) :-
    negated(Value, Negated),
    expressible(Inner, Negated).
expressible(all(Items), true) :- !,
    forall(member(Item, Items), expressible(Item, true)).
expressible(all(Items), false) :-
    member(Item, Items),
    expressible(Item, false).
expressible(any(Items), true) :-
    member(Item, Items),
    expressible(Item, true).
expressible(any(Items), false) :-
    forall(member(Item, Items), expressible(Item, false)).

negated(true, false).
negated(false, true).

% The predicate facts a scenario assumes to exercise a witness, or [] when no
% facts can state it.  A rule variable takes one placeholder constant, so the
% facts share its binding.
rule_assumptions(witness(Required, Forbidden), Assumptions) :-
    (   maplist(stated_clause, Required, Lists),
        append(Lists, Literals),
        findall(holds(Namespace, Name, Args, Asserted),
            member(literal(Namespace, Name, Args, Asserted), Literals),
            Facts),
        \+ ( member(Exception, Forbidden),
             assumed(Exception, true, Facts, _)
           )
    ->  sort(Literals, Unique),
        maplist(predicate_assumption, Unique, Assumptions)
    ;   Assumptions = []
    ).

stated_clause(Expr-Value, Literals) :-
    stated(Expr, Value, Literals).

stated(atom(Namespace, Name, Args, Polarity, _), Value,
       [literal(Namespace, Name, Values, Asserted)]) :-
    maplist(stated_argument, Args, Values),
    literal_value(Polarity, Asserted, Value).
stated(not(Inner), Value, Literals) :-
    negated(Value, Negated),
    stated(Inner, Negated, Literals).
stated(all(Items), true, Literals) :- !,
    maplist(stated_as(true), Items, Lists),
    append(Lists, Literals).
stated(all(Items), false, Literals) :-
    member(Item, Items),
    stated(Item, false, Literals).
stated(any(Items), true, Literals) :-
    member(Item, Items),
    stated(Item, true, Literals).
stated(any(Items), false, Literals) :-
    maplist(stated_as(false), Items, Lists),
    append(Lists, Literals).

stated_as(Value, Expr, Literals) :-
    stated(Expr, Value, Literals).

stated_argument(var(Name, _), Value) :-
    format(atom(Value), 'some_~w', [Name]).
stated_argument(const(Value, _), Value).
stated_argument(number(Number, _), Value) :-
    format(atom(Value), '~w', [Number]).

predicate_assumption(
    literal(Namespace, Name, Args, Asserted),
    _{fact_kind: predicate, predicate_namespace: Namespace,
      predicate_name: Name, predicate_args: Args, polarity: Asserted}
).

% The property facts a scenario assumes to exercise a string or order
% obligation; [] when none can.
value_assumptions(value(Subject, Property, Spec), Assumptions) :-
    (   stated_value(Spec, ValueType, Value)
    ->  value_operator(ValueType, Op),
        Assumptions = [_{fact_kind: property_value, subject_key: Subject,
                         property_key: Property, operator: Op,
                         value_type: ValueType, value: Value}]
    ;   Assumptions = []
    ).

stated_value(empty(_, _), string, "").
stated_value(whitespace(_, _), string, " ").
stated_value(delimiter(_, _, _), string, "first,second").
stated_value(Spec, set, [Member]) :-
    exercised_pair(Spec, From, To),
    format(string(Member), '~w -> ~w', [From, To]).

value_operator(set, includes).
value_operator(string, eq).

% The scenario's predicate facts give the witness its values under one
% binding of the rule's variables.
rule_exercised(witness(Required, Forbidden), ScenId) :-
    findall(holds(Namespace, Name, Args, Polarity),
        (   kb_relationship(assumes, ScenId, FactId),
            kb:predicate_fact(FactId, Namespace, Name, Args, Polarity)
        ),
        Facts),
    maplist(assumed_clause(Facts, Bindings), Required),
    \+ ( member(Exception, Forbidden),
         assumed(Exception, true, Facts, Bindings)
       ),
    !.

assumed_clause(Facts, Bindings, Expr-Value) :-
    assumed(Expr, Value, Facts, Bindings).

% Bindings is an open list of VariableName-Value pairs.
assumed(atom(Namespace, Name, Args, Polarity, _), Value, Facts, Bindings) :-
    maplist(rule_argument(Bindings), Args, Values),
    member(holds(Namespace, Name, Values, Asserted), Facts),
    literal_value(Polarity, Asserted, Value).
assumed(not(Inner), Value, Facts, Bindings) :-
    negated(Value, Negated),
    assumed(Inner, Negated, Facts, Bindings).
assumed(all(Items), true, Facts, Bindings) :- !,
    maplist(assumed_as(true, Facts, Bindings), Items).
assumed(all(Items), false, Facts, Bindings) :-
    member(Item, Items),
    assumed(Item, false, Facts, Bindings).
assumed(any(Items), true, Facts, Bindings) :-
    member(Item, Items),
    assumed(Item, true, Facts, Bindings).
assumed(any(Items), false, Facts, Bindings) :-
    maplist(assumed_as(false, Facts, Bindings), Items).

assumed_as(Value, Facts, Bindings, Expr) :-
    assumed(Expr, Value, Facts, Bindings).

rule_argument(Bindings, var(Name, _), Value) :-
    memberchk(Name-Value, Bindings).
rule_argument(_, const(Value, _), Value).
rule_argument(_, number(Number, _), Value) :-
    format(atom(Value), '~w', [Number]).

literal_value(positive, assert, true).
literal_value(positive, deny, false).
literal_value(negative, assert, false).
literal_value(negative, deny, true).

% ---------------------------------------------------------------------------
% Dimension 3: Feasible 2-wise cross-fact interactions (intervals.pl pruned)
% ---------------------------------------------------------------------------
%% pairwise_fact_obligations(+PropFacts, +ScenIds, -Obligations)
pairwise_fact_obligations(PropFacts, ScenIds, Obligations) :-
    findall(Obl,
        (   append(_, [F1|Rest], PropFacts),
            member(F2, Rest),
            fact_representative_cases(F1, Cases1),
            fact_representative_cases(F2, Cases2),
            member(C1, Cases1),
            member(C2, Cases2),
            pair_constraints_feasible(C1, C2),
            build_pairwise_obligation(C1, C2, ScenIds, Obl)
        ),
        Obligations).

% Select up to 2 representative classes per fact (1 success boundary + 1 rejection boundary)
% to keep 2-wise combinatorial interaction obligations crisp and deterministic.
fact_representative_cases(FactId, Reps) :-
    fact_cases(FactId, Cases, _),
    Cases \== [],
    first_matching_case(Cases, success, SuccList),
    first_matching_case(Cases, rejection, RejList),
    append(SuccList, RejList, Reps),
    Reps \== [].

first_matching_case(Cases, Predicted, [Case]) :-
    member(Case, Cases),
    Case = case(_, _, _, _, _, _, Predicted),
    !.
first_matching_case(_, _, []).

% Prune infeasible joint constraints when two facts constrain the same (Subject, Property)
% using intervals:numeric_constraints_satisfiable/2.
pair_constraints_feasible(
    case(_, _, _, Key1, _, Constraint1, _),
    case(_, _, _, Key2, _, Constraint2, _)
) :-
    (   Key1 == Key2,
        Constraint1 = num(Type1, Op1, Val1),
        Constraint2 = num(Type2, Op2, Val2)
    ->  (   (Type1 == int ; Type2 == int) -> IntVars = [X] ; IntVars = [] ),
        numeric_constraints_satisfiable([c(Op1, X, Val1), c(Op2, X, Val2)], IntVars)
    ;   true
    ).

build_pairwise_obligation(C1, C2, ScenIds, Obl) :-
    C1 = case(_, Key1, F1, Subj1-Prop1, Gen1, Con1, Pred1),
    C2 = case(_, Key2, F2, Subj2-Prop2, Gen2, Con2, Pred2),
    combine_predictions(Pred1, Pred2, Predicted),
    case_dict(C1, D1),
    case_dict(C2, D2),
    format(string(Desc), '2-wise: (~w.~w ~w) AND (~w.~w ~w)',
           [Subj1, Prop1, D1.constraint, Subj2, Prop2, D2.constraint]),
    format(atom(JointKey), '~w+~w', [Key1, Key2]),
    obligation_id(pairwise, JointKey, pairwise_2wise, pair(Gen1, Con1, Gen2, Con2), OblId),
    % A scenario exercises the pair when it lands in both classes and expects
    % the outcome of the combination, not of each class on its own.
    with_prediction(C1, Predicted, Joint1),
    with_prediction(C2, Predicted, Joint2),
    case_covering_scenarios(ScenIds, Joint1, Cov1),
    case_covering_scenarios(ScenIds, Joint2, Cov2),
    intersection_sorted(Cov1, Cov2, Covering),
    obligation_coverage_state(Covering, Predicted, expressible, _{}, Coverage),
    Obl = _{
        obligationId: OblId,
        dimension: pairwise,
        claimKey: JointKey,
        factIds: [F1, F2],
        generator: pairwise_2wise,
        description: Desc,
        predicted: Predicted,
        coverage: Coverage,
        scenarios: Covering,
        assumptions: [D1.assumption, D2.assumption]
    }.

with_prediction(
    case(Id, ClaimKey, FactId, Key, Generator, Constraint, _),
    Predicted,
    case(Id, ClaimKey, FactId, Key, Generator, Constraint, Predicted)
).

combine_predictions(rejection, _, rejection) :- !.
combine_predictions(_, rejection, rejection) :- !.
combine_predictions(success, success, success) :- !.
combine_predictions(_, _, unspecified).

intersection_sorted([], _, []) :- !.
intersection_sorted(_, [], []) :- !.
intersection_sorted([H|T1], [H|T2], [H|R]) :- !,
    intersection_sorted(T1, T2, R).
intersection_sorted([H1|T1], [H2|T2], R) :-
    H1 @< H2, !,
    intersection_sorted(T1, [H2|T2], R).
intersection_sorted(L1, [_|T2], R) :-
    intersection_sorted(L1, T2, R).

% ---------------------------------------------------------------------------
% Dimension 4: String/regex boundary negatives & state_machine/precedes order
% ---------------------------------------------------------------------------
%% string_and_order_obligations(+EntityId, -Obligations)
string_and_order_obligations(EntityId, Obligations) :-
    findall(ScenId, kb_relationship(specified_by, EntityId, ScenId), ScenIds0),
    sort(ScenIds0, ScenIds),
    findall(FactId, kb_relationship(requires_property, EntityId, FactId), PropFacts0),
    sort(PropFacts0, PropFacts),
    findall(Obl,
        (   member(FactId, PropFacts),
            string_and_order_obligations_for_fact(FactId, ScenIds, FactObls),
            member(Obl, FactObls)
        ),
        Obligations).

string_and_order_obligations_for_fact(FactId, ScenIds, Obligations) :-
    (   kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, ValueType, Value, _Unit, _Scope, Polarity)
    ->  claim_key_of(FactId, ClaimKey),
        effective_operator(Polarity, AuthoredOp, Op),
        fact_case_waiver(FactId, Waiver),
        findall(Obl,
            (   (   string_obligation_spec(Subject, Property, Op, ValueType, Value, Dim, Gen, Desc, Pred, SpecTerm)
                ;   order_obligation_spec(Subject, Property, Op, ValueType, Value, Dim, Gen, Desc, Pred, SpecTerm)
                ),
                obligation_id(Dim, ClaimKey, Gen, SpecTerm, OblId),
                Witness = value(Subject, Property, SpecTerm),
                witness_scenarios(ScenIds, Pred, value_exercised(Witness), Covering),
                witness_state(value_expressible(Witness), Expressible),
                obligation_coverage_state(Covering, Pred, Expressible, Waiver, Coverage),
                value_assumptions(Witness, Assumptions),
                Obl = _{
                    obligationId: OblId,
                    dimension: Dim,
                    claimKey: ClaimKey,
                    factIds: [FactId],
                    subjectKey: Subject,
                    propertyKey: Property,
                    generator: Gen,
                    description: Desc,
                    predicted: Pred,
                    coverage: Coverage,
                    scenarios: Covering,
                    assumptions: Assumptions
                }
            ),
            Obligations)
    ;   Obligations = []
    ).

% String boundary and delimiter classes
string_obligation_spec(Subject, Property, Op, string, Value, string_regex, string_empty, Desc, Pred, empty(Subject, Property)) :-
    string_prediction(Op, Value, empty, Pred),
    format(string(Desc), 'Empty string boundary for ~w.~w (~w ~w)', [Subject, Property, Op, Value]).
string_obligation_spec(Subject, Property, Op, string, Value, string_regex, string_whitespace, Desc, Pred, whitespace(Subject, Property)) :-
    text_string(Value, Text),
    Text \== "",
    string_prediction(Op, Value, whitespace, Pred),
    format(string(Desc), 'Whitespace-only boundary for ~w.~w (~w ~w)', [Subject, Property, Op, Value]).
string_obligation_spec(Subject, Property, Op, string, Value, string_regex, string_delimiter_negative, Desc, Pred, delimiter(Subject, Property, Value)) :-
    string_prediction(Op, Value, delimiter, Pred),
    format(string(Desc), 'Delimiter/newline negative for ~w.~w (~w ~w)', [Subject, Property, Op, Value]).

% Only eq decides a class: it refuses every other string.  A class that holds
% the value itself among others is left open, as is any neq or matches claim.
string_prediction(Op, Value, Class, Predicted) :-
    text_string(Value, Text),
    (   Op \== eq
    ->  Predicted = unspecified
    ;   \+ in_string_class(Class, Text)
    ->  Predicted = rejection
    ;   Class == empty
    ->  Predicted = success
    ;   Predicted = unspecified
    ).

in_string_class(empty, "").
in_string_class(whitespace, Text) :-
    Text \== "",
    normalize_space(string(""), Text).
in_string_class(delimiter, Text) :-
    member(Delimiter, ["\n", "\r", "\t", ",", ";", "|"]),
    sub_string(Text, _, _, _, Delimiter),
    !.

text_string(Value, Text) :-
    format(string(Text), '~w', [Value]).

% Precedes & state_machine transitions order negatives
order_obligation_spec(Subject, precedes, includes, set, Members, state_order, precedes_valid_order, Desc, success, precedes_ok(First, Second)) :-
    is_list(Members),
    member(Pair, Members),
    split_arrow_pair(Pair, First, Second),
    format(string(Desc), 'Valid order on ~w: ~w precedes ~w', [Subject, First, Second]).
order_obligation_spec(Subject, precedes, includes, set, Members, state_order, precedes_inverted_order, Desc, rejection, precedes_inverted(Second, First)) :-
    is_list(Members),
    member(Pair, Members),
    split_arrow_pair(Pair, First, Second),
    format(string(Desc), 'Inverted order negative on ~w: ~w before ~w must be rejected', [Subject, Second, First]).
order_obligation_spec(Subject, precedes, includes, set, Members, state_order, precedes_missing_predecessor, Desc, rejection, precedes_missing(First, Second)) :-
    is_list(Members),
    member(Pair, Members),
    split_arrow_pair(Pair, First, Second),
    format(string(Desc), 'Missing predecessor negative on ~w: ~w without prior ~w must be rejected', [Subject, Second, First]).

order_obligation_spec(Subject, transitions, Op, set, Members, state_order, state_allowed_transition, Desc, success, transition_ok(From, To)) :-
    memberchk(Op, [eq, includes, subset_of]),
    is_list(Members),
    member(Pair, Members),
    split_arrow_pair(Pair, From, To),
    format(string(Desc), 'Allowed state transition on ~w: ~w -> ~w', [Subject, From, To]).
order_obligation_spec(Subject, transitions, Op, set, Members, state_order, state_forbidden_transition, Desc, rejection, transition_forbidden(To, From)) :-
    memberchk(Op, [eq, subset_of]),
    is_list(Members),
    member(Pair, Members),
    split_arrow_pair(Pair, From, To),
    From \== To,
    \+ ( member(Other, Members),
         split_arrow_pair(Other, To, From)
       ),
    format(string(Desc), 'Forbidden reverse transition negative on ~w: ~w -> ~w not in transition set', [Subject, To, From]).

% The two ends of an "a -> b" (or U+2192) member; hyphens and '>' inside a
% name belong to the name.
split_arrow_pair(Raw, First, Second) :-
    edge_member(Raw, Spelled),
    once(sub_string(Spelled, Before, _, After, "->")),
    sub_string(Spelled, 0, Before, _, FirstText),
    sub_string(Spelled, _, After, 0, SecondText),
    FirstText \== "",
    SecondText \== "",
    atom_string(First, FirstText),
    atom_string(Second, SecondText).

% ---------------------------------------------------------------------------
% String and order witnesses
% ---------------------------------------------------------------------------
% The pair a scenario states to exercise an order obligation.  A missing
% predecessor is the absence of a pair, which no fact states.
exercised_pair(precedes_ok(First, Second), First, Second).
exercised_pair(precedes_inverted(Second, First), Second, First).
exercised_pair(transition_ok(From, To), From, To).
exercised_pair(transition_forbidden(To, From), To, From).

value_expressible(value(_, _, Spec)) :-
    Spec \= precedes_missing(_, _).

value_exercised(value(Subject, Property, Spec), ScenId) :-
    kb_relationship(assumes, ScenId, FactId),
    kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, ValueType, Value, _, _, Polarity),
    effective_operator(Polarity, AuthoredOp, Op),
    assumed_states(Spec, ValueType, Op, Value),
    !.

% An order scenario states exactly the one pair it exercises, so a scenario
% that assumes a whole transition set covers none of them.
assumed_states(Spec, set, Op, [Member]) :-
    exercised_pair(Spec, From, To),
    memberchk(Op, [eq, includes]),
    split_arrow_pair(Member, From, To).
assumed_states(empty(_, _), string, eq, Value) :-
    text_string(Value, Text),
    in_string_class(empty, Text).
assumed_states(whitespace(_, _), string, eq, Value) :-
    text_string(Value, Text),
    in_string_class(whitespace, Text).
assumed_states(delimiter(_, _, _), string, eq, Value) :-
    text_string(Value, Text),
    in_string_class(delimiter, Text).

% ---------------------------------------------------------------------------
% Helpers
% ---------------------------------------------------------------------------
% The non-draft scenarios that expect the predicted outcome and exercise the
% obligation.
witness_scenarios(ScenIds, Predicted, Exercised, Covering) :-
    findall(ScenId,
        (   member(ScenId, ScenIds),
            \+ draft_scenario(ScenId),
            scenario_expects(ScenId, Expects),
            outcome_matches(Predicted, Expects),
            call(Exercised, ScenId)
        ),
        Covering0),
    sort(Covering0, Covering).

witness_state(Goal, State) :-
    (   \+ \+ call(Goal) -> State = expressible ; State = inexpressible ).

obligation_coverage_state(Covering, Predicted, Expressible, Waiver, Coverage) :-
    (   Covering \== []
    ->  Coverage = covered
    ;   Predicted == unspecified
    ->  Coverage = unspecified
    ;   get_dict(approvedBy, Waiver, _)
    ->  Coverage = waived
    ;   Expressible == inexpressible
    ->  Coverage = unspecified
    ;   Coverage = uncovered
    ).

partition_string_vs_order([], [], []).
partition_string_vs_order([H|T], [H|S], O) :-
    get_dict(dimension, H, string_regex), !,
    partition_string_vs_order(T, S, O).
partition_string_vs_order([H|T], S, [H|O]) :-
    partition_string_vs_order(T, S, O).

filter_by_dimensions(all, List, List) :- !.
filter_by_dimensions(Allowed, List, Filtered) :-
    include(obligation_in_dimensions(Allowed), List, Filtered).

obligation_in_dimensions(Allowed, Obl) :-
    get_dict(dimension, Obl, Dim),
    memberchk(Dim, Allowed).

dedupe_obligations_by_id(List, Unique) :-
    dedupe_obligations_acc(List, [], Rev),
    reverse(Rev, Unique).

dedupe_obligations_acc([], Acc, Acc).
dedupe_obligations_acc([H|T], Acc, Out) :-
    get_dict(obligationId, H, Id),
    (   member(Existing, Acc),
        get_dict(obligationId, Existing, Id)
    ->  dedupe_obligations_acc(T, Acc, Out)
    ;   dedupe_obligations_acc(T, [H|Acc], Out)
    ).

uncovered_obligation(Obligation) :-
    get_dict(coverage, Obligation, uncovered).

count_coverage(List, State, Count) :-
    findall(1, (member(O, List), get_dict(coverage, O, State)), Ones),
    length(Ones, Count).

count_dimension(List, Dim, Count) :-
    findall(1, (member(O, List), get_dict(dimension, O, Dim)), Ones),
    length(Ones, Count).

slice_obligations(List, Offset, Limit, Slice) :-
    drop_n(Offset, List, Rest),
    take_n(Limit, Rest, Slice).

drop_n(0, List, List) :- !.
drop_n(_, [], []) :- !.
drop_n(N, [_|T], Out) :-
    N > 0,
    N1 is N - 1,
    drop_n(N1, T, Out).

take_n(0, _, []) :- !.
take_n(_, [], []) :- !.
take_n(N, [H|T], [H|R]) :-
    N > 0,
    N1 is N - 1,
    take_n(N1, T, R).

option_int(Dict, Key, Default, Value) :-
    (   is_dict(Dict),
        get_dict(Key, Dict, Raw),
        integer(Raw)
    ->  Value = Raw
    ;   Value = Default
    ).

option_dimensions(Dict, DimFilter) :-
    (   is_dict(Dict),
        get_dict(dimensions, Dict, Raw),
        is_list(Raw),
        Raw \== []
    ->  maplist(normalize_dim_atom, Raw, DimFilter)
    ;   DimFilter = all
    ).

normalize_dim_atom(Val, Atom) :-
    (   atom(Val) -> Atom = Val
    ;   string(Val) -> atom_string(Atom, Val)
    ).
