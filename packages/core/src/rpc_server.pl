% Module: kibi_rpc_server
% Typed JSON-RPC dispatcher over the framed SWI-Prolog query server.
%
% Accepts ONLY registered typed command names and JSON parameter dicts.
% Arbitrary Prolog goals are never parsed or executed through this module.

:- module(kibi_rpc_server, [
    dispatch_rpc_json/3,
    registered_rpc_method/1,
    rpc_error_dict/4
]).

:- use_module(library(http/json), [atom_json_dict/3]).
:- use_module(library(apply), [maplist/3]).
:- use_module(library(lists), [member/2]).
:- use_module(library(pairs), [group_pairs_by_key/2]).
:- use_module('../schema/relationships.pl', [relationship_type/1]).
:- use_module('kb.pl', [
    kb_entity/3,
    kb_entity_summary/3,
    kb_entity_ids/1,
    kb_relationship/3,
    kb_storage_status/1,
    kb_save/0,
    kb_retract_entity/1,
    kb_uri/1
]).
:- use_module('test_obligations.pl', [
    requirement_test_obligations/3
]).
:- use_module('adr_proof.pl', [
    adr_proof_status/3
]).
:- use_module('requirement_proof.pl', [
    requirement_proof_context/6
]).

%% registered_rpc_method(?Method)
% Exhaustive allow-list of typed JSON-RPC methods accepted on `J` frames.
registered_rpc_method(ping).
registered_rpc_method(list_methods).
registered_rpc_method(get_entity).
registered_rpc_method(list_entities).
registered_rpc_method(list_relationships).
registered_rpc_method(entity_ids).
registered_rpc_method(storage_status).
registered_rpc_method(save).
registered_rpc_method(retract_source).
registered_rpc_method(derive_obligations).
registered_rpc_method(adr_proof_status).

%% dispatch_rpc_json(+JsonText, -Status, -ResponseDict)
% Parse a JSON-RPC request payload (`{"method": "...", "params": {...}}`),
% dispatch strictly against registered_rpc_method/1, and return a structured
% JSON response dict (`{"ok": true, "result": ...}` or `{"ok": false, "error": ...}`).
dispatch_rpc_json(JsonText, Status, ResponseDict) :-
    (   catch(atom_json_dict(JsonText, Request, []), ParseError,
              ( classify_rpc_error(ParseError, ErrorDict),
                ResponseDict = _{ok: false, error: ErrorDict},
                Status = 'F'
              ))
    ->  (   nonvar(ResponseDict)
        ->  true
        ;   dispatch_request_dict(Request, Status, ResponseDict)
        )
    ;   rpc_error_dict(invalid_params, 'Invalid JSON-RPC request payload', _{}, ErrorDict),
        ResponseDict = _{ok: false, error: ErrorDict},
        Status = 'F'
    ).

dispatch_request_dict(Request, Status, ResponseDict) :-
    (   is_dict(Request),
        get_dict(method, Request, RawMethod),
        (atom(RawMethod) ; string(RawMethod))
    ->  atom_string(MethodAtom, RawMethod),
        (   get_dict(params, Request, Params0)
        ->  Params = Params0
        ;   Params = _{}
        ),
        (   \+ is_dict(Params)
        ->  rpc_error_dict(invalid_params, 'RPC params must be a JSON object', _{method: RawMethod}, ErrorDict),
            ResponseDict = _{ok: false, error: ErrorDict},
            Status = 'F'
        ;   registered_rpc_method(MethodAtom)
        ->  execute_rpc_method(MethodAtom, Params, Status, ResponseDict)
        ;   format(string(Msg), 'Unknown RPC method: ~w', [MethodAtom]),
            rpc_error_dict(unknown_method, Msg, _{method: RawMethod}, ErrorDict),
            ResponseDict = _{ok: false, error: ErrorDict},
            Status = 'F'
        )
    ;   rpc_error_dict(invalid_params, 'RPC request must be a JSON object with a string "method" field', _{}, ErrorDict),
        ResponseDict = _{ok: false, error: ErrorDict},
        Status = 'F'
    ).

