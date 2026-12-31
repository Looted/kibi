% Multi-dimensional test obligation solver for Kibi requirements.
%
% Composes cases.pl (numeric/set boundaries and cardinality), logic_ir.pl
% (kibi.logic.v1 MC/DC witnesses per condition), intervals.pl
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
    mcdc_rule_obligations/4,
    pairwise_fact_obligations/4,
    string_and_order_obligations/2
]).

:- use_module(library(apply), [exclude/3, include/3, maplist/2, maplist/3, partition/4]).
:- use_module(library(crypto), [crypto_data_hash/3]).
:- use_module(library(lists), [member/2, append/2, append/3, list_to_set/2, reverse/2]).
:- use_module(library(occurs), [sub_term/2]).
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
    grounded_assumption/3,
    resolved_prediction/5,
    with_stated/4,
    claim_key_of/2,
    effective_operator/3,
    draft_scenario/1,
    scenario_expects/2,
    outcome_matches/2
]).
:- use_module('claim_obligations.pl', [edge_member/2]).
:- use_module('logic_ir.pl', [logic_rule_from_props/2, term_value/2]).
:- use_module('intervals.pl', [
    numeric_constraints_satisfiable/2,
    numeric_constraint_negation/2
]).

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
            numeric_boundary_obligation(EntityId, FactId, ScenIds, Obl)
        ),
        DimNumeric),

    % Dimension 2: LogicIR MC/DC clause flips & unless exception overrides
    findall(Obl,
        (   member(RuleFactId, RuleFacts),
            mcdc_rule_obligations(EntityId, RuleFactId, ScenIds, RuleObls),
            member(Obl, RuleObls)
        ),
        DimMcdc),

    % Dimension 3: Feasible 2-wise cross-fact interactions
    pairwise_fact_obligations(EntityId, PropFacts, ScenIds, DimPairwise),

    % Dimension 4: String/regex boundary negatives & state_machine/precedes order negatives
    findall(Obl,
        (   member(FactId, PropFacts),
            string_and_order_obligations_for_fact(EntityId, FactId, ScenIds, FactSO),
            member(Obl, FactSO)
        ),
        DimStringOrder),
    partition_string_vs_order(DimStringOrder, DimString, DimOrder),

    append([DimNumeric, DimMcdc, DimPairwise, DimString, DimOrder], AllRaw),
    consistent_outcomes(AllRaw, Consistent),
    filter_by_dimensions(DimFilter, Consistent, Filtered),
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
numeric_boundary_obligation(EntityId, FactId, ScenIds, Obl) :-
    fact_cases(FactId, Cases, _),
    fact_case_waiver(FactId, Waiver),
    member(Case, Cases),
    Case = case(CaseId, ClaimKey, FactId, Subject-Property, Generator, Constraint, Stated),
    case_dict(Case, CDict),
    grounded_assumption(FactId, CDict.assumption, Assumption),
    resolved_prediction(EntityId, [Assumption], Stated, Predicted, Unresolved),
    with_prediction(Case, Predicted, Resolved),
    case_covering_scenarios(ScenIds, Resolved, Covering),
    obligation_coverage_state(Covering, Predicted, expressible, Waiver, Coverage),
    obligation_id(numeric_boundary, ClaimKey, Generator,
                  bound(Subject, Property, Constraint), OblId),
    Obl0 = _{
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
        assumption: Assumption,
        assumptions: [Assumption]
    },
    with_unresolved(Unresolved, Obl0, Obl).

with_search_limit(complete, Obligation, Obligation).
with_search_limit(limit, Obligation0, Obligation) :-
    put_dict(searchLimitReached, Obligation0, true, Obligation).

with_unresolved(none, Obligation, Obligation) :- !.
with_unresolved(Reason, Obligation0, Obligation) :-
    put_dict(unresolved, Obligation0, Reason, Obligation).

% ---------------------------------------------------------------------------
% Dimension 2: LogicIR (kibi.logic.v1) MC/DC & unless-exception obligations
% ---------------------------------------------------------------------------
%% mcdc_rule_obligations(+EntityId, +RuleFactId, +ScenIds, -Obligations)
% Masking MC/DC over the rule's conditions: its body and no unless-clause.  A
% condition is one atom, or one whole compare, count or temporal expression,
% wherever and however often it occurs.  Each condition that can change the
% decision asks for two witnesses, one with it true and one with it false,
% under values of the others for which the decision changes with it.
mcdc_rule_obligations(EntityId, RuleFactId, ScenIds, Obligations) :-
    (   kb_entity(RuleFactId, fact, Props),
        logic_rule_from_props(Props, Rule)
    ->  claim_key_of(RuleFactId, ClaimKey),
        fact_case_waiver(RuleFactId, Waiver),
        Rule = rule(Kind, Modality, Head, Body, Exceptions, _Scope, _From, _To, _Schema, _Vars),
        modality_predicted(Kind, Modality, Trigger, NonTrigger),
        expression_formula(Body, BodyFormula),
        maplist(expression_formula, Exceptions, Unless),
        maplist(negated, Unless, NoneHolds),
        canonical(all([BodyFormula|NoneHolds]), Decision),
        conditions([BodyFormula|Unless], Conditions),
        unstated_defaults(BodyFormula, Unless, Defaults),
        findall(Obl,
            (   member(Condition, Conditions),
                condition_witness(Decision, Condition, Sign, Holds, Vector),
                witness_kind(Body, BodyFormula, Unless, Holds, Vector, Condition-Sign,
                             Generator, Desc),
                witness_prediction(Kind, NoneHolds, Vector, Holds, Trigger-NonTrigger, Stated),
                obligation_id(logic_mcdc, ClaimKey, Generator,
                              rule(Modality, Head, Body, Exceptions, Vector), OblId),
                rule_assumptions(witness(Vector, Defaults), Assumptions, Search),
                resolved_rule_prediction(EntityId, RuleFactId, Rule, Assumptions,
                                         Stated, Predicted, Unresolved),
                rule_coverage(ScenIds, Predicted, Waiver, witness(Vector, Defaults),
                              Covering, Coverage),
                Obl0 = _{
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
                },
                with_unresolved(Unresolved, Obl0, Obl1),
                with_search_limit(Search, Obl1, Obl)
            ),
            Obligations)
    ;   Obligations = []
    ).

