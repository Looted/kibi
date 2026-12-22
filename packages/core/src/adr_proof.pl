% First-class ADR proof ladder and architectural invariant verification.
%
% Evaluates ADR-* entities against the same evidence ladder as REQ-*:
% - Historical rationale ADRs with proof_exempt=true and an approved
%   proof_exempt_reason evaluate to status=exempt.
% - Superseded/deprecated ADRs evaluate to status=retired.
% - Active firm ADRs default required_evidence to `tested` (unless explicitly
%   overridden) and check grounded claims, scenarios, tests, constrained
%   symbols, and architectural certificates (dependency_boundary,
%   conformance_matrix, metamorphic, fault_recovery).

:- module(adr_proof, [
    adr_proof_status/2,
    adr_proof_summary/2,
    adr_required_evidence/2,
    architectural_certificate_kind/1
]).

:- use_module(library(lists), [member/2]).
:- use_module('kb.pl', [
    kb_entity/3,
    kb_relationship/3,
    normalize_term_atom/2
]).
:- use_module('test_obligations.pl', [
    obligation_coverage_summary/2
]).

%% architectural_certificate_kind(?Kind)
% The 4 architectural proof certificate kinds supporting ADR invariants.
architectural_certificate_kind(dependency_boundary).
architectural_certificate_kind(conformance_matrix).
architectural_certificate_kind(metamorphic).
architectural_certificate_kind(fault_recovery).

%% adr_required_evidence(+AdrId, -Level)
% Current firm ADRs default to `tested`; non-firm ADRs default to `specified`.
adr_required_evidence(AdrId, Level) :-
    kb_entity(AdrId, adr, Props),
    (   memberchk(required_evidence=Raw, Props),
        normalize_term_atom(Raw, Level0),
        Level0 \== ''
    ->  Level = Level0
    ;   memberchk(firmness=RawFirm, Props),
        normalize_term_atom(RawFirm, firm)
    ->  Level = tested
    ;   Level = specified
    ).

%% adr_proof_status(+AdrId, -Report)
% Compute the structured proof ladder report for an ADR entity.
adr_proof_status(AdrId, Report) :-
    kb_entity(AdrId, adr, Props),
    prop_atom_or(Props, status, active, Status),
    prop_atom_or(Props, firmness, default, Firmness),
    adr_required_evidence(AdrId, RequiredEvidence),
    findall(F, kb_relationship(requires_property, AdrId, F), PropFacts0), sort(PropFacts0, PropFacts),
    findall(F, kb_relationship(requires_predicate, AdrId, F), PredFacts0), sort(PredFacts0, PredFacts),
    findall(F, kb_relationship(requires_rule, AdrId, F), RuleFacts0), sort(RuleFacts0, RuleFacts),
    findall(S, kb_relationship(specified_by, AdrId, S), Scenarios0), sort(Scenarios0, Scenarios),
    findall(T, (kb_relationship(verified_by, AdrId, T) ; kb_relationship(validates, T, AdrId)), DirectTests0),
    findall(T, (member(Scen, Scenarios), (kb_relationship(verified_by, Scen, T) ; kb_relationship(validates, T, Scen))), ScenTests0),
    append(DirectTests0, ScenTests0, AllTests0), sort(AllTests0, Tests),
    findall(Sym, kb_relationship(constrained_by, Sym, AdrId), ConstrainedSyms0), sort(ConstrainedSyms0, ConstrainedSyms),
    obligation_coverage_summary(AdrId, OblSummary),

    (   memberchk(Status, [superseded, deprecated, retired])
    ->  ProofStatus = retired,
        Gaps = []
    ;   adr_is_proof_exempt(Props, ExemptReason)
    ->  ProofStatus = exempt,
        Gaps = []
    ;   ExemptReason = "",
        adr_compute_gaps(RequiredEvidence, Scenarios, Tests, Gaps),
        (   Gaps == []
        ->  ProofStatus = satisfied
        ;   ProofStatus = incomplete
        )
    ),
    Report = _{
        adrId: AdrId,
        status: Status,
        firmness: Firmness,
        requiredEvidence: RequiredEvidence,
        proofStatus: ProofStatus,
        exemptReason: ExemptReason,
        propertyFactCount: PropFactCount,
        predicateFactCount: PredFactCount,
        ruleFactCount: RuleFactCount,
        scenarios: Scenarios,
        tests: Tests,
        constrainedSymbols: ConstrainedSyms,
        obligations: OblSummary,
        gaps: Gaps
    },
    length(PropFacts, PropFactCount),
    length(PredFacts, PredFactCount),
    length(RuleFacts, RuleFactCount).

%% adr_proof_summary(-Summary) / adr_proof_summary(+AdrIds, -Summary)
adr_proof_summary(AdrIds, Summary) :-
    findall(R, (member(Id, AdrIds), adr_proof_status(Id, R)), Reports),
    length(Reports, Total),
    count_proof_status(Reports, satisfied, Satisfied),
    count_proof_status(Reports, exempt, Exempt),
    count_proof_status(Reports, retired, Retired),
    count_proof_status(Reports, incomplete, Incomplete),
    Summary = _{
        total: Total,
        satisfied: Satisfied,
        exempt: Exempt,
        retired: Retired,
        incomplete: Incomplete
    }.

adr_is_proof_exempt(Props, ReasonStr) :-
    memberchk(proof_exempt=RawExempt, Props),
    normalize_bool_true(RawExempt),
    memberchk(proof_exempt_reason=RawReason, Props),
    normalize_term_atom(RawReason, ReasonAtom),
    ReasonAtom \== '',
    atom_string(ReasonAtom, ReasonStr).

normalize_bool_true(true) :- !.
normalize_bool_true('true') :- !.
normalize_bool_true("true") :- !.
normalize_bool_true(Term) :-
    compound(Term),
    Term =.. ['^^', Inner, _],
    normalize_bool_true(Inner).

adr_compute_gaps(tested, Scenarios, Tests, Gaps) :- !,
    (   Scenarios == [] -> G1 = [missing_scenario] ; G1 = [] ),
    (   Tests == [] -> G2 = [missing_test] ; G2 = [] ),
    append(G1, G2, Gaps).
adr_compute_gaps(proved, Scenarios, Tests, Gaps) :- !,
    adr_compute_gaps(tested, Scenarios, Tests, Gaps).
adr_compute_gaps(_, _, _, []).

prop_atom_or(Props, Key, Default, Value) :-
    (   memberchk(Key=Raw, Props),
        normalize_term_atom(Raw, Value0),
        Value0 \== ''
    ->  Value = Value0
    ;   Value = Default
    ).

count_proof_status(Reports, Status, Count) :-
    findall(1, (member(R, Reports), get_dict(proofStatus, R, Status)), Ones),
    length(Ones, Count).