execute_rpc_method(Method, Params, Status, ResponseDict) :-
    (   catch(handle_rpc(Method, Params, Result), Error,
              ( classify_rpc_error(Error, ErrorDict),
                ResponseDict = _{ok: false, error: ErrorDict},
                Status = 'F'
              ))
    ->  (   nonvar(ResponseDict)
        ->  true
        ;   ResponseDict = _{ok: true, result: Result},
            Status = 'T'
        )
    ;   format(string(Msg), 'RPC method failed without solution: ~w', [Method]),
        rpc_error_dict(internal_error, Msg, _{method: Method}, ErrorDict),
        ResponseDict = _{ok: false, error: ErrorDict},
        Status = 'F'
    ).

%% handle_rpc(+Method, +Params, -ResultDict)
handle_rpc(ping, _Params, _{pong: true, protocol: "kibi.rpc.v1", methods: Methods}) :-
    findall(M, registered_rpc_method(M), Methods).

handle_rpc(list_methods, _Params, _{methods: Methods}) :-
    findall(M, registered_rpc_method(M), Methods).

% get_entity returns one whole record, so includeHeavy defaults to true here.
% list_entities returns pages, so it omits the heavy blobs unless asked.
handle_rpc(get_entity, Params, Result) :-
    require_string_param(Params, id, IdAtom),
    optional_bool_param(Params, includeHeavy, true, IncludeHeavy),
    (   (   IncludeHeavy == true
        ->  once(kb_entity(IdAtom, Type, Props))
        ;   once(kb_entity_summary(IdAtom, Type, Props))
        )
    ->  props_to_json_dict(Props, PropsDict),
        Result = _{
            found: true,
            entity: _{id: IdAtom, type: Type, props: PropsDict}
        }
    ;   Result = _{found: false, entity: null}
    ).

handle_rpc(list_entities, Params, Result) :-
    optional_atom_param(Params, type, TypeFilter),
    optional_atom_param(Params, status, StatusFilter),
    optional_atom_param(Params, tag, TagFilter),
    optional_atom_param(Params, source, SourceFilter),
    optional_int_param(Params, limit, 100, Limit0),
    optional_int_param(Params, offset, 0, Offset0),
    optional_bool_param(Params, includeHeavy, false, IncludeHeavy),
    optional_ids_param(Params, ids, Ids),
    Limit is max(0, min(Limit0, 1000)),
    Offset is max(0, Offset0),
    findall(
        Id-Type-Props,
        (   requested_id(Ids, Id),
            (   IncludeHeavy == true
            ->  kb_entity(Id, Type, Props)
            ;   kb_entity_summary(Id, Type, Props)
            ),
            matches_optional_atom(TypeFilter, Type),
            matches_optional_prop(StatusFilter, status, Props),
            matches_optional_prop(SourceFilter, source, Props),
            matches_optional_tag(TagFilter, Props)
        ),
        AllMatches
    ),
    sort(1, @=<, AllMatches, SortedMatches),
    length(SortedMatches, Total),
    slice_list(SortedMatches, Offset, Limit, PageMatches),
    map_entities_to_json(PageMatches, EntitiesJson),
    length(EntitiesJson, PageCount),
    (   Offset + PageCount < Total
    ->  HasMore = true
    ;   HasMore = false
    ),
    Result = _{
        entities: EntitiesJson,
        total: Total,
        offset: Offset,
        limit: Limit,
        hasMore: HasMore
    }.

