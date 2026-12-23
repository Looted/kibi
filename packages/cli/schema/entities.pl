% GENERATED FROM packages/cli/src/public/schemas/domain-zod.ts - DO NOT EDIT.
% Run `bun --filter @getkibi/cli run schema:generate` to regenerate.
% Module: kibi_entities
% Entity type and property definitions for Kibi knowledge base
:- module(kibi_entities, [entity_type/1, entity_property/3, required_property/2, optional_property/2]).

% Entity types
entity_type(req).
entity_type(scenario).
entity_type(test).
entity_type(adr).
entity_type(flag).
entity_type(event).
entity_type(symbol).
entity_type(fact).

% entity_property(EntityType, Property, Type).
% Basic typing hints (atom, string, datetime, list, uri)
entity_property(_, id, atom).
entity_property(_, title, string).
entity_property(_, status, atom).
entity_property(_, created_at, datetime).
entity_property(_, updated_at, datetime).
entity_property(_, source, uri).

% Optional properties
entity_property(_, tags, list).
entity_property(_, owner, atom).
entity_property(_, priority, atom).
entity_property(_, severity, atom).
entity_property(_, links, list).
entity_property(_, text_ref, uri).
% Workspace-relative source paths only (no absolute / .. escapes).
entity_property(_, sourceFile, workspace_relpath).
% Provenance of any authored entity: a JSON object (kind, ref, approved_by,
% recorded_at) naming who authored it and on what authority.
entity_property(_, origin, list_or_json).
entity_property(req, semantic_text, string).
entity_property(adr, semantic_text, string).
entity_property(req, logic_claims, list).
entity_property(adr, logic_claims, list).
entity_property(req, semantic_clauses, list).
entity_property(adr, semantic_clauses, list).
entity_property(req, semantic_inventory_version, string).
entity_property(adr, semantic_inventory_version, string).
entity_property(req, semantic_source_field, string).
entity_property(adr, semantic_source_field, string).
entity_property(req, semantic_source_hash, string).
entity_property(adr, semantic_source_hash, string).
entity_property(req, semantic_inventory, list_or_json).
entity_property(adr, semantic_inventory, list_or_json).
% Verdicts on stored pairs whose unmodeled claims cannot be modeled
% (related-requirement-unmodeled): with, verdict, separated_by or
% resolved_by, claims and origin.
entity_property(req, pair_reviews, list_or_json).
entity_property(req, proof_exempt, boolean).
entity_property(adr, proof_exempt, boolean).
entity_property(req, proof_exempt_reason, string).
entity_property(adr, proof_exempt_reason, string).
% Why a retired requirement no longer governs (required with status retired).
entity_property(req, retired_reason, string).
entity_property(adr, retired_reason, string).
% Human approval of an exception requirement (one that `exempts` another).
% Only an approved exception makes a success scenario feasible.
entity_property(req, approved_by, string).
entity_property(req, approval_ref, string).
% Why a requirement has no failure side to test (its claims state a
% capability or output shape), and the human who accepted that.
entity_property(req, failure_side_waiver, string).
entity_property(req, failure_side_waiver_approved_by, string).
% Why the requirement exists, in the words of whoever stated the intent.
% Explanation only: it is never part of the checked meaning.
entity_property(req, rationale, string).
% What the decision rests on, in the words of whoever stated it (a stopgap
% such as "only one warehouse ships orders for now"). Explanation
% only, like rationale; carried to a requirement that supersedes it.
entity_property(req, rests_on, list).
% Claim keys of the exempted requirement an exception waives (all when absent).
entity_property(req, exempts_claims, list).
% How firmly a requirement or ADR was decided: firm, default or exploratory.
% Absent reads as default when an agent wrote the entity, otherwise as firm.
entity_property(req, firmness, atom).
entity_property(adr, firmness, atom).
% The weakest evidence level a current requirement accepts: proved, tested,
% asserted or unverified. Absent: tested when firm, otherwise unverified.
entity_property(req, required_evidence, atom).
entity_property(adr, required_evidence, atom).
% Intended outcome of a scenario: success, rejection or error.
entity_property(scenario, expects, atom).