% A rule that does not apply says nothing under oblige or assert, so no
% outcome is predicted.  permit allows only what its condition allows, and a
% constraint's body is what must hold.
modality_predicted(_, Modality, rejection, success) :-
    memberchk(Modality, [forbid, deny]),
    !.
modality_predicted(constraint, _, success, rejection) :- !.
modality_predicted(_, permit, success, rejection) :- !.
modality_predicted(_, _, success, unspecified).

% An excepted case of a constraint is not constrained: it may still be
% refused for another reason, so a refusal is predicted only for a witness
% under which no unless-clause can hold.
witness_prediction(constraint, NoneHolds, Vector, false, _-rejection, unspecified) :-
    \+ entails(Vector, all(NoneHolds)),
    !.
witness_prediction(_, _, _, true, Trigger-_, Trigger).
witness_prediction(_, _, _, false, _-NonTrigger, NonTrigger).

% --- Other rules of the same action ---
% Kibi states no priority between rules, so a witness keeps its outcome only
% while no other rule predicts the opposite under the facts it assumes.
resolved_rule_prediction(EntityId, RuleFactId, Rule, Assumptions, Stated,
                         Predicted, Unresolved) :-
    (   Stated \== unspecified,
        Assumptions \== [],
        maplist(assumed_holds, Assumptions, Facts),
        opposing_rule(EntityId, RuleFactId, Rule, Facts, Stated, Reason)
    ->  Predicted = unspecified,
        Unresolved = Reason
    ;   Predicted = Stated,
        Unresolved = none
    ).

assumed_holds(Assumption, Fact) :-
    stored_fact(literal(Assumption.predicate_namespace, Assumption.predicate_name,
                        Assumption.predicate_args, Assumption.polarity),
                Fact).

% The first other rule, by owner and fact id, that objects to Outcome: a rule
% of the entity itself, or, where success is predicted, of another current
% requirement that reads an assumed predicate.  The latter is the reach the
% property values of other requirements have.
opposing_rule(EntityId, RuleFactId, rule(_, _, Head, _, _, scope(_, Scope, _), From, To, _, _),
              Facts, Outcome, Reason) :-
    findall(Owner-OtherId,
            other_rule(EntityId, RuleFactId, Outcome, Owner, OtherId),
            Others0),
    sort(Others0, Others),
    member(Owner-OtherId, Others),
    once(kb_entity(OtherId, fact, Props)),
    logic_rule_from_props(Props, Other),
    Other = rule(_, _, OtherHead, _, _, scope(_, OtherScope, _), OtherFrom, OtherTo, _, _),
    (   Head == none, Owner == EntityId
    ->  true
    ;   same_action(Head, OtherHead, Bindings)
    ),
    kb:scope_intersects(Scope, OtherScope),
    windows_may_meet(From, To, OtherFrom, OtherTo),
    (   Owner == EntityId
    ->  true
    ;   reads_assumed(Other, Facts)
    ),
    objection(Other, Facts, Bindings, Outcome, Kind),
    !,
    objection_reason(Kind, Owner, OtherId, Reason).

other_rule(EntityId, RuleFactId, _, EntityId, OtherId) :-
    kb_relationship(requires_rule, EntityId, OtherId),
    OtherId \== RuleFactId.
other_rule(EntityId, RuleFactId, success, Owner, OtherId) :-
    kb_relationship(requires_rule, Owner, OtherId),
    Owner \== EntityId,
    OtherId \== RuleFactId,
    kb:current_req(Owner),
    \+ kb_relationship(requires_rule, EntityId, OtherId).

objection_reason(predicts, Owner, RuleId, Reason) :-
    format(string(Reason),
           "rule ~w of ~w predicts the opposite under these facts, and Kibi states no priority between rules",
           [RuleId, Owner]).
objection_reason(undecided, Owner, RuleId, Reason) :-
    format(string(Reason),
           "rule ~w of ~w may predict the opposite: it reads conditions these facts cannot state",
           [RuleId, Owner]).

% A rule without a head restricts every action, and the entity's own witness of
% one is judged by all the entity's rules.  Bindings are the variables of
% the other head that the witness rule's head gives a value.
same_action(_, none, _) :- !.
same_action(atom(Namespace, Name, Args, Polarity, _),
            atom(Namespace, Name, OtherArgs, Polarity, _), Bindings) :-
    maplist(same_argument(Bindings), Args, OtherArgs).

same_argument(Bindings, Argument, var(Name, _)) :-
    !,
    stated_argument(Argument, Value0),
    kb:normalize_term_atom(Value0, Value),
    (   bound(Name, Bindings)
    ->  true
    ;   memberchk(Name-Value, Bindings)
    ).
% A variable of the witness rule may stand for the other rule's constant.
same_argument(_, var(_, _), _) :- !.
same_argument(_, Argument, Other) :-
    stated_argument(Argument, Value),
    stated_argument(Other, Value).

windows_may_meet(From, To, OtherFrom, OtherTo) :-
    \+ ends_before(To, OtherFrom),
    \+ ends_before(OtherTo, From).

ends_before(End, Start) :-
    End \== none,
    Start \== none,
    End \== '',
    Start \== '',
    End @< Start.

reads_assumed(rule(_, _, _, Body, Exceptions, _, _, _, _, _), Facts) :-
    member(Expression, [Body|Exceptions]),
    sub_term(Term, Expression),
    compound(Term),
    Term = atom(Namespace, Name, _, _, _),
    memberchk(holds(Namespace, Name, _, _), Facts),
    !.