handle_rpc(list_relationships, Params, Result) :-
    optional_atom_param(Params, type, TypeFilter),
    optional_atom_param(Params, from, FromFilter),
    optional_atom_param(Params, to, ToFilter),
    optional_int_param(Params, limit, 200, Limit0),
    optional_int_param(Params, offset, 0, Offset0),
    Limit is max(0, min(Limit0, 5000)),
    Offset is max(0, Offset0),
    (   TypeFilter == none -> RelType = _ ; RelType = TypeFilter ),
    (   FromFilter == none -> FromId = _ ; FromId = FromFilter ),
    (   ToFilter == none -> ToId = _ ; ToId = ToFilter ),
    findall(
        rel(RelType, FromId, ToId),
        (   relationship_type(RelType),
            kb_relationship(RelType, FromId, ToId)
        ),
        AllRels
    ),
    sort(AllRels, SortedRels),
    length(SortedRels, Total),
    slice_list(SortedRels, Offset, Limit, PageRels),
    map_rels_to_json(PageRels, RelsJson),
    length(RelsJson, PageCount),
    (   Offset + PageCount < Total
    ->  HasMore = true
    ;   HasMore = false
    ),
    Result = _{
        relationships: RelsJson,
        total: Total,
        offset: Offset,
        limit: Limit,
        hasMore: HasMore
    }.

handle_rpc(entity_ids, Params, _{ids: Ids}) :-
    optional_atom_param(Params, type, TypeFilter),
    (   TypeFilter == none
    ->  kb_entity_ids(Ids0),
        sort(Ids0, Ids)
    ;   findall(Id, kb_entity_summary(Id, TypeFilter, _), Ids0),
        sort(Ids0, Ids)
    ).

handle_rpc(storage_status, _Params, StatusDict) :-
    kb_storage_status(Status),
    prolog_value_to_json(Status, StatusDict).

handle_rpc(save, _Params, _{saved: true}) :-
    kb_save.

% Only the records written in this source: an entity that merely names or
% implements the file is recorded somewhere else and stays.
handle_rpc(retract_source, Params, _{retracted: Count, source: SourceAtom}) :-
    require_string_param(Params, source, SourceAtom),
    findall(Id, entity_recorded_in(SourceAtom, Id), Ids),
    length(Ids, Count),
    forall(member(Id, Ids), kb_retract_entity(Id)).

handle_rpc(derive_obligations, Params, Report) :-
    require_string_param(Params, entityId, EntityId),
    (   once(kb_entity(EntityId, _, _))
    ->  true
    ;   throw(error(existence_error(entity, EntityId), context(kibi_rpc_server, _)))
    ),
    optional_int_param(Params, limit, 12, Limit),
    optional_int_param(Params, offset, 0, Offset),
    optional_dimensions_param(Params, Dims),
    optional_bool_param(Params, uncoveredOnly, false, UncoveredOnly),
    Options0 = _{limit: Limit, offset: Offset, uncoveredOnly: UncoveredOnly},
    (   Dims \== none
    ->  put_dict(dimensions, Options0, Dims, Options)
    ;   Options = Options0
    ),
    requirement_test_obligations(EntityId, Options, Report).

handle_rpc(adr_proof_status, Params, Report) :-
    require_string_param(Params, adrId, AdrId),
    % The receipt parameters are those of a coverage report; without a
    % verificationSnapshot no receipt counts.
    optional_atom_param_or(Params, verificationSnapshot, unknown, Snapshot),
    optional_atom_param_or(Params, checkedAt, '1970-01-01T00:00:00Z', CheckedAt),
    optional_int_param(Params, maxAgeSeconds, 604800, MaxAge),
    optional_atom_param_or(Params, bindingMode, strict_snapshot, BindingMode),
    (   get_dict(testBindings, Params, TestBindings), is_dict(TestBindings)
    ->  true
    ;   TestBindings = _{}
    ),
    requirement_proof_context(Snapshot, CheckedAt, MaxAge, BindingMode, TestBindings, Context),
    (   adr_proof_status(AdrId, Context, Report)
    ->  true
    ;   format(string(Msg), 'ADR entity not found: ~w', [AdrId]),
        throw(error(existence_error(entity, AdrId), context(kibi_rpc_server, Msg)))
    ).

