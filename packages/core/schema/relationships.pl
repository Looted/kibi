% GENERATED FROM packages/cli/src/public/schemas/domain-zod.ts — DO NOT EDIT.
% Run `bun --filter @getkibi/cli run schema:generate` to regenerate.
% Module: kibi_relationships
:- module(kibi_relationships, [relationship_type/1, valid_relationship/3, relationship_metadata/1]).

% Relationship types
relationship_type(depends_on).
relationship_type(executable_for).
relationship_type(specified_by).
relationship_type(verified_by).
relationship_type(validates).
relationship_type(implements).
relationship_type(covered_by).
relationship_type(constrained_by).
relationship_type(guards).
relationship_type(publishes).
relationship_type(consumes).
relationship_type(relates_to).
relationship_type(supersedes).
relationship_type(restates).
relationship_type(constrains).
relationship_type(requires_property).
relationship_type(requires_predicate).
relationship_type(requires_rule).
relationship_type(assumes).
relationship_type(exempts).

% valid_relationship(RelType, FromType, ToType).
valid_relationship(depends_on, req, req).
valid_relationship(executable_for, symbol, test).
valid_relationship(specified_by, req, scenario).
valid_relationship(specified_by, adr, scenario).
valid_relationship(verified_by, req, test).
valid_relationship(verified_by, adr, test).
valid_relationship(verified_by, scenario, test).
valid_relationship(validates, test, req).
valid_relationship(validates, test, adr).
valid_relationship(validates, test, scenario).
valid_relationship(implements, symbol, req).
valid_relationship(covered_by, symbol, test).
valid_relationship(constrained_by, symbol, adr).
valid_relationship(guards, flag, symbol).
valid_relationship(guards, flag, event).
valid_relationship(guards, flag, req).
valid_relationship(publishes, symbol, event).
valid_relationship(consumes, symbol, event).
valid_relationship(constrains, req, fact).
valid_relationship(constrains, adr, fact).
valid_relationship(requires_property, req, fact).
valid_relationship(requires_property, adr, fact).
valid_relationship(requires_predicate, req, fact).
valid_relationship(requires_predicate, adr, fact).
valid_relationship(requires_rule, req, fact).
valid_relationship(requires_rule, adr, fact).
valid_relationship(assumes, scenario, fact).
valid_relationship(exempts, req, req).
valid_relationship(supersedes, adr, adr).
valid_relationship(supersedes, req, req).
valid_relationship(restates, req, req).
valid_relationship(relates_to, _, _).

% Relationship metadata fields (some optional)
relationship_metadata([created_at, created_by, source, confidence]).
