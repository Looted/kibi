% Multi-dimensional test obligation solver for Kibi requirements and ADRs.
%
% Composes cases.pl (numeric/set boundaries and cardinality), logic_ir.pl
% (kibi.logic.v1 MC/DC clause-flip and unless-exception witnesses), intervals.pl
% (exact numeric satisfiability pruning for 2-wise cross-fact interactions),
% and string/regex + state_machine/precedes negative classes into deterministic
% OBL-<12HEX> test obligations.
%
% Inline previews respect the advisor preview limit (<= 12) while always
% reporting totalObligations and supporting deterministic pagination via
% offset/limit for kb_derive_test_plan and derive_obligations RPC callers.

:- module(test_obligations, [
    obligation_preview_limit/1,
    requirement_test_obligations/3,
    obligation_coverage_summary/2,
    obligation_id/5,
    mcdc_rule_obligations/3,
    pairwise_fact_obligations/3,
    string_and_order_obligations/2
]).

:- use_module(library(apply), [include/3, exclude/3, maplist/3]).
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
:- use_module('logic_ir.pl', [logic_rule_from_props/2]).
:- use_module('intervals.pl', [numeric_constraints_satisfiable/2]).

%% obligation_preview_limit(-Limit)
% Inline preview cap aligned with REQ-advisor-case-preview-limit (<= 12).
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
        previewLimitReached: Report.previewLimitReached,
        byDimension: Report.byDimension
    }.

%% requirement_test_obligations(+EntityId, +Options, -Report)
% Derive all multi-dimensional test obligations for a requirement or ADR.
% Options is a dict supporting optional keys:
%   - limit: integer (default 12; capped at 200 for paginated queries)
%   - offset: integer (default 0)
%   - dimensions: list of dimension atoms/strings to include
requirement_test_obligations(EntityId, Options, Report) :-
    option_int(Options, limit, 12, Limit0),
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
    count_coverage(AllObligations, covered, CoveredCount),
    count_coverage(AllObligations, uncovered, UncoveredCount),
    count_coverage(AllObligations, waived, WaivedCount),

    count_dimension(AllObligations, numeric_boundary, NumCount),
    count_dimension(AllObligations, logic_mcdc, McdcCount),
    count_dimension(AllObligations, pairwise, PairCount),
    count_dimension(AllObligations, string_regex, StrCount),
    count_dimension(AllObligations, state_order, OrderCount),

    obligation_preview_limit(PreviewLimit),
    (   Total > PreviewLimit -> PreviewLimitReached = true ; PreviewLimitReached = false ),

    slice_obligations(AllObligations, Offset, Limit, Page),
    length(Page, PageLen),
    (   Offset + PageLen < Total -> HasMore = true ; HasMore = false ),

    Report = _{
        entityId: EntityId,
        obligations: Page,
        totalObligations: Total,
        coveredCount: CoveredCount,
        uncoveredCount: UncoveredCount,
        waivedCount: WaivedCount,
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
    obligation_coverage_state(Covering, Predicted, Waiver, Coverage),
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
        assumption: CDict.assumption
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
                rule_obligation_covering(ScenIds, RuleFactId, Predicted, Covering),
                obligation_coverage_state(Covering, Predicted, Waiver, Coverage),
                Obl = _{
                    obligationId: OblId,
                    dimension: logic_mcdc,
                    claimKey: ClaimKey,
                    factIds: [RuleFactId],
                    generator: Generator,
                    description: Desc,
                    predicted: Predicted,
                    coverage: Coverage,
                    scenarios: Covering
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

rule_obligation_covering(ScenIds, RuleFactId, Predicted, Covering) :-
    findall(ScenId,
        (   member(ScenId, ScenIds),
            \+ draft_scenario(ScenId),
            scenario_expects(ScenId, Expects),
            outcome_matches(Predicted, Expects),
            kb_relationship(assumes, ScenId, RuleFactId)
        ),
        Covering0),
    sort(Covering0, Covering).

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
    case_covering_scenarios(ScenIds, C1, Cov1),
    case_covering_scenarios(ScenIds, C2, Cov2),
    intersection_sorted(Cov1, Cov2, Covering),
    (   Covering \== [] -> Coverage = covered ; Coverage = uncovered ),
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
                rule_obligation_covering(ScenIds, FactId, Pred, Covering),
                obligation_coverage_state(Covering, Pred, Waiver, Coverage),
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
                    scenarios: Covering
                }
            ),
            Obligations)
    ;   Obligations = []
    ).

% String / regex boundary and delimiter negatives
string_obligation_spec(Subject, Property, Op, string, Value, string_regex, string_empty, Desc, Pred, empty(Subject, Property)) :-
    (   Value == '' -> Pred = success ; Pred = rejection ),
    format(string(Desc), 'Empty string boundary for ~w.~w (~w ~w)', [Subject, Property, Op, Value]).
string_obligation_spec(Subject, Property, Op, string, Value, string_regex, string_whitespace, Desc, rejection, whitespace(Subject, Property)) :-
    Value \== '',
    format(string(Desc), 'Whitespace-only boundary for ~w.~w (~w ~w)', [Subject, Property, Op, Value]).
string_obligation_spec(Subject, Property, Op, string, Value, string_regex, string_delimiter_negative, Desc, rejection, delimiter(Subject, Property, Value)) :-
    format(string(Desc), 'Delimiter/newline negative for ~w.~w (~w ~w)', [Subject, Property, Op, Value]).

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
    format(atom(ReversePair), '~w -> ~w', [To, From]),
    \+ member_arrow_match(ReversePair, Members),
    format(string(Desc), 'Forbidden reverse transition negative on ~w: ~w -> ~w not in transition set', [Subject, To, From]).

split_arrow_pair(Raw, First, Second) :-
    (   atom(Raw) -> atom_string(Raw, Str)
    ;   string(Raw) -> Str = Raw
    ),
    split_string(Str, "->", " \t\n\r", Parts),
    exclude(=(""), Parts, [FStr, SStr]),
    atom_string(First, FStr),
    atom_string(Second, SStr).

member_arrow_match(TargetAtom, Members) :-
    split_arrow_pair(TargetAtom, TF, TS),
    member(M, Members),
    split_arrow_pair(M, TF, TS),
    !.

% ---------------------------------------------------------------------------
% Helpers
% ---------------------------------------------------------------------------
obligation_coverage_state(Covering, Predicted, Waiver, Coverage) :-
    (   Covering \== []
    ->  Coverage = covered
    ;   Predicted == unspecified
    ->  Coverage = unspecified
    ;   get_dict(approvedBy, Waiver, _)
    ->  Coverage = waived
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