% --- Parameter helpers ---

require_string_param(Params, Key, AtomValue) :-
    (   get_dict(Key, Params, Raw),
        (atom(Raw) ; string(Raw)),
        atom_string(AtomValue, Raw),
        AtomValue \== ''
    ->  true
    ;   format(string(Msg), 'Missing or invalid required string parameter: ~w', [Key]),
        throw(error(rpc_invalid_params(Key, Msg), context(kibi_rpc_server, Msg)))
    ).

% The ids of a batch lookup, each once; all when the caller names none.
optional_ids_param(Params, Key, Ids) :-
    (   get_dict(Key, Params, Raw),
        Raw \== null
    ->  (   is_list(Raw),
            forall(member(Item, Raw), (atom(Item) ; string(Item)))
        ->  maplist(atom_string, Atoms, Raw),
            sort(Atoms, Ids)
        ;   format(string(Msg), 'Parameter ~w must be a list of strings', [Key]),
            throw(error(rpc_invalid_params(Key, Msg), context(kibi_rpc_server, Msg)))
        )
    ;   Ids = all
    ).

requested_id(all, _) :- !.
requested_id(Ids, Id) :-
    member(Id, Ids).

optional_atom_param_or(Params, Key, Default, Value) :-
    optional_atom_param(Params, Key, Value0),
    (   memberchk(Value0, [none, ''])
    ->  Value = Default
    ;   Value = Value0
    ).

optional_dimensions_param(Params, Dimensions) :-
    (   get_dict(dimensions, Params, Raw),
        Raw \== null
    ->  (   is_list(Raw),
            forall(member(Item, Raw), obligation_dimension_name(Item))
        ->  Dimensions = Raw
        ;   Msg = 'Parameter dimensions must be a list of: numeric_boundary, logic_mcdc, pairwise, string_regex, state_order',
            throw(error(rpc_invalid_params(dimensions, Msg), context(kibi_rpc_server, Msg)))
        )
    ;   Dimensions = none
    ).

obligation_dimension_name(Raw) :-
    (   string(Raw) ; atom(Raw) ),
    atom_string(Name, Raw),
    memberchk(Name, [numeric_boundary, logic_mcdc, pairwise, string_regex, state_order]).

optional_atom_param(Params, Key, Value) :-
    (   get_dict(Key, Params, Raw),
        Raw \== null
    ->  (   (atom(Raw) ; string(Raw))
        ->  atom_string(Value, Raw)
        ;   format(string(Msg), 'Parameter ~w must be a string', [Key]),
            throw(error(rpc_invalid_params(Key, Msg), context(kibi_rpc_server, Msg)))
        )
    ;   Value = none
    ).

optional_int_param(Params, Key, Default, Value) :-
    (   get_dict(Key, Params, Raw),
        Raw \== null
    ->  (   integer(Raw)
        ->  Value = Raw
        ;   format(string(Msg), 'Parameter ~w must be an integer', [Key]),
            throw(error(rpc_invalid_params(Key, Msg), context(kibi_rpc_server, Msg)))
        )
    ;   Value = Default
    ).

optional_bool_param(Params, Key, Default, Value) :-
    (   get_dict(Key, Params, Raw),
        Raw \== null
    ->  (   (Raw == true ; Raw == false)
        ->  Value = Raw
        ;   format(string(Msg), 'Parameter ~w must be a boolean', [Key]),
            throw(error(rpc_invalid_params(Key, Msg), context(kibi_rpc_server, Msg)))
        )
    ;   Value = Default
    ).

% --- Filter & pagination helpers ---

matches_optional_atom(none, _) :- !.
matches_optional_atom(Expected, Actual) :-
    Expected == Actual.

matches_optional_prop(none, _, _) :- !.
matches_optional_prop(Expected, Key, Props) :-
    member(Key=Raw, Props),
    normalize_match_atom(Raw, Actual),
    Expected == Actual,
    !.

