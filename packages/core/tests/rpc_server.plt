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
    assertion(memberchk(compact_audit, Resp2.result.methods)).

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

    % Compact audit triples
    dispatch_rpc_json('{"method":"compact_audit","params":{"maxEntries":1}}', S6, R6),
    assertion(S6 == 'T'),
    assertion(R6.ok == true),
    assertion(R6.result.pruned >= 2),

    % Retract source
    dispatch_rpc_json('{"method":"retract_source","params":{"source":".kb/requirements/REQ-rpc-beta.md"}}', S7, R7),
    assertion(S7 == 'T'),
    assertion(R7.result.retracted == 1),
    dispatch_rpc_json('{"method":"get_entity","params":{"id":"REQ-rpc-beta"}}', S8, R8),
    assertion(S8 == 'T'),
    assertion(R8.result.found == false).

test(memo_limit_is_positive_integer) :-
    kb_entity_props_memo_limit(Limit),
    assertion(integer(Limit)),
    assertion(Limit > 0).

:- end_tests(rpc_server).
