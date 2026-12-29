:- begin_tests(rpc_server).

:- use_module('../src/kb.pl').
:- use_module('../src/rpc_server.pl').
:- use_module(library(filesex), [delete_directory_and_contents/1]).

setup_temp_kb(Dir) :-
    tmp_file(kibi_rpc_test, Dir),
    make_directory(Dir),
    atom_concat(Dir, '/storage.json', Marker),
    setup_call_cleanup(
        open(Marker, write, S),
        write(S, '{"format":"kibi.rdf-journal.v1"}'),
        close(S)
    ),
    kb_attach(Dir).

cleanup_temp_kb(Dir) :-
    catch(kb_detach, _, true),
    catch(delete_directory_and_contents(Dir), _, true).

test(ping_and_list_methods) :-
    dispatch_rpc_json('{"method":"ping","params":{}}', Status, Resp),
    assertion(Status == 'T'),
    assertion(Resp.ok == true),
    assertion(Resp.result.pong == true),
    assertion(Resp.result.protocol == "kibi.rpc.v1"),
    assertion(memberchk(get_entity, Resp.result.methods)),
    dispatch_rpc_json('{"method":"list_methods"}', Status2, Resp2),
    assertion(Status2 == 'T'),
    assertion(Resp2.ok == true),
    assertion(\+ memberchk(compact_audit, Resp2.result.methods)).

test(refuses_unknown_method_and_goal_injection) :-
    dispatch_rpc_json('{"method":"halt(1)","params":{}}', Status, Resp),
    assertion(Status == 'F'),
    assertion(Resp.ok == false),
    assertion(Resp.error.code == unknown_method),
    dispatch_rpc_json('{"method":"shell(\'echo pwned\')","params":{}}', Status2, Resp2),
    assertion(Status2 == 'F'),
    assertion(Resp2.ok == false),
    assertion(Resp2.error.code == unknown_method).

test(refuses_invalid_json_and_params) :-
    dispatch_rpc_json('{not valid json', Status1, Resp1),
    assertion(Status1 == 'F'),
    assertion(Resp1.ok == false),
    assertion(Resp1.error.code == invalid_params),
    dispatch_rpc_json('{"method":"ping","params":[1,2,3]}', Status2, Resp2),
    assertion(Status2 == 'F'),
    assertion(Resp2.ok == false),
    assertion(Resp2.error.code == invalid_params),
    dispatch_rpc_json('{"method":"get_entity","params":{}}', Status3, Resp3),
    assertion(Status3 == 'F'),
    assertion(Resp3.ok == false),
    assertion(Resp3.error.code == invalid_params).

test(refuses_a_duplicate_json_key_as_invalid_params) :-
    dispatch_rpc_json('{"method":"ping","method":"ping"}', Status1, Resp1),
    assertion(Status1 == 'F'),
    assertion(Resp1.error.code == invalid_params),
    assertion(Resp1.error.details.param == method),
    dispatch_rpc_json('{"method":"get_entity","params":{"id":"a","id":"b"}}', Status2, Resp2),
    assertion(Status2 == 'F'),
    assertion(Resp2.error.code == invalid_params),
    assertion(Resp2.error.message == "Duplicate key in JSON request: id").