matches_optional_tag(none, _) :- !.
matches_optional_tag(Expected, Props) :-
    member(tags=Tags, Props),
    is_list(Tags),
    member(Tag, Tags),
    normalize_match_atom(Tag, TagAtom),
    Expected == TagAtom,
    !.

entity_recorded_in(Source, Id) :-
    kb_entity_summary(Id, _, Props),
    memberchk(source=Raw, Props),
    normalize_match_atom(Raw, Source).

normalize_match_atom(Value, Atom) :-
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ;   Value = literal(type(_, Inner))
    ->  normalize_match_atom(Inner, Atom)
    ;   Value = '^^'(Inner, _)
    ->  normalize_match_atom(Inner, Atom)
    ;   term_to_atom(Value, Atom)
    ).

slice_list(List, Offset, Limit, Slice) :-
    drop_n(Offset, List, AfterOffset),
    take_n(Limit, AfterOffset, Slice).

drop_n(N, List, List) :-
    N =< 0, !.
drop_n(_, [], []) :- !.
drop_n(N, [_|Rest], Out) :-
    N1 is N - 1,
    drop_n(N1, Rest, Out).

take_n(N, _, []) :-
    N =< 0, !.
take_n(_, [], []) :- !.
take_n(N, [H|T], [H|Rest]) :-
    N1 is N - 1,
    take_n(N1, T, Rest).

% --- JSON conversion helpers ---

map_entities_to_json([], []).
map_entities_to_json([Id-Type-Props|Rest], [EntityJson|JsonRest]) :-
    props_to_json_dict(Props, PropsDict),
    EntityJson = _{id: Id, type: Type, props: PropsDict},
    map_entities_to_json(Rest, JsonRest).

map_rels_to_json([], []).
map_rels_to_json([rel(Type, From, To)|Rest], [_{type: Type, from: From, to: To}|JsonRest]) :-
    map_rels_to_json(Rest, JsonRest).

%% props_to_json_dict(+Props, -Dict)
% An entity carries one Key=Value per outgoing link and may repeat other keys,
% while a JSON object holds each key once. A relationship key is always the
% sorted list of target ids, also for a single link, so callers read one shape.
% Any other key keeps its value, or becomes the list of its values in stored
% order when it repeats.
props_to_json_dict(Props, Dict) :-
    collect_prop_pairs(Props, Pairs0),
    keysort(Pairs0, Sorted),
    group_pairs_by_key(Sorted, Groups),
    maplist(prop_json_pair, Groups, Pairs),
    dict_pairs(Dict, _, Pairs).

prop_json_pair(Key-Values, Key-Json) :-
    (   relationship_type(Key)
    ->  maplist(link_target_id, Values, Ids),
        sort(Ids, Json)
    ;   Values = [Single]
    ->  Json = Single
    ;   Json = Values
    ).

link_target_id(Value, Id) :-
    (   string(Value),
        entity_uri_prefix(Prefix),
        string_concat(Prefix, Id, Value)
    ->  true
    ;   Id = Value
    ).

entity_uri_prefix("kb:entity/").
entity_uri_prefix(Prefix) :-
    kb_uri(Base),
    string_concat(Base, "entity/", Prefix).

collect_prop_pairs([], []).
collect_prop_pairs([Key=Val|Rest], [KeyAtom-JsonVal|Pairs]) :-
    !,
    normalize_match_atom(Key, KeyAtom),
    prolog_value_to_json(Val, JsonVal),
    collect_prop_pairs(Rest, Pairs).
collect_prop_pairs([_|Rest], Pairs) :-
    collect_prop_pairs(Rest, Pairs).

prolog_value_to_json(Val, null) :-
    var(Val), !.
prolog_value_to_json(Val, Val) :-
    (   number(Val)
    ;   string(Val)
    ;   Val == true
    ;   Val == false
    ;   Val == null
    ), !.
prolog_value_to_json(Val, Str) :-
    atom(Val), !,
    atom_string(Val, Str).