% predicts when the rule's prediction under Facts opposes Outcome, undecided
% when that hangs on a compare, count or temporal condition.  A rule refuses
% where it applies (forbid, deny, a broken constraint) or does not (permit,
% an unmet constraint); only a permit, oblige or assert rule that applies
% allows, so a prohibition that does not apply objects to nothing.
objection(rule(Kind, Modality, _, Body, Exceptions, _, _, _, _, _), Facts, Bindings,
          Outcome, Objection) :-
    expression_formula(Body, BodyFormula),
    maplist(expression_formula, Exceptions, Unless),
    maplist(negated, Unless, NoneHolds),
    quiet_values(BodyFormula, Unless, Quiet),
    applies(all([BodyFormula|NoneHolds]), Quiet, Facts, Bindings, Applies),
    modality_predicted(Kind, Modality, Trigger, NonTrigger),
    (   Kind == constraint
    ->  applies(any(Unless), Quiet, Facts, Bindings, Excepted)
    ;   Excepted = no
    ),
    Excepted \== yes,
    (   ( Applies == undecided ; Excepted == undecided )
    ->  once(( member(Possible, [yes, no]),
               opposes(Outcome, Kind, Possible, Trigger, NonTrigger) )),
        Objection = undecided
    ;   opposes(Outcome, Kind, Applies, Trigger, NonTrigger),
        Objection = predicts
    ).

opposes(success, _, yes, rejection, _).
opposes(success, _, no, _, rejection).
opposes(rejection, rule, yes, success, _).

% What a condition holds when no fact states it: a negated atom of the body
% holds, and an atom only an unless-clause reads takes the value that leaves
% the clause unraised, whichever way the clause writes it.
quiet_values(BodyFormula, Unless, Quiet) :-
    findall(lit(neg, Condition),
            formula_literal(BodyFormula, lit(neg, Condition)),
            Negated),
    unstated_defaults(BodyFormula, Unless, Unraised),
    append(Negated, Unraised, Quiet).

% Whether Formula holds under Facts, a condition no fact states taking its
% quiet value and compare, count and temporal ones left open.  A check that
% passes the search bound decides nothing.
applies(Formula, Quiet, Facts, Bindings, Applies) :-
    holds_with(any([]), Formula, Quiet, Facts, Bindings, Certain),
    (   Certain == found
    ->  Applies = yes
    ;   holds_with(all([]), Formula, Quiet, Facts, Bindings, Possible),
        (   Certain == none, Possible == none
        ->  Applies = no
        ;   Applies = undecided
        )
    ).

holds_with(Unstatable, Formula0, Quiet, Facts, Bindings0, Outcome) :-
    filled(Unstatable, Formula0, Formula1),
    canonical(Formula1, Formula),
    operands(all, Formula, Conjuncts),
    copy_term(Bindings0, Bindings),
    bounded(exercises(Facts, witness(Conjuncts, Quiet), Bindings), Outcome).

filled(_, lit(Sign, atom(Namespace, Name, Args)),
       lit(Sign, atom(Namespace, Name, Args))) :- !.
filled(Unstatable, lit(_, _), Unstatable) :- !.
filled(Unstatable, all(Formulas), all(Filled)) :-
    maplist(filled(Unstatable), Formulas, Filled).
filled(Unstatable, any(Formulas), any(Filled)) :-
    maplist(filled(Unstatable), Formulas, Filled).

% --- A rule condition as a formula ---
% lit(Sign, Condition), all(Formulas) or any(Formulas); all([]) is true and
% any([]) is false.

expression_formula(none, all([])) :- !.
expression_formula(all(Items), all(Formulas)) :- !,
    maplist(expression_formula, Items, Formulas).
expression_formula(any(Items), any(Formulas)) :- !,
    maplist(expression_formula, Items, Formulas).
expression_formula(not(Inner), Formula) :- !,
    expression_formula(Inner, Positive),
    negated(Positive, Formula).
expression_formula(atom(Namespace, Name, Args, Polarity, _),
                   lit(Sign, atom(Namespace, Name, Args))) :- !,
    polarity_sign(Polarity, Sign).
expression_formula(Expression, lit(pos, Expression)).

polarity_sign(positive, pos).
polarity_sign(negative, neg).

opposite(pos, neg).
opposite(neg, pos).

negated(lit(Sign, Condition), lit(Other, Condition)) :- opposite(Sign, Other).
negated(all(Formulas), any(Negated)) :- maplist(negated, Formulas, Negated).
negated(any(Formulas), all(Negated)) :- maplist(negated, Formulas, Negated).

% The distinct conditions of the formulas, in the order they are written.
conditions(Formulas, Conditions) :-
    findall(Condition,
            ( member(Formula, Formulas), formula_literal(Formula, lit(_, Condition)) ),
            All),
    list_to_set(All, Conditions).

formula_literal(lit(Sign, Condition), lit(Sign, Condition)).
formula_literal(all(Formulas), Literal) :-
    member(Formula, Formulas),
    formula_literal(Formula, Literal).
formula_literal(any(Formulas), Literal) :-
    member(Formula, Formulas),
    formula_literal(Formula, Literal).

% assigned(+True, +Formula, -Simplified): Formula given that the literals in
% True hold, in canonical form: nested connectives flattened, items sorted and
% unrepeated.
assigned(True, lit(Sign, Condition), Result) :-
    (   memberchk(lit(Held, Condition), True)
    ->  (   Held == Sign -> Result = all([]) ; Result = any([]) )
    ;   Result = lit(Sign, Condition)
    ).
assigned(True, all(Formulas), Result) :-
    maplist(assigned(True), Formulas, Items),
    joined(all, any([]), Items, Result).
assigned(True, any(Formulas), Result) :-
    maplist(assigned(True), Formulas, Items),
    joined(any, all([]), Items, Result).

canonical(Formula, Canonical) :- assigned([], Formula, Canonical).

