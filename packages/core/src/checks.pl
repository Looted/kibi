% Module: checks
% Aggregated validation checks that return all violations in bulk
% This module provides predicates that compute all violations for a given
% validation rule in a single Prolog call, avoiding expensive round-trips.

:- module(checks, [
    check_all/1,                    % Returns all violations as a dict
    check_all_json/1,               % Returns all violations as JSON string
    check_all_json_file/2,          % Writes all violations as JSON to a file
    check_selected_json/2,           % Returns only selected rule violations as JSON
    check_selected_json_file/2,      % Writes selected rule violations as JSON to a file
    check_all_json_transport/4,      % File transport with an answer fallback
    check_selected_json_transport/4, % Same, for selected rules
    with_kb_schema_version/2,       % Runs a check goal at the KB's manifest schemaVersion
    check_must_priority_coverage/1, % Returns list of must-priority violations
    check_symbol_coverage/1,        % Returns list of uncovered symbols
    check_changed_symbol_coverage/2, % symbol-coverage restricted to a staged change set
    check_symbol_traceability/2,    % Returns list of symbols lacking requirement traceability (ReqAdr option)
    check_proof_contract_symbols/1, % Returns unresolved or unexpected required_proofs symbol issues
    check_no_dangling_refs/1,       % Returns list of dangling ref violations
    check_no_cycles/1,              % Returns list of cycle violations
    check_required_fields/1,        % Returns list of missing required field violations
    check_deprecated_adrs/1,        % Returns list of deprecated ADR violations
    check_superseded_requirement_open/1,
    check_symbol_owner_superseded/1,
    check_adr_unlinked/1,
    check_adr_proposed/1,
    check_scenario_feasibility/1,
    check_scenario_feasibility_unknown/1,
    check_scenario_outcome_mismatch/1,
    negative_scenario_witness/3,
    opposing_assumption/2,
    check_exception_claim_keys/1,
    check_numeric_string_values/1,
    check_rule_key_arguments_missing/1,
    infeasible_scenario/5,
    scenario_feasibility_outcome/2,
    check_domain_contradictions/1,  % Returns list of contradiction violations
    check_domain_contradictions_and_witnesses/2,
    check_domain_contradiction_witnesses/1,
    what_if_contradiction_witnesses/2,
    drafted_scenario_verdict/3,
    what_if_contradiction_witnesses_json/2,
    what_if_analysis/2,
    what_if_analysis_json/2,
    check_strict_fact_shape/1,      % Returns list of malformed strict fact violations
    check_strict_req_fact_pairing/1,% Returns list of malformed strict req/fact pairing violations
    check_strict_readiness/1,       % Returns list of strict readiness audit violations
    check_predicate_verifiability/1,% Returns list of unverifiable predicate-lane requirement links
    check_logic_coverage/1,         % Returns list of incomplete declared logical claim manifests
    check_rule_safety/1,
    check_rule_verifiability/1,
    check_semantic_completeness/1,
    check_req_status_vocabulary/1,
    check_retired_reason_missing/1,
    check_retired_owner_only/1,
    check_entity_id_style/1,
    check_domain_redundancy/1,
    check_domain_implication/1,
    check_subject_key_identity/1,
    check_subject_key_shape/1,
    check_subject_namespace_split/1,
    check_property_key_restates_claim/1,
    check_ontology_quality/1,
    check_kb_consistency/1,
    check_kb_consistency_unresolved/1,
    violation_id_text/2             % Extract text from entity ID term (exported for testing)
]).

% Source contains non-ASCII text; do not depend on the host locale.
:- encoding(utf8).

:- use_module(library(assoc), [assoc_to_keys/2, empty_assoc/1, get_assoc/3, ord_list_to_assoc/2, put_assoc/4]).
:- use_module(library(http/json)).
:- use_module(library(http/json_convert)).
:- use_module(library(pairs), [group_pairs_by_key/2]).
:- use_module('kb.pl').
:- use_module('intervals.pl', [numeric_constraints_satisfiable/1, numeric_constraints_satisfiable/2]).
:- use_module('../schema/entities.pl', [entity_type/1, required_property/2]).
:- use_module('../schema/relationships.pl', [relationship_type/1]).
:- use_module('semantic_quality.pl', [
    logical_ground_signature/2,
    check_entity_id_style/1,
    check_domain_redundancy/1,
    check_domain_implication/1,
    check_subject_key_identity/1,
    check_subject_key_shape/1,
    check_subject_namespace_split/1,
    check_property_key_restates_claim/1,
    check_ontology_quality/1
]).
:- use_module('logic_ir.pl', [logic_rule_safety/2, logic_rule_from_props/2, logic_rule_render/2, logic_rule_conflict/3, logic_rule_conflict_witness/4, logic_rules_stratified/1, logic_rule_missing_keys/4, functional_predicate_declarations/1, logic_rule_property_form/2]).
% GENERATED registry facts; single source is schema/rule-registry.json.
:- use_module('rule_registry.pl', [known_rule/1]).
:- use_module('kb_consistency.pl', [check_kb_consistency/1, check_kb_consistency_unresolved/1]).
:- use_module('domain_subjects.pl', [
    check_claim_subject_missing/1,
    check_claim_subject_undefined/1,
    check_grounded_subject_undefined/1
]).
:- reexport('domain_subjects.pl', [check_related_requirement_unmodeled/1]).

:- thread_local kb_schema_version_override/1.

% Required fields for all entities
required_fields([id, title, status, created_at, updated_at, source]).

% Relationship types to check for dangling references
all_relationship_types([
    depends_on, verified_by, validates, specified_by,
    constrains, requires_property, requires_predicate, requires_rule, supersedes, restates, relates_to,
    assumes, exempts
]).

%% check_all(-ViolationsDict)
% Returns a dict with all violations grouped by rule type.
% Each value is a list of violation terms: violation(Rule, EntityId, Description, Suggestion, Source)
% For symbol-traceability, uses RequireAdr=false as default.
check_all(ViolationsDict) :-
    check_all_with_options(ViolationsDict, false).

%% aggregated_check(?Key, ?Rule, ?Check)
% Every aggregated check: its key in the violations dict, its rule name and
% the predicate that computes its violations (called with -Violations;
% symbol-traceability also takes the RequireAdr option).  check_all/1,
% check_all_with_options/2 and check_selected/2 all read this one table, so
% the full and the selected runs cover the same rules.
aggregated_check(must_priority_coverage, 'must-priority-coverage', check_must_priority_coverage).
aggregated_check(symbol_coverage, 'symbol-coverage', check_symbol_coverage).
aggregated_check(symbol_traceability, 'symbol-traceability', check_symbol_traceability).
aggregated_check(no_dangling_refs, 'no-dangling-refs', check_no_dangling_refs).
aggregated_check(no_cycles, 'no-cycles', check_no_cycles).
aggregated_check(required_fields, 'required-fields', check_required_fields).
aggregated_check(deprecated_adr_no_successor, 'deprecated-adr-no-successor', check_deprecated_adrs).
aggregated_check(superseded_requirement_open, 'superseded-requirement-open', check_superseded_requirement_open).
aggregated_check(symbol_owner_superseded, 'symbol-owner-superseded', check_symbol_owner_superseded).
aggregated_check(adr_unlinked, 'adr-unlinked', check_adr_unlinked).
aggregated_check(adr_proposed, 'adr-proposed', check_adr_proposed).
aggregated_check(scenario_feasibility, 'scenario-feasibility', check_scenario_feasibility).
aggregated_check(scenario_feasibility_unknown, 'scenario-feasibility-unknown', check_scenario_feasibility_unknown).
aggregated_check(scenario_outcome_mismatch, 'scenario-outcome-mismatch', check_scenario_outcome_mismatch).
aggregated_check(exception_claim_keys, 'exception-claim-keys', check_exception_claim_keys).
aggregated_check(numeric_string_value, 'numeric-string-value', check_numeric_string_values).
aggregated_check(domain_contradictions, 'domain-contradictions', check_domain_contradictions).
aggregated_check(rule_key_arguments_missing, 'rule-key-arguments-missing', check_rule_key_arguments_missing).
aggregated_check(strict_fact_shape, 'strict-fact-shape', check_strict_fact_shape).
aggregated_check(strict_req_fact_pairing, 'strict-req-fact-pairing', check_strict_req_fact_pairing).
aggregated_check(strict_readiness, 'strict-readiness', check_strict_readiness).
aggregated_check(predicate_verifiability, 'predicate-verifiability', check_predicate_verifiability).
aggregated_check(logic_coverage, 'logic-coverage', check_logic_coverage).
aggregated_check(rule_safety, 'rule-safety', check_rule_safety).
aggregated_check(rule_verifiability, 'rule-verifiability', check_rule_verifiability).
aggregated_check(semantic_completeness, 'semantic-completeness', check_semantic_completeness).
aggregated_check(related_requirement_unmodeled, 'related-requirement-unmodeled', check_related_requirement_unmodeled_for_schema).
aggregated_check(claim_subject_missing, 'claim-subject-missing', check_claim_subject_missing_for_schema).
aggregated_check(claim_subject_undefined, 'claim-subject-undefined', check_claim_subject_undefined_for_schema).
aggregated_check(req_status_vocabulary, 'req-status-vocabulary', check_req_status_vocabulary).
aggregated_check(retired_reason_missing, 'retired-reason-missing', check_retired_reason_missing).
aggregated_check(retired_owner_only, 'retired-owner-only', check_retired_owner_only).
aggregated_check(proof_contract_symbols, 'proof-contract-symbols', check_proof_contract_symbols).
aggregated_check(entity_id_style, 'entity-id-style', check_entity_id_style).
aggregated_check(domain_redundancy, 'domain-redundancy', check_domain_redundancy).
aggregated_check(domain_implication, 'domain-implication', check_domain_implication).
aggregated_check(subject_key_identity, 'subject-key-identity', check_subject_key_identity).
aggregated_check(subject_key_shape, 'subject-key-shape', check_subject_key_shape).
aggregated_check(subject_namespace_split, 'subject-namespace-split', check_subject_namespace_split).
aggregated_check(property_key_restates_claim, 'property-key-restates-claim', check_property_key_restates_claim).
aggregated_check(ontology_quality, 'ontology-quality', check_ontology_quality).
aggregated_check(kb_consistency, 'kb-consistency', check_kb_consistency).
aggregated_check(kb_consistency_unresolved, 'kb-consistency-unresolved', check_kb_consistency_unresolved).

%% run_aggregated_check(+RequireAdr, +Key-Check, -Key-Violations)
% Check none is a rule check_selected/2 leaves out.
run_aggregated_check(_, Key-Check, Key-[]) :-
    Check == none,
    !.
run_aggregated_check(RequireAdr, Key-check_symbol_traceability, Key-Violations) :-
    !,
    check_symbol_traceability(RequireAdr, Violations).
run_aggregated_check(_, Key-Check, Key-Violations) :-
    call(Check, Violations).

%% with_kb_schema_version(+Version, :Goal)
% Run Goal once with the KB's manifest schemaVersion set to Version, so the
% rules a schema upgrade introduced judge only a store that took the upgrade:
% upgrading the CLI alone must never turn `kibi check` red.  Without a
% version (an engine caller that names none) every rule runs at the latest
% schema.
:- meta_predicate with_kb_schema_version(+, 0).
with_kb_schema_version(Version, Goal) :-
    setup_call_cleanup(
        asserta(kb_schema_version_override(Version)),
        once(Goal),
        retractall(kb_schema_version_override(_))
    ).

%% kb_schema_at_least(+Minimum)
kb_schema_at_least(Minimum) :-
    (   kb_schema_version_override(Version)
    ->  Version >= Minimum
    ;   true
    ).

% Schema 16 introduced the subject anchors of unmodeled claims.
check_claim_subject_missing_for_schema(Violations) :-
    (   kb_schema_at_least(16)
    ->  check_claim_subject_missing(Violations)
    ;   Violations = []
    ).

% Schema 24 also reads the subjects of the facts a requirement grounds on.
check_claim_subject_undefined_for_schema(Violations) :-
    (   kb_schema_at_least(16)
    ->  check_claim_subject_undefined(Named)
    ;   Named = []
    ),
    (   kb_schema_at_least(24)
    ->  check_grounded_subject_undefined(Grounded)
    ;   Grounded = []
    ),
    append(Named, Grounded, Violations0),
    sort(Violations0, Violations).

% Schema 18 blocks every stored pair with an unmodeled rule claim; a store
% that did not take that upgrade keeps the earlier rule.
check_related_requirement_unmodeled_for_schema(Violations) :-
    (   kb_schema_at_least(18)
    ->  check_related_requirement_unmodeled(Violations)
    ;   check_related_requirement_unmodeled_before_schema_18(Violations)
    ).

%% check_related_requirement_unmodeled_before_schema_18(-Violations)
% related-requirement-unmodeled as it reads a store below schema 18.
% domain-contradictions compares grounded facts only. A current requirement
% whose proposition ledger still carries `missing` entries contributes no
% facts, so when it relates_to a current requirement that is modeled (strict
% subject/property facts or ground predicate facts) its claims are never
% compared with that requirement. The relates_to edge says the author knew
% the two overlap, so the gap is blocking: model the missing propositions
% against the same subject keys or predicates, or supersede the older
% requirement.
check_related_requirement_unmodeled_before_schema_18(Violations) :-
    findall(Violation, legacy_related_requirement_unmodeled_violation(Violation), Raw),
    sort(Raw, Violations).

legacy_related_requirement_unmodeled_violation(violation(
    'related-requirement-unmodeled',
    ReqId,
    Description,
    Suggestion,
    Source
)) :-
    kb:current_req(ReqId),
    requirement_missing_proposition_count(ReqId, MissingCount),
    MissingCount > 0,
    legacy_related_current_requirement(ReqId, OtherId),
    modeled_requirement_summary(OtherId, Summary),
    format(
        string(Description),
        "Requirement ~w leaves ~w proposition(s) unmodeled (status missing) while it relates_to ~w, which models ~w; domain-contradictions compares grounded facts only, so these claims are never checked against ~w",
        [ReqId, MissingCount, OtherId, Summary, OtherId]
    ),
    format(
        string(Suggestion),
        "Model the missing propositions of ~w against ~w (a subject fact via constrains and property_value facts via requires_property on the same subject_key, or ground predicate facts via requires_predicate), or record that ~w supersedes ~w if it replaces that requirement",
        [ReqId, Summary, ReqId, OtherId]
    ),
    violation_source(ReqId, req, Source).

requirement_missing_proposition_count(ReqId, Count) :-
    kb_entity(ReqId, req, Props),
    memberchk(semantic_inventory=RawInventory, Props),
    inventory_entries(RawInventory, Entries),
    aggregate_all(
        count,
        ( member(Entry, Entries), inventory_entry_status(Entry, missing) ),
        Count
    ).

legacy_related_current_requirement(ReqId, OtherId) :-
    (   kb_relationship(relates_to, ReqId, OtherId)
    ;   kb_relationship(relates_to, OtherId, ReqId)
    ),
    OtherId \== ReqId,
    kb:current_req(OtherId).

%% modeled_requirement_summary(+ReqId, -Summary)
% Comma-separated list of the subject.property keys the requirement constrains
% through contradiction-ready strict facts and the canonical keys of the ground
% predicate facts it requires. Fails when the requirement models nothing.
modeled_requirement_summary(ReqId, Summary) :-
    setof(Key, modeled_requirement_key(ReqId, Key), Keys),
    atomic_list_concat(Keys, ', ', Summary).

modeled_requirement_key(ReqId, Key) :-
    kb:effective_req_property_fact(
        ReqId, SubjectKey, _FactId, PropertyKey,
        _Operator, _ValueType, _Value, _Unit, _Scope, _Polarity, _ValidFrom, _ValidTo
    ),
    normalize_term_atom(SubjectKey, SubjectAtom),
    normalize_term_atom(PropertyKey, PropertyAtom),
    format(atom(Key), "~w.~w", [SubjectAtom, PropertyAtom]).
modeled_requirement_key(ReqId, Key) :-
    kb_relationship(requires_predicate, ReqId, FactId),
    kb_entity(FactId, fact, Props),
    predicate_verifiability_fact_kind(Props, predicate),
    (   memberchk(canonical_key=RawKey, Props)
    ->  normalize_term_atom(RawKey, Key)
    ;   memberchk(predicate_name=RawName, Props),
        normalize_term_atom(RawName, Key)
    ).

%% check_must_priority_coverage(-Violations)
% Finds all must-priority requirements lacking scenario and/or test coverage.
% Returns list of violation/5 terms.
check_must_priority_coverage(Violations) :-
    findall(
        Violation,
        coverage_gap_violation(Violation),
        Violations
    ).

coverage_gap_violation(violation(
    'must-priority-coverage',
    ReqId,
    Description,
    Suggestion,
    Source
)) :-
    coverage_gap(ReqId, Reason),
    coverage_gap_desc(Reason, Description),
    coverage_gap_suggestion(Reason, Suggestion),
    violation_source(ReqId, req, Source).

coverage_gap_desc(missing_test, "Must-priority requirement lacks test coverage").
coverage_gap_desc(missing_scenario, "Must-priority requirement lacks scenario coverage").
coverage_gap_desc(missing_scenario_and_test, "Must-priority requirement lacks scenario and test coverage").

coverage_gap_suggestion(missing_test, "Create test that validates this requirement").
coverage_gap_suggestion(missing_scenario, "Create scenario that specifies this requirement").
coverage_gap_suggestion(missing_scenario_and_test, "Create scenario that specifies and test that validates this requirement").

%% check_symbol_coverage(-Violations)
% Finds all production symbols lacking qualifying production coverage.
check_symbol_coverage(Violations) :-
    findall(SymbolId, symbol_no_req_coverage(SymbolId, _), SymbolIds0),
    sort(SymbolIds0, SymbolIds),
    maplist(symbol_coverage_violation, SymbolIds, Violations).

%% check_changed_symbol_coverage(+ExtraSymbols, -Violations)
% The symbol-coverage rule for the staged gate: the same violations
% check_symbol_coverage/1 reports, restricted to the changed symbols
% (kb:changed_symbol/1 overlay facts plus ExtraSymbols).
check_changed_symbol_coverage(ExtraSymbols, Violations) :-
    findall(SymbolId,
            changed_symbol_no_req_coverage(ExtraSymbols, SymbolId),
            SymbolIds0),
    sort(SymbolIds0, SymbolIds),
    maplist(symbol_coverage_violation, SymbolIds, Violations).

symbol_coverage_violation(SymbolId, violation(
    'symbol-coverage',
    SymbolId,
    Description,
    Suggestion,
    Source
)) :-
    symbol_coverage_message(SymbolId, Description, Suggestion),
    violation_source(SymbolId, symbol, Source).

%% symbol_coverage_message(+SymbolId, -Description, -Suggestion)
% A symbol with no covered_by gets the generic advice. A symbol that already
% has covered_by is missing a different link: none of its tests verifies a
% requirement, so the message names the tests, the requirement the symbol
% implements and the relationship that would connect them.
symbol_coverage_message(SymbolId, Description, Suggestion) :-
    findall(Test, kb_relationship(covered_by, SymbolId, Test), Tests0),
    sort(Tests0, Tests),
    Tests = [Test|_],
    !,
    findall(Req,
            ( kb_relationship(implements, SymbolId, Req),
              kb_entity(Req, req, _)
            ),
            Reqs0),
    sort(Reqs0, Reqs),
    coverage_id_list(Tests, TestList),
    coverage_id_text(SymbolId, Symbol),
    (   Reqs = [Req|_]
    ->  coverage_id_list(Reqs, ReqList),
        (   Tests = [_]
        ->  format(string(Description),
                   "Production symbol lacks qualifying requirement coverage: ~w is covered_by ~w, but ~w does not verify ~w, which ~w implements.",
                   [Symbol, TestList, TestList, ReqList, Symbol])
        ;   format(string(Description),
                   "Production symbol lacks qualifying requirement coverage: ~w is covered_by ~w, but none of them verifies ~w, which ~w implements.",
                   [Symbol, TestList, ReqList, Symbol])
        ),
        covered_symbol_link_suggestion(Req, Test, Suggestion)
    ;   format(string(Description),
               "Production symbol lacks qualifying requirement coverage: ~w is covered_by ~w, but ~w implements no requirement and none of its tests verifies one.",
               [Symbol, TestList, Symbol]),
        coverage_id_text(Test, TestText),
        format(string(Suggestion),
               "Add implements(~w, REQ-...) for the requirement this symbol owns, then connect ~w to it: verified_by(SCEN-..., ~w) through the requirement's scenario, or verified_by(REQ-..., ~w) when the requirement has no scenario.",
               [Symbol, TestText, TestText, TestText])
    ).
symbol_coverage_message(_SymbolId,
    "Production symbol lacks qualifying requirement coverage.",
    "Add 'covered_by: TEST-<area>-<behavior>' for production coverage. If the requirement has specified_by a scenario, use verified_by(scenario,test) or validates(test,scenario). Direct verified_by(req,test) does not count when a scenario exists.").

%% covered_symbol_link_suggestion(+Req, +Test, -Suggestion)
% The one relationship that would let Test cover Req, following the same
% paths test_covers_requirement/2 accepts.
covered_symbol_link_suggestion(Req, Test, Suggestion) :-
    coverage_id_text(Req, ReqText),
    coverage_id_text(Test, TestText),
    findall(Scenario, kb_relationship(specified_by, Req, Scenario), Scenarios0),
    sort(Scenarios0, Scenarios),
    (   ( Scenarios == [],
          ( kb_relationship(verified_by, Req, Test)
          ; kb_relationship(validates, Test, Req)
          )
        ; member(Scenario, Scenarios),
          scenario_verified_by_test(Scenario, Test)
        )
    ->  format(string(Suggestion),
               "~w is linked to ~w, but its verification_scope or verification_perspective does not match what ~w requires; set those test fields to the required values.",
               [TestText, ReqText, ReqText])
    ;   Scenarios = [Scenario|_]
    ->  coverage_id_text(Scenario, ScenarioText),
        coverage_id_list(Scenarios, ScenarioList),
        (   ( kb_relationship(verified_by, Req, Test)
            ; kb_relationship(validates, Test, Req)
            )
        ->  Direct = " Direct verified_by(req,test) does not count while the requirement has a scenario."
        ;   Direct = ""
        ),
        format(string(Suggestion),
               "Add verified_by(~w, ~w) (~w is specified_by ~w), or validates(~w, ~w).~w",
               [ScenarioText, TestText, ReqText, ScenarioList, TestText, ScenarioText, Direct])
    ;   format(string(Suggestion),
               "Add verified_by(~w, ~w) (~w has no scenario, so the direct link counts), or specify it with a scenario that ~w verifies.",
               [ReqText, TestText, ReqText, TestText])
    ).

coverage_id_text(Id, Text) :-
    normalize_term_atom(Id, Text).

coverage_id_list(Ids, Text) :-
    maplist(coverage_id_text, Ids, Texts),
    atomic_list_concat(Texts, ', ', Text).

%% check_symbol_traceability(+RequireAdr, -Violations)
% Finds all symbols lacking direct requirement ownership:
% - Every symbol must have at least one direct implements ownership path,
%   except a linkless record whose symbol_role is structural, type-shape,
%   config or module (kb:linkless_non_behavioral_symbol/1)
% - If RequireAdr=true, the symbol must also have at least one 'constrained_by' relationship to an ADR
check_symbol_traceability(RequireAdr, Violations) :-
    findall(
        Violation,
        symbol_traceability_violation(RequireAdr, Violation),
        Violations0
    ),
    sort(Violations0, Violations).

symbol_traceability_violation(_RequireAdr, violation(
    'symbol-traceability',
    SymbolId,
    "Symbol mixes executable_for test identity with production implements or covered_by.",
    "Split the symbol: keep executable_for on the test-code symbol and use a separate production symbol for implements/covered_by.",
    Source
)) :-
    kb_entity(SymbolId, symbol, _),
    mixed_role_symbol(SymbolId),
    violation_source(SymbolId, symbol, Source).