prolog_value_to_json([], []) :- !.
prolog_value_to_json([H|T], [JH|JT]) :-
    !,
    prolog_value_to_json(H, JH),
    prolog_value_to_json(T, JT).
prolog_value_to_json(Dict, JsonDict) :-
    is_dict(Dict), !,
    dict_pairs(Dict, _, Pairs),
    map_dict_pairs_to_json(Pairs, JsonPairs),
    dict_pairs(JsonDict, _, JsonPairs).
prolog_value_to_json('^^'(Inner, _), JsonVal) :-
    !,
    prolog_value_to_json(Inner, JsonVal).
prolog_value_to_json(literal(type(_, Inner)), JsonVal) :-
    !,
    prolog_value_to_json(Inner, JsonVal).
prolog_value_to_json(literal(Inner), JsonVal) :-
    !,
    prolog_value_to_json(Inner, JsonVal).
prolog_value_to_json(Term, Str) :-
    term_string(Term, Str).

map_dict_pairs_to_json([], []).
map_dict_pairs_to_json([K-V|Rest], [K-JV|JRest]) :-
    prolog_value_to_json(V, JV),
    map_dict_pairs_to_json(Rest, JRest).

% --- Structured error classification ---

rpc_error_dict(Code, Message, Details, _{code: Code, message: Message, details: Details}).

classify_rpc_error(error(rpc_invalid_params(Key, Msg), _), ErrorDict) :-
    !,
    rpc_error_dict(invalid_params, Msg, _{param: Key}, ErrorDict).
% The JSON reader refuses an object that names one key twice.
classify_rpc_error(error(duplicate_key(Key), _), ErrorDict) :-
    !,
    format(string(Msg), 'Duplicate key in JSON request: ~w', [Key]),
    rpc_error_dict(invalid_params, Msg, _{param: Key}, ErrorDict).
classify_rpc_error(error(syntax_error(Detail), _), ErrorDict) :-
    !,
    format(string(Msg), 'JSON syntax error: ~w', [Detail]),
    rpc_error_dict(invalid_params, Msg, _{}, ErrorDict).
classify_rpc_error(error(permission_error(save, kb, stale_snapshot), _), ErrorDict) :-
    !,
    rpc_error_dict(stale_snapshot, 'KB snapshot is stale; reattach or refresh before retrying', _{}, ErrorDict).
classify_rpc_error(error(permission_error(lock, audit_log, _), _), ErrorDict) :-
    !,
    rpc_error_dict(audit_locked, 'Audit journal is locked by another Kibi runtime', _{}, ErrorDict).
classify_rpc_error(error(permission_error(Action, Object, _), _), ErrorDict) :-
    !,
    format(string(Msg), 'Permission denied for ~w on ~w', [Action, Object]),
    rpc_error_dict(permission_denied, Msg, _{action: Action, object: Object}, ErrorDict).
classify_rpc_error(error(existence_error(entity, Id), _), ErrorDict) :-
    !,
    format(string(Msg), 'Entity does not exist: ~w', [Id]),
    rpc_error_dict(entity_not_found, Msg, _{entityId: Id}, ErrorDict).
classify_rpc_error(error(domain_error(relationship, _), _), ErrorDict) :-
    !,
    rpc_error_dict(invalid_relationship, 'Invalid relationship type or direction', _{}, ErrorDict).
classify_rpc_error(error(contradiction(_), _), ErrorDict) :-
    !,
    rpc_error_dict(contradiction, 'Contradiction detected between requirements', _{}, ErrorDict).
classify_rpc_error(error(validation_error(Msg0), _), ErrorDict) :-
    !,
    format(string(Msg), '~w', [Msg0]),
    rpc_error_dict(validation_error, Msg, _{}, ErrorDict).
classify_rpc_error(Error, ErrorDict) :-
    format(string(Msg), '~w', [Error]),
    rpc_error_dict(internal_error, Msg, _{}, ErrorDict).