% Typed fact fields - only valid for fact entities
entity_property(fact, fact_kind, atom).
entity_property(fact, subject_key, string).
entity_property(fact, property_key, string).
entity_property(fact, operator, atom).
entity_property(fact, value_type, atom).
entity_property(fact, value_string, string).
entity_property(fact, value_int, integer).
entity_property(fact, value_number, number).
entity_property(fact, value_bool, boolean).
% The exact members of a set fact (value_type set).
entity_property(fact, value_set, list).
entity_property(fact, unit, string).
entity_property(fact, scope, string).
entity_property(fact, polarity, atom).
entity_property(fact, closed_world, boolean).
entity_property(fact, valid_from, datetime).
entity_property(fact, valid_to, datetime).
entity_property(fact, canonical_key, string).
entity_property(fact, claim_key, string).
entity_property(fact, claim_text, string).
% Why a quantifier word in claim_text ranges over nothing, so the claim
% needs no dimension, and the human who accepted that.
entity_property(fact, dimension_waiver, string).
entity_property(fact, dimension_waiver_approved_by, string).
entity_property(fact, case_waiver, string).
entity_property(fact, case_waiver_approved_by, string).
% The code-read domain (a symbol's export, optionally a field of its records)
% whose members the fact's value_set names.
entity_property(fact, domain_source, string).
entity_property(fact, domain_field, string).
entity_property(fact, predicate_name, string).
entity_property(fact, predicate_namespace, string).
entity_property(fact, predicate_arity, integer).
entity_property(fact, argument_names, list).
entity_property(fact, argument_types, list).
entity_property(fact, argument_descriptions, list).
% Predicate-schema functional dependency: the named arguments determine the
% remaining ones, so two atoms with equal keys describe the same fact.
entity_property(fact, key_arguments, list).
% Predicate-schema vocabularies are JSON objects serialized as strings.
entity_property(fact, argument_constants, string).
entity_property(fact, argument_aliases, string).
entity_property(fact, aliases, list).
entity_property(fact, examples, list).
entity_property(fact, predicate_args, list).
% Subject facts: broader subjects (part_of, kind_of) and similar subjects
% checked to differ (distinct_from), each a list of subject keys.
entity_property(fact, part_of, list).
entity_property(fact, kind_of, list).
entity_property(fact, distinct_from, list).
entity_property(fact, rule_ir, string).
entity_property(fact, rule_hash, string).
% Rule schema references are JSON strings at the public boundary, but the
% Prolog peer represents entity identifiers as atoms.  Accept both forms so
% decoded rule facts validate without losing the typed reference.
entity_property(fact, rule_schema_id, atom_or_string).
entity_property(fact, rule_name, string).
entity_property(fact, semantic_key, string).
entity_property(fact, claim_span_start, integer).
entity_property(fact, claim_span_end, integer).

% Typed symbol metadata fields - only valid for symbol entities
entity_property(symbol, symbol_role, atom).
entity_property(symbol, granularity_reason, atom).
entity_property(symbol, sourceLine, integer).
entity_property(symbol, sourceColumn, integer).
entity_property(symbol, sourceEndLine, integer).
entity_property(symbol, sourceEndColumn, integer).

% Typed test verification fields - only valid for test entities
entity_property(test, verification_scope, atom).
entity_property(test, verification_perspective, atom).
entity_property(test, proof_contract, list_or_json).
entity_property(test, proof_bindings, string).
entity_property(test, proof_receipts, string).

% Required properties for all entity types
required_property(Type, id) :- entity_type(Type).
required_property(Type, title) :- entity_type(Type).
required_property(Type, status) :- entity_type(Type).
required_property(Type, created_at) :- entity_type(Type).
required_property(Type, updated_at) :- entity_type(Type).
required_property(Type, source) :- entity_type(Type).

% Optional properties for all entity types
optional_property(Type, tags) :- entity_type(Type).
optional_property(Type, owner) :- entity_type(Type).
optional_property(Type, priority) :- entity_type(Type).
optional_property(Type, severity) :- entity_type(Type).
optional_property(Type, links) :- entity_type(Type).
optional_property(Type, text_ref) :- entity_type(Type).
optional_property(Type, origin) :- entity_type(Type).
optional_property(req, semantic_text).
optional_property(adr, semantic_text).
optional_property(req, logic_claims).
optional_property(adr, logic_claims).
optional_property(req, semantic_clauses).
optional_property(adr, semantic_clauses).
optional_property(req, semantic_inventory_version).
optional_property(adr, semantic_inventory_version).
optional_property(req, semantic_source_field).
optional_property(adr, semantic_source_field).
optional_property(req, semantic_source_hash).
optional_property(adr, semantic_source_hash).
optional_property(req, semantic_inventory).
optional_property(adr, semantic_inventory).
optional_property(req, pair_reviews).
optional_property(req, proof_exempt).
optional_property(adr, proof_exempt).
optional_property(req, proof_exempt_reason).
optional_property(adr, proof_exempt_reason).
optional_property(req, retired_reason).
optional_property(adr, retired_reason).
optional_property(req, approved_by).
optional_property(req, approval_ref).
optional_property(req, failure_side_waiver).
optional_property(req, failure_side_waiver_approved_by).
optional_property(req, rationale).
optional_property(req, rests_on).
optional_property(req, exempts_claims).
optional_property(req, firmness).
optional_property(adr, firmness).
optional_property(req, required_evidence).
optional_property(adr, required_evidence).
optional_property(test, verification_scope).
optional_property(test, verification_perspective).
optional_property(test, proof_contract).
optional_property(test, proof_bindings).
optional_property(test, proof_receipts).