joined(Connective, Absorbing, Items, Result) :-
    (   memberchk(Absorbing, Items)
    ->  Result = Absorbing
    ;   maplist(operands(Connective), Items, Nested),
        append(Nested, Flat),
        sort(Flat, Sorted),
        (   Sorted = [Result]
        ->  true
        ;   Result =.. [Connective, Sorted]
        )
    ).

operands(all, all(Items), Items) :- !.
operands(any, any(Items), Items) :- !.
operands(_, Item, [Item]).

% forced(+Formulas, +True0, -True, -Open): the literals the conjunction of
% Formulas forces, and what it still leaves open.  Fails when it is false.
forced(Formulas, True0, True, Open) :-
    canonical(all(Formulas), Conjunction),
    assigned(True0, Conjunction, Simplified),
    Simplified \== any([]),
    operands(all, Simplified, Conjuncts0),
    maplist(without_refuted(Conjuncts0), Conjuncts0, Conjuncts),
    partition(is_literal, Conjuncts, Literals, Rest),
    (   Literals == [], Conjuncts == Conjuncts0
    ->  comparisons_consistent(True0),
        True = True0, Open = Rest
    ;   \+ contradiction(Literals),
        append(True0, Literals, True1),
        forced(Rest, True1, True, Open)
    ).

is_literal(lit(_, _)).

contradiction(Literals) :-
    member(lit(pos, Condition), Literals),
    memberchk(lit(neg, Condition), Literals).

% Comparisons and counts are conditions of their own to MC/DC, but the values
% they read are shared: x > 5 and x < 3 cannot hold together. The numeric
% bounds on one variable or one counted atom must admit a value, and a
% variable cannot equal two texts, or equal a text it must differ from.
comparisons_consistent(Literals) :-
    findall(Bound,
            (   member(lit(Sign, Condition), Literals),
                condition_bounds(Sign, Condition, Bounds0),
                member(Bound, Bounds0)
            ),
            Bounds),
    findall(Key-Op-Value, member(number(Key, _, Op, Value), Bounds), Numbers),
    findall(Key, member(number(Key, int, _, _), Bounds), Integers),
    numbers_admit_values(Numbers, Integers),
    \+ (   member(text(Name, eq, One), Bounds),
            (   member(text(Name, eq, Other), Bounds),
                Other \== One
            ;   memberchk(text(Name, neq, One), Bounds)
            )
        ).

numbers_admit_values([], _) :- !.
numbers_admit_values(Numbers, Integers) :-
    findall(Key-_, member(Key-_-_, Numbers), Pairs0),
    sort(1, @<, Pairs0, Variables),
    maplist(bound_constraint(Variables), Numbers, Constraints),
    include(integer_pair(Integers), Variables, IntegerPairs),
    maplist(pair_variable, IntegerPairs, IntegerVariables),
    numeric_constraints_satisfiable(Constraints, IntegerVariables).

bound_constraint(Variables, Key-Op-Value, c(Op, Variable, Value)) :-
    memberchk(Key-Variable, Variables).

integer_pair(Integers, Key-_) :- memberchk(Key, Integers).
pair_variable(_-Variable, Variable).

% What one literal says about the value it reads; nothing for the rest.
condition_bounds(Sign, compare(Op0, Left, Right), [Bound]) :-
    compared(Op0, Left, Right, Name, Type, Op1, Constant),
    held(Sign, Op1, Op),
    constant_bound(Constant, Name, Type, Op, Bound),
    !.
condition_bounds(Sign, count(atom(Namespace, Name, Args, Polarity, _), Op0, Value),
                 [number(Key, int, Op, Value), number(Key, int, gte, 0)]) :-
    !,
    Key = count(Namespace, Name, Args, Polarity),
    held(Sign, Op0, Op).
condition_bounds(_, _, []).

compared(Op, var(Name, Type), Constant, Name, Type, Op, Constant) :-
    Constant \= var(_, _).
compared(Op0, Constant, var(Name, Type), Name, Type, Op, Constant) :-
    Constant \= var(_, _),
    flipped(Op0, Op).

constant_bound(Constant, Name, Type, Op, number(variable(Name, Unit), Kind, Op, Value)) :-
    term_value(Constant, Value),
    number(Value),
    !,
    constant_unit(Constant, Unit),
    (   memberchk(Type, [int, integer]) -> Kind = int ; Kind = real ).
constant_bound(const(Value, _), Name, _, Op, text(Name, Op, Value)) :-
    memberchk(Op, [eq, neq]).

held(pos, Op, Op).
held(neg, Op, Negated) :-
    numeric_constraint_negation(c(Op, _, 0), c(Negated, _, 0)).

flipped(eq, eq).
flipped(neq, neq).
flipped(lt, gt).
flipped(gt, lt).
flipped(lte, gte).
flipped(gte, lte).

% Durations are all read in milliseconds; other units stay apart.
constant_unit(duration(_, _), time).
constant_unit(const(_, _), none).
constant_unit(number(_, Unit), Class) :-
    (   memberchk(Unit, [ms, s, m, h, d, w]) -> Class = time ; Class = Unit ).

% A disjunct whose negation is another conjunct is false.
without_refuted(Conjuncts, any(Items), Result) :- !,
    exclude(refuted(Conjuncts), Items, Kept),
    joined(any, all([]), Kept, Result).
without_refuted(_, Formula, Formula).

refuted(Conjuncts, Item) :-
    negated(Item, Negated),
    canonical(Negated, Canonical),
    memberchk(Canonical, Conjuncts).

% Some values of the conditions make every formula true.
satisfiable(Formulas, True0) :-
    forced(Formulas, True0, True, Open),
    (   Open = [First|_]
    ->  once(formula_literal(First, lit(_, Condition))),
        member(Sign, [pos, neg]),
        satisfiable(Open, [lit(Sign, Condition)|True])
    ;   true
    ),
    !.

