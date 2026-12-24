% Evidence ladder for architecture decision records.
%
% An ADR that states an invariant is graded from the same records a
% requirement is: its linked scenarios, their proof receipts and the claim
% certificates those receipts carry (requirement_proof:receipt_ladder/4).
% A link alone earns nothing.
% - A retired or superseded ADR reports proofStatus retired.
% - proof_exempt=true with a non-empty proof_exempt_reason reports exempt.
% - Otherwise the ADR is satisfied when its evidence level reaches its floor:
%   required_evidence, else tested for a firm ADR, else unverified.

:- module(adr_proof, [
    adr_proof_status/2,
    adr_proof_status/3,
    adr_proof_summary/2,
    adr_required_evidence/2
]).

:- use_module(library(lists), [member/2]).
:- use_module('kb.pl', [
    kb_entity/3,
    kb_relationship/3,
    normalize_term_atom/2
]).
:- use_module('requirement_proof.pl', [
    requirement_proof_context/1,
    receipt_ladder/4,
    required_evidence_level/3,
    evidence_level_reaches/2,
    effective_firmness/2,
    proof_exempt/2
]).
:- use_module('test_obligations.pl', [
    obligation_coverage_summary/2
]).

%% adr_required_evidence(+AdrId, -Level)
% The weakest evidence level the ADR accepts.
adr_required_evidence(AdrId, Level) :-
    once(kb_entity(AdrId, adr, Props)),
    adr_floor(Props, Level, _).

% A requirement's floor also rises to tested when a person approved it; an
% ADR's follows its required_evidence or its firmness only.
adr_floor(Props, Level, Source) :-
    required_evidence_level(Props, Level0, Source0),
    (   Source0 == approval
    ->  Level = unverified,
        Source = firmness
    ;   Level = Level0,
        Source = Source0
    ).

%% adr_proof_status(+AdrId, -Report)
% Without a proof context no code snapshot is known, so no receipt counts.
adr_proof_status(AdrId, Report) :-
    requirement_proof_context(Context),
    adr_proof_status(AdrId, Context, Report).

%% adr_proof_status(+AdrId, +Context, -Report)
% Context is built by requirement_proof_context/4 or /6.
adr_proof_status(AdrId, Context, Report) :-
    once(kb_entity(AdrId, adr, Props)),
    prop_atom_or(Props, status, active, Status),
    effective_firmness(Props, Firmness),
    adr_floor(Props, Required, Source),
    once(receipt_ladder(AdrId, Props, Context, Ladder)),
    related(requires_property, AdrId, PropertyFacts),
    related(requires_predicate, AdrId, PredicateFacts),
    related(requires_rule, AdrId, RuleFacts),
    findall(T,
        (   kb_relationship(verified_by, AdrId, T)
        ;   kb_relationship(validates, T, AdrId)
        ),
        Direct0),
    sort(Direct0, DirectTests),
    findall(Sym, kb_relationship(constrained_by, Sym, AdrId), Symbols0),
    sort(Symbols0, ConstrainedSymbols),
    obligation_coverage_summary(AdrId, Obligations),
    proof_outcome(AdrId, Status, Props, Required, Ladder, ProofStatus, ExemptReason, Gaps),
    length(PropertyFacts, PropertyCount),
    length(PredicateFacts, PredicateCount),
    length(RuleFacts, RuleCount),
    Report = Ladder.put(_{
        adrId: AdrId,
        status: Status,
        firmness: Firmness,
        requiredEvidence: Required,
        requiredEvidenceSource: Source,
        proofStatus: ProofStatus,
        exemptReason: ExemptReason,
        propertyFactCount: PropertyCount,
        predicateFactCount: PredicateCount,
        ruleFactCount: RuleCount,
        directTests: DirectTests,
        constrainedSymbols: ConstrainedSymbols,
        obligations: Obligations,
        gaps: Gaps
    }).

related(Relation, AdrId, Targets) :-
    findall(T, kb_relationship(Relation, AdrId, T), Targets0),
    sort(Targets0, Targets).

proof_outcome(AdrId, Status, _Props, _Required, _Ladder, retired, "", []) :-
    (   memberchk(Status, [superseded, deprecated, retired, rejected, archived, removed, deleted])
    ;   kb_relationship(supersedes, _, AdrId)
    ),
    !.
proof_outcome(_AdrId, _Status, Props, _Required, _Ladder, exempt, Reason, []) :-
    proof_exempt(Props, Atom),
    !,
    atom_string(Atom, Reason).
proof_outcome(_AdrId, _Status, _Props, Required, Ladder, ProofStatus, "", Gaps) :-
    (   evidence_level_reaches(Ladder.evidenceLevel, Required)
    ->  ProofStatus = satisfied,
        Gaps = []
    ;   ProofStatus = incomplete,
        (   Required == proved, Ladder.gaps == []
        ->  Gaps = [unproved_claims]
        ;   Gaps = Ladder.gaps
        )
    ).

%% adr_proof_summary(+AdrIds, -Summary)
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