test(entity_pagination_summary_and_heavy_projection, [
    setup(setup_temp_kb(Dir)),
    cleanup(cleanup_temp_kb(Dir))
]) :-
    kb_assert_entity(req, [
        id='REQ-rpc-alpha',
        title="Alpha requirement",
        status=open,
        priority=must,
        created_at="2026-12-22T00:00:00Z",
        updated_at="2026-12-22T00:00:00Z",
        source=".kb/requirements/REQ-rpc-alpha.md",
        tags=[rpc, transport],
        semantic_inventory='[{"claim_key":"CLAIM-1"}]'
    ]),
    kb_assert_entity(req, [
        id='REQ-rpc-beta',
        title="Beta requirement",
        status=open,
        priority=must,
        created_at="2026-12-22T00:00:00Z",
        updated_at="2026-12-22T00:00:00Z",
        source=".kb/requirements/REQ-rpc-beta.md",
        tags=[rpc]
    ]),
    kb_assert_entity(scenario, [
        id='SCEN-rpc-alpha',
        title="Alpha scenario",
        status=active,
        created_at="2026-12-22T00:00:00Z",
        updated_at="2026-12-22T00:00:00Z",
        source=".kb/scenarios/SCEN-rpc-alpha.md"
    ]),
    kb_assert_relationship(specified_by, 'REQ-rpc-alpha', 'SCEN-rpc-alpha', []),

    % Summary list (default includeHeavy=false) omits semantic_inventory and paginates
    dispatch_rpc_json('{"method":"list_entities","params":{"type":"req","limit":1,"offset":0}}', S1, R1),
    assertion(S1 == 'T'),
    assertion(R1.ok == true),
    assertion(R1.result.total == 2),
    assertion(R1.result.hasMore == true),
    assertion(length(R1.result.entities, 1)),
    R1.result.entities = [FirstEntity],
    assertion(FirstEntity.id == 'REQ-rpc-alpha'),
    assertion(\+ get_dict(semantic_inventory, FirstEntity.props, _)),

    % includeHeavy=true includes semantic_inventory
    dispatch_rpc_json('{"method":"get_entity","params":{"id":"REQ-rpc-alpha","includeHeavy":true}}', S2, R2),
    assertion(S2 == 'T'),
    assertion(R2.result.found == true),
    assertion(get_dict(semantic_inventory, R2.result.entity.props, _)),

    % Missing entity returns found=false cleanly
    dispatch_rpc_json('{"method":"get_entity","params":{"id":"REQ-does-not-exist"}}', S3, R3),
    assertion(S3 == 'T'),
    assertion(R3.result.found == false),

    % Relationships listing
    dispatch_rpc_json('{"method":"list_relationships","params":{"type":"specified_by","from":"REQ-rpc-alpha"}}', S4, R4),
    assertion(S4 == 'T'),
    assertion(R4.result.total == 1),

    % Entity IDs listing
    dispatch_rpc_json('{"method":"entity_ids","params":{"type":"req"}}', S5, R5),
    assertion(S5 == 'T'),
    assertion(R5.result.ids == ['REQ-rpc-alpha', 'REQ-rpc-beta']),

    % Retract source
    dispatch_rpc_json('{"method":"retract_source","params":{"source":".kb/requirements/REQ-rpc-beta.md"}}', S7, R7),
    assertion(S7 == 'T'),
    assertion(R7.result.retracted == 1),
    dispatch_rpc_json('{"method":"get_entity","params":{"id":"REQ-rpc-beta"}}', S8, R8),
    assertion(S8 == 'T'),
    assertion(R8.result.found == false).

% Every parameter of list_relationships is optional.
test(relationships_without_a_type, [
    setup(setup_temp_kb(Dir)),
    cleanup(cleanup_temp_kb(Dir))
]) :-
    forall(member(Id-Type, ['REQ-links'-req, 'REQ-other'-req,
                            'SCEN-links'-scenario, 'TEST-links'-test]),
           seed_linked_entity(Id, Type)),
    kb_assert_relationship(specified_by, 'REQ-links', 'SCEN-links', []),
    kb_assert_relationship(verified_by, 'REQ-links', 'TEST-links', []),
    kb_assert_relationship(verified_by, 'REQ-other', 'TEST-links', []),
    forall(
        member(Params-Expected, [
            '{}'-['REQ-links'-'SCEN-links', 'REQ-links'-'TEST-links',
                  'REQ-other'-'TEST-links'],
            '{"from":"REQ-links"}'-['REQ-links'-'SCEN-links',
                                    'REQ-links'-'TEST-links'],
            '{"to":"TEST-links"}'-['REQ-links'-'TEST-links',
                                   'REQ-other'-'TEST-links'],
            '{"type":"no_such_type"}'-[]
        ]),
        (   format(atom(Request),
                   '{"method":"list_relationships","params":~w}', [Params]),
            dispatch_rpc_json(Request, Status, Response),
            assertion(Status == 'T'),
            findall(F-T, ( member(Rel, Response.result.relationships),
                           F = Rel.from, T = Rel.to ), Found),
            assertion(Found == Expected)
        )
    ).