% The two witnesses that show Condition deciding alone: it is true or false
% (Sign), the others keep values for which the decision differs between the
% two, and Holds is the decision.  A condition that no consistent values let
% decide has none.
condition_witness(Decision, Condition, Sign, Holds, Vector) :-
    assigned([lit(pos, Condition)], Decision, WhenTrue),
    assigned([lit(neg, Condition)], Decision, WhenFalse),
    once(( member(Rising-Holding-Failing,
                  [true-WhenTrue-WhenFalse, false-WhenFalse-WhenTrue]),
           negated(Failing, NotFailing),
           satisfiable([lit(pos, Condition), Holding, NotFailing], []),
           satisfiable([lit(neg, Condition), Holding, NotFailing], [])
         )),
    member(Sign, [pos, neg]),
    (   Sign == pos -> Holds = Rising ; negated_truth(Rising, Holds) ),
    forced([lit(Sign, Condition), Holding, NotFailing], [], True, Open),
    append(True, Open, Parts),
    sort(Parts, Vector).

negated_truth(true, false).
negated_truth(false, true).

% The witness settles Formula: no values consistent with it make it false.
entails(Vector, Formula) :-
    negated(Formula, Negated),
    \+ satisfiable([Negated|Vector], []).

witness_kind(Body, BodyFormula, Unless, Holds, Vector, Condition-Sign, Generator, Desc) :-
    (   Sign == pos -> Value = true ; Value = false ),
    condition_label(Condition, Label),
    (   Holds == false,
        member(Exception, Unless),
        entails(Vector, Exception)
    ->  Generator = unless_exception_override,
        override_format(Body, BodyFormula, Vector, Format)
    ;   Body = all(_), Holds == true, entails(Vector, BodyFormula)
    ->  Generator = mcdc_all_true,
        Format = 'MC/DC all-true: every conjunction clause holds (~w = ~w)'
    ;   Body = any(_), Holds == false,
        negated(BodyFormula, NoneHolds), entails(Vector, NoneHolds)
    ->  Generator = mcdc_all_false,
        Format = 'MC/DC all-false: every disjunction clause fails (~w = ~w)'
    ;   Body \= all(_), Body \= any(_), Holds == true
    ->  Generator = mcdc_condition_true,
        Format = 'Rule condition holds (~w = ~w)'
    ;   Body \= all(_), Body \= any(_)
    ->  Generator = mcdc_condition_false,
        Format = 'Rule condition fails (~w = ~w)'
    ;   Generator = mcdc_clause_flip,
        Format = 'MC/DC flip (~w = ~w): the decision turns on this condition'
    ),
    format(string(Desc), Format, [Label, Value]).

% A body the exception contradicts (not b unless b) is not said to hold.
override_format(Body, BodyFormula, Vector, Format) :-
    (   Body \== none, entails(Vector, BodyFormula)
    ->  Format = 'Exception override: the rule body holds and an unless-clause (~w = ~w) triggers'
    ;   Format = 'Exception override: an unless-clause (~w = ~w) triggers'
    ).

condition_label(atom(Namespace, Name, Args), Label) :- !,
    length(Args, Arity),
    format(atom(Label), '~w:~w/~w', [Namespace, Name, Arity]).
condition_label(compare(Op, _, _), Label) :- !,
    format(atom(Label), 'compare(~w)', [Op]).
condition_label(count(atom(Namespace, Name, Args, _, _), Op, Value), Label) :- !,
    condition_label(atom(Namespace, Name, Args), Atom),
    format(atom(Label), 'count(~w ~w ~w)', [Atom, Op, Value]).
condition_label(temporal(Relation, _, _), Label) :-
    format(atom(Label), 'temporal(~w)', [Relation]).

% An unless-clause condition the body does not mention holds its quiet value
% unless a scenario states otherwise: a scenario need not deny every
% exception.
unstated_defaults(BodyFormula, Unless, Defaults) :-
    conditions([BodyFormula], InBody),
    findall(Quiet-Condition,
            ( member(Formula, Unless),
              formula_literal(Formula, lit(Sign, Condition)),
              \+ memberchk(Condition, InBody),
              opposite(Sign, Quiet) ),
            Pairs0),
    sort(Pairs0, Pairs),
    findall(lit(Quiet, Condition),
            ( member(Quiet-Condition, Pairs),
              opposite(Quiet, Loud),
              \+ memberchk(Loud-Condition, Pairs) ),
            Defaults).

% A witness that predicate facts cannot state is not searched for.
rule_coverage(ScenIds, Predicted, Waiver, Witness, Covering, Coverage) :-
    (   rule_expressible(Witness)
    ->  Expressible = expressible,
        witness_scenarios(ScenIds, Predicted, rule_exercised(Witness), Covering)
    ;   Expressible = inexpressible,
        Covering = []
    ),
    obligation_coverage_state(Covering, Predicted, Expressible, Waiver, Coverage).

% Predicate facts state atoms only, not compare, count or temporal
% expressions.
rule_expressible(witness(Vector, Defaults)) :-
    maplist(expressible(Defaults), Vector).

expressible(Defaults, lit(Sign, Condition)) :-
    (   memberchk(lit(Sign, Condition), Defaults)
    ->  true
    ;   Condition = atom(_, _, Args),
        maplist(statable_argument, Args)
    ).
expressible(Defaults, all(Formulas)) :-
    maplist(expressible(Defaults), Formulas).
expressible(Defaults, any(Formulas)) :-
    once(( member(Formula, Formulas), expressible(Defaults, Formula) )).

statable_argument(Argument) :-
    once(rule_argument(_, Argument, _)).

% The predicate facts a scenario assumes to exercise a witness, or [] when no
% facts can state it.  A residual any(...) takes a disjunct with which the
% facts exercise the witness, a quiet default needs no fact, and a rule
% variable takes one placeholder constant, so the facts share its binding.
rule_assumptions(Witness, Assumptions) :-
    rule_assumptions(Witness, Assumptions, _).