symbol_traceability_violation(RequireAdr, violation(
    'symbol-traceability',
    SymbolId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(SymbolId, symbol, _),
    % Check if symbol has direct requirement ownership. A linkless record of
    % non-behavioral code (structural, type-shape, config or module role)
    % records a declaration without claiming ownership, so it owes none.
    (   (   symbol_owns_requirement(SymbolId, ReqId),
            kb_entity(ReqId, req, _)
        ;   linkless_non_behavioral_symbol(SymbolId)
        )
    ->  HasReq = true
    ;   HasReq = false
    ),
    % Check if symbol has constrained_by to ADR (only if required)
    (   RequireAdr == true,
        \+ symbol_constrained_by_adr(SymbolId)
    ->  HasAdr = false
    ;   HasAdr = true
    ),
    \+ executable_test_symbol(SymbolId),
    symbol_traceability_gap(HasReq, HasAdr, Description, Suggestion),
    violation_source(SymbolId, symbol, Source).

symbol_constrained_by_adr(SymbolId) :-
    kb_relationship(constrained_by, SymbolId, AdrId),
    kb_entity(AdrId, adr, _).

% What a symbol misses, by whether it has a requirement owner and (when the
% ADR constraint is required) an ADR; a symbol with both has no gap.
symbol_traceability_gap(false, false,
    "Symbol has no direct requirement ownership and no ADR constraint.",
    "Add a direct 'implements: REQ-<area>-<behavior>' link for ownership, use 'covered_by' only for production coverage, use 'executable_for' only for executable test code, and add 'constrained_by: ADR-<decision>' in symbols.yaml.").
symbol_traceability_gap(false, true,
    "Symbol has no direct requirement ownership.",
    "Add a direct 'implements: REQ-<area>-<behavior>' link for ownership. Use 'covered_by' for production coverage and 'executable_for' for executable test code identity.").
symbol_traceability_gap(true, false,
    "Symbol has no ADR constraint.",
    "Add 'constrained_by: ADR-<decision>' in symbols.yaml.").

%% check_proof_contract_symbols(-Violations)
% Advisory integrity for proof_contract.required_proofs and optional
% proof_bindings.source_file. Kibi does not infer TEST names from filenames.
check_proof_contract_symbols(Violations) :-
    findall(Violation, proof_contract_symbol_violation(Violation), Violations0),
    sort(Violations0, Violations).

proof_contract_symbol_violation(violation(
    'proof-contract-symbols',
    TestId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(TestId, test, Props),
    memberchk(proof_contract=RawContract, Props),
    parse_json_object(RawContract, Contract),
    required_proof_symbol_id(Contract, SymbolId),
    \+ kb_entity(SymbolId, symbol, _),
    format(string(Description), "proof_contract.required_proofs names unresolved symbol ~w", [SymbolId]),
    Suggestion = "Point required_proofs.symbol_id at an existing symbol entity; Kibi does not infer TEST names from source filenames.",
    violation_source(TestId, test, Source).

proof_contract_symbol_violation(violation(
    'proof-contract-symbols',
    TestId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(TestId, test, Props),
    memberchk(proof_contract=RawContract, Props),
    parse_json_object(RawContract, Contract),
    required_proof_symbol_id(Contract, SymbolId),
    kb_entity(SymbolId, symbol, SymbolProps),
    memberchk(symbol_role=RawRole, SymbolProps),
    normalize_term_atom(RawRole, 'type-shape'),
    format(string(Description), "proof_contract.required_proofs names type-shape symbol ~w; required proofs must not target structural contracts", [SymbolId]),
    Suggestion = "Required proofs identify executable proof symbols. Use a production or executable-test symbol, not a type-shape contract.",
    violation_source(TestId, test, Source).

proof_contract_symbol_violation(violation(
    'proof-contract-symbols',
    TestId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(TestId, test, Props),
    memberchk(proof_bindings=RawBindings, Props),
    parse_json_list(RawBindings, Bindings),
    member(Binding, Bindings),
    is_dict(Binding),
    (get_dict(source_file, Binding, RawBindingSource) ; get_dict(sourceFile, Binding, RawBindingSource)),
    normalize_term_atom(RawBindingSource, BindingSource),
    BindingSource \= '',
    (get_dict(symbol_id, Binding, RawSymbolId) ; get_dict(symbolId, Binding, RawSymbolId)),
    normalize_term_atom(RawSymbolId, SymbolId),
    kb_entity(SymbolId, symbol, SymbolProps),
    (   memberchk(sourceFile=RawSymbolSource, SymbolProps)
    ->  normalize_term_atom(RawSymbolSource, SymbolSource)
    ;   SymbolSource = ''
    ),
    SymbolSource \= BindingSource,
    format(string(Description), "proof_bindings.source_file for ~w is ~w but the symbol sourceFile is ~w", [SymbolId, BindingSource, SymbolSource]),
    Suggestion = "Align proof_bindings.source_file with the symbol's sourceFile, or omit source_file. Kibi does not infer TEST names from filenames.",
    violation_source(TestId, test, Source).

required_proof_symbol_id(Contract, SymbolId) :-
    get_dict(required_proofs, Contract, Raw),
    parse_json_list(Raw, Entries),
    member(Entry, Entries),
    (   is_dict(Entry),
        (get_dict(symbol_id, Entry, RawId) ; get_dict(symbolId, Entry, RawId))
    ;   is_list(Entry),
        memberchk(symbol_id=RawId, Entry)
    ),
    normalize_term_atom(RawId, SymbolId),
    SymbolId \= ''.

parse_json_object(^^(Value, _), Dict) :-
    !,
    parse_json_object(Value, Dict).
parse_json_object(literal(type(_, Value)), Dict) :-
    !,
    parse_json_object(Value, Dict).
parse_json_object(literal(Value), Dict) :-
    !,
    parse_json_object(Value, Dict).
parse_json_object(Dict, Dict) :-
    is_dict(Dict),
    !.
parse_json_object(Raw, Dict) :-
    (atom(Raw) ; string(Raw)),
    json_text_term(Raw, Dict),
    is_dict(Dict).

parse_json_list(Raw, Entries) :-
    is_list(Raw),
    !,
    Entries = Raw.
parse_json_list(^^(Value, _), Entries) :-
    !,
    parse_json_list(Value, Entries).
parse_json_list(Raw, Entries) :-
    (atom(Raw) ; string(Raw)),
    json_text_term(Raw, Entries),
    is_list(Entries).

% The same JSON text (a rule body, a claim inventory, a receipt history) is
% parsed by several rules and by every requirement that links the fact, so
% the parsed term is kept by its text.  Parsing is a pure function of the
% text, so the memo never goes stale; it is bounded so a long-lived engine
% cannot grow it without limit.
:- dynamic json_text_memo/2.
:- dynamic json_text_memo_size/1.

% mutalog-disable-next-line literal: the bound is a tuning value; any size gives the same answers
json_text_memo_limit(16384).

json_text_term(Raw, Term) :-
    atom_string(Text, Raw),
    (   json_text_memo(Text, Stored)
    ->  Stored = parsed(Term)
    ;   (   catch(atom_json_dict(Text, Parsed, [value_string_as(string)]), _, fail)
        ->  Stored = parsed(Parsed)
        ;   Stored = invalid
        ),
        json_text_remember(Text, Stored),
        Stored = parsed(Term)
    ).

% Engine reads run on several threads: the size counter and the eviction
% change together, so one thread at a time updates them.
json_text_remember(Text, Stored) :-
    with_mutex(kibi_json_text_memo, json_text_remember_(Text, Stored)).

json_text_remember_(Text, Stored) :-
    (   json_text_memo_size(Size)
    ->  true
    ;   Size = 0
    ),
    json_text_memo_limit(Limit),
    (   Size >= Limit
    ->  retractall(json_text_memo(_, _)),
        retractall(json_text_memo_size(_)),
        Next = 1
    ;   retractall(json_text_memo_size(_)),
        Next is Size + 1
    ),
    assertz(json_text_memo(Text, Stored)),
    assertz(json_text_memo_size(Next)).

%% check_no_dangling_refs(-Violations)
% Finds all relationships referencing non-existent entities.
check_no_dangling_refs(Violations) :-
    all_relationship_types(Types),
    check_dangling_refs_for_types(Types, [], Violations).

check_dangling_refs_for_types([], Acc, Acc).
check_dangling_refs_for_types([Type|Rest], Acc, Violations) :-
    findall(
        Violation,
        dangling_ref_violation(Type, Violation),
        TypeViolations
    ),
    append(Acc, TypeViolations, NewAcc),
    check_dangling_refs_for_types(Rest, NewAcc, Violations).

dangling_ref_violation(Type, violation(
    'no-dangling-refs',
    FromId,
    Description,
    "Remove relationship or create missing entity",
    ""
)) :-
    kb_relationship(Type, FromId, _ToId),
    \+ kb_entity(FromId, _, _),  % From doesn't exist
    format(string(Description), "Relationship references non-existent entity: ~w", [FromId]).

dangling_ref_violation(Type, violation(
    'no-dangling-refs',
    ToId,
    Description,
    "Remove relationship or create missing entity",
    ""
)) :-
    kb_relationship(Type, FromId, ToId),
    kb_entity(FromId, _, _),  % From exists
    \+ kb_entity(ToId, _, _),   % To doesn't exist
    format(string(Description), "Relationship references non-existent entity: ~w", [ToId]).

%% check_no_cycles(-Violations)
% Finds circular dependencies in the depends_on graph.
check_no_cycles(Violations) :-
    % Build adjacency list from depends_on relationships
    findall(From-To, kb_relationship(depends_on, From, To), EdgePairs0),
    sort(EdgePairs0, Edges),
    cycle_start_nodes(Edges, Starts),

    % Find at most one representative cycle per start node.
    findall(
        Cycle,
        (   member(Start, Starts),
            once(find_cycle_from_start(Edges, Start, Cycle))
        ),
        Cycles
    ),

    % Convert cycles to violations (only report first occurrence of each cycle)
    cycles_to_violations(Cycles, [], Violations).

cycle_start_nodes(Edges, Starts) :-
    findall(Start, member(Start-_, Edges), Starts0),
    sort(Starts0, Starts).

find_cycle_from_start(Edges, Start, [Start, Start]) :-
    memberchk(Start-Start, Edges),
    !.
find_cycle_from_start(Edges, Start, Cycle) :-
    dfs_cycle(Edges, Start, Start, [Start], Cycle).

dfs_cycle(Edges, Start, Current, Path, Cycle) :-
    member(Current-Next, Edges),
    (   Next = Start
    ->  length(Path, Len),
        Len > 1,
        reverse([Start|Path], Cycle)
    ;   \+ memberchk(Next, Path),
        dfs_cycle(Edges, Start, Next, [Next|Path], Cycle)
    ).

cycles_to_violations([], _, []).
cycles_to_violations([Cycle|Rest], Seen, [Violation|Violations]) :-
    normalize_cycle(Cycle, Normalized),
    \+ memberchk(Normalized, Seen),
    !,
    cycle_to_violation(Cycle, Violation),
    cycles_to_violations(Rest, [Normalized|Seen], Violations).
cycles_to_violations([_|Rest], Seen, Violations) :-
    cycles_to_violations(Rest, Seen, Violations).

normalize_cycle(Cycle, Normalized) :-
    sort(Cycle, Normalized).

cycle_to_violation(Cycle, violation(
    'no-cycles',
    FirstId,
    Description,
    "Break cycle by removing one of the depends_on relationships",
    Source
)) :-
    Cycle = [FirstId|_],
    
    % Build cycle description with source names
    findall(
        Name,
        (   member(Id, Cycle),
            (   kb_entity(Id, _, Props),
                memberchk(source=SourcePath0, Props)
            ->  % normalize_term_atom/2 keeps the last path segment
                normalize_term_atom(SourcePath0, Name)
            ;   Name = Id
            )
        ),
        Names
    ),
    
    % Join with arrows
    atomic_list_concat(Names, ' → ', NamesStr),
    format(string(Description), "Circular dependency detected: ~w", [NamesStr]),
    
    % Get source of first entity
    (   kb_entity(FirstId, _, Props),
        memberchk(source=Source0, Props)
    ->  normalize_term_atom(Source0, Source)
    ;   Source = ""
    ).

%% check_required_fields(-Violations)
% Finds all entities missing required fields.
check_required_fields(Violations) :-
    required_fields(Required),
    findall(
        Violation,
        missing_required_field(Required, Violation),
        Violations
    ).

missing_required_field(Required, violation(
    'required-fields',
    EntityId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(EntityId, _Type, Props),
    member(Field, Required),
    (   memberchk(source=Source, Props)
    ->  true
    ;   Source = ""
    ),
    \+ memberchk(Field=_, Props),

    format(string(Description), "Missing required field: ~w", [Field]),
    format(string(Suggestion), "Add ~w to entity definition", [Field]).

%% check_deprecated_adrs(-Violations)
% Finds all deprecated ADRs without successors.
check_deprecated_adrs(Violations) :-
    findall(
        Violation,
        deprecated_adr_violation(Violation),
        Violations
    ).

deprecated_adr_violation(violation(
    'deprecated-adr-no-successor',
    AdrId,
    Description,
    Suggestion,
    Source
)) :-
    deprecated_no_successor(AdrId),
    
    Description = "Superseded/deprecated ADR has no successor — add a supersedes link from the replacement ADR",
    
    format(string(Suggestion), "Create a new ADR and add: links: [{type: supersedes, target: ~w}]", [AdrId]),
    
    (   kb_entity(AdrId, adr, Props),
        memberchk(source=Source, Props)
    ->  true
    ;   Source = ""
    ).

%% ------------------------------------------------------------------
%% Lifecycle: superseded requirements, retired owners, ADR drift
%% ------------------------------------------------------------------

%% check_superseded_requirement_open(-Violations)
% A requirement that another requirement supersedes is retired, so it must
% carry the terminal status `closed`; an open superseded requirement reads as
% current to every agent that finds it.  Supersession must also be acyclic:
% when requirements supersede each other, directly or through a chain, none of
% them is current and no status edit can decide which one should be.  Each
% such cycle is reported once, naming every member, and its members are not
% reported again as open.  `no-cycles` only follows depends_on, so cycles are
% reported here.
check_superseded_requirement_open(Violations) :-
    requirement_supersession_edges(Edges),
    supersession_cycles(Edges, Cycles),
    append(Cycles, CycleMembers0),
    sort(CycleMembers0, CycleMembers),
    findall(To, member(_-To, Edges), Targets0),
    sort(Targets0, Targets),
    findall(
        Violation,
        superseded_open_violation(Edges, Targets, CycleMembers, Violation),
        OpenViolations
    ),
    maplist(supersession_cycle_violation(Edges), Cycles, CycleViolations),
    append(OpenViolations, CycleViolations, Violations0),
    sort(Violations0, Violations).

%% requirement_supersession_edges(-Edges)
% Sorted From-To pairs of supersedes edges whose target is a requirement.
requirement_supersession_edges(Edges) :-
    findall(
        From-To,
        (   kb_relationship(supersedes, From, To),
            kb_entity(To, req, _)
        ),
        Edges0
    ),
    sort(Edges0, Edges).

%% supersession_cycles(+Edges, -Cycles)
% Every set of requirements that reach each other through supersedes edges
% (a strongly connected component with a cycle), as sorted member lists.
% Computed in O((V + E) log V) via Tarjan's strongly connected components.
supersession_cycles(Edges, Cycles) :-
    sort(Edges, SortedEdges),
    supersession_adj_assoc(SortedEdges, AdjAssoc),
    findall(From, member(From-_, SortedEdges), Starts0),
    sort(Starts0, Starts),
    empty_assoc(Empty),
    % mutalog-disable-next-line literal: Tarjan compares discovery indices only relative to each other
    InitialIdx = 0,
    tarjan_roots(Starts, AdjAssoc, tarjan(InitialIdx, Empty, Empty, [], Empty, []), tarjan(_, _, _, [], _, RawCycles)),
    sort(RawCycles, Cycles).

supersession_adj_assoc(SortedEdges, AdjAssoc) :-
    group_pairs_by_key(SortedEdges, Grouped),
    ord_list_to_assoc(Grouped, AdjAssoc).

supersession_adj_lookup(AdjAssoc, Node, Next) :-
    (   get_assoc(Node, AdjAssoc, Next)
    ->  true
    ;   Next = []
    ).

tarjan_roots([], _, State, State).
tarjan_roots([Node|Rest], AdjAssoc, State0, State) :-
    State0 = tarjan(_, IndexAssoc, _, _, _, _),
    % mutalog-disable-next-line goal_fail: already-visited roots have no unvisited or on-stack reachable vertices; skipping them avoids O(V+E) re-scans
    (   get_assoc(Node, IndexAssoc, _)
    ->  State1 = State0
    ;   tarjan_visit(Node, AdjAssoc, State0, State1)
    ),
    tarjan_roots(Rest, AdjAssoc, State1, State).

tarjan_visit(V, AdjAssoc, tarjan(Idx, IndexA0, LowA0, Stack0, OnStackA0, Cycles0), State) :-
    % mutalog-disable-next-line literal: any positive step preserves Tarjan discovery-order monotonicity
    Idx1 is Idx + 1,
    put_assoc(V, IndexA0, Idx, IndexA1),
    put_assoc(V, LowA0, Idx, LowA1),
    put_assoc(V, OnStackA0, true, OnStackA1),
    supersession_adj_lookup(AdjAssoc, V, Neighbors),
    tarjan_neighbors(Neighbors, V, AdjAssoc, tarjan(Idx1, IndexA1, LowA1, [V|Stack0], OnStackA1, Cycles0), State2),
    State2 = tarjan(Idx2, IndexA2, LowA2, Stack2, OnStackA2, Cycles2),
    get_assoc(V, IndexA2, IndexV),
    get_assoc(V, LowA2, LowV),
    (   LowV =:= IndexV
    ->  tarjan_pop_scc(Stack2, V, OnStackA2, Component0, Stack3, OnStackA3),
        (   tarjan_component_has_cycle(Component0, AdjAssoc)
        ->  sort(Component0, Component),
            Cycles3 = [Component|Cycles2]
        ;   Cycles3 = Cycles2
        ),
        State = tarjan(Idx2, IndexA2, LowA2, Stack3, OnStackA3, Cycles3)
    ;   State = State2
    ).

tarjan_neighbors([], _, _, State, State).
tarjan_neighbors([W|Rest], V, AdjAssoc, State0, State) :-
    State0 = tarjan(_, IndexA0, LowA0, _, OnStackA0, _),
    (   \+ get_assoc(W, IndexA0, _)
    ->  tarjan_visit(W, AdjAssoc, State0, State1),
        State1 = tarjan(Idx1, IndexA1, LowA1, Stack1, OnStackA1, Cycles1),
        get_assoc(V, LowA1, LowV0),
        get_assoc(W, LowA1, LowW),
        LowV1 is min(LowV0, LowW),
        put_assoc(V, LowA1, LowV1, LowA2),
        State2 = tarjan(Idx1, IndexA1, LowA2, Stack1, OnStackA1, Cycles1)
    ;   get_assoc(W, OnStackA0, true)
    ->  State0 = tarjan(Idx0, _, _, Stack0, _, Cycles0),
        get_assoc(V, LowA0, LowV0),
        get_assoc(W, IndexA0, IndexW),
        LowV1 is min(LowV0, IndexW),
        put_assoc(V, LowA0, LowV1, LowA1),
        State2 = tarjan(Idx0, IndexA0, LowA1, Stack0, OnStackA0, Cycles0)
    ;   State2 = State0
    ),
    tarjan_neighbors(Rest, V, AdjAssoc, State2, State).

tarjan_pop_scc([Top|Rest], V, OnStack0, [Top|Members], StackOut, OnStackOut) :-
    put_assoc(Top, OnStack0, false, OnStack1),
    (   Top == V
    ->  Members = [],
        StackOut = Rest,
        OnStackOut = OnStack1
    ;   tarjan_pop_scc(Rest, V, OnStack1, Members, StackOut, OnStackOut)
    ).

tarjan_component_has_cycle(Component, AdjAssoc) :-
    (   Component = [_, _|_]
    ->  true
    ;   Component = [Single],
        supersession_adj_lookup(AdjAssoc, Single, SelfNext),
        ord_memberchk(Single, SelfNext)
    ).

%% supersession_reachable(+Edges, +Start, -Reach)
% Ordered set of nodes reachable from Start in one or more steps.
supersession_reachable(Edges, Start, Reach) :-
    sort(Edges, SortedEdges),
    supersession_adj_assoc(SortedEdges, AdjAssoc),
    supersession_adj_lookup(AdjAssoc, Start, Initial),
    empty_assoc(Seen0),
    supersession_dfs(Initial, AdjAssoc, Seen0, Seen),
    assoc_to_keys(Seen, Reach).

supersession_dfs([], _, Seen, Seen).
supersession_dfs([Node|Stack], AdjAssoc, Seen0, Seen) :-
    (   get_assoc(Node, Seen0, true)
    ->  supersession_dfs(Stack, AdjAssoc, Seen0, Seen)
    ;   put_assoc(Node, Seen0, true, Seen1),
        supersession_adj_lookup(AdjAssoc, Node, Next),
        supersession_push_all(Next, Stack, Stack1),
        supersession_dfs(Stack1, AdjAssoc, Seen1, Seen)
    ).

supersession_push_all([], Stack, Stack).
supersession_push_all([H|T], Stack, [H|Rest]) :-
    supersession_push_all(T, Stack, Rest).

superseded_open_violation(Edges, Targets, CycleMembers, violation(
    'superseded-requirement-open',
    ReqId,
    Description,
    Suggestion,
    Source,
    _{supersededBy: Successors, status: Status}
)) :-
    member(ReqId, Targets),
    kb_entity(ReqId, req, Props),
    findall(From, member(From-ReqId, Edges), Successors0),
    sort(Successors0, Successors),
    requirement_status_atom(Props, Status),
    Status \== closed,
    not_in_supersession_cycle(ReqId, CycleMembers),
    atomic_list_concat(Successors, ', ', SuccessorText),
    format(string(Description),
        "Requirement ~w is superseded by ~w but its status is ~w; a superseded requirement must be closed",
        [ReqId, SuccessorText, Status]),
    format(string(Suggestion),
        "Set status: closed on ~w (kibi migrate does this with its close_superseded_requirements action). If ~w still states current intent, remove the supersedes link instead",
        [ReqId, ReqId]),
    violation_source(ReqId, req, Source).

not_in_supersession_cycle(ReqId, CycleMembers) :-
    \+ ord_memberchk(ReqId, CycleMembers).

requirement_status_atom(Props, Status) :-
    (   memberchk(status=Raw, Props)
    ->  normalize_term_atom(Raw, Status)
    ;   Status = missing
    ).

supersession_cycle_violation(Edges, Members, violation(
    'superseded-requirement-open',
    FirstId,
    Description,
    "Decide which requirement states current intent: delete the supersedes link that points at it (kb_delete the relationship), then close the requirements it replaces",
    Source,
    _{cycle: Members, edges: EdgeList}
)) :-
    Members = [FirstId|_],
    findall(
        [From, To],
        (   member(From-To, Edges),
            ord_memberchk(From, Members),
            ord_memberchk(To, Members)
        ),
        EdgeList
    ),
    findall(
        Text,
        (   member([From, To], EdgeList),
            format(atom(Text), "~w supersedes ~w", [From, To])
        ),
        EdgeTexts
    ),
    atomic_list_concat(EdgeTexts, '; ', EdgeText),
    atomic_list_concat(Members, ', ', MemberText),
    format(string(Description),
        "Supersession cycle: ~w (~w), so none of these requirements is current and none can be closed automatically",
        [MemberText, EdgeText]),
    violation_source(FirstId, req, Source).

%% requirement_sets(-ReqIds, -Retired)
% Ordered sets of every requirement id and of the retired ones: superseded by
% another requirement, deprecated, or retired.  `closed` means done, not retired: code
% that implements a closed requirement still has a current owner.
requirement_sets(ReqIds, Retired) :-
    findall(
        ReqId-Status,
        (   kb_entity(ReqId, req, Props),
            requirement_status_atom(Props, Status)
        ),
        Pairs
    ),
    findall(ReqId, member(ReqId-_, Pairs), ReqIds0),
    sort(ReqIds0, ReqIds),
    findall(To, kb_relationship(supersedes, _, To), Superseded),
    findall(ReqId,
        (   member(ReqId-Status, Pairs),
            memberchk(Status, [deprecated, retired])
        ),
        Deprecated),
    append(Superseded, Deprecated, Retired0),
    sort(Retired0, Retired1),
    ord_intersection(Retired1, ReqIds, Retired).

%% check_symbol_owner_superseded(-Violations)
% Advisory: a symbol whose every `implements` target is superseded,
% deprecated or retired has no current owner, so its behavior is governed by retired intent.  The
% first symbol_owner_review_limit/1 symbols (by id) are listed, then one
% summary finding counts the rest, so a large KB yields a bounded queue.
symbol_owner_review_limit(25).

check_symbol_owner_superseded(Violations) :-
    requirement_sets(ReqIds, Retired),
    findall(
        SymbolId-Owners,
        symbol_with_retired_owners(ReqIds, Retired, SymbolId, Owners),
        Pairs0
    ),
    sort(Pairs0, Pairs),
    length(Pairs, Total),
    symbol_owner_review_limit(Limit),
    (   Total > Limit
    ->  length(Listed, Limit),
        append(Listed, _, Pairs),
        Remaining is Total - Limit,
        format(string(SummaryText),
            "~w more symbol(s) implement only superseded, deprecated or retired requirements; the list above stops at ~w",
            [Remaining, Limit]),
        Summary = [violation(
            'symbol-owner-superseded',
            workspace,
            SummaryText,
            "Relink the listed symbols first; the next kb_check lists the following ones",
            "",
            _{total: Total, listed: Limit}
        )]
    ;   Listed = Pairs,
        Summary = []
    ),
    maplist(symbol_owner_superseded_violation, Listed, Findings),
    append(Findings, Summary, Violations).

symbol_with_retired_owners(ReqIds, Retired, SymbolId, Owners) :-
    findall(Id-ReqId, kb_relationship(implements, Id, ReqId), Edges0),
    sort(Edges0, Edges),
    group_pairs_by_key(Edges, Groups),
    member(SymbolId-Targets, Groups),
    ord_intersection(Targets, ReqIds, Owners),
    Owners \== [],
    ord_subtract(Owners, Retired, []),
    kb_entity(SymbolId, symbol, SymbolProps),
    live_symbol(SymbolProps).

live_symbol(Props) :-
    requirement_status_atom(Props, Status),
    \+ memberchk(Status, [deprecated, removed]).

symbol_owner_superseded_violation(SymbolId-Owners, violation(
    'symbol-owner-superseded',
    SymbolId,
    Description,
    Suggestion,
    Source,
    _{owners: Owners, replacements: Replacements}
)) :-
    findall(
        NewId,
        (   member(ReqId, Owners),
            kb_relationship(supersedes, NewId, ReqId)
        ),
        Replacements0
    ),
    sort(Replacements0, Replacements),
    (   kb_entity(SymbolId, symbol, Props),
        memberchk(title=RawTitle, Props)
    ->  violation_text(RawTitle, Title)
    ;   Title = SymbolId
    ),
    atomic_list_concat(Owners, ', ', OwnerText),
    format(string(Description),
        "Symbol ~w (~w) implements only superseded, deprecated or retired requirements (~w), so no current requirement owns it",
        [Title, SymbolId, OwnerText]),
    (   Replacements == []
    ->  Suggestion = "Link the symbol to the current requirement that governs it (implements), or remove the symbol if its behavior is gone"
    ;   atomic_list_concat(Replacements, ', ', ReplacementText),
        format(string(Suggestion),
            "Link the symbol to the requirement that replaced its owner (implements ~w) if it still implements that behavior, or remove the symbol if its behavior is gone",
            [ReplacementText])
    ),
    violation_source(SymbolId, symbol, Source).

%% check_adr_unlinked(-Violations)
% Advisory: an accepted ADR that no requirement or other ADR is linked with
% (relates_to, supersedes or any other typed edge, in either direction)
% explains nothing an agent can reach from the requirements it governs.
% Symbol constrained_by links do not count: they say where a decision
% applies, not which intent it serves.
check_adr_unlinked(Violations) :-
    findall(Violation, adr_unlinked_violation(Violation), Violations0),
    sort(Violations0, Violations).

adr_unlinked_violation(violation(
    'adr-unlinked',
    AdrId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(AdrId, adr, Props),
    requirement_status_atom(Props, accepted),
    adr_without_knowledge_links(AdrId),
    format(string(Description),
        "Accepted ADR ~w is not linked to any requirement or ADR, so nothing that governs behavior points at this decision",
        [AdrId]),
    format(string(Suggestion),
        "Link ~w to the requirements it explains (relates_to), supersede it with the ADR that replaced it, or deprecate it if the decision no longer applies",
        [AdrId]),
    violation_source(AdrId, adr, Source).

adr_without_knowledge_links(AdrId) :-
    \+ adr_knowledge_link(AdrId).

adr_knowledge_link(AdrId) :-
    relationship_type(Type),
    (   kb_relationship(Type, AdrId, Other)
    ;   kb_relationship(Type, Other, AdrId)
    ),
    Other \== AdrId,
    (   kb_entity(Other, req, _)
    ;   kb_entity(Other, adr, _)
    ),
    !.

%% check_adr_proposed(-Violations)
% Informational: an ADR still `proposed` (and not superseded) is a decision
% nobody accepted or withdrew; agents cannot tell whether it governs.
check_adr_proposed(Violations) :-
    findall(Violation, adr_proposed_violation(Violation), Violations0),
    sort(Violations0, Violations).

adr_proposed_violation(violation(
    'adr-proposed',
    AdrId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(AdrId, adr, Props),
    requirement_status_atom(Props, proposed),
    adr_not_superseded(AdrId),
    format(string(Description),
        "ADR ~w is still proposed: the decision was never accepted or withdrawn",
        [AdrId]),
    format(string(Suggestion),
        "Ask the decision owner to accept ~w (status: accepted) or withdraw it (status: deprecated, or supersede it with the ADR that was adopted)",
        [AdrId]),
    violation_source(AdrId, adr, Source).

adr_not_superseded(AdrId) :-
    \+ kb_relationship(supersedes, _, AdrId).

%% check_scenario_feasibility(-Violations)
% A scenario that expects success and whose assumptions cannot hold together
% with what current requirements require can never pass.  Each witness names
% the scenario, the requirements, the assumed facts and the requirement facts
% of one irreducible conflict: one assumption against one requirement
% constraint (pairwise), several assumptions that are compatible on their own
% but leave no admissible value once the requirement constraints are added
% (joint, e.g. q >= 5 and q != 5 against q =< 5), or assumptions that satisfy
% every condition of a rule forbidding the scenario's action.  Requirement
% constraints come from typed property facts and from typed rules alike
% (scenario_feasibility_analysis/2 reads both in one constraint form).  An
% approved exception (a current requirement that `exempts` the base
% requirement, is `specified_by` the scenario and carries a non-empty
% `approved_by`) waives the base requirement's constraints for that scenario
% without editing it; with `exempts_claims` it waives only the constraints
% grounded by the listed claims.  An exception without approval does not
% exempt; the violation says so.  Scenarios that expect rejection or error are
% not checked.  A success scenario whose feasibility cannot be decided is
% reported by scenario-feasibility-unknown instead: absence of a witness is
% not proof that the scenario is feasible.
check_scenario_feasibility(Violations) :-
    findall(
        Violation,
        scenario_feasibility_violation(Violation),
        Unsorted
    ),
    sort(Unsorted, Violations).

scenario_feasibility_violation(violation(
    'scenario-feasibility',
    ScenarioId,
    Description,
    Suggestion,
    Source
)) :-
    infeasible_scenario(ScenarioId, ReqIds, AssumedFacts, ReqFacts, Reason),
    atomic_list_concat(AssumedFacts, ', ', AssumedText),
    atomic_list_concat(ReqIds, ', ', ReqText),
    atomic_list_concat(ReqFacts, ', ', ReqFactText),
    format(string(Description0),
        "Scenario expects success but assumes ~w, which current requirement ~w forbids via ~w: ~w",
        [AssumedText, ReqText, ReqFactText, Reason]),
    findall(ExceptionId,
        (   member(ReqId, ReqIds),
            unapproved_scenario_exception(ScenarioId, ReqId, ExceptionId)
        ),
        Unapproved0),
    sort(Unapproved0, Unapproved),
    findall(ExceptionId,
        (   member(ReqId, ReqIds),
            narrow_scenario_exception(ScenarioId, ReqId, ReqFacts, ExceptionId)
        ),
        Narrow0),
    sort(Narrow0, Narrow),
    (   Unapproved \== []
    ->  atomic_list_concat(Unapproved, ', ', UnapprovedText),
        format(string(Description),
            "~w. An exception exists (~w exempts ~w) but is not approved",
            [Description0, UnapprovedText, ReqText]),
        format(string(Suggestion),
            "Have a human approve ~w by setting approved_by (and optionally approval_ref), or set expects: rejection on ~w, or correct the assumption",
            [UnapprovedText, ScenarioId])
    ;   Narrow \== []
    ->  atomic_list_concat(Narrow, ', ', NarrowText),
        format(string(Description),
            "~w. Approved exception ~w waives only the claims listed in its exempts_claims, and ~w is not grounded by one of them",
            [Description0, NarrowText, ReqFactText]),
        format(string(Suggestion),
            "Add the claim_key of ~w to exempts_claims on ~w if a human approves waiving that clause too, set expects: rejection on ~w, or correct the assumption",
            [ReqFactText, NarrowText, ScenarioId])
    ;   Description = Description0,
        format(string(Suggestion),
            "Set expects: rejection on ~w, correct the assumption, or record a human-approved exception requirement (approved_by set) that exempts ~w and is specified_by ~w",
            [ScenarioId, ReqText, ScenarioId])
    ),
    (   kb_entity(ScenarioId, scenario, Props),
        memberchk(source=Source, Props)
    ->  true
    ;   Source = ""
    ).

%% infeasible_scenario(?ScenarioId, -ReqIds, -AssumedFacts, -ReqFacts, -Reason)
% One blocking witness for a success scenario: sorted lists of current,
% non-exempted requirements, the scenario's assumed facts and the requirement
% facts (property values or rules) whose constraints admit no common value.
% The witness is irreducible: dropping any listed fact leaves a satisfiable
% set.  The blocking rule, the proof ladder and what-if analysis all read this
% predicate, so pairwise, joint and rule-lane infeasibility block alike.
infeasible_scenario(ScenarioId, ReqIds, AssumedFacts, ReqFacts, Reason) :-
    success_scenario(ScenarioId),
    scenario_feasibility_analysis(ScenarioId, analysis(Witnesses, _, _, _)),
    member(infeasibility(ReqIds, AssumedFacts, ReqFacts, Reason), Witnesses).

success_scenario(ScenarioId) :-
    % mutalog-disable-next-line goal_true: a bound id has the same one answer either way; the branch only spares a scan of every scenario
    (   var(ScenarioId)
    ->  findall(Id, scenario_expects(Id, success), Ids0),
        sort(Ids0, Ids),
        member(ScenarioId, Ids)
    ;   scenario_expects(ScenarioId, success)
    ).

scenario_expects(ScenarioId, Outcome) :-
    kb_entity(ScenarioId, scenario, Props),
    memberchk(expects=Raw, Props),
    kb:normalize_term_atom(Raw, Outcome).

%% constraint_exempt(+ScenarioId, +ReqId, +FactId)
% An approved, current exception requirement exempts ReqId, specifies the
% scenario and covers the requirement constraint grounded by FactId: every
% constraint when the exception lists no exempts_claims, otherwise only those
% whose fact carries one of the listed claim keys.
constraint_exempt(ScenarioId, ReqId, FactId) :-
    scenario_exception(ScenarioId, ReqId, ExceptionId),
    exception_approved(ExceptionId),
    exception_covers(ExceptionId, FactId),
    !.

exception_covers(ExceptionId, FactId) :-
    (   exception_claim_keys(ExceptionId, ClaimKeys)
    ->  fact_claim_key(FactId, ClaimKey),
        memberchk(ClaimKey, ClaimKeys)
    ;   true
    ).

%% exception_claim_keys(+ExceptionId, -ClaimKeys)
% The non-empty exempts_claims list of an exception requirement.
exception_claim_keys(ExceptionId, ClaimKeys) :-
    kb_entity(ExceptionId, req, Props),
    memberchk(exempts_claims=Raw, Props),
    kb:normalize_term_atom_list(Raw, ClaimKeys),
    ClaimKeys \== [].

fact_claim_key(FactId, ClaimKey) :-
    kb_entity(FactId, fact, Props),
    memberchk(claim_key=Raw, Props),
    kb:normalize_term_atom(Raw, ClaimKey).

scenario_exception(ScenarioId, ReqId, ExceptionId) :-
    kb_relationship(exempts, ExceptionId, ReqId),
    kb:current_req(ExceptionId),
    kb_relationship(specified_by, ExceptionId, ScenarioId).

unapproved_scenario_exception(ScenarioId, ReqId, ExceptionId) :-
    scenario_exception(ScenarioId, ReqId, ExceptionId),
    \+ exception_approved(ExceptionId).

% An approved exception that lists exempts_claims but covers none of the
% witness's requirement facts of ReqId.
narrow_scenario_exception(ScenarioId, ReqId, ReqFacts, ExceptionId) :-
    scenario_exception(ScenarioId, ReqId, ExceptionId),
    exception_approved(ExceptionId),
    once((
        member(FactId, ReqFacts),
        \+ exception_covers(ExceptionId, FactId)
    )).

%% exception_approved(+ExceptionId)
% An exception counts only once a human approved it: approved_by names them.
exception_approved(ExceptionId) :-
    kb_entity(ExceptionId, req, Props),
    memberchk(approved_by=Raw, Props),
    evidence_text(Raw, Text),
    normalize_space(string(Trimmed), Text),
    Trimmed \== "".

evidence_text(Raw, Text) :-
    kb:unwrap_rdf_value(Raw, Value),
    (   string(Value) -> Text = Value
    ;   atom(Value) -> atom_string(Value, Text)
    ;   term_string(Value, Text)
    ).

%% scenario_feasibility_outcome(?ScenarioId, -Outcome)
% The analysis result for a scenario that expects success:
%   infeasible(witness(ReqIds, AssumedFacts, ReqFacts, Reason))
%                            the assumptions cannot hold with the constraints
%                            of current, non-exempted requirements (blocking)
%   unknown(no_assumptions)  the scenario assumes nothing, so nothing can be
%                            checked
%   unknown(contradictory_assumptions(FactIds))
%                            the assumptions cannot hold together on their
%                            own, whatever the requirements say
%   unknown(unmatched_assumption(FactIds))
%                            some assumption is not a property value whose
%                            subject and property a current requirement
%                            governing the scenario constrains
%   unknown(incomparable_assumption(FactIds))
%                            some assumption is constrained, but its type,
%                            unit or operator cannot be compared with the
%                            other constraints on that property
%   unknown(conflicting_requirements(ReqIds))
%                            the governing requirements cannot hold together
%                            on that property, so the scenario's own
%                            feasibility cannot be judged (the requirement
%                            contradiction checks report the conflict)
%   unknown(undecided_rule(RuleFactIds))
%                            a rule governing the scenario reads an assumed
%                            property, but the assumptions neither satisfy
%                            nor refute its conditions, or the rule uses
%                            constructs this check cannot decide
%   unknown(undetermined_validity(FactIds))
%                            the scenario would conflict only with
%                            constraints whose validity window may or may
%                            not cover the scenario's time (unspecified, or
%                            partly overlapping)
%   feasible_by_exception    the assumptions conflict only with constraints
%                            an approved exception waives
%   not_applicable(disjoint_scope(FactIds))
%   not_applicable(outside_validity(FactIds))
%                            no current requirement governs any assumption:
%                            the requirements that constrain the assumed
%                            properties are scoped elsewhere or are not in
%                            force at the scenario's time
%   feasible                 every assumption was compared with every
%                            governing constraint and the conjunction of all
%                            of them is satisfiable
% Only infeasible blocks; unknown is a non-blocking quality diagnostic.
scenario_feasibility_outcome(ScenarioId, Outcome) :-
    success_scenario(ScenarioId),
    scenario_feasibility_analysis(ScenarioId, Analysis),
    % Decide the outcome before matching it, so asking for unknown(_) never
    % skips past an infeasible verdict.
    analysis_outcome(Analysis, Outcome0),
    Outcome = Outcome0.

analysis_outcome(analysis(Witnesses, Unknowns, ByException, NotApplicable), Outcome) :-
    (   Witnesses = [infeasibility(ReqIds, AssumedFacts, ReqFacts, Reason)|_]
    ->  Outcome = infeasible(witness(ReqIds, AssumedFacts, ReqFacts, Reason))
    ;   Unknowns = [Unknown|_]
    ->  Outcome = unknown(Unknown)
    ;   ByException == true
    ->  Outcome = feasible_by_exception
    ;   NotApplicable = [Inapplicable|_]
    ->  Outcome = not_applicable(Inapplicable)
    ;   Outcome = feasible
    ).

%% scenario_feasibility_analysis(+ScenarioId, -analysis(Witnesses, Unknowns, ByException, NotApplicable))
% Every assumed property value becomes a member constraint on its subject and
% property.  Requirement constraints share that form, whichever lane grounds
% them:
%
%   * a property value a current requirement requires (a forbid fact
%     contributes the negated operator);
%   * a condition of a current requirement's typed rule whose body reads
%     subject properties (logic_rule_property_form/2), when the rule restricts
%     the scenario's action: a forbid or deny rule with one condition on one
%     property contributes the negated condition (forbid checkout unless
%     total > 0 requires total > 0), and a permit or oblige rule of kind
%     constraint ("only when") contributes each condition as stated.
%
% A rule with a head restricts the scenario only when the scenario performs
% that action: it specifies the requirement (or an exception to it), or it
% assumes a predicate fact naming the action.  Each requirement constraint is
% applicable, undetermined or outside by its validity window against the
% scenario's time, which is the intersection of the assumed facts' validity
% windows (unspecified when none sets one): an unbounded constraint always
% applies, a bounded one is undetermined at an unspecified or partly
% overlapping time and outside at a disjoint time.  Members are grouped by
% subject and property, and each group is split into scope contexts: an
% unscoped member belongs to every context, a scoped member only to its own.
% In each context:
%
%   * every comparable (assumption, applicable constraint) pair whose
%     constraints admit no common value is a pairwise witness;
%   * assumptions that admit no value on their own are contradictory
%     (advisory);
%   * otherwise, when the assumptions and the governing (applicable,
%     non-exempted) constraints admit no value and no pairwise witness exists,
%     an irreducible core is a joint witness, unless the requirement
%     constraints alone admit no value;
%   * when they do admit a value but adding the undetermined constraints
%     leaves none, the context is undetermined_validity (advisory);
%   * a context with an incomparable member stays undecided.
%
% A restricting rule that cannot be read as one constraint per property (a
% forbid rule with several conditions, or one the property reading cannot
% translate) is decided on its own: it blocks when the assumptions entail
% every condition, is irrelevant when they refute one, and is undecided
% otherwise.  Numeric constraints are decided with intervals.pl, with integer
% semantics only when every member of the set is declared int; other value
% types support eq and neq only.  Witnesses are sorted; Unknowns lists the
% advisory reasons in reporting order; ByException is true when some check is
% satisfiable only because an approved exception waived a constraint;
% NotApplicable is non-empty only when no assumption is governed at all.
% The analysis of a scenario is kept per KB generation: the blocking rule,
% the unknown-feasibility rule and every requirement's proof ladder ask for
% the same scenarios.  Inside a transaction (what-if staging) the KB is not
% the generation's, so the analysis is computed afresh.
scenario_feasibility_analysis(ScenarioId, Analysis) :-
    (   nonvar(ScenarioId),
        \+ rdf_db:rdf_active_transaction(_),
        kb:index_verification_key(scenario_feasibility, Key)
    ->  (   kb:kb_scenario_feasibility_memo(ScenarioId, Key, Analysis0)
        ->  Analysis = Analysis0
        ;   compute_scenario_feasibility_analysis(ScenarioId, Analysis),
            (   once(kb:kb_scenario_feasibility_memo(_, Stored, _)),
                Stored \== Key
            ->  retractall(kb:kb_scenario_feasibility_memo(_, _, _))
            ;   true
            ),
            assertz(kb:kb_scenario_feasibility_memo(ScenarioId, Key, Analysis))
        )
    ;   compute_scenario_feasibility_analysis(ScenarioId, Analysis)
    ).

compute_scenario_feasibility_analysis(ScenarioId, analysis(Witnesses, Unknowns, ByException, NotApplicable)) :-
    findall(FactId, kb_relationship(assumes, ScenarioId, FactId), Assumed0),
    sort(Assumed0, Assumed),
    (   Assumed == []
    ->  Witnesses = [],
        Unknowns = [no_assumptions],
        ByException = false,
        NotApplicable = []
    ;   convlist(assumption_member, Assumed, Assumptions),
        findall(Key, member(m(_, _, _, Key, _, _, _, _, _, _), Assumptions), Keys0),
        sort(Keys0, Keys),
        scenario_window(Assumed, Window),
        property_constraints(ScenarioId, Keys, Window, PropertyConstraints),
        rule_constraints(ScenarioId, Keys, Window, RuleConstraints, GeneralRules, Actions),
        append(PropertyConstraints, RuleConstraints, Constraints),
        findall(Context, scenario_context(Assumptions, Constraints, Context), Contexts),
        foldl(context_results, Contexts, [], ContextResults),
        foldl(general_rule_results(Assumptions), GeneralRules, ContextResults, Results),
        scenario_grounding_facts(ScenarioId, Grounding),
        assumption_statuses(Assumed, Assumptions, Constraints, GeneralRules, Actions, Grounding, Statuses),
        findall(Witness, member(witness(Witness), Results), Witnesses0),
        sort(Witnesses0, Witnesses),
        status_ids(unmatched, Statuses, Unmatched),
        result_ids(contradictory, Results, Contradictory),
        result_ids(incomparable, Results, Incomparable),
        result_ids(conflicting_requirements, Results, Conflicting),
        result_ids(undecided_rule, Results, Undecided),
        result_ids(undetermined_validity, Results, Undetermined),
        include(nonempty_reason,
            [ contradictory_assumptions(Contradictory),
              unmatched_assumption(Unmatched),
              incomparable_assumption(Incomparable),
              conflicting_requirements(Conflicting),
              undecided_rule(Undecided),
              undetermined_validity(Undetermined)
            ],
            Unknowns),
        (   memberchk(by_exception, Results)
        ->  ByException = true
        ;   ByException = false
        ),
        (   memberchk(_-governed, Statuses)
        ->  NotApplicable = []
        ;   status_ids(outside_validity, Statuses, Outside),
            status_ids(disjoint_scope, Statuses, Disjoint),
            include(nonempty_reason,
                [outside_validity(Outside), disjoint_scope(Disjoint)],
                NotApplicable)
        )
    ).

nonempty_reason(Reason) :-
    arg(1, Reason, Ids),
    Ids \== [].

result_ids(Kind, Results, Ids) :-
    findall(Id,
        (   member(Result, Results),
            Result =.. [Kind, ResultIds],
            member(Id, ResultIds)
        ),
        Ids0),
    sort(Ids0, Ids).

status_ids(Status, Statuses, Ids) :-
    findall(FactId, member(FactId-Status, Statuses), Ids0),
    sort(Ids0, Ids).

% m(Role, Owner, FactId, Subject-Property, Scope, Type, Unit, Op, Value, Text)
% Owner is the fact itself for an assumption and the requirement for a
% requirement constraint; FactId is the property or rule fact that grounds
% it.  Type, Unit and Value are canonical; Op already carries the fact's
% polarity; Text is the authored constraint for witnesses.
assumption_member(FactId, Member) :-
    property_member(assumption, FactId, FactId, Member).

property_member(Role, Owner, FactId, Member) :-
    once(kb:fact_property_tuple(FactId, Subject, Property, AuthoredOp, ValueType, AuthoredValue, AuthoredUnit, Scope, Polarity)),
    tuple_member(Role, Owner, FactId,
                 tuple(Subject, Property, AuthoredOp, ValueType, AuthoredValue, AuthoredUnit, Scope, Polarity),
                 Member).

tuple_member(Role, Owner, FactId,
             tuple(Subject, Property, AuthoredOp, ValueType, AuthoredValue, AuthoredUnit, Scope, Polarity),
             m(Role, Owner, FactId, Subject-Property, Scope, Type, Unit, Op, Value, Text)) :-
    kb:comparison_quantity(ValueType, AuthoredValue, AuthoredUnit, Type, Value, Unit),
    (   polarity_operator(Polarity, AuthoredOp, Op0)
    ->  Op = Op0
    ;   Op = unsupported
    ),
    (   AuthoredUnit == ''
    ->  format(atom(Constraint), '~w ~w', [AuthoredOp, AuthoredValue])
    ;   format(atom(Constraint), '~w ~w ~w', [AuthoredOp, AuthoredValue, AuthoredUnit])
    ),
    (   Polarity == forbid
    ->  format(atom(Text), 'forbid ~w', [Constraint])
    ;   Text = Constraint
    ).

polarity_operator(require, Op, Op).
polarity_operator(forbid, Op, Negated) :- negated_operator(Op, Negated).

negated_operator(eq, neq).
negated_operator(neq, eq).
negated_operator(lt, gte).
negated_operator(gte, lt).
negated_operator(gt, lte).
negated_operator(lte, gt).

member_fact(m(_, _, FactId, _, _, _, _, _, _, _), FactId).
member_owner(m(_, Owner, _, _, _, _, _, _, _, _), Owner).
member_key(Key, m(_, _, _, Key, _, _, _, _, _, _)).
member_scope(m(_, _, _, _, Scope, _, _, _, _, _), Scope).
member_role(Role, m(Role, _, _, _, _, _, _, _, _, _)).

negated_member(m(Role, Owner, FactId, Key, Scope, Type, Unit, Op, Value, Text),
               m(Role, Owner, FactId, Key, Scope, Type, Unit, Negated, Value, Text)) :-
    negated_operator(Op, Negated).

%% property_constraints(+ScenarioId, +Keys, +Window, -Constraints)
% rc(Member, Applicability, Exempt) for every property value a current
% requirement requires on an assumed subject and property.
property_constraints(ScenarioId, Keys, Window, Constraints) :-
    findall(rc(Member, Applicability, Exempt),
        (   member(Subject-Property, Keys),
            current_property_fact(Subject, Property, ReqId, FactId, From, To),
            property_member(requirement, ReqId, FactId, Member),
            validity_applicability(Window, From, To, Applicability),
            exemption_flag(ScenarioId, ReqId, FactId, Exempt)
        ),
        Constraints0),
    sort(Constraints0, Constraints).

%% current_property_fact(?Subject, ?Property, -ReqId, -FactId, -From, -To)
% The property facts of current requirements, as
%   kb:current_req(ReqId),
%   kb:effective_req_property_fact(ReqId, Subject, FactId, Property, _, _, _,
%                                  _, _, _, From, To)
% gives them. Every scenario asks for the facts of its assumed keys, and
% walking every current requirement per key and scenario dominated the
% feasibility check, so the facts are listed once per KB generation and
% looked up by key. Inside a transaction (what-if staging) the KB is not the
% generation's, so they are read afresh.
current_property_fact(Subject, Property, ReqId, FactId, From, To) :-
    (   \+ rdf_db:rdf_active_transaction(_),
        kb:index_verification_key(property_fact_index, Key)
    ->  (   kb:kb_property_fact_index(Key, -, -, -, -, -, -)
        ->  true
        ;   with_mutex(kibi_property_fact_index,
                       (   kb:kb_property_fact_index(Key, -, -, -, -, -, -)
                       ->  true
                       ;   retractall(kb:kb_property_fact_index(_, _, _, _, _, _, _)),
                           forall(live_property_fact(S, P, R, F, Fr, T),
                                  assertz(kb:kb_property_fact_index(Key, S, P, R, F, Fr, T))),
                           % The marker row signals completion and keeps an empty listing from being rebuilt.
                           assertz(kb:kb_property_fact_index(Key, -, -, -, -, -, -))
                       ))
        ),
        kb:kb_property_fact_index(Key, Subject, Property, ReqId, FactId, From, To),
        ReqId \== (-)
    ;   live_property_fact(Subject, Property, ReqId, FactId, From, To)
    ).

live_property_fact(Subject, Property, ReqId, FactId, From, To) :-
    kb:current_req(ReqId),
    kb:effective_req_property_fact(ReqId, Subject, FactId, Property, _, _, _, _, _, _, From, To).

% No exception specifies a scenario that does not exist yet.
exemption_flag(draft(_), _, _, false) :- !.
exemption_flag(ScenarioId, ReqId, FactId, Exempt) :-
    (   constraint_exempt(ScenarioId, ReqId, FactId)
    ->  Exempt = true
    ;   Exempt = false
    ).

%% rule_constraints(+ScenarioId, +Keys, +Window, -Constraints, -GeneralRules, -Actions)
% Rules of current requirements that restrict the scenario's action and read
% an assumed property.  Rules whose conditions are one constraint per property
% become rc/3 constraints like property facts; the rest are decided on their
% own as gr/8 terms.  Actions are the Namespace-Name heads of those rules.
rule_constraints(ScenarioId, Keys, Window, Constraints, GeneralRules, Actions) :-
    findall(Rule, scenario_rule(ScenarioId, Keys, Window, Rule), Rules0),
    sort(Rules0, Rules),
    foldl(rule_parts, Rules, parts([], []), parts(Constraints0, GeneralRules0)),
    sort(Constraints0, Constraints),
    sort(GeneralRules0, GeneralRules),
    findall(Namespace-Name,
        member(srule(_, _, _, atom(Namespace, Name, _, _, _), _, _, _, _, _), Rules),
        Actions0),
    sort(Actions0, Actions).

% srule(ReqId, FactId, Restriction, Head, Scope, Applicability, Exempt, ReadKeys, Conditions)
scenario_rule(ScenarioId, Keys, Window,
              srule(ReqId, FactId, Restriction, Head, Scope, Applicability, Exempt, ReadKeys, Conditions)) :-
    kb_relationship(requires_rule, ReqId, FactId),
    kb:current_req(ReqId),
    stored_rule_fact(FactId, _Props, Rule),
    Rule = rule(Kind, _, _, _, _, _, _, _, _, _),
    logic_rule_property_form(Rule, property_form(Modality, Head, Scope, RuleFrom, RuleTo, ReadKeys, Conditions)),
    rule_restriction(Kind, Modality, Restriction),
    once((member(Key, ReadKeys), memberchk(Key, Keys))),
    rule_head_performed(ScenarioId, ReqId, Head),
    rule_validity(FactId, RuleFrom, RuleTo, From, To),
    validity_applicability(Window, From, To, Applicability),
    exemption_flag(ScenarioId, ReqId, FactId, Exempt).

% forbid/deny H :- C  restricts H to situations where C fails; a permit or
% oblige rule of kind constraint states C as a necessary condition for H.
rule_restriction(_, forbid, forbids).
rule_restriction(_, deny, forbids).
rule_restriction(constraint, permit, requires).
rule_restriction(constraint, oblige, requires).

rule_head_performed(_, _, none) :- !.
% A scenario still to be drafted is specified by the one entity it is for.
rule_head_performed(draft(EntityId), ReqId, _) :-
    !,
    ReqId == EntityId.
rule_head_performed(ScenarioId, ReqId, _) :-
    kb_relationship(specified_by, ReqId, ScenarioId),
    !.
rule_head_performed(ScenarioId, ReqId, _) :-
    scenario_exception(ScenarioId, ReqId, _),
    !.
rule_head_performed(ScenarioId, _, atom(Namespace, Name, _, positive, _)) :-
    kb_relationship(assumes, ScenarioId, FactId),
    kb:predicate_fact(FactId, Namespace, Name, _, assert),
    !.

% The rule's own validFrom/validTo, else the rule fact's validity window.
rule_validity(FactId, '', '', From, To) :-
    !,
    kb:fact_valid_interval(FactId, From, To).
rule_validity(_, From, To, From, To).

rule_parts(srule(ReqId, FactId, Restriction, Head, Scope, Applicability, Exempt, ReadKeys, Conditions),
           parts(Constraints0, General0), parts(Constraints, General)) :-
    (   rule_condition_members(ReqId, FactId, Restriction, Head, Scope, ReadKeys, Conditions, Members)
    ->  findall(rc(Member, Applicability, Exempt), member(Member, Members), New),
        append(Constraints0, New, Constraints),
        General = General0
    ;   general_conditions(ReqId, FactId, Head, Scope, Conditions, GeneralConditions),
        Constraints = Constraints0,
        General = [gr(ReqId, FactId, Restriction, Scope, Applicability, Exempt, ReadKeys, GeneralConditions)|General0]
    ).

% One forbid condition on the only property the rule reads is the negated
% constraint; every condition of a necessary-condition rule is a constraint.
rule_condition_members(ReqId, FactId, forbids, Head, Scope, [Key], [Condition], [Member]) :-
    % mutalog-disable-next-line cut_insert: the other clause takes requires, never forbids
    Condition = cond(Key, _, _, _),
    condition_member(ReqId, FactId, forbids, Head, Scope, Condition, Member).
rule_condition_members(ReqId, FactId, requires, Head, Scope, _ReadKeys, Conditions, Members) :-
    maplist(condition_member(ReqId, FactId, requires, Head, Scope), Conditions, Members).

general_conditions(ReqId, FactId, Head, Scope, Conditions, GeneralConditions) :-
    (   is_list(Conditions)
    ->  (   maplist(condition_member(ReqId, FactId, fires, Head, Scope), Conditions, Members)
        ->  GeneralConditions = Members
        ;   GeneralConditions = untranslatable
        )
    ;   GeneralConditions = Conditions
    ).

condition_member(ReqId, FactId, Restriction, Head, Scope, cond(Key, Op, Term, VarType),
                 m(requirement, ReqId, FactId, Key, Scope, Type, Unit, MemberOp, Value, Text)) :-
    condition_quantity(Term, VarType, Type, Value, Unit),
    condition_term_text(Term, TermText),
    head_text(Head, HeadText),
    (   Restriction == forbids
    ->  negated_operator(Op, MemberOp),
        format(atom(Text), 'rule forbids ~w unless ~w ~w', [HeadText, MemberOp, TermText])
    ;   Restriction == requires
    ->  MemberOp = Op,
        format(atom(Text), 'rule permits ~w only when ~w ~w', [HeadText, Op, TermText])
    ;   MemberOp = Op,
        format(atom(Text), 'rule condition ~w ~w', [Op, TermText])
    ).

% Rule constants in the property lane's canonical quantity form.  A number
% is an int only when the compared variable is declared int; Logic IR
% duration units m and w are minutes and weeks.
condition_quantity(number(Value, Unit0), VarType, Type, CanonValue, CanonUnit) :-
    (   Unit0 == none -> Unit = '' ; Unit = Unit0 ),
    declared_numeric_type(Value, VarType, Type0),
    kb:comparison_quantity(Type0, Value, Unit, Type, CanonValue, CanonUnit).
condition_quantity(duration(Value, Unit0), VarType, Type, CanonValue, CanonUnit) :-
    % Logic IR duration units m and w are minutes and weeks.
    (   Unit0 == m -> Unit = min
    ;   Unit0 == w -> Unit = wk
    ;   Unit = Unit0
    ),
    declared_numeric_type(Value, VarType, Type0),
    kb:comparison_quantity(Type0, Value, Unit, Type, CanonValue, CanonUnit).
condition_quantity(const(Raw, ConstType), _VarType, Type, Value, '') :-
    (   memberchk(ConstType, [int, integer, number]),
        atom_number(Raw, Number)
    ->  (   integer(Number), ConstType \== number -> Type = int ; Type = number ),
        Value = Number
    ;   ConstType == bool
    ->  Type = bool,
        Value = Raw
    ;   Type = string,
        Value = Raw
    ).

declared_numeric_type(Value, VarType, int) :-
    integer(Value),
    memberchk(VarType, [int, integer]),
    !.
declared_numeric_type(_, _, number).

condition_term_text(number(Value, none), Value) :- !.
% mutalog-disable-next-line cut_insert: no later clause takes a number with a unit
condition_term_text(number(Value, Unit), Text) :- format(atom(Text), '~w ~w', [Value, Unit]).
% mutalog-disable-next-line cut_insert: no later clause takes a duration
condition_term_text(duration(Value, Unit), Text) :- format(atom(Text), '~w ~w', [Value, Unit]).
condition_term_text(const(Value, _), Value).

head_text(none, 'the scenario').
head_text(atom(default, Name, _, _, _), Name) :- !.
head_text(atom(Namespace, Name, _, _, _), Text) :- format(atom(Text), '~w:~w', [Namespace, Name]).

%% scenario_window(+AssumedFacts, -Window)
% The scenario's time: unspecified when no assumed fact sets valid_from or
% valid_to, otherwise window(From, To) with the latest start and the earliest
% end ('' when unbounded).
scenario_window(Assumed, Window) :-
    findall(From, (member(FactId, Assumed), kb:fact_valid_interval(FactId, From, _), From \== ''), Froms),
    findall(To, (member(FactId, Assumed), kb:fact_valid_interval(FactId, _, To), To \== ''), Tos),
    (   Froms == [], Tos == []
    ->  Window = unspecified
    ;   foldl(later_time, Froms, '', From),
        foldl(earlier_time, Tos, '', To),
        Window = window(From, To)
    ).

later_time(Time, '', Time) :- !.
later_time(Time, Acc, Later) :-
    (   time_before(Acc, Time) -> Later = Time ; Later = Acc ).

earlier_time(Time, '', Time) :- !.
earlier_time(Time, Acc, Earlier) :-
    (   time_before(Time, Acc) -> Earlier = Time ; Earlier = Acc ).

%% validity_applicability(+Window, +From, +To, -Applicability)
% A constraint without a validity window applies.  A bounded constraint is
% undetermined when the scenario's time is unspecified, outside when the two
% windows are disjoint, applies when the scenario's window lies inside the
% constraint's, and is undetermined when they only partly overlap.  Bounds
% are inclusive.
validity_applicability(_, '', '', applies) :- !.
validity_applicability(unspecified, _, _, undetermined).
validity_applicability(window(ScenarioFrom, ScenarioTo), From, To, Applicability) :-
    (   (   time_before(To, ScenarioFrom)
        ;   time_before(ScenarioTo, From)
        )
    ->  Applicability = outside
    ;   (   From == ''
        ;   ScenarioFrom \== '', \+ time_before(ScenarioFrom, From)
        ),
        (   To == ''
        ;   ScenarioTo \== '', \+ time_before(To, ScenarioTo)
        )
    ->  Applicability = applies
    ;   Applicability = undetermined
    ).

time_before(Earlier, Later) :-
    Earlier \== '',
    (   catch(parse_time(Earlier, iso_8601, EarlierStamp), _, fail),
        catch(parse_time(Later, iso_8601, LaterStamp), _, fail)
    ->  EarlierStamp < LaterStamp
    ;   Earlier @< Later
    ).

constraint_member(rc(Member, _, _), Member).
constraint_on_key(Key, rc(Member, _, _)) :- member_key(Key, Member).
constraint_outside(rc(_, outside, _)).
constraint_in_scope_context(Context, rc(Member, _, _)) :- in_scope_context(Context, Member).

% ctx(Key, Assumptions, Governing, Exempt, Undetermined) for one
% subject/property and one scope context.  Constraints outside their validity
% window take no part.
scenario_context(Assumptions, Constraints, ctx(Key, As, Governing, Exempt, Undetermined)) :-
    findall(Key0, member(m(_, _, _, Key0, _, _, _, _, _, _), Assumptions), Keys0),
    sort(Keys0, Keys),
    member(Key, Keys),
    include(member_key(Key), Assumptions, KeyAssumptions),
    include(constraint_on_key(Key), Constraints, KeyConstraints0),
    exclude(constraint_outside, KeyConstraints0, KeyConstraints),
    maplist(constraint_member, KeyConstraints, KeyRequirements),
    append(KeyAssumptions, KeyRequirements, KeyMembers),
    findall(Scope,
        (   member(Member, KeyMembers),
            member_scope(Member, Scope),
            Scope \== ''
        ),
        Scopes0),
    sort(Scopes0, Scopes1),
    (   Scopes1 == []
    ->  Scopes = ['']
    ;   Scopes = Scopes1
    ),
    member(Scope, Scopes),
    include(in_scope_context(Scope), KeyAssumptions, As),
    As \== [],
    include(constraint_in_scope_context(Scope), KeyConstraints, InScope),
    partition_constraints(InScope, Governing, Exempt, Undetermined).

in_scope_context(Context, Member) :-
    member_scope(Member, Scope),
    (   Scope == ''
    ->  true
    ;   Scope == Context
    ).

partition_constraints([], [], [], []).
partition_constraints([rc(Member, Applicability, ExemptFlag)|Rest], Governing, Exempt, Undetermined) :-
    (   ExemptFlag == true
    ->  Exempt = [Member|Exempt1],
        partition_constraints(Rest, Governing, Exempt1, Undetermined)
    ;   Applicability == undetermined
    ->  Undetermined = [Member|Undetermined1],
        partition_constraints(Rest, Governing, Exempt, Undetermined1)
    ;   Governing = [Member|Governing1],
        partition_constraints(Rest, Governing1, Exempt, Undetermined)
    ).

context_results(ctx(Key, As, Governing, Exempt, Undetermined), Results0, Results) :-
    findall(witness(Witness), pairwise_witness(Key, As, Governing, Witness), Pairwise),
    append(As, Governing, Constrained),
    (   \+ members_comparable(As)
    ->  % mutalog-disable-next-line literal: an unbound extra member unifies with any type and unit, so it is compatible with every assumption
        incomparable_facts(As, [], Ids),
        Joint = [incomparable(Ids)]
    ;   \+ members_satisfiable(As)
    ->  unsat_core(As, Core),
        maplist(member_fact, Core, Ids0),
        sort(Ids0, Ids),
        Joint = [contradictory(Ids)]
    ;   \+ members_comparable(Constrained)
    ->  incomparable_facts(As, Governing, Ids),
        Joint = [incomparable(Ids)]
    ;   members_satisfiable(Constrained)
    ->  waived_or_undetermined(As, Constrained, Exempt, Undetermined, Joint)
    ;   Pairwise \== []
    ->  Joint = []
    ;   members_satisfiable(Governing)
    ->  % Drop requirement facts first, so the core names as few
        % requirements as possible.
        append(Governing, As, Ordered),
        unsat_core(Ordered, Core),
        joint_witness(Key, Core, Witness),
        Joint = [witness(Witness)]
    ;   unsat_core(Governing, Core),
        maplist(member_owner, Core, ReqIds0),
        sort(ReqIds0, ReqIds),
        Joint = [conflicting_requirements(ReqIds)]
    ),
    append([Results0, Pairwise, Joint], Results).

% The governed context is satisfiable.  Constraints whose validity window may
% cover the scenario make it undecided when adding them leaves no value;
% waived constraints mark it feasible only by exception.
waived_or_undetermined(As, Constrained, Exempt, Undetermined, Joint) :-
    % Constrained is comparable and satisfiable, so with no undetermined
    % constraint both tests below fail.
    append(Constrained, Undetermined, WithUndetermined),
    (   \+ members_comparable(WithUndetermined)
    ->  incomparable_facts(As, Undetermined, Ids),
        Joint0 = [incomparable(Ids)]
    ;   \+ members_satisfiable(WithUndetermined)
    ->  % Drop undetermined constraints first, so the report names as few
        % as possible.
        append(Undetermined, Constrained, Ordered),
        unsat_core(Ordered, Core),
        include(member_in(Undetermined), Core, CoreUndetermined),
        maplist(member_fact, CoreUndetermined, Ids0),
        sort(Ids0, Ids),
        Joint0 = [undetermined_validity(Ids)]
    ;   Joint0 = []
    ),
    (   append(Constrained, Exempt, WithExempt),
        members_comparable(WithExempt),
        \+ members_satisfiable(WithExempt)
    ->  append(Joint0, [by_exception], Joint)
    ;   Joint = Joint0
    ).

member_in(Members, Member) :-
    once(( member(Candidate, Members), Candidate == Member )).

pairwise_witness(Key, As, Governing, infeasibility([ReqId], [AssumedFact], [ReqFact], Reason)) :-
    member(Assumption, As),
    member(Required, Governing),
    members_comparable([Assumption, Required]),
    members_satisfiable([Assumption]),
    members_satisfiable([Required]),
    \+ members_satisfiable([Assumption, Required]),
    member_fact(Assumption, AssumedFact),
    member_fact(Required, ReqFact),
    member_owner(Required, ReqId),
    witness_reason(Key, [Assumption], [Required], Reason).

joint_witness(Key, Core, infeasibility(ReqIds, AssumedFacts, ReqFacts, Reason)) :-
    include(member_role(assumption), Core, CoreAssumptions),
    include(member_role(requirement), Core, CoreRequirements),
    maplist(member_fact, CoreAssumptions, AssumedFacts0),
    sort(AssumedFacts0, AssumedFacts),
    maplist(member_fact, CoreRequirements, ReqFacts0),
    sort(ReqFacts0, ReqFacts),
    maplist(member_owner, CoreRequirements, ReqIds0),
    sort(ReqIds0, ReqIds),
    witness_reason(Key, CoreAssumptions, CoreRequirements, Reason).

witness_reason(Subject-Property, Assumptions, Requirements, Reason) :-
    maplist(member_label, Assumptions, AssumedLabels),
    maplist(member_label, Requirements, RequiredLabels),
    atomic_list_concat(AssumedLabels, ', ', AssumedText),
    atomic_list_concat(RequiredLabels, ', ', RequiredText),
    format(atom(Reason),
        'No value of ~w.~w satisfies assumed ~w together with required ~w',
        [Subject, Property, AssumedText, RequiredText]).

member_label(m(_, _, FactId, _, _, _, _, _, _, Text), Label) :-
    format(atom(Label), '~w (~w)', [FactId, Text]).

%% general_rule_results(+Assumptions, +GeneralRule, +Results0, -Results)
% Decide a restricting rule that is not one constraint per property against
% the assumptions on the properties it reads (in the rule's scope).  Its
% conditions hold when every read property is assumed and each condition is
% entailed (the assumptions admit no value violating it); they fail when the
% assumptions admit no value satisfying some condition.  Holding conditions
% block the scenario (or mark it feasible by exception, or undetermined when
% the rule's validity window may not cover the scenario); anything in between
% is undecided, never feasible.
general_rule_results(Assumptions, GeneralRule, Results0, Results) :-
    general_rule_verdict(Assumptions, GeneralRule, Verdict),
    append(Results0, Verdict, Results).

general_rule_verdict(_, gr(_, _, _, _, outside, _, _, _), []) :- !.
general_rule_verdict(Assumptions, gr(ReqId, FactId, Restriction, Scope, Applicability, Exempt, ReadKeys, Conditions), Verdict) :-
    include(rule_relevant_assumption(Scope, ReadKeys), Assumptions, Relevant),
    findall(AssumedScope,
        (   member(Assumption, Relevant),
            member_scope(Assumption, AssumedScope),
            AssumedScope \== ''
        ),
        AssumedScopes0),
    sort(AssumedScopes0, AssumedScopes),
    (   Relevant == []
    ->  Verdict = []
    ;   Conditions == never
    ->  (   Restriction == requires, Exempt == false
        ->  (   Applicability == undetermined
            ->  Verdict = [undetermined_validity([FactId])]
            ;   Verdict = [conflicting_requirements([ReqId])]
            )
        ;   Verdict = []
        )
    ;   Exempt == true, Conditions == untranslatable
    ->  Verdict = []
    ;   % A scoped rule reads only unscoped assumptions and those in its own
        % scope, so only an unscoped rule can see two scopes.
        (   Conditions == untranslatable
        ;   AssumedScopes = [_, _|_]
        )
    ->  Verdict = [undecided_rule([FactId])]
    ;   condition_verdict(Relevant, ReqId, FactId, Applicability, Exempt, ReadKeys, Conditions, Verdict)
    ).

rule_relevant_assumption(Scope, ReadKeys, Assumption) :-
    member_key(Key, Assumption),
    memberchk(Key, ReadKeys),
    member_scope(Assumption, AssumedScope),
    kb:scope_intersects(Scope, AssumedScope).

condition_verdict(Relevant, ReqId, FactId, Applicability, Exempt, ReadKeys, Conditions, Verdict) :-
    (   conditions_incomparable(Relevant, Conditions, Ids)
    ->  Verdict = [incomparable(Ids)]
    ;   member(Key, ReadKeys),
        include(member_key(Key), Relevant, KeyAssumptions),
        \+ (   members_comparable(KeyAssumptions),
               members_satisfiable(KeyAssumptions)
           )
    ->  % Incomparable or contradictory assumptions are reported by their
        % property context.
        Verdict = []
    ;   member(Condition, Conditions),
        condition_assumptions(Relevant, Condition, KeyAssumptions),
        \+ members_satisfiable([Condition|KeyAssumptions])
    ->  Verdict = []
    ;   conditions_entailed(Relevant, ReadKeys, Conditions, Core)
    ->  (   Exempt == true
        ->  Verdict = [by_exception]
        ;   Applicability == undetermined
        ->  Verdict = [undetermined_validity([FactId])]
        ;   maplist(member_fact, Core, AssumedFacts0),
            sort(AssumedFacts0, AssumedFacts),
            general_rule_reason(FactId, Core, Reason),
            Verdict = [witness(infeasibility([ReqId], AssumedFacts, [FactId], Reason))]
        )
    ;   Exempt == true
    ->  Verdict = []
    ;   Verdict = [undecided_rule([FactId])]
    ).

condition_assumptions(Relevant, Condition, KeyAssumptions) :-
    member_key(Key, Condition),
    include(member_key(Key), Relevant, KeyAssumptions).

conditions_incomparable(Relevant, Conditions, Ids) :-
    findall(FactId,
        (   member(Condition, Conditions),
            condition_assumptions(Relevant, Condition, KeyAssumptions),
            member(Assumption, KeyAssumptions),
            \+ members_comparable([Condition, Assumption]),
            member_fact(Assumption, FactId)
        ),
        Ids0),
    sort(Ids0, Ids),
    Ids \== [].

% Every read property is assumed and every condition is entailed.  Core is a
% small set of assumptions that does it: an irreducible entailing subset per
% condition, plus one assumption per property read without a condition.
conditions_entailed(Relevant, ReadKeys, Conditions, Core) :-
    forall(member(Key, ReadKeys), (member(Assumption, Relevant), member_key(Key, Assumption))),
    foldl(condition_entailed(Relevant), Conditions, [], Core0),
    findall(Assumption,
        (   member(Key, ReadKeys),
            unconditioned_key_assumption(Relevant, Conditions, Key, Assumption)
        ),
        Extra),
    append(Core0, Extra, Core1),
    sort(Core1, Core).

% One assumption on a property the rule reads but sets no condition on.
unconditioned_key_assumption(Relevant, Conditions, Key, Assumption) :-
    once(( member(Assumption, Relevant), member_key(Key, Assumption) )),
    \+ ( member(Condition, Conditions), member_key(Key, Condition) ).

condition_entailed(Relevant, Condition, Core0, Core) :-
    condition_assumptions(Relevant, Condition, KeyAssumptions),
    negated_member(Condition, Negated),
    \+ members_satisfiable([Negated|KeyAssumptions]),
    unsat_core([Negated|KeyAssumptions], Unsat),
    include(member_role(assumption), Unsat, Entailing),
    append(Core0, Entailing, Core).

general_rule_reason(FactId, Core, Reason) :-
    maplist(member_label, Core, Labels),
    atomic_list_concat(Labels, ', ', AssumedText),
    (   stored_rule_fact(FactId, Props, _),
        logic_rule_render(Props, RuleText)
    ->  true
    ;   RuleText = FactId
    ),
    format(atom(Reason),
        'Assumed ~w satisfy every condition of rule ~w (~w), which forbids the scenario''s action',
        [AssumedText, FactId, RuleText]).

%% drafted_scenario_verdict(+EntityId, +Assumptions, -Verdict)
% What a scenario that EntityId specifies, assuming the property values
% Assumptions (assumption dicts) and nothing else, may honestly expect of
% them:
%   refused           the facts of EntityId on those properties admit no such
%                     value, so it can only expect rejection
%   undecided(Reason) no outcome can be stated: the facts contradict each
%                     other, apply only at times the scenario does not name,
%                     or another requirement refuses the value
%   admitted          nothing refuses the value, so it may expect success
% The values are compared as scenario-feasibility compares them, including
% the rules of the requirement; sets, which that check leaves undecided, are
% decided by their members.
drafted_scenario_verdict(EntityId, Assumptions, Verdict) :-
    findall(Member, drafted_member(Assumptions, Member), Members),
    findall(Key, member(m(_, _, _, Key, _, _, _, _, _, _), Members), Keys0),
    sort(Keys0, Keys),
    property_constraints(draft(EntityId), Keys, unspecified, Current),
    findall(rc(Member, Applicability, false),
        (   member(Subject-Property, Keys),
            kb_relationship(requires_property, EntityId, FactId),
            property_member(requirement, EntityId, FactId, Member),
            member_key(Subject-Property, Member),
            kb:fact_valid_interval(FactId, From, To),
            validity_applicability(unspecified, From, To, Applicability)
        ),
        Stated),
    include(constraint_owned_by(EntityId), Current, CurrentOwn),
    exclude(constraint_owned_by(EntityId), Current, Others),
    rule_constraints(draft(EntityId), Keys, unspecified, Rules0, GeneralRules0, _),
    include(constraint_owned_by(EntityId), Rules0, OwnRules),
    exclude(constraint_owned_by(EntityId), Rules0, OtherRules),
    include(general_rule_owned_by(EntityId), GeneralRules0, OwnGeneral),
    append([Stated, CurrentOwn, OwnRules], Own0),
    sort(Own0, Own),
    constraint_results(Members, Own, OwnGeneral, OwnResults),
    (   member(conflicting_requirements(_), OwnResults)
    ->  Verdict = undecided("the facts on this property contradict each other")
    ;   refusing_result(Members, Own, OwnResults, _)
    ->  Verdict = refused
    ;   member(undetermined_validity(_), OwnResults)
    ->  Verdict = undecided("a fact that would refuse this value applies only at certain times")
    ;   append([Own, Others, OtherRules], All),
        constraint_results(Members, All, GeneralRules0, AllResults),
        refusing_result(Members, All, AllResults, Owners)
    ->  atomic_list_concat(Owners, ', ', OwnerText),
        format(string(Reason), "~w refuses this value", [OwnerText]),
        Verdict = undecided(Reason)
    ;   Verdict = admitted
    ).

drafted_member(Assumptions, Member) :-
    member(Assumption, Assumptions),
    get_dict(fact_kind, Assumption, property_value),
    _{subject_key: Subject, property_key: Property, operator: Op,
      value_type: ValueType, value: Value} :< Assumption,
    (   get_dict(unit, Assumption, Unit) -> true ; Unit = '' ),
    (   get_dict(scope, Assumption, Scope) -> true ; Scope = '' ),
    tuple_member(assumption, drafted, drafted,
                 tuple(Subject, Property, Op, ValueType, Value, Unit, Scope, require),
                 Member).

constraint_owned_by(Owner, rc(Member, _, _)) :- member_owner(Member, Owner).
general_rule_owned_by(Owner, gr(Owner, _, _, _, _, _, _, _)).

constraint_results(Members, Constraints, GeneralRules, Results) :-
    findall(Context, scenario_context(Members, Constraints, Context), Contexts),
    foldl(context_results, Contexts, [], ContextResults),
    foldl(general_rule_results(Members), GeneralRules, ContextResults, Results).

% The requirements that refuse the assumed values: a blocking witness, or a
% set constraint the assumed members break.
refusing_result(_, _, Results, Owners) :-
    member(witness(infeasibility(Owners, _, _, _)), Results),
    !.
refusing_result(Members, Constraints, _, [Owner]) :-
    member(m(_, _, _, Key, Scope, _, _, includes, Assumed, _), Members),
    member(rc(m(_, Owner, _, Key, RequiredScope, _, _, Op, Required, _), applies, false), Constraints),
    kb:scope_intersects(Scope, RequiredScope),
    set_refused(Op, Required, Assumed),
    !.

set_refused(excludes, Excluded, Assumed) :-
    member(Value, Assumed),
    named_in(Value, Excluded),
    !.
set_refused(Op, Allowed, Assumed) :-
    memberchk(Op, [eq, subset_of]),
    member(Value, Assumed),
    \+ named_in(Value, Allowed),
    !.

% Set members compare by text: a string and an atom that spell it are one.
named_in(Value, Members) :-
    is_list(Members),
    format(string(Text), '~w', [Value]),
    member(Member, Members),
    format(string(Text), '~w', [Member]),
    !.

%% scenario_grounding_facts(+ScenarioId, -FactIds)
% The facts that ground (requires_rule, requires_predicate, requires_property)
% the current requirements a success scenario specifies.  Assuming one of them
% states the situation the requirement promises; must-positive-scenario asks a
% success scenario for exactly that.  A scenario that expects rejection or
% error gets none, so its assumptions are judged as before.
scenario_grounding_facts(ScenarioId, FactIds) :-
    (   success_scenario(ScenarioId)
    ->  findall(FactId,
            (   kb_relationship(specified_by, ReqId, ScenarioId),
                kb:current_req(ReqId),
                member(Relationship, [requires_rule, requires_predicate, requires_property]),
                kb_relationship(Relationship, ReqId, FactId)
            ),
            FactIds0),
        sort(FactIds0, FactIds)
    ;   FactIds = []
    ).

%% assumption_statuses(+Assumed, +Assumptions, +Constraints, +GeneralRules, +Actions, +Grounding, -Statuses)
% FactId-Status for every assumed fact:
%   governed          a constraint that is not outside its validity window
%                     constrains the assumed property in an intersecting scope
%   outside_validity  the only such constraints are outside their window
%   disjoint_scope    the only constraints on the property are scoped
%                     elsewhere
%   action            a predicate fact naming the action a governing rule
%                     restricts
%   grounding         a rule or predicate fact that grounds a current
%                     requirement the success scenario specifies
%                     (scenario_grounding_facts/2)
%   unmatched         anything else
% Like action, grounding is matched: it is neither a witness nor a reason the
% scenario is not applicable.
assumption_statuses(Assumed, Assumptions, Constraints, GeneralRules, Actions, Grounding, Statuses) :-
    findall(cover(Key, Scope, Applicability),
        (   member(rc(Member, Applicability, _), Constraints),
            member_key(Key, Member),
            member_scope(Member, Scope)
        ;   member(gr(_, _, _, Scope, Applicability, _, ReadKeys, _), GeneralRules),
            member(Key, ReadKeys)
        ),
        Covers),
    maplist(assumption_status(Assumptions, Covers, Actions, Grounding), Assumed, Statuses).

assumption_status(Assumptions, Covers, Actions, Grounding, FactId, FactId-Status) :-
    (   member(Assumption, Assumptions),
        member_fact(Assumption, FactId)
    ->  property_assumption_status(Assumption, Covers, Status)
    ;   kb:predicate_fact(FactId, Namespace, Name, _, assert),
        memberchk(Namespace-Name, Actions)
    ->  Status = action
    ;   memberchk(FactId, Grounding)
    ->  Status = grounding
    ;   Status = unmatched
    ).

property_assumption_status(Assumption, Covers, Status) :-
    member_key(Key, Assumption),
    member_scope(Assumption, AssumedScope),
    (   member(cover(Key, Scope, Applicability), Covers),
        Applicability \== outside,
        kb:scope_intersects(Scope, AssumedScope)
    ->  Status = governed
    ;   member(cover(Key, Scope, outside), Covers),
        kb:scope_intersects(Scope, AssumedScope)
    ->  Status = outside_validity
    ;   memberchk(cover(Key, _, _), Covers)
    ->  Status = disjoint_scope
    ;   Status = unmatched
    ).

%% unsat_core(+Members, -Core)
% Members admit no common value.  Drop each member in turn while the rest
% still admits none; what remains is irreducible.
unsat_core(Members, Core) :-
    unsat_core_(Members, [], Core).

unsat_core_([], Kept, Kept).
unsat_core_([Member|Rest], Kept, Core) :-
    append(Kept, Rest, Others),
    (   \+ members_satisfiable(Others)
    ->  unsat_core_(Rest, Kept, Core)
    ;   append(Kept, [Member], Kept1),
        unsat_core_(Rest, Kept1, Core)
    ).

%% members_comparable(+Members)
% Every member can be translated, and every two members have compatible
% types (equal, or int and number) and compatible canonical units (equal,
% or one unspecified).
members_comparable(Members) :-
    forall(member(Member, Members), member_translatable(Member)),
    forall(
        (   select(Left, Members, Others),
            member(Right, Others)
        ),
        members_compatible(Left, Right)
    ).

member_translatable(m(_, _, _, _, _, Type, _, Op, Value, _)) :-
    (   kb:is_numeric_type(Type)
    ->  number(Value),
        memberchk(Op, [eq, neq, lt, lte, gt, gte])
    ;   memberchk(Op, [eq, neq])
    ).

members_compatible(m(_, _, _, _, _, TypeA, UnitA, _, _, _), m(_, _, _, _, _, TypeB, UnitB, _, _, _)) :-
    kb:compatible_types(TypeA, TypeB),
    kb:unit_compatible(UnitA, UnitB).

% Assumptions that cannot be translated or are incompatible with another
% member; when the incompatibility lies elsewhere, every assumption of the
% context is undecided.
incomparable_facts(As, Others, Ids) :-
    append(As, Others, Members),
    include(assumption_incomparable(Members), As, Incomparable),
    (   Incomparable == []
    ->  maplist(member_fact, As, Ids0)
    ;   maplist(member_fact, Incomparable, Ids0)
    ),
    sort(Ids0, Ids).

assumption_incomparable(Members, Assumption) :-
    member(Other, Members),
    \+ members_compatible(Assumption, Other),
    !.
assumption_incomparable(_, Assumption) :-
    \+ member_translatable(Assumption).

%% members_satisfiable(+Members)
% Some value satisfies every member.  Members must be comparable.  Numeric
% members are decided by intervals.pl over the integers only when every
% member is declared int; other types support eq and neq.
members_satisfiable([]).
members_satisfiable(Members) :-
    Members = [m(_, _, _, _, _, Type, _, _, _, _)|_],
    (   kb:is_numeric_type(Type)
    ->  maplist(member_constraint(_Variable), Members, Constraints),
        (   forall(member(m(_, _, _, _, _, MemberType, _, _, _, _), Members), MemberType == int)
        ->  numeric_constraints_satisfiable(Constraints, all)
        ;   numeric_constraints_satisfiable(Constraints)
        )
    ;   symbolic_members_satisfiable(Type, Members)
    ).

member_constraint(Variable, m(_, _, _, _, _, _, _, Op, Value, _), c(Op, Variable, Value)).

% Symbolic values compare by text: an authored string and a rule constant
% with the same spelling are the same value.
symbolic_members_satisfiable(Type, Members) :-
    findall(Value,
        (   member(m(_, _, _, _, _, _, _, eq, Raw, _), Members),
            symbolic_value(Raw, Value)
        ),
        Equal0),
    sort(Equal0, Equal),
    findall(Value,
        (   member(m(_, _, _, _, _, _, _, neq, Raw, _), Members),
            symbolic_value(Raw, Value)
        ),
        Different0),
    sort(Different0, Different),
    symbolic_values_satisfiable(Type, Equal, Different).

symbolic_value(Raw, Value) :-
    (   atom(Raw) -> Value = Raw
    ;   string(Raw) -> atom_string(Value, Raw)
    ;   term_to_atom(Raw, Value)
    ).

% At most one required value, not excluded; with none required, a bool
% property still needs one of true and false left.  Two different required
% values never hold together.
symbolic_values_satisfiable(Type, Equal, Different) :-
    (   Equal = [Value]
    ->  \+ value_excluded(Value, Different)
    ;   Equal == [],
        \+ bool_domain_exhausted(Type, Different)
    ).

value_excluded(Value, Different) :-
    member(Excluded, Different),
    Excluded == Value,
    !.

bool_domain_exhausted(bool, Different) :-
    memberchk(true, Different),
    memberchk(false, Different).

%% negative_scenario_witness(?ScenarioId, ?ReqId, -Witness)
% A scenario that expects rejection or error is a targeted negative for a
% requirement when its assumptions break that requirement: the feasibility
% analysis finds a witness naming it, or (below) an assumption opposes one of
% the requirement's claim facts directly.  A rejection scenario whose assumptions
% the requirements permit, or that an approved exception waives, exercises no
% requirement's failure side.
negative_scenario_witness(ScenarioId, ReqId,
                          infeasibility(ReqIds, AssumedFacts, ReqFacts, Reason)) :-
    negative_scenario(ScenarioId),
    scenario_feasibility_analysis(ScenarioId, analysis(Witnesses, _, _, _)),
    member(infeasibility(ReqIds, AssumedFacts, ReqFacts, Reason), Witnesses),
    member(ReqId, ReqIds).
% A scenario the requirement specifies may also target one of its claims
% directly: it assumes a fact that opposes the claim's fact (a conflicting
% property value or polarity, the opposite polarity of the same predicate),
% or, for a rule over predicates, a fact instantiating one of the rule's
% atoms, so the scenario is about the situation the rule governs.
negative_scenario_witness(ScenarioId, ReqId, opposed(AssumedFact, ReqFact)) :-
    negative_scenario(ScenarioId),
    kb_relationship(specified_by, ReqId, ScenarioId),
    kb:current_req(ReqId),
    kb_relationship(assumes, ScenarioId, AssumedFact),
    member(Link, [requires_property, requires_predicate, requires_rule]),
    kb_relationship(Link, ReqId, ReqFact),
    facts_oppose(AssumedFact, ReqFact).

facts_oppose(AssumedFact, ReqFact) :-
    kb:fact_property_tuple(AssumedFact, Subject, Property, OpA, TypeA, ValueA, UnitA, ScopeA, PolarityA),
    kb:fact_property_tuple(ReqFact, Subject, Property, OpB, TypeB, ValueB, UnitB, ScopeB, PolarityB),
    !,
    kb:scope_intersects(ScopeA, ScopeB),
    (   kb:polarity_conflict(Subject, Property, OpA, TypeA, ValueA, UnitA, ScopeA, PolarityA,
                             OpB, TypeB, ValueB, UnitB, ScopeB, PolarityB, _)
    ->  true
    ;   kb:property_conflict(Subject, Property, OpA, TypeA, ValueA, UnitA, PolarityA,
                             OpB, TypeB, ValueB, UnitB, PolarityB, _)
    ->  true
    ).
facts_oppose(AssumedFact, ReqFact) :-
    kb:predicate_fact(AssumedFact, Namespace, Name, Args, PolarityA),
    kb:predicate_fact(ReqFact, Namespace, Name, Args, PolarityB),
    !,
    PolarityA \== PolarityB.
facts_oppose(AssumedFact, ReqFact) :-
    kb:predicate_fact(AssumedFact, Namespace, Name, _, _),
    stored_rule_fact(ReqFact, _, Rule),
    sub_term(atom(Namespace, Name, _, _, _), Rule),
    !.

%% opposing_assumption(+FactId, -Assumption)
% A fact a negative scenario can assume to oppose the claim fact FactId, as
% the fields of a new fact: the boundary value just past a numeric bound, the
% other boolean, a different string, a set missing a required member or
% holding an unlisted or excluded one, the opposite polarity of a predicate,
% or, for a rule over predicates, its head instantiated with the variable
% names.  Fails when no such fact can be derived (a matches pattern).
opposing_assumption(FactId, Assumption) :-
    % mutalog-disable-next-line cut_insert: a fact is a property fact, a predicate fact or a rule, never two of them
    kb:fact_property_tuple(FactId, Subject, Property, Op, Type, Value, Unit, Scope, Polarity),
    (   Polarity == forbid
    ->  Op1 = Op, Value1 = Value
    ;   opposing_value(Type, Op, Value, Op1, Value1)
    ),
    Base = _{fact_kind: property_value, subject_key: Subject, property_key: Property,
             operator: Op1, value_type: Type, value: Value1},
    (   Unit == '' -> Assumption0 = Base ; Assumption0 = Base.put(unit, Unit) ),
    (   Scope == '' -> Assumption = Assumption0 ; Assumption = Assumption0.put(scope, Scope) ).
opposing_assumption(FactId, _{fact_kind: predicate, predicate_namespace: Namespace,
                              predicate_name: Name, predicate_args: Args, polarity: Opposite}) :-
    kb:predicate_fact(FactId, Namespace, Name, Args, Polarity),
    !,
    kb:opposite_predicate_polarity(Polarity, Opposite).
opposing_assumption(FactId, _{fact_kind: predicate, predicate_namespace: Namespace,
                              predicate_name: Name, predicate_args: Args, polarity: assert}) :-
    stored_rule_fact(FactId, _, rule(_, _, Head, Body, _, _, _, _, _, _)),
    (   Head = atom(Namespace, Name, Terms, _, _)
    ->  true
    ;   sub_term(atom(Namespace, Name, Terms, _, _), Body)
    ),
    !,
    maplist(term_constant, Terms, Args).

term_constant(Term, Constant) :-
    (   Term = var(Name, _)
    ->  downcase_atom(Name, Constant)
    ;   Term = const(Value, _)
    ->  term_to_atom(Value, Constant)
    ;   term_to_atom(Term, Constant)
    ).

opposing_value(bool, eq, Value, eq, Opposite) :-
    !,
    (   memberchk(Value, [true, "true", 'True']) -> Opposite = false ; Opposite = true ).
opposing_value(Type, Op, Value, Op1, Value1) :-
    kb:is_numeric_type(Type),
    number(Value),
    !,
    opposing_number(Type, Op, Value, Op1, Value1).
opposing_value(set, Op, Members, Op1, Value1) :-
    !,
    opposing_set(Op, Members, Op1, Value1).
opposing_value(_, Op, Value, Opposite, Value) :-
    opposite_operator(Op, Opposite).

opposite_operator(eq, neq).
opposite_operator(neq, eq).

opposing_number(_, gt, Bound, eq, Bound).
opposing_number(_, lt, Bound, eq, Bound).
opposing_number(int, gte, Bound, eq, Value) :- !, Value is Bound - 1.
opposing_number(_, gte, Bound, lt, Bound).
opposing_number(int, lte, Bound, eq, Value) :- !, Value is Bound + 1.
opposing_number(_, lte, Bound, gt, Bound).
opposing_number(_, eq, Value, neq, Value).
opposing_number(_, neq, Value, eq, Value).

% mutalog-disable-next-line cut_insert: the clauses take different operators
opposing_set(eq, Members, eq, Fewer) :- members_but_last(Members, Fewer).
% mutalog-disable-next-line cut_insert: the clauses take different operators
opposing_set(includes, Members, eq, Fewer) :- members_but_last(Members, Fewer).
opposing_set(subset_of, _, includes, [unlisted_member]).
opposing_set(excludes, [First|_], includes, [First]).

members_but_last(Members, Fewer) :-
    (   append(Fewer, [_], Members) -> true ; Fewer = [] ).

negative_scenario(ScenarioId) :-
    % mutalog-disable-next-line goal_true: a bound id has the same one answer either way; the branch only spares a scan of every scenario
    (   var(ScenarioId)
    ->  findall(Id,
            (scenario_expects(Id, Outcome), memberchk(Outcome, [rejection, error])),
            Ids0),
        sort(Ids0, Ids),
        member(ScenarioId, Ids)
    ;   scenario_expects(ScenarioId, Outcome),
        memberchk(Outcome, [rejection, error])
    ).

%% check_scenario_outcome_mismatch(-Violations)
% A scenario that expects rejection or error but whose assumptions current
% requirements govern and permit together aims at no failure: the knowledge
% base predicts success for it.  Only a decided feasible outcome is reported;
% a scenario that assumes nothing, or whose assumptions no requirement
% governs, is left alone.
check_scenario_outcome_mismatch(Violations) :-
    findall(Violation, scenario_outcome_mismatch_violation(Violation), Unsorted),
    sort(Unsorted, Violations).

scenario_outcome_mismatch_violation(violation(
    'scenario-outcome-mismatch',
    ScenarioId,
    Description,
    "Assume a value a current requirement forbids, so the scenario exercises that requirement's failure side, or set expects: success when the scenario describes a permitted situation",
    Source
)) :-
    negative_scenario(ScenarioId),
    scenario_expects(ScenarioId, Expected),
    scenario_feasibility_analysis(ScenarioId, Analysis),
    analysis_outcome(Analysis, feasible),
    findall(FactId, kb_relationship(assumes, ScenarioId, FactId), FactIds0),
    sort(FactIds0, FactIds),
    atomic_list_concat(FactIds, ', ', FactText),
    format(string(Description),
        "Scenario expects ~w, but current requirements permit everything it assumes (~w), so the knowledge base predicts success",
        [Expected, FactText]),
    (   kb_entity(ScenarioId, scenario, Props),
        memberchk(source=Source, Props)
    ->  true
    ;   Source = ""
    ).

%% check_scenario_feasibility_unknown(-Violations)
% Advisory: success scenarios whose feasibility the checker cannot decide.
check_scenario_feasibility_unknown(Violations) :-
    findall(Violation, scenario_feasibility_unknown_violation(Violation), Unsorted),
    sort(Unsorted, Violations).

scenario_feasibility_unknown_violation(violation(
    'scenario-feasibility-unknown',
    ScenarioId,
    Description,
    Suggestion,
    Source
)) :-
    scenario_feasibility_outcome(ScenarioId, unknown(Reason)),
    unknown_feasibility_text(Reason, Description, Suggestion),
    (   kb_entity(ScenarioId, scenario, Props),
        memberchk(source=Source, Props)
    ->  true
    ;   Source = ""
    ).

unknown_feasibility_text(no_assumptions,
    "Scenario expects success but assumes nothing, so its feasibility against current requirements is unknown",
    "Link the property values the scenario relies on with assumes facts so feasibility can be checked").
unknown_feasibility_text(contradictory_assumptions(FactIds), Description,
    "Correct the assumed facts so they can hold together; a scenario whose assumptions contradict each other describes no situation") :-
    % mutalog-disable-next-line cut_insert: each clause takes its own reason
    atomic_list_concat(FactIds, ', ', FactText),
    format(string(Description),
        "Scenario expects success but its feasibility is unknown: assumptions ~w cannot hold together",
        [FactText]).
unknown_feasibility_text(unmatched_assumption(FactIds), Description,
    "Constrain the assumed subject and property with a current requirement, correct the assumed fact's subject_key/property_key, or, for a requirement whose rule restricts an action, link the scenario to that requirement with specified_by") :-
    % mutalog-disable-next-line cut_insert: each clause takes its own reason
    atomic_list_concat(FactIds, ', ', FactText),
    format(string(Description),
        "Scenario expects success but its feasibility is unknown: assumption ~w is not constrained by any current requirement that governs this scenario",
        [FactText]).
unknown_feasibility_text(incomparable_assumption(FactIds), Description,
    "Align the value_type and unit of the assumed fact with the requirement facts on that property (int and number compare; units must match or be convertible), and use eq or neq for non-numeric values") :-
    % mutalog-disable-next-line cut_insert: each clause takes its own reason
    atomic_list_concat(FactIds, ', ', FactText),
    format(string(Description),
        "Scenario expects success but its feasibility is unknown: assumption ~w cannot be compared with the requirement constraints on its property (type, unit or operator mismatch)",
        [FactText]).
unknown_feasibility_text(conflicting_requirements(ReqIds), Description,
    "Resolve the conflict between these requirements (see the contradiction checks) before judging the scenario") :-
    % mutalog-disable-next-line cut_insert: each clause takes its own reason
    atomic_list_concat(ReqIds, ', ', ReqText),
    format(string(Description),
        "Scenario expects success but its feasibility is unknown: requirements ~w admit no common value for an assumed property",
        [ReqText]).
unknown_feasibility_text(undecided_rule(FactIds), Description,
    "Assume values for every property the rule reads so its conditions are decided, or restate the rule with one comparison per property (forbid ... unless, or a permit-only-when constraint)") :-
    % mutalog-disable-next-line cut_insert: each clause takes its own reason
    atomic_list_concat(FactIds, ', ', FactText),
    format(string(Description),
        "Scenario expects success but its feasibility is unknown: the assumptions neither satisfy nor refute the conditions of rule ~w",
        [FactText]).
unknown_feasibility_text(undetermined_validity(FactIds), Description,
    "State when the scenario happens by setting valid_from/valid_to on its assumed facts, or bound the scenario inside or outside the requirement's validity window") :-
    % mutalog-disable-next-line cut_insert: each clause takes its own reason
    atomic_list_concat(FactIds, ', ', FactText),
    format(string(Description),
        "Scenario expects success but its feasibility is unknown: it conflicts with ~w, whose validity window may or may not cover the scenario's time",
        [FactText]).

%% check_exception_claim_keys(-Violations)
% An exception requirement narrows its waiver to individual clauses of the
% requirement it exempts by listing their claim keys in exempts_claims.  Each
% listed key must be a claim of an exempted requirement (its logic_claims, its
% semantic inventory or a linked ground fact): a key that names nothing would
% silently waive nothing.  exempts_claims without an exempts link has nothing
% to narrow.
check_exception_claim_keys(Violations) :-
    findall(Violation, exception_claim_key_violation(Violation), Unsorted),
    sort(Unsorted, Violations).

exception_claim_key_violation(violation(
    'exception-claim-keys',
    ExceptionId,
    Description,
    Suggestion,
    Source
)) :-
    exception_claim_keys(ExceptionId, ClaimKeys),
    findall(BaseId, kb_relationship(exempts, ExceptionId, BaseId), Bases0),
    sort(Bases0, Bases),
    (   Bases == []
    ->  Description = "Requirement lists exempts_claims but exempts no requirement",
        Suggestion = "Link the exception to the requirement whose clauses it waives with exempts, or remove exempts_claims"
    ;   member(ClaimKey, ClaimKeys),
        \+ ( member(BaseId, Bases), requirement_declares_claim(BaseId, ClaimKey) ),
        atomic_list_concat(Bases, ', ', BaseText),
        format(string(Description),
            "exempts_claims names ~w, which is not a claim of exempted requirement ~w",
            [ClaimKey, BaseText]),
        format(string(Suggestion),
            "Use a claim key from the logic_claims or semantic_inventory of ~w, or remove ~w from exempts_claims",
            [BaseText, ClaimKey])
    ),
    violation_source(ExceptionId, req, Source).

requirement_declares_claim(ReqId, ClaimKey) :-
    requirement_logic_claims(ReqId, ClaimKeys),
    memberchk(ClaimKey, ClaimKeys),
    !.
requirement_declares_claim(ReqId, ClaimKey) :-
    requirement_inventory_status(ReqId, ClaimKey, _),
    !.
requirement_declares_claim(ReqId, ClaimKey) :-
    grounded_requirement_claim(ReqId, ClaimKey),
    !.

%% check_numeric_string_values(-Violations)
% Advisory: a property_value fact stores a numeric-looking value as a string
% where the comparison is numeric, because its operator orders values (lt,
% lte, gt, gte) or another fact on the same subject and property is typed int
% or number.  Strings compare only by equality and are never coerced, so such
% a fact silently drops out of numeric contradiction and feasibility checks.
% The finding names the fact and the typed value to use instead.
check_numeric_string_values(Violations) :-
    findall(Violation, numeric_string_value_violation(Violation), Unsorted),
    sort(Unsorted, Violations).

numeric_string_value_violation(violation(
    'numeric-string-value',
    FactId,
    Description,
    Suggestion,
    Source
)) :-
    kb:fact_property_tuple(FactId, Subject, Property, Op, string, Value, _Unit, _Scope, _Polarity),
    numeric_literal(Value, Literal, Number),
    numeric_string_context(FactId, Subject, Property, Op, Why),
    (   integer(Number)
    ->  TypedType = int, ValueField = value_int
    ;   TypedType = number, ValueField = value_number
    ),
    format(string(Description),
        "Fact ~w stores ~w.~w value \"~w\" as value_type string, but ~w; string values compare only by equality and are not converted to numbers",
        [FactId, Subject, Property, Literal, Why]),
    format(string(Suggestion),
        "Set value_type: ~w and ~w: ~w on ~w (replacing value_string) so the value takes part in numeric comparisons",
        [TypedType, ValueField, Number, FactId]),
    violation_source(FactId, fact, Source).

% A plain decimal literal: optional minus sign, digits, optional fraction.
numeric_literal(Value, Trimmed, Number) :-
    (   string(Value) -> Text = Value
    ;   atom(Value) -> atom_string(Value, Text)
    ),
    normalize_space(string(Trimmed), Text),
    string_codes(Trimmed, Codes),
    phrase(decimal_literal, Codes),
    number_string(Number, Trimmed).

decimal_literal --> optional_minus, decimal_digits, optional_fraction.

optional_minus --> "-", !.
optional_minus --> [].

decimal_digits --> [Digit], { code_type(Digit, digit) }, more_decimal_digits.

more_decimal_digits --> [Digit], { code_type(Digit, digit) }, !, more_decimal_digits.
more_decimal_digits --> [].

optional_fraction --> ".", !, decimal_digits.
optional_fraction --> [].

numeric_string_context(_, _, _, Op, Why) :-
    memberchk(Op, [lt, lte, gt, gte]),
    !,
    format(string(Why), "its operator ~w orders values numerically", [Op]).
numeric_string_context(_FactId, Subject, Property, _, Why) :-
    % FactId itself is string-typed, so it is never its own numeric peer.
    kb:fact_property_tuple(PeerId, Subject, Property, _, PeerType, _, _, _, _),
    kb:is_numeric_type(PeerType),
    !,
    format(string(Why), "~w types the same property as ~w", [PeerId, PeerType]).

%% check_req_status_vocabulary(-Violations)
% Rejects requirement statuses outside the canonical+legacy vocabulary.
% Requirement documents carrying ADR vocabulary (e.g. `status: accepted`)
% compile and pass schema validation, then silently fall out of
% current_req/1 — the proof ladder reports them not_applicable with no
% signal. This rule surfaces the vocabulary mismatch at check time instead.
canonical_req_statuses([open, in_progress, closed, retired]).
legacy_req_statuses([active, approved]).

check_req_status_vocabulary(Violations) :-
    findall(
        Violation,
        req_status_vocabulary_violation(Violation),
        Violations
    ).

req_status_vocabulary_violation(violation(
    'req-status-vocabulary',
    ReqId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(ReqId, req, Props),
    memberchk(status=RawStatus, Props),
    normalize_term_atom(RawStatus, StatusAtom),
    canonical_req_statuses(Canonical),
    legacy_req_statuses(Legacy),
    \+ (memberchk(StatusAtom, Canonical) ; memberchk(StatusAtom, Legacy)),
    format(string(Description), "Requirement status '~w' is not a current requirement status; it is silently excluded from the proof ladder", [StatusAtom]),
    format(string(Suggestion), "Set status to one of open, in_progress, closed, retired (legacy: active, approved). Use retired with retired_reason when the behavior no longer exists; to park a current requirement out of E2E-proof scope, use proof_exempt: true with proof_exempt_reason instead of an ADR status", []),
    violation_source(ReqId, req, Source).

%% check_retired_reason_missing(-Violations)
% A requirement with status retired no longer governs, so it must say why:
% retired_reason names why the behavior is gone. Without it a requirement
% could drop out of search, the proof ladder and every current-intent rule
% silently, the way proof_exempt needs proof_exempt_reason.
check_retired_reason_missing(Violations) :-
    findall(Violation, retired_reason_violation(Violation), Violations).

retired_reason_violation(violation(
    'retired-reason-missing',
    ReqId,
    Description,
    "Add retired_reason: why the behavior no longer exists, with the date or change that retired it. If the requirement still states current intent, set status back to closed or open",
    Source
)) :-
    kb_entity(ReqId, req, Props),
    requirement_status_atom(Props, retired),
    \+ retired_reason(Props, _),
    format(string(Description),
        "Requirement ~w is retired but states no retired_reason, so nothing records why it stopped governing",
        [ReqId]),
    violation_source(ReqId, req, Source).

%% retired_reason(+Props, -Reason)
% The non-blank retired_reason of a requirement.
retired_reason(Props, Reason) :-
    memberchk(retired_reason=Raw, Props),
    evidence_text(Raw, Text),
    normalize_space(string(Reason), Text),
    Reason \== "".

%% check_retired_owner_only(-Violations)
% A current fact, scenario or test whose every owning requirement is retired
% describes behavior that no longer exists, yet search and coverage still
% read it as current. Owners: the requirements that ground a fact
% (constrains, requires_property, requires_predicate, requires_rule), that
% specify a scenario (specified_by), and that a test verifies directly
% (verified_by, validates) or through a scenario it verifies. An owner that
% is superseded or deprecated is no current owner either, so a dependent
% whose owners mix retired with superseded or deprecated requirements is
% reported too; one with no retired owner is left to the supersession rules.
% Entities without any owner are left to the coverage and dangling rules.
check_retired_owner_only(Violations) :-
    findall(ReqId,
        (   kb_entity(ReqId, req, Props),
            requirement_status_atom(Props, retired)
        ),
        Retired0),
    sort(Retired0, Retired),
    % Only what a retired requirement owns can be owned by retired ones only.
    findall(Type-Id,
        (   member(ReqId, Retired),
            dependent_owner(Type, Id, ReqId)
        ),
        Dependents0),
    sort(Dependents0, Dependents),
    requirement_sets(_, Past),
    findall(Type-Id-Owners-Kind,
        (   member(Type-Id, Dependents),
            retired_only_dependent(Retired, Past, Type, Id, Owners, Kind)
        ),
        Found),
    maplist(retired_owner_only_violation, Found, Violations).

%% retired_only_dependent(+Retired, +Past, +Type, +Id, -Owners, -Kind)
% Id, a dependent of at least one retired requirement, has only owners that
% are retired, superseded or deprecated. Kind is retired when every owner is
% retired, and mixed when some are superseded or deprecated instead.
retired_only_dependent(Retired, Past, Type, Id, Owners, Kind) :-
    kb_entity(Id, Type, Props),
    live_dependent(Type, Props),
    findall(ReqId, dependent_owner(Type, Id, ReqId), Owners0),
    sort(Owners0, Owners),
    ord_subtract(Owners, Past, []),
    ord_subtract(Owners, Retired, NotRetired),
    retired_owners_kind(NotRetired, Kind).

retired_owners_kind([], retired).
retired_owners_kind([_|_], mixed).

%% live_dependent(+Type, +Props)
% A fact or scenario is archived once its status is deprecated (or a legacy
% archived, inactive or deleted); a test has no archived status, so every
% test is live until it is deleted or relinked.
live_dependent(Type, Props) :-
    (   Type == test
    ->  true
    ;   requirement_status_atom(Props, Status),
        \+ memberchk(Status, [deprecated, archived, inactive, deleted])
    ).

dependent_owner(fact, FactId, ReqId) :-
    member(Rel, [constrains, requires_property, requires_predicate, requires_rule]),
    kb_relationship(Rel, ReqId, FactId),
    kb_entity(ReqId, req, _).
dependent_owner(scenario, ScenarioId, ReqId) :-
    kb_relationship(specified_by, ReqId, ScenarioId),
    kb_entity(ReqId, req, _).
dependent_owner(test, TestId, ReqId) :-
    (   kb_relationship(verified_by, ReqId, TestId)
    ;   kb_relationship(validates, TestId, ReqId)
    ;   (   kb_relationship(verified_by, ScenarioId, TestId)
        ;   kb_relationship(validates, TestId, ScenarioId)
        ),
        kb_entity(ScenarioId, scenario, _),
        kb_relationship(specified_by, ReqId, ScenarioId)
    ),
    kb_entity(ReqId, req, _).

retired_owner_only_violation(Type-Id-Owners-Kind, violation(
    'retired-owner-only',
    Id,
    Description,
    Suggestion,
    Source,
    _{entityType: Type, owners: Owners}
)) :-
    atomic_list_concat(Owners, ', ', OwnerText),
    retired_owner_only_owners(Kind, OwnersText),
    format(string(Description),
        "Current ~w ~w is owned only by ~w (~w), so it describes behavior that no longer exists",
        [Type, Id, OwnersText, OwnerText]),
    retired_owner_only_suggestion(Type, Suggestion),
    violation_source(Id, Type, Source).

retired_owner_only_owners(retired, "retired requirements").
retired_owner_only_owners(mixed,
    "retired requirements and requirements that are superseded or deprecated").

retired_owner_only_suggestion(Type, Suggestion) :-
    (   Type == test
    ->  Suggestion = "Link the test to the current requirement or scenario whose behavior it still checks, or delete it (kb_delete) if that behavior is gone"
    ;   Suggestion = "Link it to the current requirement that took over this behavior, or archive it with status: deprecated"
    ).

%% check_strict_fact_shape(-Violations)
% Finds all strict facts (with fact_kind) that have malformed shape.
% Only checks facts with fact_kind present; legacy facts without fact_kind are ignored.
check_strict_fact_shape(Violations) :-
    findall(
        Violation,
        strict_fact_shape_violation(Violation),
        Violations0
    ),
    sort(Violations0, Violations).

strict_fact_shape_violation(violation(
    'strict-fact-shape',
    FactId,
    Description,
    Suggestion,
    Source
)) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=RawKind, Props),  % Only check facts with fact_kind
    normalize_term_atom(RawKind, Kind),   % Handle typed literals like ^^(subject, xsd:string)
    
    % Check for malformed shape based on fact kind
    (   Kind = subject
    ->  (   memberchk(subject_key=_, Props)
        ->  fail  % Well-formed, no violation
        ;   Description = "Subject fact missing required field: subject_key",
            Suggestion = "Add subject_key to define the subject domain key"
        )
    ;   Kind = property_value
    ->  property_value_shape_error(Props, Description),
        Suggestion = "Ensure property_value facts have subject_key, property_key, operator, value_type, and exactly one value field"
    ;   Kind = observation
    ->  fail  % Observation facts have no required fields beyond fact_kind
    ;   Kind = meta
    ->  fail  % Meta facts have no required fields beyond fact_kind
    ;   Kind = predicate_schema
    ->  predicate_schema_shape_error(Props, Description),
        Suggestion = "Ensure predicate_schema facts have predicate_name, predicate_arity, argument_names, and argument_types with matching arity"
    ;   Kind = predicate
    ->  predicate_shape_error(Props, Description),
        Suggestion = "Ensure predicate facts have predicate_name, non-empty predicate_args, canonical_key, and assert/deny polarity when present"
    ;   Kind = rule_schema
    ->  rule_schema_shape_error(Props, Description),
        Suggestion = "Ensure rule_schema facts declare rule_name plus same-length argument_names and argument_types"
    ;   Kind = rule
    ->  rule_shape_error(Props, Description),
        Suggestion = "Ensure rule facts contain a safe kibi.logic.v1 rule_ir, full rule_hash, rule_schema_id, rule_name, and semantic_key"
    ;   % Unknown fact_kind - report as malformed
        format(string(Description), "Unknown fact_kind: ~w", [Kind]),
        Suggestion = "Use one of: subject, property_value, observation, meta, predicate_schema, predicate, rule_schema, rule"
    ),
    
    (   memberchk(source=Source0, Props)
    ->  normalize_term_atom(Source0, Source)
    ;   Source = ""
    ).

% Each *_shape_error(+Props, -Message) gives the first problem of a fact of
% that kind, checking its fields in the order the messages list them, and
% fails when the fact is well formed.
property_value_shape_error(Props, Message) :-
    (   missing_field(Props, subject_key)
    ->  Message = "Property value fact missing required field: subject_key"
    ;   missing_field(Props, property_key)
    ->  Message = "Property value fact missing required field: property_key"
    ;   missing_field(Props, operator)
    ->  Message = "Property value fact missing required field: operator"
    ;   missing_field(Props, value_type)
    ->  Message = "Property value fact missing required field: value_type"
    ;   missing_value_field(Props)
    ->  Message = "Property value fact missing value field (value_string, value_int, value_number, value_bool, or value_set)"
    ;   findall(F, (member(F=_, Props), value_type_field(_, F)), [_, _|_])
    ->  Message = "Property value fact has multiple value fields (should have exactly one)"
    ;   memberchk(value_type=RawVT, Props),
        normalize_term_atom(RawVT, VT),
        \+ value_type_matches_field(VT, Props)
    ->  Message = "Property value fact value_type does not match value field"
    ).

missing_field(Props, Key) :- \+ memberchk(Key=_, Props).

missing_value_field(Props) :- \+ has_value_field(Props).

%% value_type_field(?ValueType, ?Field)
% The value field a property_value fact of ValueType stores its value in.
value_type_field(string, value_string).
value_type_field(int, value_int).
value_type_field(number, value_number).
value_type_field(bool, value_bool).
value_type_field(set, value_set).

has_value_field(Props) :-
    once(( value_type_field(_, Field), memberchk(Field=_, Props) )).

value_type_matches_field(ValueType, Props) :-
    value_type_field(ValueType, Field),
    memberchk(Field=_, Props).

predicate_schema_shape_error(Props, Message) :-
    (   missing_field(Props, predicate_name)
    ->  Message = "Predicate schema fact missing required field: predicate_name"
    ;   missing_field(Props, predicate_arity)
    ->  Message = "Predicate schema fact missing required field: predicate_arity"
    ;   missing_field(Props, argument_names)
    ->  Message = "Predicate schema fact missing required field: argument_names"
    ;   missing_field(Props, argument_types)
    ->  Message = "Predicate schema fact missing required field: argument_types"
    ;   schema_list_arity_mismatch(Props, argument_names)
    ->  Message = "Predicate schema fact argument_names length must match predicate_arity"
    ;   schema_list_arity_mismatch(Props, argument_types)
    ->  Message = "Predicate schema fact argument_types length must match predicate_arity"
    ).

schema_list_arity_mismatch(Props, Key) :-
    memberchk(predicate_arity=RawArity, Props),
    checks_normalize_integer(RawArity, Arity),
    memberchk(Key=RawList, Props),
    checks_normalize_atom_list(RawList, List),
    length(List, Count),
    Count =\= Arity.

predicate_shape_error(Props, Message) :-
    (   missing_field(Props, predicate_name)
    ->  Message = "Predicate fact missing required field: predicate_name"
    ;   missing_field(Props, predicate_args)
    ->  Message = "Predicate fact missing required field: predicate_args"
    ;   memberchk(predicate_args=RawArgs, Props),
        checks_normalize_atom_list(RawArgs, [])
    ->  Message = "Predicate fact predicate_args must be non-empty"
    ;   missing_field(Props, canonical_key)
    ->  Message = "Predicate fact missing required field: canonical_key"
    ;   memberchk(polarity=RawPolarity, Props),
        normalize_term_atom(RawPolarity, Polarity),
        \+ memberchk(Polarity, [assert, deny])
    ->  Message = "Predicate fact polarity must be assert or deny"
    ).

rule_schema_shape_error(Props, Message) :-
    (   missing_field(Props, rule_name)
    ->  Message = "Rule schema fact missing required field: rule_name"
    ;   missing_field(Props, argument_names)
    ->  Message = "Rule schema fact missing required field: argument_names"
    ;   missing_field(Props, argument_types)
    ->  Message = "Rule schema fact missing required field: argument_types"
    ;   memberchk(argument_names=RawNames, Props),
        memberchk(argument_types=RawTypes, Props),
        checks_normalize_atom_list(RawNames, Names),
        checks_normalize_atom_list(RawTypes, Types),
        \+ same_length(Names, Types)
    ->  Message = "Rule schema fact argument_names and argument_types must have equal lengths"
    ).

rule_shape_error(Props, Message) :-
    (   missing_field(Props, rule_ir)
    ->  Message = "Rule fact missing required field: rule_ir"
    ;   missing_field(Props, rule_hash)
    ->  Message = "Rule fact missing required field: rule_hash"
    ;   missing_field(Props, rule_schema_id)
    ->  Message = "Rule fact missing required field: rule_schema_id"
    ;   missing_field(Props, rule_name)
    ->  Message = "Rule fact missing required field: rule_name"
    ;   missing_field(Props, semantic_key)
    ->  Message = "Rule fact missing required field: semantic_key"
    ;   logic_rule_safety(Props, [_|_])
    ->  Message = "Rule fact rule_ir failed kibi.logic.v1 safety validation"
    ).

checks_normalize_integer(Raw, Integer) :-
    (   Raw = ^^(Value, _Type)
    ->  checks_normalize_integer(Value, Integer)
    ;   integer(Raw)
    ->  Integer = Raw
    ;   atom(Raw)
    ->  atom_number(Raw, Integer)
    ;   string(Raw)
    ->  number_string(Integer, Raw)
    ).

checks_normalize_atom_list(Raw, Atoms) :-
    (   Raw = ^^(Value, _Type)
    ->  checks_normalize_atom_list(Value, Atoms)
    ;   is_list(Raw)
    ->  maplist(normalize_term_atom, Raw, Atoms)
    ;   Atoms = []
    ).

%% check_domain_contradictions(-Violations)
% Finds all pairs of requirements with contradicting required properties.
check_domain_contradictions(Violations) :-
    check_domain_contradiction_witnesses(Witnesses),
    maplist(contradiction_witness_violation, Witnesses, Violations).

%% check_domain_contradictions_and_witnesses(-Violations, -Witnesses)
% Compute the contradiction witness graph once when a caller needs both the
% report violations and their exact evidence. The existing one-result
% predicates remain unchanged; this paired form avoids duplicate work in
% proof contexts without weakening any contradiction checks.
check_domain_contradictions_and_witnesses(Violations, Witnesses) :-
    check_domain_contradiction_witnesses(Witnesses),
    maplist(contradiction_witness_violation, Witnesses, Violations).

%% check_domain_contradiction_witnesses(-Witnesses)
% Exact, JSON-safe evidence for every strict-property, ground-predicate, and
% safe-rule contradiction result.  Rule overlap that cannot be proven or
% disproven remains status=unresolved rather than becoming consistency.
%
% kb_check, kb_coverage and the proof context each ask for every witness, so
% the result is memoized per KB generation, like the entity property memo.
% Inside an RDF transaction (the what-if staging) it is always recomputed.
check_domain_contradiction_witnesses(Witnesses) :-
    (   \+ rdf_db:rdf_active_transaction(_),
        kb:index_verification_key(domain_contradictions, Key)
    ->  (   kb:kb_contradiction_witness_memo(Key, Cached)
        ->  Witnesses = Cached
        ;   compute_domain_contradiction_witnesses(Computed),
            retractall(kb:kb_contradiction_witness_memo(_, _)),
            assertz(kb:kb_contradiction_witness_memo(Key, Computed)),
            Witnesses = Computed
        )
    ;   compute_domain_contradiction_witnesses(Witnesses)
    ).

compute_domain_contradiction_witnesses(Witnesses) :-
    findall(Witness, req_conflict_witness(_ReqA, _ReqB, Witness), GroundWitnesses),
    functional_predicate_declarations(Functional),
    findall(Witness, rule_contradiction_witness(Functional, Witness), RuleWitnesses),
    append(GroundWitnesses, RuleWitnesses, Witnesses0),
    sort(Witnesses0, Witnesses).

%% what_if_contradiction_witnesses(+Entries, -Witnesses)
% Contradiction witnesses for the KB as it would be after staging Entries,
% computed inside an RDF transaction that is always rolled back.  Entries are
% upsert(Type, Props, Relationships), relate(Relationships) or
% unrelate(Relationships) (compiled edges the plan removes) terms, with
% relationships as rel(Type, From, To, Metadata).  Staging validates entities
% and relationships exactly as a commit would, so an invalid plan raises the
% same error here before anything is written.  See what_if_analysis/2 for the
% before/after comparison that also covers scenario feasibility.
what_if_contradiction_witnesses(Entries, Witnesses) :-
    what_if_analysis(Entries, Analysis),
    Witnesses = Analysis.witnesses.

what_if_contradiction_witnesses_json(Entries, JsonString) :-
    what_if_contradiction_witnesses(Entries, Witnesses),
    with_output_to(string(JsonString), json_write_dict(current_output, Witnesses, [width(0)])).

%% what_if_analysis(+Entries, -Analysis)
% Compare the current KB with the KB after staging Entries (rolled back).
% Both sides cover domain contradictions (property, predicate and rule
% witnesses) and scenario infeasibility witnesses (kind scenario_feasibility).
% Analysis is a dict with
%   witnesses   staged contradiction witnesses (what_if_contradiction_witnesses/2)
%   before      every witness of the current KB
%   after       every witness of the staged KB
%   introduced  after-witnesses with no matching current witness
%   removed     current witnesses the plan resolves
%   unchanged   after-witnesses that already existed
% Witnesses are matched by kind, status, requirements, facts and scenario, so
% rewording a fact's prose does not make an existing conflict look new.
% The entity index is not transactional, so every staged id is re-indexed
% from the restored store.
what_if_analysis(Entries, Analysis) :-
    findall(Id, (member(Entry, Entries), what_if_entry_id(Entry, Id)), Ids0),
    sort(Ids0, Ids),
    with_kb_mutex(
        call_cleanup(
            (   checks:what_if_witnesses(BeforeContradictions, BeforeInfeasible),
                catch(
                    rdf_transaction((
                        checks:what_if_stage(Entries),
                        checks:what_if_witnesses(StagedContradictions, StagedInfeasible),
                        throw(kibi_what_if_result(StagedContradictions, StagedInfeasible))
                    )),
                    kibi_what_if_result(AfterContradictions, AfterInfeasible),
                    true
                )
            ),
            forall(member(Id, Ids), kb:kb_refresh_entity_index(Id))
        )
    ),
    append(BeforeContradictions, BeforeInfeasible, Before),
    append(AfterContradictions, AfterInfeasible, After),
    include(what_if_witness_absent(Before), After, Introduced),
    include(what_if_witness_absent(After), Before, Removed),
    exclude(what_if_witness_absent(Before), After, Unchanged),
    Analysis = _{
        witnesses: AfterContradictions,
        before: Before,
        after: After,
        introduced: Introduced,
        removed: Removed,
        unchanged: Unchanged
    }.

what_if_analysis_json(Entries, JsonString) :-
    what_if_analysis(Entries, Analysis),
    with_output_to(string(JsonString), json_write_dict(current_output, Analysis, [width(0)])).

what_if_witnesses(Contradictions, Infeasible) :-
    check_domain_contradiction_witnesses(Contradictions),
    findall(Witness, scenario_infeasibility_witness(Witness), Infeasible0),
    sort(Infeasible0, Infeasible).

scenario_infeasibility_witness(_{
    kind: scenario_feasibility,
    status: infeasible,
    requirements: ReqIds,
    scenario: ScenarioId,
    assumedFacts: AssumedFacts,
    requirementFacts: ReqFacts,
    reason: ReasonText
}) :-
    infeasible_scenario(ScenarioId, ReqIds, AssumedFacts, ReqFacts, Reason),
    atomic_list_concat(AssumedFacts, ', ', AssumedText),
    atomic_list_concat(ReqIds, ', ', ReqText),
    atomic_list_concat(ReqFacts, ', ', ReqFactText),
    format(string(ReasonText),
        "Scenario ~w expects success but assumes ~w, which ~w forbids via ~w: ~w",
        [ScenarioId, AssumedText, ReqText, ReqFactText, Reason]).

what_if_witness_absent(Witnesses, Witness) :-
    what_if_witness_key(Witness, Key),
    \+ ( member(Other, Witnesses), what_if_witness_key(Other, Key) ).

what_if_witness_key(Witness, key(Kind, Status, Requirements, Facts, Scenario)) :-
    witness_field(Witness, kind, Kind),
    witness_field(Witness, status, Status),
    witness_field(Witness, requirements, Requirements),
    witness_field(Witness, scenario, Scenario),
    findall(FactId,
        (   member(Side, [left, right]),
            get_dict(Side, Witness, SideDict),
            is_dict(SideDict),
            get_dict(factId, SideDict, FactId)
        ;   member(Field, [assumedFacts, requirementFacts]),
            get_dict(Field, Witness, FieldFacts),
            member(FactId, FieldFacts)
        ),
        Facts0),
    sort(Facts0, Facts).

witness_field(Witness, Field, Value) :-
    (   get_dict(Field, Witness, Value0) -> Value = Value0 ; Value = none ).

what_if_entry_id(upsert(_, Props, _), Id) :- memberchk(id=Id, Props).
what_if_entry_id(upsert(_, _, Rels), Id) :- what_if_relationship_id(Rels, Id).
what_if_entry_id(relate(Rels), Id) :- what_if_relationship_id(Rels, Id).
what_if_entry_id(unrelate(Rels), Id) :- what_if_relationship_id(Rels, Id).

what_if_relationship_id(Rels, Id) :-
    member(rel(_, From, To, _), Rels),
    member(Id, [From, To]).

% Entities first, then every relationship, so a step may relate to an entity
% that a later step of the same plan creates.
what_if_stage(Entries) :-
    forall(member(upsert(Type, Props, _), Entries),
        kb_assert_entity_no_audit(Type, Props)),
    forall(
        (   member(Entry, Entries),
            (Entry = upsert(_, _, Rels) ; Entry = relate(Rels))
        ),
        what_if_stage_relationships(Rels)),
    forall(member(unrelate(Rels), Entries),
        what_if_retract_relationships(Rels)).

what_if_retract_relationships(Rels) :-
    forall(member(rel(Type, From, To, _), Rels),
        kb_retract_relationship_no_audit(Type, From, To)).

what_if_stage_relationships(Rels) :-
    forall(member(rel(Type, From, To, Metadata), Rels),
        kb_assert_relationship_no_audit(Type, From, To, Metadata)).

contradiction_witness_violation(Witness, violation(
    'domain-contradictions',
    EntityId,
    Description,
    Suggestion,
    ""
)) :-
    Witness.requirements = [ReqA, ReqB],
    format(string(EntityId), "~w/~w", [ReqA, ReqB]),
    (   Witness.kind == rule
    ->  Description = Witness.reason,
        Suggestion = "Align the opposing rule heads, separate their scopes, or add an explicit supersedes relationship"
    ;   format(string(Description), "~w [strict-readiness: contradiction-ready]", [Witness.reason]),
        Suggestion = "Supersede one requirement or align both to the same canonical logical term"
    ).

% Each unordered pair of (requirement, rule fact) endpoints is compared once,
% ordered by the requirement-fact pair: ordering requirements and facts
% independently would never compare REQ-A->FACT-Z with REQ-Z->FACT-A.
%
% Only current requirements with requires_rule links can pair, so the pairs
% are drawn from that list (in current_req/1 order, each with its rule links
% in relationship order) rather than from every pair of current
% requirements; solutions and their order are unchanged.
opposing_rule_requirement_facts(ReqA, ReqB, FactA, FactB, RuleA, RuleB) :-
    rule_requirement_links(Links),
    member(ReqA-RulesA, Links),
    member(ReqB-RulesB, Links),
    ReqA \== ReqB,
    member(FactA-RuleA, RulesA),
    member(FactB-RuleB, RulesB),
    % mutalog-disable-next-line compare: equal endpoints need ReqA == ReqB, which is excluded above
    ReqA-FactA @< ReqB-FactB.

% Each requirement's rule facts with their parsed rules, read once rather
% than once per pair: a link to a fact that is not a rule, or whose rule does
% not parse, never pairs.
rule_requirement_links(Links) :-
    findall(ReqId-Rules,
            ( kb:current_req(ReqId),
              findall(FactId-Rule,
                      ( kb_relationship(requires_rule, ReqId, FactId),
                        rule_fact_rule(FactId, Rule) ),
                      Rules),
              % mutalog-disable-next-line goal_true,literal: a requirement without rules never pairs; this only prunes
              Rules \== [] ),
            Links).

rule_fact_rule(FactId, Rule) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=Kind, Props),
    % mutalog-disable-next-line goal_true: only a rule fact carries a rule body to decode
    normalize_term_atom(Kind, rule),
    logic_rule_from_props(Props, Rule).

rule_contradiction_witness(Functional, Witness) :-
    opposing_rule_requirement_facts(ReqA, ReqB, FactA, FactB, RuleA, RuleB),
    logic_rule_conflict_witness(RuleA, RuleB, Functional, InternalWitness),
    InternalWitness.status \= disjoint,
    rule_conflict_side(ReqA, FactA, Left),
    rule_conflict_side(ReqB, FactB, Right),
    rule_comparison_evidence(InternalWitness, Comparison),
    format(string(Reason), "Rule conflict (~w) between ~w and ~w", [InternalWitness.status, ReqA, ReqB]),
    Witness = _{
        kind: rule,
        status: InternalWitness.status,
        requirements: [ReqA, ReqB],
        reason: Reason,
        left: Left,
        right: Right,
        comparison: Comparison
    }.

%% check_rule_key_arguments_missing(-Violations)
% Advisory: an opposing rule pair that stays unresolved only because a body
% predicate declares no key_arguments.  Without the declaration the
% predicate is multivalued, so atoms of the two bodies are never read as the
% same fact; declaring the listed key positions would decide the pair.  The
% finding names the requirements, the rule facts, the predicate
% (namespace:name/arity) and the deciding key positions (with argument names
% when a predicate_schema exists).  It never claims the predicate is
% functional: a genuinely multivalued predicate should stay undeclared.
check_rule_key_arguments_missing(Violations) :-
    functional_predicate_declarations(Functional),
    findall(Violation, rule_key_arguments_missing_violation(Functional, Violation), Unsorted),
    sort(Unsorted, Violations).

rule_key_arguments_missing_violation(Functional, violation(
    'rule-key-arguments-missing',
    EntityId,
    Description,
    Suggestion,
    ""
)) :-
    opposing_rule_requirement_facts(ReqA, ReqB, FactA, FactB, RuleA, RuleB),
    logic_rule_missing_keys(RuleA, RuleB, Functional, Missing),
    member(missing_keys(Namespace, Name, Arity, KeySets), Missing),
    format(string(EntityId), "~w/~w", [ReqA, ReqB]),
    maplist(key_set_text(Namespace, Name, Arity), KeySets, KeyTexts),
    atomic_list_concat(KeyTexts, ' or ', KeyText),
    format(string(Description),
        "Opposing rules ~w (~w) and ~w (~w) stay unresolved because predicate ~w:~w/~w declares no key_arguments; declaring key_arguments ~w would decide the pair",
        [FactA, ReqA, FactB, ReqB, Namespace, Name, Arity, KeyText]),
    format(string(Suggestion),
        "If the remaining arguments of ~w:~w/~w are determined by ~w, add key_arguments to its predicate_schema fact; if the predicate is genuinely multivalued, leave it undeclared and accept the unresolved result",
        [Namespace, Name, Arity, KeyText]).

key_set_text(Namespace, Name, Arity, Keys, Text) :-
    (   kb:predicate_schema(_, Namespace, Name, Arity, ArgumentNames, _),
        length(ArgumentNames, Arity)
    ->  findall(ArgumentName, (member(Position, Keys), nth1(Position, ArgumentNames, ArgumentName)), Names),
        atomic_list_concat(Names, ', ', NameText),
        format(atom(Text), '[~w]', [NameText])
    ;   atomic_list_concat(Keys, ', ', PositionText),
        format(atom(Text), '[positions ~w]', [PositionText])
    ).

rule_conflict_side(ReqId, FactId, Side) :-
    evidence_entity_source(ReqId, req, RequirementSource),
    kb_entity(FactId, fact, Props),
    evidence_property_text(Props, source, FactSource),
    evidence_property_text(Props, claim_key, ClaimKey),
    evidence_property_text(Props, claim_text, ClaimText),
    evidence_property_text(Props, rule_hash, RuleHash),
    evidence_property_text(Props, semantic_key, SemanticKey),
    evidence_property_text(Props, rule_ir, RuleIr),
    evidence_property_integer(Props, claim_span_start, ClaimSpanStart),
    evidence_property_integer(Props, claim_span_end, ClaimSpanEnd),
    Side = _{
        requirementId: ReqId,
        requirementSource: RequirementSource,
        factId: FactId,
        factSource: FactSource,
        claimKey: ClaimKey,
        claimText: ClaimText,
        claimSpan: _{start: ClaimSpanStart, end: ClaimSpanEnd},
        ruleHash: RuleHash,
        semanticKey: SemanticKey,
        ruleIr: RuleIr
    }.

rule_comparison_evidence(Internal, Evidence) :-
    term_string(Internal.head_a, HeadA, [quoted(true), max_depth(0)]),
    term_string(Internal.head_b, HeadB, [quoted(true), max_depth(0)]),
    term_string(Internal.body_a, BodyA, [quoted(true), max_depth(0)]),
    term_string(Internal.body_b, BodyB, [quoted(true), max_depth(0)]),
    term_string(Internal.scope_a, ScopeA, [quoted(true), max_depth(0)]),
    term_string(Internal.scope_b, ScopeB, [quoted(true), max_depth(0)]),
    Evidence = _{
        modalityA: Internal.modality_a,
        modalityB: Internal.modality_b,
        headA: HeadA,
        headB: HeadB,
        bodyA: BodyA,
        bodyB: BodyB,
        scopeA: ScopeA,
        scopeB: ScopeB,
        validFromA: Internal.valid_from_a,
        validToA: Internal.valid_to_a,
        validFromB: Internal.valid_from_b,
        validToB: Internal.valid_to_b,
        ruleSchemaA: Internal.rule_schema_a,
        ruleSchemaB: Internal.rule_schema_b
    }.

evidence_entity_source(EntityId, Type, Source) :-
    kb_entity(EntityId, Type, Props),
    evidence_property_text(Props, source, Source).

evidence_property_text(Props, Key, Text) :-
    (memberchk(Key=Raw, Props) -> evidence_term_text(Raw, Text) ; Text = '').

evidence_property_integer(Props, Key, Integer) :-
    (memberchk(Key=Raw, Props), checks_normalize_integer(Raw, Integer) -> true ; Integer = -1).

evidence_term_text(Raw, Text) :-
    (   Raw = ^^(Value, _Type)
    ->  evidence_term_text(Value, Text)
    ;   Raw = literal(type(_, Value))
    ->  evidence_term_text(Value, Text)
    ;   atom(Raw)
    ->  Text = Raw
    ;   string(Raw)
    ->  atom_string(Text, Raw)
    ;   term_string(Raw, String), atom_string(Text, String)
    ).

%% check_strict_req_fact_pairing(-Violations)
% Finds current requirements attempting strict-lane modeling with incomplete
% subject/property pairing or wrong-lane fact targets.
check_strict_req_fact_pairing(Violations) :-
    findall(
        Violation,
        strict_req_fact_pairing_violation(Violation),
        Violations0
    ),
    sort(Violations0, Violations).

strict_req_fact_pairing_violation(violation(
    'strict-req-fact-pairing',
    ReqId,
    Description,
    Suggestion,
    Source
)) :-
    strict_req_fact_pairing_issue(ReqId, Description, Suggestion),
    violation_source(ReqId, req, Source).

strict_req_fact_pairing_issue(
    ReqId,
    Description,
    "Add a property_value fact via requires_property for the same subject_key, or link requires_predicate to a fact_kind: predicate fact about that subject_key (its subject argument or its subject_key)"
) :-
    kb:current_req(ReqId),
    kb_relationship(constrains, ReqId, SubjectFactId),
    kb:fact_subject_key(SubjectFactId, SubjectKey),
    \+ kb:effective_req_property_fact(
        ReqId,
        SubjectKey,
        _PropertyFactId,
        _PropertyKey,
        _Operator,
        _ValueType,
        _Value,
        _Unit,
        _Scope,
        _Polarity,
        _ValidFrom,
        _ValidTo
    ),
    \+ strict_req_predicate_grounds_subject(ReqId, SubjectKey),
    format(
        string(Description),
        "Requirement constrains ~w (~w) but has no matching strict requires_property fact and no requires_predicate fact about that subject",
        [SubjectFactId, SubjectKey]
    ).

strict_req_fact_pairing_issue(
    ReqId,
    Description,
    "Add a subject fact via constrains for the same subject_key or remove the mismatched requires_property link"
) :-
    kb:current_req(ReqId),
    kb_relationship(requires_property, ReqId, PropertyFactId),
    kb:fact_property_tuple(
        PropertyFactId,
        SubjectKey,
        _PropertyKey,
        _Operator,
        _ValueType,
        _Value,
        _Unit,
        _Scope,
        _Polarity
    ),
    \+ kb:effective_req_property_fact(
        ReqId,
        SubjectKey,
        PropertyFactId,
        _MatchedPropertyKey,
        _MatchedOperator,
        _MatchedValueType,
        _MatchedValue,
        _MatchedUnit,
        _MatchedScope,
        _MatchedPolarity,
        _MatchedValidFrom,
        _MatchedValidTo
    ),
    format(
        string(Description),
        "Requirement requires_property ~w (~w) but has no matching strict subject fact via constrains",
        [PropertyFactId, SubjectKey]
    ).

strict_req_fact_pairing_issue(
    ReqId,
    Description,
    "Use a subject fact with constrains for contradiction-safe semantics; keep non-subject facts out of strict pairing"
) :-
    kb:current_req(ReqId),
    kb_relationship(constrains, ReqId, FactId),
    strict_req_fact_pairing_fact_kind(FactId, Kind),
    Kind \= subject,
    strict_req_fact_pairing_kind_label(Kind, KindLabel),
    format(
        string(Description),
        "Requirement links ~w via constrains using ~w; contradiction-safe constrains links must target subject facts",
        [FactId, KindLabel]
    ).

strict_req_fact_pairing_issue(
    ReqId,
    Description,
    "Use a property_value fact with requires_property for contradiction-safe semantics; keep non-property facts out of strict pairing"
) :-
    kb:current_req(ReqId),
    kb_relationship(requires_property, ReqId, FactId),
    strict_req_fact_pairing_fact_kind(FactId, Kind),
    Kind \= property_value,
    strict_req_fact_pairing_kind_label(Kind, KindLabel),
    format(
        string(Description),
        "Requirement links ~w via requires_property using ~w; contradiction-safe requires_property links must target property_value facts",
        [FactId, KindLabel]
    ).

strict_req_fact_pairing_fact_kind(FactId, Kind) :-
    kb_entity(FactId, fact, Props),
    (   memberchk(fact_kind=RawKind, Props)
    ->  normalize_term_atom(RawKind, Kind)
    ;   Kind = legacy
    ).

%% strict_req_predicate_grounds_subject(+ReqId, +SubjectKey)
% A requirement that constrains a subject fact may ground its claim through
% requires_predicate instead of requires_property (kb_model's replacementPlan
% swaps one for the other). The predicate pairs with the subject when it is
% about that subject_key: its own subject_key names it (kb_model sets it for
% schemas whose arguments name no subject), or the argument its schema names
% `subject` holds it, wherever that argument sits. A predicate without a
% project-local schema and without subject_key keeps the catalog convention
% of the subject as its first argument.
strict_req_predicate_grounds_subject(ReqId, SubjectKey) :-
    kb:effective_req_predicate(ReqId, FactId, Namespace, Name, Args, _Polarity),
    predicate_fact_subject_key(FactId, Namespace, Name, Args, PredicateSubject),
    PredicateSubject == SubjectKey,
    !.

%% predicate_fact_subject_key(+FactId, +Namespace, +Name, +Args, -SubjectKey)
% The subject a predicate fact is about; at most one answer per fact.
predicate_fact_subject_key(FactId, _Namespace, _Name, _Args, SubjectKey) :-
    kb_entity(FactId, fact, Props),
    memberchk(subject_key=Raw, Props),
    !,
    normalize_term_atom(Raw, SubjectKey).
predicate_fact_subject_key(_FactId, Namespace, Name, Args, SubjectKey) :-
    length(Args, Arity),
    kb:predicate_schema(_SchemaId, Namespace, Name, Arity, ArgumentNames, _Types),
    !,
    nth1(Position, ArgumentNames, subject),
    nth1(Position, Args, SubjectKey).
predicate_fact_subject_key(_FactId, _Namespace, _Name, [SubjectKey|_], SubjectKey).

strict_req_fact_pairing_kind_label(legacy, "a legacy fact without fact_kind").
strict_req_fact_pairing_kind_label(Kind, Label) :-
    Kind \== legacy,
    format(string(Label), "a fact_kind=~w fact", [Kind]).

%% check_strict_readiness(-Violations)
% Reports current strict-readiness levels for requirements that are still not
% contradiction-ready. Each requirement has exactly one level: the first
% strict_readiness_level/2 clause that holds, so the level is computed before
% it is compared. Legacy and prose-only requirements remain audit-only and
% are intentionally not treated as contradictions.
check_strict_readiness(Violations) :-
    findall(
        Violation,
        strict_readiness_violation(Violation),
        Violations0
    ),
    sort(Violations0, Violations).

strict_readiness_violation(violation(
    'strict-readiness',
    ReqId,
    Description,
    Suggestion,
    Source
)) :-
    strict_readiness_issue(ReqId, Description, Suggestion),
    violation_source(ReqId, req, Source).

strict_readiness_issue(
    ReqId,
    "Strict readiness: not-ready (prose-only). Requirement has no fact links, so contradiction checks skip it.",
    "Add a subject fact via constrains and a property_value fact via requires_property to model contradiction-safe semantics"
) :-
    kb_entity(ReqId, req, _),
    strict_readiness_level(ReqId, Level),
    Level == prose_only.

strict_readiness_issue(
    ReqId,
    "Strict readiness: not-ready (traceable). Requirement is linked to facts only through legacy or non-strict links, so contradiction checks skip it.",
    "Replace prose or legacy fact links with a subject fact via constrains and a property_value fact via requires_property"
) :-
    kb_entity(ReqId, req, _),
    strict_readiness_level(ReqId, Level),
    Level == traceable.

strict_readiness_issue(
    ReqId,
    Description,
    "Add a matching property_value fact via requires_property for the same subject_key, or link requires_predicate to a predicate fact about that subject_key (its subject argument or its subject_key)"
) :-
    kb_entity(ReqId, req, _),
    strict_readiness_level(ReqId, Level),
    Level == has_subject,
    strict_readiness_primary_subject(ReqId, SubjectFactId, SubjectKey),
    format(
        string(Description),
        "Strict readiness: not-ready (has-subject). Requirement constrains ~w (~w) but has no matching strict requires_property fact and no requires_predicate fact about that subject, so contradiction checks skip it.",
        [SubjectFactId, SubjectKey]
    ).

strict_readiness_issue(
    ReqId,
    "Strict readiness: not-ready (strict-ready). Requirement has strict subject and property facts but no contradiction-ready matched pair, so contradiction checks still skip it.",
    "Ensure constrains and requires_property use the same subject_key, and keep the requirement current if it should participate in contradiction checks"
) :-
    kb_entity(ReqId, req, _),
    strict_readiness_level(ReqId, Level),
    Level == strict_ready.

strict_readiness_level(ReqId, contradiction_ready) :-
    kb:current_req(ReqId),
    kb:effective_req_property_fact(
        ReqId,
        _SubjectKey,
        _FactId,
        _PropertyKey,
        _Operator,
        _ValueType,
        _Value,
        _Unit,
        _Scope,
        _Polarity,
        _ValidFrom,
        _ValidTo
    ),
    !.
strict_readiness_level(ReqId, contradiction_ready) :-
    kb:current_req(ReqId),
    strict_readiness_primary_subject(ReqId, _SubjectFactId, SubjectKey),
    strict_req_predicate_grounds_subject(ReqId, SubjectKey),
    !.
strict_readiness_level(ReqId, strict_ready) :-
    strict_readiness_has_strict_subject(ReqId),
    strict_readiness_has_strict_property(ReqId),
    !.
strict_readiness_level(ReqId, has_subject) :-
    strict_readiness_has_strict_subject(ReqId),
    !.
strict_readiness_level(ReqId, traceable) :-
    strict_readiness_has_fact_link(ReqId),
    !.
strict_readiness_level(_ReqId, prose_only).

%% check_predicate_verifiability(-Violations)
% Finds requirements whose requires_predicate links do not target ground
% predicate facts. This keeps ontology-lane prose from looking modeled when the
% target is still a legacy, observation, meta, schema, or strict-property fact.
check_predicate_verifiability(Violations) :-
    findall(
        Violation,
        predicate_verifiability_violation(Violation),
        Violations0
    ),
    sort(Violations0, Violations).

predicate_verifiability_violation(violation(
    'predicate-verifiability',
    ReqId,
    Description,
    "Apply kb_suggest_predicates and link requires_predicate to a fact_kind: predicate fact, or record a review:ontology-gap observation when no predicate fits",
    Source
)) :-
    kb:current_req(ReqId),
    kb_relationship(requires_predicate, ReqId, FactId),
    kb_entity(FactId, fact, Props),
    predicate_verifiability_fact_kind(Props, Kind),
    Kind \= predicate,
    predicate_verifiability_kind_label(Kind, KindLabel),
    format(
        string(Description),
        "Requirement uses requires_predicate ~w but target is ~w, not fact_kind=predicate",
        [FactId, KindLabel]
    ),
    violation_source(ReqId, req, Source).

predicate_verifiability_fact_kind(Props, Kind) :-
    (   memberchk(fact_kind=RawKind, Props)
    ->  normalize_term_atom(RawKind, Kind)
    ;   Kind = legacy
    ).

predicate_verifiability_kind_label(legacy, "a legacy fact without fact_kind").
predicate_verifiability_kind_label(Kind, Label) :-
    Kind \== legacy,
    format(string(Label), "fact_kind=~w", [Kind]).

%% check_logic_coverage(-Violations)
% Validates explicitly declared atomic requirement claim manifests. Legacy
% requirements without logic_claims remain eligible for gradual backfill. A
% modeled proposition must be grounded exactly once; ambiguous, ontology-gap,
% and missing propositions remain explicit unresolved inventory states and are
% not required to have a ground fact (missing is reported by semantic
% completeness).
check_logic_coverage(Violations) :-
    findall(Violation, logic_coverage_violation(Violation), Violations0),
    sort(Violations0, Violations).

logic_coverage_violation(violation(
    'logic-coverage',
    ReqId,
    Description,
    "Ground every declared claim with a property_value, predicate, or rule fact via its typed relationship, preserving the same claim_key",
    Source
)) :-
    kb:current_req(ReqId),
    requirement_logic_claims(ReqId, ClaimKeys),
    member(ClaimKey, ClaimKeys),
    claim_requires_grounding(ReqId, ClaimKey),
    \+ grounded_requirement_claim(ReqId, ClaimKey),
    format(
        string(Description),
        "Requirement declares logical claim ~w but has no matching ground fact",
        [ClaimKey]
    ),
    violation_source(ReqId, req, Source).

logic_coverage_violation(violation(
    'logic-coverage',
    ReqId,
    Description,
    "Keep ontology gaps, ambiguities, and missing interpretations unresolved; only modeled propositions may have logical ground facts",
    Source
)) :-
    kb:current_req(ReqId),
    requirement_inventory_status(ReqId, ClaimKey, Status),
    memberchk(Status, [ambiguous, ontology_gap, missing]),
    grounded_requirement_claim(ReqId, ClaimKey),
    format(
        string(Description),
        "Requirement grounds unresolved ~w proposition ~w",
        [Status, ClaimKey]
    ),
    violation_source(ReqId, req, Source).

logic_coverage_violation(violation(
    'logic-coverage',
    ReqId,
    Description,
    "Keep a one-to-one mapping between each atomic claim key and its linked ground fact; split compound clauses before grounding",
    Source
)) :-
    kb:current_req(ReqId),
    grounded_requirement_claim_fact(ReqId, ClaimKey, FactA),
    grounded_requirement_claim_fact(ReqId, ClaimKey, FactB),
    FactA @< FactB,
    format(
        string(Description),
        "Requirement grounds logical claim ~w more than once through ~w and ~w",
        [ClaimKey, FactA, FactB]
    ),
    violation_source(ReqId, req, Source).

logic_coverage_violation(violation(
    'logic-coverage',
    ReqId,
    Description,
    "Remove punctuation or wording variants from the atomic inventory and keep one claim key for each distinct logical term",
    Source
)) :-
    kb:current_req(ReqId),
    grounded_requirement_claim_fact(ReqId, ClaimA, FactA),
    grounded_requirement_claim_fact(ReqId, ClaimB, FactB),
    ClaimA \= ClaimB,
    % mutalog-disable-next-line compare: one fact has one claim key, so FactA == FactB never passes ClaimA \= ClaimB
    FactA @< FactB,
    logical_ground_signature(FactA, Signature),
    logical_ground_signature(FactB, Signature),
    format(
        string(Description),
        "Requirement declares duplicate logical ground term ~w through claim keys ~w and ~w",
        [Signature, ClaimA, ClaimB]
    ),
    violation_source(ReqId, req, Source).

logic_coverage_violation(violation(
    'logic-coverage',
    ReqId,
    Description,
    "Append the linked fact claim_key to the requirement logic_claims manifest, or remove the stale logical link",
    Source
)) :-
    kb:current_req(ReqId),
    requirement_logic_claims(ReqId, ClaimKeys),
    grounded_requirement_claim(ReqId, ClaimKey),
    \+ memberchk(ClaimKey, ClaimKeys),
    format(
        string(Description),
        "Requirement links ground logical claim ~w but omits it from logic_claims",
        [ClaimKey]
    ),
    violation_source(ReqId, req, Source).

requirement_logic_claims(ReqId, ClaimKeys) :-
    kb_entity(ReqId, req, Props),
    memberchk(logic_claims=RawClaimKeys, Props),
    kb:normalize_term_atom_list(RawClaimKeys, ClaimKeys).

claim_requires_grounding(ReqId, ClaimKey) :-
    requirement_inventory_status(ReqId, ClaimKey, modeled),
    !.
claim_requires_grounding(ReqId, ClaimKey) :-
    \+ requirement_inventory_status(ReqId, ClaimKey, _).

requirement_inventory_status(ReqId, ClaimKey, Status) :-
    kb_entity(ReqId, req, Props),
    memberchk(semantic_inventory=RawInventory, Props),
    inventory_entries(RawInventory, Entries),
    member(Entry, Entries),
    checks_inventory_entry_field(Entry, claim_key, RawClaimKey),
    kb:normalize_term_atom(RawClaimKey, ClaimKey),
    inventory_entry_status(Entry, Status).

checks_inventory_entry_field(Entry, Key, Value) :-
    (   is_dict(Entry)
    ->  get_dict(Key, Entry, Value)
    ;   is_list(Entry),
        memberchk(Key=Value, Entry)
    ).

grounded_requirement_claim(ReqId, ClaimKey) :-
    grounded_requirement_claim_fact(ReqId, ClaimKey, _FactId).

grounded_requirement_claim_fact(ReqId, ClaimKey, FactId) :-
    kb_relationship(requires_property, ReqId, FactId),
    ground_fact_claim_key(FactId, property_value, ClaimKey).
grounded_requirement_claim_fact(ReqId, ClaimKey, FactId) :-
    kb_relationship(requires_predicate, ReqId, FactId),
    ground_fact_claim_key(FactId, predicate, ClaimKey).
grounded_requirement_claim_fact(ReqId, ClaimKey, FactId) :-
    kb_relationship(requires_rule, ReqId, FactId),
    ground_fact_claim_key(FactId, rule, ClaimKey).

ground_fact_claim_key(FactId, ExpectedKind, ClaimKey) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, ExpectedKind),
    memberchk(claim_key=RawClaimKey, Props),
    normalize_term_atom(RawClaimKey, ClaimKey),
    memberchk(claim_text=RawClaimText, Props),
    normalize_term_atom(RawClaimText, ClaimText),
    ClaimText \= ''.

%% check_rule_safety(-Violations)
% Every stored rule must decode through the closed Logic IR vocabulary and
% pass the independent Prolog-side safety checks.
check_rule_safety(Violations) :-
    findall(Violation, rule_safety_violation(Violation), Raw),
    sort(Raw, Violations).

rule_safety_violation(violation(
    'rule-safety',
    FactId,
    Description,
    "Use kibi.logic.v1 typed IR; remove raw Prolog, unsafe variables, or unstratified negation",
    Source
)) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule),
    logic_rule_safety(Props, Errors),
    Errors \= [],
    format(string(Description), "Rule fact ~w failed safety validation: ~w", [FactId, Errors]),
    violation_source(FactId, fact, Source).

% Local rule checks cannot detect a negation cycle spanning multiple facts.
% Run the finite dependency-graph check over the complete stored rule set and
% report each participating negated rule as infrastructure-grade unsafe IR.
rule_safety_violation(violation(
    'rule-safety',
    FactId,
    "Stored rules contain an unstratified negation dependency cycle",
    "Separate the negated dependency into strata or replace it with an explicit closed-world fact",
    Source
)) :-
    findall(Rule, stored_rule_term(Rule), Rules),
    \+ logic_rules_stratified(Rules),
    stored_rule_fact(FactId, _Props, Rule),
    rule_contains_negation(Rule),
    violation_source(FactId, fact, Source).

stored_rule_term(Rule) :-
    kb_entity(_FactId, fact, Props),
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule),
    logic_rule_from_props(Props, Rule).

stored_rule_fact(FactId, Props, Rule) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule),
    logic_rule_from_props(Props, Rule).

rule_contains_negation(rule(_, _, _Head, Body, Exceptions, _Scope, _From, _To, _Schema, _Variables)) :-
    ( expression_contains_negation(Body)
    ; member(Exception, Exceptions), expression_contains_negation(Exception)
    ),
    !.

expression_contains_negation(not(_)).
expression_contains_negation(all(Items)) :- member(Item, Items), expression_contains_negation(Item).
expression_contains_negation(any(Items)) :- member(Item, Items), expression_contains_negation(Item).

%% check_rule_verifiability(-Violations)
% A requires_rule edge is meaningful only when it reaches a rule fact whose
% schema endpoint exists and whose rule IR is safe.
check_rule_verifiability(Violations) :-
    findall(Violation, rule_verifiability_violation(Violation), Raw),
    sort(Raw, Violations).

rule_verifiability_violation(violation(
    'rule-verifiability',
    ReqId,
    Description,
    "Link requires_rule to fact_kind=rule with a valid rule_schema_id and safe kibi.logic.v1 IR",
    Source
)) :-
    kb:current_req(ReqId),
    kb_relationship(requires_rule, ReqId, FactId),
    kb_entity(FactId, fact, Props),
    rule_verifiability_description(Props, FactId, Description),
    violation_source(ReqId, req, Source).

rule_verifiability_description(Props, FactId, Description) :-
    (   memberchk(fact_kind=RawKind, Props)
    ->  normalize_term_atom(RawKind, Kind)
    ;   Kind = legacy
    ),
    Kind \= rule,
    format(string(Description), "Requirement uses requires_rule ~w but target is fact_kind=~w", [FactId, Kind]).
rule_verifiability_description(Props, FactId, Description) :-
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule),
    \+ memberchk(rule_schema_id=_, Props),
    format(string(Description), "Rule fact ~w has no rule_schema_id", [FactId]).
rule_verifiability_description(Props, FactId, Description) :-
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule),
    memberchk(rule_schema_id=RawSchemaId, Props),
    normalize_term_atom(RawSchemaId, SchemaId),
    \+ kb_entity(SchemaId, fact, _),
    format(string(Description), "Rule fact ~w references missing rule schema ~w", [FactId, SchemaId]).
rule_verifiability_description(Props, FactId, Description) :-
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule),
    memberchk(rule_schema_id=RawSchemaId, Props),
    normalize_term_atom(RawSchemaId, SchemaId),
    kb_entity(SchemaId, fact, SchemaProps),
    \+ valid_rule_schema_props(SchemaProps),
    format(string(Description), "Rule fact ~w references ~w, which is not a rule_schema fact", [FactId, SchemaId]).
rule_verifiability_description(Props, FactId, Description) :-
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule),
    logic_rule_safety(Props, Errors),
    Errors \= [],
    format(string(Description), "Rule fact ~w is not safe: ~w", [FactId, Errors]).

valid_rule_schema_props(Props) :-
    memberchk(fact_kind=RawKind, Props),
    normalize_term_atom(RawKind, rule_schema),
    memberchk(rule_name=Name, Props),
    nonempty_normalized(Name),
    memberchk(argument_names=RawNames, Props),
    memberchk(argument_types=RawTypes, Props),
    checks_normalize_atom_list(RawNames, Names),
    checks_normalize_atom_list(RawTypes, Types),
    same_length(Names, Types).

nonempty_normalized(Value) :-
    normalize_term_atom(Value, Atom),
    Atom \= ''.

%% check_semantic_completeness(-Violations)
% The proposition ledger is additive and optional during migration. When it is
% present, every assertive proposition must either be modeled or explicitly
% recorded as an unresolved review state; silently missing entries are errors.
check_semantic_completeness(Violations) :-
    findall(Violation, semantic_completeness_violation(Violation), Raw),
    sort(Raw, Violations).

semantic_completeness_violation(violation(
    'semantic-completeness',
    ReqId,
    Description,
    "Run kb_semantic_advisor again, preserve every proposition span, and model or explicitly classify each assertive proposition",
    Source
)) :-
    kb:current_req(ReqId),
    kb_entity(ReqId, req, Props),
    memberchk(semantic_inventory=RawInventory, Props),
    inventory_entries(RawInventory, Entries),
    member(Entry, Entries),
    inventory_entry_status(Entry, missing),
    inventory_entry_label(Entry, Label),
    format(string(Description), "Requirement proposition ledger contains an unclassified assertive span (~w)", [Label]),
    violation_source(ReqId, req, Source).

inventory_entries(Raw, Entries) :-
    (   is_list(Raw) -> Entries = Raw
    ;   Raw = ^^(Value, _) -> inventory_entries(Value, Entries)
    ;   (atom(Raw) ; string(Raw)),
        json_text_term(Raw, JsonEntries),
        is_list(JsonEntries)
    ->  Entries = JsonEntries
    ;   % mutalog-disable-next-line goal_true: a failed parse leaves PrologEntries unbound, which is_list/1 rejects just as fail would
        catch(term_string(PrologEntries, Raw), _, fail),
        is_list(PrologEntries)
    ->  Entries = PrologEntries
    ;   Entries = []
    ).

% An entry is named by its claim_key: printing the entry itself would show a
% dict's unbound tag, whose text changes from run to run.
inventory_entry_label(Entry, Label) :-
    (   checks_inventory_entry_field(Entry, claim_key, Raw)
    ->  normalize_term_atom(Raw, Label)
    ;   Label = 'entry without claim_key'
    ).

inventory_entry_status(Entry, Status) :-
    checks_inventory_entry_field(Entry, status, Raw),
    normalize_term_atom(Raw, Status).

strict_readiness_has_fact_link(ReqId) :-
    kb_relationship(constrains, ReqId, FactId),
    kb_entity(FactId, fact, _),
    !.
strict_readiness_has_fact_link(ReqId) :-
    kb_relationship(requires_property, ReqId, FactId),
    kb_entity(FactId, fact, _),
    !.

strict_readiness_has_strict_subject(ReqId) :-
    strict_readiness_primary_subject(ReqId, _FactId, _SubjectKey),
    !.

strict_readiness_primary_subject(ReqId, FactId, SubjectKey) :-
    kb_relationship(constrains, ReqId, FactId),
    kb:fact_subject_key(FactId, SubjectKey).

strict_readiness_has_strict_property(ReqId) :-
    kb_relationship(requires_property, ReqId, FactId),
    strict_req_fact_pairing_fact_kind(FactId, property_value),
    !.

%% check_all_json(-JsonString)
% All violations as a JSON string.
check_all_json(JsonString) :-
    check_all(ViolationsDict),
    violations_json_string(ViolationsDict, JsonString).

%% check_selected_json(+Rules, -JsonString)
% Run only the named aggregated checks. This is intentionally separate from
% check_all/1 so focused diagnostics cannot evaluate unrelated rule queries.
check_selected_json(Rules, JsonString) :-
    check_selected(Rules, ViolationsDict),
    violations_json_string(ViolationsDict, JsonString).

%% check_selected(+Rules, -ViolationsDict)
% Run only the named aggregated checks. This is intentionally separate from
% check_all/1 so focused diagnostics cannot evaluate unrelated rule queries.
% Unknown rule names fail loudly: a typo must never masquerade as a clean,
% violation-free run. Rules implemented on the TypeScript side (recorded in
% rule_registry.pl with implementation typescript) are accepted here and
% simply produce no Prolog-side violations.
check_selected(Rules, ViolationsDict) :-
    require_known_rules(Rules),
    findall(Key-Check, selected_check(Rules, Key, Check), Checks),
    maplist(run_aggregated_check(false), Checks, Pairs),
    dict_pairs(ViolationsDict, _, Pairs).

% A rule that is not selected runs nothing and reports no violations.
selected_check(Rules, Key, Check) :-
    aggregated_check(Key, Name, Check0),
    (   memberchk(Name, Rules)
    ->  Check = Check0
    ;   Check = none
    ).

%% require_known_rules(+Rules)
% Fail closed on names outside the generated registry so a typo or a
% stale cross-version call surfaces as an error instead of an empty result.
require_known_rules(Rules) :-
    exclude(rule_registry:known_rule, Rules, Unknown),
    (   Unknown == []
    ->  true
    ;   throw(error(domain_error(check_rule, Unknown),
                context(check_selected, 'Unknown check rules requested')))
    ).

%% check_all_json_with_options(-JsonString, +RequireAdr)
% Returns all violations as JSON string with options.
% RequireAdr: if true, symbol-traceability also requires ADR constraints.
check_all_json_with_options(JsonString, RequireAdr) :-
    check_all_with_options(ViolationsDict, RequireAdr),
    violations_json_string(ViolationsDict, JsonString).

%% check_all_json_file(+Path, +RequireAdr)
% Writes the JSON check_all_json_with_options/2 would answer to Path.
% The answer itself carries no violations, so a large KB's report is never
% bounded by the engine's output capacity; the caller reads the file.
check_all_json_file(Path, RequireAdr) :-
    check_all_with_options(ViolationsDict, RequireAdr),
    violations_json_to_file(ViolationsDict, Path).

%% check_selected_json_file(+Rules, +Path)
% File-transport form of check_selected_json/2.
check_selected_json_file(Rules, Path) :-
    check_selected(Rules, ViolationsDict),
    violations_json_to_file(ViolationsDict, Path).

%% check_all_json_transport(+Path, +RequireAdr, -Transport, -JsonString)
% Writes the violations JSON to Path (Transport = file, JsonString = ''), or
% answers it as JsonString (Transport = answer) when Path is `none` or the
% file cannot be written: a full or read-only temp folder, or an engine that
% cannot reach the caller's temp folder, must not fail a check that fits in
% an answer.
check_all_json_transport(Path, RequireAdr, Transport, JsonString) :-
    check_all_with_options(ViolationsDict, RequireAdr),
    violations_json_transport(ViolationsDict, Path, Transport, JsonString).

%% check_selected_json_transport(+Rules, +Path, -Transport, -JsonString)
% check_all_json_transport/4 for the named rules only.
check_selected_json_transport(Rules, Path, Transport, JsonString) :-
    check_selected(Rules, ViolationsDict),
    violations_json_transport(ViolationsDict, Path, Transport, JsonString).

violations_json_transport(ViolationsDict, Path, Transport, JsonString) :-
    (   Path \== none,
        catch(violations_json_to_file(ViolationsDict, Path), Error,
              (   file_transport_error(Error)
              ->  fail
              ;   throw(Error)
              ))
    ->  Transport = file,
        JsonString = ''
    ;   Transport = answer,
        violations_json_string(ViolationsDict, JsonString)
    ).

file_transport_error(error(permission_error(_, _, _), _)).
file_transport_error(error(existence_error(_, _), _)).
file_transport_error(error(resource_error(_), _)).
file_transport_error(error(io_error(_, _), _)).

violations_json_string(ViolationsDict, JsonString) :-
    violations_dict_to_json(ViolationsDict, JsonDict),
    with_output_to(string(JsonString), json_write_dict(current_output, JsonDict, [width(0)])).

violations_json_to_file(ViolationsDict, Path) :-
    violations_dict_to_json(ViolationsDict, JsonDict),
    setup_call_cleanup(
        open(Path, write, Stream, [encoding(utf8)]),
        json_write_dict(Stream, JsonDict, [width(0)]),
        close(Stream)
    ).

%% check_all_with_options(-ViolationsDict, +RequireAdr)
% Returns a dict with all violations, respecting options.
check_all_with_options(ViolationsDict, RequireAdr) :-
    findall(Key-Check, aggregated_check(Key, _, Check), Checks),
    maplist(run_aggregated_check(RequireAdr), Checks, Pairs),
    dict_pairs(ViolationsDict, _, Pairs).

%% violations_dict_to_json(+ViolationsDict, -JsonDict)
% Converts a dict of violation/5 term lists to a dict of JSON-compatible dicts.
violations_dict_to_json(Dict, JsonDict) :-
    dict_pairs(Dict, Tag, Pairs),
    pairs_to_json_pairs(Pairs, JsonPairs),
    dict_pairs(JsonDict, Tag, JsonPairs).

%% pairs_to_json_pairs(+Pairs, -JsonPairs)
% Converts a list of Key-Violations pairs to Key-JsonViolations pairs.
pairs_to_json_pairs([], []).
pairs_to_json_pairs([Key-Violations|Rest], [Key-JsonViolations|JsonRest]) :-
    maplist(violation_to_json, Violations, JsonViolations),
    pairs_to_json_pairs(Rest, JsonRest).

%% violation_to_json(+Violation, -JsonDict)
% Converts a violation(Rule, EntityId, Description, Suggestion, Source) term
% to a JSON-compatible dict. violation/6 carries precomputed JSON-safe
% evidence (witnesses) as its sixth argument.
violation_to_json(violation(Rule, EntityId, Description, Suggestion, Source, Evidence), JsonDict) :-
    !,
    violation_term_to_dict(violation(Rule, EntityId, Description, Suggestion, Source), BaseDict),
    put_dict(evidence, BaseDict, Evidence, JsonDict).
violation_to_json(Violation, JsonDict) :-
    violation_term_to_dict(Violation, BaseDict),
    (   contradiction_violation_witnesses(Violation, Witnesses),
        Witnesses \= []
    ->  put_dict(evidence, BaseDict, _{witnesses: Witnesses}, JsonDict)
    ;   JsonDict = BaseDict
    ).

contradiction_violation_witnesses(
    violation('domain-contradictions', EntityId, Description, _Suggestion, _Source),
    Witnesses
) :-
    violation_id_text(EntityId, EntityIdText),
    violation_text(Description, DescriptionText),
    check_domain_contradiction_witnesses(AllWitnesses),
    include(witness_matches_violation(EntityIdText, DescriptionText), AllWitnesses, Witnesses).

witness_matches_violation(EntityIdText, DescriptionText, Witness) :-
    Witness.requirements = [ReqA, ReqB],
    format(string(ExpectedEntityId), "~w/~w", [ReqA, ReqB]),
    ExpectedEntityId == EntityIdText,
    violation_text(Witness.reason, ReasonText),
    sub_string(DescriptionText, 0, _, _, ReasonText).

violation_term_to_dict(violation(Rule, EntityId, Description, Suggestion, Source), JsonDict) :-
    violation_text(Rule, RuleText),
    violation_id_text(EntityId, EntityIdText),
    violation_text(Description, DescriptionText),
    violation_text(Suggestion, SuggestionText),
    violation_id_text(Source, SourceText),
    JsonDict = _{rule: RuleText, entityId: EntityIdText, description: DescriptionText,
                 suggestion: SuggestionText, source: SourceText}.

%% violation_text(+Value, -Text)
% A violation field as a string: RDF literals unwrapped, strings and atoms
% as their text, any other term written out.
violation_text(Val, Text) :-
    (   var(Val)
    ->  term_string(Val, Text)
    ;   Val = ^^(Inner, _Type)
    ->  violation_text(Inner, Text)
    ;   Val = literal(type(_, Inner))
    ->  violation_text(Inner, Text)
    ;   ( string(Val) ; atom(Val) )
    ->  atom_string(Val, Text)
    ;   term_string(Val, Text)
    ).

violation_id_text(Val, Text) :-
    violation_text(Val, Text).

violation_source(EntityId, Type, Source) :-
    (   kb_entity(EntityId, Type, Props),
        memberchk(source=Source0, Props)
    ->  normalize_term_atom(Source0, Source)
    ;   Source = ""
    ).