% Retracting a source removes the records written there, not the ones that
% share part of its path or implement it.
test(retract_source_matches_the_whole_source, [
    setup(setup_temp_kb(Dir)),
    cleanup(cleanup_temp_kb(Dir))
]) :-
    seed_linked_entity('SYM-links', symbol, "src/links.ts"),
    seed_linked_entity('SYM-more', symbol, "src/links.ts.snap"),
    seed_linked_entity('REQ-links', req, ".kb/requirements/REQ-links.md"),
    kb_assert_relationship(implements, 'SYM-links', 'REQ-links', []),
    forall(member(Source-Count, [e-0, none-0, 'links.ts'-0,
                                 'src/links.ts'-1, 'src/links.ts'-0]),
           (   format(atom(Request),
                      '{"method":"retract_source","params":{"source":"~w"}}',
                      [Source]),
               dispatch_rpc_json(Request, Status, Response),
               assertion(Status == 'T'),
               assertion(Response.result.retracted == Count)
           )),
    kb_entity_ids(Left),
    assertion(msort(Left, ['REQ-links', 'SYM-more'])).

% A requirement with several links of one type carries one Key=Value per link.
test(repeated_properties_become_lists, [
    setup(setup_temp_kb(Dir)),
    cleanup(cleanup_temp_kb(Dir))
]) :-
    forall(member(Id-Type, ['REQ-links'-req, 'SCEN-links-a'-scenario,
                            'SCEN-links-b'-scenario, 'TEST-links'-test]),
           seed_linked_entity(Id, Type)),
    kb_assert_relationship(specified_by, 'REQ-links', 'SCEN-links-b', []),
    kb_assert_relationship(specified_by, 'REQ-links', 'SCEN-links-a', []),
    kb_assert_relationship(verified_by, 'REQ-links', 'TEST-links', []),
    dispatch_rpc_json('{"method":"get_entity","params":{"id":"REQ-links"}}', S1, R1),
    assertion(S1 == 'T'),
    Props = R1.result.entity.props,
    assertion(Props.specified_by == ["SCEN-links-a", "SCEN-links-b"]),
    % One link of a type is still a list, so the shape does not vary.
    assertion(Props.verified_by == ["TEST-links"]),
    assertion(Props.title == "Linked req"),
    assertion(Props.tags == ["rpc"]),
    dispatch_rpc_json('{"method":"list_entities","params":{"type":"req","status":"open","tag":"rpc"}}', S2, R2),
    assertion(S2 == 'T'),
    R2.result.entities = [Listed],
    assertion(Listed.props.specified_by == ["SCEN-links-a", "SCEN-links-b"]).

test(repeated_plain_property_keeps_every_value) :-
    rpc_server_props([note=first, title="One", note=second], Dict),
    assertion(Dict.note == ["first", "second"]),
    assertion(Dict.title == "One").

test(storage_status_is_reported, [
    setup(setup_temp_kb(Dir)),
    cleanup(cleanup_temp_kb(Dir))
]) :-
    dispatch_rpc_json('{"method":"storage_status"}', Status, Response),
    assertion(Status == 'T'),
    assertion(Response.result.mode == "journaled").

seed_linked_entity(Id, Type) :-
    seed_linked_entity(Id, Type, "test://rpc_server.plt").

seed_linked_entity(Id, Type, Source) :-
    (   Type == req -> State = open, Title = "Linked req" ; State = active, Title = "Linked" ),
    kb_assert_entity(Type, [
        id=Id,
        title=Title,
        status=State,
        created_at="2026-12-22T00:00:00Z",
        updated_at="2026-12-22T00:00:00Z",
        source=Source,
        tags=[rpc]
    ]).

rpc_server_props(Props, Dict) :-
    kibi_rpc_server:props_to_json_dict(Props, Dict).

:- end_tests(rpc_server).