% Search is limit when the search for facts stopped at rule_search_limit/1,
% so [] does not say that no facts exist; complete otherwise.
rule_assumptions(Witness, Assumptions, Search) :-
    (   rule_expressible(Witness)
    ->  bounded(witness_literals(Witness, Literals), Outcome)
    ;   Outcome = none
    ),
    (   Outcome == limit -> Search = limit ; Search = complete ),
    (   Outcome == found
    ->  maplist(predicate_assumption, Literals, Assumptions)
    ;   Assumptions = []
    ).

%% rule_search_limit(-Inferences)
% The most inferences one search for, or check of, a witness's facts takes.
rule_search_limit(500000).

bounded(Goal, Outcome) :-
    rule_search_limit(Limit),
    (   call_with_inference_limit(once(Goal), Limit, Result)
    ->  (   Result == inference_limit_exceeded -> Outcome = limit ; Outcome = found )
    ;   Outcome = none
    ).

witness_literals(Witness, Literals) :-
    Witness = witness(Vector, Defaults),
    exclude(by_default(Defaults), Vector, Open),
    include(by_default(Defaults), Vector, Quiet),
    search_order(Open, Agenda),
    search(Agenda, Defaults, Quiet, false, [], Chosen),
    exclude(by_default(Defaults), Chosen, Stated),
    maplist(stated_literal, Stated, Literals0),
    sort(Literals0, Literals),
    maplist(stored_fact, Literals, Facts),
    exercises(Facts, Witness, _).

% What is certain first, then what binds a variable, so that a fact which
% raises an exception shows at once and not after every other choice.
search_order(Formulas, Ordered) :-
    partition(is_literal, Formulas, Literals, Open),
    partition(mentions_variable, Open, Binding, Ground),
    append([Literals, Binding, Ground], Ordered).

mentions_variable(Formula) :-
    sub_term(Term, Formula),
    compound(Term),
    Term = var(_, _),
    !.

% Literals that make every formula of the agenda true: no condition taken both
% ways, and no stated fact that raises a quiet default whatever is chosen
% later.  Only the literal just chosen is checked, and every chosen one when
% the last variable leaves the agenda: Deferred says that such a check is due.
% A disjunction one of whose literals is already chosen asks nothing.
search([], _, _, _, Chosen, Chosen).
search([lit(Sign, Condition)|Agenda], Defaults, Quiet, Deferred, Chosen0, Chosen) :-
    expressible(Defaults, lit(Sign, Condition)),
    opposite(Sign, Other),
    \+ memberchk(lit(Other, Condition), Chosen0),
    (   memberchk(lit(Sign, Condition), Chosen0)
    ->  Chosen1 = Chosen0,
        Deferred1 = Deferred
    ;   Chosen1 = [lit(Sign, Condition)|Chosen0],
        (   mentions_variable(Agenda)
        ->  Checked = [lit(Sign, Condition)],
            Deferred1 = true
        ;   Deferred == true
        ->  Checked = Chosen1,
            Deferred1 = false
        ;   Checked = [lit(Sign, Condition)],
            Deferred1 = false
        ),
        \+ raises_default(Quiet, Defaults, Checked, Chosen1, Agenda)
    ),
    search(Agenda, Defaults, Quiet, Deferred1, Chosen1, Chosen).
search([all(Formulas)|Agenda0], Defaults, Quiet, Deferred, Chosen0, Chosen) :-
    append(Formulas, Agenda0, Agenda),
    search(Agenda, Defaults, Quiet, Deferred, Chosen0, Chosen).
search([any(Formulas)|Agenda], Defaults, Quiet, Deferred, Chosen0, Chosen) :-
    (   member(Formula, Formulas),
        memberchk(Formula, Chosen0)
    ->  search(Agenda, Defaults, Quiet, Deferred, Chosen0, Chosen)
    ;   member(Formula, Formulas),
        search([Formula|Agenda], Defaults, Quiet, Deferred, Chosen0, Chosen)
    ).

% One of the Checked facts is one a quiet default denies.  A variable of the
% default that the agenda can still bind decides nothing yet; one a chosen fact
% binds takes its placeholder; any other stands for every value.
raises_default(Quiet, Defaults, Checked, Chosen, Agenda) :-
    member(lit(Sign, atom(Namespace, Name, Args)), Quiet),
    % A fact that states the quiet value itself may satisfy the default.
    \+ states(Chosen-Agenda, Defaults, Sign, Namespace, Name),
    opposite(Sign, Other),
    member(lit(Other, atom(Namespace, Name, Stated)), Checked),
    \+ memberchk(lit(Other, atom(Namespace, Name, Stated)), Defaults),
    denied_arguments(Args, Stated, Chosen, Agenda, []),
    !.

states(Formulas, Defaults, Sign, Namespace, Name) :-
    sub_term(Term, Formulas),
    compound(Term),
    Term = lit(Sign, atom(Namespace, Name, Args)),
    \+ memberchk(lit(Sign, atom(Namespace, Name, Args)), Defaults),
    !.

denied_arguments([], [], _, _, _).
denied_arguments([var(Variable, _)|Args], [Argument|Stated], Chosen, Agenda, Bound0) :-
    !,
    \+ uses_variable(Agenda, Variable),
    stated_argument(Argument, Value),
    (   uses_variable(Chosen, Variable)
    ->  format(atom(Value), 'some_~w', [Variable]),
        Bound = Bound0
    ;   memberchk(Variable-Seen, Bound0)
    ->  Seen == Value,
        Bound = Bound0
    ;   Bound = [Variable-Value|Bound0]
    ),
    denied_arguments(Args, Stated, Chosen, Agenda, Bound).
denied_arguments([Argument|Args], [Other|Stated], Chosen, Agenda, Bound) :-
    stated_argument(Argument, Value),
    stated_argument(Other, Value),
    denied_arguments(Args, Stated, Chosen, Agenda, Bound).

uses_variable(Formulas, Variable) :-
    sub_term(Term, Formulas),
    compound(Term),
    Term = var(Name, _),
    Name == Variable,
    !.

% A literal as it reads once stored.
stored_fact(literal(Namespace, Name, Values0, Polarity),
            holds(Namespace, Name, Values, Polarity)) :-
    maplist(kb:normalize_term_atom, Values0, Values).

stated_literal(lit(Sign, atom(Namespace, Name, Args)),
               literal(Namespace, Name, Values, Polarity)) :-
    maplist(stated_argument, Args, Values),
    sign_fact(Sign, Polarity).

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
% binding of the rule's variables.  What binds variables is matched first.
rule_exercised(Witness, ScenId) :-
    findall(holds(Namespace, Name, Args, Polarity),
        (   kb_relationship(assumes, ScenId, FactId),
            kb:predicate_fact(FactId, Namespace, Name, Args, Polarity)
        ),
        Facts),
    bounded(exercises(Facts, Witness, _), found).

% Bindings is what the variables are already known to be.
exercises(Facts, witness(Vector, Defaults), Bindings) :-
    partition(by_default(Defaults), Vector, Quiet, Stated),
    append(Stated, Quiet, Ordered),
    % Formulas that share no unbound variable cannot change each other's
    % answer, so each group is settled once. Searching them together retries
    % every combination of the groups before it when one of them fails.
    independent_groups(Ordered, Bindings, Groups),
    maplist(group_holds(Facts, Defaults, Bindings), Groups).

group_holds(Facts, Defaults, Bindings, Group) :-
    once(maplist(holds_under(Facts, Defaults, Bindings), Group)).

% The formulas split by the unbound variables they link, keeping their order
% within a group and ordering the groups by their first formula.
independent_groups(Formulas, Bindings, Groups) :-
    maplist(with_unbound_names(Bindings), Formulas, Named),
    grouped_by_names(Named, Groups).

with_unbound_names(Bindings, Formula, Names-Formula) :-
    findall(Name,
            ( sub_term(Term, Formula),
              compound(Term),
              Term = var(Name, _),
              \+ bound(Name, Bindings) ),
            Names0),
    sort(Names0, Names).

grouped_by_names([], []).
grouped_by_names([Names-Formula|Rest], [[Formula|Linked]|Groups]) :-
    linked_names(Names, Rest, All),
    partition(shares_name(All), Rest, Joined, Apart),
    pairs_values(Joined, Linked),
    grouped_by_names(Apart, Groups).

% Names and every name a formula links to them, directly or through another.
linked_names(Names, Named, All) :-
    findall(Name,
            ( member(Own-_, Named),
              shares_name(Names, Own-_),
              member(Name, Own),
              \+ memberchk(Name, Names) ),
            Found0),
    sort(Found0, Found),
    (   Found == []
    ->  All = Names
    ;   append(Names, Found, Wider),
        linked_names(Wider, Named, All)
    ).

shares_name(Names, Own-_) :-
    member(Name, Own),
    memberchk(Name, Names),
    !.

by_default(Defaults, Formula) :- memberchk(Formula, Defaults).

% A formula with no variable left to bind is decided once, so alternatives are
% not searched again when a later formula fails.
holds_under(Facts, Defaults, Bindings, Formula) :-
    (   unbound_variable(Formula, Bindings)
    ->  satisfied(Formula, Facts, Defaults, Bindings)
    ;   once(satisfied(Formula, Facts, Defaults, Bindings))
    ).

unbound_variable(Formula, Bindings) :-
    sub_term(Term, Formula),
    compound(Term),
    Term = var(Name, _),
    \+ bound(Name, Bindings),
    !.

bound(Name, Bindings) :-
    nonvar(Bindings),
    Bindings = [Bound-_|Rest],
    (   Bound == Name -> true ; bound(Name, Rest) ).

satisfied(lit(Sign, Condition), Facts, Defaults, Bindings) :-
    (   stated(Sign, Condition, Facts, Bindings)
    ;   memberchk(lit(Sign, Condition), Defaults),
        opposite(Sign, Other),
        \+ stated(Other, Condition, Facts, Bindings)
    ).
satisfied(all(Formulas), Facts, Defaults, Bindings) :-
    maplist(holds_under(Facts, Defaults, Bindings), Formulas).
satisfied(any(Formulas), Facts, Defaults, Bindings) :-
    member(Formula, Formulas),
    holds_under(Facts, Defaults, Bindings, Formula).

stated(Sign, atom(Namespace, Name, Args), Facts, Bindings) :-
    maplist(rule_argument(Bindings), Args, Values),
    sign_fact(Sign, Polarity),
    member(holds(Namespace, Name, Values, Polarity), Facts).

sign_fact(pos, assert).
sign_fact(neg, deny).

% Bindings is an open list of VariableName-Value pairs.
rule_argument(Bindings, var(Name, _), Value) :-
    memberchk(Name-Value, Bindings).
rule_argument(_, const(Value, _), Value).
rule_argument(_, number(Number, _), Value) :-
    format(atom(Value), '~w', [Number]).

% ---------------------------------------------------------------------------
% Dimension 3: Feasible 2-wise cross-fact interactions (intervals.pl pruned)
% ---------------------------------------------------------------------------
%% pairwise_fact_obligations(+EntityId, +PropFacts, +ScenIds, -Obligations)
pairwise_fact_obligations(EntityId, PropFacts, ScenIds, Obligations) :-
    findall(Obl,
        (   append(_, [F1|Rest], PropFacts),
            member(F2, Rest),
            fact_representative_cases(F1, Cases1),
            fact_representative_cases(F2, Cases2),
            member(C1, Cases1),
            member(C2, Cases2),
            pair_constraints_feasible(C1, C2),
            build_pairwise_obligation(EntityId, C1, C2, ScenIds, Obl)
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

build_pairwise_obligation(EntityId, C1, C2, ScenIds, Obl) :-
    C1 = case(_, Key1, F1, Subj1-Prop1, Gen1, Con1, Pred1),
    C2 = case(_, Key2, F2, Subj2-Prop2, Gen2, Con2, Pred2),
    combine_predictions(Pred1, Pred2, Stated),
    case_dict(C1, D1),
    case_dict(C2, D2),
    grounded_assumption(F1, D1.assumption, A1),
    grounded_assumption(F2, D2.assumption, A2),
    resolved_prediction(EntityId, [A1, A2], Stated, Predicted, Unresolved),
    format(string(Desc), '2-wise: (~w.~w ~w) AND (~w.~w ~w)',
           [Subj1, Prop1, D1.constraint, Subj2, Prop2, D2.constraint]),
    format(atom(JointKey), '~w+~w', [Key1, Key2]),
    obligation_id(pairwise, JointKey, pairwise_2wise,
                  pair(Subj1-Prop1, Gen1, Con1, Subj2-Prop2, Gen2, Con2), OblId),
    % A scenario exercises the pair when it lands in both classes and expects
    % the outcome of the combination, not of each class on its own.
    with_prediction(C1, Predicted, Joint1),
    with_prediction(C2, Predicted, Joint2),
    case_covering_scenarios(ScenIds, Joint1, Cov1),
    case_covering_scenarios(ScenIds, Joint2, Cov2),
    intersection_sorted(Cov1, Cov2, Covering),
    either_waiver(F1, F2, Waiver),
    obligation_coverage_state(Covering, Predicted, expressible, Waiver, Coverage),
    Obl0 = _{
        obligationId: OblId,
        dimension: pairwise,
        claimKey: JointKey,
        factIds: [F1, F2],
        generator: pairwise_2wise,
        description: Desc,
        predicted: Predicted,
        coverage: Coverage,
        scenarios: Covering,
        assumptions: [A1, A2]
    },
    with_unresolved(Unresolved, Obl0, Obl).

% A pair that takes a waived value is waived.
either_waiver(F1, F2, Waiver) :-
    fact_case_waiver(F1, First),
    (   get_dict(approvedBy, First, _)
    ->  Waiver = First
    ;   fact_case_waiver(F2, Waiver)
    ).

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
            string_and_order_obligations_for_fact(EntityId, FactId, ScenIds, FactObls),
            member(Obl, FactObls)
        ),
        Obligations).

string_and_order_obligations_for_fact(EntityId, FactId, ScenIds, Obligations) :-
    (   kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, ValueType, Value, _Unit, _Scope, Polarity)
    ->  claim_key_of(FactId, ClaimKey),
        effective_operator(Polarity, AuthoredOp, Op),
        fact_case_waiver(FactId, Waiver),
        findall(Obl,
            (   (   string_obligation_spec(Subject, Property, Op, ValueType, Value, Dim, Gen, Desc, Pred0, SpecTerm)
                ;   order_obligation_spec(Subject, Property, Op, ValueType, Value, Dim, Gen, Desc, Pred0, SpecTerm)
                ),
                obligation_id(Dim, ClaimKey, Gen, at(Subject, Property, SpecTerm), OblId),
                Witness = value(Subject, Property, SpecTerm),
                value_assumptions(Witness, Assumptions0),
                maplist(grounded_scope(FactId), Assumptions0, Assumptions),
                resolved_prediction(EntityId, Assumptions, Pred0, Pred, Unresolved),
                witness_scenarios(ScenIds, Pred, value_exercised(Witness), Covering),
                witness_state(value_expressible(Witness), Expressible),
                obligation_coverage_state(Covering, Pred, Expressible, Waiver, Coverage),
                Obl0 = _{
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
                },
                with_unresolved(Unresolved, Obl0, Obl)
            ),
            Obligations)
    ;   Obligations = []
    ).

grounded_scope(FactId, Assumption0, Assumption) :-
    kb:fact_property_tuple(FactId, _, _, _, _, _, _, Scope, _),
    with_stated(scope, Scope, Assumption0, Assumption).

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

% One action under one set of assumed facts cannot be expected both to succeed
% and to be refused: a plan drafted from such a pair would contradict itself.
consistent_outcomes(Obligations0, Obligations) :-
    findall(Key-Outcome,
            (   member(Obligation, Obligations0),
                assumption_key(Obligation, Key),
                get_dict(predicted, Obligation, Outcome),
                Outcome \== unspecified
            ),
            Pairs0),
    sort(Pairs0, Pairs),
    findall(Key, ( member(Key-success, Pairs), memberchk(Key-rejection, Pairs) ), Split),
    maplist(unsplit(Split), Obligations0, Obligations).

assumption_key(Obligation, Key) :-
    get_dict(assumptions, Obligation, Assumptions),
    Assumptions \== [],
    maplist(assumption_pairs, Assumptions, Stated0),
    msort(Stated0, Stated),
    obligation_action(Obligation, Action),
    Key = Action-Stated.

% The action a rule obligation decides; none for any other obligation.
obligation_action(Obligation, Action) :-
    (   get_dict(factIds, Obligation, [FactId]),
        once(kb_entity(FactId, fact, Props)),
        logic_rule_from_props(Props, rule(_, _, atom(Namespace, Name, Args, _, _), _, _, _, _, _, _, _))
    ->  maplist(action_argument, Args, Stated),
        Action = action(Namespace, Name, Stated)
    ;   Action = none
    ).

action_argument(var(_, _), any) :- !.
action_argument(Argument, Value) :-
    stated_argument(Argument, Value).

assumption_pairs(Assumption, Pairs) :-
    dict_pairs(Assumption, _, Pairs).

unsplit(Split, Obligation0, Obligation) :-
    assumption_key(Obligation0, Key),
    memberchk(Key, Split),
    Obligation0.predicted \== unspecified,
    !,
    put_dict(_{predicted: unspecified, coverage: unspecified, scenarios: [],
               unresolved: "another obligation assumes the same facts and expects the opposite"},
             Obligation0, Obligation).
unsplit(_, Obligation, Obligation).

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
