% PLUnit test suite for kb.pl
:- encoding(utf8).
:- use_module('../src/kb.pl').
:- use_module('../src/checks.pl').
:- use_module('../src/semantic_quality.pl').
:- use_module('../src/units.pl').
:- use_module('../src/discovery.pl').
:- use_module('../src/derived_chr.pl').
:- use_module('../src/sparql_client.pl').
:- use_module('../src/status.pl', []).
:- use_module('../src/certificates.pl').
:- use_module('../src/certificate_check.pl').
:- use_module('../src/claim_obligations.pl').
:- use_module('../src/requirement_proof.pl').
:- use_module('../src/kb_consistency.pl', []).
:- use_module(library(http/json)).
:- use_module(library(date)).
:- use_module(library(plunit)).
:- use_module(test_helpers, [deterministic/1]).
:- use_module(kb_fixture, [detach_leftover_kb/0]).
:- use_module(kb_isolation_child, [wait_for_isolation_files/2]).
:- use_module(library(yall)).
:- use_module(library(semweb/rdf11)).

:- use_module(library(filesex)).
:- use_module(library(process)).
:- use_module(library(readutil)).

:- dynamic test_kb_root/1.
:- dynamic test_kb_store/1.
:- dynamic test_kb_store_sequence/1.
:- dynamic test_source_directory/1.
:- dynamic isolation_child_process/1.
:- dynamic isolation_child_barrier/1.
:- prolog_load_context(directory, TestDirectory),
   assertz(test_source_directory(TestDirectory)).
:- initialization(init_test_kb_root).
:- at_halt(cleanup_test_kb_root).

:- multifile user:term_expansion/2.

% Many KB predicates are graph queries that intentionally remain nondeterministic
% for callers that want all matching entities, relationships, or violations. These
% tests assert specific observable results and do not depend on exhausting every
% alternative, so PLUnit should not warn about the intentionally open choicepoints.
%
% A test's setup option also runs as the first goal of its body. PLUnit 9
% reports a setup that fails or throws but does not count the test as failed,
% so a broken kb_attach/1 would otherwise let every test that attaches a store
% in its setup pass. The rewrite applies to this file only, because the
% mutation lane loads several plunit files into one process.
user:term_expansion((test(Name) :- Body), (test(Name, [nondet]) :- Body)) :-
    kb_plt_source.
user:term_expansion((test(Name, Options0) :- Body0), (test(Name, Options) :- Body)) :-
    kb_plt_source,
    is_list(Options0),
    (   selectchk(setup(Setup), Options0, Options1)
    ->  Body = (test_setup_succeeds(Setup), Body0)
    ;   Options1 = Options0,
        Body = Body0
    ),
    (   memberchk(nondet, Options1)
    ->  Options = Options1
    ;   Options = [nondet|Options1]
    ).

kb_plt_source :-
    prolog_load_context(source, Source),
    file_base_name(Source, 'kb.plt').

:- meta_predicate test_setup_succeeds(0).
test_setup_succeeds(Setup) :-
    (   call(Setup)
    ->  true
    ;   throw(error(goal_failed(setup(Setup)), _))
    ).

% Every PLUnit process owns one private root. Each test removes only its
% child store during cleanup; the root remains stable until process exit.
% Keeping both levels process-local prevents concurrent swipl invocations from
% attaching to or deleting the same RDF store.
init_test_kb_root :-
    tmp_file(kibi_test_kb, Root),
    make_directory_path(Root),
    assertz(test_kb_root(Root)),
    assertz(test_kb_store_sequence(0)).

test_kb_dir(Dir) :-
    (   test_kb_store(Dir)
    ->  true
    ;   test_kb_root(Root),
        retract(test_kb_store_sequence(Previous)),
        Next is Previous + 1,
        assertz(test_kb_store_sequence(Next)),
        format(atom(StoreName), 'store-~d', [Next]),
        directory_file_path(Root, StoreName, Dir),
        assertz(test_kb_store(Dir))
    ).

:- begin_tests(kb_basic).

test(attach_detach_cycle, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    kb_attach(Dir),
    kb_detach.

test(attach_creates_directory, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    \+ exists_directory(Dir),
    kb_attach(Dir),
    exists_directory(Dir),
    kb_detach.

test(two_process_stores_are_isolated, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_root(Root),
    make_directory_path(Root),
    test_source_directory(TestDirectory),
    directory_file_path(TestDirectory, 'kb_isolation_child.pl', TestSource),
    directory_file_path(Root, ready_a, ReadyA),
    directory_file_path(Root, ready_b, ReadyB),
    directory_file_path(Root, done_a, DoneA),
    directory_file_path(Root, done_b, DoneB),
    directory_file_path(Root, release, Release),
    directory_file_path(Root, cleanup, Cleanup),
    assertz(isolation_child_barrier(Release)),
    assertz(isolation_child_barrier(Cleanup)),
    start_isolation_writer(TestSource, 'PROC-STORE-A', ReadyA, DoneA, Release, Cleanup, PidA),
    start_isolation_writer(TestSource, 'PROC-STORE-B', ReadyB, DoneB, Release, Cleanup, PidB),
    wait_for_isolation_files([ReadyA, ReadyB], 1000),
    write_isolation_barrier(Release),
    wait_for_isolation_files([DoneA, DoneB], 1000),
    read_isolation_store(ReadyA, StoreA),
    read_isolation_store(ReadyB, StoreB),
    assertion(StoreA \= StoreB),
    kb_attach(StoreA),
    assertion(kb_entity('PROC-STORE-A', fact, _)),
    assertion(\+ kb_entity('PROC-STORE-B', _, _)),
    kb_detach,
    kb_attach(StoreB),
    assertion(kb_entity('PROC-STORE-B', fact, _)),
    assertion(\+ kb_entity('PROC-STORE-A', _, _)),
    kb_detach,
    write_isolation_barrier(Cleanup),
    wait_isolation_child(PidA),
    wait_isolation_child(PidB).

:- end_tests(kb_basic).

:- begin_tests(kb_entities).

test(assert_and_query_entity, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='test-req-1',
        title="Test Requirement",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_entity('test-req-1', Type, Props),
    assertion(Type == req),
    % Check title property exists with RDF literal format
    memberchk(title=TitleVal, Props),
    assertion(TitleVal = ^^("Test Requirement", _)).

test(semantic_inventory_json_round_trips_without_prolog_list_coercion, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    InventoryJson = "[{\"claim_key\":\"CLAIM-ABCDEF0123456789\",\"claim_text\":\"A stable claim\",\"role\":\"normative\",\"status\":\"modeled\",\"span\":{\"start\":0,\"end\":14}}]",
    kb_assert_entity(req, [
        id='test-req-inventory',
        title="Inventory round trip",
        status=active,
        created_at="2026-08-10T00:00:00Z",
        updated_at="2026-08-10T00:00:00Z",
        source="test://kb.plt",
        semantic_inventory=InventoryJson
    ]),
    kb_entity('test-req-inventory', req, Props),
    memberchk(semantic_inventory=StoredJson, Props),
    assertion((atom(StoredJson) ; string(StoredJson))),
    (atom(StoredJson) -> JsonAtom = StoredJson ; atom_string(JsonAtom, StoredJson)),
    atom_json_dict(JsonAtom, Entries, [value_string_as(string)]),
    Entries = [Entry],
    get_dict(claim_key, Entry, ClaimKey),
    get_dict(span, Entry, Span),
    get_dict(end, Span, End),
    assertion(ClaimKey == "CLAIM-ABCDEF0123456789"),
    assertion(End == 14).

test(requirement_semantic_text_is_typed_and_req_only, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='test-req-semantic-text',
        title="Independent semantic prose",
        status=active,
        created_at="2026-08-11T00:00:00Z",
        updated_at="2026-08-11T00:00:00Z",
        source="test://kb.plt",
        text_ref="src/policy.ts:42",
        semantic_text="The policy must retain authored prose.",
        semantic_source_field="semantic_text"
    ]),
    kb_entity('test-req-semantic-text', req, Props),
    memberchk(text_ref=TextRef, Props),
    memberchk(semantic_text=SemanticText, Props),
    assertion(TextRef = ^^("src/policy.ts:42", _)),
    assertion(SemanticText = ^^("The policy must retain authored prose.", _)),
    \+ kb_assert_entity(scenario, [
        id='test-scen-semantic-text',
        title="Invalid semantic source owner",
        status=active,
        created_at="2026-08-11T00:00:00Z",
        updated_at="2026-08-11T00:00:00Z",
        source="test://kb.plt",
        semantic_text="Requirement-only prose."
    ]).

test(retract_entity, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='test-req-2',
        title="To Be Deleted",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_entity('test-req-2', _, _),
    kb_retract_entity('test-req-2'),
    \+ kb_entity('test-req-2', _, _).

test(entity_validation_error, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Missing required property 'title' - should fail
    \+ kb_assert_entity(req, [
        id='test-req-3',
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    % Verify entity was NOT created
    \+ kb_entity('test-req-3', _, _).

:- end_tests(kb_entities).

:- begin_tests(kb_relationships).

test(assert_and_query_relationship, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Create two entities
    kb_assert_entity(req, [
        id='test-req-a',
        title="Requirement A",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='test-req-b',
        title="Requirement B",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    % Create relationship
    kb_assert_relationship(depends_on, 'test-req-a', 'test-req-b', []),
    % Query relationship
    kb_relationship(depends_on, 'test-req-a', 'test-req-b').

test(reverse_lookup_with_bound_to_id, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='REQ-REV',
        title="Reverse lookup requirement",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(test, [
        id='TEST-REV',
        title="Reverse lookup test",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(verified_by, 'REQ-REV', 'TEST-REV', []),
    kb_relationship(verified_by, 'REQ-REV', 'TEST-REV'),
    kb_relationship(verified_by, Req, 'TEST-REV'),
    assertion(Req == 'REQ-REV'),
    findall(From, kb_relationship(verified_by, From, 'TEST-REV'), Sources),
    assertion(Sources == ['REQ-REV']).

test(retracts_one_relationship_without_clearing_siblings, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-EDGE-A', 'REQ-EDGE-B', 'REQ-EDGE-C']),
           kb_assert_entity(req, [
               id=Id,
               title="Relationship delta fixture",
               status=active,
               created_at="2026-08-12T00:00:00Z",
               updated_at="2026-08-12T00:00:00Z",
               source="test://relationship-delta"
           ])),
    kb_assert_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-B', []),
    kb_assert_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-C', []),
    kb_retract_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-B'),
    \+ kb_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-B'),
    kb_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-C').

test(relationship_edges_match_the_findall_they_replace, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-EDGES-A', 'REQ-EDGES-B', 'REQ-EDGES-C']),
           assert_fixture_entity(req, Id, "Edge fixture", active, [])),
    assert_fixture_entity(test, 'TEST-EDGES', "Edge fixture test", active, []),
    kb_assert_relationship(depends_on, 'REQ-EDGES-A', 'REQ-EDGES-B', []),
    kb_assert_relationship(depends_on, 'REQ-EDGES-C', 'REQ-EDGES-A', []),
    kb_assert_relationship(depends_on, 'REQ-EDGES-B', 'REQ-EDGES-C', []),
    kb_assert_relationship(verified_by, 'REQ-EDGES-A', 'TEST-EDGES', []),
    Types = [verified_by, depends_on, relates_to],
    Ids = ['REQ-EDGES-A', 'REQ-EDGES-B'],
    findall([Type, From, To],
            ( member(Type, Types),
              kb_relationship(Type, From, To),
              ( member(From, Ids) ; member(To, Ids) ) ),
            Expected),
    kb_relationship_edges(Types, Ids, Edges),
    assertion(Edges == Expected),
    % An edge between two listed ids is reported once per listed end.
    assertion(msort(Edges, [[depends_on, 'REQ-EDGES-A', 'REQ-EDGES-B'],
                            [depends_on, 'REQ-EDGES-A', 'REQ-EDGES-B'],
                            [depends_on, 'REQ-EDGES-B', 'REQ-EDGES-C'],
                            [depends_on, 'REQ-EDGES-C', 'REQ-EDGES-A'],
                            [verified_by, 'REQ-EDGES-A', 'TEST-EDGES']])),
    kb_relationship_edges(Types, ['REQ-EDGES-MISSING'], None),
    assertion(None == []).

test(negative_path_facts_are_assumed_by_rejecting_scenarios_and_ground_nothing,
     [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-NEGP', "Plans never write", active, []),
    assert_fixture_entity(req, 'REQ-NEGP-OLD', "Plans never wrote", deprecated, []),
    assert_fixture_entity(scenario, 'SCEN-NEGP-REJECT', "A plan that writes is refused", active, [expects=rejection]),
    assert_fixture_entity(scenario, 'SCEN-NEGP-ERROR', "A plan that writes errors", active, [expects=error]),
    assert_fixture_entity(scenario, 'SCEN-NEGP-OK', "A plan is built", active, [expects=success]),
    forall(member(Id, ['FACT-NEGP-WRITES', 'FACT-NEGP-ERRORS', 'FACT-NEGP-OK',
                       'FACT-NEGP-CLAIM', 'FACT-NEGP-ALONE']),
           assert_fixture_entity(fact, Id, "Fixture fact", active, [])),
    kb_assert_relationship(specified_by, 'REQ-NEGP', 'SCEN-NEGP-REJECT', []),
    kb_assert_relationship(specified_by, 'REQ-NEGP-OLD', 'SCEN-NEGP-REJECT', []),
    kb_assert_relationship(assumes, 'SCEN-NEGP-REJECT', 'FACT-NEGP-WRITES', []),
    kb_assert_relationship(assumes, 'SCEN-NEGP-ERROR', 'FACT-NEGP-ERRORS', []),
    kb_assert_relationship(assumes, 'SCEN-NEGP-OK', 'FACT-NEGP-OK', []),
    % A fact a requirement grounds a claim on states what must hold.
    kb_assert_relationship(assumes, 'SCEN-NEGP-REJECT', 'FACT-NEGP-CLAIM', []),
    kb_assert_relationship(requires_property, 'REQ-NEGP', 'FACT-NEGP-CLAIM', []),
    % Only a fact is a negative-path fact, whatever a rejecting scenario assumes.
    assert_raw_relationship(assumes, 'SCEN-NEGP-ERROR', 'REQ-NEGP'),
    kb_negative_path_facts(['FACT-NEGP-ALONE', 'FACT-NEGP-ERRORS', 'FACT-NEGP-OK',
                            'FACT-NEGP-CLAIM', 'FACT-NEGP-WRITES', 'REQ-NEGP',
                            'FACT-NEGP-WRITES', 'FACT-NEGP-MISSING'], Rows),
    assertion(Rows == [['FACT-NEGP-ERRORS', []],
                       ['FACT-NEGP-WRITES', ['REQ-NEGP']]]).

test(reporting_batch_keeps_valid_links_and_names_failures, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-BATCH-A', 'REQ-BATCH-B', 'REQ-BATCH-C']),
           assert_fixture_entity(req, Id, "Batch fixture", active, [])),
    kb_assert_relationships_reporting(
        [ rel(depends_on, 'REQ-BATCH-A', 'REQ-BATCH-B'),
          rel(depends_on, 'REQ-BATCH-A', 'REQ-BATCH-MISSING'),
          rel(depends_on, 'REQ-BATCH-B', 'REQ-BATCH-C'),
          rel(not_a_relationship, 'REQ-BATCH-C', 'REQ-BATCH-A')
        ],
        Failed),
    assertion(Failed == [2, 4]),
    assertion(kb_relationship(depends_on, 'REQ-BATCH-A', 'REQ-BATCH-B')),
    assertion(kb_relationship(depends_on, 'REQ-BATCH-B', 'REQ-BATCH-C')),
    assertion(\+ kb_relationship(depends_on, 'REQ-BATCH-A', 'REQ-BATCH-MISSING')).

test(entity_pages_follow_writes_between_pages, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-PAGE-A', 'REQ-PAGE-C']),
           assert_fixture_entity(req, Id, "Paging fixture", active, [])),
    kb_query_entities(req, none, [], none, 1, 0, [[First|_]], Count0),
    assertion(First == 'REQ-PAGE-A'),
    assertion(Count0 == 2),
    assert_fixture_entity(req, 'REQ-PAGE-B', "Paging fixture", active, []),
    kb_query_entities(req, none, [], none, 1, 1, [[Second|_]], Count1),
    assertion(Second == 'REQ-PAGE-B'),
    assertion(Count1 == 3).

test(entity_page_stops_at_the_byte_budget, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-BUDGET-A', 'REQ-BUDGET-B', 'REQ-BUDGET-C']),
           assert_fixture_entity(req, Id, "Budget fixture", active, [])),
    kb_query_entities(req, none, [], none, 10, 0, All, CountAll),
    assertion(CountAll == 3),
    assertion(length(All, 3)),
    All = [FirstRow|_],
    format(atom(FirstText), '~q', [[FirstRow]]),
    atom_length(FirstText, FirstBytes),
    % A budget that fits one row and a half returns one row; the count still
    % covers the whole match, and the next page continues after that row.
    Budget is FirstBytes + FirstBytes // 2,
    setup_call_cleanup(
        create_prolog_flag(kibi_query_page_bytes, Budget, [type(integer)]),
        ( kb_query_entities(req, none, [], none, 10, 0, [[Id1|_]], Count1),
          kb_query_entities(req, none, [], none, 10, 1, [[Id2|_]], Count2) ),
        set_prolog_flag(kibi_query_page_bytes, 0)),
    assertion(Count1 == 3),
    assertion(Count2 == 3),
    assertion(Id1 == 'REQ-BUDGET-A'),
    assertion(Id2 == 'REQ-BUDGET-B').

test(entity_page_reports_the_ids_it_consumed, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-BUDGET-A', 'REQ-BUDGET-C']),
           assert_fixture_entity(req, Id, "Budget fixture", active, [])),
    % The index lists an id the store has no entity for, between the two.
    kb_query_entities(req, none, [], none, 10, 0, _, _),
    kb:kb_query_ids_memo(Key, Filters, _),
    retractall(kb:kb_query_ids_memo(_, _, _)),
    assertz(kb:kb_query_ids_memo(Key, Filters,
                                 ['REQ-BUDGET-A', 'REQ-BUDGET-B-GHOST', 'REQ-BUDGET-C'])),
    % A full page passes all three ids and returns two rows.
    kb_query_entities(req, none, [], none, 10, 0, Rows, Count, Consumed),
    assertion(Count == 3),
    assertion(length(Rows, 2)),
    assertion(Consumed == 3),
    % The /8 form answers the same rows.
    kb_query_entities(req, none, [], none, 10, 0, Rows8, Count8),
    assertion(Rows8 == Rows),
    assertion(Count8 == 3),
    % A budget-cut page ends before the second row, never past the ghost.
    Rows = [FirstRow|_],
    format(atom(FirstText), '~q', [[FirstRow]]),
    atom_length(FirstText, FirstBytes),
    Budget is FirstBytes + FirstBytes // 2,
    setup_call_cleanup(
        create_prolog_flag(kibi_query_page_bytes, Budget, [type(integer)]),
        ( kb_query_entities(req, none, [], none, 10, 0, Cut, _, ConsumedCut),
          kb_query_entities(req, none, [], none, 10, ConsumedCut, Rest, _, ConsumedRest) ),
        set_prolog_flag(kibi_query_page_bytes, 0)),
    assertion(length(Cut, 1)),
    assertion(ConsumedCut == 2),
    assertion(length(Rest, 1)),
    assertion(ConsumedRest == 1),
    Cut = [[CutId|_]],
    Rest = [[RestId|_]],
    assertion(CutId == 'REQ-BUDGET-A'),
    assertion(RestId == 'REQ-BUDGET-C').

test(entity_page_always_returns_its_first_row, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-BUDGET-A', 'REQ-BUDGET-B']),
           assert_fixture_entity(req, Id, "Budget fixture", active, [])),
    % A row larger than the whole budget still makes the page progress.
    setup_call_cleanup(
        create_prolog_flag(kibi_query_page_bytes, 1, [type(integer)]),
        kb_query_entities(req, none, [], none, 10, 0, Rows, Count),
        set_prolog_flag(kibi_query_page_bytes, 0)),
    assertion(Count == 2),
    assertion(Rows = [['REQ-BUDGET-A'|_]]),
    assertion(length(Rows, 1)).

test(entity_page_falls_back_to_the_default_budget, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-BUDGET-A', 'REQ-BUDGET-B']),
           assert_fixture_entity(req, Id, "Budget fixture", active, [])),
    % A flag that is not a positive integer leaves the 4 MiB default.
    set_prolog_flag(kibi_query_page_bytes, 0),
    kb_query_entities(req, none, [], none, 10, 0, Rows, Count),
    assertion(Count == 2),
    assertion(length(Rows, 2)).

test(entity_page_counts_utf8_bytes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-BUDGET-A', "ééé", active, []),
    assert_fixture_entity(req, 'REQ-BUDGET-B', "Budget fixture", active, []),
    kb_query_entities(req, none, [], none, 1, 0, [Row], _),
    format(atom(Text), '~q', [[Row]]),
    string_length(Text, Chars),
    % Two bytes per accented letter: a budget of the character count (plus the
    % next row's share) cannot hold both rows once the bytes are counted.
    kb_query_entities(req, none, [], none, 1, 1, [Row2], _),
    format(atom(Text2), '~q', [[Row2]]),
    string_length(Text2, Chars2),
    Budget is Chars + Chars2 + 2,
    set_prolog_flag(kibi_query_page_bytes, Budget),
    kb_query_entities(req, none, [], none, 10, 0, Rows, _),
    set_prolog_flag(kibi_query_page_bytes, 0),
    assertion(length(Rows, 1)).

:- end_tests(kb_relationships).

make_journaled_store(Dir) :-
    make_directory_path(Dir),
    atom_concat(Dir, '/storage.json', Marker),
    setup_call_cleanup(
        open(Marker, write, Out),
        format(Out, '{"format":"kibi.rdf-journal.v1","schemaVersion":1}~n', []),
        close(Out)).

store_snapshot_file(Dir, Snapshot) :-
    atom_concat(Dir, '/rdf', Rdf),
    directory_member(Rdf, Snapshot, [extensions([trp]), recursive(true)]),
    !.

% Holds SWI-Prolog's background rdf_db garbage collector while Goal runs,
% so only the goal's own collection reclaims anything.  rdf_db starts that
% thread when it first has garbage to collect.
:- meta_predicate with_rdf_gc_paused(0).
with_rdf_gc_paused(Goal) :-
    rdf_assert('urn:kibi-test:gc', 'urn:kibi-test:started', 'urn:kibi-test:yes', kibi_test_gc),
    rdf_retractall(_, _, _, kibi_test_gc),
    wait_for_rdf_gc_thread(100),
    kb:with_background_rdf_gc_held(Goal).

wait_for_rdf_gc_thread(_) :-
    catch(thread_property('__rdf_GC', status(running)), _, fail),
    !.
wait_for_rdf_gc_thread(Tries) :-
    Tries > 0,
    sleep(0.01),
    Next is Tries - 1,
    wait_for_rdf_gc_thread(Next).


:- begin_tests(kb_persistence).

test(journal_persistence, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    % First session: attach, add entity, detach
    kb_attach(Dir),
    kb_assert_entity(req, [
        id='persistent-req',
        title="Persistent Entity",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_save,
    kb_detach,
    % Second session: reattach and verify
    kb_attach(Dir),
    kb_entity('persistent-req', Type, Props),
    assertion(Type == req),
    memberchk(title=TitleVal, Props),
    assertion(TitleVal = ^^("Persistent Entity", _)),
    kb_detach.

% A reloaded store carries expanded property URIs ('urn-kibi:Key') rather
% than the in-session 'kb:Key' atoms; the bounded proof-contract projection
% must still find every contracted test and project its source.
test(proof_contract_projection_survives_reload, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    kb_attach(Dir),
    assert_fixture_entity(test, 'TEST-RELOADED', "Reloaded test", active, [
        source=".kb/tests/TEST-RELOADED.md",
        proof_contract="{\"version\":\"kibi.proof-contract.v1\"}",
        proof_bindings="[{\"symbol_id\":\"SYM-RELOADED\"}]",
        proof_receipts="[{\"history\":\"large\"}]"
    ]),
    kb_save,
    kb_detach,
    kb_attach(Dir),
    kb_query_proof_contracts(none, 10, 0, Rows),
    kb_detach,
    assertion(Rows = [['TEST-RELOADED', test, _]]),
    Rows = [[_, _, Projected]],
    assertion(memberchk(proof_contract=_, Projected)),
    assertion(memberchk(proof_bindings=_, Projected)),
    assertion((memberchk(source=Source, Projected),
               Source = ^^(".kb/tests/TEST-RELOADED.md", _))),
    assertion(\+ memberchk(proof_receipts=_, Projected)).

% SWI-Prolog's rdf_db cannot write a journal for a graph whose URI is ~230
% characters or longer, which broke every write in a deeply nested workspace.
% A journaled store at such a path must still commit and reload its data.
test(journaled_store_survives_long_workspace_path, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Base),
    length(Filler, 60),
    maplist(=(0'x), Filler),
    atom_codes(Segment, Filler),
    atomic_list_concat([Base, Segment, Segment, Segment, Segment], '/', Dir),
    atom_length(Dir, Length),
    assertion(Length > 250),
    make_directory_path(Dir),
    atom_concat(Dir, '/storage.json', Marker),
    setup_call_cleanup(
        open(Marker, write, Out),
        format(Out, '{"format":"kibi.rdf-journal.v1","schemaVersion":1}~n', []),
        close(Out)),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='long-path-req',
        title="Long path entity",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, ChangeKind),
    assertion(ChangeKind == created),
    kb_detach,
    kb_attach(Dir),
    kb_entity('long-path-req', Type, _),
    kb_detach,
    assertion(Type == req).

% SWI-Prolog's rdf_db keeps retracted and reindexed triples until its garbage
% collector reclaims them, and a snapshot written before then can hold a
% reindexed triple twice.  With the background collector held, a compaction
% must still leave nothing to reclaim when it writes the snapshot.
test(snapshot_write_collects_garbage_first, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    with_rdf_gc_paused((
        forall(between(1, 20, I),
               ( format(atom(Id), 'gc-req-~d', [I]),
                 kb_commit_upsert(req, [
                     id=Id,
                     title="Garbage before snapshot",
                     status=active,
                     created_at="2026-11-17T00:00:00Z",
                     updated_at="2026-11-17T00:00:00Z",
                     source="test://kb.plt"
                 ], [], true, _) )),
        forall(between(1, 20, I),
               ( format(atom(Id), 'gc-req-~d', [I]),
                 kb_retract_entity(Id) )),
        kb_save,
        rdf_db:rdf_gc_info_(Before),
        arg(2, Before, GarbageBefore),
        assertion(GarbageBefore > 0),
        kb_storage_compact,
        rdf_db:rdf_gc_info_(After),
        arg(2, After, GarbageAfter),
        arg(3, After, ReindexedAfter)
    )),
    kb_detach,
    assertion(GarbageAfter == 0),
    assertion(ReindexedAfter == 0).

% A snapshot an earlier release saved with every triple twice is repaired on
% attach: each triple is held once, the repaired snapshot loads clean, and
% the repair is recorded for kb_status and kibi doctor.
test(attach_repairs_snapshot_with_duplicate_triples, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='dup-req',
        title="Duplicated on disk",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_storage_compact,
    kb:kb_graph(Graph),
    aggregate_all(count, rdf(_, _, _, Graph), Distinct),
    kb_detach,
    store_snapshot_file(Dir, Snapshot),
    % Loading a snapshot twice holds every triple twice, as the damaged
    % snapshots did.
    rdf_load_db(Snapshot),
    rdf_load_db(Snapshot),
    aggregate_all(count, rdf(_, _, _, Graph), Doubled),
    assertion(Doubled =:= 2 * Distinct),
    rdf_save_db(Snapshot, Graph),
    rdf_unload_graph(Graph),
    kb_attach(Dir),
    aggregate_all(count, rdf(_, _, _, Graph), Attached),
    kb_entity('dup-req', _, Props),
    kb_detach,
    assertion(Attached =:= Distinct),
    assertion(findall(T, member(title=T, Props), [_])),
    rdf_load_db(Snapshot),
    aggregate_all(count, rdf(_, _, _, Graph), Reloaded),
    rdf_unload_graph(Graph),
    assertion(Reloaded =:= Distinct),
    atom_concat(Dir, '/.kibi-store-repair.json', RepairFile),
    read_file_to_string(RepairFile, RepairText, []),
    atom_json_dict(RepairText, Repair, []),
    assertion(Repair.removedCopies =:= Distinct),
    assertion(Repair.duplicatedTriples =:= Distinct),
    assertion(Repair.loadedTriples =:= 2 * Distinct).

% An engine that has already built rdf_db's duplicate administration repairs
% the same damage: rdf/3 then answers the freshly loaded copies as well.
test(attach_repairs_duplicates_after_duplicate_administration,
     [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='dup-admin-req',
        title="Duplicated on disk",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_storage_compact,
    kb:kb_graph(Graph),
    aggregate_all(count, rdf(_, _, _, Graph), Distinct),
    kb_detach,
    store_snapshot_file(Dir, Snapshot),
    rdf_load_db(Snapshot),
    rdf_load_db(Snapshot),
    rdf_save_db(Snapshot, Graph),
    rdf_unload_graph(Graph),
    rdf_db:rdf_update_duplicates,
    kb_attach(Dir),
    aggregate_all(count, rdf(_, _, _, Graph), Attached),
    kb_detach,
    assertion(Attached =:= Distinct),
    atom_concat(Dir, '/.kibi-store-repair.json', RepairFile),
    assertion(exists_file(RepairFile)).

% Comparing every triple costs more than loading them, so a snapshot found
% clean is recorded and left alone until it is rewritten.
test(attach_checks_each_snapshot_once, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='once-req',
        title="Checked once",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_storage_compact,
    kb:kb_graph(Graph),
    aggregate_all(count, rdf(_, _, _, Graph), Distinct),
    kb_detach,
    atom_concat(Dir, '/.kibi-snapshot-checked', Checked),
    kb_attach(Dir),
    kb_detach,
    assertion(exists_file(Checked)),
    store_snapshot_file(Dir, Snapshot),
    rdf_load_db(Snapshot),
    rdf_load_db(Snapshot),
    rdf_save_db(Snapshot, Graph),
    rdf_unload_graph(Graph),
    % Recording the doubled files as checked shows that no comparison runs.
    kb:record_checked_snapshot(Dir),
    kb_attach(Dir),
    aggregate_all(count, rdf(_, _, _, Graph), Skipped),
    kb_detach,
    assertion(Skipped =:= 2 * Distinct),
    % A record of other files is no record of these.
    setup_call_cleanup(open(Checked, write, Stream),
                       write(Stream, 'another snapshot'),
                       close(Stream)),
    kb_attach(Dir),
    aggregate_all(count, rdf(_, _, _, Graph), Repaired),
    kb_detach,
    assertion(Repaired =:= Distinct).

% Skipping the comparison for a checked snapshot is safe because replaying the
% journal cannot double a triple: rdf_persistency replays with rdf_assert/4,
% which adds no second copy of a triple its graph holds.
test(journal_replay_cannot_double_a_checked_snapshot,
     [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='replay-req',
        title="Replayed",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_storage_compact,
    kb:kb_graph(Graph),
    findall(S-P-O, rdf_db:rdf(S, P, O, Graph), Triples),
    kb_detach,
    kb_attach(Dir),
    kb_detach,
    store_snapshot_file(Dir, Snapshot),
    file_name_extension(Base, trp, Snapshot),
    file_name_extension(Base, jrn, Journal),
    setup_call_cleanup(
        open(Journal, append, Stream, [encoding(utf8)]),
        ( format(Stream, "start([time(1.0)]).~n", []),
          forall(( between(1, 2, _), member(S-P-O, Triples) ),
                 format(Stream, "~q.~n", [assert(S, P, O)])),
          % One new triple, to show that this journal is replayed.
          format(Stream, "~q.~n",
                 [assert('urn:probe', 'urn:probe', literal(probe))]) ),
        close(Stream)),
    kb_attach(Dir),
    findall(S-P-O, rdf_db:rdf(S, P, O, Graph), Replayed),
    kb_detach,
    length(Triples, Held),
    length(Replayed, ReplayedCount),
    assertion(Held > 0),
    assertion(ReplayedCount =:= Held + 1).

% An attach cut off between removing the copies and writing the snapshot
% leaves the change in the journal only; the next attach writes the snapshot
% and the report.
test(attach_finishes_an_interrupted_repair, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='cut-off-req',
        title="Repair cut off",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_detach,
    kb:write_pending_store_repair(Dir, 14, 7, 7),
    kb_attach(Dir),
    kb_detach,
    atom_concat(Dir, '/.kibi-store-repair.pending.json', Pending),
    assertion(\+ exists_file(Pending)),
    atom_concat(Dir, '/.kibi-store-repair.json', RepairFile),
    read_file_to_string(RepairFile, RepairText, []),
    atom_json_dict(RepairText, Repair, []),
    assertion(Repair.loadedTriples =:= 14),
    assertion(Repair.duplicatedTriples =:= 7),
    assertion(Repair.removedCopies =:= 7),
    store_snapshot_file(Dir, Snapshot),
    assertion(exists_file(Snapshot)).

% A repair whose flush keeps the journal leaves the doubled snapshot on disk,
% so that snapshot is not recorded as checked and the repair stays pending.
test(attach_keeps_checking_until_the_clean_snapshot_is_written,
     [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='kept-req',
        title="Journal kept",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_storage_compact,
    kb:kb_graph(Graph),
    aggregate_all(count, rdf(_, _, _, Graph), Distinct),
    kb_detach,
    store_snapshot_file(Dir, Snapshot),
    rdf_load_db(Snapshot),
    rdf_load_db(Snapshot),
    rdf_save_db(Snapshot, Graph),
    rdf_unload_graph(Graph),
    atom_concat(Dir, '/.kibi-snapshot-checked', Checked),
    atom_concat(Dir, '/.kibi-store-repair.pending.json', Pending),
    atom_concat(Dir, '/.kibi-store-repair.json', Report),
    % The garbage that must be reclaimed before a snapshot never is.
    setup_call_cleanup(
        wrap_predicate(kb:collect_store_garbage, kb_plt_keep, _, fail),
        ( kb_attach(Dir),
          kb_detach,
          assertion(exists_file(Pending)),
          assertion(\+ exists_file(Checked)),
          % The retry writes no report and prints none.
          delete_file(Report),
          ks_stderr(( kb_attach(Dir), kb_detach ), Retry),
          assertion(\+ exists_file(Report)),
          assertion(\+ sub_string(Retry, _, _, _, "repaired branch store")),
          assertion(exists_file(Pending)),
          assertion(\+ exists_file(Checked))
        ),
        unwrap_predicate(kb:collect_store_garbage/0, kb_plt_keep)),
    ks_stderr(( kb_attach(Dir), kb_detach ), Written),
    assertion(\+ sub_string(Written, _, _, _, "repaired branch store")),
    assertion(\+ exists_file(Report)),
    assertion(\+ exists_file(Pending)),
    rdf_load_db(Snapshot),
    aggregate_all(count, rdf(_, _, _, Graph), Reloaded),
    rdf_unload_graph(Graph),
    assertion(Reloaded =:= Distinct).

ks_pending(Path, Record) :-
    setup_call_cleanup(open(Path, read, Stream),
                       json_read_dict(Stream, Record),
                       close(Stream)).

% A flush that never writes the snapshot, or that throws, is tried a bounded
% number of times; then the pending record says so and no attach flushes again
% until something else has rewritten the snapshot.
test(attach_stops_retrying_a_snapshot_that_cannot_be_written,
     [setup(cleanup_test_kb), cleanup(cleanup_test_kb),
      forall(member(Flush, [fail, throw(error(resource_error(disk), _))]))]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='stuck-req',
        title="Snapshot stuck",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_detach,
    kb:write_pending_store_repair(Dir, 14, 7, 7),
    atom_concat(Dir, '/.kibi-store-repair.pending.json', Pending),
    setup_call_cleanup(
        wrap_predicate(kb:collect_store_garbage, kb_plt_stuck, _, Flush),
        ( ks_stderr(( kb_attach(Dir), kb_detach ), _),
          ks_pending(Pending, First),
          assertion(First.attempts =:= 1),
          assertion(\+ get_dict(gaveUp, First, _)),
          % The fifth attempt is the last.
          kb:write_json_replacing(Pending, First.put(attempts, 4)),
          ks_stderr(( kb_attach(Dir), kb_detach ), Last),
          assertion(sub_string(Last, _, _, _, "gave up rewriting the snapshot")),
          ks_pending(Pending, After),
          assertion(After.gaveUp == true),
          assertion(After.attempts =:= 5),
          ks_stderr(( kb_attach(Dir), kb_detach ), Quiet),
          assertion(\+ sub_string(Quiet, _, _, _, "gave up")),
          ks_pending(Pending, Still),
          assertion(Still =@= After)
        ),
        unwrap_predicate(kb:collect_store_garbage/0, kb_plt_stuck)),
    % A later save writes the snapshot, and the next attach drops the record.
    kb_attach(Dir),
    kb_storage_compact,
    kb_detach,
    kb_attach(Dir),
    kb_detach,
    assertion(\+ exists_file(Pending)),
    atom_concat(Dir, '/.kibi-store-repair.given-up.json', Kept),
    assertion(\+ exists_file(Kept)).

% Deleting the pending record of a repair Kibi gave up on tries the snapshot
% again, although the journal already holds the repair and the graph loads with
% every triple once.
test(deleting_the_given_up_record_writes_the_snapshot_again,
     [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='retried-req',
        title="Snapshot retried",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_storage_compact,
    kb:kb_graph(Graph),
    aggregate_all(count, rdf(_, _, _, Graph), Distinct),
    kb_detach,
    store_snapshot_file(Dir, Snapshot),
    rdf_load_db(Snapshot),
    rdf_load_db(Snapshot),
    rdf_save_db(Snapshot, Graph),
    rdf_unload_graph(Graph),
    atom_concat(Dir, '/.kibi-store-repair.pending.json', Pending),
    atom_concat(Dir, '/.kibi-store-repair.given-up.json', Kept),
    setup_call_cleanup(
        wrap_predicate(kb:collect_store_garbage, kb_plt_full, _, fail),
        ( ks_stderr(( kb_attach(Dir), kb_detach ), _),
          ks_pending(Pending, First),
          kb:write_json_replacing(Pending, First.put(attempts, 4)),
          ks_stderr(( kb_attach(Dir), kb_detach ), Last),
          assertion(sub_string(Last, _, _, _, "gave up rewriting the snapshot")),
          assertion(exists_file(Kept)),
          % Deleted while the store still cannot be written: tried once more.
          delete_file(Pending),
          ks_stderr(( kb_attach(Dir), kb_detach ), _),
          ks_pending(Pending, Again),
          assertion(Again.attempts =:= 1),
          assertion(\+ get_dict(gaveUp, Again, _))
        ),
        unwrap_predicate(kb:collect_store_garbage/0, kb_plt_full)),
    kb:write_json_replacing(Pending, Again.put(attempts, 4)),
    setup_call_cleanup(
        wrap_predicate(kb:collect_store_garbage, kb_plt_full, _, fail),
        ks_stderr(( kb_attach(Dir), kb_detach ), _),
        unwrap_predicate(kb:collect_store_garbage/0, kb_plt_full)),
    % The space is freed and the record deleted, as the advice says.
    delete_file(Pending),
    ks_stderr(( kb_attach(Dir), kb_detach ), Written),
    assertion(\+ sub_string(Written, _, _, _, "repaired branch store")),
    assertion(\+ exists_file(Pending)),
    assertion(\+ exists_file(Kept)),
    rdf_load_db(Snapshot),
    aggregate_all(count, rdf(_, _, _, Graph), Reloaded),
    rdf_unload_graph(Graph),
    assertion(Reloaded =:= Distinct).

% A store that holds every triple once is attached without a repair record.
test(attach_leaves_clean_snapshot_unrecorded, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_journaled_store(Dir),
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='clean-req',
        title="Held once",
        status=active,
        created_at="2026-11-17T00:00:00Z",
        updated_at="2026-11-17T00:00:00Z",
        source="test://kb.plt"
    ], [], true, _),
    kb_storage_compact,
    kb_detach,
    kb_attach(Dir),
    kb_detach,
    atom_concat(Dir, '/.kibi-store-repair.json', RepairFile),
    assertion(\+ exists_file(RepairFile)).

:- end_tests(kb_persistence).

:- begin_tests(kb_entity_memo).

% kb_entity/3 memoizes decoded property lists per RDF generation. Every
% store change must be visible on the very next read.
memo_title(Id, Title) :-
    kb_entity(Id, _, Props),
    memberchk(title=Raw, Props),
    (Raw = ^^(Title0, _) -> true ; Title0 = Raw),
    atom_string(Title0, Title).

test(memo_sees_updates_rollbacks_and_deletes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-MEMO', "Before", active, []),
    memo_title('REQ-MEMO', Before),
    assertion(Before == "Before"),
    memo_title('REQ-MEMO', BeforeAgain),
    assertion(BeforeAgain == "Before"),
    assert_fixture_entity(req, 'REQ-MEMO', "After", active, []),
    memo_title('REQ-MEMO', After),
    assertion(After == "After"),
    catch(rdf_transaction((
              assert_fixture_entity(req, 'REQ-MEMO', "Rolled back", active, []),
              memo_title('REQ-MEMO', Inside),
              assertion(Inside == "Rolled back"),
              throw(rollback_probe)
          )),
          rollback_probe,
          true),
    memo_title('REQ-MEMO', AfterRollback),
    assertion(AfterRollback == "After"),
    kb_retract_entity('REQ-MEMO'),
    assertion(\+ kb_entity('REQ-MEMO', _, _)).

test(memo_does_not_leak_across_stores, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_root(Root),
    directory_file_path(Root, memo_a, StoreA),
    directory_file_path(Root, memo_b, StoreB),
    kb_attach(StoreA),
    assert_fixture_entity(req, 'REQ-MEMO-STORE', "Store A", active, []),
    memo_title('REQ-MEMO-STORE', InA),
    assertion(InA == "Store A"),
    kb_save,
    kb_detach,
    kb_attach(StoreB),
    assertion(\+ kb_entity('REQ-MEMO-STORE', _, _)),
    kb_detach,
    delete_directory_and_contents(StoreA),
    delete_directory_and_contents(StoreB).

% Incremental index rows are Prolog facts an RDF rollback does not undo,
% while rdf_generation reverts. The index check must still notice.
test(index_verification_survives_rollback, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-IDX-KEPT', "Kept", active, []),
    kb_query_entities(req, none, [], none, 10, 0, _, Before),
    assertion(Before == 1),
    catch(rdf_transaction((
              assert_fixture_entity(req, 'REQ-IDX-ROLLED', "Rolled", active, []),
              throw(rollback_probe)
          )),
          rollback_probe,
          true),
    kb_query_entities(req, 'REQ-IDX-ROLLED', [], none, 10, 0, _, Rolled),
    assertion(Rolled == 0),
    kb_query_entities(req, none, [], none, 10, 0, _, After),
    assertion(After == 1).

coverage_row_ids(Ids) :-
    discovery:coverage_report_json(req, [], true, true, 100, 0, unknown,
                                   '2026-09-27T00:00:00Z', 604800, Json),
    atom_json_dict(Json, Dict, []),
    findall(Id, (member(Row, Dict.rows), atom_string(Id, Row.id)), Ids).

test(coverage_memo_reflects_store_changes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-COV-A', "Coverage A", active, []),
    coverage_row_ids(First),
    assertion(First == ['REQ-COV-A']),
    coverage_row_ids(Repeat),
    assertion(Repeat == First),
    assert_fixture_entity(req, 'REQ-COV-B', "Coverage B", active, []),
    coverage_row_ids(Second),
    assertion(Second == ['REQ-COV-A', 'REQ-COV-B']).

% Receipt-history validation is memoized by content. Both outcomes must be
% cached (a helper that fails for one outcome silently recomputes forever)
% and a cached answer must equal a fresh one.
well_formed_history(TestId, Json, WellFormed) :-
    requirement_proof:inventory_entries(Json, Receipts),
    requirement_proof:pure_memo(receipt_history_well_formed, TestId-Receipts,
                                receipt_history_well_formed, WellFormed).

memoized(TestId, Json) :-
    requirement_proof:inventory_entries(Json, Receipts),
    variant_sha1(receipt_history_well_formed-(TestId-Receipts), Key),
    requirement_proof:pure_memo(Key, receipt_history_well_formed, _).

test(receipt_history_memo_caches_both_outcomes) :-
    retractall(requirement_proof:pure_memo(_, _, _)),
    proof_receipt_json('TEST-MEMO-RECEIPT',
                       'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
                       passed, '2026-09-27T00:00:00Z', '2026-09-27T00:01:00Z', Valid),
    % Production asks "is this history ill-formed?" with the output bound.
    assertion(\+ well_formed_history('TEST-MEMO-RECEIPT', Valid, false)),
    assertion(memoized('TEST-MEMO-RECEIPT', Valid)),
    well_formed_history('TEST-MEMO-RECEIPT', Valid, First),
    assertion(First == true),
    well_formed_history('TEST-MEMO-RECEIPT', Valid, Second),
    assertion(Second == true),
    % The same receipt claims a different test: shape-invalid for this one.
    well_formed_history('TEST-OTHER', Valid, Mismatch),
    assertion(Mismatch == false),
    assertion(memoized('TEST-OTHER', Valid)),
    well_formed_history('TEST-OTHER', Valid, MismatchAgain),
    assertion(MismatchAgain == false).

:- end_tests(kb_entity_memo).

:- begin_tests(search_candidates).

% Search candidates are projected rows: ranking fields only, never receipt
% histories or other large structured properties.
test(search_candidates_are_projected, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(test, 'TEST-SEARCH-PROJ', "Projected search test", active, [
        source="docs/search-proj.md",
        tags=[proof],
        proof_contract="{\"version\":\"kibi.proof-contract.v1\"}",
        proof_receipts="[{\"history\":\"large\"}]"
    ]),
    kb_search_entities(test, "projected search", 10, 0, Rows, Count),
    assertion(Count == 1),
    assertion(Rows = [['TEST-SEARCH-PROJ', test, _]]),
    Rows = [[_, _, Props]],
    assertion(memberchk(title=_, Props)),
    assertion(memberchk(source=_, Props)),
    assertion(memberchk(tags=_, Props)),
    assertion(\+ memberchk(proof_receipts=_, Props)),
    assertion(\+ memberchk(proof_contract=_, Props)),
    kb_entity('TEST-SEARCH-PROJ', test, Full),
    assertion(memberchk(proof_receipts=_, Full)).

test(list_search_candidates_pages_projected_rows_by_id, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-LIST-C', 'REQ-LIST-A', 'REQ-LIST-B']),
           assert_fixture_entity(req, Id, "Listed", active, [])),
    assert_fixture_entity(test, 'TEST-LIST', "Listed test", active, [
        proof_receipts="[{\"history\":\"large\"}]"
    ]),
    kb_list_search_candidates(req, 2, 0, First, Count),
    kb_list_search_candidates(req, 2, 2, Second, _),
    assertion(Count == 3),
    findall(Id, member([Id, _, _], First), FirstIds),
    findall(Id, member([Id, _, _], Second), SecondIds),
    assertion(FirstIds == ['REQ-LIST-A', 'REQ-LIST-B']),
    assertion(SecondIds == ['REQ-LIST-C']),
    kb_list_search_candidates(none, 10, 0, All, AllCount),
    assertion(AllCount == 4),
    forall(member([_, _, Props], All),
           assertion(\+ memberchk(proof_receipts=_, Props))),
    kb_entity_ids(Ids),
    assertion(Ids == ['REQ-LIST-A', 'REQ-LIST-B', 'REQ-LIST-C', 'TEST-LIST']).

test(list_search_candidates_filters_by_source_without_full_payloads, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(symbol, 'SYM-TAX-B', "Tax rounding", active, [
        sourceFile="src/tax.ts"
    ]),
    assert_fixture_entity(symbol, 'SYM-TAX-A', "Tax total", active, [
        sourceFile="src/tax.ts"
    ]),
    assert_fixture_entity(test, 'TEST-TAX', "Tax test", active, [
        sourceFile="tests/tax.test.ts",
        proof_receipts="[{\"history\":\"large\"}]"
    ]),
    assert_fixture_entity(symbol, 'SYM-BILLING', "Billing", active, [
        sourceFile="src/billing.ts"
    ]),
    kb_list_search_candidates(none, 'src/tax.ts', 10, 0, Rows, Count),
    assertion(Count == 2),
    findall(Id, member([Id, _, _], Rows), RowIds),
    assertion(RowIds == ['SYM-TAX-A', 'SYM-TAX-B']),
    kb_list_search_candidates(symbol, 'src/tax.ts', 1, 1, Second, _),
    assertion(Second = [['SYM-TAX-B', symbol, _]]),
    kb_list_search_candidates(none, 'tax', 10, 0, Matched, MatchedCount),
    assertion(MatchedCount == 3),
    forall(member([_, _, Props], Matched),
           assertion(\+ memberchk(proof_receipts=_, Props))),
    kb_list_search_candidates(none, none, 10, 0, _, AllCount),
    assertion(AllCount == 4).

% Later pages of a query reuse the ids its first page matched, until a write.
test(search_pages_reuse_matched_ids_until_a_write, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['TEST-PAGE-A', 'TEST-PAGE-B', 'TEST-PAGE-C']),
           assert_fixture_entity(test, Id, "Paged search", active, [])),
    kb_search_entities(test, "paged search", 2, 0, First, Count),
    kb_search_entities(test, "paged search", 2, 2, Second, _),
    assertion(Count == 3),
    findall(Id, member([Id, _, _], First), FirstIds),
    findall(Id, member([Id, _, _], Second), SecondIds),
    assertion(FirstIds == ['TEST-PAGE-A', 'TEST-PAGE-B']),
    assertion(SecondIds == ['TEST-PAGE-C']),
    assert_fixture_entity(test, 'TEST-PAGE-D', "Paged search", active, []),
    kb_search_entities(test, "paged search", 2, 2, Fresh, FreshCount),
    assertion(FreshCount == 4),
    findall(Id, member([Id, _, _], Fresh), FreshIds),
    assertion(FreshIds == ['TEST-PAGE-C', 'TEST-PAGE-D']).

:- end_tests(search_candidates).

:- begin_tests(status_freshness).

% Freshness scans every knowledge-lane and documentation file. The content
% test must be deterministic and run after the cheap mtime test: repeated
% id:/title:/status: keys previously produced a combinatorial number of
% redos per unchanged file (minutes of status time on real workspaces).
test(entity_documentation_check_is_deterministic_and_mtime_first) :-
    tmp_file_stream(text, File, Stream),
    format(Stream, "---~n", []),
    forall(between(1, 200, N),
           format(Stream, "id: X~d~ntitle: T~d~nstatus: active~n", [N, N])),
    format(Stream, "---~n", []),
    close(Stream),
    time_file(File, Modified),
    call_cleanup(status:newer_entity_documentation_file(File, 0), Det = true),
    assertion(Det == true),
    Future is Modified + 3600,
    statistics(inferences, I0),
    assertion(\+ status:newer_entity_documentation_file(File, Future)),
    statistics(inferences, I1),
    assertion(I1 - I0 < 1000),
    delete_file(File).

:- end_tests(status_freshness).

:- begin_tests(kb_source_queries).

test(matches_source_file_field, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-source-file',
        title="Source file symbol",
        status=active,
        created_at="2026-04-24T00:00:00Z",
        updated_at="2026-04-24T00:00:00Z",
        source="documentation/symbols.yaml#sym-source-file",
        sourceFile="packages/opencode/src/brief-intent.ts"
    ]),
    kb_entities_by_source('packages/opencode/src/brief-intent.ts', Ids),
    memberchk('sym-source-file', Ids).

test(falls_back_to_legacy_source_field, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-legacy-source',
        title="Legacy source symbol",
        status=active,
        created_at="2026-04-24T00:00:00Z",
        updated_at="2026-04-24T00:00:00Z",
        source="brief.md#4.3"
    ]),
    kb_entities_by_source('brief.md', Ids),
    memberchk('sym-legacy-source', Ids).

test(prefers_source_file_over_legacy_source, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-both-source-fields',
        title="Dual source symbol",
        status=active,
        created_at="2026-04-24T00:00:00Z",
        updated_at="2026-04-24T00:00:00Z",
        sourceFile="packages/opencode/src/brief-intent.ts",
        source="documentation/brief.md#4.3"
    ]),
    kb_entities_by_source('packages/opencode/src/brief-intent.ts', Ids),
    memberchk('sym-both-source-fields', Ids),
    kb_entities_by_source('documentation/brief.md', LegacyIds),
    \+ memberchk('sym-both-source-fields', LegacyIds).

test(file_lookup_returns_requirements_its_symbols_implement, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='REQ-FILE-IMPLEMENTED',
        title="Names ignore letter case",
        status=open,
        created_at="2026-11-24T00:00:00Z",
        updated_at="2026-11-24T00:00:00Z",
        source="requirements/REQ-FILE-IMPLEMENTED.md"
    ]),
    kb_assert_entity(req, [
        id='REQ-FILE-ELSEWHERE',
        title="Other file rule",
        status=open,
        created_at="2026-11-24T00:00:00Z",
        updated_at="2026-11-24T00:00:00Z",
        source="requirements/REQ-FILE-ELSEWHERE.md"
    ]),
    kb_assert_entity(symbol, [
        id='SYM-file-lookup',
        title="normalizeName",
        status=active,
        created_at="2026-11-24T00:00:00Z",
        updated_at="2026-11-24T00:00:00Z",
        source="symbols.yaml#SYM-file-lookup",
        sourceFile="src/tags/names.ts"
    ]),
    kb_assert_entity(symbol, [
        id='SYM-file-elsewhere',
        title="other",
        status=active,
        created_at="2026-11-24T00:00:00Z",
        updated_at="2026-11-24T00:00:00Z",
        source="symbols.yaml#SYM-file-elsewhere",
        sourceFile="src/other.ts"
    ]),
    kb_assert_relationship(implements, 'SYM-file-lookup', 'REQ-FILE-IMPLEMENTED', []),
    kb_assert_relationship(implements, 'SYM-file-elsewhere', 'REQ-FILE-ELSEWHERE', []),
    kb_entities_in_source('src/tags/names.ts', Ids),
    Ids == ['REQ-FILE-IMPLEMENTED', 'SYM-file-lookup'],
    kb_query_entities(req, none, [], 'src/tags/names.ts', 10, 0, Rows, Count),
    Count == 1,
    Rows = [['REQ-FILE-IMPLEMENTED', req, _]],
    kb_entities_by_source('src/tags/names.ts', OwnIds),
    OwnIds == ['SYM-file-lookup'].

test(indexed_search_materializes_only_matching_page, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='REQ-SEARCH-UNIQUE',
        title="Quasar authentication boundary",
        status=active,
        created_at="2026-08-12T00:00:00Z",
        updated_at="2026-08-12T00:00:00Z",
        source="documentation/generated-requirements.yaml",
        tags=[security]
    ]),
    kb_assert_entity(req, [
        id='REQ-SEARCH-OTHER',
        title="Unrelated cache policy",
        status=active,
        created_at="2026-08-12T00:00:00Z",
        updated_at="2026-08-12T00:00:00Z",
        source="documentation/generated-requirements.yaml"
    ]),
    kb_search_entities(req, "quasar auth", 10, 0, Rows, Count),
    assertion(Count == 1),
    Rows = [['REQ-SEARCH-UNIQUE', req, _]].

test(search_matches_the_words_of_an_entity_id, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ZEPHYR-QUOTA', "Unrelated cache policy", active, []),
    assert_fixture_entity(req, 'REQ-SEARCH-OTHER', "Unrelated cache policy", active, []),
    kb_search_entities(req, "zephyr", 10, 0, Rows, Count),
    assertion(Count == 1),
    assertion(Rows = [['REQ-ZEPHYR-QUOTA', req, _]]).

% The index also holds the words of an entity's type and of its owner,
% priority, severity, text reference and semantic text.
test(search_matches_the_type_and_search_fields, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(symbol, 'SYM-BILLING-TOTAL', "Billing total", active, []),
    assert_fixture_entity(req, 'REQ-BILLING-TOTAL', "Billing total", active, [owner=quillon]),
    assert_fixture_entity(req, 'REQ-BILLING-OTHER', "Billing total", active, []),
    kb_search_entities(none, "symbol", 10, 0, TypeRows, TypeCount),
    assertion(TypeCount == 1),
    assertion(TypeRows = [['SYM-BILLING-TOTAL', symbol, _]]),
    kb_search_entities(req, "quillon", 10, 0, OwnerRows, OwnerCount),
    assertion(OwnerCount == 1),
    assertion(OwnerRows = [['REQ-BILLING-TOTAL', req, _]]).

test(proof_contract_projection_pages_without_receipt_histories, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Contract = _{
        version: 'kibi.proof-contract.v1',
        integration: 'self-proof',
        required_proofs: [_{symbol_id: 'SYM-PROJECTION', target: default}],
        success_policy: all_required_first_attempt
    },
    atom_json_dict(ContractAtom, Contract, []),
    atom_string(ContractAtom, ContractJson),
    length(PaddingCodes, 8192),
    maplist(=('x'), PaddingCodes),
    string_chars(Padding, PaddingCodes),
    format(string(ReceiptHistory), '[{"history":"~s"}]', [Padding]),
    forall(
        between(1, 123, Number),
        ( format(atom(Id), 'TEST-PROJECTION-~d', [Number]),
          format(atom(NativeId), 'native-~d', [Number]),
          Bindings = [_{
              symbol_id: 'SYM-PROJECTION',
              target: default,
              native_id: NativeId
          }],
          atom_json_dict(BindingsAtom, Bindings, []),
          atom_string(BindingsAtom, BindingsJson),
          assert_fixture_entity(test, Id, "Projected test", active, [
              proof_contract=ContractJson,
              proof_bindings=BindingsJson,
              proof_receipts=ReceiptHistory
          ])
        )
    ),
    kb_query_proof_contracts(none, 37, 0, FirstPage),
    kb_query_proof_contracts(none, 37, 37, SecondPage),
    kb_query_proof_contracts(none, 37, 74, ThirdPage),
    kb_query_proof_contracts(none, 37, 111, FourthPage),
    kb_query_proof_contracts(some('TEST-PROJECTION-1'), 1, 0, ExactPage),
    length(FirstPage, 37),
    length(SecondPage, 37),
    length(ThirdPage, 37),
    length(FourthPage, 12),
    ExactPage = [['TEST-PROJECTION-1', test, _]],
    append([FirstPage, SecondPage, ThirdPage, FourthPage], Pages),
    findall(Id, member([Id, test, _], Pages), PageIds),
    sort(PageIds, SortedPageIds),
    PageIds == SortedPageIds,
    length(SortedPageIds, 123),
    forall(
        member([_, test, Projected], Pages),
        ( memberchk(proof_contract=_, Projected),
          memberchk(proof_bindings=_, Projected),
          memberchk(source=_, Projected),
          assertion(\+ memberchk(proof_receipts=_, Projected))
        )
    ).

test(accepts_symbol_metadata_fields, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-metadata-fields',
        title="Symbol metadata fields",
        status=active,
        created_at="2026-06-25T00:00:00Z",
        updated_at="2026-06-25T00:00:00Z",
        source="documentation/symbols.yaml#sym-metadata-fields",
        sourceFile="packages/cli/src/public/impact/analyzer.ts",
        symbol_role=behavioral,
        granularity_reason='module-level-behavior'
    ]),
    kb_entity('sym-metadata-fields', symbol, Props),
    memberchk(symbol_role=Role, Props),
    memberchk(granularity_reason=Reason, Props),
    assertion(Role = ^^("behavioral", _)),
    assertion(Reason = ^^("module-level-behavior", _)).

:- end_tests(kb_source_queries).

:- begin_tests(kb_audit).

test(audit_log_created_includes_change_kind, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='audit-test',
        title="Audit Test",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    changeset(_, upsert, 'audit-test', req-Props),
    memberchk(change_kind=created, Props),
    memberchk(title="Audit Test", Props).

test(audit_log_update_includes_change_kind, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='audit-update-test',
        title="Audit Test v1",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='audit-update-test',
        title="Audit Test v2",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-18T00:00:00Z",
        source="test://kb.plt"
    ]),
    findall(Props, changeset(_, upsert, 'audit-update-test', req-Props), PropsList),
    length(PropsList, 2),
    once((
        select(CreatedProps, PropsList, [UpdatedProps]),
        memberchk(change_kind=created, CreatedProps),
        memberchk(change_kind=updated, UpdatedProps)
    )),
    memberchk(title="Audit Test v2", UpdatedProps).

test(delete_audit_preserves_typed_metadata, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='audit-delete-test',
        title="Audit Delete Test",
        status=draft,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        text_ref="documentation/requirements/REQ-AUDIT.md#L10",
        semantic_text="Deletion must retain semantic audit metadata."
    ]),
    kb_retract_entity('audit-delete-test'),
    changeset(_, delete, 'audit-delete-test', req-Props),
    memberchk(id='audit-delete-test', Props),
    memberchk(title="Audit Delete Test", Props),
    memberchk(source="test://kb.plt", Props),
    memberchk(text_ref="documentation/requirements/REQ-AUDIT.md#L10", Props),
    memberchk(semantic_text="Deletion must retain semantic audit metadata.", Props).

:- end_tests(kb_audit).

:- begin_tests(kb_atomic_upsert).

test(commit_upsert_persists_entity_relationship_audits_and_snapshot,
     [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    kb_attach(Dir),
    kb_assert_entity(req, [
        id='commit-source',
        title="Commit source",
        status=active,
        created_at="2026-08-11T00:00:00Z",
        updated_at="2026-08-11T00:00:00Z",
        source="test://atomic-upsert"
    ]),
    kb_assert_entity(test, [
        id='commit-target',
        title="Commit target",
        status=active,
        created_at="2026-08-11T00:00:00Z",
        updated_at="2026-08-11T00:00:00Z",
        source="test://atomic-upsert"
    ]),
    kb_save,
    kb_commit_upsert(req, [
        id='commit-new',
        title="Committed requirement",
        status=active,
        created_at="2026-08-11T00:00:00Z",
        updated_at="2026-08-11T00:00:00Z",
        source="test://atomic-upsert"
    ], [rel(verified_by, 'commit-new', 'commit-target', [])], false, Kind),
    assertion(Kind == created),
    kb_entity('commit-new', req, _),
    kb_relationship(verified_by, 'commit-new', 'commit-target'),
    changeset(_, upsert, 'commit-new', req-EntityProps),
    memberchk(change_kind=created, EntityProps),
    changeset(_, upsert_rel, 'commit-new->commit-target', verified_by-RelProps),
    memberchk(from='commit-new', RelProps),
    memberchk(to='commit-target', RelProps),
    atom_concat(Dir, '/kb.rdf', DataFile),
    exists_file(DataFile),
    kb_detach,
    kb_attach(Dir),
    kb_entity('commit-new', req, _),
    kb_relationship(verified_by, 'commit-new', 'commit-target'),
    kb_detach.

test(commit_upsert_classifies_historical_entity_as_updated,
     [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    kb_attach(Dir),
    kb_assert_entity(req, [
        id='commit-existing',
        title="Before commit",
        status=active,
        created_at="2026-08-11T00:00:00Z",
        updated_at="2026-08-11T00:00:00Z",
        source="test://atomic-upsert"
    ]),
    kb_save,
    kb_detach,
    kb_attach(Dir),
    kb_commit_upsert(req, [
        id='commit-existing',
        title="After commit",
        status=active,
        created_at="2026-08-11T00:00:00Z",
        updated_at="2026-08-11T01:00:00Z",
        source="test://atomic-upsert"
    ], [], false, Kind),
    assertion(Kind == updated),
    changeset(_, upsert, 'commit-existing', req-Props),
    memberchk(change_kind=updated, Props),
    memberchk(title="After commit", Props),
    kb_detach,
    kb_attach(Dir),
    kb_entity('commit-existing', req, PropsAfter),
    memberchk(title=TitleAfter, PropsAfter),
    assertion(TitleAfter = ^^("After commit", _)),
    kb_detach.

:- end_tests(kb_atomic_upsert).

:- begin_tests(kb_strict_facts).

test(typed_literal_value_type_no_false_positive, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='fact-typed-vt-test',
        title="Typed VT regression",
        status=active,
        created_at="2026-04-24T00:00:00Z",
        updated_at="2026-04-24T00:00:00Z",
        source="test",
        fact_kind=property_value,
        subject_key="session",
        property_key="max_age",
        operator=eq,
        value_type='int',
        value_int=30
    ]),
    check_strict_fact_shape(Violations),
    \+ member(violation('strict-fact-shape', 'fact-typed-vt-test', _, _, _), Violations).

test(predicate_facts_have_no_strict_shape_false_positive, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-SCHEMA-CAN', "Predicate schema: auth.can/3", active, [
        fact_kind=predicate_schema,
        predicate_name="can",
        predicate_namespace="auth",
        predicate_arity=3,
        argument_names=["actor", "action", "resource"],
        argument_types=["role", "action", "resource"]
    ]),
    assert_fixture_entity(fact, 'FACT-CAN-USER-DELETE-POST', "User can delete post", active, [
        fact_kind=predicate,
        predicate_name="can",
        predicate_namespace="auth",
        predicate_args=["user", "delete", "post"],
        polarity=assert,
        canonical_key="auth.can.role:user.action:delete.resource:post.assert"
    ]),
    check_strict_fact_shape(Violations),
    \+ member(violation('strict-fact-shape', 'FACT-SCHEMA-CAN', _, _, _), Violations),
    \+ member(violation('strict-fact-shape', 'FACT-CAN-USER-DELETE-POST', _, _, _), Violations).

test(malformed_predicate_fact_reports_strict_shape_violation, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_raw_entity(fact, 'FACT-PREDICATE-MALFORMED', [
        id='FACT-PREDICATE-MALFORMED',
        title="Malformed predicate",
        status=active,
        created_at="2026-05-30T00:00:00Z",
        updated_at="2026-05-30T00:00:00Z",
        source="test://kb.plt",
        fact_kind=predicate,
        predicate_name="can"
    ]),
    check_strict_fact_shape(Violations),
    member(violation('strict-fact-shape', 'FACT-PREDICATE-MALFORMED', Description, _, _), Violations),
    sub_string(Description, _, _, _, "Predicate fact missing required field: predicate_args").

:- end_tests(kb_strict_facts).

:- begin_tests(kb_predicate_ontology).

test(predicate_schema_helper_reads_schema_fact, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-SCHEMA-CAN', "Predicate schema: auth.can/3", active, [
        fact_kind=predicate_schema,
        predicate_name="can",
        predicate_namespace="auth",
        predicate_arity=3,
        argument_names=["actor", "action", "resource"],
        argument_types=["role", "action", "resource"],
        aliases=["may", "is allowed to"],
        examples=["auth.can(user, delete, post)"]
    ]),
    predicate_schema('FACT-SCHEMA-CAN', auth, can, 3, [actor, action, resource], [role, action, resource]).

test(predicate_fact_helper_reads_ground_predicate_fact, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-CAN-USER-DELETE-POST', "User can delete post", active, [
        fact_kind=predicate,
        predicate_name="can",
        predicate_namespace="auth",
        predicate_args=["user", "delete", "post"],
        argument_types=["role", "action", "resource"],
        polarity=assert,
        canonical_key="auth.can.role:user.action:delete.resource:post.assert"
    ]),
    predicate_fact('FACT-CAN-USER-DELETE-POST', auth, can, [user, delete, post], assert).

test(opposite_ground_predicate_polarities_contradict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-PUBLISH-ASSERT', "Publishing allowed", active, [
        fact_kind=predicate,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_args=["suspended_user", "publish", "article"],
        polarity=assert,
        canonical_key="permission_rule(suspended_user,publish,article)",
        claim_key="CLAIM-1111111111111111",
        claim_text="Suspended users may publish articles"
    ]),
    assert_fixture_entity(fact, 'FACT-PUBLISH-DENY', "Publishing denied", active, [
        fact_kind=predicate,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_args=["suspended_user", "publish", "article"],
        polarity=deny,
        canonical_key="permission_rule(suspended_user,publish,article)",
        claim_key="CLAIM-2222222222222222",
        claim_text="Suspended users must not publish articles"
    ]),
    assert_fixture_entity(req, 'REQ-PUBLISH-ASSERT', "Allow publishing", open, [
        logic_claims=["CLAIM-1111111111111111"]
    ]),
    assert_fixture_entity(req, 'REQ-PUBLISH-DENY', "Deny publishing", open, [
        logic_claims=["CLAIM-2222222222222222"]
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-PUBLISH-ASSERT', 'FACT-PUBLISH-ASSERT', []),
    % A one-sided lookup before the opposing fact is linked must not leave a
    % stale predicate index behind for the lookups after it.
    assertion(\+ req_conflict_witness('REQ-PUBLISH-ASSERT', _, _)),
    kb_assert_relationship(requires_predicate, 'REQ-PUBLISH-DENY', 'FACT-PUBLISH-DENY', []),
    findall(Other, req_conflict_witness('REQ-PUBLISH-ASSERT', Other, _), Others),
    assertion(Others == ['REQ-PUBLISH-DENY']),
    findall(Other, req_conflict_witness(Other, 'REQ-PUBLISH-DENY', _), Partners),
    assertion(Partners == ['REQ-PUBLISH-ASSERT']),
    contradicting_reqs('REQ-PUBLISH-ASSERT', 'REQ-PUBLISH-DENY', Reason),
    sub_string(Reason, _, _, _, "Predicate conflict"),
    req_conflict_witness('REQ-PUBLISH-ASSERT', 'REQ-PUBLISH-DENY', Witness),
    assertion(Witness.kind == predicate),
    assertion(Witness.status == contradiction),
    assertion(Witness.schemaIds == []),
    assertion(Witness.left.factId == 'FACT-PUBLISH-ASSERT'),
    assertion(Witness.left.claimKey == 'CLAIM-1111111111111111'),
    assertion(Witness.left.term.polarity == assert),
    assertion(Witness.right.factId == 'FACT-PUBLISH-DENY'),
    assertion(Witness.right.claimKey == 'CLAIM-2222222222222222'),
    assertion(Witness.right.term.polarity == deny),
    assertion(Witness.predicateArgs == [suspended_user, publish, article]).

test(memoized_contradiction_witnesses_follow_writes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_permission_decision_fixture('FACT-MEMO-ALLOW', 'REQ-MEMO-ALLOW', "CLAIM-7777777777777777",
        ["coach", "read", "memo_request", "allow"], assert),
    check_domain_contradictions(Before),
    assertion(Before == []),
    assert_permission_decision_fixture('FACT-MEMO-DENY', 'REQ-MEMO-DENY', "CLAIM-8888888888888888",
        ["coach", "read", "memo_request", "deny"], deny),
    check_domain_contradictions(After),
    assertion(memberchk(violation('domain-contradictions', "REQ-MEMO-ALLOW/REQ-MEMO-DENY", _, _, _), After)),
    kb_domain_contradiction_pairs_examined(Pairs),
    assertion(Pairs == 1).

assert_permission_decision_fixture(FactId, ReqId, ClaimKey, Args, Polarity) :-
    atomic_list_concat(Args, ',', ArgsText),
    format(string(CanonicalKey), "permission_rule(~w)", [ArgsText]),
    assert_fixture_entity(fact, FactId, "Coach reading unassigned requests", active, [
        fact_kind=predicate,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_args=Args,
        polarity=Polarity,
        canonical_key=CanonicalKey,
        claim_key=ClaimKey,
        claim_text="Coaches read analysis requests that are not assigned to them"
    ]),
    assert_fixture_entity(req, ReqId, "Coach access to unassigned requests", open, [
        logic_claims=[ClaimKey]
    ]),
    kb_assert_relationship(requires_predicate, ReqId, FactId, []).

test(allow_and_deny_decisions_on_the_same_permission_contradict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_permission_decision_fixture('FACT-COACH-READ-ALLOW', 'REQ-COACH-READ-ALLOW', "CLAIM-5555555555555555",
        ["coach", "read", "unassigned_analysis_request", "allow"], assert),
    % kb_model writes a denial as decision deny with polarity deny.
    assert_permission_decision_fixture('FACT-COACH-READ-DENY', 'REQ-COACH-READ-DENY', "CLAIM-6666666666666666",
        ["coach", "read", "unassigned_analysis_request", "deny"], deny),
    contradicting_reqs('REQ-COACH-READ-ALLOW', 'REQ-COACH-READ-DENY', Reason),
    sub_string(Reason, _, _, _, "Decision conflict on default:permission_rule(coach,read,unassigned_analysis_request)"),
    req_conflict_witness('REQ-COACH-READ-ALLOW', 'REQ-COACH-READ-DENY', Witness),
    assertion(Witness.kind == predicate),
    assertion(Witness.keyArguments == [coach, read, unassigned_analysis_request]),
    assertion(Witness.schemaIds == []),
    assertion(Witness.left.term.args == [coach, read, unassigned_analysis_request, allow]),
    assertion(Witness.right.term.args == [coach, read, unassigned_analysis_request, deny]),
    assertion(\+ req_conflict_witness(_, 'REQ-COACH-READ-ALLOW', _)),
    check_domain_contradictions(Violations),
    assertion(memberchk(violation('domain-contradictions', "REQ-COACH-READ-ALLOW/REQ-COACH-READ-DENY", _, _, _), Violations)).

test(asserted_allow_and_deny_decisions_contradict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_permission_decision_fixture('FACT-COACH-READ-ALLOW', 'REQ-COACH-READ-ALLOW', "CLAIM-5555555555555555",
        ["coach", "read", "unassigned_analysis_request", "allow"], assert),
    assert_permission_decision_fixture('FACT-COACH-READ-DENY', 'REQ-COACH-READ-DENY', "CLAIM-6666666666666666",
        ["coach", "read", "unassigned_analysis_request", "deny"], assert),
    contradicting_reqs('REQ-COACH-READ-ALLOW', 'REQ-COACH-READ-DENY', _).

test(decisions_on_different_permission_keys_do_not_contradict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_permission_decision_fixture('FACT-COACH-READ-ALLOW', 'REQ-COACH-READ-ALLOW', "CLAIM-5555555555555555",
        ["coach", "read", "unassigned_analysis_request", "allow"], assert),
    assert_permission_decision_fixture('FACT-COACH-WRITE-DENY', 'REQ-COACH-WRITE-DENY', "CLAIM-7777777777777777",
        ["coach", "write", "unassigned_analysis_request", "deny"], deny),
    % "not allowed" against "denied" is the same decision.
    assert_permission_decision_fixture('FACT-GUEST-READ-NOT-ALLOWED', 'REQ-GUEST-READ-NOT-ALLOWED', "CLAIM-8888888888888888",
        ["guest", "read", "unassigned_analysis_request", "allow"], deny),
    assert_permission_decision_fixture('FACT-GUEST-READ-DENY', 'REQ-GUEST-READ-DENY', "CLAIM-9999999999999999",
        ["guest", "read", "unassigned_analysis_request", "deny"], assert),
    assertion(\+ contradicting_reqs(_, _, _)).

test(decision_conflicts_resolve_from_either_bound_requirement_and_follow_schema_changes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_permission_decision_fixture('FACT-COACH-READ-ALLOW', 'REQ-COACH-READ-ALLOW', "CLAIM-5555555555555555",
        ["coach", "read", "unassigned_analysis_request", "allow"], assert),
    assert_permission_decision_fixture('FACT-COACH-READ-DENY', 'REQ-COACH-READ-DENY', "CLAIM-6666666666666666",
        ["coach", "read", "unassigned_analysis_request", "deny"], deny),
    % The search answer layer asks with one side bound, in both orders.
    once(req_conflict_witness('REQ-COACH-READ-ALLOW', OtherOfAllow, _)),
    assertion(OtherOfAllow == 'REQ-COACH-READ-DENY'),
    once(req_conflict_witness(OtherOfDeny, 'REQ-COACH-READ-DENY', _)),
    assertion(OtherOfDeny == 'REQ-COACH-READ-ALLOW'),
    % A project schema added afterwards replaces the built-in signature: the
    % memoized decision signatures must not outlive the KB change.
    assert_fixture_entity(fact, 'FACT-SCHEMA-PERMISSION-RULE-LOCAL', "Permission rule", active, [
        fact_kind=predicate_schema,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_arity=4,
        argument_names=["actor", "action", "resource", "decision"],
        argument_types=["actor", "action", "resource", "decision"]
    ]),
    assertion(\+ req_conflict_witness('REQ-COACH-READ-ALLOW', _, _)).

test(project_schema_without_key_arguments_keeps_decisions_multivalued, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-SCHEMA-PERMISSION-RULE-LOCAL', "Permission rule", active, [
        fact_kind=predicate_schema,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_arity=4,
        argument_names=["actor", "action", "resource", "decision"],
        argument_types=["actor", "action", "resource", "decision"]
    ]),
    assert_permission_decision_fixture('FACT-COACH-READ-ALLOW', 'REQ-COACH-READ-ALLOW', "CLAIM-5555555555555555",
        ["coach", "read", "unassigned_analysis_request", "allow"], assert),
    assert_permission_decision_fixture('FACT-COACH-READ-DENY', 'REQ-COACH-READ-DENY', "CLAIM-6666666666666666",
        ["coach", "read", "unassigned_analysis_request", "deny"], assert),
    assertion(\+ contradicting_reqs(_, _, _)).

test(logic_coverage_requires_every_declared_claim_to_be_grounded, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-LOGIC-COVERAGE', "Compound requirement", open, [
        logic_claims=["CLAIM-3333333333333333", "CLAIM-4444444444444444"]
    ]),
    assert_fixture_entity(fact, 'FACT-LOGIC-COVERED', "Covered predicate", active, [
        fact_kind=predicate,
        predicate_name="dependency_rule",
        predicate_args=["checkout", "payment", "submission"],
        polarity=assert,
        canonical_key="dependency_rule(checkout,payment,submission)",
        claim_key="CLAIM-3333333333333333",
        claim_text="Checkout requires payment before submission"
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-LOGIC-COVERAGE', 'FACT-LOGIC-COVERED', []),
    check_logic_coverage(Violations),
    member(violation('logic-coverage', 'REQ-LOGIC-COVERAGE', Description, _, _), Violations),
    sub_string(Description, _, _, _, "CLAIM-4444444444444444").

test(logic_coverage_accepts_complete_ground_manifest, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-LOGIC-COMPLETE', "Complete requirement", open, [
        logic_claims=["CLAIM-5555555555555555"]
    ]),
    assert_fixture_entity(fact, 'FACT-LOGIC-COMPLETE', "Ground predicate", active, [
        fact_kind=predicate,
        predicate_name="dependency_rule",
        predicate_args=["checkout", "payment", "submission"],
        polarity=assert,
        canonical_key="dependency_rule(checkout,payment,submission)",
        claim_key="CLAIM-5555555555555555",
        claim_text="Checkout requires payment before submission"
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-LOGIC-COMPLETE', 'FACT-LOGIC-COMPLETE', []),
    check_logic_coverage(Violations),
    \+ member(violation('logic-coverage', 'REQ-LOGIC-COMPLETE', _, _, _), Violations).

test(logic_coverage_allows_explicit_unresolved_inventory, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Modeled = 'CLAIM-AAAAAAAABBBBBBBB',
    OntologyGap = 'CLAIM-CCCCCCCCDDDDDDDD',
    ModeledString = "CLAIM-AAAAAAAABBBBBBBB",
    Inventory = [
        _{claim_key: Modeled, claim_text: "A modeled claim", role: normative, status: modeled, span: _{start: 0, end: 15}},
        _{claim_key: OntologyGap, claim_text: "An unsupported domain claim", role: normative, status: ontology_gap, span: _{start: 16, end: 43}}
    ],
    assert_fixture_entity(req, 'REQ-LOGIC-UNRESOLVED', "Modeled and unresolved", open, [
        logic_claims=[Modeled, OntologyGap],
        semantic_inventory=Inventory
    ]),
    assert_fixture_entity(fact, 'FACT-LOGIC-MODELED', "Ground modeled claim", active, [
        fact_kind=property_value,
        subject_key="checkout",
        property_key="modeled_claim",
        operator=eq,
        value_type=string,
        value_string="true",
        claim_key=ModeledString,
        claim_text="A modeled claim"
    ]),
    kb_assert_relationship(requires_property, 'REQ-LOGIC-UNRESOLVED', 'FACT-LOGIC-MODELED', []),
    check_logic_coverage(Violations),
    \+ member(violation('logic-coverage', 'REQ-LOGIC-UNRESOLVED', _, _, _), Violations).

test(logic_coverage_rejects_multiple_ground_facts_for_one_claim, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-LOGIC-DUPLICATE-CLAIM', "Duplicate claim", open, [
        logic_claims=["CLAIM-7777777777777777"]
    ]),
    assert_fixture_entity(fact, 'FACT-LOGIC-DUPLICATE-A', "First ground predicate", active, [
        fact_kind=predicate,
        predicate_name="dependency_rule",
        predicate_args=["checkout", "payment", "submission"],
        polarity=assert,
        canonical_key="dependency_rule(checkout,payment,submission)",
        claim_key="CLAIM-7777777777777777",
        claim_text="Checkout requires payment before submission"
    ]),
    assert_fixture_entity(fact, 'FACT-LOGIC-DUPLICATE-B', "Second ground predicate", active, [
        fact_kind=predicate,
        predicate_name="temporal_order",
        predicate_args=["checkout", "payment", "submission"],
        polarity=assert,
        canonical_key="temporal_order(checkout,payment,submission)",
        claim_key="CLAIM-7777777777777777",
        claim_text="Checkout requires payment before submission"
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-LOGIC-DUPLICATE-CLAIM', 'FACT-LOGIC-DUPLICATE-A', []),
    kb_assert_relationship(requires_predicate, 'REQ-LOGIC-DUPLICATE-CLAIM', 'FACT-LOGIC-DUPLICATE-B', []),
    check_logic_coverage(Violations),
    member(violation('logic-coverage', 'REQ-LOGIC-DUPLICATE-CLAIM', Description, _, _), Violations),
    sub_string(Description, _, _, _, "more than once").

test(logic_coverage_rejects_duplicate_terms_with_distinct_claim_keys, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-LOGIC-DUPLICATE-TERM', "Duplicate term", open, [
        logic_claims=["CLAIM-8888888888888888", "CLAIM-9999999999999999"]
    ]),
    assert_fixture_entity(fact, 'FACT-LOGIC-TERM-A', "First wording", active, [
        fact_kind=predicate,
        predicate_name="dependency_rule",
        predicate_args=["checkout", "payment", "submission"],
        polarity=assert,
        canonical_key="dependency_rule(checkout,payment,submission)",
        claim_key="CLAIM-8888888888888888",
        claim_text="Checkout requires payment before submission"
    ]),
    assert_fixture_entity(fact, 'FACT-LOGIC-TERM-B', "Punctuation variant", active, [
        fact_kind=predicate,
        predicate_name="dependency_rule",
        predicate_args=["checkout", "payment", "submission"],
        polarity=assert,
        canonical_key="dependency_rule(checkout,payment,submission)",
        claim_key="CLAIM-9999999999999999",
        claim_text="Checkout requires payment before submission,"
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-LOGIC-DUPLICATE-TERM', 'FACT-LOGIC-TERM-A', []),
    kb_assert_relationship(requires_predicate, 'REQ-LOGIC-DUPLICATE-TERM', 'FACT-LOGIC-TERM-B', []),
    check_logic_coverage(Violations),
    member(violation('logic-coverage', 'REQ-LOGIC-DUPLICATE-TERM', Description, _, _), Violations),
    sub_string(Description, _, _, _, "duplicate logical ground term").

test(logical_claim_provenance_requires_key_and_text, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    \+ assert_fixture_entity(fact, 'FACT-INCOMPLETE-CLAIM', "Incomplete logical claim", active, [
        fact_kind=predicate,
        predicate_name="dependency_rule",
        predicate_args=["checkout", "payment", "submission"],
        polarity=assert,
        canonical_key="dependency_rule(checkout,payment,submission)",
        claim_key="CLAIM-6666666666666666"
    ]),
    \+ kb_entity('FACT-INCOMPLETE-CLAIM', _, _).

:- end_tests(kb_predicate_ontology).

:- begin_tests(kb_mutex).

test(mutex_protection, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Spawn multiple threads asserting entities concurrently
    numlist(1, 10, Nums),
    maplist(spawn_entity_thread, Nums, Threads),
    maplist(thread_join, Threads, _),
    % Verify all 10 thread entities exist
    findall(Id, (kb_entity(Id, req, _), atom_concat('thread-req-', _, Id)), ThreadIds),
    length(ThreadIds, 10).

spawn_entity_thread(N, ThreadId) :-
    atom_concat('thread-req-', N, Id),
    atom_concat('Thread Entity ', N, TitleAtom),
    atom_string(TitleAtom, Title),
    thread_create((
        kb_assert_entity(req, [
            id=Id,
            title=Title,
            status=draft,
            created_at="2026-02-17T00:00:00Z",
            updated_at="2026-02-17T00:00:00Z",
            source="test://kb.plt"
        ])
    ), ThreadId, []).

:- end_tests(kb_mutex).

:- begin_tests(kb_inference).

% Truth-table matrix:
% - dead code = missing production ownership (`implements`) for symbol-traceability
% - untested code = missing `covered_by` evidence
% - uncovered code = `covered_by` exists but no canonical requirement/scenario path

test(transitively_implements_direct, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-a',
        title="Req A",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(symbol, [
        id='sym-a',
        title="Sym A",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(implements, 'sym-a', 'req-a', []),
    transitively_implements('sym-a', 'req-a').

test(transitively_implements_does_not_treat_coverage_as_ownership, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-b',
        title="Req B",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(test, [
        id='test-b',
        title="Test B",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-b',
        title="Sym B",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(validates, 'test-b', 'req-b', []),
    kb_assert_relationship(covered_by, 'sym-b', 'test-b', []),
    \+ transitively_implements('sym-b', 'req-b').

test(symbol_traceability_rejects_covered_by_validates_path, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-trace-validates',
        title="Req Trace Validates",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(test, [
        id='test-trace-validates',
        title="Test Trace Validates",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-trace-validates',
        title="Sym Trace Validates",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(validates, 'test-trace-validates', 'req-trace-validates', []),
    kb_assert_relationship(covered_by, 'sym-trace-validates', 'test-trace-validates', []),
    check_symbol_traceability(false, Violations),
    member(violation('symbol-traceability', 'sym-trace-validates', _, _, _), Violations).

test(symbol_traceability_rejects_covered_by_verified_by_path, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-trace-verified',
        title="Req Trace Verified",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(test, [
        id='test-trace-verified',
        title="Test Trace Verified",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-trace-verified',
        title="Sym Trace Verified",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(verified_by, 'req-trace-verified', 'test-trace-verified', []),
    kb_assert_relationship(covered_by, 'sym-trace-verified', 'test-trace-verified', []),
    check_symbol_traceability(false, Violations),
    member(violation('symbol-traceability', 'sym-trace-verified', _, _, _), Violations).

test(symbol_traceability_ignores_executable_for_path, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(test, [
        id='test-executable-only',
        title="Executable Test Only",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-executable-only',
        title="Executable Symbol Only",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(executable_for, 'sym-executable-only', 'test-executable-only', []),
    check_symbol_traceability(false, Violations),
    \+ member(violation('symbol-traceability', 'sym-executable-only', _, _, _), Violations).

test(executable_test_symbol_detects_test_code, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(test, [
        id='test-executable-helper',
        title="Executable Helper Test",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-executable-helper',
        title="Executable Helper Symbol",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(executable_for, 'sym-executable-helper', 'test-executable-helper', []),
    executable_test_symbol('sym-executable-helper').

test(production_symbol_coverage_helper_accepts_direct_req_test_fallback, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-direct-helper',
        title="Req Direct Helper",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(test, [
        id='test-direct-helper',
        title="Test Direct Helper",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-direct-helper',
        title="Sym Direct Helper",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(validates, 'test-direct-helper', 'req-direct-helper', []),
    kb_assert_relationship(covered_by, 'sym-direct-helper', 'test-direct-helper', []),
    production_symbol_covered_for_requirement('sym-direct-helper', 'req-direct-helper').

test(production_symbol_coverage_helper_accepts_verified_by_only_path, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-verified-by',
        title="Req Verified By Only",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(test, [
        id='test-verified-by',
        title="Test Verified By Only",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-verified-by',
        title="Sym Verified By Only",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(verified_by, 'req-verified-by', 'test-verified-by', []),
    kb_assert_relationship(covered_by, 'sym-verified-by', 'test-verified-by', []),
    production_symbol_covered_for_requirement('sym-verified-by', 'req-verified-by').

test(production_symbol_coverage_helper_rejects_direct_req_test_fallback_when_scenario_exists, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-scenario-helper',
        title="Req Scenario Helper",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(scenario, [
        id='scen-scenario-helper',
        title="Scenario Helper",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(test, [
        id='test-scenario-helper',
        title="Test Scenario Helper",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-scenario-helper',
        title="Sym Scenario Helper",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(specified_by, 'req-scenario-helper', 'scen-scenario-helper', []),
    kb_assert_relationship(validates, 'test-scenario-helper', 'req-scenario-helper', []),
    kb_assert_relationship(covered_by, 'sym-scenario-helper', 'test-scenario-helper', []),
    \+ production_symbol_covered_for_requirement('sym-scenario-helper', 'req-scenario-helper').

test(production_symbol_coverage_works_with_unbound_req_when_other_reqs_have_scenarios, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    kb_assert_entity(req, [
        id='req-with-scenario',
        title="Decoy Req With Scenario",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(scenario, [
        id='scen-decoy',
        title="Decoy Scenario",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(specified_by, 'req-with-scenario', 'scen-decoy', []),
    kb_assert_entity(req, [
        id='req-fallback',
        title="Req Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(test, [
        id='test-fallback',
        title="Test Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-fallback',
        title="Sym Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(verified_by, 'req-fallback', 'test-fallback', []),
    kb_assert_relationship(covered_by, 'sym-fallback', 'test-fallback', []),
    production_symbol_covered_for_requirement('sym-fallback', _),
    \+ symbol_no_req_coverage('sym-fallback', _),
    check_symbol_coverage(Violations),
    \+ member(violation('symbol-coverage', 'sym-fallback', _, _, _), Violations).

test(symbol_coverage_accepts_direct_req_test_fallback_without_scenario, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-direct-fallback',
        title="Req Direct Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(test, [
        id='test-direct-fallback',
        title="Test Direct Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-direct-fallback',
        title="Sym Direct Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(validates, 'test-direct-fallback', 'req-direct-fallback', []),
    kb_assert_relationship(covered_by, 'sym-direct-fallback', 'test-direct-fallback', []),
    check_symbol_coverage(Violations),
    \+ member(violation('symbol-coverage', 'sym-direct-fallback', _, _, _), Violations).

test(symbol_coverage_rejects_direct_req_test_fallback_when_scenario_exists, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-scenario-fallback',
        title="Req Scenario Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    kb_assert_entity(scenario, [
        id='scen-scenario-fallback',
        title="Scenario Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(test, [
        id='test-scenario-fallback',
        title="Test Scenario Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-scenario-fallback',
        title="Sym Scenario Fallback",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(specified_by, 'req-scenario-fallback', 'scen-scenario-fallback', []),
    kb_assert_relationship(validates, 'test-scenario-fallback', 'req-scenario-fallback', []),
    kb_assert_relationship(covered_by, 'sym-scenario-fallback', 'test-scenario-fallback', []),
    check_symbol_coverage(Violations),
    member(violation('symbol-coverage', 'sym-scenario-fallback', _, _, _), Violations).

test(mixed_role_symbol_rejects_executable_for_and_implements, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-mixed-role',
        title="Req Mixed Role",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(test, [
        id='test-mixed-role',
        title="Test Mixed Role",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-mixed-role',
        title="Sym Mixed Role",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(executable_for, 'sym-mixed-role', 'test-mixed-role', []),
    catch(
        kb_assert_relationship(implements, 'sym-mixed-role', 'req-mixed-role', []),
        error(validation_error(_), _),
        true
    ).

test(transitively_depends, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-1',
        title="Req 1",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='req-2',
        title="Req 2",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='req-3',
        title="Req 3",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(depends_on, 'req-1', 'req-2', []),
    kb_assert_relationship(depends_on, 'req-2', 'req-3', []),
    transitively_depends('req-1', 'req-3').

test(coverage_gap_missing_both, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-gap',
        title="Req Gap",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt",
        priority=must
    ]),
    coverage_gap('req-gap', missing_scenario_and_test).

test(untested_symbols, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-untested',
        title="Sym Untested",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    untested_symbols(Symbols),
    memberchk('sym-untested', Symbols).

test(executable_test_symbols_excluded_from_untested_symbols, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(test, [
        id='test-executable-untested',
        title="Executable Untested Test",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-executable-untested',
        title="Executable Untested Symbol",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(executable_for, 'sym-executable-untested', 'test-executable-untested', []),
    untested_symbols(Symbols),
    \+ memberchk('sym-executable-untested', Symbols),
    \+ production_symbol_untested('sym-executable-untested').

test(stale_entity, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-old',
        title="Old Req",
        status=active,
        created_at="2020-01-01T00:00:00Z",
        updated_at="2020-01-01T00:00:00Z",
        source="test://kb.plt"
    ]),
    stale('req-old', 30).

test(orphaned_symbol, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-orphan',
        title="Sym Orphan",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    orphaned('sym-orphan').

test(executable_test_symbols_are_not_orphaned, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(test, [
        id='test-executable-orphan',
        title="Executable Orphan Test",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-executable-orphan',
        title="Executable Orphan Symbol",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(executable_for, 'sym-executable-orphan', 'test-executable-orphan', []),
    \+ orphaned('sym-executable-orphan').

test(conflicting_adrs, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-conflict',
        title="Sym Conflict",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(adr, [
        id='adr-1',
        title="ADR 1",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(adr, [
        id='adr-2',
        title="ADR 2",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrained_by, 'sym-conflict', 'adr-1', []),
    kb_assert_relationship(constrained_by, 'sym-conflict', 'adr-2', []),
    conflicting('adr-1', 'adr-2').

test(deprecated_still_used, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(symbol, [
        id='sym-legacy',
        title="Sym Legacy",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(adr, [
        id='adr-legacy',
        title="ADR Legacy",
        status=deprecated,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrained_by, 'sym-legacy', 'adr-legacy', []),
    deprecated_still_used('adr-legacy', Symbols),
    memberchk('sym-legacy', Symbols).

test(impacted_by_change, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-main',
        title="Req Main",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='req-dependent',
        title="Req Dep",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(depends_on, 'req-dependent', 'req-main', []),
    impacted_by_change('req-dependent', 'req-main').

test(affected_symbols, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(req, [
        id='req-base',
        title="Req Base",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='req-child',
        title="Req Child",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(symbol, [
        id='sym-child',
        title="Sym Child",
        status=active,
        created_at="2026-02-17T00:00:00Z",
        updated_at="2026-02-17T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(depends_on, 'req-child', 'req-base', []),
    kb_assert_relationship(implements, 'sym-child', 'req-child', []),
    affected_symbols('req-base', Symbols),
    memberchk('sym-child', Symbols).

test(contradicting_reqs, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='fact-user-role',
        title="User Role Assignment",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="user.role_assignment"
    ]),
    kb_assert_entity(fact, [
        id='fact-limit-2',
        title="Maximum of Two",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user.role_assignment",
        property_key="max_roles",
        operator=eq,
        value_type=int,
        value_int=2
    ]),
    kb_assert_entity(fact, [
        id='fact-limit-3',
        title="Maximum of Three",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user.role_assignment",
        property_key="max_roles",
        operator=eq,
        value_type=int,
        value_int=3
    ]),
    kb_assert_entity(req, [
        id='req-role-2',
        title="Users have max 2 roles",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='req-role-3',
        title="Users have max 3 roles",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'req-role-2', 'fact-user-role', []),
    kb_assert_relationship(constrains, 'req-role-3', 'fact-user-role', []),
    kb_assert_relationship(requires_property, 'req-role-2', 'fact-limit-2', []),
    kb_assert_relationship(requires_property, 'req-role-3', 'fact-limit-3', []),
    contradicting_reqs('req-role-2', 'req-role-3', _).

test(contradicting_reqs_ignores_superseded, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='fact-user-role',
        title="User Role Assignment",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="user.role_assignment"
    ]),
    kb_assert_entity(fact, [
        id='fact-limit-2',
        title="Maximum of Two",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user.role_assignment",
        property_key="max_roles",
        operator=eq,
        value_type=int,
        value_int=2
    ]),
    kb_assert_entity(fact, [
        id='fact-limit-3',
        title="Maximum of Three",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user.role_assignment",
        property_key="max_roles",
        operator=eq,
        value_type=int,
        value_int=3
    ]),
    kb_assert_entity(req, [
        id='req-role-2',
        title="Users have max 2 roles",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='req-role-3',
        title="Users have max 3 roles",
        status=active,
        created_at="2026-02-20T00:00:00Z",
        updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'req-role-2', 'fact-user-role', []),
    kb_assert_relationship(constrains, 'req-role-3', 'fact-user-role', []),
    kb_assert_relationship(requires_property, 'req-role-2', 'fact-limit-2', []),
    kb_assert_relationship(requires_property, 'req-role-3', 'fact-limit-3', []),
    kb_assert_relationship(supersedes, 'req-role-3', 'req-role-2', []),
    \+ contradicting_reqs(_, _, _).

:- end_tests(kb_inference).

:- begin_tests(kb_coverage_depth).

test(coverage_report_classifies_requirement_depths, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    seed_coverage_depth_fixture,
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    Rows = Report.rows,
    coverage_row(Rows, 'REQ-DIRECT-E2E', DirectE2e),
    assertion(DirectE2e.coverageDepth == direct_passing_e2e),
    assertion(DirectE2e.coverage_depth == direct_passing_e2e),
    assertion(DirectE2e.coverageStatus == uncovered),
    assertion(DirectE2e.evaluated == true),
    assertion(DirectE2e.directTests == ['TEST-DIRECT-E2E']),
    assertion(DirectE2e.verificationScopes == [end_to_end]),
    coverage_row(Rows, 'REQ-SCENARIO-E2E', ScenarioE2e),
    assertion(ScenarioE2e.coverageDepth == scenario_passing_e2e),
    assertion(ScenarioE2e.scenarioTests == ['TEST-SCENARIO-E2E']),
    coverage_row(Rows, 'REQ-UNIT-ONLY', UnitOnly),
    assertion(UnitOnly.coverageDepth == unit_only),
    assertion(UnitOnly.testStatuses == [passing]),
    coverage_row(Rows, 'REQ-NONPASSING', Nonpassing),
    assertion(Nonpassing.coverageDepth == open_or_nonpassing_tests_only),
    assertion(Nonpassing.testStatuses == [failing, open]),
    coverage_row(Rows, 'REQ-SCENARIO-ONLY', ScenarioOnly),
    assertion(ScenarioOnly.coverageDepth == scenario_only_no_test),
    coverage_row(Rows, 'REQ-NO-EVIDENCE', NoEvidence),
    assertion(NoEvidence.coverageDepth == no_test_evidence),
    assertion(NoEvidence.coverageStatus == uncovered).

test(typed_verification_scope_beats_legacy_e2e_heuristics, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-TYPED-BEATS-LEGACY', "Typed beats legacy", active, [priority=must]),
    assert_fixture_entity(test, 'TEST-TYPED-UNIT-LEGACY-E2E', "Typed unit legacy e2e", passing, [
        verification_scope=unit,
        tags=[e2e],
        source="tests/e2e/typed-unit.test.ts"
    ]),
    kb_assert_relationship(verified_by, 'REQ-TYPED-BEATS-LEGACY', 'TEST-TYPED-UNIT-LEGACY-E2E', []),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-TYPED-BEATS-LEGACY', Row),
    assertion(Row.coverageDepth == unit_only),
    assertion(Row.verificationScopes == [unit]).

test(requirement_proof_rejects_structural_coverage_without_semantics_or_scenario_e2e, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROOF-STRUCTURAL-ONLY', "Structural coverage only", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-PROOF-STRUCTURAL-ONLY', "Structural scenario", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-DIRECT-E2E', "Direct passing E2E", passing, [verification_scope=end_to_end]),
    kb_assert_relationship(specified_by, 'REQ-PROOF-STRUCTURAL-ONLY', 'SCEN-PROOF-STRUCTURAL-ONLY', []),
    kb_assert_relationship(verified_by, 'REQ-PROOF-STRUCTURAL-ONLY', 'TEST-PROOF-DIRECT-E2E', []),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-PROOF-STRUCTURAL-ONLY', Row),
    assertion(Row.coverageStatus == fully_covered),
    assertion(Row.proofVersion == 'kibi.requirement-proof.v5'),
    assertion(Row.proofStatus == missing),
    assertion(memberchk(missing_semantic_inventory, Row.proofGaps)),
    assertion(memberchk(missing_logic_claims, Row.proofGaps)),
    assertion(memberchk(missing_scenario_test, Row.proofGaps)),
    assertion(memberchk(missing_production_symbol, Row.proofGaps)),
    assertion(Row.proofStages.passingE2e.status == missing),
    assertion(Report.summary.proofMissing == 1),
    coverage_report_json(req, [], false, true, 100, 0, GapsJsonString),
    json_string_dict(GapsJsonString, GapsReport),
    coverage_row(GapsReport.rows, 'REQ-PROOF-STRUCTURAL-ONLY', _).

test(requirement_proof_fails_closed_on_dangling_declared_scenario, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROOF-DANGLING-SCENARIO', "Dangling scenario target", active, []),
    assert_fixture_entity(req, 'REQ-PROOF-DANGLING-WRONG-TYPE', "Wrong type scenario target", active, []),
    assert_fixture_entity(scenario, 'SCEN-PROOF-DANGLING-VALID', "Valid scenario target", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-DANGLING-E2E', "Valid scenario E2E", passing, [verification_scope=end_to_end]),
    kb_assert_relationship(specified_by, 'REQ-PROOF-DANGLING-SCENARIO', 'SCEN-PROOF-DANGLING-VALID', []),
    % Preserve a declared edge whose target was removed or has the wrong type.
    assert_raw_relationship(specified_by, 'REQ-PROOF-DANGLING-SCENARIO', 'SCEN-PROOF-DANGLING-MISSING'),
    assert_raw_relationship(specified_by, 'REQ-PROOF-DANGLING-SCENARIO', 'REQ-PROOF-DANGLING-WRONG-TYPE'),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-DANGLING-VALID', 'TEST-PROOF-DANGLING-E2E', []),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-PROOF-DANGLING-SCENARIO', Row),
    assertion(Row.proofStages.scenarios.status == missing),
    assertion(Row.proofStages.scenarios.scenarios == ['SCEN-PROOF-DANGLING-VALID']),
    assertion(Row.proofStages.scenarios.scenarioTargets == ['REQ-PROOF-DANGLING-WRONG-TYPE', 'SCEN-PROOF-DANGLING-MISSING', 'SCEN-PROOF-DANGLING-VALID']),
    assertion(Row.proofStages.scenarios.invalidScenarioTargets == ['REQ-PROOF-DANGLING-WRONG-TYPE', 'SCEN-PROOF-DANGLING-MISSING']),
    assertion(memberchk(missing_scenario, Row.proofGaps)).

test(requirement_proof_fails_closed_on_dangling_declared_scenario_test, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROOF-DANGLING-TEST', "Dangling scenario test target", active, []),
    assert_fixture_entity(req, 'REQ-PROOF-DANGLING-TEST-WRONG-TYPE', "Wrong type scenario test target", active, []),
    assert_fixture_entity(scenario, 'SCEN-PROOF-DANGLING-TEST', "Scenario with mixed test targets", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-DANGLING-TEST-VALID', "Valid scenario E2E", passing, [verification_scope=end_to_end]),
    kb_assert_relationship(specified_by, 'REQ-PROOF-DANGLING-TEST', 'SCEN-PROOF-DANGLING-TEST', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-DANGLING-TEST', 'TEST-PROOF-DANGLING-TEST-VALID', []),
    % Keep the valid target and retain malformed declared targets for proof diagnostics.
    assert_raw_relationship(verified_by, 'SCEN-PROOF-DANGLING-TEST', 'TEST-PROOF-DANGLING-TEST-MISSING'),
    assert_raw_relationship(verified_by, 'SCEN-PROOF-DANGLING-TEST', 'REQ-PROOF-DANGLING-TEST-WRONG-TYPE'),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-PROOF-DANGLING-TEST', Row),
    assertion(Row.proofStages.scenarioTests.status == missing),
    assertion(Row.proofStages.scenarioTests.tests == ['TEST-PROOF-DANGLING-TEST-VALID']),
    assertion(Row.proofStages.scenarioTests.scenarioTestTargets == ['REQ-PROOF-DANGLING-TEST-WRONG-TYPE', 'TEST-PROOF-DANGLING-TEST-MISSING', 'TEST-PROOF-DANGLING-TEST-VALID']),
    assertion(Row.proofStages.scenarioTests.invalidScenarioTestTargets == ['REQ-PROOF-DANGLING-TEST-WRONG-TYPE', 'TEST-PROOF-DANGLING-TEST-MISSING']),
    scenario_obligation_for(Row.proofStages.passingE2e.scenarioObligations, 'SCEN-PROOF-DANGLING-TEST', Obligation),
    assertion(Obligation.tests == ['TEST-PROOF-DANGLING-TEST-VALID']),
    assertion(Obligation.invalidScenarioTestTargets == ['REQ-PROOF-DANGLING-TEST-WRONG-TYPE', 'TEST-PROOF-DANGLING-TEST-MISSING']),
    assertion(memberchk(missing_scenario_test, Obligation.gaps)),
    assertion(memberchk(missing_scenario_test, Row.proofGaps)).

test(requirement_proof_marks_noncurrent_requirements_not_applicable, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROOF-OLD', "Superseded proof requirement", superseded, [priority=must]),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-PROOF-OLD', Row),
    assertion(Row.proofStatus == not_applicable),
    assertion(Row.proofGaps == []),
    assertion(Report.summary.proofNotApplicable == 1).

test(requirement_proof_uncovered_behavioral_implementation_still_blocks, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROOF-BEHAVIORAL-GAP', "Behavioral proof gap", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-BEHAVIORAL-E2E', "Behavioral proof E2E", passing, [verification_scope=end_to_end]),
    assert_fixture_entity(symbol, 'SYM-PROOF-BEHAVIORAL-GAP', "runtime_behavior", active, [
        symbol_role=behavioral,
        sourceFile="src/runtime.ts"
    ]),
    kb_assert_relationship(implements, 'SYM-PROOF-BEHAVIORAL-GAP', 'REQ-PROOF-BEHAVIORAL-GAP', []),
    requirement_proof:production_symbol_stage(
        'REQ-PROOF-BEHAVIORAL-GAP',
        ['TEST-PROOF-BEHAVIORAL-E2E'],
        Stage,
        Symbols
    ),
    assertion(Symbols == ['SYM-PROOF-BEHAVIORAL-GAP']),
    assertion(Stage.structuralSymbols == []),
    assertion(Stage.uncoveredSymbols == ['SYM-PROOF-BEHAVIORAL-GAP']),
    assertion(Stage.status == missing).

test(requirement_proof_type_shape_contract_is_not_runtime_e2e_or_coordinate_evidence, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROOF-TYPE-SHAPE', "Type-shape proof contract", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-TYPE-SHAPE-E2E', "Type-shape scenario E2E", passing, [verification_scope=end_to_end]),
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proof_receipt_json_scoped('PR-TEST000000001', 'TEST-PROOF-TYPE-SHAPE-UNIT', unit, Snapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', UnitReceiptJson),
    assert_fixture_entity(test, 'TEST-PROOF-TYPE-SHAPE-UNIT', "Type import contract", passing, [
        verification_scope=unit,
        proof_receipts=UnitReceiptJson
    ]),
    assert_fixture_entity(symbol, 'SYM-PROOF-RUNTIME', "runtime_behavior", active, [
        symbol_role=behavioral,
        sourceFile="src/runtime.ts",
        sourceLine=1,
        sourceColumn=0,
        sourceEndLine=3,
        sourceEndColumn=1
    ]),
    assert_fixture_entity(symbol, 'SYM-PROOF-TYPE-SHAPE', "RuntimeShape", active, [
        symbol_role='type-shape',
        sourceFile="src/runtime.ts"
    ]),
    kb_assert_relationship(implements, 'SYM-PROOF-RUNTIME', 'REQ-PROOF-TYPE-SHAPE', []),
    kb_assert_relationship(implements, 'SYM-PROOF-TYPE-SHAPE', 'REQ-PROOF-TYPE-SHAPE', []),
    kb_assert_relationship(covered_by, 'SYM-PROOF-RUNTIME', 'TEST-PROOF-TYPE-SHAPE-E2E', []),
    kb_assert_relationship(covered_by, 'SYM-PROOF-TYPE-SHAPE', 'TEST-PROOF-TYPE-SHAPE-UNIT', []),
    requirement_proof:requirement_proof_context(Snapshot, '2026-08-10T12:05:00Z', 604800, Context),
    requirement_proof:production_symbol_stage(
        'REQ-PROOF-TYPE-SHAPE',
        ['TEST-PROOF-TYPE-SHAPE-E2E'],
        [],
        [],
        Context,
        Stage,
        Symbols
    ),
    assertion(Symbols == ['SYM-PROOF-RUNTIME']),
    assertion(Stage.structuralSymbols == ['SYM-PROOF-TYPE-SHAPE']),
    assertion(Stage.uncoveredSymbols == []),
    assertion(Stage.status == passed),
    requirement_proof:source_coordinate_stage(
        [source="documentation/requirements/type-shape.md"],
        [],
        Symbols,
        CoordinateStage
    ),
    assertion(CoordinateStage.status == passed),
    assertion(CoordinateStage.missingSymbols == []).

test(requirement_proof_preserves_structurally_tested_type_shape_symbols, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROOF-STRUCTURAL-TYPE', "Structural type requirement", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-STRUCTURAL-E2E', "Structural scenario E2E", passing, [verification_scope=end_to_end]),
    assert_fixture_entity(test, 'TEST-PROOF-STRUCTURAL-UNIT', "Structural type unit contract", active, [verification_scope=unit]),
    assert_fixture_entity(symbol, 'SYM-PROOF-STRUCTURAL-TYPE', "StructuralType", active, [
        symbol_role='type-shape',
        sourceFile="src/structural.ts"
    ]),
    kb_assert_relationship(implements, 'SYM-PROOF-STRUCTURAL-TYPE', 'REQ-PROOF-STRUCTURAL-TYPE', []),
    kb_assert_relationship(covered_by, 'SYM-PROOF-STRUCTURAL-TYPE', 'TEST-PROOF-STRUCTURAL-UNIT', []),
    requirement_proof:production_symbol_stage(
        'REQ-PROOF-STRUCTURAL-TYPE',
        ['TEST-PROOF-STRUCTURAL-E2E'],
        Stage,
        Symbols
    ),
    assertion(Symbols == []),
    assertion(Stage.structuralSymbols == ['SYM-PROOF-STRUCTURAL-TYPE']),
    % An authored active status is not evidence: without a current passing
    % receipt on the unit test the type-shape symbol is uncovered.
    assertion(Stage.status == missing),
    assertion(Stage.uncoveredSymbols == ['SYM-PROOF-STRUCTURAL-TYPE']),
    assertion(sub_atom(Stage.reason, _, _, _, 'type-shape symbol(s) lack a covered_by unit test')),
    assertion(kb_entity('SYM-PROOF-STRUCTURAL-TYPE', symbol, _)),
    Stages = _{productionSymbols: Stage},
    assertion(\+ requirement_proof:proof_gap_present(missing_production_symbol, Stages)),
    assertion(requirement_proof:proof_gap_present(missing_production_symbol_coverage, Stages)),
    production_explanation(Stage, 'SYM-PROOF-STRUCTURAL-TYPE', Explanation),
    assertion(Explanation.status == uncovered),
    assertion(Explanation.reason == structural_unit_receipt_not_current).

test(requirement_proof_requires_the_complete_semantic_scenario_e2e_symbol_chain, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ClaimKey = 'CLAIM-ABCDEF0123456789',
    ClaimKeyString = "CLAIM-ABCDEF0123456789",
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proof_receipt_json(
        'TEST-PROOF-COMPLETE-E2E',
        Snapshot,
        passed,
        '2026-08-10T11:55:00Z',
        '2026-08-10T12:00:00Z',
        ReceiptJson
    ),
    proof_receipt_json(
        'TEST-PROOF-COMPLETE-SECOND-E2E',
        Snapshot,
        passed,
        '2026-08-10T11:55:00Z',
        '2026-08-10T12:00:00Z',
        SecondReceiptJson
    ),
    Inventory = [_{
        claim_key: ClaimKey,
        claim_text: "Coverage reports expose conservative proof outcomes",
        role: normative,
        status: modeled,
        span: _{start: 0, end: 51}
    }],
    assert_fixture_entity(req, 'REQ-PROOF-COMPLETE', "Conservative requirement proof", active, [
        priority=must,
        logic_claims=[ClaimKey],
        semantic_inventory=Inventory
    ]),
    assert_fixture_entity(fact, 'FACT-PROOF-SUBJECT', "Coverage report subject", active, [
        fact_kind=subject,
        subject_key="kibi.coverage.report"
    ]),
    assert_fixture_entity(fact, 'FACT-PROOF-PROPERTY', "Proof outcome property", active, [
        fact_kind=property_value,
        subject_key="kibi.coverage.report",
        property_key="proof_outcome",
        operator=eq,
        value_type=string,
        value_string="conservative",
        claim_key=ClaimKeyString,
        claim_text="Coverage reports expose conservative proof outcomes"
    ]),
    assert_fixture_entity(scenario, 'SCEN-PROOF-COMPLETE', "Inspect a requirement proof", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-COMPLETE-E2E', "Requirement proof E2E", passing, [
        verification_scope=end_to_end,
        proof_receipts=ReceiptJson
    ]),
    % The second scenario exercises the failure side: an optimistic outcome is refused.
    assert_fixture_entity(scenario, 'SCEN-PROOF-COMPLETE-SECOND', "Inspect a second requirement proof path", active, [expects=rejection]),
    assert_fixture_entity(fact, 'FACT-PROOF-OPTIMISTIC', "Optimistic proof outcome", active, [
        fact_kind=property_value,
        subject_key="kibi.coverage.report",
        property_key="proof_outcome",
        operator=eq,
        value_type=string,
        value_string="optimistic"
    ]),
    kb_assert_relationship(assumes, 'SCEN-PROOF-COMPLETE-SECOND', 'FACT-PROOF-OPTIMISTIC', []),
    assert_fixture_entity(test, 'TEST-PROOF-COMPLETE-SECOND-E2E', "Second requirement proof E2E", passing, [
        verification_scope=end_to_end,
        proof_receipts=SecondReceiptJson
    ]),
    assert_fixture_entity(test, 'TEST-PROOF-COMPLETE-SECOND-UNIT', "Second requirement proof unit helper", active, [
        verification_scope=unit
    ]),
    assert_fixture_entity(symbol, 'SYM-PROOF-PRODUCTION', "requirement_proof", active, [
        sourceFile="packages/core/src/requirement_proof.pl",
        sourceLine=10,
        sourceColumn=0,
        sourceEndLine=30,
        sourceEndColumn=1
    ]),
    assert_fixture_entity(symbol, 'SYM-PROOF-E2E', "requirement proof E2E test", active, [
        sourceFile="packages/core/tests/kb.plt",
        sourceLine=1300,
        sourceColumn=0,
        sourceEndLine=1340,
        sourceEndColumn=1
    ]),
    kb_assert_relationship(constrains, 'REQ-PROOF-COMPLETE', 'FACT-PROOF-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-PROOF-COMPLETE', 'FACT-PROOF-PROPERTY', []),
    kb_assert_relationship(specified_by, 'REQ-PROOF-COMPLETE', 'SCEN-PROOF-COMPLETE', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-COMPLETE', 'TEST-PROOF-COMPLETE-E2E', []),
    kb_assert_relationship(specified_by, 'REQ-PROOF-COMPLETE', 'SCEN-PROOF-COMPLETE-SECOND', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-COMPLETE-SECOND', 'TEST-PROOF-COMPLETE-SECOND-E2E', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-COMPLETE-SECOND', 'TEST-PROOF-COMPLETE-SECOND-UNIT', []),
    kb_assert_relationship(implements, 'SYM-PROOF-PRODUCTION', 'REQ-PROOF-COMPLETE', []),
    kb_assert_relationship(covered_by, 'SYM-PROOF-PRODUCTION', 'TEST-PROOF-COMPLETE-E2E', []),
    kb_assert_relationship(covered_by, 'SYM-PROOF-PRODUCTION', 'TEST-PROOF-COMPLETE-SECOND-E2E', []),
    kb_assert_relationship(executable_for, 'SYM-PROOF-E2E', 'TEST-PROOF-COMPLETE-E2E', []),
    kb_assert_relationship(executable_for, 'SYM-PROOF-E2E', 'TEST-PROOF-COMPLETE-SECOND-E2E', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-PROOF-COMPLETE', Row),
    assertion(Row.testCount == 3),
    assertion(Row.proofStatus == tested),
    assertion(Row.evidenceLevel == tested),
    assertion((member(E2e, Row.evidence), get_dict(kind, E2e, e2e), get_dict(level, E2e, tested))),
    assertion(Row.proofGaps == []),
    assertion(Row.proofAdvisories == []),
    assertion(Row.proofStages.sourceCoordinates.requirementPath == 'test://kb.plt'),
    assertion(memberchk(_{id: 'SYM-PROOF-PRODUCTION', path: 'packages/core/src/requirement_proof.pl', line: 10, column: 0, endLine: 30, endColumn: 1}, Row.proofStages.sourceCoordinates.coordinates)),
    assertion(memberchk(_{id: 'SCEN-PROOF-COMPLETE', path: 'test://kb.plt'}, Row.proofStages.scenarios.sources)),
    assertion(Row.proofStages.semanticInventory.status == passed),
    assertion(Row.proofStages.logicGrounding.status == passed),
    assertion(Row.proofStages.contradictions.outcome == no_conflict_found),
    assertion(Row.proofStages.passingE2e.tests == ['TEST-PROOF-COMPLETE-E2E', 'TEST-PROOF-COMPLETE-SECOND-E2E']),
    evidence_for_test(Row.proofStages.passingE2e.receiptEvidence, 'TEST-PROOF-COMPLETE-E2E', ReceiptEvidence),
    assertion(ReceiptEvidence.state == passed),
    assertion(ReceiptEvidence.codeSnapshot == Snapshot),
    assertion(ReceiptEvidence.receiptId == 'PR-TEST000000001'),
    assertion(Row.proofStages.executableSymbols.symbols == ['SYM-PROOF-E2E']),
    assertion(Row.proofStages.productionSymbols.symbols == ['SYM-PROOF-PRODUCTION']),
    assertion(Row.proofStages.sourceCoordinates.status == passed),
    assertion(Report.summary.proofTested == 1),
    assert_fixture_entity(fact, 'FACT-PROOF-PROPERTY', "Proof outcome property", active, [
        fact_kind=property_value,
        subject_key="kibi.coverage.report",
        property_key="proof_outcome",
        operator=eq,
        value_type=string,
        value_string="conservative",
        claim_key=ClaimKeyString,
        claim_text="A different proposition with a reused key"
    ]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, MismatchJsonString),
    json_string_dict(MismatchJsonString, MismatchReport),
    coverage_row(MismatchReport.rows, 'REQ-PROOF-COMPLETE', MismatchRow),
    assertion(MismatchRow.proofStatus == unresolved),
    assertion(MismatchRow.proofStages.logicGrounding.claimTextMismatchClaims == [ClaimKey]),
    assertion(memberchk(ambiguous_logic_grounding, MismatchRow.proofGaps)),
    proof_receipt_json(
        'TEST-PROOF-COMPLETE-FAILED',
        Snapshot,
        failed,
        '2026-08-10T11:55:00Z',
        '2026-08-10T12:00:00Z',
        FailedReceiptJson
    ),
    assert_fixture_entity(scenario, 'SCEN-PROOF-COMPLETE-NO-TEST', "Missing scenario evidence", active, []),
    assert_fixture_entity(scenario, 'SCEN-PROOF-COMPLETE-FAILED', "Failed scenario evidence", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-COMPLETE-FAILED', "Failed requirement proof E2E", passing, [
        verification_scope=end_to_end,
        proof_receipts=FailedReceiptJson
    ]),
    kb_assert_relationship(specified_by, 'REQ-PROOF-COMPLETE', 'SCEN-PROOF-COMPLETE-NO-TEST', []),
    kb_assert_relationship(specified_by, 'REQ-PROOF-COMPLETE', 'SCEN-PROOF-COMPLETE-FAILED', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-COMPLETE-FAILED', 'TEST-PROOF-COMPLETE-FAILED', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, IncompleteJson),
    json_string_dict(IncompleteJson, IncompleteReport),
    coverage_row(IncompleteReport.rows, 'REQ-PROOF-COMPLETE', IncompleteRow),
    assertion(IncompleteRow.proofStatus == missing),
    assertion(memberchk(missing_scenario_test, IncompleteRow.proofGaps)),
    assertion(memberchk(failed_proof_receipt, IncompleteRow.proofGaps)),
    assertion(memberchk('TEST-PROOF-COMPLETE-FAILED', IncompleteRow.proofStages.passingE2e.failedReceiptTests)),
    scenario_obligation_for(IncompleteRow.proofStages.passingE2e.scenarioObligations, 'SCEN-PROOF-COMPLETE-NO-TEST', NoTestObligation),
    assertion(memberchk(missing_scenario_test, NoTestObligation.gaps)),
    scenario_obligation_for(IncompleteRow.proofStages.passingE2e.scenarioObligations, 'SCEN-PROOF-COMPLETE-FAILED', FailedObligation),
    assertion(memberchk(failed_proof_receipt, FailedObligation.gaps)).

test(requirement_proof_extra_missing_receipts_block_when_strict_proof_exists, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ClaimKey = 'CLAIM-ABCDEF0123456789',
    ClaimKeyString = "CLAIM-ABCDEF0123456789",
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proof_receipt_json(
        'TEST-PROOF-ADVISORY-E2E',
        Snapshot,
        passed,
        '2026-08-10T11:55:00Z',
        '2026-08-10T12:00:00Z',
        ReceiptJson
    ),
    Inventory = [_{
        claim_key: ClaimKey,
        claim_text: "Coverage reports expose conservative proof outcomes",
        role: normative,
        status: modeled,
        span: _{start: 0, end: 51}
    }],
    assert_fixture_entity(req, 'REQ-PROOF-ADVISORY', "Conservative requirement proof with extra test", active, [
        priority=must,
        source=".kb/requirements/REQ-PROOF-ADVISORY.md",
        logic_claims=[ClaimKey],
        semantic_inventory=Inventory
    ]),
    assert_fixture_entity(fact, 'FACT-PROOF-ADV-SUBJECT', "Coverage report subject", active, [
        fact_kind=subject,
        subject_key="kibi.coverage.report",
        source=".kb/facts/FACT-PROOF-ADV-SUBJECT.md"
    ]),
    assert_fixture_entity(fact, 'FACT-PROOF-ADV-PROPERTY', "Proof outcome property", active, [
        fact_kind=property_value,
        subject_key="kibi.coverage.report",
        property_key="proof_outcome",
        operator=eq,
        value_type=string,
        value_string="conservative",
        claim_key=ClaimKeyString,
        claim_text="Coverage reports expose conservative proof outcomes",
        source=".kb/facts/FACT-PROOF-ADV-PROPERTY.md"
    ]),
    assert_fixture_entity(scenario, 'SCEN-PROOF-ADVISORY', "Inspect a requirement proof", active, [
        source=".kb/scenarios/SCEN-PROOF-ADVISORY.md"
    ]),
    assert_fixture_entity(scenario, 'SCEN-PROOF-ADVISORY-EXTRA', "Inspect extra evidence", active, [
        expects=rejection,
        source=".kb/scenarios/SCEN-PROOF-ADVISORY-EXTRA.md"
    ]),
    assert_fixture_entity(fact, 'FACT-PROOF-ADV-OPTIMISTIC', "Optimistic proof outcome", active, [
        fact_kind=property_value,
        subject_key="kibi.coverage.report",
        property_key="proof_outcome",
        operator=eq,
        value_type=string,
        value_string="optimistic"
    ]),
    kb_assert_relationship(assumes, 'SCEN-PROOF-ADVISORY-EXTRA', 'FACT-PROOF-ADV-OPTIMISTIC', []),
    assert_fixture_entity(test, 'TEST-PROOF-ADVISORY-E2E', "Requirement proof E2E", passing, [
        verification_scope=end_to_end,
        proof_receipts=ReceiptJson,
        source="documentation/tests/e2e/advisory.test.ts"
    ]),
    assert_fixture_entity(test, 'TEST-PROOF-ADVISORY-EXTRA', "Additional E2E without a receipt", passing, [
        verification_scope=end_to_end,
        source="documentation/tests/e2e/advisory-extra.test.ts"
    ]),
    assert_fixture_entity(symbol, 'SYM-PROOF-ADV-PRODUCTION', "requirement_proof", active, [
        sourceFile="packages/core/src/requirement_proof.pl",
        sourceLine=10,
        sourceColumn=0,
        sourceEndLine=30,
        sourceEndColumn=1
    ]),
    assert_fixture_entity(symbol, 'SYM-PROOF-ADV-E2E', "requirement proof E2E test", active, [
        sourceFile="packages/core/tests/kb.plt",
        sourceLine=1300,
        sourceColumn=0,
        sourceEndLine=1340,
        sourceEndColumn=1
    ]),
    kb_assert_relationship(constrains, 'REQ-PROOF-ADVISORY', 'FACT-PROOF-ADV-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-PROOF-ADVISORY', 'FACT-PROOF-ADV-PROPERTY', []),
    kb_assert_relationship(specified_by, 'REQ-PROOF-ADVISORY', 'SCEN-PROOF-ADVISORY', []),
    kb_assert_relationship(specified_by, 'REQ-PROOF-ADVISORY', 'SCEN-PROOF-ADVISORY-EXTRA', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-ADVISORY', 'TEST-PROOF-ADVISORY-E2E', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-ADVISORY-EXTRA', 'TEST-PROOF-ADVISORY-EXTRA', []),
    kb_assert_relationship(implements, 'SYM-PROOF-ADV-PRODUCTION', 'REQ-PROOF-ADVISORY', []),
    kb_assert_relationship(covered_by, 'SYM-PROOF-ADV-PRODUCTION', 'TEST-PROOF-ADVISORY-E2E', []),
    kb_assert_relationship(executable_for, 'SYM-PROOF-ADV-E2E', 'TEST-PROOF-ADVISORY-E2E', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-PROOF-ADVISORY', Row),
    assertion(Row.proofStatus == unresolved),
    assertion(memberchk(missing_proof_receipt, Row.proofGaps)),
    assertion(Row.proofAdvisories == []),
    assertion(Row.source == '.kb/requirements/REQ-PROOF-ADVISORY.md'),
    assertion(Row.proofStages.sourceCoordinates.requirementPath == '.kb/requirements/REQ-PROOF-ADVISORY.md'),
    assertion(memberchk(_{id: 'SCEN-PROOF-ADVISORY', path: '.kb/scenarios/SCEN-PROOF-ADVISORY.md'}, Row.proofStages.scenarios.sources)),
    assertion(memberchk(_{id: 'TEST-PROOF-ADVISORY-E2E', path: 'documentation/tests/e2e/advisory.test.ts'}, Row.proofStages.scenarioTests.sources)),
    assertion(memberchk(_{id: 'FACT-PROOF-ADV-PROPERTY', path: '.kb/facts/FACT-PROOF-ADV-PROPERTY.md'}, Row.proofStages.logicGrounding.sources)).

test(per_contract_receipts_preserve_snapshot_fallback_and_requirement_rows, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    OtherSnapshot = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    Binding = 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
    OtherBinding = 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
    TestId = 'TEST-BINDING-FALLBACK',
    proof_receipt_json(TestId, Snapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', LegacyJson),
    atom_json_dict(LegacyJson, [LegacyReceipt], []),
    put_dict(binding_hash, LegacyReceipt, Binding, BoundReceipt),
    atom_json_dict(BoundAtom, [BoundReceipt], []),
    atom_string(BoundAtom, BoundJson),
    assert_fixture_entity(req, 'REQ-BINDING-FALLBACK', "Binding fallback", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-BINDING-FALLBACK', "Binding fallback scenario", active, []),
    assert_fixture_entity(test, TestId, "Binding fallback E2E", passing, [verification_scope=end_to_end, proof_receipts=BoundJson]),
    kb_assert_relationship(specified_by, 'REQ-BINDING-FALLBACK', 'SCEN-BINDING-FALLBACK', []),
    kb_assert_relationship(verified_by, 'SCEN-BINDING-FALLBACK', TestId, []),
    requirement_proof:requirement_proof_context(OtherSnapshot, '2026-08-10T12:05:00Z', 604800, per_contract, _{'TEST-BINDING-FALLBACK':Binding}, MatchingContext),
    requirement_proof:test_receipt_evidence(MatchingContext, TestId, MatchingEvidence),
    assertion(MatchingEvidence.state == passed),
    requirement_proof:requirement_proof_context(Snapshot, '2026-08-10T12:05:00Z', 604800, per_contract, _{'TEST-BINDING-FALLBACK':OtherBinding}, FallbackContext),
    requirement_proof:test_receipt_evidence(FallbackContext, TestId, FallbackEvidence),
    assertion(FallbackEvidence.state == passed),
    requirement_proof:requirement_proof_context(OtherSnapshot, '2026-08-10T12:05:00Z', 604800, per_contract, _{'TEST-BINDING-FALLBACK':OtherBinding}, UnrelatedContext),
    requirement_proof:test_receipt_evidence(UnrelatedContext, TestId, UnrelatedEvidence),
    assertion(UnrelatedEvidence.state == stale),
    coverage_report_json(req, [], true, per_contract, _{'TEST-BINDING-FALLBACK':OtherBinding}, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, ReportJson),
    json_string_dict(ReportJson, Report),
    assertion(Report.summary.total == 1),
    coverage_row(Report.rows, 'REQ-BINDING-FALLBACK', Row),
    assertion(Row.proofStatus \== tested),
    evidence_for_test(Row.proofStages.passingE2e.receiptEvidence, TestId, RowEvidence),
    assertion(RowEvidence.state == passed),
    assert_fixture_entity(test, TestId, "Legacy fallback E2E", passing, [verification_scope=end_to_end, proof_receipts=LegacyJson]),
    requirement_proof:test_receipt_evidence(FallbackContext, TestId, LegacyEvidence),
    assertion(LegacyEvidence.state == passed),
    requirement_proof:test_receipt_evidence(UnrelatedContext, TestId, StaleLegacyEvidence),
    assertion(StaleLegacyEvidence.state == stale).

test(requirement_proof_receipts_are_snapshot_bound_fresh_and_outcome_sensitive, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    OtherSnapshot = 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
    assert_fixture_entity(req, 'REQ-PROOF-RECEIPTS', "Receipt-sensitive proof", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-PROOF-RECEIPTS', "Inspect receipt evidence", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-RECEIPTS', "Receipt-sensitive E2E", passing, [verification_scope=end_to_end]),
    kb_assert_relationship(specified_by, 'REQ-PROOF-RECEIPTS', 'SCEN-PROOF-RECEIPTS', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-RECEIPTS', 'TEST-PROOF-RECEIPTS', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, MissingJson),
    json_string_dict(MissingJson, MissingReport),
    coverage_row(MissingReport.rows, 'REQ-PROOF-RECEIPTS', MissingRow),
    assertion(MissingRow.proofStages.passingE2e.missingReceiptTests == ['TEST-PROOF-RECEIPTS']),
    assertion(memberchk(missing_proof_receipt, MissingRow.proofGaps)),
    assertion(\+ memberchk(missing_proof_receipt, MissingRow.proofAdvisories)),

    proof_receipt_json('TEST-PROOF-RECEIPTS', OtherSnapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', StaleJson),
    assert_fixture_entity(test, 'TEST-PROOF-RECEIPTS', "Receipt-sensitive E2E", passing, [verification_scope=end_to_end, proof_receipts=StaleJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, StaleReportJson),
    json_string_dict(StaleReportJson, StaleReport),
    coverage_row(StaleReport.rows, 'REQ-PROOF-RECEIPTS', StaleRow),
    assertion(StaleRow.proofStages.passingE2e.staleReceiptTests == ['TEST-PROOF-RECEIPTS']),
    assertion(memberchk(stale_proof_receipt, StaleRow.proofGaps)),

    proof_receipt_json('TEST-PROOF-RECEIPTS', Snapshot, failed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', FailedJson),
    assert_fixture_entity(test, 'TEST-PROOF-RECEIPTS', "Receipt-sensitive E2E", passing, [verification_scope=end_to_end, proof_receipts=FailedJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, FailedReportJson),
    json_string_dict(FailedReportJson, FailedReport),
    coverage_row(FailedReport.rows, 'REQ-PROOF-RECEIPTS', FailedRow),
    assertion(FailedRow.proofStages.passingE2e.failedReceiptTests == ['TEST-PROOF-RECEIPTS']),
    assertion(memberchk(failed_proof_receipt, FailedRow.proofGaps)),

    proof_receipt_json('TEST-PROOF-RECEIPTS', Snapshot, passed, '2026-08-10T12:15:00Z', '2026-08-10T12:20:01Z', FutureJson),
    assert_fixture_entity(test, 'TEST-PROOF-RECEIPTS', "Receipt-sensitive E2E", passing, [verification_scope=end_to_end, proof_receipts=FutureJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, FutureReportJson),
    json_string_dict(FutureReportJson, FutureReport),
    coverage_row(FutureReport.rows, 'REQ-PROOF-RECEIPTS', FutureRow),
    assertion(FutureRow.proofStages.passingE2e.invalidReceiptTests == ['TEST-PROOF-RECEIPTS']),
    assertion(memberchk(invalid_proof_receipt, FutureRow.proofGaps)),

    proof_receipt_json('TEST-PROOF-RECEIPTS', Snapshot, passed, '2026-08-10', '2026-08-10', DateOnlyJson),
    assert_fixture_entity(test, 'TEST-PROOF-RECEIPTS', "Receipt-sensitive E2E", passing, [verification_scope=end_to_end, proof_receipts=DateOnlyJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, DateOnlyReportJson),
    json_string_dict(DateOnlyReportJson, DateOnlyReport),
    coverage_row(DateOnlyReport.rows, 'REQ-PROOF-RECEIPTS', DateOnlyRow),
    assertion(DateOnlyRow.proofStages.passingE2e.invalidReceiptTests == ['TEST-PROOF-RECEIPTS']),

    proof_receipt_json_with_id('bad-id', 'TEST-PROOF-RECEIPTS', Snapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', BadIdJson),
    assert_fixture_entity(test, 'TEST-PROOF-RECEIPTS', "Receipt-sensitive E2E", passing, [verification_scope=end_to_end, proof_receipts=BadIdJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, BadIdReportJson),
    json_string_dict(BadIdReportJson, BadIdReport),
    coverage_row(BadIdReport.rows, 'REQ-PROOF-RECEIPTS', BadIdRow),
    assertion(BadIdRow.proofStages.passingE2e.invalidReceiptTests == ['TEST-PROOF-RECEIPTS']),

    proof_receipt_json('TEST-PROOF-RECEIPTS', Snapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', PassedJson),
    assert_fixture_entity(test, 'TEST-PROOF-RECEIPTS', "Receipt-sensitive E2E", failing, [verification_scope=end_to_end, proof_receipts=PassedJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, PassedReportJson),
    json_string_dict(PassedReportJson, PassedReport),
    coverage_row(PassedReport.rows, 'REQ-PROOF-RECEIPTS', PassedRow),
    assertion(PassedRow.proofStages.passingE2e.tests == ['TEST-PROOF-RECEIPTS']),
    assertion(PassedRow.proofStages.passingE2e.status == passed).

test(requirement_proof_preserves_old_contract_receipts_but_only_current_contract_proves, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    Contract = _{
        version: 'kibi.proof-contract.v1',
        integration: 'self-proof',
        required_proofs: [_{symbol_id: 'SYM-PROOF-E2E', target: default}],
        success_policy: all_required_first_attempt
    },
    atom_json_dict(ContractJsonAtom, Contract, []),
    atom_string(ContractJsonAtom, ContractJson),
    requirement_proof:proof_contract_hash(ContractJson, ContractHash),
    OldReceipt = _{
        version: 'kibi.proof-receipt.v1',
        receipt_id: 'PR-OLD-CONTRACT-0001',
        test_id: 'TEST-PROOF-CONTRACT-DRIFT',
        scope: end_to_end,
        outcome: passed,
        code_snapshot: Snapshot,
        environment_hash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        started_at: '2026-08-10T11:50:00Z',
        finished_at: '2026-08-10T11:55:00Z',
        artifact_digest: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        contract_hash: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
        fingerprint: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        fingerprint_components: _{
            contract: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
            integration: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab',
            command: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaac',
            bindings: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaad',
            producer: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaae'
        },
        integration_id: 'self-proof',
        producer: _{name: 'kibi-command-producer'},
        command_argv: ['kibi', 'prove', '--all'],
        run_outcome: passed,
        proof_results: [_{
            symbol_id: 'SYM-PROOF-E2E',
            target: default,
            outcome: passed,
            binding: aggregate_run,
            attempts: _{status: unavailable}
        }]
    },
    atom_json_dict(OldHistoryAtom, [OldReceipt], []),
    atom_string(OldHistoryAtom, OldHistory),
    assert_fixture_entity(req, 'REQ-PROOF-CONTRACT-DRIFT', "Contract-sensitive proof", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-PROOF-CONTRACT-DRIFT', "Run the current contract", active, []),
    assert_fixture_entity(test, 'TEST-PROOF-CONTRACT-DRIFT', "Contract-drift E2E", passing, [
        verification_scope=end_to_end,
        proof_contract=ContractJson,
        proof_receipts=OldHistory
    ]),
    kb_assert_relationship(specified_by, 'REQ-PROOF-CONTRACT-DRIFT', 'SCEN-PROOF-CONTRACT-DRIFT', []),
    kb_assert_relationship(verified_by, 'SCEN-PROOF-CONTRACT-DRIFT', 'TEST-PROOF-CONTRACT-DRIFT', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, MismatchJson),
    json_string_dict(MismatchJson, MismatchReport),
    coverage_row(MismatchReport.rows, 'REQ-PROOF-CONTRACT-DRIFT', MismatchRow),
    assertion(MismatchRow.proofStages.passingE2e.contractMismatchReceiptTests == ['TEST-PROOF-CONTRACT-DRIFT']),
    MismatchRow.proofStages.passingE2e.receiptEvidence = [MismatchEvidence],
    assertion(MismatchEvidence.currentContractHash == ContractHash),
    assertion(MismatchEvidence.receiptContractHashes == ['dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd']),
    assertion(MismatchEvidence.receiptCount == 1),
    assertion(MismatchEvidence.scope == end_to_end),
    assertion(MismatchEvidence.state == contract_mismatch),
    assertion(MismatchEvidence.testId == 'TEST-PROOF-CONTRACT-DRIFT'),
    assertion(memberchk(proof_contract_mismatch, MismatchRow.proofGaps)),
    CurrentReceipt = OldReceipt.put(_{
        receipt_id: 'PR-CURRENT-CONTRACT-01',
        started_at: '2026-08-10T11:56:00Z',
        finished_at: '2026-08-10T12:00:00Z',
        artifact_digest: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        contract_hash: ContractHash
    }),
    atom_json_dict(CurrentHistoryAtom, [OldReceipt, CurrentReceipt], []),
    atom_string(CurrentHistoryAtom, CurrentHistory),
    assert_fixture_entity(test, 'TEST-PROOF-CONTRACT-DRIFT', "Contract-drift E2E", passing, [
        verification_scope=end_to_end,
        proof_contract=ContractJson,
        proof_receipts=CurrentHistory
    ]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, CurrentJson),
    json_string_dict(CurrentJson, CurrentReport),
    coverage_row(CurrentReport.rows, 'REQ-PROOF-CONTRACT-DRIFT', CurrentRow),
    assertion(CurrentRow.proofStages.passingE2e.tests == ['TEST-PROOF-CONTRACT-DRIFT']),
    assertion(CurrentRow.proofStages.passingE2e.status == passed),
    assertion(\+ memberchk(proof_contract_mismatch, CurrentRow.proofGaps)).

test(proof_contract_hash_keeps_json_literals) :-
    % The CLI hashes true, false and null as JSON literals, not strings.
    ContractJson = "{\"version\":\"kibi.proof-contract.v1\",\"kind\":\"source\",\"source\":{\"reader\":\"glob\",\"pattern\":\"skills/*/SKILL.md\",\"capture\":true,\"strict\":false,\"label\":null}}",
    Canonical = "{\"kind\":\"source\",\"source\":{\"capture\":true,\"label\":null,\"pattern\":\"skills/*/SKILL.md\",\"reader\":\"glob\",\"strict\":false},\"version\":\"kibi.proof-contract.v1\"}",
    crypto_data_hash(Canonical, Expected, [algorithm(sha256), encoding(utf8)]),
    requirement_proof:proof_contract_hash(ContractJson, Hash),
    assertion(Hash == Expected).

test(symbol_coverage_does_not_count_executable_test_symbols_as_production_coverage, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(test, 'TEST-SYMBOL-ROLE', "Executable symbol test", passing, [verification_scope=end_to_end]),
    assert_fixture_entity(symbol, 'SYM-EXECUTABLE-ONLY', "Executable test symbol", active, []),
    kb_assert_relationship(executable_for, 'SYM-EXECUTABLE-ONLY', 'TEST-SYMBOL-ROLE', []),
    coverage_report_json(symbol, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'SYM-EXECUTABLE-ONLY', Row),
    assertion(Row.traceabilityRole == executable_test),
    assertion(Row.coverageStatus == not_applicable),
    assertion(Row.executableTestCount == 1),
    assertion(Report.summary.notApplicable == 1),
    assertion(Report.summary.fullyCovered == 0).

test(production_coverage_explanations_report_missing_unit_unrelated_and_qualifying_paths, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proof_receipt_json('TEST-EXPLAIN-E2E', Snapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', ReceiptJson),
    assert_fixture_entity(req, 'REQ-EXPLAIN', "Explain coverage", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-EXPLAIN', "Explain scenario", active, []),
    assert_fixture_entity(test, 'TEST-EXPLAIN-E2E', "Explain E2E", passing, [
        verification_scope=end_to_end,
        proof_receipts=ReceiptJson
    ]),
    assert_fixture_entity(test, 'TEST-EXPLAIN-UNIT', "Explain unit", active, [verification_scope=unit]),
    assert_fixture_entity(test, 'TEST-EXPLAIN-FOREIGN-E2E', "Foreign E2E", passing, [verification_scope=end_to_end]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-NONE', "none", active, [symbol_role=behavioral, sourceFile="src/none.ts"]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-UNIT', "unit only", active, [symbol_role=behavioral, sourceFile="src/unit.ts"]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-FOREIGN', "foreign e2e", active, [symbol_role=behavioral, sourceFile="src/foreign.ts"]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-OK', "qualifying", active, [symbol_role=behavioral, sourceFile="src/ok.ts"]),
    kb_assert_relationship(specified_by, 'REQ-EXPLAIN', 'SCEN-EXPLAIN', []),
    kb_assert_relationship(verified_by, 'SCEN-EXPLAIN', 'TEST-EXPLAIN-E2E', []),
    kb_assert_relationship(verified_by, 'SCEN-EXPLAIN', 'TEST-EXPLAIN-UNIT', []),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-NONE', 'REQ-EXPLAIN', []),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-UNIT', 'REQ-EXPLAIN', []),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-FOREIGN', 'REQ-EXPLAIN', []),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-OK', 'REQ-EXPLAIN', []),
    kb_assert_relationship(covered_by, 'SYM-EXPLAIN-UNIT', 'TEST-EXPLAIN-UNIT', []),
    kb_assert_relationship(covered_by, 'SYM-EXPLAIN-FOREIGN', 'TEST-EXPLAIN-FOREIGN-E2E', []),
    kb_assert_relationship(covered_by, 'SYM-EXPLAIN-OK', 'TEST-EXPLAIN-E2E', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-EXPLAIN', Row),
    assertion(Row.proofVersion == 'kibi.requirement-proof.v5'),
    assertion(memberchk('SYM-EXPLAIN-NONE', Row.proofStages.productionSymbols.uncoveredSymbols)),
    assertion(memberchk('SYM-EXPLAIN-UNIT', Row.proofStages.productionSymbols.uncoveredSymbols)),
    assertion(memberchk('SYM-EXPLAIN-FOREIGN', Row.proofStages.productionSymbols.uncoveredSymbols)),
    assertion(\+ memberchk('SYM-EXPLAIN-OK', Row.proofStages.productionSymbols.uncoveredSymbols)),
    production_explanation(Row, 'SYM-EXPLAIN-NONE', NoneExpl),
    assertion(NoneExpl.reason == covered_by_missing),
    assertion(NoneExpl.coverageCandidates == []),
    production_explanation(Row, 'SYM-EXPLAIN-UNIT', UnitExpl),
    assertion(UnitExpl.reason == no_qualifying_e2e_coverage),
    candidate_for(UnitExpl, 'TEST-EXPLAIN-UNIT', UnitCand),
    assertion(UnitCand.qualifies == false),
    assertion(UnitCand.reason == test_scope_is_unit),
    production_explanation(Row, 'SYM-EXPLAIN-FOREIGN', ForeignExpl),
    assertion(ForeignExpl.reason == no_qualifying_e2e_coverage),
    candidate_for(ForeignExpl, 'TEST-EXPLAIN-FOREIGN-E2E', ForeignCand),
    assertion(ForeignCand.reason == test_not_in_requirement_scenario_chain),
    assertion(\+ get_dict(receiptState, ForeignCand, _)),
    production_explanation(Row, 'SYM-EXPLAIN-OK', OkExpl),
    assertion(OkExpl.reason == covered),
    assertion(OkExpl.status == covered),
    candidate_for(OkExpl, 'TEST-EXPLAIN-E2E', OkCand),
    assertion(OkCand.qualifies == true),
    assertion(OkCand.reason == covered).

test(production_coverage_out_of_chain_unit_keeps_scope_secondary_without_receipt_walk, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-EXPLAIN-OOC', "Out of chain", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-EXPLAIN-OOC', "In-chain scenario", active, []),
    assert_fixture_entity(test, 'TEST-EXPLAIN-OOC-E2E', "In-chain E2E", passing, [verification_scope=end_to_end]),
    assert_fixture_entity(test, 'TEST-EXPLAIN-OOC-UNIT', "Out-of-chain unit", active, [verification_scope=unit]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-OOC', "ooc behavioral", active, [symbol_role=behavioral, sourceFile="src/ooc.ts"]),
    kb_assert_relationship(specified_by, 'REQ-EXPLAIN-OOC', 'SCEN-EXPLAIN-OOC', []),
    kb_assert_relationship(verified_by, 'SCEN-EXPLAIN-OOC', 'TEST-EXPLAIN-OOC-E2E', []),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-OOC', 'REQ-EXPLAIN-OOC', []),
    kb_assert_relationship(covered_by, 'SYM-EXPLAIN-OOC', 'TEST-EXPLAIN-OOC-UNIT', []),
    coverage_report_json(req, [], true, true, 100, 0, unknown, '2026-08-10T12:05:00Z', 604800, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-EXPLAIN-OOC', Row),
    production_explanation(Row, 'SYM-EXPLAIN-OOC', Expl),
    assertion(Expl.reason == stage_blocked_no_passing_e2e),
    candidate_for(Expl, 'TEST-EXPLAIN-OOC-UNIT', Cand),
    assertion(Cand.reason == test_not_in_requirement_scenario_chain),
    assertion(Cand.secondaryReasons == [test_scope_is_unit]),
    assertion(\+ get_dict(receiptState, Cand, _)).

test(production_coverage_receipt_reasons_cover_missing_stale_mismatch_and_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    OtherSnapshot = 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
    assert_fixture_entity(req, 'REQ-EXPLAIN-RECEIPT', "Receipt reasons", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-EXPLAIN-RECEIPT', "Receipt scenario", active, []),
    assert_fixture_entity(test, 'TEST-EXPLAIN-RECEIPT', "Receipt E2E", passing, [verification_scope=end_to_end]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-RECEIPT', "receipt behavioral", active, [symbol_role=behavioral, sourceFile="src/receipt.ts"]),
    kb_assert_relationship(specified_by, 'REQ-EXPLAIN-RECEIPT', 'SCEN-EXPLAIN-RECEIPT', []),
    kb_assert_relationship(verified_by, 'SCEN-EXPLAIN-RECEIPT', 'TEST-EXPLAIN-RECEIPT', []),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-RECEIPT', 'REQ-EXPLAIN-RECEIPT', []),
    kb_assert_relationship(covered_by, 'SYM-EXPLAIN-RECEIPT', 'TEST-EXPLAIN-RECEIPT', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, MissingJson),
    json_string_dict(MissingJson, MissingReport),
    coverage_row(MissingReport.rows, 'REQ-EXPLAIN-RECEIPT', MissingRow),
    production_explanation(MissingRow, 'SYM-EXPLAIN-RECEIPT', MissingExpl),
    candidate_for(MissingExpl, 'TEST-EXPLAIN-RECEIPT', MissingCand),
    assertion(MissingCand.reason == missing_proof_receipt),

    proof_receipt_json('TEST-EXPLAIN-RECEIPT', OtherSnapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', StaleJson),
    assert_fixture_entity(test, 'TEST-EXPLAIN-RECEIPT', "Receipt E2E", passing, [verification_scope=end_to_end, proof_receipts=StaleJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, MismatchJson),
    json_string_dict(MismatchJson, MismatchReport),
    coverage_row(MismatchReport.rows, 'REQ-EXPLAIN-RECEIPT', MismatchRow),
    production_explanation(MismatchRow, 'SYM-EXPLAIN-RECEIPT', MismatchExpl),
    candidate_for(MismatchExpl, 'TEST-EXPLAIN-RECEIPT', MismatchCand),
    assertion(MismatchCand.reason == receipt_snapshot_mismatch),

    proof_receipt_json('TEST-EXPLAIN-RECEIPT', Snapshot, passed, '2026-08-01T11:55:00Z', '2026-08-01T12:00:00Z', AgeJson),
    assert_fixture_entity(test, 'TEST-EXPLAIN-RECEIPT', "Receipt E2E", passing, [verification_scope=end_to_end, proof_receipts=AgeJson]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 60, AgeReportJson),
    json_string_dict(AgeReportJson, AgeReport),
    coverage_row(AgeReport.rows, 'REQ-EXPLAIN-RECEIPT', AgeRow),
    production_explanation(AgeRow, 'SYM-EXPLAIN-RECEIPT', AgeExpl),
    candidate_for(AgeExpl, 'TEST-EXPLAIN-RECEIPT', AgeCand),
    assertion(AgeCand.reason == stale_proof_receipt),

    Contract = _{
        version: 'kibi.proof-contract.v1',
        integration: 'self-proof',
        required_proofs: [_{symbol_id: 'SYM-EXPLAIN-RECEIPT', target: default}],
        success_policy: all_required_first_attempt
    },
    atom_json_dict(ContractJsonAtom, Contract, []),
    atom_string(ContractJsonAtom, ContractJson),
    proof_receipt_json('TEST-EXPLAIN-RECEIPT', Snapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', DriftJson),
    assert_fixture_entity(test, 'TEST-EXPLAIN-RECEIPT', "Receipt E2E", passing, [
        verification_scope=end_to_end,
        proof_contract=ContractJson,
        proof_receipts=DriftJson
    ]),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, DriftReportJson),
    json_string_dict(DriftReportJson, DriftReport),
    coverage_row(DriftReport.rows, 'REQ-EXPLAIN-RECEIPT', DriftRow),
    production_explanation(DriftRow, 'SYM-EXPLAIN-RECEIPT', DriftExpl),
    candidate_for(DriftExpl, 'TEST-EXPLAIN-RECEIPT', DriftCand),
    assertion(DriftCand.reason == receipt_contract_mismatch).

test(receipt_reject_fallback_uses_context_then_test_and_evidence_dict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    OtherSnapshot = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    requirement_proof:requirement_proof_context(Snapshot, '2026-08-10T12:05:00Z', 604800, Context),
    assert_fixture_entity(test, 'TEST-FALLBACK-MISSING', "Fallback missing", passing, [verification_scope=end_to_end]),
    requirement_proof:receipt_reject_for_in_chain([], Context, 'TEST-FALLBACK-MISSING', MissingPrimary, _),
    assertion(MissingPrimary == missing_proof_receipt),

    proof_receipt_json('TEST-FALLBACK-MISMATCH', OtherSnapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', MismatchJson),
    assert_fixture_entity(test, 'TEST-FALLBACK-MISMATCH', "Fallback mismatch", passing, [
        verification_scope=end_to_end,
        proof_receipts=MismatchJson
    ]),
    requirement_proof:receipt_reject_for_in_chain([], Context, 'TEST-FALLBACK-MISMATCH', MismatchPrimary, _),
    assertion(MismatchPrimary == receipt_snapshot_mismatch),

    requirement_proof:requirement_proof_context(Snapshot, '2026-08-10T12:05:00Z', 60, AgeContext),
    proof_receipt_json('TEST-FALLBACK-AGE', Snapshot, passed, '2026-08-01T11:55:00Z', '2026-08-01T12:00:00Z', AgeJson),
    assert_fixture_entity(test, 'TEST-FALLBACK-AGE', "Fallback age", passing, [
        verification_scope=end_to_end,
        proof_receipts=AgeJson
    ]),
    requirement_proof:receipt_reject_for_in_chain([], AgeContext, 'TEST-FALLBACK-AGE', AgePrimary, _),
    assertion(AgePrimary == stale_proof_receipt),

    Contract = _{
        version: 'kibi.proof-contract.v1',
        integration: 'self-proof',
        required_proofs: [_{symbol_id: 'SYM-FALLBACK-RECEIPT', target: default}],
        success_policy: all_required_first_attempt
    },
    atom_json_dict(ContractJsonAtom, Contract, []),
    atom_string(ContractJsonAtom, ContractJson),
    proof_receipt_json('TEST-FALLBACK-CONTRACT', Snapshot, passed, '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', DriftJson),
    assert_fixture_entity(test, 'TEST-FALLBACK-CONTRACT', "Fallback contract", passing, [
        verification_scope=end_to_end,
        proof_contract=ContractJson,
        proof_receipts=DriftJson
    ]),
    requirement_proof:receipt_reject_for_in_chain([], Context, 'TEST-FALLBACK-CONTRACT', ContractPrimary, _),
    assertion(ContractPrimary == receipt_contract_mismatch).

test(production_coverage_type_shape_unit_contract_is_not_available_to_behavioral_symbols, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-EXPLAIN-SHAPE', "Shape vs behavioral", active, []),
    assert_fixture_entity(test, 'TEST-EXPLAIN-SHAPE-E2E', "Shape E2E", passing, [verification_scope=end_to_end]),
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proof_receipt_json_scoped('PR-TEST000000001', 'TEST-EXPLAIN-SHAPE-UNIT', unit, Snapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', UnitReceiptJson),
    assert_fixture_entity(test, 'TEST-EXPLAIN-SHAPE-UNIT', "Shape unit", passing, [
        verification_scope=unit,
        proof_receipts=UnitReceiptJson
    ]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-SHAPE', "Shape", active, [symbol_role='type-shape', sourceFile="src/shape.ts"]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-BEHAVIOR', "Behavior", active, [symbol_role=behavioral, sourceFile="src/behavior.ts"]),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-SHAPE', 'REQ-EXPLAIN-SHAPE', []),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-BEHAVIOR', 'REQ-EXPLAIN-SHAPE', []),
    kb_assert_relationship(covered_by, 'SYM-EXPLAIN-SHAPE', 'TEST-EXPLAIN-SHAPE-UNIT', []),
    kb_assert_relationship(covered_by, 'SYM-EXPLAIN-BEHAVIOR', 'TEST-EXPLAIN-SHAPE-UNIT', []),
    requirement_proof:requirement_proof_context(Snapshot, '2026-08-10T12:05:00Z', 604800, Context),
    requirement_proof:production_symbol_stage('REQ-EXPLAIN-SHAPE', ['TEST-EXPLAIN-SHAPE-E2E'], [], [], Context, Stage, Symbols),
    assertion(Stage.structuralSymbols == ['SYM-EXPLAIN-SHAPE']),
    assertion(memberchk('SYM-EXPLAIN-BEHAVIOR', Symbols)),
    assertion(memberchk('SYM-EXPLAIN-BEHAVIOR', Stage.uncoveredSymbols)),
    production_explanation(Stage, 'SYM-EXPLAIN-SHAPE', ShapeExpl),
    assertion(ShapeExpl.status == covered),
    assertion(ShapeExpl.reason == structural_unit_contract),
    candidate_for(ShapeExpl, 'TEST-EXPLAIN-SHAPE-UNIT', ShapeCand),
    assertion(ShapeCand.qualifies == true),
    assertion(ShapeCand.reason == structural_unit_contract),
    production_explanation(Stage, 'SYM-EXPLAIN-BEHAVIOR', BehaviorExpl),
    assertion(BehaviorExpl.status == uncovered),
    assertion(BehaviorExpl.reason \= structural_unit_contract),
    assertion(memberchk(BehaviorExpl.reason, [no_qualifying_e2e_coverage, covered_by_missing])),
    candidate_for(BehaviorExpl, 'TEST-EXPLAIN-SHAPE-UNIT', BehaviorCand),
    assertion(BehaviorCand.qualifies == false).

test(claim_texts_match_across_trailing_punctuation_and_whitespace, [nondet]) :-
    assertion(requirement_proof:claim_texts_equivalent('Coverage reports expose outcomes.', 'Coverage reports expose outcomes')),
    assertion(requirement_proof:claim_texts_equivalent('Coverage  reports expose outcomes ;', 'Coverage reports expose outcomes')),
    assertion(\+ requirement_proof:claim_texts_equivalent('Coverage reports expose outcomes', 'Coverage reports hide outcomes')),
    Evidence = [_{claimKey: 'CLAIM-A', claimText: 'Coverage reports expose outcomes'}],
    requirement_proof:inventory_ground_text_mismatches(
        [_{claim_key: 'CLAIM-A', claim_text: "Coverage reports expose outcomes."}], Evidence, Keys),
    assertion(Keys == []).

test(type_shape_coverage_with_a_stale_unit_receipt_is_freshness_only, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    OtherSnapshot = 'abababababababababababababababababababababababababababababababab',
    proof_receipt_json_scoped('PR-TEST000000001', 'TEST-SHAPE-STALE-UNIT', unit, OtherSnapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', UnitReceiptJson),
    assert_fixture_entity(req, 'REQ-SHAPE-STALE', "Stale shape", active, []),
    assert_fixture_entity(test, 'TEST-SHAPE-STALE-UNIT', "Shape unit", active, [
        verification_scope=unit,
        proof_receipts=UnitReceiptJson
    ]),
    assert_fixture_entity(symbol, 'SYM-SHAPE-STALE', "Shape", active, [symbol_role='type-shape', sourceFile="src/shape.ts"]),
    kb_assert_relationship(implements, 'SYM-SHAPE-STALE', 'REQ-SHAPE-STALE', []),
    kb_assert_relationship(covered_by, 'SYM-SHAPE-STALE', 'TEST-SHAPE-STALE-UNIT', []),
    requirement_proof:requirement_proof_context(Snapshot, '2026-08-10T12:05:00Z', 604800, Context),
    requirement_proof:production_symbol_stage('REQ-SHAPE-STALE', ['TEST-ANY-E2E'], [], [], Context, Stage, _),
    assertion(Stage.uncoveredSymbols == ['SYM-SHAPE-STALE']),
    production_explanation(Stage, 'SYM-SHAPE-STALE', Explanation),
    candidate_for(Explanation, 'TEST-SHAPE-STALE-UNIT', Candidate),
    assertion(Candidate.qualifies == false),
    assertion(Candidate.secondaryReasons == [stale_proof_receipt]),
    assertion(requirement_proof:production_coverage_freshness_only(_{productionSymbols: Stage})).

test(executable_for_symbols_remain_excluded_from_production_coverage, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-EXPLAIN-EXEC', "Executable exclusion", active, []),
    assert_fixture_entity(test, 'TEST-EXPLAIN-EXEC', "Exec E2E", passing, [verification_scope=end_to_end]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-EXEC', "exec symbol", active, [sourceFile="tests/exec.test.ts"]),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-EXEC', 'REQ-EXPLAIN-EXEC', []),
    assert_raw_relationship(executable_for, 'SYM-EXPLAIN-EXEC', 'TEST-EXPLAIN-EXEC'),
    requirement_proof:production_symbol_stage('REQ-EXPLAIN-EXEC', ['TEST-EXPLAIN-EXEC'], Stage, Symbols),
    assertion(Symbols == []),
    assertion(Stage.uncoveredSymbols == []).

test(requirement_proof_json_preserves_v5_and_explanations, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-EXPLAIN-JSON', "JSON serializer", active, [priority=must]),
    assert_fixture_entity(symbol, 'SYM-EXPLAIN-JSON', "json symbol", active, [symbol_role=behavioral, sourceFile="src/json.ts"]),
    kb_assert_relationship(implements, 'SYM-EXPLAIN-JSON', 'REQ-EXPLAIN-JSON', []),
    discovery:requirement_proof_json('REQ-EXPLAIN-JSON', unknown, '2026-08-10T12:05:00Z', 604800, JsonString),
    json_string_dict(JsonString, Proof),
    assertion(Proof.proofVersion == 'kibi.requirement-proof.v5'),
    assertion(memberchk('SYM-EXPLAIN-JSON', Proof.proofStages.productionSymbols.uncoveredSymbols)),
    production_explanation(Proof, 'SYM-EXPLAIN-JSON', Expl),
    assertion(Expl.reason == stage_blocked_no_passing_e2e).

test(missing_single_coordinate_blocks_proof_until_all_four_persist, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-COORD-STAGE', "Coordinate stage regression", active, [
        source="test://kb.plt"
    ]),
    % One missing generated field must fail closed...
    assert_fixture_entity(symbol, 'SYM-COORD-STAGE', "coordinate stage symbol", active, [
        sourceFile="src/stage.ts",
        sourceLine=3,
        sourceColumn=0,
        sourceEndLine=5
    ]),
    kb_assert_relationship(implements, 'SYM-COORD-STAGE', 'REQ-COORD-STAGE', []),
    coverage_report_json(req, [], true, true, 100, 0, BeforeJsonString),
    json_string_dict(BeforeJsonString, BeforeReport),
    coverage_row(BeforeReport.rows, 'REQ-COORD-STAGE', BeforeRow),
    assertion(BeforeRow.proofStages.sourceCoordinates.status == missing),
    requirement_proof:proof_gap_present(missing_symbol_coordinates, BeforeRow.proofStages),
    % ...and persisting all four generated fields clears the gap.
    assert_fixture_entity(symbol, 'SYM-COORD-STAGE', "coordinate stage symbol", active, [
        sourceFile="src/stage.ts",
        sourceLine=3,
        sourceColumn=0,
        sourceEndLine=5,
        sourceEndColumn=1
    ]),
    coverage_report_json(req, [], true, true, 100, 0, AfterJsonString),
    json_string_dict(AfterJsonString, AfterReport),
    coverage_row(AfterReport.rows, 'REQ-COORD-STAGE', AfterRow),
    assertion(AfterRow.proofStages.sourceCoordinates.status == passed),
    \+ requirement_proof:proof_gap_present(missing_symbol_coordinates, AfterRow.proofStages).

:- end_tests(kb_coverage_depth).

:- begin_tests(ui_pattern_component_proof).

test(requirement_proof_accepts_component_scope_only_for_ui_pattern_scenarios, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proof_receipt_json_scoped('PR-TEST000000001', 'TEST-UI-LIST-VARIANTS', unit, Snapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', UnitJson),
    assert_fixture_entity(req, 'REQ-UI-LIST-PATTERN', "List uses the timeline pattern", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-UI-LIST-PATTERN', "Both list variants render the timeline", active, []),
    assert_fixture_entity(test, 'TEST-UI-LIST-VARIANTS', "List variants component test", passing,
        [verification_scope=unit, proof_receipts=UnitJson]),
    assert_fixture_entity(fact, 'FACT-UI-LIST-PATTERN', "List uses the timeline pattern", active, [
        fact_kind=predicate, predicate_name="ui_pattern",
        predicate_args=["item_list", "line_dots_timeline"], polarity=assert,
        canonical_key="ui_pattern(item_list,line_dots_timeline)"
    ]),
    assert_fixture_entity(fact, 'FACT-UI-LIST-SAME', "Both variants share the pattern", active, [
        fact_kind=predicate, predicate_name="same_pattern",
        predicate_args=["item_list", "editor_view", "read_only_view"], polarity=assert,
        canonical_key="same_pattern(item_list,editor_view,read_only_view)"
    ]),
    kb_assert_relationship(specified_by, 'REQ-UI-LIST-PATTERN', 'SCEN-UI-LIST-PATTERN', []),
    kb_assert_relationship(verified_by, 'SCEN-UI-LIST-PATTERN', 'TEST-UI-LIST-VARIANTS', []),
    kb_assert_relationship(requires_predicate, 'REQ-UI-LIST-PATTERN', 'FACT-UI-LIST-PATTERN', []),
    kb_assert_relationship(requires_predicate, 'REQ-UI-LIST-PATTERN', 'FACT-UI-LIST-SAME', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, PatternJson),
    json_string_dict(PatternJson, PatternReport),
    coverage_row(PatternReport.rows, 'REQ-UI-LIST-PATTERN', PatternRow),
    assertion(PatternRow.proofStages.passingE2e.tests == ['TEST-UI-LIST-VARIANTS']),
    assertion(PatternRow.proofStages.passingE2e.status == passed),
    [PatternObligation] = PatternRow.proofStages.passingE2e.scenarioObligations,
    assertion(PatternObligation.acceptedScopes == [unit, integration, end_to_end]),

    % A layout claim needs real rendering, so the same unit test no longer proves it.
    assert_fixture_entity(fact, 'FACT-UI-LIST-CONTAINER', "List scrolls in a half-page panel", active, [
        fact_kind=predicate, predicate_name="ui_container",
        predicate_args=["item_list", "half_page", "scroll"], polarity=assert,
        canonical_key="ui_container(item_list,half_page,scroll)"
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-UI-LIST-PATTERN', 'FACT-UI-LIST-CONTAINER', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, LayoutJson),
    json_string_dict(LayoutJson, LayoutReport),
    coverage_row(LayoutReport.rows, 'REQ-UI-LIST-PATTERN', LayoutRow),
    assertion(LayoutRow.proofStages.passingE2e.tests == []),
    assertion(LayoutRow.proofStages.passingE2e.nonEndToEndTests == ['TEST-UI-LIST-VARIANTS']),
    assertion(memberchk(missing_passing_e2e, LayoutRow.proofGaps)),
    [LayoutObligation] = LayoutRow.proofStages.passingE2e.scenarioObligations,
    assertion(LayoutObligation.acceptedScopes == [end_to_end]).

test(shared_component_test_counts_whatever_the_scenario_order, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proof_receipt_json_scoped('PR-TEST000000002', 'TEST-UI-LIST-VARIANTS', unit, Snapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', UnitJson),
    assert_fixture_entity(req, 'REQ-UI-LIST-PATTERN', "List uses the timeline pattern", active, [priority=must]),
    assert_fixture_entity(req, 'REQ-LIST-EXPORT', "List can be exported", active, [priority=must]),
    % Sorts first and is shared with a requirement that is not UI-only, so it
    % accepts only end-to-end evidence for the same unit test.
    assert_fixture_entity(scenario, 'SCEN-UI-A-SHARED', "List renders and exports", active, []),
    assert_fixture_entity(scenario, 'SCEN-UI-LIST-PATTERN', "Both list variants render the timeline", active, []),
    assert_fixture_entity(test, 'TEST-UI-LIST-VARIANTS', "List variants component test", passing,
        [verification_scope=unit, proof_receipts=UnitJson]),
    assert_fixture_entity(fact, 'FACT-UI-LIST-PATTERN', "List uses the timeline pattern", active, [
        fact_kind=predicate, predicate_name="ui_pattern",
        predicate_args=["item_list", "line_dots_timeline"], polarity=assert,
        canonical_key="ui_pattern(item_list,line_dots_timeline)"
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-UI-LIST-PATTERN', 'FACT-UI-LIST-PATTERN', []),
    kb_assert_relationship(specified_by, 'REQ-UI-LIST-PATTERN', 'SCEN-UI-A-SHARED', []),
    kb_assert_relationship(specified_by, 'REQ-LIST-EXPORT', 'SCEN-UI-A-SHARED', []),
    kb_assert_relationship(specified_by, 'REQ-UI-LIST-PATTERN', 'SCEN-UI-LIST-PATTERN', []),
    kb_assert_relationship(verified_by, 'SCEN-UI-A-SHARED', 'TEST-UI-LIST-VARIANTS', []),
    kb_assert_relationship(verified_by, 'SCEN-UI-LIST-PATTERN', 'TEST-UI-LIST-VARIANTS', []),
    coverage_report_json(req, [], true, true, 100, 0, Snapshot, '2026-08-10T12:05:00Z', 604800, Json),
    json_string_dict(Json, Report),
    coverage_row(Report.rows, 'REQ-UI-LIST-PATTERN', Row),
    Obligations = Row.proofStages.passingE2e.scenarioObligations,
    findall(Id-Scopes, (member(O, Obligations), Id = O.scenarioId, Scopes = O.acceptedScopes), Pairs),
    assertion(memberchk('SCEN-UI-A-SHARED'-[end_to_end], Pairs)),
    assertion(memberchk('SCEN-UI-LIST-PATTERN'-[unit, integration, end_to_end], Pairs)),
    assertion(Row.proofStages.passingE2e.tests == ['TEST-UI-LIST-VARIANTS']).

:- end_tests(ui_pattern_component_proof).

% Semantic contradiction tests using typed facts (Task 4)
:- begin_tests(kb_semantic_contradictions).

% Test 1: Exact-value conflict - same subject/property with eq pending vs eq granted
% Note: contradicting_reqs returns ReqA @< ReqB ordering, so IDs are sorted alphabetically
test(exact_value_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-USER-STATUS',
        title="User status subject",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="user"
    ]),
    % Fact 1: user.status eq "pending"
    kb_assert_entity(fact, [
        id='FACT-STATUS-PENDING',
        title="User status pending",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="status",
        operator=eq,
        value_type=string,
        value_string="pending"
    ]),
    % Fact 2: user.status eq "granted"
    kb_assert_entity(fact, [
        id='FACT-STATUS-GRANTED',
        title="User status granted",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="status",
        operator=eq,
        value_type=string,
        value_string="granted"
    ]),
    kb_assert_entity(req, [
        id='REQ-STATUS-PENDING',
        title="User status must be pending",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-STATUS-GRANTED',
        title="User status must be granted",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-STATUS-PENDING', 'FACT-USER-STATUS', []),
    kb_assert_relationship(constrains, 'REQ-STATUS-GRANTED', 'FACT-USER-STATUS', []),
    kb_assert_relationship(requires_property, 'REQ-STATUS-PENDING', 'FACT-STATUS-PENDING', []),
    kb_assert_relationship(requires_property, 'REQ-STATUS-GRANTED', 'FACT-STATUS-GRANTED', []),
    % 'REQ-STATUS-GRANTED' @< 'REQ-STATUS-PENDING' is false, but 'REQ-STATUS-PENDING' @< 'REQ-STATUS-GRANTED' is true
    % Actually: 'REQ-STATUS-GRANTED' > 'REQ-STATUS-PENDING' alphabetically (G > P)
    % So the order returned is ('REQ-STATUS-GRANTED', 'REQ-STATUS-PENDING')
    contradicting_reqs('REQ-STATUS-GRANTED', 'REQ-STATUS-PENDING', Reason),
    assertion(sub_string(Reason, _, _, _, "status")).

% Test 2: Numeric conflict - lte 2 vs gte 3 on same subject/property
% 'REQ-MAX-2-ROLES' @< 'REQ-MIN-3-ROLES' (M-A-X < M-I-N alphabetically)
test(numeric_gap_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-USER-ROLES',
        title="User roles subject",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="user"
    ]),
    % Fact 1: user.roles lte 2
    kb_assert_entity(fact, [
        id='FACT-ROLES-LTE2',
        title="Max 2 roles",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="roles",
        operator=lte,
        value_type=int,
        value_int=2
    ]),
    % Fact 2: user.roles gte 3
    kb_assert_entity(fact, [
        id='FACT-ROLES-GTE3',
        title="Min 3 roles",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="roles",
        operator=gte,
        value_type=int,
        value_int=3
    ]),
    kb_assert_entity(req, [
        id='REQ-MAX-2-ROLES',
        title="User has max 2 roles",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-MIN-3-ROLES',
        title="User has min 3 roles",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-MAX-2-ROLES', 'FACT-USER-ROLES', []),
    kb_assert_relationship(constrains, 'REQ-MIN-3-ROLES', 'FACT-USER-ROLES', []),
    kb_assert_relationship(requires_property, 'REQ-MAX-2-ROLES', 'FACT-ROLES-LTE2', []),
    kb_assert_relationship(requires_property, 'REQ-MIN-3-ROLES', 'FACT-ROLES-GTE3', []),
    contradicting_reqs('REQ-MAX-2-ROLES', 'REQ-MIN-3-ROLES', Reason),
    assertion(sub_string(Reason, _, _, _, "roles")).

% Test 3: Polarity conflict - require vs forbid on same tuple
% 'REQ-ADMIN-FORBID' @< 'REQ-ADMIN-REQUIRE' (F < R alphabetically)
test(polarity_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-USER-ADMIN-ACCESS',
        title="Admin access subject",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="user"
    ]),
    % Fact with forbid polarity (for REQ-ADMIN-FORBID)
    kb_assert_entity(fact, [
        id='FACT-ADMIN-FORBID',
        title="Admin access forbidden",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="admin_access",
        operator=eq,
        value_type=bool,
        value_bool=true,
        polarity=forbid
    ]),
    % Fact with require polarity (for REQ-ADMIN-REQUIRE)
    kb_assert_entity(fact, [
        id='FACT-ADMIN-REQUIRE',
        title="Admin access required",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="admin_access",
        operator=eq,
        value_type=bool,
        value_bool=true,
        polarity=require
    ]),
    kb_assert_entity(req, [
        id='REQ-ADMIN-FORBID',
        title="Forbid admin access",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-ADMIN-REQUIRE',
        title="Require admin access",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-ADMIN-FORBID', 'FACT-USER-ADMIN-ACCESS', []),
    kb_assert_relationship(constrains, 'REQ-ADMIN-REQUIRE', 'FACT-USER-ADMIN-ACCESS', []),
    kb_assert_relationship(requires_property, 'REQ-ADMIN-FORBID', 'FACT-ADMIN-FORBID', []),
    kb_assert_relationship(requires_property, 'REQ-ADMIN-REQUIRE', 'FACT-ADMIN-REQUIRE', []),
    contradicting_reqs('REQ-ADMIN-FORBID', 'REQ-ADMIN-REQUIRE', Reason),
    assertion(sub_string(Reason, _, _, _, "Polarity conflict")).

% Test 4: Observation facts do not trigger contradictions
test(observation_no_contradiction, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-SYSTEM-LOAD',
        title="System load subject",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="system"
    ]),
    kb_assert_entity(fact, [
        id='FACT-OBS-1',
        title="Observation 1",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=observation,
        subject_key="system",
        property_key="load",
        operator=eq,
        value_type=int,
        value_int=50
    ]),
    kb_assert_entity(fact, [
        id='FACT-OBS-2',
        title="Observation 2",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=observation,
        subject_key="system",
        property_key="load",
        operator=eq,
        value_type=int,
        value_int=100
    ]),
    kb_assert_entity(req, [
        id='REQ-OBS-1',
        title="Requirement with obs 1",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-OBS-2',
        title="Requirement with obs 2",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-OBS-1', 'FACT-SYSTEM-LOAD', []),
    kb_assert_relationship(constrains, 'REQ-OBS-2', 'FACT-SYSTEM-LOAD', []),
    kb_assert_relationship(requires_property, 'REQ-OBS-1', 'FACT-OBS-1', []),
    kb_assert_relationship(requires_property, 'REQ-OBS-2', 'FACT-OBS-2', []),
    % Should NOT find contradiction for observation facts
    \+ contradicting_reqs(_, _, _).

% Test 5: Meta facts do not trigger contradictions
test(meta_no_contradiction, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-KB-SCHEMA',
        title="KB schema subject",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="kb.schema"
    ]),
    kb_assert_entity(fact, [
        id='FACT-META-1',
        title="Meta fact 1",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=meta,
        subject_key="kb.schema"
    ]),
    kb_assert_entity(fact, [
        id='FACT-META-2',
        title="Meta fact 2",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=meta,
        subject_key="kb.schema"
    ]),
    kb_assert_entity(req, [
        id='REQ-META-1',
        title="Requirement with meta 1",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-META-2',
        title="Requirement with meta 2",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-META-1', 'FACT-KB-SCHEMA', []),
    kb_assert_relationship(constrains, 'REQ-META-2', 'FACT-KB-SCHEMA', []),
    kb_assert_relationship(requires_property, 'REQ-META-1', 'FACT-META-1', []),
    kb_assert_relationship(requires_property, 'REQ-META-2', 'FACT-META-2', []),
    % Should NOT find contradiction for meta facts
    \+ contradicting_reqs(_, _, _).

% Test 6: Superseded requirement is ignored via current_req/1
test(superseded_req_ignored_semantic, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-CONFIG-TIMEOUT',
        title="Config timeout subject",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="config"
    ]),
    kb_assert_entity(fact, [
        id='FACT-VAL-100',
        title="Value 100",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="config",
        property_key="timeout",
        operator=eq,
        value_type=int,
        value_int=100
    ]),
    kb_assert_entity(fact, [
        id='FACT-VAL-200',
        title="Value 200",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="config",
        property_key="timeout",
        operator=eq,
        value_type=int,
        value_int=200
    ]),
    kb_assert_entity(req, [
        id='REQ-OLD-TIMEOUT',
        title="Old timeout requirement",
        status=deprecated,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-NEW-TIMEOUT',
        title="New timeout requirement",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-OLD-TIMEOUT', 'FACT-CONFIG-TIMEOUT', []),
    kb_assert_relationship(constrains, 'REQ-NEW-TIMEOUT', 'FACT-CONFIG-TIMEOUT', []),
    kb_assert_relationship(requires_property, 'REQ-OLD-TIMEOUT', 'FACT-VAL-100', []),
    kb_assert_relationship(requires_property, 'REQ-NEW-TIMEOUT', 'FACT-VAL-200', []),
    kb_assert_relationship(supersedes, 'REQ-NEW-TIMEOUT', 'REQ-OLD-TIMEOUT', []),
    % Should NOT find contradiction because REQ-OLD-TIMEOUT is not current
    \+ contradicting_reqs(_, _, _).

% Test 7: Same subject/property but different operators - no conflict if values compatible
test(compatible_operators_no_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-USER-AGE',
        title="User age subject",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="user"
    ]),
    % Fact 1: user.age gte 18
    kb_assert_entity(fact, [
        id='FACT-AGE-GTE18',
        title="Age >= 18",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="age",
        operator=gte,
        value_type=int,
        value_int=18
    ]),
    % Fact 2: user.age lte 65 - compatible (18-65 range exists)
    kb_assert_entity(fact, [
        id='FACT-AGE-LTE65',
        title="Age <= 65",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="user",
        property_key="age",
        operator=lte,
        value_type=int,
        value_int=65
    ]),
    kb_assert_entity(req, [
        id='REQ-ADULT',
        title="Adult requirement",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-SENIOR',
        title="Senior requirement",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-ADULT', 'FACT-USER-AGE', []),
    kb_assert_relationship(constrains, 'REQ-SENIOR', 'FACT-USER-AGE', []),
    kb_assert_relationship(requires_property, 'REQ-ADULT', 'FACT-AGE-GTE18', []),
    kb_assert_relationship(requires_property, 'REQ-SENIOR', 'FACT-AGE-LTE65', []),
    % Should NOT find contradiction - gte 18 and lte 65 are compatible
    \+ contradicting_reqs(_, _, _).

% Test 8: Legacy facts without fact_kind still work (backward compatibility)
test(legacy_facts_backward_compat, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Legacy facts without fact_kind
    kb_assert_entity(fact, [
        id='FACT-LEGACY-1',
        title="Legacy fact 1",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(fact, [
        id='FACT-LEGACY-2',
        title="Legacy fact 2",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-LEGACY',
        title="Legacy requirement",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-LEGACY', 'FACT-LEGACY-1', []),
    % Legacy facts should not trigger semantic contradictions
    % (they fall back to old behavior or no detection)
    \+ contradicting_reqs(_, _, _).

% Test 31: Numeric coercion - 30 and 30.0 should be treated as equal (no false positive)
test(numeric_coercion_no_false_positive, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Create subject fact
    kb_assert_entity(fact, [
        id='FACT-COERCE-S', title="Coerce subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject, subject_key="coerce.test"
    ]),
    % Create property fact with integer value 30
    kb_assert_entity(fact, [
        id='FACT-COERCE-INT', title="Int 30", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value, subject_key="coerce.test",
        property_key="limit", operator=eq, value_type=int, value_int=30
    ]),
    % Create property fact with number value 30.0
    kb_assert_entity(fact, [
        id='FACT-COERCE-NUM', title="Number 30.0", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value, subject_key="coerce.test",
        property_key="limit", operator=eq, value_type=number, value_number=30.0
    ]),
    % Create two reqs pointing to same subject but different typed values
    kb_assert_entity(req, [
        id='REQ-COERCE-A', title="Req A", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-COERCE-A', 'FACT-COERCE-S', []),
    kb_assert_relationship(requires_property, 'REQ-COERCE-A', 'FACT-COERCE-INT', []),
    kb_assert_entity(req, [
        id='REQ-COERCE-B', title="Req B", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-COERCE-B', 'FACT-COERCE-S', []),
    kb_assert_relationship(requires_property, 'REQ-COERCE-B', 'FACT-COERCE-NUM', []),
    % Should NOT find a contradiction since 30 =:= 30.0
    \+ contradicting_reqs('REQ-COERCE-A', 'REQ-COERCE-B', _),
    \+ contradicting_reqs('REQ-COERCE-B', 'REQ-COERCE-A', _).

test(closed_requirements_are_current_for_contradictions, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-CLOSED-SUBJECT', title="Closed req subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="session.closed"
    ]),
    kb_assert_entity(fact, [
        id='FACT-CLOSED-30', title="Closed req timeout 30", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value, subject_key="session.closed",
        property_key="timeout_minutes", operator=eq, value_type=int, value_int=30
    ]),
    kb_assert_entity(fact, [
        id='FACT-CLOSED-60', title="Closed req timeout 60", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value, subject_key="session.closed",
        property_key="timeout_minutes", operator=eq, value_type=int, value_int=60
    ]),
    kb_assert_entity(req, [
        id='REQ-CLOSED-CURRENT', title="Closed req still current", status=closed,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-OPEN-CURRENT', title="Open conflicting req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-CLOSED-CURRENT', 'FACT-CLOSED-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-OPEN-CURRENT', 'FACT-CLOSED-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-CLOSED-CURRENT', 'FACT-CLOSED-30', []),
    kb_assert_relationship(requires_property, 'REQ-OPEN-CURRENT', 'FACT-CLOSED-60', []),
    contradicting_reqs('REQ-CLOSED-CURRENT', 'REQ-OPEN-CURRENT', Reason),
    assertion(sub_string(Reason, _, _, _, "timeout_minutes")).

test(equal_scopes_with_conflicting_values_still_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-SCOPE-SUBJECT', title="Scoped subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="session.scope"
    ]),
    kb_assert_entity(fact, [
        id='FACT-SCOPE-30', title="Scoped timeout 30", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value, subject_key="session.scope",
        property_key="timeout_minutes", operator=eq, value_type=int, value_int=30,
        scope="global"
    ]),
    kb_assert_entity(fact, [
        id='FACT-SCOPE-60', title="Scoped timeout 60", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value, subject_key="session.scope",
        property_key="timeout_minutes", operator=eq, value_type=int, value_int=60,
        scope="global"
    ]),
    kb_assert_entity(req, [
        id='REQ-SCOPE-30', title="Scoped req 30", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-SCOPE-60', title="Scoped req 60", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-SCOPE-30', 'FACT-SCOPE-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-SCOPE-60', 'FACT-SCOPE-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-SCOPE-30', 'FACT-SCOPE-30', []),
    kb_assert_relationship(requires_property, 'REQ-SCOPE-60', 'FACT-SCOPE-60', []),
    contradicting_reqs('REQ-SCOPE-30', 'REQ-SCOPE-60', Reason),
    assertion(sub_string(Reason, _, _, _, "timeout_minutes")).

test(non_overlapping_scopes_do_not_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-SCOPE-NO-CONFLICT-SUBJECT', title="Scope no-conflict subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="session.scope.none"
    ]),
    kb_assert_entity(fact, [
        id='FACT-SCOPE-NO-CONFLICT-30', title="Global timeout 30", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="session.scope.none", property_key="timeout_minutes",
        operator=eq, value_type=int, value_int=30, scope="global"
    ]),
    kb_assert_entity(fact, [
        id='FACT-SCOPE-NO-CONFLICT-60', title="Tenant timeout 60", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="session.scope.none", property_key="timeout_minutes",
        operator=eq, value_type=int, value_int=60, scope="tenant"
    ]),
    kb_assert_entity(req, [
        id='REQ-SCOPE-NO-CONFLICT-30', title="Global scope req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-SCOPE-NO-CONFLICT-60', title="Tenant scope req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-SCOPE-NO-CONFLICT-30', 'FACT-SCOPE-NO-CONFLICT-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-SCOPE-NO-CONFLICT-60', 'FACT-SCOPE-NO-CONFLICT-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-SCOPE-NO-CONFLICT-30', 'FACT-SCOPE-NO-CONFLICT-30', []),
    kb_assert_relationship(requires_property, 'REQ-SCOPE-NO-CONFLICT-60', 'FACT-SCOPE-NO-CONFLICT-60', []),
    \+ contradicting_reqs(_, _, _).

test(overlapping_validity_windows_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-VALIDITY-SUBJECT', title="Validity subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="billing.plan"
    ]),
    kb_assert_entity(fact, [
        id='FACT-VALIDITY-7', title="Grace period 7", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value, subject_key="billing.plan",
        property_key="grace_period_days", operator=eq, value_type=int, value_int=7,
        valid_from="2026-01-01T00:00:00Z", valid_to="2026-12-31T00:00:00Z"
    ]),
    kb_assert_entity(fact, [
        id='FACT-VALIDITY-14', title="Grace period 14", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value, subject_key="billing.plan",
        property_key="grace_period_days", operator=eq, value_type=int, value_int=14,
        valid_from="2026-06-01T00:00:00Z", valid_to="2026-06-30T00:00:00Z"
    ]),
    kb_assert_entity(req, [
        id='REQ-VALIDITY-14', title="Validity req 14", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-VALIDITY-7', title="Validity req 7", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-VALIDITY-14', 'FACT-VALIDITY-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-VALIDITY-7', 'FACT-VALIDITY-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-VALIDITY-14', 'FACT-VALIDITY-14', []),
    kb_assert_relationship(requires_property, 'REQ-VALIDITY-7', 'FACT-VALIDITY-7', []),
    contradicting_reqs('REQ-VALIDITY-14', 'REQ-VALIDITY-7', Reason),
    assertion(sub_string(Reason, _, _, _, "grace_period_days")).

test(non_overlapping_validity_windows_do_not_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-VALIDITY-NO-CONFLICT-SUBJECT', title="Validity no-conflict subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="billing.plan.none"
    ]),
    kb_assert_entity(fact, [
        id='FACT-VALIDITY-NO-CONFLICT-7', title="Grace period 7 first window", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="billing.plan.none", property_key="grace_period_days",
        operator=eq, value_type=int, value_int=7,
        valid_from="2026-01-01T00:00:00Z", valid_to="2026-03-01T00:00:00Z"
    ]),
    kb_assert_entity(fact, [
        id='FACT-VALIDITY-NO-CONFLICT-14', title="Grace period 14 second window", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="billing.plan.none", property_key="grace_period_days",
        operator=eq, value_type=int, value_int=14,
        valid_from="2026-04-01T00:00:00Z", valid_to="2026-06-01T00:00:00Z"
    ]),
    kb_assert_entity(req, [
        id='REQ-VALIDITY-NO-CONFLICT-14', title="Second window req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-VALIDITY-NO-CONFLICT-7', title="First window req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-VALIDITY-NO-CONFLICT-14', 'FACT-VALIDITY-NO-CONFLICT-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-VALIDITY-NO-CONFLICT-7', 'FACT-VALIDITY-NO-CONFLICT-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-VALIDITY-NO-CONFLICT-14', 'FACT-VALIDITY-NO-CONFLICT-14', []),
    kb_assert_relationship(requires_property, 'REQ-VALIDITY-NO-CONFLICT-7', 'FACT-VALIDITY-NO-CONFLICT-7', []),
    \+ contradicting_reqs(_, _, _).

test(different_properties_on_same_subject_do_not_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-DIFFERENT-PROPERTY-SUBJECT', title="Different property subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="user.session.config"
    ]),
    kb_assert_entity(fact, [
        id='FACT-DIFFERENT-PROPERTY-TIMEOUT', title="Timeout 30", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="user.session.config", property_key="timeout_minutes",
        operator=eq, value_type=int, value_int=30
    ]),
    kb_assert_entity(fact, [
        id='FACT-DIFFERENT-PROPERTY-RETRIES', title="Retries 5", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="user.session.config", property_key="max_retries",
        operator=eq, value_type=int, value_int=5
    ]),
    kb_assert_entity(req, [
        id='REQ-DIFFERENT-PROPERTY-RETRIES', title="Retries req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-DIFFERENT-PROPERTY-TIMEOUT', title="Timeout req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-DIFFERENT-PROPERTY-RETRIES', 'FACT-DIFFERENT-PROPERTY-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-DIFFERENT-PROPERTY-TIMEOUT', 'FACT-DIFFERENT-PROPERTY-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-DIFFERENT-PROPERTY-RETRIES', 'FACT-DIFFERENT-PROPERTY-RETRIES', []),
    kb_assert_relationship(requires_property, 'REQ-DIFFERENT-PROPERTY-TIMEOUT', 'FACT-DIFFERENT-PROPERTY-TIMEOUT', []),
    \+ contradicting_reqs(_, _, _).

test(reserved_fields_do_not_change_conflict_detection, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-RESERVED-SUBJECT', title="Reserved field subject", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="user.permissions"
    ]),
    kb_assert_entity(fact, [
        id='FACT-RESERVED-TRUE', title="Admin true", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="user.permissions", property_key="admin_access",
        operator=eq, value_type=bool, value_bool=true,
        closed_world=true,
        canonical_key="user.permissions.admin_access.eq.true"
    ]),
    kb_assert_entity(fact, [
        id='FACT-RESERVED-FALSE', title="Admin false", status=active,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="user.permissions", property_key="admin_access",
        operator=eq, value_type=bool, value_bool=false,
        closed_world=false,
        canonical_key="user.permissions.admin_access.eq.false"
    ]),
    kb_assert_entity(req, [
        id='REQ-RESERVED-FALSE', title="Reserved false req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-RESERVED-TRUE', title="Reserved true req", status=open,
        created_at="2026-03-24T00:00:00Z", updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-RESERVED-FALSE', 'FACT-RESERVED-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-RESERVED-TRUE', 'FACT-RESERVED-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-RESERVED-FALSE', 'FACT-RESERVED-FALSE', []),
    kb_assert_relationship(requires_property, 'REQ-RESERVED-TRUE', 'FACT-RESERVED-TRUE', []),
    contradicting_reqs('REQ-RESERVED-FALSE', 'REQ-RESERVED-TRUE', Reason),
    assertion(sub_string(Reason, _, _, _, "admin_access")).

:- end_tests(kb_semantic_contradictions).

:- begin_tests(kb_truthful_consistency).

test(strict_numeric_pairs_conflict_exactly_when_no_value_satisfies_both) :-
    assertion(kb:values_conflict(lte, 0, gt, 0, int)),
    assertion(kb:values_conflict(gt, 0, lte, 0, int)),
    assertion(kb:values_conflict(eq, 0, gt, 0, int)),
    assertion(kb:values_conflict(eq, 0, gte, 1, int)),
    assertion(kb:values_conflict(lt, 5, gte, 5, int)),
    assertion(kb:values_conflict(eq, 1.5, lt, 1.5, number)),
    assertion(\+ kb:values_conflict(gte, 0, gt, 0, int)),
    assertion(\+ kb:values_conflict(lte, 5, gte, 5, int)),
    assertion(\+ kb:values_conflict(neq, 0, neq, 0, int)),
    assertion(\+ kb:values_conflict(gt, 0.1, lt, 0.2, number)).

test(integer_properties_conflict_when_no_integer_satisfies_both) :-
    % Adjacent integer bounds leave no integer between them.
    assertion(kb:values_conflict(gt, 0, lt, 1, int)),
    assertion(\+ kb:values_conflict(gt, 0, lt, 1, number)),
    assertion(kb:values_conflict(gt, -1, lt, 0, int)),
    assertion(\+ kb:values_conflict(gt, -2, lt, 0, int)),
    assertion(kb:values_conflict(gte, 1, lt, 1, int)),
    assertion(kb:values_conflict(gt, 0, lte, 0, int)),
    assertion(\+ kb:values_conflict(gt, 0, lte, 1, int)),
    % Fractional bounds tighten to the nearest admissible integer.
    assertion(kb:values_conflict(gt, 0, lt, 0.5, int)),
    assertion(kb:values_conflict(gte, 0.5, lte, 0.9, int)),
    assertion(\+ kb:values_conflict(gte, 0.5, lte, 1.1, int)),
    assertion(kb:values_conflict(gt, -0.5, lt, 0, int)),
    assertion(\+ kb:values_conflict(gt, -0.5, lte, 0, int)),
    % A fractional eq has no integer solution.
    assertion(kb:values_conflict(eq, 2.5, gte, 0, int)),
    assertion(\+ kb:values_conflict(eq, 2.5, gte, 0, number)),
    % Mixed int/number pairs keep real semantics.
    assertion(kb:conflict_value_type(int, number, number)),
    assertion(kb:conflict_value_type(int, int, int)).

test(number_requirements_keep_real_semantics_after_unit_canonicalization, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Canonicalization turns an integral number into an int; the declared
    % number domain must survive it, so gt 0 and lt 1 do not conflict.
    numeric_requirement_pair(number, value_number, NumberWitnesses),
    assertion(NumberWitnesses == []),
    cleanup_kb, setup_kb,
    numeric_requirement_pair(int, value_int, IntWitnesses),
    assertion(IntWitnesses = [_]).

test(integer_ranges_with_exclusions) :-
    assertion(\+ intervals:numeric_constraints_satisfiable([c(gte, X, 1), c(lte, X, 1), c(neq, X, 1)], all)),
    assertion(\+ intervals:numeric_constraints_satisfiable([c(gte, X, 1), c(lte, X, 2), c(neq, X, 1), c(neq, X, 2)], all)),
    assertion(intervals:numeric_constraints_satisfiable([c(gte, X, 1), c(lte, X, 2), c(neq, X, 1), c(neq, X, 2)])),
    assertion(intervals:numeric_constraints_satisfiable([c(gte, X, 1), c(lte, X, 2), c(neq, X, 1)], all)),
    assertion(\+ intervals:numeric_constraints_satisfiable([c(gt, X, -3), c(lt, X, -1), c(neq, X, -2)], all)),
    % A fractional exclusion removes no integer.
    assertion(intervals:numeric_constraints_satisfiable([c(gte, X, 1), c(lte, X, 1), c(neq, X, 1.5)], all)),
    % Unbounded integer sets cannot be emptied by exclusions.
    assertion(intervals:numeric_constraints_satisfiable([c(gte, X, 1), c(neq, X, 1), c(neq, X, 2)], all)),
    % Only the listed variables are integral.
    assertion(intervals:numeric_constraints_satisfiable([c(gt, Y, 0), c(lt, Y, 1), c(gt, X, 0), c(lt, X, 2)], [X])),
    assertion(\+ intervals:numeric_constraints_satisfiable([c(gt, Y, 0), c(lt, Y, 1)], [Y])),
    assertion(intervals:numeric_constraint_entailed([c(gt, X, 0)], c(gte, X, 1), all)),
    assertion(\+ intervals:numeric_constraint_entailed([c(gt, X, 0)], c(gte, X, 1), [])).

test(interval_entailment_handles_strict_bounds_and_exclusions) :-
    assertion(intervals:numeric_constraint_entailed([c(eq, X, 0)], c(lte, X, 0))),
    assertion(\+ intervals:numeric_constraint_entailed([c(gte, X, 0)], c(gt, X, 0))),
    assertion(\+ intervals:numeric_constraints_satisfiable([c(gte, X, 3), c(lte, X, 3), c(neq, X, 3)])),
    assertion(intervals:numeric_constraints_satisfiable([c(gte, X, 3), c(lte, X, 4), c(neq, X, 3)])).

test(precondition_rule_conflicts_with_intended_success_rule) :-
    consistency_rule(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, Forbid),
    consistency_rule(permit, initiate_checkout, [v('C', cart)], free_order_success, Permit),
    logic_ir:logic_rule_conflict(Forbid, Permit, Status),
    assertion(Status == contradiction).

test(precondition_rule_conflicts_with_ground_instance_and_renamed_variables) :-
    consistency_rule(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, Forbid),
    consistency_rule(permit, initiate_checkout, [c(cart_s089, cart)], ground_free_order, Ground),
    consistency_rule(permit, initiate_checkout, [v('D', cart)], renamed_zero_total, Renamed),
    logic_ir:logic_rule_conflict(Forbid, Ground, GroundStatus),
    logic_ir:logic_rule_conflict(Forbid, Renamed, RenamedStatus),
    assertion(GroundStatus == contradiction),
    assertion(RenamedStatus == contradiction).

test(complementary_bodies_different_heads_and_disjoint_scopes_stay_disjoint) :-
    consistency_rule(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, Forbid),
    consistency_rule(permit, initiate_checkout, [v('C', cart)], positive_total_success, Positive),
    consistency_rule(permit, issue_refund, [v('C', cart)], free_order_success, Refund),
    % final_payable_total is declared functional in its cart argument, so
    % T =< 0 and T > 0 constrain the same value.
    Functional = [functional(default, final_payable_total, 2, [1])],
    logic_ir:logic_rule_conflict(Forbid, Positive, Functional, PositiveStatus),
    logic_ir:logic_rule_conflict(Forbid, Refund, RefundStatus),
    assertion(PositiveStatus == disjoint),
    assertion(RefundStatus == disjoint),
    consistency_rule_dict(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, ForbidDict),
    consistency_rule_dict(permit, initiate_checkout, [v('C', cart)], free_order_success, PermitDict),
    consistency_rule_from_dict(ForbidDict.put(scope, _{name:eu}), EuForbid),
    consistency_rule_from_dict(PermitDict.put(scope, _{name:us}), UsPermit),
    logic_ir:logic_rule_conflict(EuForbid, UsPermit, ScopeStatus),
    assertion(ScopeStatus == disjoint).

test(exception_entailed_by_other_body_removes_the_conflict) :-
    consistency_rule_dict(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, ForbidDict),
    Exception = _{kind:atom, name:valid_full_discount, args:[_{kind:var, name:'C', type:cart}]},
    consistency_rule_from_dict(ForbidDict.put(exceptions, [Exception]), ForbidWithException),
    consistency_rule(permit, initiate_checkout, [v('C', cart)], promoted_free_order, Promoted),
    consistency_rule(permit, initiate_checkout, [v('C', cart)], free_order_success, Unpromoted),
    logic_ir:logic_rule_conflict(ForbidWithException, Promoted, PromotedStatus),
    logic_ir:logic_rule_conflict(ForbidWithException, Unpromoted, UnpromotedStatus),
    assertion(PromotedStatus == disjoint),
    assertion(UnpromotedStatus == unresolved).

test(multivalued_predicates_are_never_identified_across_rules) :-
    % Without a key_arguments declaration a cart may have several
    % final_payable_total readings, so T =< 0 and T > 0 can both hold.
    consistency_rule(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, Forbid),
    consistency_rule(permit, initiate_checkout, [v('C', cart)], positive_total_success, Positive),
    logic_ir:logic_rule_conflict(Forbid, Positive, [], Status),
    assertion(Status == unresolved),
    ir_reading_rule(permit, gt, 'X', Permit),
    ir_reading_rule(forbid, lte, 'Y', ForbidReading),
    logic_ir:logic_rule_conflict(Permit, ForbidReading, [], ReadingStatus),
    assertion(ReadingStatus == unresolved),
    logic_ir:logic_rule_conflict(Permit, ForbidReading, [functional(default, reading, 2, [1])], KeyedStatus),
    assertion(KeyedStatus == disjoint),
    % A key that does not identify the atoms (keyed on the value) changes nothing.
    logic_ir:logic_rule_conflict(Permit, ForbidReading, [functional(default, reading, 2, [2])], WrongKeyStatus),
    assertion(WrongKeyStatus == unresolved).

test(declared_key_arguments_make_stored_rules_functional, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ir_reading_rule(permit, gt, 'X', Permit),
    ir_reading_rule(forbid, lte, 'Y', Forbid),
    logic_ir:logic_rule_conflict(Permit, Forbid, Before),
    assertion(Before == unresolved),
    assert_fixture_entity(fact, 'FACT-SCHEMA-READING', "Predicate schema: reading/2", active, [
        fact_kind=predicate_schema,
        predicate_name="reading",
        predicate_arity=2,
        argument_names=["sensor", "value"],
        argument_types=["sensor", "number"],
        key_arguments=["sensor"]
    ]),
    assertion(kb:predicate_schema_keys(default, reading, 2, [1])),
    logic_ir:logic_rule_conflict(Permit, Forbid, After),
    assertion(After == disjoint).

test(key_arguments_must_name_declared_arguments, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Props = [
        id='FACT-SCHEMA-BAD-KEY', title="Bad key", status=active,
        created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
        source="test://kb.plt",
        fact_kind=predicate_schema, predicate_name="reading", predicate_arity=2,
        argument_names=["sensor", "value"], argument_types=["sensor", "number"],
        key_arguments=["meter"]
    ],
    ignore(catch(kb_assert_entity(fact, Props), _, true)),
    assertion(\+ kb_entity('FACT-SCHEMA-BAD-KEY', _, _)).

test(untranslatable_comparison_never_yields_contradiction) :-
    % X < Z relates two different variables: the fragment cannot translate
    % it, so the permit body may be empty and no contradiction is claimed.
    ir_var('C', cart, C), ir_var('X', money, X), ir_var('Y', money, Y), ir_var('Z', money, Z),
    ir_atom(act, [C], Head),
    ir_atom(reading, [C, X], ReadX), ir_atom(limit, [C, Z], LimitZ), ir_atom(reading, [C, Y], ReadY),
    ir_cmp(lt, X, Z, XltZ),
    ir_rule(permit, ['C'-cart, 'X'-money, 'Z'-money], Head, _{kind:all, items:[ReadX, LimitZ, XltZ]}, Permit),
    ir_rule(forbid, ['C'-cart, 'Y'-money], Head, ReadY, Forbid),
    logic_ir:logic_rule_conflict(Permit, Forbid, [], Status),
    assertion(Status == unresolved).

test(same_variable_comparisons_are_decided_exactly) :-
    ir_var('C', cart, C), ir_var('X', money, X), ir_var('Y', money, Y),
    ir_atom(act, [C], Head),
    ir_atom(reading, [C, X], ReadX), ir_atom(reading, [C, Y], ReadY),
    ir_rule(forbid, ['C'-cart, 'Y'-money], Head, ReadY, Forbid),
    forall(member(Op-Expected, [lt-disjoint, gt-disjoint, neq-disjoint,
                                eq-contradiction, lte-contradiction, gte-contradiction]),
        (   ir_cmp(Op, X, X, Self),
            ir_rule(permit, ['C'-cart, 'X'-money], Head, _{kind:all, items:[ReadX, Self]}, Permit),
            logic_ir:logic_rule_conflict(Permit, Forbid, [], Status),
            assertion(Op-Status == Op-Expected)
        )).

test(variant_bodies_contradict_only_when_the_body_can_hold) :-
    % Identical (and alpha-renamed) satisfiable bodies share every instance.
    ir_reading_rule(permit, gt, 'X', Permit),
    ir_reading_rule(forbid, gt, 'X', Forbid),
    ir_reading_rule(forbid, gt, 'Y', RenamedForbid),
    logic_ir:logic_rule_conflict(Permit, Forbid, [], Status),
    logic_ir:logic_rule_conflict(Permit, RenamedForbid, [], RenamedStatus),
    assertion(Status == contradiction),
    assertion(RenamedStatus == contradiction).

test(variant_bodies_with_impossible_bounds_are_disjoint) :-
    forall(member(Name, ['X', 'Y']),
        (   ir_bounded_rule(permit, 'X', money, gt-0, lt-0, Permit),
            ir_bounded_rule(forbid, Name, money, gt-0, lt-0, Forbid),
            logic_ir:logic_rule_conflict(Permit, Forbid, [], Status),
            assertion(Name-Status == Name-disjoint)
        )),
    % X < X never holds, so a body containing it has no instance.
    ir_var('C', cart, C), ir_var('X', money, X),
    ir_atom(act, [C], Head), ir_atom(reading, [C, X], ReadX), ir_cmp(lt, X, X, Self),
    Body = _{kind:all, items:[ReadX, Self]},
    ir_rule(permit, ['C'-cart, 'X'-money], Head, Body, SelfPermit),
    ir_rule(forbid, ['C'-cart, 'X'-money], Head, Body, SelfForbid),
    logic_ir:logic_rule_conflict(SelfPermit, SelfForbid, [], SelfStatus),
    assertion(SelfStatus == disjoint).

test(variant_bodies_with_contradictory_functional_values_are_disjoint) :-
    ir_var('C', cart, C), ir_num(1, One), ir_num(2, Two),
    ir_atom(act, [C], Head),
    ir_atom(reading, [C, One], ReadOne), ir_atom(reading, [C, Two], ReadTwo),
    Body = _{kind:all, items:[ReadOne, ReadTwo]},
    ir_rule(permit, ['C'-cart], Head, Body, Permit),
    ir_rule(forbid, ['C'-cart], Head, Body, Forbid),
    % A cart has one reading when reading/2 is keyed on it ...
    logic_ir:logic_rule_conflict(Permit, Forbid, [functional(default, reading, 2, [1])], KeyedStatus),
    assertion(KeyedStatus == disjoint),
    % ... and may have both readings when it is not.
    logic_ir:logic_rule_conflict(Permit, Forbid, [], MultiStatus),
    assertion(MultiStatus == contradiction).

test(variant_bodies_with_untranslatable_comparisons_stay_unresolved) :-
    % X < Z relates two variables; the fragment cannot tell whether the body
    % has an instance, so even identical rules are not a contradiction.
    ir_var('C', cart, C), ir_var('X', money, X), ir_var('Z', money, Z),
    ir_atom(act, [C], Head),
    ir_atom(reading, [C, X], ReadX), ir_atom(limit, [C, Z], LimitZ),
    ir_cmp(lt, X, Z, XltZ),
    Body = _{kind:all, items:[ReadX, LimitZ, XltZ]},
    Variables = ['C'-cart, 'X'-money, 'Z'-money],
    ir_rule(permit, Variables, Head, Body, Permit),
    ir_rule(forbid, Variables, Head, Body, Forbid),
    logic_ir:logic_rule_conflict(Permit, Forbid, [], Status),
    assertion(Status == unresolved).

test(variant_bodies_with_mixed_integer_declarations_stay_unresolved) :-
    % 0 < N < 1 is empty for an int N but not for a number N: one rule never
    % applies, the other may, so neither verdict is certain.
    ir_bounded_rule(permit, 'N', int, gt-0, lt-1, PermitInt),
    ir_bounded_rule(forbid, 'N', number, gt-0, lt-1, ForbidNumber),
    ir_bounded_rule(forbid, 'N', int, gt-0, lt-1, ForbidInt),
    logic_ir:logic_rule_conflict(PermitInt, ForbidNumber, [], MixedStatus),
    logic_ir:logic_rule_conflict(ForbidNumber, PermitInt, [], SwappedStatus),
    logic_ir:logic_rule_conflict(PermitInt, ForbidInt, [], IntStatus),
    assertion(MixedStatus == unresolved),
    assertion(SwappedStatus == unresolved),
    assertion(IntStatus == disjoint).

test(integer_typed_rule_variables_use_integer_bounds) :-
    Functional = [functional(default, reading, 2, [1])],
    ir_typed_reading_rule(permit, gt, 0, 'N', int, PermitInt),
    ir_typed_reading_rule(forbid, lt, 1, 'M', int, ForbidInt),
    logic_ir:logic_rule_conflict(PermitInt, ForbidInt, Functional, IntStatus),
    assertion(IntStatus == disjoint),
    ir_typed_reading_rule(permit, gt, 0, 'N', money, PermitReal),
    ir_typed_reading_rule(forbid, lt, 1, 'M', money, ForbidReal),
    logic_ir:logic_rule_conflict(PermitReal, ForbidReal, Functional, RealStatus),
    assertion(RealStatus == unresolved).

test(shared_variables_are_integral_only_when_every_declaration_is_int) :-
    % The functional reading identifies N (int, N > 0) with N (number, N < 1):
    % 0.5 satisfies the number declaration, so the pair is not disjoint
    % whichever rule is compared first.
    Functional = [functional(default, reading, 2, [1])],
    ir_typed_reading_rule(permit, gt, 0, 'N', int, PermitInt),
    ir_typed_reading_rule(forbid, lt, 1, 'N', number, ForbidNumber),
    ir_typed_reading_rule(permit, gt, 0, 'N', number, PermitNumber),
    ir_typed_reading_rule(forbid, lt, 1, 'N', int, ForbidInt),
    forall(member(A-B, [PermitInt-ForbidNumber, ForbidNumber-PermitInt,
                        PermitNumber-ForbidInt, ForbidInt-PermitNumber]),
        (   logic_ir:logic_rule_conflict(A, B, Functional, MixedStatus),
            assertion(MixedStatus \== disjoint)
        )),
    logic_ir:logic_rule_conflict(PermitInt, ForbidInt, Functional, IntStatus),
    logic_ir:logic_rule_conflict(ForbidInt, PermitInt, Functional, SwappedIntStatus),
    assertion(IntStatus == disjoint),
    assertion(SwappedIntStatus == disjoint).

test(missing_key_arguments_are_named_only_when_they_would_decide_the_pair) :-
    consistency_rule(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, Forbid),
    consistency_rule(permit, initiate_checkout, [v('C', cart)], positive_total_success, Positive),
    logic_ir:logic_rule_missing_keys(Forbid, Positive, [], Missing),
    assertion(Missing == [missing_keys(default, final_payable_total, 2, [[1]])]),
    % Once declared, the pair is decided and nothing is missing.
    logic_ir:logic_rule_missing_keys(Forbid, Positive, [functional(default, final_payable_total, 2, [1])], Declared),
    assertion(Declared == []),
    % X < Z keeps the pair unresolved whatever is declared.
    ir_var('C', cart, C), ir_var('X', money, X), ir_var('Y', money, Y), ir_var('Z', money, Z),
    ir_atom(act, [C], Head),
    ir_atom(reading, [C, X], ReadX), ir_atom(limit, [C, Z], LimitZ), ir_atom(reading, [C, Y], ReadY),
    ir_cmp(lt, X, Z, XltZ),
    ir_rule(permit, ['C'-cart, 'X'-money, 'Z'-money], Head, _{kind:all, items:[ReadX, LimitZ, XltZ]}, Permit),
    ir_rule(forbid, ['C'-cart, 'Y'-money], Head, ReadY, ForbidReading),
    logic_ir:logic_rule_missing_keys(Permit, ForbidReading, [], Undecidable),
    assertion(Undecidable == []).

test(rule_key_arguments_missing_is_an_advisory_check, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    consistency_rule_dict(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, ForbidDict),
    consistency_rule_dict(permit, initiate_checkout, [v('C', cart)], positive_total_success, PermitDict),
    assert_rule_requirement(ForbidDict, 'FACT-FORBID-RULE', 'REQ-FORBID-RULE', "CLAIM-AAAAAAAAAAAAAAAA"),
    assert_rule_requirement(PermitDict, 'FACT-PERMIT-RULE', 'REQ-PERMIT-RULE', "CLAIM-BBBBBBBBBBBBBBBB"),
    check_rule_key_arguments_missing([violation('rule-key-arguments-missing', EntityId, Description, Suggestion, _)]),
    assertion(EntityId == "REQ-FORBID-RULE/REQ-PERMIT-RULE"),
    assertion(sub_string(Description, _, _, _, "default:final_payable_total/2")),
    assertion(sub_string(Description, _, _, _, "[positions 1]")),
    assertion(sub_string(Suggestion, _, _, _, "key_arguments")),
    % With a schema the key is named by argument.
    assert_fixture_entity(fact, 'FACT-SCHEMA-TOTAL', "Predicate schema: final_payable_total/2", active, [
        fact_kind=predicate_schema, predicate_name="final_payable_total", predicate_arity=2,
        argument_names=["cart", "total"], argument_types=["cart", "money"]
    ]),
    check_rule_key_arguments_missing([violation(_, _, NamedDescription, _, _)]),
    assertion(sub_string(NamedDescription, _, _, _, "[cart]")),
    % Declaring the key decides the pair and clears the advisory.
    kb_retract_entity('FACT-SCHEMA-TOTAL'),
    assert_fixture_entity(fact, 'FACT-SCHEMA-TOTAL', "Predicate schema: final_payable_total/2", active, [
        fact_kind=predicate_schema, predicate_name="final_payable_total", predicate_arity=2,
        argument_names=["cart", "total"], argument_types=["cart", "money"], key_arguments=["cart"]
    ]),
    check_rule_key_arguments_missing(After),
    assertion(After == []),
    % The rule is advisory: registered, selectable and not canonical.
    assertion(rule_registry:rule_enforcement_class('rule-key-arguments-missing', advisory)),
    checks:check_selected(['rule-key-arguments-missing'], Selected),
    assertion(Selected.rule_key_arguments_missing == []).

test(opposing_rule_pairs_are_compared_across_permuted_ids, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % REQ-A links FACT-Z and REQ-Z links FACT-A: requirement order and fact
    % order disagree, and the pair must still be compared exactly once.
    consistency_rule_dict(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, ForbidDict),
    consistency_rule_dict(permit, initiate_checkout, [v('C', cart)], free_order_success, PermitDict),
    assert_rule_requirement(ForbidDict, 'FACT-Z-RULE', 'REQ-A-RULE', "CLAIM-EEEEEEEEEEEEEEEE"),
    assert_rule_requirement(PermitDict, 'FACT-A-RULE', 'REQ-Z-RULE', "CLAIM-FFFFFFFFFFFFFFFF"),
    check_domain_contradiction_witnesses(Witnesses),
    assertion(length(Witnesses, 1)),
    Witnesses = [Witness],
    assertion(Witness.requirements == ['REQ-A-RULE', 'REQ-Z-RULE']),
    assertion(Witness.status == contradiction).

test(untranslatable_bodies_stay_unresolved) :-
    consistency_rule(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, Forbid),
    consistency_rule(permit, initiate_checkout, [v('C', cart)], disjunctive_success, Disjunctive),
    logic_ir:logic_rule_conflict(Forbid, Disjunctive, Status),
    assertion(Status == unresolved).

test(stored_requirement_rule_pair_reports_contradiction_and_blocks_proof, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    consistency_rule_dict(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, ForbidDict),
    consistency_rule_dict(permit, initiate_checkout, [v('C', cart)], free_order_success, PermitDict),
    assert_rule_requirement(ForbidDict, 'FACT-RULE-POSITIVE-TOTAL', 'REQ-CHECKOUT-POSITIVE-TOTAL', "CLAIM-EEEEEEEEEEEEEEEE"),
    assert_rule_requirement(PermitDict, 'FACT-RULE-FREE-ORDER', 'REQ-CHECKOUT-FREE-ORDER', "CLAIM-FFFFFFFFFFFFFFFF"),
    check_domain_contradiction_witnesses([Witness]),
    assertion(Witness.kind == rule),
    assertion(Witness.status == contradiction),
    Context = _{contradictionWitnesses:[Witness], contradictions:[]},
    requirement_proof:contradiction_stage('REQ-CHECKOUT-POSITIVE-TOTAL', passed, Context, Stage),
    assertion(Stage.status == blocked),
    assertion(Stage.outcome == conflict_found).

test(unresolved_propositions_make_conflict_analysis_incomplete, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Modeled = 'CLAIM-AAAAAAAABBBBBBBB',
    OntologyGap = 'CLAIM-CCCCCCCCDDDDDDDD',
    Inventory = [
        _{claim_key: Modeled, claim_text: "A modeled claim", role: normative, status: modeled, span: _{start: 0, end: 15}},
        _{claim_key: OntologyGap, claim_text: "An unsupported domain claim", role: normative, status: ontology_gap, span: _{start: 16, end: 43}}
    ],
    assert_fixture_entity(req, 'REQ-CONSISTENCY-PARTIAL', "Modeled and unresolved", open, [
        logic_claims=[Modeled, OntologyGap],
        semantic_inventory=Inventory
    ]),
    assert_fixture_entity(fact, 'FACT-CONSISTENCY-MODELED', "Ground modeled claim", active, [
        fact_kind=property_value,
        subject_key="checkout",
        property_key="modeled_claim",
        operator=eq,
        value_type=string,
        value_string="true",
        claim_key="CLAIM-AAAAAAAABBBBBBBB",
        claim_text="A modeled claim"
    ]),
    assert_fixture_entity(fact, 'FACT-CONSISTENCY-SUBJECT', "Checkout subject", active, [
        fact_kind=subject,
        subject_key="checkout"
    ]),
    kb_assert_relationship(constrains, 'REQ-CONSISTENCY-PARTIAL', 'FACT-CONSISTENCY-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-CONSISTENCY-PARTIAL', 'FACT-CONSISTENCY-MODELED', []),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-CONSISTENCY-PARTIAL', Row),
    assertion(Row.proofStages.logicGrounding.status == passed),
    Stage = Row.proofStages.contradictions,
    assertion(Stage.status == unresolved),
    assertion(Stage.outcome == analysis_incomplete),
    assertion(memberchk(contradiction_check_incomplete, Row.proofGaps)),
    Context = _{contradictionWitnesses:[], contradictions:[]},
    requirement_proof:contradiction_stage('REQ-CONSISTENCY-PARTIAL', passed, passed, Context, FullyModeled),
    assertion(FullyModeled.outcome == no_conflict_found).

test(what_if_reports_staged_conflicts_and_rolls_back, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    consistency_rule_dict(forbid, initiate_checkout, [v('C', cart)], positive_total_precondition, ForbidDict),
    consistency_rule_dict(permit, initiate_checkout, [v('C', cart)], free_order_success, PermitDict),
    assert_rule_requirement(ForbidDict, 'FACT-RULE-POSITIVE-TOTAL', 'REQ-CHECKOUT-POSITIVE-TOTAL', "CLAIM-EEEEEEEEEEEEEEEE"),
    atom_json_dict(PermitAtom, PermitDict, []),
    atom_string(PermitAtom, PermitJson),
    FactProps = [
        id='FACT-RULE-FREE-ORDER', title="Checkout rule", status=active,
        created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
        source="test://kb.plt",
        fact_kind=rule, rule_ir=PermitJson,
        rule_hash="cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
        rule_schema_id="FACT-RULE-SCHEMA-TEST", rule_name="checkout_rule",
        semantic_key="FACT-RULE-FREE-ORDER", claim_key="CLAIM-FFFFFFFFFFFFFFFF",
        claim_text="Checkout rule clause", claim_span_start=0, claim_span_end=20
    ],
    ReqProps = [
        id='REQ-CHECKOUT-FREE-ORDER', title="Checkout requirement", status=open,
        created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
        source="test://kb.plt"
    ],
    Entries = [
        upsert(fact, FactProps, []),
        upsert(req, ReqProps, [rel(requires_rule, 'REQ-CHECKOUT-FREE-ORDER', 'FACT-RULE-FREE-ORDER', [])])
    ],
    checks:what_if_contradiction_witnesses(Entries, [Witness]),
    assertion(Witness.status == contradiction),
    checks:what_if_analysis(Entries, Analysis),
    assertion(Analysis.before == []),
    assertion(length(Analysis.introduced, 1)),
    assertion(Analysis.removed == []),
    assertion(Analysis.unchanged == []),
    assertion(\+ kb_entity('REQ-CHECKOUT-FREE-ORDER', _, _)),
    assertion(\+ kb_entity('FACT-RULE-FREE-ORDER', _, _)),
    check_domain_contradiction_witnesses(After),
    assertion(After == []),
    checks:what_if_contradiction_witnesses_json([], Json),
    assertion(Json == "[]").

:- end_tests(kb_truthful_consistency).

:- begin_tests(kb_scenario_feasibility).

feasibility_fixture(Expects) :-
    assert_fixture_entity(fact, 'FACT-QUOTA-SUBJECT', "Client call quota", active,
        [fact_kind=subject, subject_key="client.call_quota"]),
    assert_fixture_entity(fact, 'FACT-QUOTA-POSITIVE', "Remaining quota above zero", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=gt, value_type=int, value_int=0]),
    assert_fixture_entity(fact, 'FACT-QUOTA-ZERO', "Remaining quota is zero", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=eq, value_type=int, value_int=0]),
    assert_fixture_entity(req, 'REQ-QUOTA-CALL', "A client may call only with remaining quota", open, []),
    kb_assert_relationship(constrains, 'REQ-QUOTA-CALL', 'FACT-QUOTA-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-QUOTA-CALL', 'FACT-QUOTA-POSITIVE', []),
    assert_fixture_entity(scenario, 'SCEN-ZERO-QUOTA-CALL', "A zero-quota promo call succeeds", active,
        [expects=Expects]),
    kb_assert_relationship(assumes, 'SCEN-ZERO-QUOTA-CALL', 'FACT-QUOTA-ZERO', []).

test(success_scenario_assuming_a_forbidden_value_is_infeasible, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    check_scenario_feasibility([violation('scenario-feasibility', 'SCEN-ZERO-QUOTA-CALL', Description, _, _)]),
    assertion(sub_string(Description, _, _, _, "REQ-QUOTA-CALL")),
    assertion(sub_string(Description, _, _, _, "FACT-QUOTA-ZERO")).

test(rejection_scenario_is_not_checked, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(rejection),
    check_scenario_feasibility([]).

test(approved_exception_makes_the_scenario_feasible_without_editing_the_rule, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    assert_fixture_entity(req, 'REQ-QUOTA-PROMO-EXCEPTION', "Promo calls are exempt from the quota", open,
        [approved_by="Product owner", approval_ref="DEC-42"]),
    kb_assert_relationship(exempts, 'REQ-QUOTA-PROMO-EXCEPTION', 'REQ-QUOTA-CALL', []),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-PROMO-EXCEPTION', 'SCEN-ZERO-QUOTA-CALL', []),
    check_scenario_feasibility([]),
    % The exception covers only the scenario it specifies.
    assert_fixture_entity(scenario, 'SCEN-OTHER-ZERO-QUOTA', "Another zero-quota call succeeds", active,
        [expects=success]),
    kb_assert_relationship(assumes, 'SCEN-OTHER-ZERO-QUOTA', 'FACT-QUOTA-ZERO', []),
    check_scenario_feasibility([violation('scenario-feasibility', 'SCEN-OTHER-ZERO-QUOTA', _, _, _)]),
    assertion(kb:current_req('REQ-QUOTA-CALL')),
    assertion(checks:scenario_feasibility_outcome('SCEN-ZERO-QUOTA-CALL', feasible_by_exception)).

test(unapproved_exception_does_not_exempt, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    assert_fixture_entity(req, 'REQ-QUOTA-PROMO-EXCEPTION', "Promo calls are exempt from the quota", open, []),
    kb_assert_relationship(exempts, 'REQ-QUOTA-PROMO-EXCEPTION', 'REQ-QUOTA-CALL', []),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-PROMO-EXCEPTION', 'SCEN-ZERO-QUOTA-CALL', []),
    check_scenario_feasibility([violation('scenario-feasibility', 'SCEN-ZERO-QUOTA-CALL', Description, Suggestion, _)]),
    assertion(sub_string(Description, _, _, _, "REQ-QUOTA-PROMO-EXCEPTION")),
    assertion(sub_string(Description, _, _, _, "not approved")),
    assertion(sub_string(Suggestion, _, _, _, "approved_by")),
    assertion(checks:scenario_feasibility_outcome('SCEN-ZERO-QUOTA-CALL', infeasible(_))).

test(blank_approval_does_not_exempt, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    assert_fixture_entity(req, 'REQ-QUOTA-PROMO-EXCEPTION', "Promo calls are exempt from the quota", open,
        [approved_by="   "]),
    kb_assert_relationship(exempts, 'REQ-QUOTA-PROMO-EXCEPTION', 'REQ-QUOTA-CALL', []),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-PROMO-EXCEPTION', 'SCEN-ZERO-QUOTA-CALL', []),
    check_scenario_feasibility([violation('scenario-feasibility', 'SCEN-ZERO-QUOTA-CALL', _, _, _)]).

test(feasibility_outcomes_distinguish_unknown_from_feasible, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    assertion(checks:scenario_feasibility_outcome('SCEN-ZERO-QUOTA-CALL', infeasible(witness(['REQ-QUOTA-CALL'], ['FACT-QUOTA-ZERO'], ['FACT-QUOTA-POSITIVE'], _)))),
    % An infeasible scenario with an extra unmatched assumption stays infeasible.
    assert_fixture_entity(fact, 'FACT-QUOTA-TIER', "Tier is gold", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="tier",
         operator=eq, value_type=string, value_string="gold"]),
    kb_assert_relationship(assumes, 'SCEN-ZERO-QUOTA-CALL', 'FACT-QUOTA-TIER', []),
    assertion(\+ checks:scenario_feasibility_outcome('SCEN-ZERO-QUOTA-CALL', unknown(_))),
    assert_fixture_entity(scenario, 'SCEN-NO-ASSUMPTIONS', "A call succeeds", active, [expects=success]),
    assertion(checks:scenario_feasibility_outcome('SCEN-NO-ASSUMPTIONS', unknown(no_assumptions))),
    assert_fixture_entity(fact, 'FACT-QUOTA-REGION', "Region is EU", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="region",
         operator=eq, value_type=string, value_string="eu"]),
    assert_fixture_entity(scenario, 'SCEN-UNMATCHED', "An EU call succeeds", active, [expects=success]),
    kb_assert_relationship(assumes, 'SCEN-UNMATCHED', 'FACT-QUOTA-REGION', []),
    assertion(checks:scenario_feasibility_outcome('SCEN-UNMATCHED', unknown(unmatched_assumption(['FACT-QUOTA-REGION'])))),
    assert_fixture_entity(fact, 'FACT-QUOTA-FIVE', "Remaining quota is five", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=eq, value_type=int, value_int=5]),
    assert_fixture_entity(scenario, 'SCEN-FIVE', "A call with quota succeeds", active, [expects=success]),
    kb_assert_relationship(assumes, 'SCEN-FIVE', 'FACT-QUOTA-FIVE', []),
    assertion(checks:scenario_feasibility_outcome('SCEN-FIVE', feasible)),
    % Rejection scenarios have no success-feasibility outcome.
    assert_fixture_entity(scenario, 'SCEN-REJECTED', "A call is rejected", active, [expects=rejection]),
    assertion(\+ checks:scenario_feasibility_outcome('SCEN-REJECTED', _)),
    % Only unknown outcomes become advisory diagnostics; infeasible stays blocking.
    check_scenario_feasibility_unknown(Unknown),
    findall(Id, member(violation('scenario-feasibility-unknown', Id, _, _, _), Unknown), UnknownIds),
    assertion(UnknownIds == ['SCEN-NO-ASSUMPTIONS', 'SCEN-UNMATCHED']),
    check_scenario_feasibility(Blocking),
    findall(Id, member(violation(_, Id, _, _, _), Blocking), BlockingIds),
    assertion(BlockingIds == ['SCEN-ZERO-QUOTA-CALL']).

test(proof_ladder_reports_unknown_feasibility_as_a_non_blocking_advisory, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    assert_fixture_entity(scenario, 'SCEN-NO-ASSUMPTIONS', "A call succeeds", active, [expects=success]),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-CALL', 'SCEN-NO-ASSUMPTIONS', []),
    requirement_proof:scenario_stage('REQ-QUOTA-CALL', Stage, _),
    assertion(Stage.status == passed),
    Stage.unknownFeasibility = [Unknown],
    assertion(Unknown.scenario == 'SCEN-NO-ASSUMPTIONS'),
    assertion(Unknown.reason == no_assumptions),
    Stages = _{scenarios: Stage},
    assertion(requirement_proof:proof_gap_present(unknown_scenario_feasibility, Stages)),
    assertion(requirement_proof:proof_issue_advisory(unknown_scenario_feasibility, Stages)),
    assertion(\+ requirement_proof:proof_gap_present(infeasible_scenario, Stages)).

test(compatible_assumption_is_feasible, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    assert_fixture_entity(fact, 'FACT-QUOTA-FIVE', "Remaining quota is five", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=eq, value_type=int, value_int=5]),
    assert_fixture_entity(scenario, 'SCEN-FIVE-QUOTA-CALL', "A call with quota succeeds", active,
        [expects=success]),
    kb_assert_relationship(assumes, 'SCEN-FIVE-QUOTA-CALL', 'FACT-QUOTA-FIVE', []),
    check_scenario_feasibility(Violations),
    assertion(\+ memberchk(violation(_, 'SCEN-FIVE-QUOTA-CALL', _, _, _), Violations)).

test(proof_ladder_blocks_a_requirement_whose_scenario_is_infeasible, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-CALL', 'SCEN-ZERO-QUOTA-CALL', []),
    requirement_proof:scenario_stage('REQ-QUOTA-CALL', Stage, _),
    assertion(Stage.status == blocked),
    assertion(Stage.infeasibleScenarios == ['SCEN-ZERO-QUOTA-CALL']),
    assertion(requirement_proof:proof_gap_present(infeasible_scenario, _{scenarios: Stage})).

test(what_if_reports_introduced_removed_and_unchanged_infeasibility, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(success),
    % Current KB: SCEN-ZERO-QUOTA-CALL is infeasible.
    checks:what_if_analysis([], Baseline),
    assertion(Baseline.introduced == []),
    assertion(Baseline.removed == []),
    Baseline.unchanged = [Existing],
    assertion(Existing.kind == scenario_feasibility),
    assertion(Existing.scenario == 'SCEN-ZERO-QUOTA-CALL'),
    % A plan adding a second infeasible scenario introduces exactly one witness.
    ScenarioProps = [
        id='SCEN-ANOTHER-ZERO', title="Another zero-quota call", status=active,
        created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
        source="test://kb.plt", expects=success
    ],
    Add = [upsert(scenario, ScenarioProps, [rel(assumes, 'SCEN-ANOTHER-ZERO', 'FACT-QUOTA-ZERO', [])])],
    checks:what_if_analysis(Add, Added),
    Added.introduced = [Introduced],
    assertion(Introduced.scenario == 'SCEN-ANOTHER-ZERO'),
    assertion(Introduced.status == infeasible),
    assertion(length(Added.unchanged, 1)),
    assertion(\+ kb_entity('SCEN-ANOTHER-ZERO', _, _)),
    % A plan that flips the scenario to rejection removes the witness.
    Flip = [upsert(scenario, [
        id='SCEN-ZERO-QUOTA-CALL', title="A zero-quota promo call is rejected", status=active,
        created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
        source="test://kb.plt", expects=rejection], [])],
    checks:what_if_analysis(Flip, Flipped),
    assertion(Flipped.introduced == []),
    Flipped.removed = [Removed],
    assertion(Removed.scenario == 'SCEN-ZERO-QUOTA-CALL'),
    assertion(scenario_expects_now('SCEN-ZERO-QUOTA-CALL', success)).

% A property_value fact on client.call_quota.remaining.
quota_fact(Id, Op, Type, Value) :-
    quota_fact(Id, Op, Type, Value, []).

quota_fact(Id, Op, Type, Value, Extra) :-
    value_key(Type, ValueKey),
    append([fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
            operator=Op, value_type=Type, ValueKey=Value], Extra, Props),
    assert_fixture_entity(fact, Id, "Quota constraint", active, Props).

value_key(int, value_int).
value_key(number, value_number).
value_key(string, value_string).

% A current requirement constraining client.call_quota through FactIds.
quota_requirement(ReqId, FactIds) :-
    (   kb_entity('FACT-QUOTA-SUBJECT', fact, _)
    ->  true
    ;   assert_fixture_entity(fact, 'FACT-QUOTA-SUBJECT', "Client call quota", active,
            [fact_kind=subject, subject_key="client.call_quota"])
    ),
    assert_fixture_entity(req, ReqId, "Quota requirement", open, []),
    kb_assert_relationship(constrains, ReqId, 'FACT-QUOTA-SUBJECT', []),
    forall(member(FactId, FactIds), kb_assert_relationship(requires_property, ReqId, FactId, [])).

success_scenario_assuming(ScenarioId, FactIds) :-
    assert_fixture_entity(scenario, ScenarioId, "A quota call succeeds", active, [expects=success]),
    forall(member(FactId, FactIds), kb_assert_relationship(assumes, ScenarioId, FactId, [])).

test(assumptions_that_are_compatible_alone_can_be_jointly_infeasible, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % q =< 5 is required; q >= 5 and q != 5 each fit it, but together they
    % leave no value.
    quota_fact('FACT-Q-AT-MOST-5', lte, int, 5),
    quota_requirement('REQ-Q-AT-MOST-5', ['FACT-Q-AT-MOST-5']),
    quota_fact('FACT-Q-AT-LEAST-5', gte, int, 5),
    quota_fact('FACT-Q-NOT-5', neq, int, 5),
    success_scenario_assuming('SCEN-Q-JOINT', ['FACT-Q-AT-LEAST-5', 'FACT-Q-NOT-5']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-JOINT',
        infeasible(witness(['REQ-Q-AT-MOST-5'], ['FACT-Q-AT-LEAST-5', 'FACT-Q-NOT-5'], ['FACT-Q-AT-MOST-5'], _)))),
    check_scenario_feasibility([violation('scenario-feasibility', 'SCEN-Q-JOINT', Description, _, _)]),
    assertion(sub_string(Description, _, _, _, "FACT-Q-AT-LEAST-5, FACT-Q-NOT-5")),
    assertion(sub_string(Description, _, _, _, "REQ-Q-AT-MOST-5")),
    check_scenario_feasibility_unknown(Unknown),
    assertion(Unknown == []),
    % The proof ladder and what-if analysis read the same witness.
    kb_assert_relationship(specified_by, 'REQ-Q-AT-MOST-5', 'SCEN-Q-JOINT', []),
    requirement_proof:scenario_stage('REQ-Q-AT-MOST-5', Stage, _),
    assertion(Stage.status == blocked),
    assertion(Stage.infeasibleScenarios == ['SCEN-Q-JOINT']),
    checks:what_if_analysis([], Analysis),
    Analysis.unchanged = [Witness],
    assertion(Witness.assumedFacts == ['FACT-Q-AT-LEAST-5', 'FACT-Q-NOT-5']),
    assertion(Witness.requirements == ['REQ-Q-AT-MOST-5']).

test(joint_infeasibility_uses_integer_semantics_only_when_every_side_is_int, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Only 5 lies in (4, 5] for an int, and it is excluded; 4.5 fits a number.
    quota_fact('FACT-Q-AT-MOST-5', lte, int, 5),
    quota_requirement('REQ-Q-AT-MOST-5', ['FACT-Q-AT-MOST-5']),
    quota_fact('FACT-Q-ABOVE-4', gt, int, 4),
    quota_fact('FACT-Q-NOT-5', neq, int, 5),
    success_scenario_assuming('SCEN-Q-INT', ['FACT-Q-ABOVE-4', 'FACT-Q-NOT-5']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-INT', infeasible(_))),
    quota_fact('FACT-Q-ABOVE-4-REAL', gt, number, 4),
    success_scenario_assuming('SCEN-Q-REAL', ['FACT-Q-ABOVE-4-REAL', 'FACT-Q-NOT-5']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-REAL', feasible)).

test(an_approved_exception_also_lifts_a_joint_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    quota_fact('FACT-Q-AT-MOST-5', lte, int, 5),
    quota_requirement('REQ-Q-AT-MOST-5', ['FACT-Q-AT-MOST-5']),
    quota_fact('FACT-Q-AT-LEAST-5', gte, int, 5),
    quota_fact('FACT-Q-NOT-5', neq, int, 5),
    success_scenario_assuming('SCEN-Q-JOINT', ['FACT-Q-AT-LEAST-5', 'FACT-Q-NOT-5']),
    assert_fixture_entity(req, 'REQ-Q-EXCEPTION', "Bulk calls may exceed five", open,
        [approved_by="Product owner"]),
    kb_assert_relationship(exempts, 'REQ-Q-EXCEPTION', 'REQ-Q-AT-MOST-5', []),
    kb_assert_relationship(specified_by, 'REQ-Q-EXCEPTION', 'SCEN-Q-JOINT', []),
    check_scenario_feasibility([]),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-JOINT', feasible_by_exception)).

test(contradictory_assumptions_are_an_advisory_unknown, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    quota_fact('FACT-Q-POSITIVE', gt, int, 0),
    quota_requirement('REQ-Q-POSITIVE', ['FACT-Q-POSITIVE']),
    quota_fact('FACT-Q-ONE', eq, int, 1),
    quota_fact('FACT-Q-TWO', eq, int, 2),
    success_scenario_assuming('SCEN-Q-BOTH', ['FACT-Q-ONE', 'FACT-Q-TWO']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-BOTH',
        unknown(contradictory_assumptions(['FACT-Q-ONE', 'FACT-Q-TWO'])))),
    check_scenario_feasibility([]),
    check_scenario_feasibility_unknown([violation('scenario-feasibility-unknown', 'SCEN-Q-BOTH', Description, _, _)]),
    assertion(sub_string(Description, _, _, _, "cannot hold together")),
    kb_assert_relationship(specified_by, 'REQ-Q-POSITIVE', 'SCEN-Q-BOTH', []),
    requirement_proof:scenario_stage('REQ-Q-POSITIVE', Stage, _),
    assertion(Stage.status == passed),
    Stage.unknownFeasibility = [Unknown],
    assertion(Unknown.scenario == 'SCEN-Q-BOTH'),
    assertion(Unknown.reason == contradictory_assumptions).

test(incomparable_assumptions_are_unknown_not_feasible, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    quota_fact('FACT-Q-POSITIVE', gt, int, 0),
    quota_requirement('REQ-Q-POSITIVE', ['FACT-Q-POSITIVE']),
    % A string value cannot be compared with an int constraint.
    quota_fact('FACT-Q-TEXT', eq, string, "plenty"),
    success_scenario_assuming('SCEN-Q-TEXT', ['FACT-Q-TEXT']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-TEXT', unknown(incomparable_assumption(['FACT-Q-TEXT'])))),
    % Neither can a quantity in an unrelated unit.
    quota_fact('FACT-Q-BYTES', eq, int, 3, [unit="B"]),
    quota_fact('FACT-Q-SECONDS', gt, int, 0, [unit="s"]),
    quota_requirement('REQ-Q-SECONDS', ['FACT-Q-SECONDS']),
    success_scenario_assuming('SCEN-Q-BYTES', ['FACT-Q-BYTES']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-BYTES', unknown(incomparable_assumption(['FACT-Q-BYTES'])))),
    check_scenario_feasibility_unknown(Unknown),
    findall(Id, member(violation(_, Id, _, _, _), Unknown), Ids),
    assertion(Ids == ['SCEN-Q-BYTES', 'SCEN-Q-TEXT']),
    member(violation(_, 'SCEN-Q-TEXT', Description, _, _), Unknown),
    assertion(sub_string(Description, _, _, _, "cannot be compared")).

test(convertible_units_are_compared_canonically, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    quota_fact('FACT-Q-WITHIN-5S', lte, int, 5, [unit="s"]),
    quota_requirement('REQ-Q-WITHIN-5S', ['FACT-Q-WITHIN-5S']),
    quota_fact('FACT-Q-6000MS', eq, int, 6000, [unit="ms"]),
    quota_fact('FACT-Q-4000MS', eq, int, 4000, [unit="ms"]),
    success_scenario_assuming('SCEN-Q-SLOW', ['FACT-Q-6000MS']),
    success_scenario_assuming('SCEN-Q-FAST', ['FACT-Q-4000MS']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-SLOW',
        infeasible(witness(['REQ-Q-WITHIN-5S'], ['FACT-Q-6000MS'], ['FACT-Q-WITHIN-5S'], _)))),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-FAST', feasible)).

test(feasible_requires_the_whole_conjunction_to_be_satisfiable, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    quota_fact('FACT-Q-AT-MOST-5', lte, int, 5),
    quota_requirement('REQ-Q-AT-MOST-5', ['FACT-Q-AT-MOST-5']),
    quota_fact('FACT-Q-AT-LEAST-1', gte, int, 1),
    quota_fact('FACT-Q-AT-MOST-3', lte, int, 3),
    success_scenario_assuming('SCEN-Q-RANGE', ['FACT-Q-AT-LEAST-1', 'FACT-Q-AT-MOST-3']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-RANGE', feasible)),
    % Requirements that admit no common value leave the scenario undecided
    % rather than blaming it (the contradiction checks report them).
    quota_fact('FACT-Q-ABOVE-9', gt, int, 9),
    quota_requirement('REQ-Q-ABOVE-9', ['FACT-Q-ABOVE-9']),
    quota_fact('FACT-Q-NOT-0', neq, int, 0),
    success_scenario_assuming('SCEN-Q-NOT-0', ['FACT-Q-NOT-0']),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-NOT-0',
        unknown(conflicting_requirements(['REQ-Q-ABOVE-9', 'REQ-Q-AT-MOST-5'])))).

% --- Rule lane, validity windows and clause-level exceptions ---------------

% Subject.property read: Namespace:Name(C, Var).
property_read_atom(Namespace, Name, Var, Type,
    _{kind:atom, namespace:Namespace, name:Name,
      args:[_{kind:var, name:'C', type:cart}, _{kind:var, name:Var, type:Type}]}).

number_compare(Op, Var, Type, Value,
    _{kind:compare, operator:Op, left:_{kind:var, name:Var, type:Type}, right:_{kind:number, value:Value}}).

checkout_rule_dict(Kind, Modality, Body, Exceptions, Variables, Extra, Dict) :-
    findall(_{name:Name, type:Type}, member(Name-Type, ['C'-cart|Variables]), VariableDicts),
    Dict0 = _{version:'kibi.logic.v1', kind:Kind, modality:Modality,
              head:_{kind:atom, name:checkout, args:[_{kind:var, name:'C', type:cart}]},
              body:Body, exceptions:Exceptions, variables:VariableDicts},
    put_dict(Extra, Dict0, Dict).

% "Checkout may happen only when <Namespace>.<Name> is positive", authored as
% forbid checkout unless the value is above zero.
only_when_positive_rule(Namespace, Name, Extra, Dict) :-
    property_read_atom(Namespace, Name, 'T', money, Read),
    number_compare(gt, 'T', money, 0, Positive),
    checkout_rule_dict(rule, forbid, Read, [Positive], ['T'-money], Extra, Dict).

% A current requirement grounded by typed rules, one claim per rule.
rule_requirement(ReqId, Rules) :-
    findall(ClaimKey, member(rule(_, ClaimKey, _), Rules), ClaimKeys),
    assert_fixture_entity(req, ReqId, "Checkout requirement", open, [logic_claims=ClaimKeys]),
    forall(member(rule(FactId, ClaimKey, Dict), Rules),
        (   atom_json_dict(JsonAtom, Dict, []),
            atom_string(JsonAtom, Json),
            atom_string(FactId, SemanticKey),
            assert_fixture_entity(fact, FactId, "Checkout rule", active, [
                fact_kind=rule, rule_ir=Json,
                rule_hash="dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
                rule_schema_id="FACT-RULE-SCHEMA-TEST", rule_name="checkout_rule",
                semantic_key=SemanticKey, claim_key=ClaimKey,
                claim_text="Checkout clause", claim_span_start=0, claim_span_end=20
            ]),
            kb_assert_relationship(requires_rule, ReqId, FactId, [])
        )).

% A property_value fact on Subject.Property.
property_fact(Id, Subject, Property, Op, Type, Value, Extra) :-
    value_key(Type, ValueKey),
    append([fact_kind=property_value, subject_key=Subject, property_key=Property,
            operator=Op, value_type=Type, ValueKey=Value], Extra, Props),
    assert_fixture_entity(fact, Id, "Cart value", active, Props).

% A success scenario that specifies ReqId (so it performs ReqId's action).
checkout_scenario(ScenarioId, FactIds, ReqId) :-
    success_scenario_assuming(ScenarioId, FactIds),
    kb_assert_relationship(specified_by, ReqId, ScenarioId, []).

approved_exception(ExceptionId, BaseId, ScenarioId, Extra) :-
    assert_fixture_entity(req, ExceptionId, "Free promo checkout", open,
        [approved_by="Product owner"|Extra]),
    kb_assert_relationship(exempts, ExceptionId, BaseId, []),
    kb_assert_relationship(specified_by, ExceptionId, ScenarioId, []).

outcome_name(Outcome, Name) :-
    (   compound(Outcome) -> functor(Outcome, Name, _) ; Name = Outcome ).

test(an_only_when_rule_blocks_a_success_scenario_whose_assumptions_violate_it, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    only_when_positive_rule(cart, total, _{}, Rule),
    rule_requirement('REQ-CHECKOUT-POSITIVE', [rule('FACT-RULE-CHECKOUT-POSITIVE', "CLAIM-AAAAAAAAAAAAAAAA", Rule)]),
    property_fact('FACT-CART-ZERO', "cart", "total", eq, int, 0, []),
    property_fact('FACT-CART-FIVE', "cart", "total", eq, int, 5, []),
    checkout_scenario('SCEN-CHECKOUT-ZERO', ['FACT-CART-ZERO'], 'REQ-CHECKOUT-POSITIVE'),
    checkout_scenario('SCEN-CHECKOUT-FIVE', ['FACT-CART-FIVE'], 'REQ-CHECKOUT-POSITIVE'),
    assertion(checks:scenario_feasibility_outcome('SCEN-CHECKOUT-ZERO',
        infeasible(witness(['REQ-CHECKOUT-POSITIVE'], ['FACT-CART-ZERO'], ['FACT-RULE-CHECKOUT-POSITIVE'], _)))),
    assertion(checks:scenario_feasibility_outcome('SCEN-CHECKOUT-FIVE', feasible)),
    check_scenario_feasibility([violation('scenario-feasibility', 'SCEN-CHECKOUT-ZERO', Description, _, _)]),
    assertion(sub_string(Description, _, _, _, "rule forbids checkout unless gt 0")),
    % The blocking rule, the proof ladder and what-if analysis read one verdict.
    requirement_proof:scenario_stage('REQ-CHECKOUT-POSITIVE', Stage, _),
    assertion(Stage.status == blocked),
    assertion(Stage.infeasibleScenarios == ['SCEN-CHECKOUT-ZERO']),
    checks:what_if_analysis([], Analysis),
    Analysis.unchanged = [Witness],
    assertion(Witness.scenario == 'SCEN-CHECKOUT-ZERO'),
    assertion(Witness.requirementFacts == ['FACT-RULE-CHECKOUT-POSITIVE']),
    % The rule restricts checkout: a scenario not shown to perform it is not
    % governed, so its assumption stays unmatched rather than blocked.
    success_scenario_assuming('SCEN-UNLINKED-ZERO', ['FACT-CART-ZERO']),
    assertion(checks:scenario_feasibility_outcome('SCEN-UNLINKED-ZERO', unknown(unmatched_assumption(['FACT-CART-ZERO'])))),
    % Assuming the action is enough to be governed.
    assert_fixture_entity(fact, 'FACT-CHECKOUT-CART-1', "Cart 1 checks out", active,
        [fact_kind=predicate, predicate_name="checkout", predicate_args=["cart_1"], polarity=assert,
         canonical_key="checkout.cart:cart_1.assert"]),
    success_scenario_assuming('SCEN-ACTION-ZERO', ['FACT-CART-ZERO', 'FACT-CHECKOUT-CART-1']),
    assertion(checks:scenario_feasibility_outcome('SCEN-ACTION-ZERO',
        infeasible(witness(['REQ-CHECKOUT-POSITIVE'], ['FACT-CART-ZERO'], ['FACT-RULE-CHECKOUT-POSITIVE'], _)))).

test(rule_and_property_lanes_give_the_same_feasibility_answers, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % The same requirement three ways: forbid-unless rule (cart), permit-only-
    % when constraint rule (basket) and typed property value (order).
    only_when_positive_rule(cart, total, _{}, ForbidUnless),
    rule_requirement('REQ-CART-POSITIVE', [rule('FACT-RULE-CART-POSITIVE', "CLAIM-BBBBBBBBBBBBBBBB", ForbidUnless)]),
    property_read_atom(basket, total, 'T', money, BasketRead),
    number_compare(gt, 'T', money, 0, BasketPositive),
    checkout_rule_dict(constraint, permit, _{kind:all, items:[BasketRead, BasketPositive]}, [], ['T'-money], _{}, OnlyWhen),
    rule_requirement('REQ-BASKET-POSITIVE', [rule('FACT-RULE-BASKET-POSITIVE', "CLAIM-CCCCCCCCCCCCCCCC", OnlyWhen)]),
    assert_fixture_entity(fact, 'FACT-ORDER-SUBJECT', "Order", active, [fact_kind=subject, subject_key="order"]),
    property_fact('FACT-ORDER-POSITIVE', "order", "total", gt, number, 0, []),
    assert_fixture_entity(req, 'REQ-ORDER-POSITIVE', "Order total positive", open, []),
    kb_assert_relationship(constrains, 'REQ-ORDER-POSITIVE', 'FACT-ORDER-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-ORDER-POSITIVE', 'FACT-ORDER-POSITIVE', []),
    Sets = [[eq-0], [eq-5], [lte-0], [gte-0, neq-0], [eq-(-1)], [gte-0, lt-1]],
    forall(member(Subject-ReqId, ["cart"-'REQ-CART-POSITIVE', "basket"-'REQ-BASKET-POSITIVE', "order"-'REQ-ORDER-POSITIVE']),
        forall(nth1(Index, Sets, Set),
            (   findall(FactId,
                    (   nth1(Position, Set, Op-Value),
                        format(atom(FactId), 'FACT-~w-~w-~w', [Subject, Index, Position]),
                        property_fact(FactId, Subject, "total", Op, number, Value, [])
                    ),
                    FactIds),
                format(atom(ScenarioId), 'SCEN-~w-~w', [Subject, Index]),
                checkout_scenario(ScenarioId, FactIds, ReqId)
            ))),
    findall(Subject-Names,
        (   member(Subject, ["cart", "basket", "order"]),
            findall(Name,
                (   nth1(Index, Sets, _),
                    format(atom(ScenarioId), 'SCEN-~w-~w', [Subject, Index]),
                    checks:scenario_feasibility_outcome(ScenarioId, Outcome),
                    outcome_name(Outcome, Name)
                ),
                Names)
        ),
        Lanes),
    Expected = [infeasible, feasible, infeasible, feasible, infeasible, feasible],
    assertion(Lanes == ["cart"-Expected, "basket"-Expected, "order"-Expected]).

test(a_rule_with_several_conditions_is_decided_by_entailment_and_refutation, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % forbid checkout(C) :- cart:total(C, T), cart:region(C, R), T =< 0, R = eu.
    property_read_atom(cart, total, 'T', money, TotalRead),
    property_read_atom(cart, region, 'R', region, RegionRead),
    number_compare(lte, 'T', money, 0, NonPositive),
    InEu = _{kind:compare, operator:eq, left:_{kind:var, name:'R', type:region}, right:_{kind:const, value:eu, type:string}},
    checkout_rule_dict(rule, forbid, _{kind:all, items:[TotalRead, RegionRead, NonPositive, InEu]}, [],
        ['T'-money, 'R'-region], _{}, Rule),
    rule_requirement('REQ-EU-POSITIVE', [rule('FACT-RULE-EU-POSITIVE', "CLAIM-DDDDDDDDDDDDDDDD", Rule)]),
    property_fact('FACT-CART-ZERO', "cart", "total", eq, int, 0, []),
    property_fact('FACT-CART-FIVE', "cart", "total", eq, int, 5, []),
    property_fact('FACT-CART-EU', "cart", "region", eq, string, "eu", []),
    property_fact('FACT-CART-US', "cart", "region", eq, string, "us", []),
    checkout_scenario('SCEN-EU-ZERO', ['FACT-CART-ZERO', 'FACT-CART-EU'], 'REQ-EU-POSITIVE'),
    checkout_scenario('SCEN-US-ZERO', ['FACT-CART-ZERO', 'FACT-CART-US'], 'REQ-EU-POSITIVE'),
    checkout_scenario('SCEN-ZERO-ONLY', ['FACT-CART-ZERO'], 'REQ-EU-POSITIVE'),
    checkout_scenario('SCEN-FIVE-ONLY', ['FACT-CART-FIVE'], 'REQ-EU-POSITIVE'),
    assertion(checks:scenario_feasibility_outcome('SCEN-EU-ZERO',
        infeasible(witness(['REQ-EU-POSITIVE'], ['FACT-CART-EU', 'FACT-CART-ZERO'], ['FACT-RULE-EU-POSITIVE'], _)))),
    assertion(checks:scenario_feasibility_outcome('SCEN-US-ZERO', feasible)),
    assertion(checks:scenario_feasibility_outcome('SCEN-FIVE-ONLY', feasible)),
    % The region is unspecified: neither entailed nor refuted, so unknown.
    assertion(checks:scenario_feasibility_outcome('SCEN-ZERO-ONLY', unknown(undecided_rule(['FACT-RULE-EU-POSITIVE'])))),
    check_scenario_feasibility_unknown([violation('scenario-feasibility-unknown', 'SCEN-ZERO-ONLY', Description, _, _)]),
    assertion(sub_string(Description, _, _, _, "neither satisfy nor refute")),
    requirement_proof:scenario_stage('REQ-EU-POSITIVE', Stage, _),
    assertion(Stage.status == blocked),
    Stage.unknownFeasibility = [Unknown],
    assertion(Unknown.scenario == 'SCEN-ZERO-ONLY'),
    assertion(Unknown.reason == undecided_rule).

test(an_approved_exception_waives_a_rule_only_for_its_scenario, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    only_when_positive_rule(cart, total, _{}, Rule),
    rule_requirement('REQ-CHECKOUT-POSITIVE', [rule('FACT-RULE-CHECKOUT-POSITIVE', "CLAIM-AAAAAAAAAAAAAAAA", Rule)]),
    property_fact('FACT-CART-ZERO', "cart", "total", eq, int, 0, []),
    % The promo scenario specifies only the exception; that is enough to
    % perform the exempted requirement's action.
    success_scenario_assuming('SCEN-FREE-PROMO', ['FACT-CART-ZERO']),
    approved_exception('REQ-FREE-PROMO', 'REQ-CHECKOUT-POSITIVE', 'SCEN-FREE-PROMO', []),
    checkout_scenario('SCEN-OTHER-ZERO', ['FACT-CART-ZERO'], 'REQ-CHECKOUT-POSITIVE'),
    assertion(checks:scenario_feasibility_outcome('SCEN-FREE-PROMO', feasible_by_exception)),
    assertion(checks:scenario_feasibility_outcome('SCEN-OTHER-ZERO', infeasible(_))),
    check_scenario_feasibility(Violations),
    findall(Id, member(violation(_, Id, _, _, _), Violations), Ids),
    assertion(Ids == ['SCEN-OTHER-ZERO']).

test(an_exception_to_one_clause_does_not_waive_another, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    only_when_positive_rule(cart, total, _{}, TotalRule),
    only_when_positive_rule(cart, items, _{}, ItemsRule),
    rule_requirement('REQ-CHECKOUT-PAYABLE', [
        rule('FACT-RULE-POSITIVE-TOTAL', "CLAIM-AAAAAAAAAAAAAAAA", TotalRule),
        rule('FACT-RULE-HAS-ITEMS', "CLAIM-EEEEEEEEEEEEEEEE", ItemsRule)
    ]),
    property_fact('FACT-CART-ZERO', "cart", "total", eq, int, 0, []),
    property_fact('FACT-CART-NO-ITEMS', "cart", "items", eq, int, 0, []),
    property_fact('FACT-CART-TWO-ITEMS', "cart", "items", eq, int, 2, []),
    success_scenario_assuming('SCEN-PROMO-EMPTY', ['FACT-CART-ZERO', 'FACT-CART-NO-ITEMS']),
    approved_exception('REQ-FREE-PROMO', 'REQ-CHECKOUT-PAYABLE', 'SCEN-PROMO-EMPTY',
        [exempts_claims=["CLAIM-AAAAAAAAAAAAAAAA"]]),
    success_scenario_assuming('SCEN-PROMO-TWO-ITEMS', ['FACT-CART-ZERO', 'FACT-CART-TWO-ITEMS']),
    kb_assert_relationship(specified_by, 'REQ-FREE-PROMO', 'SCEN-PROMO-TWO-ITEMS', []),
    % The waived total clause no longer blocks; the items clause still does.
    assertion(checks:scenario_feasibility_outcome('SCEN-PROMO-EMPTY',
        infeasible(witness(['REQ-CHECKOUT-PAYABLE'], ['FACT-CART-NO-ITEMS'], ['FACT-RULE-HAS-ITEMS'], _)))),
    assertion(checks:scenario_feasibility_outcome('SCEN-PROMO-TWO-ITEMS', feasible_by_exception)),
    check_scenario_feasibility([violation('scenario-feasibility', 'SCEN-PROMO-EMPTY', Description, Suggestion, _)]),
    assertion(sub_string(Description, _, _, _, "waives only the claims listed in its exempts_claims")),
    assertion(sub_string(Suggestion, _, _, _, "exempts_claims on REQ-FREE-PROMO")),
    check_exception_claim_keys(KeyViolations),
    assertion(KeyViolations == []).

test(exempts_claims_must_name_claims_of_an_exempted_requirement, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    only_when_positive_rule(cart, total, _{}, Rule),
    rule_requirement('REQ-CHECKOUT-POSITIVE', [rule('FACT-RULE-CHECKOUT-POSITIVE', "CLAIM-AAAAAAAAAAAAAAAA", Rule)]),
    success_scenario_assuming('SCEN-FREE-PROMO', []),
    approved_exception('REQ-TYPO-EXCEPTION', 'REQ-CHECKOUT-POSITIVE', 'SCEN-FREE-PROMO',
        [exempts_claims=["CLAIM-AAAAAAAAAAAAAAAA", "CLAIM-0000000000000000"]]),
    assert_fixture_entity(req, 'REQ-ORPHAN-EXCEPTION', "Exception without a base", open,
        [approved_by="Product owner", exempts_claims=["CLAIM-AAAAAAAAAAAAAAAA"]]),
    check_exception_claim_keys(Violations),
    findall(Id-Description, member(violation('exception-claim-keys', Id, Description, _, _), Violations), Found),
    assertion(length(Found, 2)),
    memberchk('REQ-TYPO-EXCEPTION'-TypoDescription, Found),
    assertion(sub_string(TypoDescription, _, _, _, "CLAIM-0000000000000000")),
    assertion(\+ sub_string(TypoDescription, _, _, _, "CLAIM-AAAAAAAAAAAAAAAA")),
    memberchk('REQ-ORPHAN-EXCEPTION'-OrphanDescription, Found),
    assertion(sub_string(OrphanDescription, _, _, _, "exempts no requirement")),
    check_all(All),
    assertion(All.exception_claim_keys == Violations).

test(validity_windows_decide_whether_a_constraint_applies, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    quota_fact('FACT-Q-POSITIVE-2026', gt, int, 0,
        [valid_from="2026-01-01T00:00:00Z", valid_to="2026-12-31T00:00:00Z"]),
    quota_requirement('REQ-Q-POSITIVE-2026', ['FACT-Q-POSITIVE-2026']),
    quota_fact('FACT-Q-ZERO', eq, int, 0),
    quota_fact('FACT-Q-FIVE', eq, int, 5),
    quota_fact('FACT-Q-ZERO-2025', eq, int, 0,
        [valid_from="2025-03-01T00:00:00Z", valid_to="2025-03-02T00:00:00Z"]),
    quota_fact('FACT-Q-ZERO-MARCH', eq, int, 0,
        [valid_from="2026-03-01T00:00:00Z", valid_to="2026-03-02T00:00:00Z"]),
    quota_fact('FACT-Q-ZERO-NEW-YEAR', eq, int, 0,
        [valid_from="2025-12-31T00:00:00Z", valid_to="2026-01-02T00:00:00Z"]),
    success_scenario_assuming('SCEN-Q-UNTIMED', ['FACT-Q-ZERO']),
    success_scenario_assuming('SCEN-Q-UNTIMED-FIVE', ['FACT-Q-FIVE']),
    success_scenario_assuming('SCEN-Q-2025', ['FACT-Q-ZERO-2025']),
    success_scenario_assuming('SCEN-Q-MARCH', ['FACT-Q-ZERO-MARCH']),
    success_scenario_assuming('SCEN-Q-NEW-YEAR', ['FACT-Q-ZERO-NEW-YEAR']),
    % No scenario time: a bounded constraint may or may not apply.
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-UNTIMED', unknown(undetermined_validity(['FACT-Q-POSITIVE-2026'])))),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-UNTIMED-FIVE', feasible)),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-2025', not_applicable(outside_validity(['FACT-Q-ZERO-2025'])))),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-MARCH',
        infeasible(witness(['REQ-Q-POSITIVE-2026'], ['FACT-Q-ZERO-MARCH'], ['FACT-Q-POSITIVE-2026'], _)))),
    assertion(checks:scenario_feasibility_outcome('SCEN-Q-NEW-YEAR', unknown(undetermined_validity(['FACT-Q-POSITIVE-2026'])))),
    check_scenario_feasibility(Blocking),
    findall(Id, member(violation(_, Id, _, _, _), Blocking), BlockingIds),
    assertion(BlockingIds == ['SCEN-Q-MARCH']),
    check_scenario_feasibility_unknown(Unknown),
    findall(Id, member(violation(_, Id, _, _, _), Unknown), UnknownIds),
    assertion(UnknownIds == ['SCEN-Q-NEW-YEAR', 'SCEN-Q-UNTIMED']),
    member(violation(_, 'SCEN-Q-UNTIMED', Description, _, _), Unknown),
    assertion(sub_string(Description, _, _, _, "validity window")),
    kb_assert_relationship(specified_by, 'REQ-Q-POSITIVE-2026', 'SCEN-Q-UNTIMED', []),
    requirement_proof:scenario_stage('REQ-Q-POSITIVE-2026', Stage, _),
    Stage.unknownFeasibility = [UnknownStage],
    assertion(UnknownStage.reason == undetermined_validity),
    % A rule's own validity window is read the same way.
    only_when_positive_rule(cart, total, _{validFrom:'2026-01-01T00:00:00Z', validTo:'2026-12-31T00:00:00Z'}, Rule),
    rule_requirement('REQ-CHECKOUT-2026', [rule('FACT-RULE-CHECKOUT-2026', "CLAIM-FFFFFFFFFFFFFFFF", Rule)]),
    property_fact('FACT-CART-ZERO', "cart", "total", eq, int, 0, []),
    checkout_scenario('SCEN-CHECKOUT-UNTIMED', ['FACT-CART-ZERO'], 'REQ-CHECKOUT-2026'),
    assertion(checks:scenario_feasibility_outcome('SCEN-CHECKOUT-UNTIMED', unknown(undetermined_validity(['FACT-RULE-CHECKOUT-2026'])))).

test(a_scoped_requirement_does_not_apply_to_a_disjoint_scope, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    only_when_positive_rule(cart, total, _{scope:_{name:eu}}, Rule),
    rule_requirement('REQ-EU-CHECKOUT-POSITIVE', [rule('FACT-RULE-EU-CHECKOUT', "CLAIM-AAAAAAAAAAAAAAAA", Rule)]),
    property_fact('FACT-CART-ZERO-US', "cart", "total", eq, int, 0, [scope="us"]),
    property_fact('FACT-CART-ZERO-EU', "cart", "total", eq, int, 0, [scope="eu"]),
    property_fact('FACT-CART-ZERO', "cart", "total", eq, int, 0, []),
    checkout_scenario('SCEN-US-ZERO', ['FACT-CART-ZERO-US'], 'REQ-EU-CHECKOUT-POSITIVE'),
    checkout_scenario('SCEN-EU-ZERO', ['FACT-CART-ZERO-EU'], 'REQ-EU-CHECKOUT-POSITIVE'),
    checkout_scenario('SCEN-ANY-ZERO', ['FACT-CART-ZERO'], 'REQ-EU-CHECKOUT-POSITIVE'),
    assertion(checks:scenario_feasibility_outcome('SCEN-US-ZERO', not_applicable(disjoint_scope(['FACT-CART-ZERO-US'])))),
    assertion(checks:scenario_feasibility_outcome('SCEN-EU-ZERO', infeasible(_))),
    % An unscoped assumption holds in every scope, the EU included.
    assertion(checks:scenario_feasibility_outcome('SCEN-ANY-ZERO', infeasible(_))),
    check_scenario_feasibility_unknown(Unknown),
    assertion(Unknown == []).

test(numeric_looking_strings_in_numeric_comparisons_are_flagged_not_coerced, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    property_fact('FACT-TOTAL-TEXT-ABOVE', "cart", "total", gt, string, "5", []),
    property_fact('FACT-TOTAL-INT', "cart", "total", lte, int, 100, []),
    property_fact('FACT-TOTAL-TEXT-EQ', "cart", "total", eq, string, "2.50", []),
    property_fact('FACT-CODE-TEXT', "cart", "postal_code", eq, string, "02134", []),
    property_fact('FACT-TIER-TEXT', "cart", "tier", gt, string, "gold", []),
    property_fact('FACT-SCI-TEXT', "cart", "weight", lt, string, "1e3", []),
    check_numeric_string_values(Violations),
    findall(Id, member(violation('numeric-string-value', Id, _, _, _), Violations), Ids),
    assertion(Ids == ['FACT-TOTAL-TEXT-ABOVE', 'FACT-TOTAL-TEXT-EQ']),
    member(violation(_, 'FACT-TOTAL-TEXT-ABOVE', AboveDescription, AboveSuggestion, _), Violations),
    assertion(sub_string(AboveDescription, _, _, _, "operator gt")),
    assertion(sub_string(AboveSuggestion, _, _, _, "value_type: int and value_int: 5")),
    member(violation(_, 'FACT-TOTAL-TEXT-EQ', EqDescription, EqSuggestion, _), Violations),
    assertion(sub_string(EqDescription, _, _, _, "FACT-TOTAL-INT")),
    assertion(sub_string(EqSuggestion, _, _, _, "value_type: number and value_number: 2.5")),
    % The value is reported, never converted: the string stays incomparable.
    assertion(kb:fact_property_tuple('FACT-TOTAL-TEXT-ABOVE', _, _, _, string, "5", _, _, _)).

happy_path_fixture :-
    feasibility_fixture(success),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-CALL', 'SCEN-ZERO-QUOTA-CALL', []).

negative_stage(ReqId, Stage) :-
    requirement_proof:scenario_stage(ReqId, ScenarioStage, _),
    requirement_proof:negative_path_stage(ReqId, ScenarioStage, _{tests: []},
                                          _{proofSnapshot: unknown}, Stage).

test(rejection_scenario_assuming_a_forbidden_value_targets_the_requirement, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(rejection),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-CALL', 'SCEN-ZERO-QUOTA-CALL', []),
    assertion(checks:negative_scenario_witness('SCEN-ZERO-QUOTA-CALL', 'REQ-QUOTA-CALL', _)),
    negative_stage('REQ-QUOTA-CALL', Stage),
    assertion(Stage.status == passed),
    assertion(Stage.negativeScenarios == ['SCEN-ZERO-QUOTA-CALL']),
    assertion(Stage.claims == ['FACT-QUOTA-POSITIVE']),
    assertion(\+ requirement_proof:proof_gap_present(happy_path_only, _{negativePath: Stage})).

test(success_scenarios_alone_leave_the_happy_path_gap, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    happy_path_fixture,
    assert_fixture_entity(fact, 'FACT-QUOTA-FIVE', "Remaining quota is five", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=eq, value_type=int, value_int=5]),
    assert_fixture_entity(scenario, 'SCEN-FIVE', "A call with quota succeeds", active, [expects=success]),
    kb_assert_relationship(assumes, 'SCEN-FIVE', 'FACT-QUOTA-FIVE', []),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-CALL', 'SCEN-FIVE', []),
    negative_stage('REQ-QUOTA-CALL', Stage),
    assertion(Stage.status == missing),
    assertion(Stage.negativeScenarios == []),
    Stages = _{negativePath: Stage},
    assertion(requirement_proof:proof_gap_present(happy_path_only, Stages)),
    assertion(\+ requirement_proof:proof_issue_advisory(happy_path_only, Stages)),
    assertion(requirement_proof:proof_status(Stages, missing)).

test(rejection_scenario_the_requirements_permit_targets_nothing, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    happy_path_fixture,
    assert_fixture_entity(fact, 'FACT-QUOTA-FIVE', "Remaining quota is five", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=eq, value_type=int, value_int=5]),
    assert_fixture_entity(scenario, 'SCEN-FIVE-REJECTED', "A call with quota is rejected", active,
        [expects=rejection]),
    kb_assert_relationship(assumes, 'SCEN-FIVE-REJECTED', 'FACT-QUOTA-FIVE', []),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-CALL', 'SCEN-FIVE-REJECTED', []),
    assertion(\+ checks:negative_scenario_witness('SCEN-FIVE-REJECTED', _, _)),
    negative_stage('REQ-QUOTA-CALL', Stage),
    assertion(Stage.status == missing),
    check_scenario_outcome_mismatch(Mismatches),
    assertion(Mismatches = [violation('scenario-outcome-mismatch', 'SCEN-FIVE-REJECTED', _, _, _)]),
    Mismatches = [violation(_, _, Description, Suggestion, _)],
    assertion(sub_string(Description, _, _, _, "FACT-QUOTA-FIVE")),
    assertion(sub_string(Description, _, _, _, "predicts success")),
    assertion(sub_string(Suggestion, _, _, _, "forbids")).

test(outcome_mismatch_ignores_undecided_negative_scenarios, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(rejection),
    assert_fixture_entity(scenario, 'SCEN-REJECTED', "A call is rejected", active, [expects=error]),
    assert_fixture_entity(fact, 'FACT-QUOTA-REGION', "Region is EU", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="region",
         operator=eq, value_type=string, value_string="eu"]),
    assert_fixture_entity(scenario, 'SCEN-UNMATCHED-REJECTED', "An EU call is rejected", active,
        [expects=rejection]),
    kb_assert_relationship(assumes, 'SCEN-UNMATCHED-REJECTED', 'FACT-QUOTA-REGION', []),
    check_scenario_outcome_mismatch(Mismatches),
    assertion(Mismatches == []).

test(boolean_claim_is_targeted_by_an_opposing_assumption, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-FLAG-ON', "Audit logging is on", active,
        [fact_kind=property_value, subject_key="audit", property_key="enabled",
         operator=eq, value_type=bool, value_bool=true]),
    assert_fixture_entity(req, 'REQ-AUDIT-ON', "Audit logging stays on", open, []),
    kb_assert_relationship(requires_property, 'REQ-AUDIT-ON', 'FACT-FLAG-ON', []),
    assert_fixture_entity(scenario, 'SCEN-AUDIT', "An audited action is logged", active, [expects=success]),
    kb_assert_relationship(specified_by, 'REQ-AUDIT-ON', 'SCEN-AUDIT', []),
    negative_stage('REQ-AUDIT-ON', Missing),
    assertion(Missing.status == missing),
    assertion(Missing.claims == ['FACT-FLAG-ON']),
    assert_fixture_entity(fact, 'FACT-FLAG-OFF', "Audit logging is off", active,
        [fact_kind=property_value, subject_key="audit", property_key="enabled",
         operator=eq, value_type=bool, value_bool=false]),
    assert_fixture_entity(scenario, 'SCEN-AUDIT-OFF', "Turning audit logging off is refused", active,
        [expects=rejection]),
    kb_assert_relationship(assumes, 'SCEN-AUDIT-OFF', 'FACT-FLAG-OFF', []),
    % Not yet specified by the requirement: it targets nothing.
    assertion(\+ checks:negative_scenario_witness('SCEN-AUDIT-OFF', 'REQ-AUDIT-ON', _)),
    kb_assert_relationship(specified_by, 'REQ-AUDIT-ON', 'SCEN-AUDIT-OFF', []),
    assertion(checks:negative_scenario_witness('SCEN-AUDIT-OFF', 'REQ-AUDIT-ON', _)),
    negative_stage('REQ-AUDIT-ON', Passed),
    assertion(Passed.status == passed),
    assertion(Passed.negativeScenarios == ['SCEN-AUDIT-OFF']).

test(predicate_claim_is_targeted_by_the_opposite_polarity, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-PRED-REQUIRES', "Checkout requires payment", active,
        [fact_kind=predicate, predicate_name="dependency_rule", predicate_namespace="default",
         predicate_args=["checkout", "payment_authorization", "order_submission"], polarity=assert,
         canonical_key="dependency_rule(checkout,payment_authorization,order_submission)"]),
    assert_fixture_entity(req, 'REQ-CHECKOUT-PAYMENT', "Checkout requires payment authorization", open, []),
    kb_assert_relationship(requires_predicate, 'REQ-CHECKOUT-PAYMENT', 'FACT-PRED-REQUIRES', []),
    assert_fixture_entity(fact, 'FACT-PRED-SKIPPED', "Checkout without payment", active,
        [fact_kind=predicate, predicate_name="dependency_rule", predicate_namespace="default",
         predicate_args=["checkout", "payment_authorization", "order_submission"], polarity=deny,
         canonical_key="dependency_rule(checkout,payment_authorization,order_submission).deny"]),
    assert_fixture_entity(scenario, 'SCEN-NO-PAYMENT', "Submitting without authorization is refused", active,
        [expects=rejection]),
    kb_assert_relationship(assumes, 'SCEN-NO-PAYMENT', 'FACT-PRED-SKIPPED', []),
    kb_assert_relationship(specified_by, 'REQ-CHECKOUT-PAYMENT', 'SCEN-NO-PAYMENT', []),
    assertion(checks:negative_scenario_witness('SCEN-NO-PAYMENT', 'REQ-CHECKOUT-PAYMENT',
                                               opposed('FACT-PRED-SKIPPED', 'FACT-PRED-REQUIRES'))),
    % The same polarity does not oppose the claim.
    assertion(\+ checks:facts_oppose('FACT-PRED-REQUIRES', 'FACT-PRED-REQUIRES')).

test(suggested_assumptions_oppose_their_claims, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Cases = [
        [value_type=int, operator=gte, value_int=5]-(eq-4),
        [value_type=int, operator=lte, value_int=5]-(eq-6),
        [value_type=int, operator=gt, value_int=0]-(eq-0),
        [value_type=number, operator=gte, value_number=1.5]-(lt-1.5),
        [value_type=number, operator=lte, value_number=1.5]-(gt-1.5),
        [value_type=bool, operator=eq, value_bool=true]-(eq-false),
        [value_type=string, operator=eq, value_string="strict"]-(neq-strict),
        [value_type=set, operator=eq, value_set=["a", "b"]]-(eq-[a]),
        [value_type=set, operator=includes, value_set=["a"]]-(eq-[]),
        [value_type=set, operator=excludes, value_set=["x", "y"]]-(includes-[x]),
        [value_type=set, operator=subset_of, value_set=["a"]]-(includes-[unlisted_member])
    ],
    forall(nth1(I, Cases, Props-(Op-Value)),
        (   format(atom(ClaimId), 'FACT-CLAIM-~w', [I]),
            format(atom(AssumedId), 'FACT-ASSUMED-~w', [I]),
            assert_fixture_entity(fact, ClaimId, "Claim", active,
                [fact_kind=property_value, subject_key="svc", property_key="p"|Props]),
            checks:opposing_assumption(ClaimId, Assumption),
            assertion(Assumption.operator == Op),
            (   string(Assumption.value)
            ->  assertion(atom_string(Value, Assumption.value))
            ;   assertion(Assumption.value == Value)
            ),
            suggestion_props(Assumption, AssumedProps),
            assert_fixture_entity(fact, AssumedId, "Assumed", active, AssumedProps),
            assertion(checks:facts_oppose(AssumedId, ClaimId))
        )),
    assert_fixture_entity(fact, 'FACT-FORBID', "Forbidden value", active,
        [fact_kind=property_value, subject_key="svc", property_key="mode", polarity=forbid,
         operator=eq, value_type=string, value_string="legacy"]),
    checks:opposing_assumption('FACT-FORBID', Forbid),
    assertion(Forbid.operator == eq),
    assertion(Forbid.value == "legacy"),
    assertion(\+ get_dict(polarity, Forbid, _)).

suggestion_props(Assumption, Props) :-
    atom_string(Assumption.subject_key, Subject),
    atom_string(Assumption.property_key, Property),
    Base = [fact_kind=property_value, subject_key=Subject, property_key=Property,
            operator=Assumption.operator, value_type=Assumption.value_type],
    suggestion_value_prop(Assumption.value_type, Assumption.value, ValueProp),
    append(Base, [ValueProp], Props).

suggestion_value_prop(int, V, value_int=V).
suggestion_value_prop(number, V, value_number=V).
suggestion_value_prop(bool, V, value_bool=V).
suggestion_value_prop(string, V, value_string=S) :- string_concat(V, "", S).
suggestion_value_prop(set, V, value_set=S) :- maplist([A, B]>>atom_string(A, B), V, S).

test(requirement_without_claims_needs_no_negative, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-PROSE-ONLY', "A prose-only requirement", open, []),
    assert_fixture_entity(scenario, 'SCEN-PROSE', "Something happens", active, [expects=success]),
    kb_assert_relationship(specified_by, 'REQ-PROSE-ONLY', 'SCEN-PROSE', []),
    negative_stage('REQ-PROSE-ONLY', Stage),
    assertion(Stage.status == not_required),
    assertion(Stage.claims == []).

waiver_fixture(Extra) :-
    append([failure_side_waiver="The plugin only has to load; there is no input to refuse"], Extra, Props),
    assert_fixture_entity(req, 'REQ-PLUGIN-LOADS', "The plugin loads in the host", open, Props),
    assert_fixture_entity(fact, 'FACT-PLUGIN-LOADABLE', "The plugin is loadable", active,
        [fact_kind=property_value, subject_key="kibi.plugin", property_key="loadable",
         operator=eq, value_type=bool, value_bool=true]),
    kb_assert_relationship(requires_property, 'REQ-PLUGIN-LOADS', 'FACT-PLUGIN-LOADABLE', []).

test(unapproved_failure_side_waiver_leaves_the_gap_open, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    waiver_fixture([]),
    negative_stage('REQ-PLUGIN-LOADS', Stage),
    assertion(Stage.status == missing),
    assertion(Stage.waiver.reason == "The plugin only has to load; there is no input to refuse"),
    assertion(\+ get_dict(approvedBy, Stage.waiver, _)),
    assertion(requirement_proof:proof_gap_present(happy_path_only, _{negativePath: Stage})).

test(approved_failure_side_waiver_closes_the_gap, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    waiver_fixture([failure_side_waiver_approved_by="Release owner"]),
    negative_stage('REQ-PLUGIN-LOADS', Stage),
    assertion(Stage.status == waived),
    assertion(Stage.waiver.approvedBy == "Release owner"),
    assertion(\+ requirement_proof:proof_gap_present(happy_path_only, _{negativePath: Stage})).

test(negative_scenario_outranks_a_waiver, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    feasibility_fixture(rejection),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-CALL', 'SCEN-ZERO-QUOTA-CALL', []),
    waiver_fixture([failure_side_waiver_approved_by="Release owner"]),
    negative_stage('REQ-QUOTA-CALL', Stage),
    assertion(Stage.status == passed),
    assertion(dict_pairs(Stage.waiver, _, [])).

test(coverage_row_reports_the_happy_path_gap, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    happy_path_fixture,
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-QUOTA-CALL', Row),
    assertion(Row.proofStages.negativePath.status == missing),
    assertion(memberchk(happy_path_only, Row.proofGaps)).

dimension_fixture(Kind, Text, Extra) :-
    assert_fixture_entity(req, 'REQ-LOADER', "The loader instruments loaded files", open, []),
    (   Kind == bool
    ->  Props0 = [fact_kind=property_value, subject_key="module.loader",
                  property_key="instruments_loaded_files", operator=eq,
                  value_type=bool, value_bool=true]
    ;   Kind == count
    ->  Props0 = [fact_kind=property_value, subject_key="module.loader",
                  property_key="uninstrumented_files", operator=eq,
                  value_type=int, value_int=0]
    ;   Props0 = [fact_kind=predicate, predicate_name="instruments",
                  predicate_namespace="module", predicate_args=["loader", "loaded_files"],
                  polarity=assert, canonical_key="instruments(loader,loaded_files)"]
    ),
    append(Props0, [claim_key="CLAIM-LOADER", claim_text=Text|Extra], Props),
    assert_fixture_entity(fact, 'FACT-LOADER', "Loader instruments files", active, Props),
    (   Kind == predicate -> Link = requires_predicate ; Link = requires_property ),
    kb_assert_relationship(Link, 'REQ-LOADER', 'FACT-LOADER', []).

dimension_of(ReqId, Stage) :-
    requirement_proof:dimension_stage(ReqId, _{tests: []}, _{proofSnapshot: unknown}, Stage).

test(quantified_claim_grounded_on_a_boolean_leaves_the_dimension_gap, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    dimension_fixture(bool, "Every file loaded into a module must be instrumented", []),
    dimension_of('REQ-LOADER', Stage),
    assertion(Stage.status == missing),
    Stage.claims = [Claim],
    assertion(Claim.claimKey == 'CLAIM-LOADER'),
    assertion(Claim.quantifier == "every"),
    assertion(Claim.factIds == ['FACT-LOADER']),
    assertion(Claim.rewrites == ["rule", "count", "set"]),
    assertion(requirement_proof:proof_gap_present(dimension_unrepresented, _{dimension: Stage})).

test(ground_predicate_and_cardinality_bound_are_unrepresented_too, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    dimension_fixture(predicate, "The loader must instrument at most 3 files at once", []),
    dimension_of('REQ-LOADER', Stage),
    assertion(Stage.status == missing),
    Stage.claims = [Claim],
    assertion(Claim.quantifier == "at_most"),
    assertion(Claim.rewrites == ["bound"]).

test(a_count_grounding_or_an_unquantified_claim_needs_no_dimension, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    dimension_fixture(count, "Every file loaded into a module must be instrumented", []),
    dimension_of('REQ-LOADER', Counted),
    assertion(Counted.status == not_required),
    cleanup_kb, setup_kb,
    % Only, any and some scope a condition rather than range over one.
    dimension_fixture(bool, "The loader must instrument a file only when it loads", []),
    dimension_of('REQ-LOADER', Scoped),
    assertion(Scoped.status == not_required),
    assertion(Scoped.claims == []).

test(dimension_waiver_counts_only_once_approved, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    dimension_fixture(bool, "The loader must start without all network access",
        [dimension_waiver="All modifies network access, not a collection"]),
    dimension_of('REQ-LOADER', Pending),
    assertion(Pending.status == missing),
    Pending.claims = [Claim],
    assertion(Claim.waiver.reason == "All modifies network access, not a collection"),
    assertion(\+ get_dict(approvedBy, Claim.waiver, _)),
    cleanup_kb, setup_kb,
    dimension_fixture(bool, "The loader must start without all network access",
        [dimension_waiver="All modifies network access, not a collection",
         dimension_waiver_approved_by="Loader owner"]),
    dimension_of('REQ-LOADER', Waived),
    assertion(Waived.status == waived),
    assertion(Waived.claims == []),
    Waived.waivedClaims = [WaivedClaim],
    assertion(WaivedClaim.waiver.approvedBy == "Loader owner"),
    assertion(\+ requirement_proof:proof_gap_present(dimension_unrepresented, _{dimension: Waived})).

test(dimension_gap_waits_for_reproof_only_when_stale_certificates_prove_every_open_claim) :-
    Claim = _{claimKey: 'CLAIM-A'},
    Pending = _{dimension: _{status: missing, claims: [Claim], pendingReproofClaims: ['CLAIM-A']}},
    assertion(requirement_proof:freshness_only_gaps([stale_proof_receipt, dimension_unrepresented], Pending)),
    Open = _{dimension: _{status: missing, claims: [Claim], pendingReproofClaims: []}},
    assertion(\+ requirement_proof:freshness_only_gaps([stale_proof_receipt, dimension_unrepresented], Open)).

test(coverage_row_reports_the_dimension_gap, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    dimension_fixture(bool, "Every file loaded into a module must be instrumented", []),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-LOADER', Row),
    assertion(Row.proofStages.dimension.status == missing),
    assertion(memberchk(dimension_unrepresented, Row.proofGaps)).

case_fixture(FactProps) :-
    assert_fixture_entity(req, 'REQ-UPLOAD', "Uploads stay within the batch limit", open, []),
    append([fact_kind=property_value, subject_key="upload.batch",
            property_key="files_per_batch", claim_key="CLAIM-UPLOAD",
            claim_text="An upload batch must hold at most 5 files"], FactProps, Props),
    assert_fixture_entity(fact, 'FACT-UPLOAD', "Batch holds at most 5 files", active, Props),
    kb_assert_relationship(requires_property, 'REQ-UPLOAD', 'FACT-UPLOAD', []).

case_scenario(ScenarioId, Expects, Status, AssumedId, AssumedProps) :-
    assert_fixture_entity(scenario, ScenarioId, "Upload a batch", Status, [expects=Expects]),
    kb_assert_relationship(specified_by, 'REQ-UPLOAD', ScenarioId, []),
    append([fact_kind=property_value, subject_key="upload.batch",
            property_key="files_per_batch"], AssumedProps, Props),
    assert_fixture_entity(fact, AssumedId, "Assumed batch size", active, Props),
    kb_assert_relationship(assumes, ScenarioId, AssumedId, []).

cases_of(ReqId, Scenarios, Stage) :-
    requirement_proof:cases_stage(ReqId, _{scenarios: Scenarios}, _{tests: []},
                                  _{proofSnapshot: unknown}, Stage).

case_rows(Stage, Rows) :-
    findall(Constraint-Predicted-Coverage,
        (   member(Row, Stage.cases),
            Constraint = Row.constraint,
            Predicted = Row.predicted,
            Coverage = Row.coverage
        ),
        Rows).

test(an_upper_bound_yields_its_boundary_past_the_bound_and_zero_one_cases, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=lte, value_type=int, value_int=5]),
    cases_of('REQ-UPLOAD', [], Stage),
    case_rows(Stage, Rows),
    assertion(Rows == ["eq 5"-success-uncovered, "gt 5"-rejection-uncovered,
                       "eq 0"-success-uncovered, "eq 1"-success-uncovered]),
    assertion(Stage.status == missing),
    Stage.uncoveredCases = [Open],
    assertion(Open.assumption.operator == gt),
    assertion(Open.assumption.value == 5),
    assertion(sub_atom(Open.caseId, 0, 5, _, 'CASE-')),
    assertion(requirement_proof:proof_gap_present(uncovered_case, _{cases: Stage})).

test(case_ids_are_stable_across_runs, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=lte, value_type=int, value_int=5]),
    cases_of('REQ-UPLOAD', [], First),
    cases_of('REQ-UPLOAD', [], Second),
    findall(Id, (member(Row, First.cases), Id = Row.caseId), Ids),
    findall(Id, (member(Row, Second.cases), Id = Row.caseId), Ids2),
    assertion(Ids == Ids2),
    sort(Ids, Unique),
    length(Ids, N),
    assertion(length(Unique, N)).

test(a_rejection_scenario_past_the_bound_covers_the_case, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=lte, value_type=int, value_int=5]),
    case_scenario('SCEN-UPLOAD-SIX', rejection, active, 'FACT-UPLOAD-SIX',
                  [operator=eq, value_type=int, value_int=6]),
    cases_of('REQ-UPLOAD', ['SCEN-UPLOAD-SIX'], Stage),
    assertion(Stage.status == passed),
    member(Row, Stage.cases),
    Row.constraint == "gt 5",
    !,
    assertion(Row.coverage == covered),
    assertion(Row.scenarios == ['SCEN-UPLOAD-SIX']).

test(a_scenario_expecting_the_wrong_outcome_or_a_draft_does_not_cover, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=lte, value_type=int, value_int=5]),
    case_scenario('SCEN-UPLOAD-OK', success, active, 'FACT-UPLOAD-SIX',
                  [operator=eq, value_type=int, value_int=6]),
    case_scenario('SCEN-UPLOAD-DRAFT', rejection, draft, 'FACT-UPLOAD-SEVEN',
                  [operator=eq, value_type=int, value_int=7]),
    cases_of('REQ-UPLOAD', ['SCEN-UPLOAD-OK', 'SCEN-UPLOAD-DRAFT'], Stage),
    assertion(Stage.status == missing).

test(set_members_and_the_value_outside_the_set, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=eq, value_type=set, value_set=["csv", "pdf"]]),
    cases_of('REQ-UPLOAD', [], Stage),
    case_rows(Stage, Rows),
    assertion(Rows == ["includes csv"-success-uncovered, "includes pdf"-success-uncovered,
                       "includes a value outside [csv, pdf]"-rejection-uncovered]),
    case_scenario('SCEN-UPLOAD-EXE', error, active, 'FACT-UPLOAD-EXE',
                  [operator=includes, value_type=set, value_set=["exe"]]),
    cases_of('REQ-UPLOAD', ['SCEN-UPLOAD-EXE'], Covered),
    assertion(Covered.status == passed).

test(case_waiver_counts_only_once_approved, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=lte, value_type=int, value_int=5,
                  case_waiver="The client caps batches before upload"]),
    cases_of('REQ-UPLOAD', [], Pending),
    assertion(Pending.status == missing),
    cleanup_kb, setup_kb,
    case_fixture([operator=lte, value_type=int, value_int=5,
                  case_waiver="The client caps batches before upload",
                  case_waiver_approved_by="Upload owner"]),
    cases_of('REQ-UPLOAD', [], Waived),
    assertion(Waived.status == waived),
    Waived.waivedCases = [Row],
    assertion(Row.waiver.approvedBy == "Upload owner"),
    assertion(\+ requirement_proof:proof_gap_present(uncovered_case, _{cases: Waived})).

test(a_boolean_claim_has_no_cases, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=eq, value_type=bool, value_bool=true]),
    cases_of('REQ-UPLOAD', [], Stage),
    assertion(Stage.status == not_required),
    assertion(Stage.cases == []).

test(uncovered_case_waits_for_reproof_only_when_stale_certificates_prove_it) :-
    Row = _{claimKey: 'CLAIM-A'},
    Pending = _{cases: _{status: missing, uncoveredCases: [Row], pendingReproofClaims: ['CLAIM-A']}},
    assertion(requirement_proof:freshness_only_gaps([stale_proof_receipt, uncovered_case], Pending)),
    Open = _{cases: _{status: missing, uncoveredCases: [Row], pendingReproofClaims: []}},
    assertion(\+ requirement_proof:freshness_only_gaps([stale_proof_receipt, uncovered_case], Open)).

test(coverage_row_reports_the_case_gap, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    case_fixture([operator=lte, value_type=int, value_int=5]),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-UPLOAD', Row),
    assertion(Row.proofStages.cases.status == missing),
    assertion(memberchk(uncovered_case, Row.proofGaps)).

:- end_tests(kb_scenario_feasibility).

% Strict-lane pairing validation tests (REQ-011)
:- begin_tests(kb_strict_lane_pairing).

test(constrains_to_subject_fact_succeeds, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-SUBJECT-SL',
        title="Subject fact",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="test.subject"
    ]),
    kb_assert_entity(req, [
        id='REQ-CONSTRAINS-OK',
        title="Req constrains subject",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-CONSTRAINS-OK', 'FACT-SUBJECT-SL', []),
    kb_relationship(constrains, 'REQ-CONSTRAINS-OK', 'FACT-SUBJECT-SL').

test(requires_property_to_property_value_fact_succeeds, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-PROP-SL',
        title="Property value fact",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="test.subject",
        property_key="value",
        operator=eq,
        value_type=string,
        value_string="test"
    ]),
    kb_assert_entity(req, [
        id='REQ-REQUIRES-OK',
        title="Req requires property",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(requires_property, 'REQ-REQUIRES-OK', 'FACT-PROP-SL', []),
    kb_relationship(requires_property, 'REQ-REQUIRES-OK', 'FACT-PROP-SL').

test(constrains_to_property_value_fact_fails, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-PROP-WRONG-KIND',
        title="Property value fact",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key="test.subject",
        property_key="value",
        operator=eq,
        value_type=string,
        value_string="test"
    ]),
    kb_assert_entity(req, [
        id='REQ-CONSTRAINS-FAIL',
        title="Req constrains property_value",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    % This should fail - constrains target cannot be property_value
    catch(kb_assert_relationship(constrains, 'REQ-CONSTRAINS-FAIL', 'FACT-PROP-WRONG-KIND', []),
          error(validation_error(Msg), _),
          true),
    assertion(nonvar(Msg)),
    assertion(sub_atom(Msg, _, _, _, subject)),
    assertion(\+ kb_relationship(constrains, 'REQ-CONSTRAINS-FAIL', 'FACT-PROP-WRONG-KIND')).

test(requires_property_to_subject_fact_fails, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_assert_entity(fact, [
        id='FACT-SUBJECT-WRONG-KIND',
        title="Subject fact",
        status=active,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key="test.subject"
    ]),
    kb_assert_entity(req, [
        id='REQ-REQUIRES-FAIL',
        title="Req requires property from subject",
        status=open,
        created_at="2026-03-24T00:00:00Z",
        updated_at="2026-03-24T00:00:00Z",
        source="test://kb.plt"
    ]),
    % This should fail - requires_property target cannot be subject fact
    catch(kb_assert_relationship(requires_property, 'REQ-REQUIRES-FAIL', 'FACT-SUBJECT-WRONG-KIND', []),
          error(validation_error(Msg), _),
          true),
    assertion(nonvar(Msg)),
    assertion(sub_atom(Msg, _, _, _, property_value)),
    assertion(\+ kb_relationship(requires_property, 'REQ-REQUIRES-FAIL', 'FACT-SUBJECT-WRONG-KIND')).

:- end_tests(kb_strict_lane_pairing).

:- begin_tests(violation_id_text_regression).

% Regression tests for violation_id_text/2 typed-literal unwrapping (beea1b8).
% These paths are exercised when entity IDs arrive as RDF-typed literals.

test(plain_atom) :-
    violation_id_text('REQ-001', Text),
    Text == "REQ-001".

test(plain_string) :-
    violation_id_text("REQ-002", Text),
    Text == "REQ-002".

test(rdf_typed_literal_unwrap) :-
    % ^^(Value, Type) form — RDF typed literal
    violation_id_text('^^'('REQ-003', 'http://www.w3.org/2001/XMLSchema#string'), Text),
    Text == "REQ-003".

test(prolog_literal_type_unwrap) :-
    % literal(type(_, Val)) form — Prolog literal wrapper
    violation_id_text(literal(type('http://www.w3.org/2001/XMLSchema#string', 'REQ-004')), Text),
    Text == "REQ-004".

:- end_tests(violation_id_text_regression).

:- begin_tests(discovery_ask).

ask_permission_fixture(FactId, ReqId, ClaimKey, Args, Polarity) :-
    atomic_list_concat(Args, ',', ArgsText),
    format(string(CanonicalKey), "permission_rule(~w)", [ArgsText]),
    assert_fixture_entity(fact, FactId, "Permission rule", active, [
        fact_kind=predicate, predicate_name="permission_rule", predicate_namespace="default",
        predicate_args=Args, polarity=Polarity, canonical_key=CanonicalKey,
        claim_key=ClaimKey, claim_text="Permission rule claim"
    ]),
    assert_fixture_entity(req, ReqId, "Permission requirement", open, [logic_claims=[ClaimKey]]),
    kb_assert_relationship(requires_predicate, ReqId, FactId, []).

ask_fixture :-
    ask_permission_fixture('FACT-ASK-ADMIN-READ', 'REQ-ASK-ADMIN', "CLAIM-AAAA000000000001",
        ["admin", "read", "analysis_request", "allow"], assert),
    assert_fixture_entity(fact, 'FACT-ASK-ADMIN-DELETE', "Admin deletes", active, [
        fact_kind=predicate, predicate_name="permission_rule", predicate_namespace="default",
        predicate_args=["admin", "delete", "analysis_request", "allow"], polarity=assert,
        canonical_key="permission_rule(admin,delete,analysis_request,allow)",
        claim_key="CLAIM-AAAA000000000009", claim_text="An admin deletes any analysis request"
    ]),
    kb_assert_relationship(requires_predicate, 'REQ-ASK-ADMIN', 'FACT-ASK-ADMIN-DELETE', []),
    ask_permission_fixture('FACT-ASK-VIEWER-DELETE', 'REQ-ASK-VIEWER', "CLAIM-AAAA000000000002",
        ["viewer", "delete", "analysis_request", "deny"], deny),
    % A superseded requirement: its fact is not current.
    ask_permission_fixture('FACT-ASK-OLD-VIEWER', 'REQ-ASK-VIEWER-OLD', "CLAIM-AAAA000000000003",
        ["viewer", "export", "report", "allow"], assert),
    kb_assert_relationship(supersedes, 'REQ-ASK-VIEWER', 'REQ-ASK-VIEWER-OLD', []),
    assert_fixture_entity(fact, 'FACT-SCHEMA-ASK-HAS-ROLE', "has_role schema", active, [
        fact_kind=predicate_schema, predicate_name="has_role", predicate_namespace="access",
        predicate_arity=2, argument_names=["user", "role"], argument_types=["user", "role"],
        argument_constants="{\"role\":[\"admin\",\"auditor\"]}", examples=["has_role(alice,admin)"]
    ]),
    assert_fixture_entity(fact, 'FACT-ASK-ALICE-ADMIN', "alice is admin", active, [
        fact_kind=predicate, predicate_name="has_role", predicate_namespace="access",
        predicate_args=["alice", "admin"], polarity=assert, canonical_key="has_role(alice,admin)"
    ]),
    assert_fixture_entity(fact, 'FACT-ASK-ALICE-AUDITOR', "alice is auditor", active, [
        fact_kind=predicate, predicate_name="has_role", predicate_namespace="access",
        predicate_args=["alice", "auditor"], polarity=assert, canonical_key="has_role(alice,auditor)"
    ]),
    assert_fixture_entity(fact, 'FACT-ASK-ROLE-SUBJECT', "Role assignment", active, [
        fact_kind=subject, subject_key="user.role_assignment"
    ]),
    assert_fixture_entity(fact, 'FACT-ASK-ROLE-LIMIT', "At most two roles", active, [
        fact_kind=property_value, subject_key="user.role_assignment", property_key="max_roles",
        operator=lte, value_type=int, value_int=2,
        claim_key="CLAIM-AAAA000000000010", claim_text="A user holds at most two roles"
    ]),
    assert_fixture_entity(req, 'REQ-ASK-ROLE-LIMIT', "Role limit", open, []),
    kb_assert_relationship(requires_property, 'REQ-ASK-ROLE-LIMIT', 'FACT-ASK-ROLE-LIMIT', []).

ask_rows(JsonString, Rows, Json) :-
    atom_json_dict(JsonString, Json, []),
    Rows = Json.rows.

test(predicate_query_binds_a_pattern_and_names_arguments, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(none, permission_rule, [admin, '$any', '$any', '$any'], none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(Json.count == 2),
    findall(Id, (member(Row, Rows), get_dict(id, Row, Id)), Ids),
    assertion(Ids == ["FACT-ASK-ADMIN-DELETE", "FACT-ASK-ADMIN-READ"]),
    member(Read, Rows), Read.id == "FACT-ASK-ADMIN-READ",
    assertion(Read.arguments.actor == "admin"),
    assertion(Read.arguments.action == "read"),
    assertion(Read.effect == "allow"),
    Read.requirements = [ReadReq],
    assertion(ReadReq.id == "REQ-ASK-ADMIN"),
    assertion(ReadReq.status == "open"),
    assertion(ReadReq.current == true),
    assertion(Json.schema.builtin == true),
    assertion(Json.schema.keyArguments == ["actor", "action", "resource"]),
    assertion(Json.predicate.args == ["admin", null, null, null]).

test(predicate_query_reports_the_effective_decision_of_a_denial, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(default, permission_rule, [viewer, delete, analysis_request, '$any'], none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, [Row], _),
    assertion(Row.polarity == "deny"),
    assertion(Row.effect == "deny"),
    assertion(Row.canonicalKey == "permission_rule(viewer,delete,analysis_request,deny)").

test(current_requirement_scope_drops_superseded_facts, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(none, permission_rule, [viewer, '$any', '$any', '$any'], none, all, none, 100, 0, AllJson),
    ask_rows(AllJson, AllRows, _),
    assertion(length(AllRows, 2)),
    discovery:ask_predicate_json(none, permission_rule, [viewer, '$any', '$any', '$any'], none, current_requirements, none, 100, 0, CurrentJson),
    ask_rows(CurrentJson, [Current], _),
    assertion(Current.id == "FACT-ASK-VIEWER-DELETE").

test(distinct_counts_argument_values_through_the_schema, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(access, has_role, [alice, '$any'], none, all, role, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(length(Rows, 2)),
    assertion(Json.distinct.argument == "role"),
    findall(V-C, (member(Entry, Json.distinct.values), get_dict(value, Entry, V), get_dict(count, Entry, C)), DistinctPairs),
    assertion(DistinctPairs == ["admin"-1, "auditor"-1]),
    assertion(Json.schema.argumentConstants.role == ["admin", "auditor"]),
    assertion(Json.warnings == []),
    discovery:ask_predicate_json(access, has_role, [], none, all, colour, 100, 0, BadJson),
    atom_json_dict(BadJson, Bad, []),
    assertion(Bad.distinct == null),
    assertion(Bad.warnings = [_]).

test(unknown_predicate_returns_no_rows_and_no_schema, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(none, no_such_predicate, [], none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(Rows == []),
    assertion(Json.schema == null),
    assertion(Json.count == 0).

test(property_query_returns_typed_values_and_subject_facts, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_property_json('user.role_assignment', none, all, 100, 0, JsonString),
    ask_rows(JsonString, [Row], Json),
    assertion(Row.id == "FACT-ASK-ROLE-LIMIT"),
    assertion(Row.operator == "lte"),
    assertion(Row.value == 2),
    assertion(Row.valueType == "int"),
    Row.requirements = [LimitReq],
    assertion(LimitReq.id == "REQ-ASK-ROLE-LIMIT"),
    assertion(LimitReq.current == true),
    assertion(Json.subjectFacts == ["FACT-ASK-ROLE-SUBJECT"]),
    discovery:ask_property_json('user.role_assignment', other_property, all, 100, 0, EmptyJson),
    ask_rows(EmptyJson, Empty, _),
    assertion(Empty == []).

test(schema_catalog_lists_project_schemas_and_builtins, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_schemas_json(none, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, _),
    findall(Name-Builtin-Count, (member(Row, Rows), get_dict(name, Row, Name), get_dict(builtin, Row, Builtin), get_dict(factCount, Row, Count)), Summary),
    assertion(Summary == ["has_role"-false-2, "permission_rule"-true-4]),
    discovery:ask_schemas_json(access, none, 100, 0, AccessJson),
    ask_rows(AccessJson, [Access], _),
    assertion(Access.id == "FACT-SCHEMA-ASK-HAS-ROLE"),
    assertion(Access.stored == true),
    assertion(Access.argumentNames == ["user", "role"]),
    % The built-in row carries the catalog id kb_model accepts as schemaId
    % and says that no stored entity has it.
    member(Builtin, Rows),
    get_dict(name, Builtin, "permission_rule"),
    assertion(Builtin.id == "FACT-SCHEMA-PERMISSION-RULE"),
    assertion(Builtin.stored == false),
    assertion(Builtin.keyArguments == ["actor", "action", "resource"]).

test(named_arguments_resolve_through_the_schema_in_any_order, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(none, permission_rule, where([decision=allow, actor=admin]), none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(Json.count == 2),
    findall(Action, (member(Row, Rows), get_dict(arguments, Row, Arguments), get_dict(action, Arguments, Action)), Actions),
    assertion(Actions == ["delete", "read"]),
    assertion(Json.predicate.args.actor == "admin"),
    assertion(Json.suggestions == null),
    assertion(Json.warnings == []).

test(unknown_named_argument_warns_and_lists_declared_names, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(none, permission_rule, where([who=admin]), none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(Rows == []),
    Json.warnings = [Warning],
    assertion(sub_string(Warning, _, _, _, "'who' is not an argument")),
    assertion(sub_string(Warning, _, _, _, "actor, action, resource, decision")),
    discovery:ask_predicate_json(none, no_such_predicate, where([x=y]), none, all, none, 100, 0, NoSchemaJson),
    atom_json_dict(NoSchemaJson, NoSchema, []),
    NoSchema.warnings = [NoSchemaWarning],
    assertion(sub_string(NoSchemaWarning, _, _, _, "need a predicate schema")).

test(empty_named_answer_lists_the_values_that_exist, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(none, permission_rule, where([actor=superuser, action=read]), none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(Rows == []),
    assertion(Json.suggestions.actor == ["admin", "viewer"]),
    assertion(Json.suggestions.action == ["delete", "export", "read"]).

test(fact_kind_listing_carries_typed_fields_only, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_fact_kind_json(property_value, 100, 0, JsonString),
    ask_rows(JsonString, [Row], Json),
    assertion(Json.factKind == "property_value"),
    assertion(Row.id == "FACT-ASK-ROLE-LIMIT"),
    assertion(Row.subject_key == "user.role_assignment"),
    assertion(Row.property_key == "max_roles"),
    assertion(Row.operator == "lte"),
    assertion(Row.value == 2),
    assertion(\+ get_dict(predicate_name, Row, _)),
    discovery:ask_fact_kind_json(predicate, 2, 0, PredicateJson),
    ask_rows(PredicateJson, PredicateRows, Predicate),
    assertion(Predicate.count == 6),
    assertion(length(PredicateRows, 2)),
    PredicateRows = [First|_],
    assertion(First.id == "FACT-ASK-ADMIN-DELETE"),
    assertion(First.predicate_name == "permission_rule"),
    assertion(First.predicate_args == ["admin", "delete", "analysis_request", "allow"]),
    assertion(First.polarity == "assert"),
    discovery:ask_fact_kind_json(meta, 100, 0, MetaJson),
    ask_rows(MetaJson, MetaRows, _),
    assertion(MetaRows == []).

test(unnamed_namespace_matches_facts_in_every_namespace, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-ASK-CAROL-VIEWER', "carol is viewer", active, [
        fact_kind=predicate, predicate_name="has_role", predicate_args=["carol", "viewer"],
        polarity=assert, canonical_key="has_role(carol,viewer)"
    ]),
    discovery:ask_predicate_json(none, has_role, [], none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(Json.count == 3),
    findall(Ns, (member(Row, Rows), get_dict(namespace, Row, Ns)), Namespaces),
    assertion(Namespaces == ["access", "access", "default"]),
    assertion(Json.schema.id == "FACT-SCHEMA-ASK-HAS-ROLE"),
    discovery:ask_predicate_json(access, has_role, [], none, all, none, 100, 0, AccessJson),
    atom_json_dict(AccessJson, Access, []),
    assertion(Access.count == 2).

test(positional_args_must_cover_the_declared_arity, [setup((setup_kb, ask_fixture)), cleanup(cleanup_kb)]) :-
    discovery:ask_predicate_json(none, permission_rule, [admin], none, all, none, 100, 0, JsonString),
    ask_rows(JsonString, Rows, Json),
    assertion(Rows == []),
    Json.warnings = [Warning],
    assertion(sub_string(Warning, _, _, _, "4 declared, 1 given")).

:- end_tests(discovery_ask).

:- begin_tests(discovery_aggregate_counts).

test(relationship_count_counts_both_directions, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-AGG-A', "Aggregate req A", open, []),
    assert_fixture_entity(test, 'TEST-AGG-A', "Aggregate test A", passing, []),
    assert_fixture_entity(test, 'TEST-AGG-B', "Aggregate test B", passing, []),
    kb_assert_relationship(verified_by, 'REQ-AGG-A', 'TEST-AGG-A', []),
    assert_raw_relationship(verified_by, 'TEST-AGG-B', 'REQ-AGG-A'),
    discovery:find_gaps_json(req, [], [], [], none, 100, 0, JsonString),
    atom_json_dict(JsonString, Json, []),
    member(Row, Json.rows),
    assertion(Row.get(id) == "REQ-AGG-A"),
    assertion(Row.get(relationshipCounts).get(verified_by) == 2).

test(verified_by_gap_is_satisfied_by_an_inverse_validates_link, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-INV-VALIDATED', "Validated by a test", open, []),
    assert_fixture_entity(req, 'REQ-INV-UNTESTED', "No test at all", open, []),
    assert_fixture_entity(test, 'TEST-INV-A', "Inverse test", passing, []),
    kb_assert_relationship(validates, 'TEST-INV-A', 'REQ-INV-VALIDATED', []),
    discovery:find_gaps_json(req, [verified_by], [], [], none, 100, 0, MissingJson),
    atom_json_dict(MissingJson, Missing, []),
    findall(Id, (member(Row, Missing.rows), get_dict(id, Row, Id)), MissingIds),
    assertion(MissingIds == ["REQ-INV-UNTESTED"]),
    discovery:find_gaps_json(req, [], [verified_by], [], none, 100, 0, PresentJson),
    atom_json_dict(PresentJson, Present, []),
    findall(Id, (member(Row, Present.rows), get_dict(id, Row, Id)), PresentIds),
    assertion(PresentIds == ["REQ-INV-VALIDATED"]),
    % Counts stay per relationship name.
    member(PresentRow, Present.rows),
    assertion(PresentRow.get(relationshipCounts).get(verified_by) == 0),
    assertion(PresentRow.get(relationshipCounts).get(validates) == 1),
    % A test linked only by verified_by is not a validates gap either.
    assert_fixture_entity(test, 'TEST-INV-B', "Forward test", passing, []),
    kb_assert_relationship(verified_by, 'REQ-INV-UNTESTED', 'TEST-INV-B', []),
    discovery:find_gaps_json(test, [validates], [], [], none, 100, 0, TestJson),
    atom_json_dict(TestJson, TestGaps, []),
    assertion(TestGaps.rows == []).

:- end_tests(discovery_aggregate_counts).

:- begin_tests(discovery_provenance_stubs).

test(gap_rows_skip_provenance_stubs_unless_the_tag_is_requested, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-GEN-SOURCE-SYMBOLS-SRC-STUB-TS', "Source module: stub", active,
        [fact_kind=meta, tags=['bootstrap:provenance-stub']]),
    assert_fixture_entity(fact, 'FACT-STUB-NOTE', "Uploads retry three times", active,
        [fact_kind=observation, tags=[uploads]]),
    discovery:find_gaps_json(fact, [], [], [], none, 100, 0, JsonString),
    atom_json_dict(JsonString, Json, []),
    findall(Id, (member(Row, Json.rows), get_dict(id, Row, Id)), Ids),
    assertion(Ids == ["FACT-STUB-NOTE"]),
    assertion(Json.count == 1),
    % The skipped stubs are still counted apart in the summary.
    assertion(Json.summary.total == 1),
    assertion(Json.summary.provenanceStubs == 1),
    discovery:find_gaps_json(fact, [], [], ['bootstrap:provenance-stub'], none, 100, 0, TaggedJsonString),
    atom_json_dict(TaggedJsonString, TaggedJson, []),
    findall(Id, (member(Row, TaggedJson.rows), get_dict(id, Row, Id)), TaggedIds),
    assertion(TaggedIds == ["FACT-GEN-SOURCE-SYMBOLS-SRC-STUB-TS"]),
    assertion(TaggedJson.summary.total == 1),
    assertion(TaggedJson.summary.provenanceStubs == 1),
    % A requirement query sees no stubs at all.
    discovery:find_gaps_json(req, [], [], [], none, 100, 0, ReqJsonString),
    atom_json_dict(ReqJsonString, ReqJson, []),
    assertion(ReqJson.summary.total == 0),
    assertion(ReqJson.summary.provenanceStubs == 0).

test(type_coverage_counts_provenance_stubs_apart_from_facts, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-GEN-SOURCE-SYMBOLS-SRC-STUB-TS', "Source module: stub", active,
        [fact_kind=meta, tags=['bootstrap:provenance-stub']]),
    assert_fixture_entity(fact, 'FACT-GEN-REPO-LAYOUT-SRC', "Repository layout: src directory", active,
        [fact_kind=meta, tags=['bootstrap:provenance-stub']]),
    assert_fixture_entity(fact, 'FACT-STUB-NOTE', "Uploads retry three times", active,
        [fact_kind=observation, tags=[uploads]]),
    assert_fixture_entity(req, 'REQ-STUB-UPLOAD', "Uploads retry", open, []),
    coverage_report_json(type, [], true, true, 100, 0, JsonString),
    atom_json_dict(JsonString, Json, []),
    member(FactRow, Json.rows),
    FactRow.get(type) == "fact",
    assertion(FactRow.get(count) == 1),
    assertion(Json.summary.get(provenanceStubs) == 2).

:- end_tests(discovery_provenance_stubs).

:- begin_tests(discovery_search_answer_verdicts).

search_answer_verdict_for(ReqId, Verdict, Scope) :-
    discovery:search_answer_verdicts_json([ReqId], JsonString),
    atom_json_dict(JsonString, Json, []),
    Json.requirements = [Verdict],
    Scope = Json.scope.

test(rule_contradiction_names_the_other_requirement_from_either_side, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_rule_requirement_pair(customer, customer),
    search_answer_verdict_for('REQ-RULE-DENY', Deny, Scope),
    assertion(Deny.id == "REQ-RULE-DENY"),
    assertion(Deny.contradictions = [_{
        kind: "rule",
        status: "contradiction",
        with: "REQ-RULE-ALLOW",
        facts: ["FACT-RULE-DENY", "FACT-RULE-ALLOW"],
        reason: "Rule conflict (contradiction) between REQ-RULE-ALLOW and REQ-RULE-DENY"
    }]),
    assertion(is_dict(Scope)),
    search_answer_verdict_for('REQ-RULE-ALLOW', Allow, _),
    assertion(Allow.contradictions = [_{kind: "rule", status: "contradiction", with: "REQ-RULE-DENY", facts: ["FACT-RULE-ALLOW", "FACT-RULE-DENY"], reason: _}]).

test(rule_overlap_is_reported_as_unresolved, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_rule_requirement_pair(customer, premium_customer),
    search_answer_verdict_for('REQ-RULE-ALLOW', Allow, _),
    assertion(Allow.contradictions = [_{kind: "rule", status: "unresolved", with: "REQ-RULE-DENY", facts: _, reason: _}]).

test(unknown_requirement_has_no_findings, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    search_answer_verdict_for('REQ-DOES-NOT-EXIST', Verdict, _),
    assertion(Verdict.contradictions == []),
    assertion(Verdict.scenarios == []),
    assertion(Verdict.forbids == []),
    assertion(Verdict.inventory.status == "unknown").

:- end_tests(discovery_search_answer_verdicts).

:- begin_tests(checks_coverage_gaps).

test(check_all_aggregates_empty_kb, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    check_all(Violations),
    assertion(Violations.must_priority_coverage == []),
    assertion(Violations.symbol_coverage == []),
    assertion(Violations.symbol_traceability == []),
    assertion(Violations.no_dangling_refs == []),
    assertion(Violations.no_cycles == []),
    assertion(Violations.required_fields == []).

test(check_all_json_with_options_serializes_dict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ADR-NEEDED', "ADR needed req", open, []),
    assert_fixture_entity(symbol, 'SYM-ADR-NEEDED', "ADR needed symbol", active, []),
    kb_assert_relationship(implements, 'SYM-ADR-NEEDED', 'REQ-ADR-NEEDED', []),
    checks:check_all_with_options(Violations, true),
    member(violation('symbol-traceability', 'SYM-ADR-NEEDED', "Symbol has no ADR constraint.", _, _), Violations.symbol_traceability),
    checks:check_all_json_with_options(Json, true),
    atom_json_dict(Json, JsonDict, []),
    ViolationsJson = JsonDict.get(symbol_traceability),
    member(Row, ViolationsJson),
    assertion(Row.get(entityId) == "SYM-ADR-NEEDED"),
    assertion(Row.get(description) == "Symbol has no ADR constraint.").

test(check_all_json_file_writes_the_answer_json, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ADR-NEEDED', "ADR needed req", open, []),
    assert_fixture_entity(symbol, 'SYM-ADR-NEEDED', "ADR needed symbol", active, []),
    kb_assert_relationship(implements, 'SYM-ADR-NEEDED', 'REQ-ADR-NEEDED', []),
    checks:check_all_json_with_options(Json, true),
    tmp_file(kibi_check_result, Path),
    checks:check_all_json_file(Path, true),
    read_file_to_string(Path, FileJson, [encoding(utf8)]),
    delete_file(Path),
    assertion(FileJson == Json),
    atom_json_dict(FileJson, JsonDict, []),
    member(Row, JsonDict.get(symbol_traceability)),
    assertion(Row.get(entityId) == "SYM-ADR-NEEDED").

test(check_selected_json_file_writes_the_selected_rules, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ADR-NEEDED', "ADR needed req", open, []),
    assert_fixture_entity(symbol, 'SYM-ADR-NEEDED', "ADR needed symbol", active, []),
    kb_assert_relationship(implements, 'SYM-ADR-NEEDED', 'REQ-ADR-NEEDED', []),
    checks:check_selected_json(['no-dangling-refs'], Json),
    tmp_file(kibi_check_selected, Path),
    checks:check_selected_json_file(['no-dangling-refs'], Path),
    read_file_to_string(Path, FileJson, [encoding(utf8)]),
    delete_file(Path),
    assertion(FileJson == Json),
    atom_json_dict(FileJson, JsonDict, []),
    assertion(JsonDict.get(no_dangling_refs) == []),
    assertion(JsonDict.get(symbol_traceability) == []).

test(check_all_json_transport_writes_the_file_when_it_can, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ADR-NEEDED', "ADR needed req", open, []),
    assert_fixture_entity(symbol, 'SYM-ADR-NEEDED', "ADR needed symbol", active, []),
    kb_assert_relationship(implements, 'SYM-ADR-NEEDED', 'REQ-ADR-NEEDED', []),
    checks:check_all_json_with_options(Json, true),
    tmp_file(kibi_check_transport, Path),
    checks:check_all_json_transport(Path, true, Transport, Answer),
    read_file_to_string(Path, FileJson, [encoding(utf8)]),
    delete_file(Path),
    assertion(Transport == file),
    assertion(Answer == ''),
    assertion(FileJson == Json).

test(check_all_json_transport_answers_without_a_file, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ADR-NEEDED', "ADR needed req", open, []),
    assert_fixture_entity(symbol, 'SYM-ADR-NEEDED', "ADR needed symbol", active, []),
    kb_assert_relationship(implements, 'SYM-ADR-NEEDED', 'REQ-ADR-NEEDED', []),
    checks:check_all_json_with_options(Json, true),
    checks:check_all_json_transport(none, true, Transport, Answer),
    assertion(Transport == answer),
    assertion(Answer == Json).

test(check_all_json_transport_answers_when_the_file_cannot_be_written, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ADR-NEEDED', "ADR needed req", open, []),
    checks:check_all_json_with_options(Json, false),
    tmp_file(kibi_check_missing_dir, Dir),
    directory_file_path(Dir, 'violations.json', Path),
    checks:check_all_json_transport(Path, false, Transport, Answer),
    assertion(Transport == answer),
    assertion(Answer == Json),
    assertion(\+ exists_file(Path)).

test(check_all_json_transport_rethrows_errors_that_are_not_about_the_file,
     [setup(setup_kb), cleanup(cleanup_kb), error(type_error(_, 42))]) :-
    checks:check_all_json_transport(42, false, _, _).

test(check_selected_json_transport_writes_or_answers_the_selected_rules, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-ADR-NEEDED', "ADR needed req", open, []),
    checks:check_selected_json(['no-dangling-refs'], Json),
    tmp_file(kibi_check_selected_transport, Path),
    checks:check_selected_json_transport(['no-dangling-refs'], Path, FileTransport, FileAnswer),
    read_file_to_string(Path, FileJson, [encoding(utf8)]),
    delete_file(Path),
    assertion(FileTransport-FileAnswer == file-''),
    assertion(FileJson == Json),
    checks:check_selected_json_transport(['no-dangling-refs'], none, Transport, Answer),
    assertion(Transport-Answer == answer-Json).

test(check_rule_verifiability_normalizes_typed_schema_reference, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    rule_fixture_json(oblige, typed_schema_reference, RuleJson),
    assert_fixture_entity(fact, 'FACT-RULE-SCHEMA-TYPED', "Typed rule schema", active, [
        fact_kind=rule_schema,
        rule_name="kibi.logic.v1",
        argument_names=["rule_ir"],
        argument_types=["logic_ir"]
    ]),
    assert_fixture_entity(fact, 'FACT-RULE-TYPED', "Rule with typed schema reference", active, [
        fact_kind=rule,
        rule_ir=RuleJson,
        rule_hash="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        rule_schema_id="FACT-RULE-SCHEMA-TYPED",
        rule_name="kibi.logic.v1",
        semantic_key="typed_schema_reference",
        claim_key="CLAIM-EEEEEEEEEEEEEEEE",
        claim_text="A typed rule schema reference remains verifiable",
        claim_span_start=0,
        claim_span_end=58
    ]),
    kb_entity('FACT-RULE-TYPED', fact, StoredProps),
    memberchk(rule_schema_id=StoredSchemaId, StoredProps),
    assertion(StoredSchemaId = ^^("FACT-RULE-SCHEMA-TYPED", _)),
    assert_fixture_entity(req, 'REQ-RULE-TYPED', "Requirement with typed rule", open, []),
    kb_assert_relationship(requires_rule, 'REQ-RULE-TYPED', 'FACT-RULE-TYPED', []),
    check_rule_verifiability(Violations),
    assertion(Violations == []).

test(check_rule_verifiability_normalizes_typed_invalid_schema_reference, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    rule_fixture_json(oblige, typed_invalid_schema_reference, RuleJson),
    assert_fixture_entity(fact, 'FACT-NOT-RULE-SCHEMA-TYPED', "Typed non-schema fact", active, [
        fact_kind=observation
    ]),
    assert_fixture_entity(fact, 'FACT-RULE-INVALID-TYPED', "Rule with typed invalid schema reference", active, [
        fact_kind=rule,
        rule_ir=RuleJson,
        rule_hash="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        rule_schema_id="FACT-NOT-RULE-SCHEMA-TYPED",
        rule_name="kibi.logic.v1",
        semantic_key="typed_invalid_schema_reference",
        claim_key="CLAIM-FFFFFFFFFFFFFFFF",
        claim_text="A typed rule schema reference identifies the schema kind",
        claim_span_start=0,
        claim_span_end=62
    ]),
    assert_fixture_entity(req, 'REQ-RULE-INVALID-TYPED', "Requirement with typed invalid rule", open, []),
    kb_assert_relationship(requires_rule, 'REQ-RULE-INVALID-TYPED', 'FACT-RULE-INVALID-TYPED', []),
    check_rule_verifiability(Violations),
    member(violation('rule-verifiability', 'REQ-RULE-INVALID-TYPED', Description, _, _), Violations),
    assertion(sub_string(Description, _, _, _, "FACT-NOT-RULE-SCHEMA-TYPED, which is not a rule_schema fact")).

test(check_must_priority_coverage_reports_missing_scenario_semantics, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-MUST-NO-SCENARIO', "Must req without scenario", active, [priority=must]),
    assert_fixture_entity(test, 'TEST-MUST-NO-SCENARIO', "Direct validating test", active, []),
    kb_assert_relationship(validates, 'TEST-MUST-NO-SCENARIO', 'REQ-MUST-NO-SCENARIO', []),
    check_must_priority_coverage(Violations),
    member(
        violation(
            'must-priority-coverage',
            'REQ-MUST-NO-SCENARIO',
            "Must-priority requirement lacks scenario coverage",
            "Create scenario that specifies this requirement",
            'kb.plt'
        ),
        Violations
    ).

test(coverage_gap_reason_text_mappings_are_stable) :-
    checks:coverage_gap_desc(missing_test, DescTest),
    checks:coverage_gap_desc(missing_scenario_and_test, DescBoth),
    checks:coverage_gap_suggestion(missing_test, SuggestTest),
    checks:coverage_gap_suggestion(missing_scenario_and_test, SuggestBoth),
    assertion(DescTest == "Must-priority requirement lacks test coverage"),
    assertion(DescBoth == "Must-priority requirement lacks scenario and test coverage"),
    assertion(SuggestTest == "Create test that validates this requirement"),
    assertion(SuggestBoth == "Create scenario that specifies and test that validates this requirement").

test(check_no_dangling_refs_reports_missing_from_and_to_entities, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-REAL', "Existing req", active, []),
    assert_raw_relationship(verified_by, 'REQ-MISSING-FROM', 'REQ-REAL'),
    assert_raw_relationship(verified_by, 'REQ-REAL', 'REQ-MISSING-TO'),
    check_no_dangling_refs(Violations),
    member(violation('no-dangling-refs', 'REQ-MISSING-FROM', "Relationship references non-existent entity: REQ-MISSING-FROM", _, ""), Violations),
    member(violation('no-dangling-refs', 'REQ-MISSING-TO', "Relationship references non-existent entity: REQ-MISSING-TO", _, ""), Violations).

test(check_required_fields_reports_each_missing_field_and_empty_source, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_raw_entity(req, 'REQ-RAW-MISSING', [
        id='REQ-RAW-MISSING',
        created_at="2026-05-01T00:00:00Z",
        updated_at="2026-05-01T00:00:00Z"
    ]),
    check_required_fields(Violations),
    member(violation('required-fields', 'REQ-RAW-MISSING', "Missing required field: title", "Add title to entity definition", ""), Violations),
    member(violation('required-fields', 'REQ-RAW-MISSING', "Missing required field: status", "Add status to entity definition", ""), Violations),
    member(violation('required-fields', 'REQ-RAW-MISSING', "Missing required field: source", "Add source to entity definition", ""), Violations).

test(check_no_cycles_reports_self_cycle_and_formats_source_name, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-SELF-CYCLE', "Self cycle req", active, [source="docs/requirements/REQ-SELF-CYCLE.md"]),
    kb_assert_relationship(depends_on, 'REQ-SELF-CYCLE', 'REQ-SELF-CYCLE', []),
    check_no_cycles([violation('no-cycles', 'REQ-SELF-CYCLE', Description, _, 'REQ-SELF-CYCLE.md')]),
    assertion(sub_string(Description, _, _, _, "REQ-SELF-CYCLE.md → REQ-SELF-CYCLE.md")).

test(check_no_cycles_deduplicates_equivalent_cycles, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-CYCLE-A', "Cycle A", active, []),
    assert_fixture_entity(req, 'REQ-CYCLE-B', "Cycle B", active, []),
    kb_assert_relationship(depends_on, 'REQ-CYCLE-A', 'REQ-CYCLE-B', []),
    kb_assert_relationship(depends_on, 'REQ-CYCLE-B', 'REQ-CYCLE-A', []),
    check_no_cycles(Violations),
    length(Violations, 1).

test(check_deprecated_adrs_reports_missing_successor, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(adr, 'ADR-DEPRECATED', "Deprecated ADR", deprecated, []),
    check_deprecated_adrs([violation('deprecated-adr-no-successor', 'ADR-DEPRECATED', _, Suggestion, _)]),
    assertion(sub_string(Suggestion, _, _, _, "ADR-DEPRECATED")).

test(check_domain_contradictions_wraps_conflict_reason, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_contradicting_requirement_pair('REQ-CONFLICT-A', 10, 'REQ-CONFLICT-B', 20),
    check_domain_contradictions(Violations),
    member(violation('domain-contradictions', "REQ-CONFLICT-A/REQ-CONFLICT-B", Description, _, ""), Violations),
    assertion(sub_string(Description, _, _, _, "rate_limit")),
    check_domain_contradiction_witnesses([Witness]),
    assertion(Witness.kind == strict_property),
    assertion(Witness.status == contradiction),
    assertion(Witness.subjectKey == 'api.quota'),
    assertion(Witness.propertyKey == rate_limit),
    assertion(Witness.left.factId == 'FACT-CONFLICT-A'),
    assertion(Witness.left.factSource == 'test://kb.plt'),
    assertion(Witness.left.claimKey == 'CLAIM-AAAAAAAAAAAAAAAA'),
    assertion(Witness.left.term.value == 10),
    assertion(Witness.right.factId == 'FACT-CONFLICT-B'),
    assertion(Witness.right.claimKey == 'CLAIM-BBBBBBBBBBBBBBBB'),
    assertion(Witness.right.term.value == 20),
    checks:check_all_json(Json),
    atom_json_dict(Json, Dict, [value_string_as(atom)]),
    Dict.domain_contradictions = [JsonViolation],
    JsonViolation.evidence.witnesses = [JsonWitness],
    assertion(JsonWitness.left.factId == 'FACT-CONFLICT-A'),
    assertion(JsonWitness.right.factId == 'FACT-CONFLICT-B').

test(check_domain_contradictions_and_witnesses_returns_matching_evidence, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_contradicting_requirement_pair('REQ-CONFLICT-A', 10, 'REQ-CONFLICT-B', 20),
    checks:check_domain_contradictions_and_witnesses(Violations, Witnesses),
    Violations = [violation('domain-contradictions', "REQ-CONFLICT-A/REQ-CONFLICT-B", _, _, "")],
    Witnesses = [Witness],
    assertion(Witness.kind == strict_property),
    assertion(Witness.status == contradiction).

test(rule_contradiction_witness_is_source_bound_and_blocks_proof, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_rule_requirement_pair(customer, customer),
    check_domain_contradiction_witnesses([Witness]),
    assertion(Witness.kind == rule),
    assertion(Witness.status == contradiction),
    assertion(Witness.left.requirementId == 'REQ-RULE-ALLOW'),
    assertion(Witness.left.factId == 'FACT-RULE-ALLOW'),
    assertion(Witness.left.claimKey == 'CLAIM-CCCCCCCCCCCCCCCC'),
    assertion(Witness.left.claimSpan.start == 0),
    assertion(Witness.left.claimSpan.end == 37),
    assertion(Witness.right.requirementId == 'REQ-RULE-DENY'),
    assertion(Witness.right.factId == 'FACT-RULE-DENY'),
    assertion(Witness.comparison.modalityA == oblige),
    assertion(Witness.comparison.modalityB == forbid),
    Context = _{contradictionWitnesses:[Witness], contradictions:[]},
    requirement_proof:contradiction_stage('REQ-RULE-ALLOW', passed, Context, Stage),
    assertion(Stage.status == blocked),
    assertion(Stage.outcome == conflict_found),
    assertion(Stage.conflicts == [Witness]).

test(rule_overlap_witness_remains_unresolved_in_requirement_proof, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_rule_requirement_pair(customer, premium_customer),
    check_domain_contradiction_witnesses([Witness]),
    assertion(Witness.kind == rule),
    assertion(Witness.status == unresolved),
    assertion(Witness.comparison.bodyA \== Witness.comparison.bodyB),
    check_domain_contradictions(Violations),
    member(violation('domain-contradictions', "REQ-RULE-ALLOW/REQ-RULE-DENY", Description, _, ""), Violations),
    assertion(sub_string(Description, _, _, _, "unresolved")),
    Context = _{contradictionWitnesses:[Witness], contradictions:Violations},
    requirement_proof:contradiction_stage('REQ-RULE-ALLOW', passed, Context, Stage),
    assertion(Stage.status == unresolved),
    assertion(Stage.outcome == analysis_incomplete),
    assertion(Stage.conflicts == [Witness]).

test(check_strict_req_fact_pairing_reports_missing_property_counterpart, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-SUBJECT-ONLY', "Subject only", active, [fact_kind=subject, subject_key="checkout"]),
    assert_fixture_entity(req, 'REQ-SUBJECT-ONLY', "Subject only req", open, []),
    kb_assert_relationship(constrains, 'REQ-SUBJECT-ONLY', 'FACT-SUBJECT-ONLY', []),
    check_strict_req_fact_pairing([violation('strict-req-fact-pairing', 'REQ-SUBJECT-ONLY', Description, Suggestion, 'kb.plt')]),
    assertion(sub_string(Description, _, _, _, "has no matching strict requires_property fact")),
    assertion(Suggestion == "Add a property_value fact via requires_property for the same subject_key, or link requires_predicate to a fact_kind: predicate fact about that subject_key (its subject argument or its subject_key)").

test(check_strict_req_fact_pairing_accepts_predicate_about_the_subject, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-SUBJECT-PRED', "Autosave subject", active, [fact_kind=subject, subject_key="editor.autosave"]),
    assert_fixture_entity(fact, 'FACT-PRED-AUTOSAVE', "Commit on navigation", active, [fact_kind=predicate, predicate_name="commit_action", predicate_namespace="default", predicate_args=["editor.autosave", "navigation", "changes"], polarity=assert, canonical_key="commit_action(editor.autosave,navigation,changes)"]),
    assert_fixture_entity(req, 'REQ-SUBJECT-PRED', "Autosave req", open, []),
    kb_assert_relationship(constrains, 'REQ-SUBJECT-PRED', 'FACT-SUBJECT-PRED', []),
    kb_assert_relationship(requires_predicate, 'REQ-SUBJECT-PRED', 'FACT-PRED-AUTOSAVE', []),
    check_strict_req_fact_pairing(Violations),
    assertion(\+ member(violation('strict-req-fact-pairing', 'REQ-SUBJECT-PRED', _, _, _), Violations)),
    check_strict_readiness(Readiness),
    assertion(\+ member(violation('strict-readiness', 'REQ-SUBJECT-PRED', _, _, _), Readiness)).

test(check_strict_req_fact_pairing_reports_predicate_about_another_subject, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-SUBJECT-OTHER', "Autosave subject", active, [fact_kind=subject, subject_key="editor.autosave"]),
    assert_fixture_entity(fact, 'FACT-PRED-OTHER', "Commit on navigation", active, [fact_kind=predicate, predicate_name="commit_action", predicate_namespace="default", predicate_args=["editor", "navigation", "changes"], polarity=assert, canonical_key="commit_action(editor,navigation,changes)"]),
    assert_fixture_entity(req, 'REQ-SUBJECT-OTHER', "Autosave req", open, []),
    kb_assert_relationship(constrains, 'REQ-SUBJECT-OTHER', 'FACT-SUBJECT-OTHER', []),
    kb_assert_relationship(requires_predicate, 'REQ-SUBJECT-OTHER', 'FACT-PRED-OTHER', []),
    check_strict_req_fact_pairing(Violations),
    member(violation('strict-req-fact-pairing', 'REQ-SUBJECT-OTHER', Description, _, _), Violations),
    assertion(sub_string(Description, _, _, _, "no requires_predicate fact about that subject")),
    check_strict_readiness(Readiness),
    findall(D, member(violation('strict-readiness', 'REQ-SUBJECT-OTHER', D, _, _), Readiness), [ReadinessDescription]),
    assertion(sub_string(ReadinessDescription, _, _, _, "not-ready (has-subject)")).

test(check_strict_req_fact_pairing_accepts_predicate_subject_key, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-SUBJECT-PERM', "Archive subject", active, [fact_kind=subject, subject_key="pages.archive"]),
    assert_fixture_entity(fact, 'FACT-PRED-PERM', "Guests may not delete pages", active, [fact_kind=predicate, predicate_name="permission_rule", predicate_namespace="default", predicate_args=["guest", "delete", "page", "deny"], polarity=deny, canonical_key="permission_rule(guest,delete,page,deny)", subject_key="pages.archive"]),
    assert_fixture_entity(req, 'REQ-SUBJECT-PERM', "Archive req", open, []),
    kb_assert_relationship(constrains, 'REQ-SUBJECT-PERM', 'FACT-SUBJECT-PERM', []),
    kb_assert_relationship(requires_predicate, 'REQ-SUBJECT-PERM', 'FACT-PRED-PERM', []),
    check_strict_req_fact_pairing(Violations),
    assertion(\+ member(violation('strict-req-fact-pairing', 'REQ-SUBJECT-PERM', _, _, _), Violations)),
    check_strict_readiness(Readiness),
    assertion(\+ member(violation('strict-readiness', 'REQ-SUBJECT-PERM', _, _, _), Readiness)).

test(check_strict_req_fact_pairing_reads_subject_key_before_first_argument, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-SUBJECT-KEYED', "Autosave subject", active, [fact_kind=subject, subject_key="editor.autosave"]),
    assert_fixture_entity(fact, 'FACT-PRED-KEYED', "Commit on navigation", active, [fact_kind=predicate, predicate_name="commit_action", predicate_namespace="default", predicate_args=["editor.autosave", "navigation", "changes"], polarity=assert, canonical_key="commit_action(editor.autosave,navigation,changes)", subject_key="editor.toolbar"]),
    assert_fixture_entity(req, 'REQ-SUBJECT-KEYED', "Autosave req", open, []),
    kb_assert_relationship(constrains, 'REQ-SUBJECT-KEYED', 'FACT-SUBJECT-KEYED', []),
    kb_assert_relationship(requires_predicate, 'REQ-SUBJECT-KEYED', 'FACT-PRED-KEYED', []),
    check_strict_req_fact_pairing(Violations),
    member(violation('strict-req-fact-pairing', 'REQ-SUBJECT-KEYED', Description, _, _), Violations),
    assertion(sub_string(Description, _, _, _, "no requires_predicate fact about that subject")).

test(check_strict_req_fact_pairing_accepts_named_subject_argument, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-SCHEMA-FALLBACK', "Predicate schema: fallback/3", active, [
        fact_kind=predicate_schema,
        predicate_name="fallback_to",
        predicate_namespace="default",
        predicate_arity=3,
        argument_names=["condition", "subject", "fallback"],
        argument_types=["condition", "entity", "behavior"]
    ]),
    assert_fixture_entity(fact, 'FACT-SUBJECT-FALLBACK', "Cache subject", active, [fact_kind=subject, subject_key="pages.cache"]),
    assert_fixture_entity(fact, 'FACT-PRED-FALLBACK', "Cache falls back", active, [fact_kind=predicate, predicate_name="fallback_to", predicate_namespace="default", predicate_args=["offline", "pages.cache", "stored_copy"], polarity=assert, canonical_key="fallback_to(offline,pages.cache,stored_copy)"]),
    assert_fixture_entity(fact, 'FACT-PRED-FALLBACK-FIRST', "Offline falls back", active, [fact_kind=predicate, predicate_name="fallback_to", predicate_namespace="default", predicate_args=["pages.cache", "offline", "stored_copy"], polarity=assert, canonical_key="fallback_to(pages.cache,offline,stored_copy)"]),
    assert_fixture_entity(req, 'REQ-SUBJECT-FALLBACK', "Cache req", open, []),
    assert_fixture_entity(req, 'REQ-SUBJECT-FALLBACK-FIRST', "Cache req first", open, []),
    kb_assert_relationship(constrains, 'REQ-SUBJECT-FALLBACK', 'FACT-SUBJECT-FALLBACK', []),
    kb_assert_relationship(requires_predicate, 'REQ-SUBJECT-FALLBACK', 'FACT-PRED-FALLBACK', []),
    kb_assert_relationship(constrains, 'REQ-SUBJECT-FALLBACK-FIRST', 'FACT-SUBJECT-FALLBACK', []),
    kb_assert_relationship(requires_predicate, 'REQ-SUBJECT-FALLBACK-FIRST', 'FACT-PRED-FALLBACK-FIRST', []),
    check_strict_req_fact_pairing(Violations),
    assertion(\+ member(violation('strict-req-fact-pairing', 'REQ-SUBJECT-FALLBACK', _, _, _), Violations)),
    assertion(member(violation('strict-req-fact-pairing', 'REQ-SUBJECT-FALLBACK-FIRST', _, _, _), Violations)),
    check_strict_readiness(Readiness),
    assertion(\+ member(violation('strict-readiness', 'REQ-SUBJECT-FALLBACK', _, _, _), Readiness)).

test(check_strict_req_fact_pairing_reports_missing_subject_counterpart, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-PROP-ONLY', "Property only", active, [fact_kind=property_value, subject_key="checkout", property_key="currency", operator=eq, value_type=string, value_string="usd"]),
    assert_fixture_entity(req, 'REQ-PROP-ONLY', "Property only req", open, []),
    kb_assert_relationship(requires_property, 'REQ-PROP-ONLY', 'FACT-PROP-ONLY', []),
    check_strict_req_fact_pairing([violation('strict-req-fact-pairing', 'REQ-PROP-ONLY', Description, Suggestion, 'kb.plt')]),
    assertion(sub_string(Description, _, _, _, "has no matching strict subject fact via constrains")),
    assertion(Suggestion == "Add a subject fact via constrains for the same subject_key or remove the mismatched requires_property link").

test(check_strict_req_fact_pairing_flags_wrong_fact_kinds_and_legacy_targets, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-OBS-CONSTRAINS', "Observation fact", active, [fact_kind=observation]),
    assert_fixture_entity(fact, 'FACT-LEGACY-PROP', "Legacy fact", active, []),
    assert_fixture_entity(req, 'REQ-WRONG-KINDS', "Wrong kinds req", open, []),
    kb_assert_relationship(constrains, 'REQ-WRONG-KINDS', 'FACT-OBS-CONSTRAINS', []),
    kb_assert_relationship(requires_property, 'REQ-WRONG-KINDS', 'FACT-LEGACY-PROP', []),
    check_strict_req_fact_pairing(Violations),
    member(violation('strict-req-fact-pairing', 'REQ-WRONG-KINDS', DescObservation, _, _), Violations),
    sub_string(DescObservation, _, _, _, "fact_kind=observation"),
    member(violation('strict-req-fact-pairing', 'REQ-WRONG-KINDS', DescLegacy, _, _), Violations),
    sub_string(DescLegacy, _, _, _, "legacy fact without fact_kind").

test(adr_chain_and_current_adr_follow_supersession, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(adr, 'ADR-OLD', "Old ADR", accepted, []),
    assert_fixture_entity(adr, 'ADR-NEW', "New ADR", accepted, []),
    kb_assert_relationship(supersedes, 'ADR-NEW', 'ADR-OLD', []),
    adr_chain('ADR-OLD', ['ADR-OLD', 'ADR-NEW']),
    superseded_by('ADR-OLD', 'ADR-NEW'),
    \+ current_adr('ADR-OLD'),
    current_adr('ADR-NEW').

test(violation_term_to_dict_unwraps_typed_literals_and_atoms) :-
    checks:violation_term_to_dict(
        violation(
            'strict-fact-shape',
            '^^'('REQ-TYPED', 'http://www.w3.org/2001/XMLSchema#string'),
            '^^'("Typed description", 'http://www.w3.org/2001/XMLSchema#string'),
            literal(type('http://www.w3.org/2001/XMLSchema#string', 'Typed suggestion')),
            example_source
        ),
        JsonDict
    ),
    assertion(JsonDict.get(entityId) == "REQ-TYPED"),
    assertion(JsonDict.get(description) == "Typed description"),
    assertion(JsonDict.get(suggestion) == "Typed suggestion"),
    assertion(JsonDict.get(source) == "example_source").

test(check_all_json_serializes_the_entrypoint, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    checks:check_all_json(Json),
    atom_json_dict(Json, Dict, []),
    assertion(Dict.get(no_dangling_refs) == []).

test(value_type_matching_covers_all_value_kinds) :-
    checks:value_type_matches_field(string, [value_string="x"]),
    checks:value_type_matches_field(int, [value_int=1]),
    checks:value_type_matches_field(number, [value_number=1.5]),
    checks:value_type_matches_field(bool, [value_bool=true]).

test(violation_text_and_id_fallback_convert_compounds_to_strings) :-
    checks:violation_text(foo(bar), Text),
    checks:violation_id_text(foo(bar), IdText),
    assertion(Text == "foo(bar)"),
    assertion(IdText == "foo(bar)").

test(symbol_traceability_reports_mixed_role_leftovers, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-MIXED-ROLE', "Mixed role req", active, []),
    assert_fixture_entity(test, 'TEST-MIXED-ROLE', "Mixed role test", active, []),
    assert_fixture_entity(symbol, 'SYM-MIXED-ROLE', "Mixed role symbol", active, []),
    kb_assert_relationship(implements, 'SYM-MIXED-ROLE', 'REQ-MIXED-ROLE', []),
    assert_raw_relationship(executable_for, 'SYM-MIXED-ROLE', 'TEST-MIXED-ROLE'),
    check_symbol_traceability(false, Violations),
    member(violation('symbol-traceability', 'SYM-MIXED-ROLE', Description, _, _), Violations),
    sub_string(Description, _, _, _, "mixes executable_for").

test(proof_contract_symbols_reports_unresolved_type_shape_and_source_mismatch, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ContractUnresolved = _{
        version: 'kibi.proof-contract.v1',
        integration: 'self-proof',
        required_proofs: [_{symbol_id: 'SYM-MISSING-PROOF', target: default}],
        success_policy: all_required_first_attempt
    },
    atom_json_dict(UnresolvedAtom, ContractUnresolved, []),
    atom_string(UnresolvedAtom, UnresolvedJson),
    assert_fixture_entity(test, 'TEST-CONTRACT-UNRESOLVED', "Unresolved proofs", active, [
        verification_scope=end_to_end,
        proof_contract=UnresolvedJson
    ]),
    ContractShape = _{
        version: 'kibi.proof-contract.v1',
        integration: 'self-proof',
        required_proofs: [_{symbol_id: 'SYM-CONTRACT-SHAPE', target: default}],
        success_policy: all_required_first_attempt
    },
    atom_json_dict(ShapeAtom, ContractShape, []),
    atom_string(ShapeAtom, ShapeJson),
    assert_fixture_entity(symbol, 'SYM-CONTRACT-SHAPE', "Shape proof", active, [
        symbol_role='type-shape',
        sourceFile="src/shape.ts"
    ]),
    assert_fixture_entity(test, 'TEST-CONTRACT-SHAPE', "Shape proofs", active, [
        verification_scope=end_to_end,
        proof_contract=ShapeJson
    ]),
    ContractBind = _{
        version: 'kibi.proof-contract.v1',
        integration: 'self-proof',
        required_proofs: [_{symbol_id: 'SYM-CONTRACT-BIND', target: default}],
        success_policy: all_required_first_attempt
    },
    Bindings = [_{symbol_id: 'SYM-CONTRACT-BIND', target: default, source_file: "tests/wrong.spec.ts"}],
    atom_json_dict(BindContractAtom, ContractBind, []),
    atom_string(BindContractAtom, BindContractJson),
    atom_json_dict(BindAtom, Bindings, []),
    atom_string(BindAtom, BindJson),
    assert_fixture_entity(symbol, 'SYM-CONTRACT-BIND', "Bound proof", active, [
        sourceFile="tests/right.spec.ts"
    ]),
    assert_fixture_entity(test, 'TEST-CONTRACT-BIND', "Bound proofs", active, [
        verification_scope=end_to_end,
        proof_contract=BindContractJson,
        proof_bindings=BindJson
    ]),
    check_proof_contract_symbols(Violations),
    member(violation('proof-contract-symbols', 'TEST-CONTRACT-UNRESOLVED', UnresolvedDesc, _, _), Violations),
    sub_string(UnresolvedDesc, _, _, _, "unresolved"),
    member(violation('proof-contract-symbols', 'TEST-CONTRACT-SHAPE', ShapeDesc, _, _), Violations),
    sub_string(ShapeDesc, _, _, _, "type-shape"),
    member(violation('proof-contract-symbols', 'TEST-CONTRACT-BIND', BindDesc, _, _), Violations),
    sub_string(BindDesc, _, _, _, "source_file").

test(superseded_requirement_open_requires_closed_status, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-OLD-OPEN', "Old open", open, []),
    assert_fixture_entity(req, 'REQ-OLD-CLOSED', "Old closed", closed, []),
    assert_fixture_entity(req, 'REQ-NEW', "New", open, []),
    assert_fixture_entity(req, 'REQ-NEWER', "Newer", open, []),
    kb_assert_relationship(supersedes, 'REQ-NEW', 'REQ-OLD-OPEN', []),
    kb_assert_relationship(supersedes, 'REQ-NEWER', 'REQ-OLD-OPEN', []),
    kb_assert_relationship(supersedes, 'REQ-NEW', 'REQ-OLD-CLOSED', []),
    check_superseded_requirement_open(Violations),
    Violations = [violation('superseded-requirement-open', 'REQ-OLD-OPEN', Description, Suggestion, _, Evidence)],
    assertion(Evidence.supersededBy == ['REQ-NEW', 'REQ-NEWER']),
    assertion(Evidence.status == open),
    assertion(sub_string(Description, _, _, _, "superseded by REQ-NEW, REQ-NEWER but its status is open")),
    assertion(sub_string(Suggestion, _, _, _, "close_superseded_requirements")),
    % Closing the requirement clears the finding.
    kb_assert_entity(req, [id='REQ-OLD-OPEN', title="Old open", status=closed,
        created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
        source="test://kb.plt"]),
    check_superseded_requirement_open(After),
    assertion(After == []).

test(superseded_requirement_open_reports_each_cycle_once, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-LOOP-A', "Loop A", open, []),
    assert_fixture_entity(req, 'REQ-LOOP-B', "Loop B", open, []),
    assert_fixture_entity(req, 'REQ-LOOP-C', "Loop C", open, []),
    assert_fixture_entity(req, 'REQ-TAIL', "Tail", open, []),
    kb_assert_relationship(supersedes, 'REQ-LOOP-A', 'REQ-LOOP-B', []),
    kb_assert_relationship(supersedes, 'REQ-LOOP-B', 'REQ-LOOP-C', []),
    kb_assert_relationship(supersedes, 'REQ-LOOP-C', 'REQ-LOOP-A', []),
    kb_assert_relationship(supersedes, 'REQ-LOOP-C', 'REQ-TAIL', []),
    check_superseded_requirement_open(Violations),
    findall(Id, member(violation(_, Id, _, _, _, _), Violations), Ids),
    % One cycle finding on its first member, plus the open requirement the
    % cycle supersedes; cycle members are not reported again as open.
    assertion(Ids == ['REQ-LOOP-A', 'REQ-TAIL']),
    member(violation(_, 'REQ-LOOP-A', Description, _, _, Evidence), Violations),
    assertion(Evidence.cycle == ['REQ-LOOP-A', 'REQ-LOOP-B', 'REQ-LOOP-C']),
    assertion(length(Evidence.edges, 3)),
    assertion(sub_string(Description, 0, _, _, "Supersession cycle: REQ-LOOP-A, REQ-LOOP-B, REQ-LOOP-C")),
    % no-cycles follows depends_on only, so the cycle is not reported twice.
    check_no_cycles(NoCycles),
    assertion(NoCycles == []).

test(superseded_requirement_open_is_selectable_and_serialized, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-OLD-SEL', "Old", in_progress, []),
    assert_fixture_entity(req, 'REQ-NEW-SEL', "New", open, []),
    kb_assert_relationship(supersedes, 'REQ-NEW-SEL', 'REQ-OLD-SEL', []),
    check_selected_json(['superseded-requirement-open'], Json),
    atom_json_dict(Json, Dict, []),
    Dict.superseded_requirement_open = [Row],
    assertion(Row.entityId == "REQ-OLD-SEL"),
    assertion(Row.evidence.status == "in_progress").

test(symbol_owner_superseded_lists_symbols_without_current_owner, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-RETIRED', "Retired", closed, []),
    assert_fixture_entity(req, 'REQ-DONE', "Done but current", closed, []),
    assert_fixture_entity(req, 'REQ-SUCCESSOR', "Successor", open, []),
    kb_assert_relationship(supersedes, 'REQ-SUCCESSOR', 'REQ-RETIRED', []),
    assert_fixture_entity(symbol, 'SYM-ORPHANED', "orphaned", active, []),
    assert_fixture_entity(symbol, 'SYM-SHARED', "shared", active, []),
    assert_fixture_entity(symbol, 'SYM-DONE', "done", active, []),
    assert_fixture_entity(symbol, 'SYM-GONE', "gone", removed, []),
    kb_assert_relationship(implements, 'SYM-ORPHANED', 'REQ-RETIRED', []),
    kb_assert_relationship(implements, 'SYM-SHARED', 'REQ-RETIRED', []),
    kb_assert_relationship(implements, 'SYM-SHARED', 'REQ-SUCCESSOR', []),
    kb_assert_relationship(implements, 'SYM-DONE', 'REQ-DONE', []),
    kb_assert_relationship(implements, 'SYM-GONE', 'REQ-RETIRED', []),
    check_symbol_owner_superseded(Violations),
    % A closed requirement is done, not retired; removed symbols are ignored.
    Violations = [violation('symbol-owner-superseded', 'SYM-ORPHANED', Description, Suggestion, _, Evidence)],
    assertion(Evidence.owners == ['REQ-RETIRED']),
    assertion(Evidence.replacements == ['REQ-SUCCESSOR']),
    assertion(sub_string(Description, _, _, _, "implements only superseded, deprecated or retired requirements (REQ-RETIRED)")),
    assertion(sub_string(Suggestion, _, _, _, "implements REQ-SUCCESSOR")).

test(symbol_owner_superseded_caps_the_list_with_a_summary, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-RETIRED-CAP', "Retired", closed, []),
    assert_fixture_entity(req, 'REQ-SUCCESSOR-CAP', "Successor", open, []),
    kb_assert_relationship(supersedes, 'REQ-SUCCESSOR-CAP', 'REQ-RETIRED-CAP', []),
    forall(between(1, 27, N),
           (   format(atom(Id), 'SYM-CAP-~|~`0t~d~2+', [N]),
               assert_fixture_entity(symbol, Id, "capped", active, []),
               kb_assert_relationship(implements, Id, 'REQ-RETIRED-CAP', [])
           )),
    check_symbol_owner_superseded(Violations),
    length(Violations, 26),
    last(Violations, violation('symbol-owner-superseded', workspace, Summary, _, _, Evidence)),
    assertion(Evidence.total == 27),
    assertion(Evidence.listed == 25),
    assertion(sub_string(Summary, 0, _, _, "2 more symbol(s)")),
    Violations = [violation(_, First, _, _, _, _)|_],
    assertion(First == 'SYM-CAP-01').

test(adr_unlinked_and_adr_proposed_report_drifting_decisions, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-GOVERNED', "Governed", open, []),
    assert_fixture_entity(adr, 'ADR-LINKED', "Linked", accepted, []),
    assert_fixture_entity(adr, 'ADR-LINKED-FROM-REQ', "Linked from req", accepted, []),
    assert_fixture_entity(adr, 'ADR-ALONE', "Alone", accepted, []),
    assert_fixture_entity(adr, 'ADR-PENDING', "Pending", proposed, []),
    assert_fixture_entity(adr, 'ADR-PENDING-REPLACED', "Pending replaced", proposed, []),
    assert_fixture_entity(symbol, 'SYM-CONSTRAINED', "constrained", active, []),
    kb_assert_relationship(relates_to, 'ADR-LINKED', 'REQ-GOVERNED', []),
    kb_assert_relationship(relates_to, 'REQ-GOVERNED', 'ADR-LINKED-FROM-REQ', []),
    kb_assert_relationship(supersedes, 'ADR-LINKED', 'ADR-PENDING-REPLACED', []),
    % A symbol constraint says where a decision applies, not which intent it serves.
    kb_assert_relationship(constrained_by, 'SYM-CONSTRAINED', 'ADR-ALONE', []),
    check_adr_unlinked(Unlinked),
    findall(Id, member(violation('adr-unlinked', Id, _, _, _), Unlinked), UnlinkedIds),
    assertion(UnlinkedIds == ['ADR-ALONE']),
    check_adr_proposed(Proposed),
    findall(Id, member(violation('adr-proposed', Id, _, _, _), Proposed), ProposedIds),
    assertion(ProposedIds == ['ADR-PENDING']).

related_unmodeled_fixture_modeled_req(ReqId) :-
    assert_fixture_entity(req, ReqId, "Grouped notification per item", open, []),
    assert_fixture_entity(fact, 'FACT-NOTIFY-SUBJECT', "Notification system", active, [
        fact_kind=subject,
        subject_key="notification.system"
    ]),
    assert_fixture_entity(fact, 'FACT-NOTIFY-GROUPING', "Grouping policy", active, [
        fact_kind=property_value,
        subject_key="notification.system",
        property_key="message_grouping_policy",
        operator=eq,
        value_type=string,
        value_string="per_item_recipient_group"
    ]),
    kb_assert_relationship(constrains, ReqId, 'FACT-NOTIFY-SUBJECT', []),
    kb_assert_relationship(requires_property, ReqId, 'FACT-NOTIFY-GROUPING', []).

related_unmodeled_fixture_unresolved_req(ReqId) :-
    Inventory = [
        _{claim_key: 'CLAIM-AAAAAAAA11111111', claim_text: "Messages belong to one conversation per pair of users", role: normative, status: missing, span: _{start: 0, end: 52}},
        _{claim_key: 'CLAIM-BBBBBBBB22222222', claim_text: "A message notification opens the conversation", role: normative, status: missing, span: _{start: 54, end: 99}},
        _{claim_key: 'CLAIM-CCCCCCCC33333333', claim_text: "This keeps the inbox short", role: rationale, status: nonlogical, span: _{start: 101, end: 127}}
    ],
    assert_fixture_entity(req, ReqId, "Conversations per pair of users", open, [
        semantic_inventory=Inventory
    ]).

test(related_requirement_unmodeled_reports_unresolved_ledger_linked_to_modeled_requirement, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    related_unmodeled_fixture_modeled_req('REQ-NOTIFY-GROUPED'),
    related_unmodeled_fixture_unresolved_req('REQ-CONVERSATIONS'),
    kb_assert_relationship(relates_to, 'REQ-CONVERSATIONS', 'REQ-NOTIFY-GROUPED', []),
    check_related_requirement_unmodeled(Violations),
    findall(Id, member(violation('related-requirement-unmodeled', Id, _, _, _, _), Violations), Ids),
    assertion(Ids == ['REQ-CONVERSATIONS']),
    member(violation('related-requirement-unmodeled', 'REQ-CONVERSATIONS', Description, Suggestion, _, _), Violations),
    assertion(sub_string(Description, _, _, _, "2 unmodeled claim(s)")),
    assertion(sub_string(Description, _, _, _, "REQ-NOTIFY-GROUPED")),
    assertion(sub_string(Suggestion, _, _, _, "pair_reviews")).

test(related_requirement_unmodeled_follows_relates_to_in_either_direction, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    related_unmodeled_fixture_modeled_req('REQ-NOTIFY-GROUPED'),
    related_unmodeled_fixture_unresolved_req('REQ-CONVERSATIONS'),
    kb_assert_relationship(relates_to, 'REQ-NOTIFY-GROUPED', 'REQ-CONVERSATIONS', []),
    check_related_requirement_unmodeled(Violations),
    findall(Id, member(violation('related-requirement-unmodeled', Id, _, _, _, _), Violations), Ids),
    assertion(Ids == ['REQ-CONVERSATIONS']).

test(related_requirement_unmodeled_skips_ledgerless_and_superseded_neighbours, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    related_unmodeled_fixture_modeled_req('REQ-NOTIFY-GROUPED'),
    % No ledger at all: strict-readiness owns that lane.
    assert_fixture_entity(req, 'REQ-PROSE-ONLY', "Prose only", open, []),
    kb_assert_relationship(relates_to, 'REQ-PROSE-ONLY', 'REQ-NOTIFY-GROUPED', []),
    % Every proposition modeled or classified as carrying no rule.
    assert_fixture_entity(req, 'REQ-CLASSIFIED', "Classified ledger", open, [
        semantic_inventory=[
            _{claim_key: 'CLAIM-DDDDDDDD44444444', claim_text: "Grouping stays per item", role: normative, status: modeled, span: _{start: 0, end: 23}},
            _{claim_key: 'CLAIM-EEEEEEEE55555555', claim_text: "This keeps it short", role: rationale, status: nonlogical, span: _{start: 25, end: 44}}
        ]
    ]),
    kb_assert_relationship(relates_to, 'REQ-CLASSIFIED', 'REQ-NOTIFY-GROUPED', []),
    check_related_requirement_unmodeled(Before),
    assertion(Before == []),
    % An ontology_gap claim counts like a missing one.
    assert_fixture_entity(req, 'REQ-GAP', "Ontology gap", open, [
        semantic_inventory=[
            _{claim_key: 'CLAIM-FFFFFFFF66666666', claim_text: "Nobody knows yet", role: normative, status: ontology_gap, span: _{start: 0, end: 16}}
        ]
    ]),
    kb_assert_relationship(relates_to, 'REQ-GAP', 'REQ-NOTIFY-GROUPED', []),
    check_related_requirement_unmodeled(Linked),
    findall(Id, member(violation('related-requirement-unmodeled', Id, _, _, _, _), Linked), LinkedIds),
    assertion(LinkedIds == ['REQ-GAP']),
    % Once it supersedes the modeled requirement, the older one is no longer
    % current and the pair is gone.
    kb_assert_relationship(supersedes, 'REQ-GAP', 'REQ-NOTIFY-GROUPED', []),
    check_related_requirement_unmodeled(After),
    assertion(After == []).

:- end_tests(checks_coverage_gaps).

:- begin_tests(kb_wrapper_coverage_gaps).

test(affected_symbols_falls_back_to_empty_list, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-NO-SYMBOLS', "No symbol req", active, []),
    affected_symbols('REQ-NO-SYMBOLS', Symbols),
    assertion(Symbols == []).

test(coverage_gap_reports_missing_scenario_when_direct_test_exists, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-MISSING-SCENARIO', "Req missing scenario", active, [priority=must]),
    assert_fixture_entity(test, 'TEST-DIRECT', "Direct test", active, []),
    kb_assert_relationship(validates, 'TEST-DIRECT', 'REQ-MISSING-SCENARIO', []),
    coverage_gap('REQ-MISSING-SCENARIO', missing_scenario).

test(coverage_gap_reports_missing_test_when_only_scenario_exists, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-MISSING-TEST', "Req missing test", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-ONLY', "Scenario only", active, []),
    kb_assert_relationship(specified_by, 'REQ-MISSING-TEST', 'SCEN-ONLY', []),
    coverage_gap('REQ-MISSING-TEST', missing_test).

test(a_must_requirement_without_a_status_still_owes_coverage, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_raw_entity(req, 'REQ-NO-STATUS', [title="No status", priority=must]),
    assertion(coverage_gap('REQ-NO-STATUS', missing_scenario_and_test)).

test(symbol_has_req_coverage_wraps_production_symbol_coverage, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-COVERED', "Covered req", active, [priority=must]),
    assert_fixture_entity(test, 'TEST-COVERED', "Covered test", active, []),
    assert_fixture_entity(symbol, 'SYM-COVERED', "Covered symbol", active, []),
    kb_assert_relationship(validates, 'TEST-COVERED', 'REQ-COVERED', []),
    kb_assert_relationship(covered_by, 'SYM-COVERED', 'TEST-COVERED', []),
    kb:symbol_has_req_coverage('SYM-COVERED', 'REQ-COVERED').

test(values_conflict_covers_all_operator_pairs) :-
    kb:values_conflict(eq, 1, eq, 2, int),
    kb:values_conflict(eq, 7, neq, 7, int),
    kb:values_conflict(neq, 7, eq, 7, int),
    kb:values_conflict(lte, 2, gte, 3, int),
    kb:values_conflict(gte, 3, lte, 2, int),
    kb:values_conflict(lt, 2, gt, 2, int),
    kb:values_conflict(gt, 2, lt, 2, int),
    kb:values_conflict(lt, 2, gte, 2, int),
    kb:values_conflict(gte, 2, lt, 2, int),
    kb:values_conflict(lte, 2, gt, 3, int),
    kb:values_conflict(gt, 3, lte, 2, int).

test(check_req_contradiction_throws_actionable_error, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_contradicting_requirement_pair('REQ-CHK-A', 5, 'REQ-CHK-B', 6),
    catch(
        check_req_contradiction('REQ-CHK-A'),
        error(kb_contradiction(Pairs), Message),
        ( assertion(Pairs \= []),
          assertion(sub_string(Message, _, _, _, "Conflicts with REQ-CHK-B")) )
    ).

test(preview_upsert_contradiction_refuses_like_the_commit_and_writes_nothing, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_contradicting_requirement_pair('REQ-PREVIEW-A', 5, 'REQ-PREVIEW-B', 6),
    % The staged requirement links the fact that conflicts with REQ-PREVIEW-A.
    Props = [id='REQ-PREVIEW-C', title="Previewed conflicting req", status=open,
             created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
             source="test://kb.plt"],
    Rels = [rel(constrains, 'REQ-PREVIEW-C', 'FACT-CONFLICT-SUBJECT', []),
            rel(requires_property, 'REQ-PREVIEW-C', 'FACT-CONFLICT-B', [])],
    catch(
        (kb_preview_upsert_contradiction(req, Props, Rels), Caught = false),
        error(kb_contradiction(Pairs), Message),
        (assertion(Pairs \= []),
         assertion(sub_string(Message, _, _, _, "Conflicts with REQ-PREVIEW-A")),
         Caught = true)
    ),
    assertion(Caught == true),
    % Rolled back: the staged requirement and its links do not exist.
    assertion(\+ kb_entity('REQ-PREVIEW-C', _, _)),
    assertion(\+ kb_relationship(requires_property, 'REQ-PREVIEW-C', _)),
    % A supersedes edge to the conflicting requirement passes the preview,
    % exactly as it passes the commit, and still writes nothing.
    kb_preview_upsert_contradiction(req, Props,
        [rel(supersedes, 'REQ-PREVIEW-C', 'REQ-PREVIEW-A', [])|Rels]),
    assertion(\+ kb_entity('REQ-PREVIEW-C', _, _)),
    % A fact no requirement is grounded on passes the check.
    kb_preview_upsert_contradiction(fact, [id='FACT-PREVIEW-NOTE', title="Note", status=active,
        fact_kind=observation, created_at="2026-05-01T00:00:00Z",
        updated_at="2026-05-01T00:00:00Z", source="test://kb.plt"], []),
    assertion(\+ kb_entity('FACT-PREVIEW-NOTE', _, _)).

conflict_fact_props(FactId, Claim, Value, [
    id=FactId, title="Conflict fact", status=active, fact_kind=property_value,
    subject_key="api.quota", property_key="rate_limit", operator=eq,
    value_type=int, value_int=Value, claim_key=Claim,
    claim_text="API quota must equal the value",
    created_at="2026-05-01T00:00:00Z", updated_at="2026-05-01T00:00:00Z",
    source="test://kb.plt"]).

test(fact_write_that_makes_its_requirements_contradict_is_refused, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_contradicting_requirement_pair('REQ-FACT-A', 5, 'REQ-FACT-B', 5),
    conflict_fact_props('FACT-CONFLICT-A', "CLAIM-AAAAAAAAAAAAAAAA", 6, Props),
    catch(
        (kb_preview_upsert_contradiction(fact, Props, []), Caught = false),
        error(kb_fact_contradiction(FactId, Conflicts), Message),
        Caught = true
    ),
    assertion(Caught == true),
    assertion(FactId == 'FACT-CONFLICT-A'),
    assertion(Conflicts = [conflict('REQ-FACT-A', 'REQ-FACT-B', _)]),
    assertion(sub_atom(Message, 0, _, _, 'Contradiction detected for fact FACT-CONFLICT-A')),
    assertion(sub_atom(Message, _, _, _, 'REQ-FACT-A conflicts with REQ-FACT-B')),
    assertion(sub_atom(Message, _, _, _, 'kb_apply_plan')),
    % The preview rolled back: the stored value is unchanged.
    once(kb_entity('FACT-CONFLICT-A', fact, Stored)),
    memberchk(value_int=StoredValue, Stored),
    assertion(kb:unwrap_rdf_value(StoredValue, 5)),
    % The commit refuses the same write.
    catch(
        (kb_commit_upsert(fact, Props, [], false, _), Committed = true),
        error(kb_fact_contradiction(_, _), _),
        Committed = false
    ),
    assertion(Committed == false),
    % A skipped check writes it.
    kb_preview_upsert_contradiction(fact, Props, [], true).

test(fact_write_keeps_a_contradiction_the_kb_already_holds, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_contradicting_requirement_pair('REQ-HELD-A', 5, 'REQ-HELD-B', 6),
    % Moving A from 5 to 7 still conflicts with B; the pair is not new, so
    % the write is kb_check's finding, not a refusal.
    conflict_fact_props('FACT-CONFLICT-A', "CLAIM-AAAAAAAAAAAAAAAA", 7, Props),
    kb_preview_upsert_contradiction(fact, Props, []),
    % Settling the pair is accepted too.
    conflict_fact_props('FACT-CONFLICT-A', "CLAIM-AAAAAAAAAAAAAAAA", 6, Settled),
    kb_preview_upsert_contradiction(fact, Settled, []).

test(fact_write_linking_a_new_requirement_is_checked, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_contradicting_requirement_pair('REQ-LINK-A', 5, 'REQ-LINK-B', 5),
    assert_fixture_entity(fact, 'FACT-LINK-NEW', "Linked fact", active, []),
    assert_fixture_entity(req, 'REQ-LINK-C', "Linked req", open, []),
    kb_assert_relationship(constrains, 'REQ-LINK-C', 'FACT-CONFLICT-SUBJECT', []),
    conflict_fact_props('FACT-LINK-NEW', "CLAIM-CCCCCCCCCCCCCCCC", 9, Props),
    catch(
        (kb_preview_upsert_contradiction(fact, Props,
            [rel(requires_property, 'REQ-LINK-C', 'FACT-LINK-NEW', [])]), Caught = false),
        error(kb_fact_contradiction('FACT-LINK-NEW', Conflicts), _),
        Caught = true
    ),
    assertion(Caught == true),
    assertion(Conflicts = [conflict('REQ-LINK-A', 'REQ-LINK-C', _), conflict('REQ-LINK-B', 'REQ-LINK-C', _)]).

test(batch_checks_contradictions_once_after_every_entry, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_contradicting_requirement_pair('REQ-PLAN-A', 5, 'REQ-PLAN-B', 5),
    conflict_fact_props('FACT-CONFLICT-A', "CLAIM-AAAAAAAAAAAAAAAA", 6, PropsA),
    conflict_fact_props('FACT-CONFLICT-B', "CLAIM-BBBBBBBBBBBBBBBB", 6, PropsB),
    % Alone, moving A to 6 contradicts B at 5.
    catch(
        (kb_commit_upsert_batch([upsert(fact, PropsA, [], false)], _), Alone = true),
        error(kb_fact_contradiction(_, _), _),
        Alone = false
    ),
    assertion(Alone == false),
    % Together with B's move, the plan lands: the check runs once, after
    % both entries, instead of refusing the first step.
    kb_commit_upsert_batch([upsert(fact, PropsA, [], false),
                            upsert(fact, PropsB, [], false)], Kinds),
    assertion(Kinds == [updated, updated]),
    once(kb_entity('FACT-CONFLICT-B', fact, StoredB)),
    memberchk(value_int=ValueB, StoredB),
    assertion(kb:unwrap_rdf_value(ValueB, 6)).

test(batch_retraction_commits_with_the_batch_and_is_refused_with_it, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(fact, 'FACT-RETRACT-A', "Retract A", active, []),
    assert_fixture_entity(fact, 'FACT-RETRACT-B', "Retract B", active, []),
    kb_assert_relationship(relates_to, 'FACT-RETRACT-B', 'FACT-RETRACT-A', []),
    % A refused batch keeps the edge it would have retracted.
    assert_contradicting_requirement_pair('REQ-RETRACT-A', 5, 'REQ-RETRACT-B', 5),
    conflict_fact_props('FACT-CONFLICT-A', "CLAIM-AAAAAAAAAAAAAAAA", 6, Moving),
    catch(
        (kb_commit_upsert_batch([upsert(fact, Moving, [], false)],
             [rel(relates_to, 'FACT-RETRACT-B', 'FACT-RETRACT-A', [])], _),
         Refused = false),
        error(kb_fact_contradiction(_, _), _),
        Refused = true
    ),
    assertion(Refused == true),
    assertion(kb_relationship(relates_to, 'FACT-RETRACT-B', 'FACT-RETRACT-A')),
    % The accepted batch writes its entity and retracts the edge together.
    kb_commit_upsert_batch(
        [upsert(fact, [id='FACT-RETRACT-B', title="Retract B again", status=active,
                       created_at="2026-02-01T00:00:00Z", updated_at="2026-02-01T00:00:00Z",
                       source="test://kb.plt"], [], false)],
        [rel(relates_to, 'FACT-RETRACT-B', 'FACT-RETRACT-A', [])],
        Kinds),
    assertion(Kinds == [updated]),
    assertion(\+ kb_relationship(relates_to, 'FACT-RETRACT-B', 'FACT-RETRACT-A')).

test(check_req_contradiction_allows_direct_supersession, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_contradicting_requirement_pair('REQ-SUPERSEDES-A', 5, 'REQ-SUPERSEDES-B', 6),
    kb_assert_relationship(supersedes, 'REQ-SUPERSEDES-A', 'REQ-SUPERSEDES-B', []),
    check_req_contradiction('REQ-SUPERSEDES-A').

test(exact_branch_policy_requires_new_to_old_supersession,
     [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_branch_initialization_policy_pair,
    catch(
        (check_req_contradiction('REQ-BRANCH-EXACT'), Caught = false),
        error(kb_contradiction(Pairs), _),
        (assertion(Pairs \= []), Caught = true)
    ),
    assertion(Caught == true),
    kb_commit_upsert(req, [
        id='REQ-BRANCH-EXACT',
        title="Exact Git branch store policy",
        status=open,
        created_at="2026-02-01T00:00:00Z",
        updated_at="2026-02-01T00:00:00Z",
        source="test://kb.plt"
    ], [rel(supersedes, 'REQ-BRANCH-EXACT', 'REQ-BRANCH-LEGACY', [])], false, updated),
    kb_relationship(supersedes, 'REQ-BRANCH-EXACT', 'REQ-BRANCH-LEGACY'),
    \+ contradicting_reqs(_, _, _).

test(cross_identity_migration_refusal_conflicts_with_legacy_exception,
     [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_cross_identity_migration_policy_pair,
    catch(
        (check_req_contradiction('REQ-MIGRATION-EXACT'), Caught = false),
        error(kb_contradiction(Pairs), _),
        (assertion(Pairs \= []), Caught = true)
    ),
    assertion(Caught == true),
    kb_commit_upsert(req, [
        id='REQ-MIGRATION-EXACT',
        title="Same-identity migration policy",
        status=open,
        created_at="2026-02-01T00:00:00Z",
        updated_at="2026-02-01T00:00:00Z",
        source="test://kb.plt"
    ], [rel(supersedes, 'REQ-MIGRATION-EXACT', 'REQ-MIGRATION-LEGACY', [])], false, updated),
    \+ contradicting_reqs(_, _, _).

:- end_tests(kb_wrapper_coverage_gaps).

:- begin_tests(derived_chr_pilot).

test(derived_coverage_gap_matches_existing_missing_scenario_and_test, [setup(setup_kb), cleanup((derived_chr:clear_chr_facts, cleanup_kb)), nondet]) :-
    assert_fixture_entity(req, 'REQ-CHR-GAP', "CHR gap req", active, [priority=must]),
    coverage_gap('REQ-CHR-GAP', ExistingReason),
    derived_chr:derive_chr_facts,
    derived_chr:derived_coverage_gap('REQ-CHR-GAP', DerivedReason),
    assertion(DerivedReason == ExistingReason).

test(derived_symbol_gap_matches_existing_no_qualifying_coverage, [setup(setup_kb), cleanup((derived_chr:clear_chr_facts, cleanup_kb)), nondet]) :-
    assert_fixture_entity(symbol, 'SYM-CHR-GAP', "CHR uncovered symbol", active, []),
    symbol_no_req_coverage('SYM-CHR-GAP', ExistingReason),
    derived_chr:derive_chr_facts,
    derived_chr:derived_symbol_gap('SYM-CHR-GAP', DerivedReason),
    assertion(DerivedReason == ExistingReason).

:- end_tests(derived_chr_pilot).

:- begin_tests(sparql_client_wrapper).

test(remote_sparql_rejects_empty_endpoint, [throws(error(domain_error(non_empty_atom, endpoint), _))]) :-
    kibi_sparql_client:remote_sparql_select_json('', 'SELECT * WHERE { ?s ?p ?o }', [], _Json).

test(remote_sparql_rejects_empty_query, [throws(error(domain_error(non_empty_atom, query), _))]) :-
    kibi_sparql_client:remote_sparql_select_json('https://example.org/sparql', '', [], _Json).

test(remote_sparql_rejects_non_select_query, [throws(error(domain_error(sparql_select_query, 'CONSTRUCT WHERE { ?s ?p ?o }'), _))]) :-
    kibi_sparql_client:remote_sparql_select_json('https://example.org/sparql', 'CONSTRUCT WHERE { ?s ?p ?o }', [], _Json).

test(remote_sparql_rejects_unsupported_result_format, [throws(error(domain_error(sparql_client_option, result_format(xml)), _))]) :-
    kibi_sparql_client:remote_sparql_select_json('https://example.org/sparql', 'SELECT * WHERE { ?s ?p ?o }', [result_format(xml)], _Json).

test(remote_sparql_rejects_local_file_endpoint, [throws(error(domain_error(remote_http_endpoint, 'file:///tmp/kibi.ttl'), _))]) :-
    kibi_sparql_client:remote_sparql_select_json('file:///tmp/kibi.ttl', 'SELECT * WHERE { ?s ?p ?o }', [], _Json).

test(remote_sparql_rejects_localhost_endpoint, [throws(error(domain_error(public_remote_endpoint, 'http://localhost:3030/sparql'), _))]) :-
    kibi_sparql_client:remote_sparql_select_json('http://localhost:3030/sparql', 'SELECT * WHERE { ?s ?p ?o }', [], _Json).

:- end_tests(sparql_client_wrapper).

:- begin_tests(kb_internal_coverage_gaps).

test(kb_internal_helpers_cover_remaining_predicates, [setup(setup_kb), cleanup((retractall(kb:changed_symbol(_)), retractall(kb:changed_symbol_req(_, _)), retractall(kb:changed_symbol_loc(_, _, _, _, _)), cleanup_kb))]) :-
    kb:'rdf meta specification'(kb_entity(_, _, _), kb_entity(?, ?, ?)),
    kb:'rdf meta specification'(kb_relationship(_, _, _), kb_relationship(?, ?, ?)),
    assert_fixture_entity(req, 'REQ-CONNECT-A', "Connect A", active, []),
    assert_fixture_entity(req, 'REQ-CONNECT-B', "Connect B", active, []),
    assert_fixture_entity(req, 'REQ-CONNECT-C', "Connect C", active, []),
    kb_assert_relationship(depends_on, 'REQ-CONNECT-A', 'REQ-CONNECT-B', []),
    kb_assert_relationship(depends_on, 'REQ-CONNECT-B', 'REQ-CONNECT-C', []),
    kb:connected_entity('REQ-CONNECT-A', 'REQ-CONNECT-C', ['REQ-CONNECT-A']),
    impacted_by_change('REQ-CONNECT-A', 'REQ-CONNECT-A'),
    assert_fixture_entity(adr, 'ADR-NOT-DEPRECATED', "Current ADR", accepted, []),
    deprecated_still_used('ADR-NOT-DEPRECATED', []),
    assert_fixture_entity(test, 'TEST-REQ-BY', "Req verified_by test", active, []),
    assert_fixture_entity(req, 'REQ-REQ-BY', "Req verified_by", active, []),
    kb_assert_relationship(verified_by, 'REQ-REQ-BY', 'TEST-REQ-BY', []),
    kb:requirement_verified_by_test('REQ-REQ-BY', 'TEST-REQ-BY'),
    kb:compatible_types(number, int),
    kb:unit_compatible(ms, ''),
    kb:unit_compatible(ms, ms),
    kb:scope_intersects(global, ''),
    kb:is_numeric_type(number),
    kb:unwrap_rdf_value(raw_value, raw_value),
    kb:value_from_props([], unknown, ''),
    kb:normalize_term_atom(literal(type('http://www.w3.org/2001/XMLSchema#string', 'typed-value')), TypedAtom),
    assertion(TypedAtom == 'typed-value'),
    kb:normalize_term_atom(foo(bar), CompoundAtom),
    assertion(CompoundAtom == 'foo(bar)'),
    kb:coerce_timestamp_atom(literal(type('http://www.w3.org/2001/XMLSchema#string', '2026-05-01T00:00:00Z')), TypedTs),
    assertion(TypedTs == '2026-05-01T00:00:00Z'),
    kb:coerce_timestamp_atom(foo(bar), CompoundTs),
    assertion(CompoundTs == 'foo(bar)'),
    assert_fixture_entity(symbol, 'SYM-UNCOVERED', "Uncovered symbol", active, []),
    kb:symbol_uncovered('SYM-UNCOVERED'),
    assert_fixture_entity(symbol, 'SYM-MIXED', "Mixed role symbol", active, []),
    assert_fixture_entity(test, 'TEST-MIXED-EXEC', "Mixed exec test", active, []),
    assert_fixture_entity(test, 'TEST-MIXED-COVER', "Mixed cover test", active, []),
    kb_assert_relationship(executable_for, 'SYM-MIXED', 'TEST-MIXED-EXEC', []),
    assert_raw_relationship(covered_by, 'SYM-MIXED', 'TEST-MIXED-COVER'),
    mixed_role_symbol('SYM-MIXED'),
    assert_fixture_entity(symbol, 'SYM-CHANGED', "Changed symbol", active, []),
    assert_fixture_entity(fact, 'FACT-STRICT-SUBJECT', "Strict subject", active, [fact_kind=subject, subject_key="strict.internal"]),
    assert_fixture_entity(fact, 'FACT-STRICT-PROP', "Strict property", active, [fact_kind=property_value, subject_key="strict.internal", property_key="mode", operator=eq, value_type=string, value_string="on"]),
    kb:validate_strict_lane_pairing(constrains, 'REQ-CONNECT-A', 'FACT-STRICT-SUBJECT'),
    kb:validate_strict_lane_pairing(requires_property, 'REQ-CONNECT-A', 'FACT-STRICT-PROP'),
    kb:validate_strict_lane_pairing(relates_to, 'REQ-CONNECT-A', 'FACT-STRICT-PROP'),
    kb:polarity_conflict(subject_key, property_key, eq, bool, true, '', '', require, eq, bool, true, '', '', forbid, Reason),
    assertion(sub_string(Reason, _, _, _, "Polarity conflict")),
    kb:test_matches_required_semantic([verification_scope="global"], verification_scope, global),
    assertz(kb:changed_symbol('SYM-CHANGED')),
    assertz(kb:changed_symbol_req('SYM-CHANGED', 'REQ-CONNECT-A')),
    assertz(kb:changed_symbol_loc('SYM-CHANGED', 'src/file.ts', 10, 2, 'changedSymbol')),
    kb:changed_symbol_missing_req('SYM-CHANGED', 2, 1),
    kb:changed_symbol_violation('SYM-CHANGED', 2, 1, 'src/file.ts', 10, 2, 'changedSymbol').

test(changed_symbol_coverage_matches_full_check_symbol_coverage, [setup(setup_kb), cleanup((retractall(kb:changed_symbol(_)), cleanup_kb))]) :-
    % A requirement with a scenario: a test verifying the requirement
    % directly does not cover the symbol, for full check or the staged gate.
    assert_fixture_entity(req, 'REQ-STAGED-COV', "Staged coverage", open, []),
    assert_fixture_entity(scenario, 'SCEN-STAGED-COV', "Staged coverage scenario", active, []),
    assert_fixture_entity(test, 'TEST-STAGED-COV', "Staged coverage test", active, []),
    assert_fixture_entity(symbol, 'SYM-STAGED-COV', "stagedCoverage", active, []),
    assert_fixture_entity(symbol, 'SYM-STAGED-UNCHANGED', "untouched", active, []),
    kb_assert_relationship(specified_by, 'REQ-STAGED-COV', 'SCEN-STAGED-COV', []),
    kb_assert_relationship(verified_by, 'REQ-STAGED-COV', 'TEST-STAGED-COV', []),
    kb_assert_relationship(implements, 'SYM-STAGED-COV', 'REQ-STAGED-COV', []),
    kb_assert_relationship(covered_by, 'SYM-STAGED-COV', 'TEST-STAGED-COV', []),
    assertz(kb:changed_symbol('SYM-STAGED-COV')),
    symbol_no_req_coverage('SYM-STAGED-COV', _),
    findall(S, changed_symbol_no_req_coverage([], S), Changed),
    assertion(Changed == ['SYM-STAGED-COV']),
    % Symbols named by a staged manifest edit are judged too.
    findall(S, changed_symbol_no_req_coverage(['SYM-STAGED-UNCHANGED'], S), WithExtra),
    assertion(WithExtra == ['SYM-STAGED-COV', 'SYM-STAGED-UNCHANGED']),
    checks:check_changed_symbol_coverage([], Violations),
    assertion(Violations = [violation('symbol-coverage', 'SYM-STAGED-COV', _, _, _)]),
    % The scenario-backed path satisfies both rules.
    kb_assert_relationship(validates, 'TEST-STAGED-COV', 'SCEN-STAGED-COV', []),
    \+ symbol_no_req_coverage('SYM-STAGED-COV', _),
    \+ changed_symbol_no_req_coverage([], _),
    checks:check_changed_symbol_coverage([], []).

test(legacy_conversion_and_persistent_helpers_are_exercised, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:convert_legacy_props([title("Legacy"), status-active, source="test://legacy", flagged], Props),
    memberchk(title="Legacy", Props),
    memberchk(status=active, Props),
    memberchk(source="test://legacy", Props),
    memberchk(flagged=true, Props),
    kb:asserta_changeset('2026-05-01T00:00:00Z', upsert, 'ENTITY-1', req-[id='ENTITY-1']),
    changeset('2026-05-01T00:00:00Z', upsert, 'ENTITY-1', req-[id='ENTITY-1']),
    kb:retract_changeset('2026-05-01T00:00:00Z', upsert, 'ENTITY-1', req-[id='ENTITY-1']),
    \+ changeset('2026-05-01T00:00:00Z', upsert, 'ENTITY-1', req-[id='ENTITY-1']),
    kb:asserta_changeset('2026-05-01T00:00:01Z', upsert, 'ENTITY-2', req-[id='ENTITY-2']),
    kb:retractall_changeset(_AnyTs, upsert, 'ENTITY-2', req-[id='ENTITY-2']),
    \+ changeset(_, upsert, 'ENTITY-2', req-[id='ENTITY-2']).

test(cleanup_temp_file_removes_existing_temp_file, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(KbDir),
    directory_file_path(KbDir, 'temp-artifact.tmp', TempFile),
    open(TempFile, write, Stream),
    close(Stream),
    exists_file(TempFile),
    kb:cleanup_temp_file(TempFile),
    \+ exists_file(TempFile).

:- end_tests(kb_internal_coverage_gaps).

:- begin_tests(kb_certificates).

test(consistent_facts_get_models_that_reverify, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_property('FACT-CERT-MIN', 'REQ-CERT-MIN', "api.quota", "rate_limit", gte, int, 1, []),
    kb_cert_property('FACT-CERT-MAX', 'REQ-CERT-MAX', "api.quota", "rate_limit", lte, int, 10, []),
    kb_cert_property('FACT-CERT-ON', 'REQ-CERT-ON', "api.quota", "enabled", eq, bool, true, []),
    kb_cert_property('FACT-CERT-NOT-OFF', 'REQ-CERT-NOT-OFF', "api.quota", "enabled", eq, bool, false, [polarity=forbid]),
    cert_verify(Bundle, Report),
    assertion(Report.status == verified),
    assertion(Report.rejected == []),
    cert_theorem(Report, properties_consistent, Properties),
    assertion(Properties.verdict == proved),
    assertion(Properties.models == 2),
    member(Model, Bundle.certificates),
    Model.kind == property_model,
    Model.propertyKey == rate_limit,
    !,
    assertion(integer(Model.value)),
    assertion((Model.value >= 1, Model.value =< 10)).

test(set_facts_get_models_that_reverify, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % The same set in another order agrees, and a neq set admits the eq one.
    % Two different eq sets conflict pairwise, so the KB never holds them.
    kb_cert_property('FACT-CERT-SET-A', 'REQ-CERT-SET-A', "palette.colors", "allowed", eq, set, ["red", "green", "blue"], []),
    kb_cert_property('FACT-CERT-SET-B', 'REQ-CERT-SET-B', "palette.colors", "allowed", eq, set, ["blue", "red", "green"], []),
    kb_cert_property('FACT-CERT-SET-C', 'REQ-CERT-SET-C', "palette.colors", "allowed", neq, set, ["red", "green"], []),
    cert_verify(Bundle, Report),
    assertion(Report.status == verified),
    assertion(Report.rejected == []),
    cert_theorem(Report, properties_consistent, Properties),
    assertion(Properties.verdict == proved),
    member(Model, Bundle.certificates),
    Model.kind == property_model,
    !,
    assertion(Model.domain == set),
    msort(Model.value, Members),
    assertion(Members == ["blue", "green", "red"]).

test(joint_contradiction_the_pairwise_check_misses_gets_a_core, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Every pair admits an integer, all four together admit none.
    kb_cert_property('FACT-CERT-J1', 'REQ-CERT-J1', "seat.count", "free", gte, int, 0, []),
    kb_cert_property('FACT-CERT-J2', 'REQ-CERT-J2', "seat.count", "free", lte, int, 1, []),
    kb_cert_property('FACT-CERT-J3', 'REQ-CERT-J3', "seat.count", "free", neq, int, 0, []),
    kb_cert_property('FACT-CERT-J4', 'REQ-CERT-J4', "seat.count", "free", neq, int, 1, []),
    check_domain_contradictions(Pairwise),
    assertion(Pairwise == []),
    cert_verify(Bundle, Report),
    assertion(Report.status == verified),
    cert_theorem(Report, properties_consistent, Properties),
    assertion(Properties.verdict == disproved),
    member(Certificate, Bundle.certificates),
    Certificate.kind == property_contradiction,
    !,
    msort(Certificate.core, Core),
    assertion(Core == ['FACT-CERT-J1', 'FACT-CERT-J2', 'FACT-CERT-J3', 'FACT-CERT-J4']),
    length(Certificate.dropModels, 4).

test(scoped_facts_get_one_model_per_scope, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_property('FACT-CERT-ALL', 'REQ-CERT-ALL', "tax.rate", "percent", gte, int, 0, []),
    kb_cert_property('FACT-CERT-EU', 'REQ-CERT-EU', "tax.rate", "percent", eq, int, 20, [scope="eu"]),
    kb_cert_property('FACT-CERT-US', 'REQ-CERT-US', "tax.rate", "percent", eq, int, 7, [scope="us"]),
    cert_verify(Bundle, Report),
    assertion(Report.status == verified),
    findall(Scope-Value, (member(C, Bundle.certificates), C.kind == property_model, Scope = C.scope, Value = C.value), Models0),
    msort(Models0, Models),
    assertion(Models = [''-_, eu-20, us-7]).

test(contradiction_across_disjoint_windows_stays_unresolved, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_property('FACT-CERT-OLD', 'REQ-CERT-OLD', "plan.price", "monthly", eq, int, 10, [valid_to="2025-12-31T00:00:00Z"]),
    kb_cert_property('FACT-CERT-NEW', 'REQ-CERT-NEW', "plan.price", "monthly", eq, int, 12, [valid_from="2026-01-01T00:00:00Z"]),
    cert_verify(Bundle, Report),
    assertion(Report.status == verified),
    cert_theorem(Report, properties_consistent, Properties),
    assertion(Properties.verdict == unresolved),
    Certificates = Bundle.certificates,
    assertion((member(C, Certificates), get_dict(kind, C, property_unresolved))).

test(predicate_and_decision_contradictions_reverify, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Allow asserted and the same allow denied disagree on one atom; allow
    % against an asserted deny disagree on one decision key.
    kb_cert_predicate('FACT-CERT-READ-ALLOW', 'REQ-CERT-READ-ALLOW', ["coach", "read", "request", "allow"], assert),
    kb_cert_predicate('FACT-CERT-READ-ALLOW-DENIED', 'REQ-CERT-READ-ALLOW-DENIED', ["coach", "read", "request", "allow"], deny),
    kb_cert_predicate('FACT-CERT-READ-DENY', 'REQ-CERT-READ-DENY', ["coach", "read", "request", "deny"], assert),
    cert_verify(Bundle, Report),
    assertion(Report.status == verified),
    cert_theorem(Report, predicates_consistent, Predicates),
    assertion(Predicates.verdict == disproved),
    cert_theorem(Report, decisions_consistent, Decisions),
    assertion(Decisions.verdict == disproved),
    Certificates = Bundle.certificates,
    assertion((member(P, Certificates), get_dict(kind, P, predicate_contradiction))),
    assertion((member(D, Certificates), get_dict(kind, D, decision_contradiction))).

test(stratified_rules_get_strata_and_a_negation_cycle_is_shown, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_rule('FACT-CERT-RULE-P', p, not(q)),
    kb_cert_rule('FACT-CERT-RULE-Q', q, r),
    cert_verify(Bundle, Report),
    assertion(Report.status == verified),
    cert_theorem(Report, rules_stratified, Stratified),
    assertion(Stratified.verdict == proved),
    member(Strata, Bundle.certificates),
    Strata.kind == rule_strata,
    !,
    member(PEntry, Strata.strata), PEntry.name == p, !,
    member(QEntry, Strata.strata), QEntry.name == q, !,
    assertion(PEntry.stratum > QEntry.stratum),
    kb_cert_rule('FACT-CERT-RULE-R', r, not(p)),
    cert_verify(CycleBundle, CycleReport),
    assertion(CycleReport.status == verified),
    cert_theorem(CycleReport, rules_stratified, Cycle),
    assertion(Cycle.verdict == disproved),
    CycleCertificates = CycleBundle.certificates,
    assertion((member(C, CycleCertificates), get_dict(kind, C, rule_negation_cycle))).

test(tampered_certificates_are_rejected, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_property('FACT-CERT-J1', 'REQ-CERT-J1', "seat.count", "free", gte, int, 0, []),
    kb_cert_property('FACT-CERT-J2', 'REQ-CERT-J2', "seat.count", "free", lte, int, 1, []),
    kb_cert_property('FACT-CERT-J3', 'REQ-CERT-J3', "seat.count", "free", neq, int, 0, []),
    kb_cert_property('FACT-CERT-J4', 'REQ-CERT-J4', "seat.count", "free", neq, int, 1, []),
    kb_cert_property('FACT-CERT-MIN', 'REQ-CERT-MIN', "api.quota", "rate_limit", gte, int, 1, []),
    kb_cert_rule('FACT-CERT-RULE-P', p, not(q)),
    kb_cert_rule('FACT-CERT-RULE-Q', q, r),
    kb_certificates(Bundle0),
    cert_json(Bundle0, Bundle),
    verify_certificates(Bundle, Clean),
    assertion(Clean.status == verified),
    % A model value that breaks a fact.
    cert_tamper(Bundle, property_model, [Model]>>get_dict(propertyKey, Model, "rate_limit"), [C0, C]>>put_dict(value, C0, 0, C), BadModel),
    cert_rejected(BadModel, "model value does not satisfy FACT-CERT-MIN"),
    % A core with a fact removed admits a value.
    cert_tamper(Bundle, property_contradiction, [_]>>true, [C0, C]>>(get_dict(core, C0, [_|Rest]), put_dict(core, C0, Rest, C)), ShortCore),
    cert_rejected(ShortCore, "core admits a value, so it is not a contradiction"),
    % A claimed contradiction where the facts are consistent.
    cert_tamper(Bundle, property_model, [Model]>>(get_dict(propertyKey, Model, "rate_limit")),
        [C0, C]>>(get_dict(facts, C0, Facts), del_dict(facts, C0, _, C1), del_dict(value, C1, _, C2),
                  put_dict(_{kind: "property_contradiction", core: Facts, dropModels: []}, C2, C)), FalseCore),
    cert_rejected(FalseCore, "core admits a value, so it is not a contradiction"),
    % Strata that put a negated dependency on the same level.
    cert_tamper(Bundle, rule_strata, [_]>>true,
        [C0, C]>>(get_dict(strata, C0, Strata0), maplist([E0, E]>>put_dict(stratum, E0, 0, E), Strata0, Flat), put_dict(strata, C0, Flat, C)), FlatStrata),
    cert_rejected(FlatStrata, "a rule dependency violates the stratum order"),
    % A missing certificate leaves its context unproved.
    get_dict(certificates, Bundle, AllCertificates),
    exclude([C]>>get_dict(kind, C, "property_model"), AllCertificates, WithoutModels),
    put_dict(certificates, Bundle, WithoutModels, NoModels),
    verify_certificates(NoModels, Missing),
    assertion(Missing.status == rejected),
    cert_theorem(Missing, properties_consistent, Properties),
    assertion(Properties.verdict == disproved),
    MissingRejected = Missing.rejected,
    assertion((member(F, MissingRejected), get_dict(reason, F, "no certificate for this group"))).

test(checker_loads_neither_the_search_nor_the_checks) :-
    module_property(certificate_check, file(File)),
    read_file_to_string(File, Source, []),
    assertion(\+ sub_string(Source, _, _, _, "'checks.pl'")),
    assertion(\+ sub_string(Source, _, _, _, "'certificates.pl'")),
    assertion(\+ predicate_property(certificate_check:_, imported_from(checks))),
    assertion(\+ predicate_property(certificate_check:_, imported_from(certificates))).

test(kb_consistency_rule_reports_a_reverified_joint_contradiction, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_property('FACT-CERT-MIN', 'REQ-CERT-MIN', "api.quota", "rate_limit", gte, int, 1, []),
    check_kb_consistency(Clean),
    assertion(Clean == []),
    kb_cert_property('FACT-CERT-J1', 'REQ-CERT-J1', "seat.count", "free", gte, int, 0, []),
    kb_cert_property('FACT-CERT-J2', 'REQ-CERT-J2', "seat.count", "free", lte, int, 1, []),
    kb_cert_property('FACT-CERT-J3', 'REQ-CERT-J3', "seat.count", "free", neq, int, 0, []),
    kb_cert_property('FACT-CERT-J4', 'REQ-CERT-J4', "seat.count", "free", neq, int, 1, []),
    check_kb_consistency(Violations),
    assertion(Violations = [violation('kb-consistency', "REQ-CERT-J1/REQ-CERT-J2/REQ-CERT-J3/REQ-CERT-J4", _, _, "", _)]),
    Violations = [violation(_, _, Description, Suggestion, _, Evidence)],
    assertion(sub_string(Description, 0, _, _, "Facts FACT-CERT-J1, FACT-CERT-J2, FACT-CERT-J3, FACT-CERT-J4 cannot all hold for seat.count.free")),
    assertion(sub_string(Suggestion, _, _, _, "kibi check --write-certificates")),
    get_dict(certificate, Evidence, Certificate),
    assertion(get_dict(kind, Certificate, "property_contradiction")),
    check_kb_consistency_unresolved(Unresolved),
    assertion(Unresolved == []).

test(kb_consistency_unresolved_names_contexts_it_cannot_compare, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_property('FACT-CERT-GB', 'REQ-CERT-GB', "plan.storage", "quota", lte, int, 10, [unit="GB"]),
    kb_cert_property('FACT-CERT-SEATS', 'REQ-CERT-SEATS', "plan.storage", "quota", gte, int, 2, [unit="seat"]),
    check_kb_consistency(Violations),
    assertion(Violations == []),
    check_kb_consistency_unresolved(Unresolved),
    assertion(Unresolved = [violation('kb-consistency-unresolved', "REQ-CERT-GB/REQ-CERT-SEATS", _, _, "")]),
    Unresolved = [violation(_, _, Description, _, _)],
    assertion(sub_string(Description, _, _, _, "plan.storage.quota")),
    assertion(sub_string(Description, _, _, _, "It never counts as consistent")).

test(kb_consistency_rule_reports_a_negation_cycle, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_rule('FACT-CERT-RULE-P', p, not(q)),
    kb_cert_rule('FACT-CERT-RULE-Q', q, p),
    check_kb_consistency(Violations),
    assertion(Violations = [violation('kb-consistency', _, _, _, "", _)]),
    Violations = [violation(_, _, Description, _, _, _)],
    assertion(sub_string(Description, 0, _, _, "Stored rules are not stratified")),
    assertion(sub_string(Description, _, _, _, "depends on not")).

test(kb_consistency_rules_run_through_check_selected, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    checks:check_selected(['kb-consistency', 'kb-consistency-unresolved'], Dict),
    assertion(get_dict(kb_consistency, Dict, _)),
    assertion(get_dict(kb_consistency_unresolved, Dict, _)).

:- end_tests(kb_certificates).

kb_cert_property(FactId, ReqId, Subject, Property, Operator, Type, Value, Extra) :-
    atom_concat('FACT-SUBJECT-', Subject, SubjectId0),
    upcase_atom(SubjectId0, SubjectId),
    (   kb_entity(SubjectId, fact, _)
    ->  true
    ;   assert_fixture_entity(fact, SubjectId, "Certificate subject", active, [fact_kind=subject, subject_key=Subject])
    ),
    atom_concat(value_, Type, ValueKey),
    variant_sha1(FactId, Hash),
    sub_atom(Hash, 0, 16, _, Hex),
    upcase_atom(Hex, Upper),
    atom_concat('CLAIM-', Upper, ClaimAtom),
    atom_string(ClaimAtom, ClaimKey),
    ValueProp =.. [=, ValueKey, Value],
    append([fact_kind=property_value, subject_key=Subject, property_key=Property, operator=Operator,
            value_type=Type, ValueProp, claim_key=ClaimKey, claim_text="Certificate fixture claim"], Extra, Props),
    assert_fixture_entity(fact, FactId, "Certificate fixture", active, Props),
    assert_fixture_entity(req, ReqId, "Certificate fixture requirement", open, []),
    kb_assert_relationship(constrains, ReqId, SubjectId, []),
    kb_assert_relationship(requires_property, ReqId, FactId, []).

kb_cert_predicate(FactId, ReqId, Args, Polarity) :-
    variant_sha1(FactId, Hash),
    sub_atom(Hash, 0, 16, _, Hex),
    upcase_atom(Hex, Upper),
    atom_concat('CLAIM-', Upper, ClaimAtom),
    atom_string(ClaimAtom, ClaimKey),
    atomic_list_concat(Args, ',', ArgsText),
    format(string(CanonicalKey), "permission_rule(~w):~w", [ArgsText, Polarity]),
    assert_fixture_entity(fact, FactId, "Certificate permission", active, [
        fact_kind=predicate,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_args=Args,
        polarity=Polarity,
        canonical_key=CanonicalKey,
        claim_key=ClaimKey,
        claim_text="Coaches read analysis requests"
    ]),
    assert_fixture_entity(req, ReqId, "Certificate permission requirement", open, [logic_claims=[ClaimKey]]),
    kb_assert_relationship(requires_predicate, ReqId, FactId, []).

% A rule Head :- Body, Body an atom name or not(Name).  Stored raw so a
% negation cycle reaches the KB.
kb_cert_rule(FactId, Head, Body) :-
    (   Body = not(Name)
    ->  BodyDict = _{kind: not, item: _{kind: atom, name: Name, args: []}}
    ;   BodyDict = _{kind: atom, name: Body, args: []}
    ),
    atom_json_dict(Json, _{version: 'kibi.logic.v1', kind: rule, modality: assert,
                           head: _{kind: atom, name: Head, args: []}, body: BodyDict, variables: []}, []),
    assert_raw_entity(fact, FactId, [title="Certificate rule", status=active, fact_kind=rule, rule_ir=Json]).

cert_json(Bundle, Json) :-
    atom_json_dict(Atom, Bundle, []),
    atom_json_dict(Atom, Json, [value_string_as(string)]).

cert_verify(Bundle, Report) :-
    kb_certificates(Bundle),
    cert_json(Bundle, Json),
    verify_certificates(Json, Report).

cert_theorem(Report, Name, Theorem) :-
    member(Theorem, Report.theorems),
    Theorem.theorem == Name,
    !.

% Replace the first certificate of Kind that satisfies Select with the
% result of Change.
cert_tamper(Bundle, Kind, Select, Change, Tampered) :-
    atom_string(Kind, KindText),
    append(Before, [Certificate|After], Bundle.certificates),
    get_dict(kind, Certificate, KindText),
    call(Select, Certificate),
    !,
    call(Change, Certificate, Changed),
    append(Before, [Changed|After], Certificates),
    Tampered = Bundle.put(certificates, Certificates).

cert_rejected(Bundle, Reason) :-
    verify_certificates(Bundle, Report),
    assertion(Report.status == rejected),
    Rejected = Report.rejected,
    assertion((member(Failure, Rejected), get_dict(reason, Failure, Reason))).

:- begin_tests(requirement_evidence_levels).

test(evidence_level_follows_human_backing_without_passing_e2e, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-EVIDENCE-AGENT', "Agent only", open, [priority=must, origin="{\"kind\":\"agent\"}"]),
    assert_fixture_entity(req, 'REQ-EVIDENCE-APPROVED', "Agent approved", open, [priority=must, origin="{\"kind\":\"agent\",\"approved_by\":\"Owner\",\"ref\":\"chat 1\"}"]),
    assert_fixture_entity(req, 'REQ-EVIDENCE-PERSON', "Person stated", open, [priority=must]),
    assert_fixture_entity(req, 'REQ-EVIDENCE-EXPLORATORY', "Exploratory guess", open, [priority=must, firmness=exploratory]),
    assert_fixture_entity(req, 'REQ-EVIDENCE-SELF', "Agent exception approval", open, [priority=must, approved_by="Owner", origin="{\"kind\":\"agent\"}"]),
    assert_fixture_entity(req, 'REQ-EVIDENCE-URL', "Approved from an issue link", open, [priority=must, origin="{\"kind\":\"agent\",\"approved_by\":\"Owner\",\"ref\":\"Owner: \\\"handle https://example.com/issues/42?\\\"\"}"]),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-EVIDENCE-AGENT', Agent),
    assertion(Agent.evidenceLevel == unverified),
    assertion(Agent.evidence == []),
    coverage_row(Report.rows, 'REQ-EVIDENCE-APPROVED', Approved),
    assertion(Approved.evidenceLevel == asserted),
    assertion(Approved.evidence = [_{kind: human_intent, scope: intent, level: asserted, basis: approved, ref: 'chat 1'}]),
    coverage_row(Report.rows, 'REQ-EVIDENCE-PERSON', Person),
    assertion(Person.evidenceLevel == asserted),
    assertion(Person.evidence = [_{kind: human_intent, scope: intent, level: asserted, basis: firm}]),
    coverage_row(Report.rows, 'REQ-EVIDENCE-EXPLORATORY', Exploratory),
    assertion(Exploratory.evidenceLevel == unverified),
    % The top-level approved_by approves an exception; an agent can write it.
    coverage_row(Report.rows, 'REQ-EVIDENCE-SELF', Self),
    assertion(Self.evidenceLevel == unverified),
    % A ref quoting a URL is read whole, not cut at its last slash.
    coverage_row(Report.rows, 'REQ-EVIDENCE-URL', Url),
    assertion(Url.evidence = [_{kind: human_intent, scope: intent, level: asserted, basis: approved, ref: 'Owner: "handle https://example.com/issues/42?"'}]),
    assertion(Report.summary.evidenceLevels = _{proved: 0, tested: 0, asserted: 3, unverified: 3}).

% The summary counts requirements with a floor by status; a floor of
% unverified (no floor) is not counted.
test(evidence_floor_counts_by_status, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-FLOOR-FIRM', "Person stated", open, [priority=must]),
    assert_fixture_entity(req, 'REQ-FLOOR-LOWERED', "Lowered floor", open, [priority=must, required_evidence=asserted]),
    assert_fixture_entity(req, 'REQ-FLOOR-NONE', "Agent only", open, [priority=must, origin="{\"kind\":\"agent\"}"]),
    assert_fixture_entity(req, 'REQ-FLOOR-APPROVED', "Agent approved", open, [priority=must, origin="{\"kind\":\"agent\",\"approved_by\":\"Owner\"}"]),
    assert_fixture_entity(req, 'REQ-FLOOR-APPROVED-DEFAULT', "Approved, stated default", open, [priority=must, firmness=default, origin="{\"kind\":\"agent\",\"approved_by\":\"Owner\"}"]),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-FLOOR-FIRM', Firm),
    assertion(Firm.evidenceFloor = _{required: tested, source: firmness, status: below}),
    coverage_row(Report.rows, 'REQ-FLOOR-LOWERED', Lowered),
    assertion(Lowered.evidenceFloor = _{required: asserted, source: explicit, status: met}),
    % A person's approval gives the tested floor unless firmness is stated.
    coverage_row(Report.rows, 'REQ-FLOOR-APPROVED', Approved),
    assertion(Approved.evidenceFloor = _{required: tested, source: approval, status: below}),
    coverage_row(Report.rows, 'REQ-FLOOR-APPROVED-DEFAULT', Stated),
    assertion(Stated.evidenceFloor = _{required: unverified, source: firmness, status: met}),
    assertion(Report.summary.evidenceFloors = _{met: 1, below: 2, pendingReproof: 0}).

:- end_tests(requirement_evidence_levels).

:- begin_tests(requirement_proved_evidence).

% proved needs the requirement tested end to end and, on every linked
% scenario, a test whose fresh v2 receipt carries a certificate that re-checks
% now: a tampered digest or a certificate that no longer re-checks stays tested.
test(proved_requires_a_rechecked_certificate_on_every_scenario, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proved_fixture(Snapshot),
    Certificate = _{
        version: "kibi.code-certificate.v1",
        kind: "exhaustive",
        test_id: "TEST-PROVED-EXHAUSTIVE",
        domain: _{symbol_id: "SYM-PROVED-DOMAIN", members: ["a", "b"]},
        results: [_{member: "a", outcome: "passed"}, _{member: "b", outcome: "passed"}]
    },
    code_certificates:code_certificate_digest(Certificate, Digest),
    proved_level(Snapshot, Certificate, Digest, Proved),
    assertion(Proved.evidenceLevel == proved),
    assertion(Proved.proofStatus == tested),
    Evidence = Proved.evidence,
    assertion(memberchk(_{kind: certificate, scope: code, level: proved,
                          tests: ['TEST-PROVED-EXHAUSTIVE'], kinds: [exhaustive]}, Evidence)),
    % A receipt whose digest no longer matches its certificate stays tested.
    proved_level(Snapshot, Certificate, 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', Tampered),
    assertion(Tampered.evidenceLevel == tested),
    % A certificate that does not re-check (a failed member) stays tested,
    % even with a matching digest.
    put_dict(results, Certificate, [_{member: "a", outcome: "passed"}, _{member: "b", outcome: "failed"}], Failing),
    code_certificates:code_certificate_digest(Failing, FailingDigest),
    proved_level(Snapshot, Failing, FailingDigest, Failed),
    assertion(Failed.evidenceLevel == tested),
    % A stale certificate receipt (another snapshot) stays tested.
    proved_level('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', Certificate, Digest, Stale0),
    assertion(Stale0.evidenceLevel \== proved),
    % A re-checking certificate that names no claim proves nothing: tested.
    proof_receipt_v2_json('TEST-PROVED-EXHAUSTIVE', Snapshot, Certificate, Digest, [], Unbound),
    proved_level_json(Unbound, UnboundRow),
    assertion(UnboundRow.evidenceLevel == tested),
    % An attested binding is the author's word, not a derivation: tested.
    proof_receipt_v2_json('TEST-PROVED-EXHAUSTIVE', Snapshot, Certificate, Digest,
        [_{claim_key: "CLAIM-ABCDEF0123456789", requirement_id: "REQ-PROVED",
           fact_id: "FACT-PROVED-PROPERTY", binding: "attested", scope: "code"}], Attested),
    proved_level_json(Attested, AttestedRow),
    assertion(AttestedRow.evidenceLevel == tested).

test(proved_needs_every_scenario, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Snapshot = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    proved_fixture(Snapshot),
    Certificate = _{
        version: "kibi.code-certificate.v1",
        kind: "exhaustive",
        test_id: "TEST-PROVED-EXHAUSTIVE",
        domain: _{symbol_id: "SYM-PROVED-DOMAIN", members: ["a"]},
        results: [_{member: "a", outcome: "passed"}]
    },
    code_certificates:code_certificate_digest(Certificate, Digest),
    % A second scenario, tested end to end, with no certificate test.
    proof_receipt_json_with_id('PR-TEST000000009', 'TEST-PROVED-SECOND-E2E', Snapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', SecondJson),
    assert_fixture_entity(scenario, 'SCEN-PROVED-SECOND', "A second path", active, []),
    assert_fixture_entity(test, 'TEST-PROVED-SECOND-E2E', "Second E2E", passing, [
        verification_scope=end_to_end, proof_receipts=SecondJson]),
    kb_assert_relationship(specified_by, 'REQ-PROVED', 'SCEN-PROVED-SECOND', []),
    kb_assert_relationship(verified_by, 'SCEN-PROVED-SECOND', 'TEST-PROVED-SECOND-E2E', []),
    kb_assert_relationship(covered_by, 'SYM-PROVED-PRODUCTION', 'TEST-PROVED-SECOND-E2E', []),
    kb_assert_relationship(executable_for, 'SYM-PROVED-E2E', 'TEST-PROVED-SECOND-E2E', []),
    proved_level(Snapshot, Certificate, Digest, Row),
    assertion(Row.proofStatus == tested),
    assertion(Row.evidenceLevel == tested).

proved_fixture(Snapshot) :-
    ClaimKey = 'CLAIM-ABCDEF0123456789',
    proof_receipt_json('TEST-PROVED-E2E', Snapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', ReceiptJson),
    assert_fixture_entity(req, 'REQ-PROVED', "Proved requirement", active, [
        priority=must,
        logic_claims=[ClaimKey],
        semantic_inventory=[_{claim_key: ClaimKey,
            claim_text: "Coverage reports expose conservative proof outcomes",
            role: normative, status: modeled, span: _{start: 0, end: 51}}]
    ]),
    assert_fixture_entity(fact, 'FACT-PROVED-SUBJECT', "Coverage report subject", active, [
        fact_kind=subject, subject_key="kibi.coverage.report"]),
    assert_fixture_entity(fact, 'FACT-PROVED-PROPERTY', "Proof outcome property", active, [
        fact_kind=property_value, subject_key="kibi.coverage.report",
        property_key="proof_outcomes", operator=eq, value_type=set,
        value_set=["a", "b"], claim_key="CLAIM-ABCDEF0123456789",
        claim_text="Coverage reports expose conservative proof outcomes",
        % Rows below read the evidence level without a certificate; the
        % outside-the-set case is accepted so it does not hold them at asserted.
        case_waiver="The outcome set is closed by its type", case_waiver_approved_by="Owner"]),
    assert_fixture_entity(scenario, 'SCEN-PROVED', "Inspect a proof", active, []),
    assert_fixture_entity(test, 'TEST-PROVED-E2E', "Requirement proof E2E", passing, [
        verification_scope=end_to_end, proof_receipts=ReceiptJson]),
    assert_fixture_entity(symbol, 'SYM-PROVED-PRODUCTION', "requirement_proof", active, [
        sourceFile="packages/core/src/requirement_proof.pl", sourceLine=10,
        sourceColumn=0, sourceEndLine=30, sourceEndColumn=1]),
    assert_fixture_entity(symbol, 'SYM-PROVED-E2E', "requirement proof E2E test", active, [
        sourceFile="packages/core/tests/kb.plt", sourceLine=1300,
        sourceColumn=0, sourceEndLine=1340, sourceEndColumn=1]),
    kb_assert_relationship(constrains, 'REQ-PROVED', 'FACT-PROVED-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-PROVED', 'FACT-PROVED-PROPERTY', []),
    kb_assert_relationship(specified_by, 'REQ-PROVED', 'SCEN-PROVED', []),
    kb_assert_relationship(verified_by, 'SCEN-PROVED', 'TEST-PROVED-E2E', []),
    kb_assert_relationship(implements, 'SYM-PROVED-PRODUCTION', 'REQ-PROVED', []),
    kb_assert_relationship(covered_by, 'SYM-PROVED-PRODUCTION', 'TEST-PROVED-E2E', []),
    kb_assert_relationship(executable_for, 'SYM-PROVED-E2E', 'TEST-PROVED-E2E', []),
    % The failure side: an outcome set missing b is refused.
    assert_fixture_entity(fact, 'FACT-PROVED-PARTIAL', "Partial proof outcomes", active, [
        fact_kind=property_value, subject_key="kibi.coverage.report",
        property_key="proof_outcomes", operator=eq, value_type=set, value_set=["a"]]),
    assert_fixture_entity(scenario, 'SCEN-PROVED-NEGATIVE', "A partial proof is refused", active,
        [expects=rejection]),
    kb_assert_relationship(assumes, 'SCEN-PROVED-NEGATIVE', 'FACT-PROVED-PARTIAL', []),
    kb_assert_relationship(specified_by, 'REQ-PROVED', 'SCEN-PROVED-NEGATIVE', []),
    kb_assert_relationship(verified_by, 'SCEN-PROVED-NEGATIVE', 'TEST-PROVED-E2E', []).

% The coverage row of REQ-PROVED with TEST-PROVED-EXHAUSTIVE verifying
% SCEN-PROVED through a v2 receipt that carries Certificate and Digest.
proved_level(Snapshot, Certificate, Digest, Row) :-
    proof_receipt_v2_json('TEST-PROVED-EXHAUSTIVE', Snapshot, Certificate, Digest, Json),
    proved_level_json(Json, Row).

proved_level_json(Json, Row) :-
    assert_fixture_entity(test, 'TEST-PROVED-EXHAUSTIVE', "Exhaustive proof", passing, [
        verification_scope=unit, proof_receipts=Json]),
    forall(member(ScenarioId, ['SCEN-PROVED', 'SCEN-PROVED-NEGATIVE']),
        (   kb_relationship(verified_by, ScenarioId, 'TEST-PROVED-EXHAUSTIVE')
        ->  true
        ;   kb_assert_relationship(verified_by, ScenarioId, 'TEST-PROVED-EXHAUSTIVE', [])
        )),
    coverage_report_json(req, [], true, true, 100, 0,
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        '2026-08-10T12:05:00Z', 604800, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-PROVED', Row).

proof_receipt_v2_json(TestId, Snapshot, Certificate, Digest, Json) :-
    proof_receipt_v2_json(TestId, Snapshot, Certificate, Digest,
        [_{claim_key: "CLAIM-ABCDEF0123456789", requirement_id: "REQ-PROVED",
           fact_id: "FACT-PROVED-PROPERTY", binding: "derived", scope: "code",
           obligation: _{kind: "set_equals", members: ["a", "b"]}}], Json).

proof_receipt_v2_json(TestId, Snapshot, Certificate, Digest, Bindings, Json) :-
    proof_receipt_json_scoped('PR-TEST000000077', TestId, unit, Snapshot, passed,
        '2026-08-10T11:55:00Z', '2026-08-10T12:00:00Z', V1Json),
    atom_json_dict(V1Json, [V1], [value_string_as(atom)]),
    put_dict(_{version: 'kibi.proof-receipt.v2', kind: exhaustive, evidence_level: proved,
               certificate: Certificate, certificate_digest: Digest}, V1, V2a),
    (   Bindings == []
    ->  V2 = V2a
    ;   put_dict(claim_bindings, V2a, Bindings, V2)
    ),
    atom_json_dict(JsonAtom, [V2], []),
    atom_string(JsonAtom, Json).

:- end_tests(requirement_proved_evidence).

:- begin_tests(requirement_evidence_floors).

test(evidence_floor_defaults_from_firmness_and_honours_required_evidence, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-FLOOR-AGENT', "Agent only", open, [priority=must, origin="{\"kind\":\"agent\"}"]),
    assert_fixture_entity(req, 'REQ-FLOOR-PERSON', "Person stated", open, [priority=must]),
    assert_fixture_entity(req, 'REQ-FLOOR-LOWERED', "Person stated, asserted is enough", open, [priority=must, required_evidence=asserted]),
    assert_fixture_entity(req, 'REQ-FLOOR-RAISED', "Agent wrote, needs tests", open, [priority=must, required_evidence=tested, origin="{\"kind\":\"agent\"}"]),
    assert_fixture_entity(req, 'REQ-FLOOR-EXEMPT', "Exempt", open, [priority=must, proof_exempt=true, proof_exempt_reason="Outside proof scope"]),
    coverage_report_json(req, [], true, true, 100, 0, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-FLOOR-AGENT', Agent),
    assertion(Agent.evidenceFloor = _{required: unverified, source: firmness, status: met}),
    coverage_row(Report.rows, 'REQ-FLOOR-PERSON', Person),
    assertion(Person.evidenceFloor = _{required: tested, source: firmness, status: below}),
    coverage_row(Report.rows, 'REQ-FLOOR-LOWERED', Lowered),
    assertion(Lowered.evidenceFloor = _{required: asserted, source: explicit, status: met}),
    coverage_row(Report.rows, 'REQ-FLOOR-RAISED', Raised),
    assertion(Raised.evidenceLevel == unverified),
    assertion(Raised.evidenceFloor = _{required: tested, source: explicit, status: below}),
    coverage_row(Report.rows, 'REQ-FLOOR-EXEMPT', Exempt),
    assertion(\+ get_dict(evidenceFloor, Exempt, _)),
    discovery:evidence_floor_json(strict_snapshot, _{}, unknown, '1970-01-01T00:00:00Z', 604800, FloorJson),
    json_string_dict(FloorJson, Floors),
    assertion(Floors.evaluated == 4),
    findall(Id-Status, (member(Row, Floors.rows), Id = Row.id, Status = Row.status), Below),
    assertion(Below == ['REQ-FLOOR-PERSON'-below, 'REQ-FLOOR-RAISED'-below]).

test(evidence_floor_sets_aside_only_freshness_gaps) :-
    Candidate = _{testId: 'TEST-E2E', qualifies: false, reason: receipt_snapshot_mismatch, secondaryReasons: [], scope: end_to_end},
    Stale = _{productionSymbols: _{uncoveredSymbols: ['SYM-A'], explanations: [_{symbolId: 'SYM-A', coverageCandidates: [Candidate]}]}},
    assertion(requirement_proof:freshness_only_gaps([stale_proof_receipt], Stale)),
    assertion(requirement_proof:freshness_only_gaps([stale_proof_receipt, missing_production_symbol_coverage], Stale)),
    % A unit-scoped candidate never becomes E2E coverage by re-proving.
    put_dict(scope, Candidate, unit, UnitCandidate),
    Unit = _{productionSymbols: _{uncoveredSymbols: ['SYM-A'], explanations: [_{symbolId: 'SYM-A', coverageCandidates: [UnitCandidate]}]}},
    assertion(\+ requirement_proof:freshness_only_gaps([stale_proof_receipt, missing_production_symbol_coverage], Unit)),
    % A symbol without any covered_by link stays a real gap.
    NoLink = _{productionSymbols: _{uncoveredSymbols: ['SYM-A'], explanations: [_{symbolId: 'SYM-A', coverageCandidates: []}]}},
    assertion(\+ requirement_proof:freshness_only_gaps([stale_proof_receipt, missing_production_symbol_coverage], NoLink)),
    % Semantic gaps and missing receipts are never freshness-only.
    assertion(\+ requirement_proof:freshness_only_gaps([stale_proof_receipt, missing_semantic_inventory], Stale)),
    assertion(\+ requirement_proof:freshness_only_gaps([missing_proof_receipt], Stale)),
    assertion(\+ requirement_proof:freshness_only_gaps([], Stale)).

test(failure_side_waits_for_reproof_only_when_stale_certificates_prove_every_open_claim) :-
    Pending = _{negativePath: _{status: missing, claims: ['CLAIM-A', 'CLAIM-B'], pendingReproofClaims: ['CLAIM-A', 'CLAIM-B']}},
    assertion(requirement_proof:freshness_only_gaps([stale_proof_receipt, happy_path_only], Pending)),
    Partial = _{negativePath: _{status: missing, claims: ['CLAIM-A', 'CLAIM-B'], pendingReproofClaims: ['CLAIM-A']}},
    assertion(\+ requirement_proof:freshness_only_gaps([stale_proof_receipt, happy_path_only], Partial)),
    % The stale certificate receipt can belong to a unit-scope test, which
    % adds no stale_proof_receipt gap: the stage still waits only on re-proof.
    assertion(requirement_proof:freshness_only_gaps([happy_path_only], Pending)),
    assertion(\+ requirement_proof:freshness_only_gaps([happy_path_only], Partial)).

:- end_tests(requirement_evidence_floors).

:- begin_tests(requirement_applicability).

test(req_status_vocabulary_accepts_canonical_and_legacy_statuses, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-CANON-OPEN', "Canonical open", open, []),
    assert_fixture_entity(req, 'REQ-CANON-INPROG', "Canonical in_progress", in_progress, []),
    assert_fixture_entity(req, 'REQ-CANON-CLOSED', "Canonical closed", closed, []),
    assert_fixture_entity(req, 'REQ-LEGACY-ACTIVE', "Legacy active", active, []),
    assert_fixture_entity(req, 'REQ-LEGACY-APPROVED', "Legacy approved", approved, []),
    checks:check_req_status_vocabulary(Violations),
    Violations == [].

test(req_status_vocabulary_rejects_adr_statuses_on_requirements, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-ACCEPTED-STATUS', "Accepted status", accepted, [source="docs/requirements/REQ-ACCEPTED-STATUS.md"]),
    checks:check_req_status_vocabulary([violation('req-status-vocabulary', 'REQ-ACCEPTED-STATUS', Description, Suggestion, Source)]),
    assertion(sub_string(Description, _, _, _, "accepted")),
    assertion(sub_string(Suggestion, _, _, _, "proof_exempt")),
    Source == 'REQ-ACCEPTED-STATUS.md'.

test(req_status_vocabulary_is_wired_into_check_all, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-BAD-STATUS', "Bad status", accepted, []),
    checks:check_all(Dict),
    % The aggregated result must carry the rule and flag the bad requirement.
    assertion(member(violation('req-status-vocabulary', 'REQ-BAD-STATUS', _, _, _), Dict.req_status_vocabulary)),
    checks:check_req_status_vocabulary([_|_]).

test(requirement_proof_reports_typed_reason_for_noncurrent_status, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-ACCEPTED-NONCURRENT', "Accepted noncurrent", accepted, []),
    kb_entity('REQ-ACCEPTED-NONCURRENT', req, Props),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    requirement_proof:requirement_proof('REQ-ACCEPTED-NONCURRENT', Props, Context, Proof),
    Proof.proofStatus == not_applicable,
    Proof.proofGaps == [],
    Applicability = Proof.proofStages.applicability,
    Applicability.status == not_applicable,
    sub_atom(Applicability.reason, _, _, _, "status 'accepted' is not a current requirement status").

test(requirement_proof_reports_superseded_reason, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-OLD-SUPERSEDED', "Old requirement", closed, []),
    assert_fixture_entity(req, 'REQ-NEW-CURRENT', "New requirement", open, [priority=must]),
    kb_assert_relationship(supersedes, 'REQ-NEW-CURRENT', 'REQ-OLD-SUPERSEDED', []),
    kb_entity('REQ-OLD-SUPERSEDED', req, Props),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    requirement_proof:requirement_proof('REQ-OLD-SUPERSEDED', Props, Context, Proof),
    Applicability = Proof.proofStages.applicability,
    Applicability.status == not_applicable,
    sub_atom(Applicability.reason, _, _, _, "superseded").

test(requirement_proof_exempts_current_requirement_with_reason, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-EXEMPT', "Exempt requirement", open, [
        priority=must,
        proof_exempt=true,
        proof_exempt_reason="toolchain currency: verified by CI, not product E2E"
    ]),
    kb_entity('REQ-EXEMPT', req, Props),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    requirement_proof:requirement_proof('REQ-EXEMPT', Props, Context, Proof),
    Proof.proofStatus == not_applicable,
    Proof.proofGaps == [],
    Applicability = Proof.proofStages.applicability,
    Applicability.status == not_applicable,
    sub_atom(Applicability.reason, _, _, _, "toolchain currency").

test(requirement_proof_ignores_exemption_without_reason, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-EXEMPT-NO-REASON', "Exempt without reason", open, [
        priority=must,
        proof_exempt=true
    ]),
    kb_entity('REQ-EXEMPT-NO-REASON', req, Props),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    requirement_proof:requirement_proof('REQ-EXEMPT-NO-REASON', Props, Context, Proof),
    \+ Proof.proofStatus == not_applicable,
    \+ dict_has_key(Proof.proofStages, applicability).

test(coverage_report_status_filter_returns_only_matching_rows, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    seed_coverage_depth_fixture,
    coverage_report_json(req, [], false, [not_applicable], true, 100, 0, unknown, "1970-01-01T00:00:00Z", 604800, JsonString),
    json_string_dict(JsonString, Report),
    Report.rows == [].
test(coverage_report_status_filter_includes_not_applicable_with_reason, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-NA-STATUS', "N/A via status", accepted, []),
    coverage_report_json(req, [], false, [not_applicable], true, 100, 0, unknown, "1970-01-01T00:00:00Z", 604800, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-NA-STATUS', Row),
    Row.proofStatus == not_applicable,
    sub_atom(Row.proofStages.applicability.reason, _, _, _, "accepted"),
    Report.summary.total >= 1.

test(coverage_report_status_filter_can_enumerate_missing_rows, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    seed_coverage_depth_fixture,
    coverage_report_json(req, [], false, [missing], true, 100, 0, unknown, "1970-01-01T00:00:00Z", 604800, JsonString),
    json_string_dict(JsonString, Report),
    coverage_row(Report.rows, 'REQ-UNIT-ONLY', Row),
    Row.proofStatus == missing,
    forall(member(R, Report.rows), R.proofStatus == missing).

test(production_symbol_stage_reports_reason_with_status, [setup(setup_kb), cleanup(cleanup_kb), nondet]) :-
    assert_fixture_entity(req, 'REQ-STAGE-REASON', "Stage reason", active, [priority=must]),
    kb_entity('REQ-STAGE-REASON', req, _Props),
    requirement_proof:production_symbol_stage('REQ-STAGE-REASON', [], Stage, _),
    Stage.status == missing,
    sub_atom(Stage.reason, _, _, _, "no production symbols implement").

dict_has_key(Dict, Key) :- is_dict(Dict), get_dict(Key, Dict, _).

:- end_tests(requirement_applicability).

% ------------------------------------------------------------------
% Per-generation proof memos and bounded JSON decode memos
:- begin_tests(kb_proof_memos).

memo_proof(ReqId, Context, Proof) :-
    kb_entity(ReqId, req, Props),
    requirement_proof:requirement_proof(ReqId, Props, Context, Proof).

memo_compute(ReqId, Context, Proof) :-
    kb_entity(ReqId, req, Props),
    requirement_proof:compute_requirement_proof(ReqId, Props, Context, Proof).

proof_memo_keys(Keys) :-
    findall(Key, kb:kb_requirement_proof_memo(_, Key, _), Keys0),
    sort(Keys0, Keys).

proof_memo_count(Count) :-
    aggregate_all(count, kb:kb_requirement_proof_memo(_, _, _), Count).

feasibility_memo_count(Count) :-
    aggregate_all(count, kb:kb_scenario_feasibility_memo(_, _, _), Count).

memo_feasibility_fixture :-
    assert_fixture_entity(fact, 'FACT-QUOTA-SUBJECT', "Client call quota", active,
        [fact_kind=subject, subject_key="client.call_quota"]),
    assert_fixture_entity(fact, 'FACT-QUOTA-POSITIVE', "Remaining quota above zero", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=gt, value_type=int, value_int=0]),
    assert_fixture_entity(fact, 'FACT-QUOTA-ZERO', "Remaining quota is zero", active,
        [fact_kind=property_value, subject_key="client.call_quota", property_key="remaining",
         operator=eq, value_type=int, value_int=0]),
    assert_fixture_entity(req, 'REQ-QUOTA-CALL', "A client may call only with remaining quota", open, []),
    kb_assert_relationship(constrains, 'REQ-QUOTA-CALL', 'FACT-QUOTA-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-QUOTA-CALL', 'FACT-QUOTA-POSITIVE', []),
    assert_fixture_entity(scenario, 'SCEN-ZERO-QUOTA-CALL', "A zero-quota promo call succeeds", active,
        [expects=success]),
    kb_assert_relationship(assumes, 'SCEN-ZERO-QUOTA-CALL', 'FACT-QUOTA-ZERO', []).

% A warm engine keeps a requirement's proof only for the generation it was
% computed on: a link written after the first read changes the next one.
test(requirement_proof_memo_follows_writes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-MEMO-PROOF', "Memoized proof", open, [priority=must]),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    memo_proof('REQ-MEMO-PROOF', Context, First),
    assertion(First.proofStages.scenarios.status == missing),
    assertion(kb:kb_requirement_proof_memo('REQ-MEMO-PROOF', _, _)),
    memo_proof('REQ-MEMO-PROOF', Context, Again),
    assertion(Again =@= First),
    assert_fixture_entity(scenario, 'SCEN-MEMO-PROOF', "Memoized scenario", active, [expects=success]),
    kb_assert_relationship(specified_by, 'REQ-MEMO-PROOF', 'SCEN-MEMO-PROOF', []),
    memo_proof('REQ-MEMO-PROOF', Context, Linked),
    assertion(Linked.proofStages.scenarios.scenarios == ['SCEN-MEMO-PROOF']),
    assertion(Linked.proofStages.scenarios.status \== missing),
    memo_compute('REQ-MEMO-PROOF', Context, Computed),
    assertion(Linked =@= Computed),
    % The stale generation's entries are gone: one key is live at a time.
    proof_memo_keys(Keys),
    assertion(Keys = [_]).

% The memo key carries the proof parameters: a different checkedAt or
% binding mode is a different proof, not a memo hit.
test(requirement_proof_memo_is_keyed_by_proof_parameters, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-MEMO-PARAMS', "Parameterized proof", open, [priority=must]),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, ContextA),
    requirement_proof:requirement_proof_context(unknown, "2026-05-01T00:00:00Z", 604800, ContextB),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800,
                                                per_contract, _{}, ContextC),
    assertion(ContextA.proofMemoKey \== ContextB.proofMemoKey),
    assertion(ContextA.proofMemoKey \== ContextC.proofMemoKey),
    memo_proof('REQ-MEMO-PARAMS', ContextA, ProofA),
    proof_memo_keys([KeyA]),
    assertion(KeyA = key(_, ContextA.proofMemoKey)),
    memo_proof('REQ-MEMO-PARAMS', ContextB, ProofB),
    proof_memo_keys([KeyB]),
    assertion(KeyB = key(_, ContextB.proofMemoKey)),
    assertion(KeyA \== KeyB),
    memo_compute('REQ-MEMO-PARAMS', ContextA, ComputedA),
    memo_compute('REQ-MEMO-PARAMS', ContextB, ComputedB),
    assertion(ProofA =@= ComputedA),
    assertion(ProofB =@= ComputedB),
    memo_proof('REQ-MEMO-PARAMS', ContextC, ProofC),
    memo_compute('REQ-MEMO-PARAMS', ContextC, ComputedC),
    assertion(ProofC =@= ComputedC),
    % A context without the key (an older caller) is never memoized.
    del_dict(proofMemoKey, ContextA, _, Legacy),
    proof_memo_count(BeforeLegacy),
    memo_proof('REQ-MEMO-PARAMS', Legacy, ProofLegacy),
    proof_memo_count(AfterLegacy),
    assertion(AfterLegacy == BeforeLegacy),
    assertion(ProofLegacy =@= ComputedA).

% What-if staging runs inside an RDF transaction: the proof there reads the
% staged KB and leaves no memo entry behind, and the rollback restores the
% generation's proof.
test(requirement_proof_memo_is_bypassed_inside_a_transaction, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-MEMO-TX', "Staged proof", open, [priority=must]),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    memo_proof('REQ-MEMO-TX', Context, Before),
    assertion(Before.proofStages.scenarios.status == missing),
    proof_memo_count(CountBefore),
    catch(rdf_transaction((
              assert_fixture_entity(scenario, 'SCEN-MEMO-TX', "Staged scenario", active, [expects=success]),
              kb_assert_relationship(specified_by, 'REQ-MEMO-TX', 'SCEN-MEMO-TX', []),
              memo_proof('REQ-MEMO-TX', Context, Staged),
              assertion(Staged.proofStages.scenarios.scenarios == ['SCEN-MEMO-TX']),
              proof_memo_count(CountInside),
              assertion(CountInside == CountBefore),
              throw(rollback_probe)
          )),
          rollback_probe,
          true),
    memo_proof('REQ-MEMO-TX', Context, After),
    assertion(After =@= Before),
    memo_compute('REQ-MEMO-TX', Context, Computed),
    assertion(After =@= Computed).

% The feasibility analysis of a scenario follows the KB the same way.
test(scenario_feasibility_memo_follows_writes_and_skips_transactions, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    memo_feasibility_fixture,
    assertion(checks:scenario_feasibility_outcome('SCEN-ZERO-QUOTA-CALL', infeasible(_))),
    assertion(kb:kb_scenario_feasibility_memo('SCEN-ZERO-QUOTA-CALL', _, _)),
    checks:scenario_feasibility_analysis('SCEN-ZERO-QUOTA-CALL', Memoized),
    checks:compute_scenario_feasibility_analysis('SCEN-ZERO-QUOTA-CALL', Computed),
    assertion(Memoized =@= Computed),
    assert_fixture_entity(req, 'REQ-QUOTA-PROMO-EXCEPTION', "Promo calls are exempt from the quota", open,
        [approved_by="Product owner", approval_ref="DEC-42"]),
    kb_assert_relationship(exempts, 'REQ-QUOTA-PROMO-EXCEPTION', 'REQ-QUOTA-CALL', []),
    kb_assert_relationship(specified_by, 'REQ-QUOTA-PROMO-EXCEPTION', 'SCEN-ZERO-QUOTA-CALL', []),
    assertion(checks:scenario_feasibility_outcome('SCEN-ZERO-QUOTA-CALL', feasible_by_exception)),
    feasibility_memo_count(CountBefore),
    catch(rdf_transaction((
              assert_fixture_entity(scenario, 'SCEN-STAGED-ZERO-QUOTA', "Staged zero-quota call", active,
                  [expects=success]),
              kb_assert_relationship(assumes, 'SCEN-STAGED-ZERO-QUOTA', 'FACT-QUOTA-ZERO', []),
              assertion(checks:scenario_feasibility_outcome('SCEN-STAGED-ZERO-QUOTA', infeasible(_))),
              feasibility_memo_count(CountInside),
              assertion(CountInside == CountBefore),
              throw(rollback_probe)
          )),
          rollback_probe,
          true),
    assertion(\+ kb:kb_scenario_feasibility_memo('SCEN-STAGED-ZERO-QUOTA', _, _)),
    assertion(checks:scenario_feasibility_outcome('SCEN-ZERO-QUOTA-CALL', feasible_by_exception)).

% The stages before the receipt judgement are kept per generation apart from
% checkedAt: two checks a second apart share them, and each still gets the
% proof its own parameters give.
test(receipt_independent_stages_are_shared_across_checked_at, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-MEMO-LADDER', "Shared ladder", open, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-MEMO-LADDER', "Ladder scenario", active, [expects=success]),
    kb_assert_relationship(specified_by, 'REQ-MEMO-LADDER', 'SCEN-MEMO-LADDER', []),
    requirement_proof:requirement_proof_context(unknown, "2026-05-01T00:00:00Z", 604800, ContextA),
    requirement_proof:requirement_proof_context(unknown, "2026-05-01T00:00:01Z", 604800, ContextB),
    assertion(ContextA.ladderMemoKey == ContextB.ladderMemoKey),
    memo_proof('REQ-MEMO-LADDER', ContextA, ProofA),
    memo_proof('REQ-MEMO-LADDER', ContextB, ProofB),
    aggregate_all(count, kb:kb_requirement_ladder_memo('REQ-MEMO-LADDER', _, _), Ladders),
    assertion(Ladders == 1),
    assertion(ProofA.proofStages.passingE2e.checkedAt == '2026-05-01T00:00:00Z'),
    assertion(ProofB.proofStages.passingE2e.checkedAt == '2026-05-01T00:00:01Z'),
    retractall(kb:kb_requirement_ladder_memo(_, _, _)),
    retractall(kb:kb_requirement_proof_memo(_, _, _)),
    memo_compute('REQ-MEMO-LADDER', ContextB, Fresh),
    assertion(ProofB =@= Fresh),
    % A write starts a new generation: the next proof reads the new scenario.
    assert_fixture_entity(scenario, 'SCEN-MEMO-LADDER-2', "Second ladder scenario", active, [expects=success]),
    kb_assert_relationship(specified_by, 'REQ-MEMO-LADDER', 'SCEN-MEMO-LADDER-2', []),
    memo_proof('REQ-MEMO-LADDER', ContextB, Linked),
    assertion(Linked.proofStages.scenarios.scenarios == ['SCEN-MEMO-LADDER', 'SCEN-MEMO-LADDER-2']),
    % A context without the findings key (an older caller) is not memoized.
    del_dict(ladderMemoKey, ContextA, _, Legacy),
    retractall(kb:kb_requirement_ladder_memo(_, _, _)),
    del_dict(proofMemoKey, Legacy, _, LegacyNoProofKey),
    memo_proof('REQ-MEMO-LADDER', LegacyNoProofKey, _),
    assertion(\+ kb:kb_requirement_ladder_memo(_, _, _)).

test(receipt_independent_stages_skip_transactions, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-MEMO-LADDER-TX', "Staged ladder", open, [priority=must]),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    memo_proof('REQ-MEMO-LADDER-TX', Context, Before),
    findall(K, kb:kb_requirement_ladder_memo(_, K, _), KeysBefore),
    catch(rdf_transaction((
              assert_fixture_entity(scenario, 'SCEN-MEMO-LADDER-TX', "Staged scenario", active, [expects=success]),
              kb_assert_relationship(specified_by, 'REQ-MEMO-LADDER-TX', 'SCEN-MEMO-LADDER-TX', []),
              memo_proof('REQ-MEMO-LADDER-TX', Context, Staged),
              assertion(Staged.proofStages.scenarios.scenarios == ['SCEN-MEMO-LADDER-TX']),
              findall(K, kb:kb_requirement_ladder_memo(_, K, _), KeysInside),
              assertion(KeysInside == KeysBefore),
              throw(rollback_probe)
          )),
          rollback_probe,
          true),
    memo_proof('REQ-MEMO-LADDER-TX', Context, After),
    assertion(After =@= Before).

% Status's source index is kept per generation; a write is seen at once and
% a staged write leaves the kept index alone.
test(status_source_index_follows_writes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-STATUS-INDEX', "Indexed source", open,
        [source="docs/requirements/REQ-STATUS-INDEX.md"]),
    status:entity_source_id_index(First),
    assertion(get_dict('docs/requirements/REQ-STATUS-INDEX.md', First, ['REQ-STATUS-INDEX'])),
    status:entity_source_id_index(Again),
    assertion(Again == First),
    assertion(kb:kb_status_source_index_memo(_, _)),
    assert_fixture_entity(req, 'REQ-STATUS-INDEX-2', "Second source", open,
        [source="docs/requirements/REQ-STATUS-INDEX-2.md"]),
    status:entity_source_id_index(Second),
    assertion(get_dict('docs/requirements/REQ-STATUS-INDEX-2.md', Second, ['REQ-STATUS-INDEX-2'])),
    catch(rdf_transaction((
              assert_fixture_entity(req, 'REQ-STATUS-STAGED', "Staged source", open,
                  [source="docs/requirements/REQ-STATUS-STAGED.md"]),
              status:entity_source_id_index(Staged),
              assertion(get_dict('docs/requirements/REQ-STATUS-STAGED.md', Staged, _)),
              throw(rollback_probe)
          )),
          rollback_probe,
          true),
    status:entity_source_id_index(AfterRollback),
    assertion(\+ get_dict('docs/requirements/REQ-STATUS-STAGED.md', AfterRollback, _)),
    status:compute_entity_source_id_index(Computed),
    assertion(AfterRollback == Computed).

:- end_tests(kb_proof_memos).

:- begin_tests(kb_json_memos).

reset_json_memo :-
    retractall(checks:json_text_memo(_, _)),
    retractall(checks:json_text_memo_size(_)).

% The same text is one memo entry whether a rule asks for an object or a
% list, and the shape check stays with the caller.
test(json_text_memo_keeps_one_entry_per_text, [setup(reset_json_memo), cleanup(reset_json_memo)]) :-
    checks:json_text_term('{"a": 1}', Object),
    assertion(is_dict(Object)),
    assertion(get_dict(a, Object, 1)),
    assertion(checks:parse_json_object('{"a": 1}', _)),
    assertion(\+ checks:parse_json_list('{"a": 1}', _)),
    checks:json_text_term("[1, 2]", List),
    assertion(List == [1, 2]),
    assertion(checks:parse_json_list('[1, 2]', _)),
    assertion(\+ checks:parse_json_object('[1, 2]', _)),
    assertion(\+ checks:json_text_term('not json', _)),
    assertion(\+ checks:json_text_term('not json', _)),
    assertion(checks:json_text_memo('not json', invalid)),
    checks:json_text_memo_size(Size),
    assertion(Size == 3).

% The memo is bounded: once full it starts over, and a text parsed before
% the reset parses the same afterwards.
test(json_text_memo_resets_at_its_limit, [setup(reset_json_memo), cleanup(reset_json_memo)]) :-
    checks:json_text_memo_limit(Limit),
    Overflow is Limit + 2,
    forall(between(1, Overflow, Index),
           (   format(atom(Text), '{"index": ~d}', [Index]),
               checks:json_text_term(Text, Term),
               assertion(get_dict(index, Term, Index))
           )),
    checks:json_text_memo_size(Size),
    assertion(Size == 2),
    aggregate_all(count, checks:json_text_memo(_, _), Entries),
    assertion(Entries == 2),
    checks:json_text_term('{"index": 1}', First),
    assertion(get_dict(index, First, 1)),
    checks:json_text_memo_size(SizeAfter),
    assertion(SizeAfter == 3).

test(logic_rule_memo_remembers_rejected_bodies, [cleanup((retractall(logic_ir:logic_rule_memo(_, _)), retractall(logic_ir:logic_rule_memo_size(_))))]) :-
    retractall(logic_ir:logic_rule_memo(_, _)),
    retractall(logic_ir:logic_rule_memo_size(_)),
    assertion(\+ logic_ir:logic_rule_from_json('{"version": "kibi.logic.v0"}', _)),
    assertion(\+ logic_ir:logic_rule_from_json('not json', _)),
    assertion(\+ logic_ir:logic_rule_from_json('{"version": "kibi.logic.v0"}', _)),
    assertion(logic_ir:logic_rule_memo('{"version": "kibi.logic.v0"}', invalid)),
    assertion(logic_ir:logic_rule_memo('not json', invalid)),
    logic_ir:logic_rule_memo_size(Size),
    assertion(Size == 2).

% The rule memo is bounded like the JSON memo: once full it starts over,
% and every body still decodes.
test(logic_rule_memo_resets_at_its_limit, [cleanup((retractall(logic_ir:logic_rule_memo(_, _)), retractall(logic_ir:logic_rule_memo_size(_))))]) :-
    retractall(logic_ir:logic_rule_memo(_, _)),
    retractall(logic_ir:logic_rule_memo_size(_)),
    logic_ir:logic_rule_memo_limit(Limit),
    Overflow is Limit + 2,
    forall(between(1, Overflow, Index),
           (   format(atom(Text), '{"version":"kibi.logic.v1","kind":"k~d","modality":"assert"}', [Index]),
               logic_ir:logic_rule_from_json(Text, Rule),
               format(atom(Kind), 'k~d', [Index]),
               assertion(arg(1, Rule, Kind))
           )),
    logic_ir:logic_rule_memo_size(Size),
    assertion(Size == 2),
    aggregate_all(count, logic_ir:logic_rule_memo(_, _), Entries),
    assertion(Entries == 2).

:- end_tests(kb_json_memos).

:- begin_tests(kb_memo_contracts).

% Every generation memo answers from its entry for the current key, keeps
% one generation's entries, and is bypassed inside an RDF transaction.  A
% planted sentinel under the current key tells a memo answer from a
% computed one.

memo_rollback(Goal) :-
    catch(rdf_transaction((Goal, throw(memo_rollback))), memo_rollback, true).

memo_req(Id) :-
    assert_fixture_entity(req, Id, "Memo contract requirement", open, [priority=must]).

test(contradiction_witness_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:index_verification_key(domain_contradictions, Key),
    retractall(kb:kb_contradiction_witness_memo(_, _)),
    assertz(kb:kb_contradiction_witness_memo(Key, [sentinel])),
    checks:check_domain_contradiction_witnesses(Memo),
    assertion(Memo == [sentinel]),
    memo_rollback(( checks:check_domain_contradiction_witnesses(Staged),
                    assertion(Staged == []) )),
    findall(K-W, kb:kb_contradiction_witness_memo(K, W), AfterStaging),
    assertion(AfterStaging == [Key-[sentinel]]),
    retractall(kb:kb_contradiction_witness_memo(_, _)),
    assertz(kb:kb_contradiction_witness_memo(stale_key, [stale])),
    checks:check_domain_contradiction_witnesses(Fresh),
    assertion(Fresh == []),
    findall(K, kb:kb_contradiction_witness_memo(K, _), Keys),
    assertion(Keys == [Key]).

test(req_subject_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:index_verification_key(req_subjects, Key),
    list_to_assoc([sentinel-[1-'REQ-SENTINEL']], Sentinel),
    retractall(kb:kb_req_subject_memo(_, _)),
    assertz(kb:kb_req_subject_memo(Key, Sentinel)),
    kb:req_subject_index(Memo),
    assertion(Memo == Sentinel),
    retractall(kb:kb_req_subject_memo(_, _)),
    assertz(kb:kb_req_subject_memo(stale_key, Sentinel)),
    kb:req_subject_index(Fresh),
    assertion(assoc_to_list(Fresh, [])),
    findall(K, kb:kb_req_subject_memo(K, _), Keys),
    assertion(Keys == [Key]).

test(query_ids_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    memo_req('REQ-QUERY-MEMO'),
    kb_query_entities(req, none, [], none, 10, 0, _, Count0),
    assertion(Count0 == 1),
    findall(K-F, kb:kb_query_ids_memo(K, F, _), [Key-Filters]),
    % A hit answers from the kept ids.
    retractall(kb:kb_query_ids_memo(_, _, _)),
    assertz(kb:kb_query_ids_memo(Key, Filters, ['REQ-KEPT-A', 'REQ-KEPT-B'])),
    kb_query_entities(req, none, [], none, 10, 0, Rows, Count1),
    assertion(Count1 == 2),
    assertion(Rows == []),
    % An entry for another entity count is not this index's.
    Key = key(Generation, Legacy, _),
    retractall(kb:kb_query_ids_memo(_, _, _)),
    assertz(kb:kb_query_ids_memo(key(Generation, Legacy, other_count), Filters,
                                 ['REQ-KEPT-A', 'REQ-KEPT-B'])),
    kb_query_entities(req, none, [], none, 10, 0, _, Count2),
    assertion(Count2 == 1),
    findall(K, kb:kb_query_ids_memo(K, _, _), Keys),
    assertion(Keys == [Key]).

test(predicate_schema_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:index_verification_key(predicate_schemas, Key),
    Row = schema('FACT-KEPT-SCHEMA', kept, schema, 1, [subject], [thing]),
    retractall(kb:kb_predicate_schema_memo(_, _)),
    assertz(kb:kb_predicate_schema_memo(Key, [Row])),
    findall(F, predicate_schema(F, kept, schema, 1, _, _), Found),
    assertion(Found == ['FACT-KEPT-SCHEMA']),
    % A named fact is read from the KB, never from the kept rows.
    assertion(\+ predicate_schema('FACT-KEPT-SCHEMA', _, _, _, _, _)),
    memo_rollback(assertion(\+ predicate_schema(_, kept, schema, 1, _, _))),
    retractall(kb:kb_predicate_schema_memo(_, _)),
    assertz(kb:kb_predicate_schema_memo(stale_key, [Row])),
    assertion(\+ predicate_schema(_, kept, schema, 1, _, _)),
    findall(K, kb:kb_predicate_schema_memo(K, _), Keys),
    assertion(Keys == [Key]).

test(scenario_feasibility_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(scenario, 'SCEN-MEMO-B', "Second scenario", active, [expects=success]),
    kb:index_verification_key(scenario_feasibility, Key),
    retractall(kb:kb_scenario_feasibility_memo(_, _, _)),
    assertz(kb:kb_scenario_feasibility_memo('SCEN-MEMO-A', Key, kept_a)),
    checks:scenario_feasibility_analysis('SCEN-MEMO-A', A),
    assertion(A == kept_a),
    % An unbound scenario is never answered from the memo.
    (   checks:scenario_feasibility_analysis(_, Unbound)
    ->  assertion(Unbound \== kept_a)
    ;   true
    ),
    % Another scenario of the same generation joins the kept one.
    checks:scenario_feasibility_analysis('SCEN-MEMO-B', B),
    assertion(B \== kept_a),
    assertion(kb:kb_scenario_feasibility_memo('SCEN-MEMO-A', Key, kept_a)),
    assertion(kb:kb_scenario_feasibility_memo('SCEN-MEMO-B', Key, _)),
    memo_rollback(( checks:scenario_feasibility_analysis('SCEN-MEMO-A', Staged),
                    assertion(Staged \== kept_a) )),
    aggregate_all(count, kb:kb_scenario_feasibility_memo(_, _, _), AfterStaging),
    assertion(AfterStaging == 2),
    % A new generation drops the old one's entries.
    retractall(kb:kb_scenario_feasibility_memo(_, _, _)),
    assertz(kb:kb_scenario_feasibility_memo('SCEN-MEMO-A', stale_key, kept_a)),
    checks:scenario_feasibility_analysis('SCEN-MEMO-B', _),
    findall(S-K, kb:kb_scenario_feasibility_memo(S, K, _), Rows),
    assertion(Rows == ['SCEN-MEMO-B'-Key]).

test(requirement_proof_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    memo_req('REQ-PROOF-A'),
    memo_req('REQ-PROOF-B'),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    kb:index_verification_key(requirement_proof, IndexKey),
    Key = key(IndexKey, Context.proofMemoKey),
    retractall(kb:kb_requirement_proof_memo(_, _, _)),
    assertz(kb:kb_requirement_proof_memo('REQ-PROOF-A', Key, kept_a)),
    memo_proof('REQ-PROOF-A', Context, A),
    assertion(A == kept_a),
    memo_proof('REQ-PROOF-B', Context, B),
    assertion(B \== kept_a),
    assertion(kb:kb_requirement_proof_memo('REQ-PROOF-A', Key, kept_a)),
    memo_rollback(( memo_proof('REQ-PROOF-A', Context, Staged),
                    assertion(Staged \== kept_a) )),
    aggregate_all(count, kb:kb_requirement_proof_memo(_, _, _), AfterStaging),
    assertion(AfterStaging == 2),
    retractall(kb:kb_requirement_proof_memo(_, _, _)),
    assertz(kb:kb_requirement_proof_memo('REQ-PROOF-A', stale_key, kept_a)),
    memo_proof('REQ-PROOF-B', Context, _),
    findall(R-K, kb:kb_requirement_proof_memo(R, K, _), Rows),
    assertion(Rows == ['REQ-PROOF-B'-Key]).

% A test's receipt evidence is kept per generation, proof parameters and
% accepted scopes, answers every solution the computation gave, and is
% bypassed inside a transaction and for a context without the memo key.
test(test_receipt_evidence_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(test, 'TEST-MEMO-A', "Memo contract test", passing,
        [verification_scope=end_to_end]),
    assert_fixture_entity(test, 'TEST-MEMO-B', "Second memo contract test", passing,
        [verification_scope=end_to_end]),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:01Z", 604800, OtherContext),
    kb:index_verification_key(test_receipt_evidence, IndexKey),
    Key = key(IndexKey, Context.proofMemoKey),
    retractall(kb:kb_test_receipt_memo(_, _, _, _)),
    assertz(kb:kb_test_receipt_memo('TEST-MEMO-A', [end_to_end], Key, [kept_a, kept_b])),
    findall(E, requirement_proof:test_receipt_evidence(Context, [end_to_end], 'TEST-MEMO-A', E), Replayed),
    assertion(Replayed == [kept_a, kept_b]),
    % Another scope list, another test and another parameter set are not hits.
    requirement_proof:test_receipt_evidence(Context, [unit], 'TEST-MEMO-A', ScopeOut),
    assertion(ScopeOut \== kept_a),
    requirement_proof:test_receipt_evidence(Context, [end_to_end], 'TEST-MEMO-B', B),
    assertion(B \== kept_a),
    requirement_proof:test_receipt_evidence(OtherContext, [end_to_end], 'TEST-MEMO-A', OtherParams),
    assertion(OtherParams \== kept_a),
    % A new parameter set replaced the entries of the old one.
    findall(K, kb:kb_test_receipt_memo(_, _, K, _), Keys0),
    sort(Keys0, Keys),
    assertion(Keys == [key(IndexKey, OtherContext.proofMemoKey)]),
    % A staged write reads the staged KB and leaves the memo alone.
    retractall(kb:kb_test_receipt_memo(_, _, _, _)),
    assertz(kb:kb_test_receipt_memo('TEST-MEMO-A', [end_to_end], Key, [kept_a])),
    memo_rollback(( requirement_proof:test_receipt_evidence(Context, [end_to_end], 'TEST-MEMO-A', Staged),
                    assertion(Staged \== kept_a) )),
    aggregate_all(count, kb:kb_test_receipt_memo(_, _, _, _), AfterStaging),
    assertion(AfterStaging == 1),
    % A context without the key (an older caller) is never memoized.
    del_dict(proofMemoKey, Context, _, Legacy),
    requirement_proof:test_receipt_evidence(Legacy, [end_to_end], 'TEST-MEMO-A', LegacyEvidence),
    assertion(LegacyEvidence \== kept_a),
    aggregate_all(count, kb:kb_test_receipt_memo(_, _, _, _), AfterLegacy),
    assertion(AfterLegacy == 1),
    % An id that is no test has no evidence, and the memo remembers that.
    retractall(kb:kb_test_receipt_memo(_, _, _, _)),
    assertion(\+ requirement_proof:test_receipt_evidence(Context, [end_to_end], 'TEST-MEMO-NONE', _)),
    assertion(kb:kb_test_receipt_memo('TEST-MEMO-NONE', [end_to_end], Key, [])),
    assertion(\+ requirement_proof:test_receipt_evidence(Context, [end_to_end], 'TEST-MEMO-NONE', _)),
    % A write starts a new generation, which drops this one's entries.
    assert_fixture_entity(test, 'TEST-MEMO-C', "Third memo contract test", passing,
        [verification_scope=end_to_end]),
    requirement_proof:test_receipt_evidence(Context, [end_to_end], 'TEST-MEMO-C', _),
    kb:index_verification_key(test_receipt_evidence, NewIndexKey),
    findall(K, kb:kb_test_receipt_memo(_, _, K, _), NewKeys0),
    sort(NewKeys0, NewKeys),
    assertion(NewKeys == [key(NewIndexKey, Context.proofMemoKey)]).

memo_proof(ReqId, Context, Proof) :-
    kb_entity(ReqId, req, Props),
    requirement_proof:requirement_proof(ReqId, Props, Context, Proof).

memo_ladder(ReqId, Context, Ladder) :-
    kb_entity(ReqId, req, Props),
    requirement_proof:receipt_independent_stages(ReqId, Props, Context, Ladder).

ladder_key(ReqId, Context, key(IndexKey, Context.ladderMemoKey, PropsKey)) :-
    kb_entity(ReqId, req, Props),
    variant_sha1(Props, PropsKey),
    kb:index_verification_key(requirement_ladder, IndexKey).

test(requirement_ladder_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    memo_req('REQ-LADDER-A'),
    memo_req('REQ-LADDER-B'),
    requirement_proof:requirement_proof_context(unknown, "1970-01-01T00:00:00Z", 604800, Context),
    ladder_key('REQ-LADDER-A', Context, KeyA),
    ladder_key('REQ-LADDER-B', Context, KeyB),
    retractall(kb:kb_requirement_ladder_memo(_, _, _)),
    assertz(kb:kb_requirement_ladder_memo('REQ-LADDER-A', KeyA, kept_a)),
    memo_ladder('REQ-LADDER-A', Context, A),
    assertion(A == kept_a),
    memo_ladder('REQ-LADDER-B', Context, B),
    assertion(B \== kept_a),
    assertion(kb:kb_requirement_ladder_memo('REQ-LADDER-A', KeyA, kept_a)),
    memo_rollback(( memo_ladder('REQ-LADDER-A', Context, Staged),
                    assertion(Staged \== kept_a) )),
    aggregate_all(count, kb:kb_requirement_ladder_memo(_, _, _), AfterStaging),
    assertion(AfterStaging == 2),
    % One entry per requirement: other findings replace its earlier entry.
    KeyB = key(IndexKey, _, PropsB),
    retractall(kb:kb_requirement_ladder_memo(_, _, _)),
    assertz(kb:kb_requirement_ladder_memo('REQ-LADDER-B', key(IndexKey, other_findings, PropsB), old_b)),
    memo_ladder('REQ-LADDER-B', Context, _),
    findall(K, kb:kb_requirement_ladder_memo('REQ-LADDER-B', K, _), KeysB),
    assertion(KeysB == [KeyB]),
    % A new generation drops the old one's entries.
    retractall(kb:kb_requirement_ladder_memo(_, _, _)),
    assertz(kb:kb_requirement_ladder_memo('REQ-LADDER-A', key(stale_key, x, y), kept_a)),
    memo_ladder('REQ-LADDER-B', Context, _),
    findall(R, kb:kb_requirement_ladder_memo(R, _, _), Rows),
    assertion(Rows == ['REQ-LADDER-B']).

test(status_source_index_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:index_verification_key(status_source_index, Key),
    retractall(kb:kb_status_source_index_memo(_, _)),
    assertz(kb:kb_status_source_index_memo(Key, kept{})),
    status:entity_source_id_index(Memo),
    assertion(Memo == kept{}),
    memo_rollback(( status:entity_source_id_index(Staged),
                    assertion(Staged \== kept{}) )),
    assertion(kb:kb_status_source_index_memo(Key, kept{})),
    retractall(kb:kb_status_source_index_memo(_, _)),
    assertz(kb:kb_status_source_index_memo(stale_key, kept{})),
    status:entity_source_id_index(Fresh),
    assertion(Fresh \== kept{}),
    findall(K, kb:kb_status_source_index_memo(K, _), Keys),
    assertion(Keys == [Key]).

memo_cov_compute(Rows, Summary) :-
    flag(memo_cov_calls, N, N + 1),
    Rows = [_{id:"b", type:req}, _{id:"a", type:req}],
    Summary = _{rows:2}.

test(coverage_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    retractall(discovery:coverage_memo(_, _, _, _)),
    flag(memo_cov_calls, _, 0),
    Compute = plunit_kb_memo_contracts:memo_cov_compute,
    discovery:memo_sorted_coverage(args(one), Compute, Rows, Summary, _),
    assertion(get_dict(rows, Summary, 2)),
    length(Rows, 2),
    discovery:memo_sorted_coverage(args(one), Compute, Again, _, _),
    assertion(Again =@= Rows),
    flag(memo_cov_calls, AfterRepeat, AfterRepeat),
    assertion(AfterRepeat == 1),
    discovery:memo_sorted_coverage(args(two), Compute, _, _, _),
    flag(memo_cov_calls, AfterOther, AfterOther),
    assertion(AfterOther == 2),
    aggregate_all(count, discovery:coverage_memo(_, _, _, _), Kept),
    assertion(Kept == 1).

test(consistency_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:index_verification_key(kb_consistency, Key),
    retractall(kb:kb_consistency_memo(_, _, _)),
    assertz(kb:kb_consistency_memo(Key, kept_bundle, kept_report)),
    kb_consistency:consistency_verification(Bundle, Report),
    assertion(Bundle-Report == kept_bundle-kept_report),
    memo_rollback(( kb_consistency:consistency_verification(StagedBundle, _),
                    assertion(is_dict(StagedBundle)) )),
    assertion(kb:kb_consistency_memo(Key, kept_bundle, kept_report)),
    retractall(kb:kb_consistency_memo(_, _, _)),
    assertz(kb:kb_consistency_memo(stale_key, kept_bundle, kept_report)),
    kb_consistency:consistency_verification(FreshBundle, FreshReport),
    kb_consistency:compute_consistency_verification(ComputedBundle, ComputedReport),
    assertion(FreshBundle-FreshReport =@= ComputedBundle-ComputedReport),
    assertion(is_dict(FreshBundle)),
    findall(K, kb:kb_consistency_memo(K, _, _), Keys),
    assertion(Keys == [Key]).

% Detaching drops every generation memo, so a store attached next never
% answers from another store's entries.
test(detach_drops_generation_memos, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assertz(kb:kb_req_subject_memo(k, v)),
    assertz(kb:kb_contradiction_witness_memo(k, v)),
    assertz(kb:kb_consistency_memo(k, v, v)),
    assertz(kb:kb_predicate_schema_memo(k, v)),
    assertz(kb:kb_requirement_proof_memo(r, k, v)),
    assertz(kb:kb_requirement_ladder_memo(r, k, v)),
    assertz(kb:kb_status_source_index_memo(k, v)),
    assertz(kb:kb_scenario_feasibility_memo(s, k, v)),
    assertz(kb:kb_query_ids_memo(k, f, v)),
    kb_detach,
    assertion(\+ kb:kb_req_subject_memo(_, _)),
    assertion(\+ kb:kb_contradiction_witness_memo(_, _)),
    assertion(\+ kb:kb_consistency_memo(_, _, _)),
    assertion(\+ kb:kb_predicate_schema_memo(_, _)),
    assertion(\+ kb:kb_requirement_proof_memo(_, _, _)),
    assertion(\+ kb:kb_requirement_ladder_memo(_, _, _)),
    assertion(\+ kb:kb_status_source_index_memo(_, _)),
    assertion(\+ kb:kb_scenario_feasibility_memo(_, _, _)),
    assertion(\+ kb:kb_query_ids_memo(_, _, _)).

test(reporting_batch_with_no_failures_lists_none, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    memo_req('REQ-REPORT-A'),
    assert_fixture_entity(scenario, 'SCEN-REPORT-A', "Report scenario", active, [expects=success]),
    assert_fixture_entity(scenario, 'SCEN-REPORT-B', "Report scenario", active, [expects=success]),
    kb_assert_relationships_reporting(
        [ rel(specified_by, 'REQ-REPORT-A', 'SCEN-REPORT-A'),
          rel(specified_by, 'REQ-REPORT-A', 'SCEN-REPORT-B') ],
        Failed),
    assertion(Failed == []).

% A JSON inventory is read as JSON, so its objects stay dicts.
test(inventory_entries_reads_json_objects, []) :-
    checks:inventory_entries('[{"text": "a"}]', Entries),
    Entries = [Entry],
    assertion(is_dict(Entry)),
    assertion(get_dict(text, Entry, "a")).


speedup_property_fixture :-
    kb_assert_entity(fact, [
        id='fact-speed-subject', title="Speed subject", status=active,
        created_at="2026-02-20T00:00:00Z", updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="speed.subject"
    ]),
    kb_assert_entity(fact, [
        id='fact-speed-limit', title="Speed limit", status=active,
        created_at="2026-02-20T00:00:00Z", updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt", fact_kind=property_value,
        subject_key="speed.subject", property_key="limit",
        operator=eq, value_type=int, value_int=2
    ]),
    kb_assert_entity(req, [
        id='REQ-SPEED-LIMIT', title="Speed limit is two", status=active,
        created_at="2026-02-20T00:00:00Z", updated_at="2026-02-20T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-SPEED-LIMIT', 'fact-speed-subject', []),
    kb_assert_relationship(requires_property, 'REQ-SPEED-LIMIT', 'fact-speed-limit', []).

live_property_facts(Facts) :-
    findall(f(S, P, R, F, Fr, T),
            checks:live_property_fact(S, P, R, F, Fr, T),
            Facts0),
    msort(Facts0, Facts).

test(property_fact_index_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    speedup_property_fixture,
    live_property_facts(Live),
    assertion(Live = [f(_, _, 'REQ-SPEED-LIMIT', 'fact-speed-limit', _, _)]),
    findall(f(S, P, R, F, Fr, T),
            checks:current_property_fact(S, P, R, F, Fr, T), Indexed0),
    msort(Indexed0, Indexed),
    assertion(Indexed == Live),
    kb:index_verification_key(property_fact_index, Key),
    % The listing keeps one generation's rows plus its marker row.
    aggregate_all(count, kb:kb_property_fact_index(Key, _, _, _, _, _, _), Rows),
    assertion(Rows == 2),
    assertion(\+ ( kb:kb_property_fact_index(Other, _, _, _, _, _, _), Other \== Key )),
    % A planted row under the current key answers from the listing.
    assertz(kb:kb_property_fact_index(Key, planted, prop, 'REQ-PLANTED', 'FACT-PLANTED', none, none)),
    assertion(checks:current_property_fact(planted, prop, 'REQ-PLANTED', 'FACT-PLANTED', none, none)),
    % The marker row is never a fact.
    assertion(\+ checks:current_property_fact(_, _, -, _, _, _)),
    % Inside a transaction the facts are read afresh.
    memo_rollback(assertion(\+ checks:current_property_fact(planted, _, _, _, _, _))),
    % A stale listing is rebuilt for the current generation.
    retractall(kb:kb_property_fact_index(_, _, _, _, _, _, _)),
    assertz(kb:kb_property_fact_index(stale_key, planted, prop, 'REQ-PLANTED', 'FACT-PLANTED', none, none)),
    assertz(kb:kb_property_fact_index(stale_key, -, -, -, -, -, -)),
    assertion(\+ checks:current_property_fact(planted, _, _, _, _, _)),
    findall(f(S, P, R, F, Fr, T),
            checks:current_property_fact(S, P, R, F, Fr, T), Rebuilt0),
    msort(Rebuilt0, Rebuilt),
    assertion(Rebuilt == Live),
    assertion(\+ kb:kb_property_fact_index(stale_key, _, _, _, _, _, _)).

test(property_fact_index_empty_listing_is_kept, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assertion(\+ checks:current_property_fact(_, _, _, _, _, _)),
    kb:index_verification_key(property_fact_index, Key),
    findall(R, kb:kb_property_fact_index(Key, _, _, R, _, _, _), Rows),
    assertion(Rows == [-]),
    kb_detach,
    assertion(\+ kb:kb_property_fact_index(_, _, _, _, _, _, _)).

test(property_fact_index_feeds_scenario_constraints, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    speedup_property_fixture,
    live_property_facts([f(S, P, _, _, _, _)]),
    checks:property_constraints('SCEN-NONE', [S-P], none, Indexed),
    retractall(kb:kb_property_fact_index(_, _, _, _, _, _, _)),
    memo_rollback(( checks:property_constraints('SCEN-NONE', [S-P], none, Live),
                    nb_setval(speed_live_constraints, Live) )),
    nb_getval(speed_live_constraints, Live),
    assertion(Indexed =@= Live),
    assertion(Indexed = [_]).

:- end_tests(kb_memo_contracts).

:- begin_tests(kb_speedup_equivalence).

test(entity_id_to_uri_matches_formatted_text) :-
    forall(member(Id, ['REQ-1', "REQ-2", 3, 4.5, f(x), "quote'd"]),
           (   kb:entity_id_to_uri(Id, URI),
               format(atom(Expected), 'kb:entity/~w', [Id]),
               assertion(URI == Expected)
           )).

test(entity_type_reads_the_type_triple, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-TYPED', "Typed", open, []),
    assertion(kb:kb_entity_type('REQ-TYPED', req)),
    once(kb_entity('REQ-TYPED', Type, _)),
    assertion(Type == req),
    assertion(\+ kb:kb_entity_type('REQ-ABSENT', _)),
    assertz(kb:entity(scenario, 'SCEN-LEGACY', "Legacy", [])),
    call_cleanup(assertion(kb:kb_entity_type('SCEN-LEGACY', scenario)),
                 retractall(kb:entity(_, 'SCEN-LEGACY', _, _))).

test(entity_type_without_a_graph_reads_legacy_facts) :-
    assertz(kb:entity(test, 'TEST-LEGACY-ONLY', "Legacy", [])),
    call_cleanup(( assertion(kb:kb_entity_type('TEST-LEGACY-ONLY', test)),
                   assertion(\+ kb:kb_entity_type('TEST-NOWHERE', _)) ),
                 retractall(kb:entity(_, 'TEST-LEGACY-ONLY', _, _))).

test(relationship_write_still_refuses_missing_endpoints, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-END', "End", open, []),
    catch(kb_assert_relationship_no_audit(relates_to, 'REQ-END', 'REQ-GONE', []), E1, true),
    assertion(E1 = error(existence_error(entity, 'REQ-GONE'), _)),
    catch(kb_assert_relationship_no_audit(relates_to, 'REQ-GONE', 'REQ-END', []), E2, true),
    assertion(E2 = error(existence_error(entity, 'REQ-GONE'), _)).

test(test_coverage_is_the_same_from_either_end, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-COV-A', "Covered A", open, []),
    assert_fixture_entity(req, 'REQ-COV-B', "Covered B", open, []),
    assert_fixture_entity(scenario, 'SCEN-COV-A', "Scenario A", active, []),
    assert_fixture_entity(scenario, 'SCEN-COV-B', "Scenario B", active, []),
    assert_fixture_entity(test, 'TEST-COV', "Covering test", active, []),
    kb_assert_relationship(specified_by, 'REQ-COV-A', 'SCEN-COV-A', []),
    kb_assert_relationship(specified_by, 'REQ-COV-B', 'SCEN-COV-B', []),
    kb_assert_relationship(validates, 'TEST-COV', 'SCEN-COV-A', []),
    kb_assert_relationship(verified_by, 'SCEN-COV-B', 'TEST-COV', []),
    findall(R, kb:test_covers_requirement('TEST-COV', R), FromTest0),
    msort(FromTest0, FromTest),
    findall(R, ( member(R, ['REQ-COV-A', 'REQ-COV-B']),
                 kb:test_covers_requirement('TEST-COV', R) ), Bound),
    findall(T-R, kb:test_covers_requirement(T, R), Pairs0),
    msort(Pairs0, Pairs),
    assertion(FromTest == ['REQ-COV-A', 'REQ-COV-B']),
    assertion(Bound == ['REQ-COV-A', 'REQ-COV-B']),
    assertion(Pairs == ['TEST-COV'-'REQ-COV-A', 'TEST-COV'-'REQ-COV-B']).

:- end_tests(kb_speedup_equivalence).

:- begin_tests(kb_conflict_pairing).

% The indexed pairings must give the solutions, in the order, that pairing
% every current requirement with every other one gives, in each binding
% mode a caller uses.

pairing_fixture :-
    assert_fixture_entity(fact, 'FACT-PAIR-SUBJECT-X', "Subject x", active,
        [fact_kind=subject, subject_key="pair.x"]),
    assert_fixture_entity(fact, 'FACT-PAIR-SUBJECT-Y', "Subject y", active,
        [fact_kind=subject, subject_key="pair.y"]),
    forall(member(Id-Value, ['FACT-PAIR-LIMIT-1'-1, 'FACT-PAIR-LIMIT-2'-2, 'FACT-PAIR-LIMIT-3'-3]),
           assert_fixture_entity(fact, Id, "Limit", active,
               [fact_kind=property_value, subject_key="pair.x", property_key="limit",
                operator=eq, value_type=int, value_int=Value])),
    assert_fixture_entity(fact, 'FACT-PAIR-CAN', "User can read", active,
        [fact_kind=predicate, predicate_name="can", predicate_namespace="auth",
         predicate_args=["user", "read", "post"], polarity=assert,
         canonical_key="auth.can(user,read,post).assert"]),
    assert_fixture_entity(fact, 'FACT-PAIR-CANNOT', "User cannot read", active,
        [fact_kind=predicate, predicate_name="can", predicate_namespace="auth",
         predicate_args=["user", "read", "post"], polarity=deny,
         canonical_key="auth.can(user,read,post).deny"]),
    assert_fixture_entity(fact, 'FACT-PAIR-WRITE', "User can write", active,
        [fact_kind=predicate, predicate_name="can", predicate_namespace="auth",
         predicate_args=["user", "write", "post"], polarity=assert,
         canonical_key="auth.can(user,write,post).assert"]),
    forall(member(Id, ['REQ-PAIR-A', 'REQ-PAIR-B', 'REQ-PAIR-C', 'REQ-PAIR-D']),
           assert_fixture_entity(req, Id, "Pairing requirement", open, [])),
    assert_fixture_entity(req, 'REQ-PAIR-AOLD', "Deprecated requirement", deprecated, []),
    forall(member(Req-Fact, [ 'REQ-PAIR-A'-'FACT-PAIR-SUBJECT-X',
                              'REQ-PAIR-B'-'FACT-PAIR-SUBJECT-X',
                              'REQ-PAIR-B'-'FACT-PAIR-SUBJECT-Y',
                              'REQ-PAIR-C'-'FACT-PAIR-SUBJECT-X',
                              'REQ-PAIR-C'-'FACT-PAIR-SUBJECT-Y',
                              'REQ-PAIR-D'-'FACT-PAIR-SUBJECT-X',
                              'REQ-PAIR-AOLD'-'FACT-PAIR-SUBJECT-X' ]),
           kb_assert_relationship(constrains, Req, Fact, [])),
    forall(member(Req-Fact, [ 'REQ-PAIR-A'-'FACT-PAIR-LIMIT-1',
                              'REQ-PAIR-B'-'FACT-PAIR-LIMIT-2',
                              'REQ-PAIR-C'-'FACT-PAIR-LIMIT-3' ]),
           kb_assert_relationship(requires_property, Req, Fact, [])),
    forall(member(Req-Fact, [ 'REQ-PAIR-A'-'FACT-PAIR-CAN',
                              'REQ-PAIR-B'-'FACT-PAIR-CANNOT',
                              'REQ-PAIR-B'-'FACT-PAIR-WRITE',
                              'REQ-PAIR-C'-'FACT-PAIR-CAN',
                              'REQ-PAIR-D'-'FACT-PAIR-CANNOT',
                              'REQ-PAIR-AOLD'-'FACT-PAIR-CANNOT' ]),
           kb_assert_relationship(requires_predicate, Req, Fact, [])).

pairing_reqs(['REQ-PAIR-A', 'REQ-PAIR-AOLD', 'REQ-PAIR-B', 'REQ-PAIR-C', 'REQ-PAIR-D', 'REQ-PAIR-NONE']).

reference_subject_pair(ReqA, ReqB, SubjectKey) :-
    kb:current_req(ReqA),
    kb:current_req(ReqB),
    ReqA @< ReqB,
    kb_relationship(constrains, ReqA, SubjectFactA),
    kb_relationship(constrains, ReqB, SubjectFactB),
    kb:fact_subject_key(SubjectFactA, SubjectKey),
    kb:fact_subject_key(SubjectFactB, SubjectKey).

reference_predicate_pair(ReqA, ReqB, FactA, FactB, Ns, Name, Args, PolarityA, PolarityB) :-
    kb:current_req(ReqA),
    kb:current_req(ReqB),
    ReqA @< ReqB,
    kb:effective_req_predicate(ReqA, FactA, Ns, Name, Args, PolarityA),
    kb:effective_req_predicate(ReqB, FactB, Ns, Name, Args, PolarityB).

same_subject_pairs(ReqA, ReqB) :-
    findall(ReqA-ReqB-K, kb:subject_conflict_pair(ReqA, ReqB, K), Actual),
    findall(ReqA-ReqB-K, reference_subject_pair(ReqA, ReqB, K), Expected),
    assertion(Actual == Expected).

same_predicate_pairs(ReqA, ReqB) :-
    findall(p(ReqA, ReqB, FA, FB, Ns, N, Args, PA, PB),
            kb:predicate_conflict_pair(ReqA, ReqB, FA, FB, Ns, N, Args, PA, PB),
            Actual),
    findall(p(ReqA, ReqB, FA, FB, Ns, N, Args, PA, PB),
            reference_predicate_pair(ReqA, ReqB, FA, FB, Ns, N, Args, PA, PB),
            Expected),
    assertion(Actual == Expected).

test(subject_pairs_match_the_full_enumeration_in_every_mode, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    pairing_fixture,
    findall(A-B, reference_subject_pair(A, B, _), AllPairs),
    assertion(AllPairs \== []),
    same_subject_pairs(_, _),
    pairing_reqs(Reqs),
    forall(member(Req, Reqs),
           ( same_subject_pairs(Req, _),
             same_subject_pairs(_, Req) )),
    forall(( member(A, Reqs), member(B, Reqs) ),
           same_subject_pairs(A, B)).

test(predicate_pairs_match_the_full_enumeration_in_every_mode, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    pairing_fixture,
    findall(A-B, reference_predicate_pair(A, B, _, _, _, _, _, _, _), AllPairs),
    assertion(AllPairs \== []),
    same_predicate_pairs(_, _),
    pairing_reqs(Reqs),
    forall(member(Req, Reqs),
           ( same_predicate_pairs(Req, _),
             same_predicate_pairs(_, Req) )),
    forall(( member(A, Reqs), member(B, Reqs) ),
           same_predicate_pairs(A, B)).

reference_candidate_pair(FactA, FactB) :-
    reference_subject_pair(ReqA, ReqB, SubjectKey),
    kb:effective_req_property_fact(ReqA, SubjectKey, FactA, PropertyKey, _, _, _, _, _, _, _, _),
    kb:effective_req_property_fact(ReqB, SubjectKey, FactB, PropertyKey, _, _, _, _, _, _, _, _),
    FactA \= FactB.
reference_candidate_pair(FactA, FactB) :-
    reference_predicate_pair(_, _, FactA, FactB, _, _, _, _, _),
    FactA \= FactB.

test(examined_pair_count_matches_the_full_enumeration, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    pairing_fixture,
    findall(A-B, reference_candidate_pair(A, B), Pairs0),
    sort(Pairs0, Pairs),
    length(Pairs, Expected),
    assertion(Expected == 5),
    kb_domain_contradiction_pairs_examined(Count),
    assertion(Count == Expected).

:- end_tests(kb_conflict_pairing).

% ------------------------------------------------------------------
% Vocabulary convergence, redundancy, and unit canonicalization
% implements REQ-kibi-domain-redundancy, REQ-kibi-unit-canonicalization,
% REQ-kibi-subject-vocabulary, REQ-kibi-ontology-quality,
% REQ-kibi-entity-id-style, REQ-kibi-restates-relationship
% ------------------------------------------------------------------

:- begin_tests(semantic_quality_checks).

test(unit_canonicalization_equates_known_duration_and_size_units) :-
    canonical_quantity(int, 30, min, T1, V1, U1),
    canonical_quantity(int, 1800, s, T2, V2, U2),
    canonical_quantity(number, 0.5, hours, T3, V3, U3),
    assertion([T1, V1, U1] == [int, 1800, s]),
    assertion([T2, V2, U2] == [int, 1800, s]),
    assertion([T3, V3, U3] == [int, 1800, s]),
    canonical_quantity(int, 2, 'MB', _, BytesA, byte),
    canonical_quantity(int, 2000000, bytes, _, BytesB, byte),
    assertion(BytesA =:= BytesB),
    canonical_quantity(number, 0.1, h, T4, V4, _),
    assertion([T4, V4] == [int, 360]).

test(unit_canonicalization_keeps_unknown_and_ambiguous_units_distinct) :-
    canonical_quantity(int, 3, 'Mb', _, 3, 'Mb'),
    canonical_quantity(int, 3, month, _, 3, month),
    canonical_quantity(int, 7, exit_code, int, 7, exit_code),
    canonical_quantity(string, abc, '', string, abc, ''),
    canonical_quantity(int, 1, 'KB', _, 1, 'KB').

test(unit_canonicalization_keeps_large_values_exact) :-
    % Adjacent big integers must never collapse onto one canonical value.
    canonical_quantity(int, 12345678901234567891, s, int, A, s),
    canonical_quantity(int, 12345678901234567892, s, int, B, s),
    assertion(A == 12345678901234567891),
    assertion(A \== B),
    canonical_quantity(int, 12345678901234567891, min, int, Minutes, s),
    assertion(Minutes =:= 12345678901234567891 * 60),
    % A float too large to round is kept rather than raising.
    canonical_quantity(number, 1.0e305, s, number, Huge, s),
    assertion(Huge =:= 1.0e305).

test(every_listed_unit_alias_converts_to_its_family_base_unit) :-
    findall(Unit-Base-Factor, unit_base(Unit, Base, Factor), Aliases),
    assertion(Aliases \== []),
    forall(member(Unit-Base-Factor, Aliases),
           (   canonical_quantity(number, 1.0, Unit, _, Value, CanonUnit),
               assertion(CanonUnit == Base),
               assertion(abs(Value - Factor) =< 1.0e-9 * max(1, Factor))
           )),
    % Each family has exactly one base unit and the base converts to itself.
    forall(member(_-Base-_, Aliases),
           assertion(unit_base(Base, Base, 1))).

test(equivalent_units_share_a_logical_ground_signature, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_property_fact('FACT-SESSION-TTL-MIN', "session.lifetime", ttl, lte, int, 30, min),
    sq_property_fact('FACT-SESSION-TTL-SEC', "session.lifetime", ttl, lte, int, 1800, seconds),
    sq_property_fact('FACT-SESSION-TTL-UNKNOWN', "session.lifetime", ttl, lte, int, 1800, ticks),
    logical_ground_signature('FACT-SESSION-TTL-MIN', SigA),
    logical_ground_signature('FACT-SESSION-TTL-SEC', SigB),
    logical_ground_signature('FACT-SESSION-TTL-UNKNOWN', SigC),
    assertion(SigA == SigB),
    assertion(SigA \== SigC).

test(contradictions_compare_canonical_units, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-SESSION', "session.lifetime"),
    sq_property_fact('FACT-TTL-MAX-30M', "session.lifetime", ttl, lte, int, 30, min),
    sq_property_fact('FACT-TTL-MIN-1H', "session.lifetime", ttl, gte, int, 3600, s),
    sq_property_fact('FACT-TTL-MIN-1800S', "session.lifetime", ttl, gte, int, 1800, s),
    sq_strict_req('REQ-session-ttl-max', 'FACT-SUBJ-SESSION', 'FACT-TTL-MAX-30M'),
    sq_strict_req('REQ-session-ttl-min-hour', 'FACT-SUBJ-SESSION', 'FACT-TTL-MIN-1H'),
    sq_strict_req('REQ-session-ttl-min-half-hour', 'FACT-SUBJ-SESSION', 'FACT-TTL-MIN-1800S'),
    check_domain_contradiction_witnesses(Witnesses),
    findall(Pair, (member(W, Witnesses), Pair = W.requirements), Pairs),
    assertion(memberchk(['REQ-session-ttl-max', 'REQ-session-ttl-min-hour'], Pairs)),
    assertion(\+ memberchk(['REQ-session-ttl-max', 'REQ-session-ttl-min-half-hour'], Pairs)),
    member(Witness, Witnesses),
    Witness.requirements == ['REQ-session-ttl-max', 'REQ-session-ttl-min-hour'],
    % Evidence keeps the authored quantity, not the canonical one.
    assertion(Witness.left.term.unit == min),
    assertion(Witness.left.term.value == 30).

test(domain_redundancy_reports_same_signature_across_requirements, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-SESSION', "session.lifetime"),
    sq_property_fact('FACT-TTL-30M', "session.lifetime", ttl, lte, int, 30, min),
    sq_property_fact('FACT-TTL-1800S', "session.lifetime", ttl, lte, int, 1800, s),
    sq_strict_req('REQ-billing-session-ttl', 'FACT-SUBJ-SESSION', 'FACT-TTL-30M'),
    sq_strict_req('REQ-platform-session-ttl', 'FACT-SUBJ-SESSION', 'FACT-TTL-1800S'),
    check_domain_redundancy_witnesses(Witnesses),
    assertion(length(Witnesses, 1)),
    Witnesses = [Witness],
    assertion(Witness.requirements == ['REQ-billing-session-ttl', 'REQ-platform-session-ttl']),
    assertion(Witness.facts == ['FACT-TTL-30M', 'FACT-TTL-1800S']),
    assertion(Witness.match == same_signature),
    assertion(sub_string(Witness.signature, _, _, _, "1800")),
    check_domain_redundancy(Violations),
    Violations = [violation('domain-redundancy', EntityId, _, _, _, Evidence)],
    assertion(EntityId == "REQ-billing-session-ttl/REQ-platform-session-ttl"),
    assertion(Evidence.witnesses =@= [Witness]).

test(domain_redundancy_reports_a_shared_ground_fact, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-EXPORT', "report.export"),
    sq_property_fact('FACT-EXPORT-CSV', "report.export", format, eq, string, csv, ''),
    sq_strict_req('REQ-report-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    sq_strict_req('REQ-analytics-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    check_domain_redundancy_witnesses([Witness]),
    assertion(Witness.match == shared_fact),
    assertion(Witness.facts == ['FACT-EXPORT-CSV', 'FACT-EXPORT-CSV']).

test(domain_redundancy_is_suppressed_by_restates_and_supersedes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-EXPORT', "report.export"),
    sq_property_fact('FACT-EXPORT-CSV', "report.export", format, eq, string, csv, ''),
    sq_strict_req('REQ-report-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    sq_strict_req('REQ-analytics-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    sq_strict_req('REQ-legacy-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    % restates in either direction exempts the pair; supersedes retires one side.
    kb_assert_relationship(restates, 'REQ-report-export-csv', 'REQ-analytics-export-csv', []),
    kb_assert_relationship(supersedes, 'REQ-analytics-export-csv', 'REQ-legacy-export-csv', []),
    check_domain_redundancy_witnesses(Witnesses),
    assertion(Witnesses == []).

test(domain_redundancy_ignores_opposite_polarity, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_predicate_fact('FACT-PRED-EXPORT-ALLOW', export_allowed, [report, csv], assert),
    sq_predicate_fact('FACT-PRED-EXPORT-DENY', export_allowed, [report, csv], deny),
    sq_predicate_fact('FACT-PRED-EXPORT-ALLOW-2', export_allowed, [report, csv], assert),
    sq_req('REQ-export-allowed'),
    sq_req('REQ-export-denied'),
    sq_req('REQ-export-allowed-again'),
    kb_assert_relationship(requires_predicate, 'REQ-export-allowed', 'FACT-PRED-EXPORT-ALLOW', []),
    kb_assert_relationship(requires_predicate, 'REQ-export-denied', 'FACT-PRED-EXPORT-DENY', []),
    kb_assert_relationship(requires_predicate, 'REQ-export-allowed-again', 'FACT-PRED-EXPORT-ALLOW-2', []),
    check_domain_redundancy_witnesses(Witnesses),
    findall(Pair, (member(W, Witnesses), Pair = W.requirements), Pairs),
    assertion(Pairs == [['REQ-export-allowed', 'REQ-export-allowed-again']]).

test(domain_redundancy_scales_by_grouping_not_pairwise_join, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_synthetic_redundancy_kb(40, 0),
    sq_redundancy_inferences(Small, SmallCount),
    sq_synthetic_redundancy_kb(160, 40),
    sq_redundancy_inferences(Large, LargeCount),
    % Every fourth synthetic requirement duplicates its predecessor.
    assertion(SmallCount =:= 10),
    assertion(LargeCount =:= 40),
    % 4x the requirements must cost well under the 16x of a pairwise join.
    Ratio is Large / Small,
    assertion(Ratio < 10).

test(domain_implication_reports_stronger_numeric_bounds, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-SESSION', "session.lifetime"),
    sq_property_fact('FACT-TTL-LTE-30M', "session.lifetime", ttl, lte, int, 30, min),
    sq_property_fact('FACT-TTL-LTE-1H', "session.lifetime", ttl, lte, int, 3600, s),
    sq_property_fact('FACT-TTL-LTE-2H-TICKS', "session.lifetime", ttl, lte, int, 2, ticks),
    sq_strict_req('REQ-session-ttl-strict', 'FACT-SUBJ-SESSION', 'FACT-TTL-LTE-30M'),
    sq_strict_req('REQ-session-ttl-loose', 'FACT-SUBJ-SESSION', 'FACT-TTL-LTE-1H'),
    sq_strict_req('REQ-session-ttl-ticks', 'FACT-SUBJ-SESSION', 'FACT-TTL-LTE-2H-TICKS'),
    check_domain_implication_witnesses(Witnesses),
    assertion(length(Witnesses, 1)),
    Witnesses = [Witness],
    assertion(Witness.requirements == ['REQ-session-ttl-strict', 'REQ-session-ttl-loose']),
    assertion(Witness.status == implied_by),
    check_domain_implication([violation('domain-implication', _, Description, _, _, _)]),
    assertion(sub_string(Description, 0, _, _, "Implied by")),
    % Identical bounds are redundancy, never implication.
    assertion(\+ bound_implies_for_test(lte, 30, lte, 30)).

test(subject_key_identity_flags_requirement_derived_subjects, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_req('REQ-cli-gc'),
    sq_req('REQ-opencode-kibi-plugin-v1'),
    sq_subject_fact('FACT-SUBJ-REQ-CLI-GC', "req.req_cli_gc"),
    sq_subject_fact('FACT-SUBJ-PLUGIN-DOC', "req.opencode_kibi_plugin_v1.document"),
    sq_subject_fact('FACT-SUBJ-CLI-GC', "kibi.cli.gc"),
    sq_subject_fact('FACT-SUBJ-REQ-UNKNOWN', "req.no_such_requirement"),
    sq_property_fact('FACT-PROP-REQ-CLI-GC', "req.req_cli_gc", removes_stale_stores, eq, bool, true, ''),
    sq_property_fact('FACT-PROP-ORPHAN', "req.cli_gc.orphan", removes_stale_stores, eq, bool, true, ''),
    check_subject_key_identity(Violations),
    findall(Id, member(violation(_, Id, _, _, _), Violations), Ids),
    assertion(Ids == ['FACT-PROP-ORPHAN', 'FACT-SUBJ-PLUGIN-DOC', 'FACT-SUBJ-REQ-CLI-GC']).

test(subject_key_shape_accepts_only_dotted_snake_segments, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assertion(valid_subject_key('kibi.cli.check.staged')),
    assertion(valid_subject_key('opencode.kibi_plugin.v1')),
    assertion(\+ valid_subject_key(kibi)),
    assertion(\+ valid_subject_key('Kibi.cli')),
    assertion(\+ valid_subject_key('kibi..cli')),
    assertion(\+ valid_subject_key('kibi.cli_')),
    assertion(\+ valid_subject_key('kibi.cli__gc')),
    assertion(\+ valid_subject_key('kibi.2fa')),
    sq_subject_fact('FACT-SUBJ-GOOD', "kibi.cli.gc"),
    sq_subject_fact('FACT-SUBJ-FLAT', "kibi_codex_plugin"),
    check_subject_key_shape([violation('subject-key-shape', 'FACT-SUBJ-FLAT', _, _, _)]).

test(ontology_quality_flags_prose_atoms_and_respects_thresholds, [setup(setup_kb), cleanup(cleanup_kb), cleanup(set_ontology_quality_overrides(default, default))]) :-
    set_ontology_quality_overrides(default, default),
    sq_predicate_schema('FACT-SCHEMA-CATCH-ALL', catch_all_rule, [subject, obligation, outcome]),
    sq_predicate_schema('FACT-SCHEMA-EXPORT', export_allowed, [report, format]),
    forall(between(1, 10, N),
           (   format(atom(Id), 'FACT-CATCH-ALL-~w', [N]),
               format(atom(S), 'subject_~w', [N]),
               format(atom(O), 'obligation_~w', [N]),
               sq_predicate_fact(Id, catch_all_rule, [S, O, outcome_shared], assert)
           )),
    forall(between(1, 10, N),
           (   format(atom(Id), 'FACT-EXPORT-~w', [N]),
               Report is N mod 2,
               format(atom(R), 'report_~w', [Report]),
               sq_predicate_fact(Id, export_allowed, [R, csv], assert)
           )),
    check_ontology_quality(Violations),
    assertion(length(Violations, 1)),
    Violations = [violation('ontology-quality', 'FACT-SCHEMA-CATCH-ALL', Description, _, _, Evidence)],
    % The message names the arguments that carry prose, not the shared one.
    assertion(sub_string(Description, _, _, _, "prose-like arguments: subject (10/10), obligation (10/10)")),
    assertion(\+ sub_string(Description, _, _, _, "outcome (")),
    Evidence.witnesses = [Witness],
    assertion(Witness.factCount == 10),
    assertion(Witness.singletonRatio >= 0.66),
    assertion(Witness.positions = [_{argument: subject, distinctValues: 10, singletonValues: 10}|_]),
    % Raising the minimum fact count hides small schemas entirely.
    set_ontology_quality_overrides(default, 11),
    check_ontology_quality(NoViolations),
    assertion(NoViolations == []),
    % Out-of-range overrides fall back to the defaults.
    set_ontology_quality_overrides(5, 0),
    ontology_quality_settings(Ratio, MinFacts),
    assertion(Ratio =:= 0.6),
    assertion(MinFacts =:= 8).

test(entity_id_style_flags_filename_stem_mismatches_only, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_entity(req, 'REQ-cli-gc', ".kb/requirements/REQ-cli-gc.md"),
    sq_entity(req, 'REQ-003', ".kb/requirements/REQ-003.md"),
    sq_entity(scenario, 'SCEN-cli-gc', ".kb/scenarios/SCEN-gc-cleanup.md"),
    sq_entity(test, 'TEST-runtime-only', "mcp://kibi/upsert"),
    check_entity_id_style(Violations),
    findall(Id, member(violation(_, Id, _, _, _), Violations), Ids),
    % Grandfathered numbered IDs with matching stems are never flagged here.
    assertion(Ids == ['SCEN-cli-gc']).

test(restates_is_a_valid_req_to_req_relationship) :-
    kibi_relationships:relationship_type(restates),
    kibi_relationships:valid_relationship(restates, req, req),
    assertion(\+ kibi_relationships:valid_relationship(restates, req, test)).

test(check_selected_json_serializes_redundancy_witnesses, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-EXPORT', "report.export"),
    sq_property_fact('FACT-EXPORT-CSV', "report.export", format, eq, string, csv, ''),
    sq_strict_req('REQ-report-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    sq_strict_req('REQ-analytics-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    check_selected_json(['domain-redundancy'], Json),
    atom_json_dict(Json, Dict, []),
    Dict.domain_redundancy = [Violation],
    assertion(Violation.rule == "domain-redundancy"),
    Violation.evidence.witnesses = [Witness],
    assertion(Witness.match == "shared_fact").

test(subject_vocabulary_json_lists_subjects_with_constraining_requirements, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-EXPORT', "report.export"),
    sq_property_fact('FACT-EXPORT-CSV', "report.export", format, eq, string, csv, ''),
    sq_strict_req('REQ-report-export-csv', 'FACT-SUBJ-EXPORT', 'FACT-EXPORT-CSV'),
    subject_vocabulary_json(Json),
    atom_json_dict(Json, [Entry], []),
    assertion(Entry.subjectKey == "report.export"),
    assertion(Entry.reqDerived == false),
    assertion(Entry.requirements = [_{id: "REQ-report-export-csv", title: _}]),
    subject_claims_json(['report.export'], ClaimsJson),
    atom_json_dict(ClaimsJson, [Claim], []),
    assertion(Claim.factId == "FACT-EXPORT-CSV"),
    assertion(Claim.requirements == ["REQ-report-export-csv"]).

test(subject_key_identity_reports_one_subject_minted_as_several_facts, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-PLUGIN-A', "opencode.kibi_plugin"),
    sq_subject_fact('FACT-SUBJ-PLUGIN-B', "opencode.kibi_plugin"),
    sq_subject_fact('FACT-SUBJ-SIDEBAR', "opencode.sidebar"),
    kb_assert_entity(fact, [
        id='FACT-SUBJ-PLUGIN-OLD', title="Retired subject", status=deprecated,
        created_at="2026-09-28T00:00:00Z", updated_at="2026-09-28T00:00:00Z",
        source="test://kb.plt", fact_kind=subject, subject_key="opencode.kibi_plugin"
    ]),
    check_subject_key_identity(Violations),
    Violations = [violation('subject-key-identity', 'FACT-SUBJ-PLUGIN-A', Description, _, _, Evidence)],
    % Retired facts do not count.
    assertion(Evidence.facts == ['FACT-SUBJ-PLUGIN-A', 'FACT-SUBJ-PLUGIN-B']),
    assertion(sub_string(Description, 0, _, _, "2 active subject facts share subject_key opencode.kibi_plugin")).

test(subject_key_identity_reports_one_claim_minted_as_several_facts, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-CHECK', "kibi.check"),
    sq_property_fact('FACT-EXIT-A', "kibi.check", failure_exit_code, eq, int, 1, ''),
    sq_property_fact('FACT-EXIT-B', "kibi.check", failure_exit_code, eq, int, 1, ''),
    % The two bounds of a range differ in operator: not duplicates.
    sq_property_fact('FACT-TIMEOUT-MIN', "kibi.check", timeout, gte, int, 1, s),
    sq_property_fact('FACT-TIMEOUT-MAX', "kibi.check", timeout, lte, int, 60, s),
    % Two requirements bounding the same property differently state distinct
    % claims, which domain-implication compares: not duplicates either.
    sq_property_fact('FACT-TIMEOUT-MAX-AUDIT', "kibi.check", timeout, lte, int, 120, s),
    % The same number in another unit is a different stored value; when two
    % requirements ground it, domain-redundancy reports the pair.
    sq_property_fact('FACT-TIMEOUT-MAX-MIN', "kibi.check", timeout, lte, int, 1, min),
    check_subject_key_identity(Violations),
    Violations = [violation('subject-key-identity', 'FACT-EXIT-A', Description, _, _, Evidence)],
    assertion(Evidence.facts == ['FACT-EXIT-A', 'FACT-EXIT-B']),
    assertion(Evidence.propertyKey == failure_exit_code),
    assertion(Evidence.operator == eq),
    assertion(sub_string(Description, _, _, _, "so one claim is minted as several facts")).

test(subject_key_identity_keeps_opposite_polarity_facts_apart, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-UPLOAD', "web.upload"),
    % Same subject, property, operator and value: one requires, one forbids.
    sq_property_fact('FACT-UPLOAD-EXE-REQUIRE', "web.upload", accepts_executable, eq, bool, true, ''),
    sq_property_fact('FACT-UPLOAD-EXE-FORBID', "web.upload", accepts_executable, eq, bool, true, '', [polarity=forbid]),
    check_subject_key_identity(NoViolations),
    assertion(NoViolations == []),
    % An explicit require is the same claim as an absent polarity.
    sq_property_fact('FACT-UPLOAD-EXE-REQUIRE-2', "web.upload", accepts_executable, eq, bool, true, '', [polarity=require]),
    check_subject_key_identity(Violations),
    Violations = [violation('subject-key-identity', 'FACT-UPLOAD-EXE-REQUIRE', Description, _, _, Evidence)],
    assertion(Evidence.facts == ['FACT-UPLOAD-EXE-REQUIRE', 'FACT-UPLOAD-EXE-REQUIRE-2']),
    assertion(Evidence.polarity == require),
    assertion(sub_string(Description, _, _, _, "polarity require")).

test(subject_key_identity_ignores_facts_linked_only_by_superseded_requirements, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-RETRY', "http.retry"),
    sq_property_fact('FACT-RETRY-V1', "http.retry", max_attempts, lte, int, 3, ''),
    sq_property_fact('FACT-RETRY-V2', "http.retry", max_attempts, lte, int, 3, ''),
    sq_strict_req('REQ-http-retry', 'FACT-SUBJ-RETRY', 'FACT-RETRY-V1'),
    sq_strict_req('REQ-http-retry-v2', 'FACT-SUBJ-RETRY', 'FACT-RETRY-V2'),
    check_subject_key_identity(Before),
    assertion(Before = [violation('subject-key-identity', 'FACT-RETRY-V1', _, _, _, _)]),
    % Once v2 supersedes v1, the v1 fact is history, not a live duplicate.
    kb_assert_relationship(supersedes, 'REQ-http-retry-v2', 'REQ-http-retry', []),
    check_subject_key_identity(After),
    assertion(After == []).

test(subject_key_shape_reports_clause_numbered_property_keys, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    sq_subject_fact('FACT-SUBJ-ATTACH', "mcp.branch_attachment"),
    sq_property_fact('FACT-PROP-CLAUSE', "mcp.branch_attachment", clause_01_mcp_must_refresh, eq, bool, true, ''),
    sq_property_fact('FACT-PROP-CONTRACT', "mcp.branch_attachment", contract_clause_2, eq, bool, true, ''),
    sq_property_fact('FACT-PROP-NAMED', "mcp.branch_attachment", refresh_before_serving, eq, bool, true, ''),
    sq_property_fact('FACT-PROP-COUNT', "mcp.branch_attachment", clause_count, lte, int, 3, ''),
    check_subject_key_shape(Violations),
    findall(Id-Description, member(violation('subject-key-shape', Id, Description, _, _), Violations), Pairs),
    pairs_keys(Pairs, Ids),
    assertion(Ids == ['FACT-PROP-CLAUSE', 'FACT-PROP-CONTRACT']),
    memberchk('FACT-PROP-CONTRACT'-ContractDescription, Pairs),
    assertion(ContractDescription == "Property key contract_clause_2 numbers a clause instead of naming a property").

:- end_tests(semantic_quality_checks).

bound_implies_for_test(OpA, ValA, OpB, ValB) :-
    semantic_quality:bound_implies(OpA, ValA, OpB, ValB).

sq_entity(Type, Id, Source) :-
    kb_assert_entity(Type, [
        id=Id,
        title="Semantic quality fixture",
        status=open,
        created_at="2026-09-28T00:00:00Z",
        updated_at="2026-09-28T00:00:00Z",
        source=Source
    ]).

sq_req(Id) :-
    kb_assert_entity(req, [
        id=Id,
        title="Semantic quality fixture requirement",
        status=open,
        created_at="2026-09-28T00:00:00Z",
        updated_at="2026-09-28T00:00:00Z",
        source="test://kb.plt"
    ]).

sq_strict_req(Id, SubjectFactId, PropertyFactId) :-
    sq_req(Id),
    kb_assert_relationship(constrains, Id, SubjectFactId, []),
    kb_assert_relationship(requires_property, Id, PropertyFactId, []).

sq_subject_fact(Id, SubjectKey) :-
    kb_assert_entity(fact, [
        id=Id,
        title="Semantic quality subject",
        status=active,
        created_at="2026-09-28T00:00:00Z",
        updated_at="2026-09-28T00:00:00Z",
        source="test://kb.plt",
        fact_kind=subject,
        subject_key=SubjectKey
    ]).

sq_property_fact(Id, SubjectKey, PropertyKey0, Operator, ValueType, Value, Unit0) :-
    sq_property_fact(Id, SubjectKey, PropertyKey0, Operator, ValueType, Value, Unit0, []).

sq_property_fact(Id, SubjectKey, PropertyKey0, Operator, ValueType, Value, Unit0, ExtraFields) :-
    atom_string(PropertyKey0, PropertyKey),
    sq_value_field(ValueType, Value, ValueField),
    (   Unit0 == ''
    ->  UnitFields = []
    ;   atom_string(Unit0, Unit),
        UnitFields = [unit=Unit]
    ),
    append([
        id=Id,
        title="Semantic quality property",
        status=active,
        created_at="2026-09-28T00:00:00Z",
        updated_at="2026-09-28T00:00:00Z",
        source="test://kb.plt",
        fact_kind=property_value,
        subject_key=SubjectKey,
        property_key=PropertyKey,
        operator=Operator,
        value_type=ValueType,
        ValueField
    ], UnitFields, Props0),
    append(Props0, ExtraFields, Props),
    kb_assert_entity(fact, Props).

sq_value_field(int, Value, value_int=Value).
sq_value_field(number, Value, value_number=Value).
sq_value_field(string, Value0, value_string=Value) :- atom_string(Value0, Value).
sq_value_field(bool, Value, value_bool=Value).

sq_predicate_schema(Id, Name0, ArgumentNames) :-
    atom_string(Name0, Name),
    length(ArgumentNames, Arity),
    maplist([_, atom]>>true, ArgumentNames, ArgumentTypes),
    kb_assert_entity(fact, [
        id=Id,
        title="Semantic quality predicate schema",
        status=active,
        created_at="2026-09-28T00:00:00Z",
        updated_at="2026-09-28T00:00:00Z",
        source="test://kb.plt",
        fact_kind=predicate_schema,
        predicate_name=Name,
        predicate_arity=Arity,
        argument_names=ArgumentNames,
        argument_types=ArgumentTypes
    ]).

sq_predicate_fact(Id, Name0, Args, Polarity) :-
    atom_string(Name0, Name),
    atomic_list_concat(Args, ',', ArgText),
    format(string(CanonicalKey), '~w(~w)', [Name, ArgText]),
    kb_assert_entity(fact, [
        id=Id,
        title="Semantic quality predicate",
        status=active,
        created_at="2026-09-28T00:00:00Z",
        updated_at="2026-09-28T00:00:00Z",
        source="test://kb.plt",
        fact_kind=predicate,
        predicate_name=Name,
        predicate_args=Args,
        canonical_key=CanonicalKey,
        polarity=Polarity
    ]).

% Adds requirements From+1..To, each grounding its own predicate term; every
% fourth requirement grounds the same term as its predecessor.
sq_synthetic_redundancy_kb(To, From) :-
    Start is From + 1,
    forall(between(Start, To, N),
           (   (   N mod 4 =:= 0
               ->  Term is N - 1
               ;   Term = N
               ),
               format(atom(ReqId), 'REQ-synthetic-~|~`0t~d~6+', [N]),
               format(atom(FactId), 'FACT-SYNTHETIC-~|~`0t~d~6+', [N]),
               format(atom(Arg), 'term_~w', [Term]),
               sq_predicate_fact(FactId, synthetic_rule, [Arg], assert),
               sq_req(ReqId),
               kb_assert_relationship(requires_predicate, ReqId, FactId, [])
           )).

sq_redundancy_inferences(Inferences, WitnessCount) :-
    statistics(inferences, Before),
    check_domain_redundancy_witnesses(Witnesses),
    statistics(inferences, After),
    Inferences is After - Before,
    length(Witnesses, WitnessCount).

% Test setup/cleanup helpers
assert_fixture_entity(Type, Id, Title, Status, ExtraProps) :-
    (   memberchk(source=_, ExtraProps)
    ->  SourceDefault = []
    ;   SourceDefault = [source="test://kb.plt"]
    ),
    append([
        id=Id,
        title=Title,
        status=Status,
        created_at="2026-05-01T00:00:00Z",
        updated_at="2026-05-01T00:00:00Z"
        | SourceDefault
    ], ExtraProps, Props),
    kb_assert_entity(Type, Props).

proof_receipt_json(TestId, Snapshot, Outcome, StartedAt, FinishedAt, Json) :-
    proof_receipt_json_with_id('PR-TEST000000001', TestId, Snapshot, Outcome, StartedAt, FinishedAt, Json).

proof_receipt_json_with_id(ReceiptId, TestId, Snapshot, Outcome, StartedAt, FinishedAt, Json) :-
    proof_receipt_json_scoped(ReceiptId, TestId, end_to_end, Snapshot, Outcome, StartedAt, FinishedAt, Json).

proof_receipt_json_scoped(ReceiptId, TestId, Scope, Snapshot, Outcome, StartedAt, FinishedAt, Json) :-
    Receipt = _{
        version: 'kibi.proof-receipt.v1',
        receipt_id: ReceiptId,
        test_id: TestId,
        scope: Scope,
        outcome: Outcome,
        code_snapshot: Snapshot,
        environment_hash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        started_at: StartedAt,
        finished_at: FinishedAt,
        artifact_digest: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        contract_hash: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
        fingerprint: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        fingerprint_components: _{
            contract: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
            integration: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab',
            command: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaac',
            bindings: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaad',
            producer: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaae'
        },
        integration_id: 'self-proof',
        producer: _{name: 'kibi-command-producer'},
        command_argv: ['kibi', 'prove', '--all'],
        run_outcome: Outcome,
        proof_results: [_{
            symbol_id: 'SYM-PROOF-E2E',
            target: default,
            outcome: Outcome,
            binding: aggregate_run,
            attempts: _{status: unavailable}
        }]
    },
    atom_json_dict(JsonAtom, [Receipt], []),
    atom_string(JsonAtom, Json).

start_isolation_writer(TestSource, EntityId, Ready, Done, Release, Cleanup, Pid) :-
    format(string(Goal),
        "isolation_child_writer(~q,~q,~q,~q,~q)",
        [EntityId, Ready, Done, Release, Cleanup]),
    process_create(path(swipl), ['-q', '-s', TestSource, '-g', Goal, '-t', halt],
        [process(Pid), stdout(null), stderr(null)]),
    assertz(isolation_child_process(Pid)).

read_isolation_store(Path, Store) :-
    read_file_to_string(Path, Contents, []),
    split_string(Contents, "\n", " \t\r", [StoreString|_]),
    atom_string(ChildRoot, StoreString),
    directory_file_path(ChildRoot, store, Store).

write_isolation_barrier(Path) :-
    setup_call_cleanup(open(Path, write, Stream), true, close(Stream)).

wait_isolation_child(Pid) :-
    process_wait(Pid, Status),
    retractall(isolation_child_process(Pid)),
    assertion(Status == exit(0)).

evidence_for_test([Evidence|_], TestId, Evidence) :-
    Evidence.testId == TestId,
    !.
evidence_for_test([_|Rest], TestId, Evidence) :-
    evidence_for_test(Rest, TestId, Evidence).

scenario_obligation_for([Obligation|_], ScenarioId, Obligation) :-
    Obligation.scenarioId == ScenarioId,
    !.
scenario_obligation_for([_|Rest], ScenarioId, Obligation) :-
    scenario_obligation_for(Rest, ScenarioId, Obligation).

assert_raw_entity(Type, Id, Props) :-
    kb:kb_graph(Graph),
    atom_string(Type, TypeString),
    format(atom(EntityUri), 'kb:entity/~w', [Id]),
    kb:with_kb_mutex((
        rdf_retractall(EntityUri, _, _, Graph),
        rdf_assert(EntityUri, kb:type, TypeString^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        forall(member(Key=Value, Props), kb:store_property(EntityUri, Key, Value, Graph))
    )).

assert_raw_relationship(RelType, FromId, ToId) :-
    kb:kb_graph(Graph),
    kb:kb_uri(BaseUri),
    atom_concat(BaseUri, RelType, RelUri),
    format(atom(FromUri), 'kb:entity/~w', [FromId]),
    format(atom(ToUri), 'kb:entity/~w', [ToId]),
    kb:with_kb_mutex((
        rdf_retractall(FromUri, RelUri, ToUri, Graph),
        rdf_assert(FromUri, RelUri, ToUri, Graph)
    )).

assert_contradicting_requirement_pair(ReqA, ValueA, ReqB, ValueB) :-
    assert_fixture_entity(fact, 'FACT-CONFLICT-SUBJECT', "Conflict subject", active, [fact_kind=subject, subject_key="api.quota"]),
    assert_fixture_entity(fact, 'FACT-CONFLICT-A', "Conflict A", active, [fact_kind=property_value, subject_key="api.quota", property_key="rate_limit", operator=eq, value_type=int, value_int=ValueA, claim_key="CLAIM-AAAAAAAAAAAAAAAA", claim_text="API quota must equal the first value"]),
    assert_fixture_entity(fact, 'FACT-CONFLICT-B', "Conflict B", active, [fact_kind=property_value, subject_key="api.quota", property_key="rate_limit", operator=eq, value_type=int, value_int=ValueB, claim_key="CLAIM-BBBBBBBBBBBBBBBB", claim_text="API quota must equal the second value"]),
    assert_fixture_entity(req, ReqA, "Conflicting req A", open, []),
    assert_fixture_entity(req, ReqB, "Conflicting req B", open, []),
    kb_assert_relationship(constrains, ReqA, 'FACT-CONFLICT-SUBJECT', []),
    kb_assert_relationship(constrains, ReqB, 'FACT-CONFLICT-SUBJECT', []),
    kb_assert_relationship(requires_property, ReqA, 'FACT-CONFLICT-A', []),
    kb_assert_relationship(requires_property, ReqB, 'FACT-CONFLICT-B', []).

assert_branch_initialization_policy_pair :-
    assert_fixture_entity(fact, 'FACT-BRANCH-SUBJECT', "Branch store subject", active, [
        fact_kind=subject,
        subject_key="kibi.kb.branch"
    ]),
    assert_fixture_entity(fact, 'FACT-BRANCH-LEGACY-MODE', "Legacy branch initialization mode", active, [
        fact_kind=property_value,
        subject_key="kibi.kb.branch",
        property_key="initialization_mode",
        operator=eq,
        value_type=string,
        value_string="automatic",
        claim_key="CLAIM-1111111111111111",
        claim_text="A missing branch store must copy the resolved default branch"
    ]),
    assert_fixture_entity(fact, 'FACT-BRANCH-EXACT-MODE', "Exact branch initialization mode", active, [
        fact_kind=property_value,
        subject_key="kibi.kb.branch",
        property_key="initialization_mode",
        operator=eq,
        value_type=string,
        value_string="explicit_branch_ensure",
        claim_key="CLAIM-2222222222222222",
        claim_text="A missing exact branch store may only use explicit branch ensure"
    ]),
    kb_assert_entity(req, [
        id='REQ-BRANCH-LEGACY',
        title="Legacy default-branch copy policy",
        status=open,
        created_at="2026-01-01T00:00:00Z",
        updated_at="2026-01-01T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-BRANCH-EXACT',
        title="Exact Git branch store policy",
        status=open,
        created_at="2026-02-01T00:00:00Z",
        updated_at="2026-02-01T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-BRANCH-LEGACY', 'FACT-BRANCH-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-BRANCH-EXACT', 'FACT-BRANCH-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-BRANCH-LEGACY', 'FACT-BRANCH-LEGACY-MODE', []),
    kb_assert_relationship(requires_property, 'REQ-BRANCH-EXACT', 'FACT-BRANCH-EXACT-MODE', []).

assert_cross_identity_migration_policy_pair :-
    assert_fixture_entity(fact, 'FACT-MIGRATION-SUBJECT', "Branch migration subject", active, [
        fact_kind=subject,
        subject_key="kibi.kb.branch"
    ]),
    assert_fixture_entity(fact, 'FACT-MIGRATION-LEGACY-ALLOW', "Legacy cross-identity exception", active, [
        fact_kind=property_value,
        subject_key="kibi.kb.branch",
        property_key="cross_identity_migration_allowed",
        operator=eq,
        value_type=bool,
        value_bool=true,
        claim_key="CLAIM-3333333333333333",
        claim_text="The legacy main to master cross-identity move is allowed"
    ]),
    assert_fixture_entity(fact, 'FACT-MIGRATION-EXACT-REFUSE', "Exact identity migration refusal", active, [
        fact_kind=property_value,
        subject_key="kibi.kb.branch",
        property_key="cross_identity_migration_allowed",
        operator=eq,
        value_type=bool,
        value_bool=false,
        claim_key="CLAIM-4444444444444444",
        claim_text="Every cross-identity migration is refused"
    ]),
    kb_assert_entity(req, [
        id='REQ-MIGRATION-LEGACY',
        title="Legacy cross-identity migration exception",
        status=open,
        created_at="2026-01-01T00:00:00Z",
        updated_at="2026-01-01T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_entity(req, [
        id='REQ-MIGRATION-EXACT',
        title="Same-identity migration policy",
        status=open,
        created_at="2026-02-01T00:00:00Z",
        updated_at="2026-02-01T00:00:00Z",
        source="test://kb.plt"
    ]),
    kb_assert_relationship(constrains, 'REQ-MIGRATION-LEGACY', 'FACT-MIGRATION-SUBJECT', []),
    kb_assert_relationship(constrains, 'REQ-MIGRATION-EXACT', 'FACT-MIGRATION-SUBJECT', []),
    kb_assert_relationship(requires_property, 'REQ-MIGRATION-LEGACY', 'FACT-MIGRATION-LEGACY-ALLOW', []),
    kb_assert_relationship(requires_property, 'REQ-MIGRATION-EXACT', 'FACT-MIGRATION-EXACT-REFUSE', []).

assert_rule_requirement_pair(BodyNameA, BodyNameB) :-
    rule_fixture_json(oblige, BodyNameA, RuleJsonA),
    rule_fixture_json(forbid, BodyNameB, RuleJsonB),
    assert_fixture_entity(fact, 'FACT-RULE-ALLOW', "Allow governed action", active, [
        fact_kind=rule,
        rule_ir=RuleJsonA,
        rule_hash="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        rule_schema_id="FACT-RULE-SCHEMA-TEST",
        rule_name="governed_action_rule",
        semantic_key="governed_action_rule:allow",
        claim_key="CLAIM-CCCCCCCCCCCCCCCC",
        claim_text="Customers must perform governed action",
        claim_span_start=0,
        claim_span_end=37
    ]),
    assert_fixture_entity(fact, 'FACT-RULE-DENY', "Deny governed action", active, [
        fact_kind=rule,
        rule_ir=RuleJsonB,
        rule_hash="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        rule_schema_id="FACT-RULE-SCHEMA-TEST",
        rule_name="governed_action_rule",
        semantic_key="governed_action_rule:deny",
        claim_key="CLAIM-DDDDDDDDDDDDDDDD",
        claim_text="Customers must not perform governed action",
        claim_span_start=0,
        claim_span_end=41
    ]),
    assert_fixture_entity(req, 'REQ-RULE-ALLOW', "Allow governed action", open, []),
    assert_fixture_entity(req, 'REQ-RULE-DENY', "Deny governed action", open, []),
    kb_assert_relationship(requires_rule, 'REQ-RULE-ALLOW', 'FACT-RULE-ALLOW', []),
    kb_assert_relationship(requires_rule, 'REQ-RULE-DENY', 'FACT-RULE-DENY', []).

rule_fixture_json(Modality, BodyName, Json) :-
    Dict = _{
        version:'kibi.logic.v1',
        kind:rule,
        modality:Modality,
        head:_{kind:atom, name:governed_action, args:[]},
        body:_{kind:atom, name:BodyName, args:[]},
        variables:[]
    },
    atom_json_dict(JsonAtom, Dict, []),
    atom_string(JsonAtom, Json).

json_string_dict(JsonString, Dict) :-
    atom_string(JsonAtom, JsonString),
    atom_json_dict(JsonAtom, Dict, [value_string_as(atom)]).

coverage_row(Rows, Id, Row) :-
    member(Row, Rows),
    Row.id == Id.

production_explanation(RowOrStage, SymbolId, Explanation) :-
    (   get_dict(proofStages, RowOrStage, Stages)
    ->  Stage = Stages.productionSymbols
    ;   Stage = RowOrStage
    ),
    member(Explanation, Stage.explanations),
    Explanation.symbolId == SymbolId.

candidate_for(Explanation, TestId, Candidate) :-
    member(Candidate, Explanation.coverageCandidates),
    Candidate.testId == TestId.

seed_coverage_depth_fixture :-
    assert_fixture_entity(req, 'REQ-DIRECT-E2E', "Direct E2E", active, [priority=must]),
    assert_fixture_entity(test, 'TEST-DIRECT-E2E', "Direct E2E test", passing, [verification_scope=end_to_end, verification_perspective=consumer]),
    kb_assert_relationship(verified_by, 'REQ-DIRECT-E2E', 'TEST-DIRECT-E2E', []),

    assert_fixture_entity(req, 'REQ-SCENARIO-E2E', "Scenario E2E", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-SCENARIO-E2E', "Scenario E2E scenario", active, []),
    assert_fixture_entity(test, 'TEST-SCENARIO-E2E', "Scenario E2E test", passing, [verification_scope=end_to_end]),
    kb_assert_relationship(specified_by, 'REQ-SCENARIO-E2E', 'SCEN-SCENARIO-E2E', []),
    kb_assert_relationship(validates, 'TEST-SCENARIO-E2E', 'SCEN-SCENARIO-E2E', []),

    assert_fixture_entity(req, 'REQ-UNIT-ONLY', "Unit only", active, [priority=must]),
    assert_fixture_entity(test, 'TEST-UNIT-ONLY', "Unit only test", passing, [verification_scope=unit]),
    kb_assert_relationship(verified_by, 'REQ-UNIT-ONLY', 'TEST-UNIT-ONLY', []),

    assert_fixture_entity(req, 'REQ-NONPASSING', "Nonpassing only", active, [priority=must]),
    assert_fixture_entity(test, 'TEST-NONPASSING-OPEN', "Open test", open, [verification_scope=end_to_end]),
    assert_fixture_entity(test, 'TEST-NONPASSING-FAILING', "Failing test", failing, [verification_scope=unit]),
    kb_assert_relationship(verified_by, 'REQ-NONPASSING', 'TEST-NONPASSING-OPEN', []),
    kb_assert_relationship(validates, 'TEST-NONPASSING-FAILING', 'REQ-NONPASSING', []),

    assert_fixture_entity(req, 'REQ-SCENARIO-ONLY', "Scenario only", active, [priority=must]),
    assert_fixture_entity(scenario, 'SCEN-SCENARIO-ONLY', "Scenario only scenario", active, []),
    kb_assert_relationship(specified_by, 'REQ-SCENARIO-ONLY', 'SCEN-SCENARIO-ONLY', []),

    assert_fixture_entity(req, 'REQ-NO-EVIDENCE', "No evidence", active, [priority=must]).

setup_kb :-
    cleanup_test_kb,
    test_kb_dir(Dir),
    kb_attach(Dir).

cleanup_kb :-
    kb_detach,
    cleanup_test_kb.

cleanup_test_kb :-
    cleanup_isolation_children,
    detach_leftover_kb,
    (   retract(test_kb_store(Dir))
    ->  (   exists_directory(Dir)
        ->  delete_directory_and_contents(Dir)
        ;   true
        )
    ;   true
    ).

cleanup_test_kb_root :-
    cleanup_test_kb,
    test_kb_root(Root),
    (   exists_directory(Root)
    ->  delete_directory_and_contents(Root)
    ;   true
    ).

cleanup_isolation_children :-
    forall(retract(isolation_child_barrier(Path)),
           catch(write_isolation_barrier(Path), _, true)),
    forall(retract(isolation_child_process(Pid)),
           catch(process_wait(Pid, _), _, true)).

:- begin_tests(kb_timestamp_formats).

test(status_synced_at_uses_utc_in_non_utc_child) :-
    tmp_file(kibi_status_timezone, DataFile),
    setup_call_cleanup(
        create_fixed_timestamp_file(DataFile),
        ( run_timezone_child(status_synced_at_child(DataFile), ChildResult),
          assertion(ChildResult.syncedAt == "2000-01-01T00:00:00Z")
        ),
        catch(delete_file(DataFile), _, true)
    ).

test(lock_owner_started_at_is_current_utc_in_non_utc_child) :-
    tmp_file(kibi_lock_owner_timezone, LockDirectory),
    make_directory_path(LockDirectory),
    get_time(Before),
    setup_call_cleanup(
        true,
        ( run_timezone_child(lock_owner_json_child(LockDirectory), Owner),
          assertion(integer(Owner.pid)),
          assertion(Owner.pid > 0),
          assertion(string(Owner.workspaceRoot)),
          assertion(string(Owner.bootId)),
          assertion(string(Owner.startedAt)),
          atom_string(LockDirectory, Owner.workspaceRoot),
          get_time(After),
          parse_time(Owner.startedAt, iso_8601, StartedAt),
          LowerBound is Before - 1,
          UpperBound is After + 1,
          assertion(StartedAt >= LowerBound),
          assertion(StartedAt =< UpperBound)
        ),
        delete_directory_and_contents(LockDirectory)
    ).

:- end_tests(kb_timestamp_formats).

create_fixed_timestamp_file(DataFile) :-
    setup_call_cleanup(
        open(DataFile, write, Stream, [encoding(utf8)]),
        true,
        close(Stream)
    ),
    % A fixed epoch makes the status assertion independent of test runtime.
    set_time_file(DataFile, _OldTimes, [modified(946684800.0)]).

run_timezone_child(GoalTerm, ChildResult) :-
    test_source_directory(TestDirectory),
    directory_file_path(TestDirectory, 'kb.plt', TestSource),
    format(string(Goal), '~q', [GoalTerm]),
    process_create(path(swipl),
                   ['-q', '-s', TestSource, '-g', Goal, '-t', halt],
                   [process(Pid), stdout(pipe(Output)), stderr(pipe(Error)),
                    environment(['TZ'='Europe/Warsaw'])]),
    read_string(Output, _, OutputText),
    close(Output),
    read_string(Error, _, ErrorText),
    close(Error),
    process_wait(Pid, ExitStatus),
    (   ExitStatus == exit(0)
    ->  true
    ;   throw(error(child_process_failed(ExitStatus, ErrorText),
                    run_timezone_child/2))
    ),
    atom_json_dict(OutputText, ChildResult, []).

status_synced_at_child(DataFile) :-
    getenv('TZ', 'Europe/Warsaw'),
    status:synced_at(DataFile, SyncedAt),
    json_write_dict(current_output, _{syncedAt:SyncedAt}, []),
    nl.

lock_owner_json_child(LockDirectory) :-
    getenv('TZ', 'Europe/Warsaw'),
    kb:kb_write_lock_owner(LockDirectory),
    kb:kb_lock_owner_path(LockDirectory, OwnerPath),
    setup_call_cleanup(
        open(OwnerPath, read, OwnerStream, [encoding(utf8)]),
        json_read_dict(OwnerStream, Owner),
        close(OwnerStream)
    ),
    json_write_dict(current_output, Owner, []),
    nl.

% Generic kibi.logic.v1 builders for rule-comparison tests.
ir_var(Name, Type, _{kind:var, name:Name, type:Type}).
ir_num(Value, _{kind:number, value:Value}).
ir_atom(Name, Args, _{kind:atom, name:Name, args:Args}).
ir_cmp(Op, Left, Right, _{kind:compare, operator:Op, left:Left, right:Right}).
ir_rule(Modality, Variables, Head, Body, Rule) :-
    findall(_{name:Name, type:Type}, member(Name-Type, Variables), VariableDicts),
    consistency_rule_from_dict(_{version:'kibi.logic.v1', kind:rule, modality:Modality,
        head:Head, body:Body, variables:VariableDicts}, Rule).

% Modality act(C) :- reading(C, V), V Op 0.
ir_reading_rule(Modality, Op, VarName, Rule) :-
    ir_typed_reading_rule(Modality, Op, 0, VarName, money, Rule).

ir_typed_reading_rule(Modality, Op, Bound, VarName, Type, Rule) :-
    ir_var('C', cart, C), ir_var(VarName, Type, V), ir_num(Bound, N),
    ir_atom(act, [C], Head),
    ir_atom(reading, [C, V], Reading),
    ir_cmp(Op, V, N, Compare),
    ir_rule(Modality, ['C'-cart, VarName-Type], Head, _{kind:all, items:[Reading, Compare]}, Rule).

% Two current requirements on meter.reading: gt 0 and lt 1 of ValueType.
numeric_requirement_pair(ValueType, ValueKey, Witnesses) :-
    assert_fixture_entity(fact, 'FACT-METER-SUBJECT', "Meter", active,
        [fact_kind=subject, subject_key="meter"]),
    LowProps = [fact_kind=property_value, subject_key="meter", property_key="reading",
                operator=gt, value_type=ValueType, ValueKey=0],
    HighProps = [fact_kind=property_value, subject_key="meter", property_key="reading",
                 operator=lt, value_type=ValueType, ValueKey=1],
    assert_fixture_entity(fact, 'FACT-METER-LOW', "Reading above zero", active, LowProps),
    assert_fixture_entity(fact, 'FACT-METER-HIGH', "Reading below one", active, HighProps),
    assert_fixture_entity(req, 'REQ-METER-LOW', "Reading above zero", open, []),
    assert_fixture_entity(req, 'REQ-METER-HIGH', "Reading below one", open, []),
    forall(member(Req-Fact, ['REQ-METER-LOW'-'FACT-METER-LOW', 'REQ-METER-HIGH'-'FACT-METER-HIGH']),
        (   kb_assert_relationship(constrains, Req, 'FACT-METER-SUBJECT', []),
            kb_assert_relationship(requires_property, Req, Fact, [])
        )),
    findall(W, kb:req_conflict_witness(_, _, W), Witnesses).

% Modality act(C) :- reading(C, V), V Op1 B1, V Op2 B2.
ir_bounded_rule(Modality, VarName, Type, Op1-B1, Op2-B2, Rule) :-
    ir_var('C', cart, C), ir_var(VarName, Type, V), ir_num(B1, N1), ir_num(B2, N2),
    ir_atom(act, [C], Head),
    ir_atom(reading, [C, V], Reading),
    ir_cmp(Op1, V, N1, Compare1),
    ir_cmp(Op2, V, N2, Compare2),
    ir_rule(Modality, ['C'-cart, VarName-Type], Head, _{kind:all, items:[Reading, Compare1, Compare2]}, Rule).

scenario_expects_now(ScenarioId, Expected) :-
    kb_entity(ScenarioId, scenario, Props),
    memberchk(expects=Raw, Props),
    normalize_term_atom(Raw, Expected).

% kibi.logic.v1 fixtures for the truthful-consistency unit.
consistency_rule(Modality, HeadName, HeadArgs, Body, Rule) :-
    consistency_rule_dict(Modality, HeadName, HeadArgs, Body, Dict),
    consistency_rule_from_dict(Dict, Rule).

consistency_rule_from_dict(Dict, Rule) :-
    atom_json_dict(Json, Dict, []),
    logic_ir:logic_rule_from_props([rule_ir=Json], Rule).

consistency_rule_dict(Modality, HeadName, HeadArgs, BodyName, Dict) :-
    maplist(consistency_term, HeadArgs, HeadTerms),
    consistency_body(BodyName, HeadArgs, Body),
    findall(_{name:Name, type:Type},
            ( (member(v(Name, Type), HeadArgs) ; consistency_body_variable(BodyName, Name, Type)) ),
            Variables0),
    sort(Variables0, Variables),
    Dict = _{version:'kibi.logic.v1', kind:rule, modality:Modality,
             head:_{kind:atom, name:HeadName, args:HeadTerms},
             body:Body, variables:Variables}.

consistency_term(v(Name, Type), _{kind:var, name:Name, type:Type}).
consistency_term(c(Value, Type), _{kind:const, value:Value, type:Type}).
consistency_term(n(Value), _{kind:number, value:Value}).

consistency_atom(Name, Args, _{kind:atom, name:Name, args:Terms}) :- maplist(consistency_term, Args, Terms).

consistency_body_variable(positive_total_precondition, 'T', money).
consistency_body_variable(positive_total_success, 'T', money).
consistency_body_variable(renamed_zero_total, 'U', money).

consistency_body(positive_total_precondition, [Cart], _{kind:all, items:[Total, Compare]}) :-
    consistency_atom(final_payable_total, [Cart, v('T', money)], Total),
    consistency_term(v('T', money), T), consistency_term(n(0), Zero),
    Compare = _{kind:compare, operator:lte, left:T, right:Zero}.
consistency_body(positive_total_success, [Cart], _{kind:all, items:[Total, Compare]}) :-
    consistency_atom(final_payable_total, [Cart, v('T', money)], Total),
    consistency_term(v('T', money), T), consistency_term(n(0), Zero),
    Compare = _{kind:compare, operator:gt, left:T, right:Zero}.
consistency_body(free_order_success, [Cart], _{kind:all, items:[Total, Discount, Charges]}) :-
    consistency_atom(final_payable_total, [Cart, n(0)], Total),
    consistency_atom(discount_percent, [Cart, n(100)], Discount),
    consistency_atom(additional_charges, [Cart, n(0)], Charges).
consistency_body(promoted_free_order, [Cart], _{kind:all, items:[Total, Promo]}) :-
    consistency_atom(final_payable_total, [Cart, n(0)], Total),
    consistency_atom(valid_full_discount, [Cart], Promo).
consistency_body(ground_free_order, [Cart], Total) :-
    consistency_atom(final_payable_total, [Cart, n(0)], Total).
consistency_body(renamed_zero_total, [Cart], _{kind:all, items:[Total, Compare]}) :-
    consistency_atom(final_payable_total, [Cart, v('U', money)], Total),
    consistency_term(v('U', money), U), consistency_term(n(0), Zero),
    Compare = _{kind:compare, operator:lte, left:U, right:Zero}.
consistency_body(disjunctive_success, [Cart], _{kind:any, items:[Total, Gift]}) :-
    consistency_atom(final_payable_total, [Cart, n(0)], Total),
    consistency_atom(gift_card_order, [Cart], Gift).

assert_rule_requirement(Dict, FactId, ReqId, ClaimKey) :-
    atom_json_dict(JsonAtom, Dict, []),
    atom_string(JsonAtom, Json),
    atom_string(FactId, SemanticKey),
    assert_fixture_entity(fact, FactId, "Checkout rule", active, [
        fact_kind=rule,
        rule_ir=Json,
        rule_hash="cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
        rule_schema_id="FACT-RULE-SCHEMA-TEST",
        rule_name="checkout_rule",
        semantic_key=SemanticKey,
        claim_key=ClaimKey,
        claim_text="Checkout rule clause",
        claim_span_start=0,
        claim_span_end=20
    ]),
    assert_fixture_entity(req, ReqId, "Checkout requirement", open, []),
    kb_assert_relationship(requires_rule, ReqId, FactId, []).

:- begin_tests(claim_bound_proofs).

claim_fixture_inventory(Json) :-
    Json = "[{\"claim_key\":\"CLAIM-00000000000000A1\",\"claim_text\":\"The colors are exactly red, green and blue\",\"role\":\"normative\",\"status\":\"modeled\",\"span\":{\"start\":0,\"end\":42}},{\"claim_key\":\"CLAIM-00000000000000A2\",\"claim_text\":\"Every color renders\",\"role\":\"normative\",\"status\":\"modeled\",\"span\":{\"start\":44,\"end\":63}},{\"claim_key\":\"CLAIM-00000000000000A3\",\"claim_text\":\"Colors look nice\",\"role\":\"normative\",\"status\":\"ambiguous\",\"span\":{\"start\":65,\"end\":81}},{\"claim_key\":\"CLAIM-00000000000000A4\",\"claim_text\":\"See the palette\",\"role\":\"context\",\"status\":\"nonlogical\",\"span\":{\"start\":83,\"end\":98}}]".

claim_fixture :-
    assert_fixture_entity(fact, 'FACT-COLOR-SET', "Color set", active, [
        fact_kind=property_value, subject_key="palette", property_key="colors",
        operator=eq, value_type=set, value_set=["red", "green", "blue"],
        claim_key="CLAIM-00000000000000A1",
        claim_text="The colors are exactly red, green and blue"
    ]),
    assert_fixture_entity(fact, 'FACT-COLOR-RENDERS', "Colors render", active, [
        fact_kind=property_value, subject_key="palette", property_key="clause_02_renders",
        operator=eq, value_type=bool, value_bool=true,
        claim_key="CLAIM-00000000000000A2", claim_text="Every color renders"
    ]),
    claim_fixture_inventory(Inventory),
    assert_fixture_entity(req, 'REQ-COLORS', "Colors", open, [semantic_inventory=Inventory]),
    kb_assert_relationship(requires_property, 'REQ-COLORS', 'FACT-COLOR-SET', []),
    kb_assert_relationship(requires_property, 'REQ-COLORS', 'FACT-COLOR-RENDERS', []).

test(set_fact_obligation_for_exhaustive_and_typecheck, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    claim_obligations:fact_obligation('FACT-COLOR-SET', exhaustive, obligation(O)),
    assertion(O.members == ["blue", "green", "red"]),
    claim_obligations:fact_obligation('FACT-COLOR-SET', typecheck, obligation(_)),
    claim_obligations:fact_obligation('FACT-COLOR-SET', arithmetic, incompatible(Reason)),
    assertion(sub_string(Reason, _, _, _, "set fact")),
    claim_obligations:fact_obligation('FACT-COLOR-RENDERS', exhaustive, Attested),
    assertion(Attested == attested).

test(set_fact_members_keep_slashes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-SLASH-SET', "Forbidden imports", active, [
        fact_kind=property_value, subject_key="src/app", property_key="imports",
        operator=excludes, value_type=set,
        value_set=["rxjs/operators", "node:fs/promises", "GET /api/users"]
    ]),
    assert_fixture_entity(fact, 'FACT-SLASH-OTHER', "Other imports", active, [
        fact_kind=property_value, subject_key="src/app", property_key="imports",
        operator=eq, value_type=set, value_set=["lodash/operators"]
    ]),
    claim_obligations:fact_obligation('FACT-SLASH-SET', source, obligation(O)),
    assertion(O.members == ["GET /api/users", "node:fs/promises", "rxjs/operators"]),
    kb_entity('FACT-SLASH-SET', fact, PropsA),
    kb_entity('FACT-SLASH-OTHER', fact, PropsB),
    kb:value_from_props(PropsA, set, ValueA),
    kb:value_from_props(PropsB, set, ValueB),
    assertion(ValueA == ['GET /api/users', 'node:fs/promises', 'rxjs/operators']),
    assertion(ValueB == ['lodash/operators']).

test(required_fields_needs_eq_or_includes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-FIELDS-EXCLUDES', "No deleted_at", active, [
        fact_kind=property_value, subject_key="tables", property_key="required_fields",
        operator=excludes, value_type=set, value_set=["deleted_at"]
    ]),
    claim_obligations:fact_obligation('FACT-FIELDS-EXCLUDES', source, incompatible(Reason)),
    assertion(sub_string(Reason, _, _, _, "only with eq or includes")).

test(legacy_allowed_values_string_is_a_set, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-LEGACY-SET', "Legacy set", active, [
        fact_kind=property_value, subject_key="order", property_key="allowed_values",
        operator=eq, value_type=string, value_string="open|closed"
    ]),
    claim_obligations:fact_obligation('FACT-LEGACY-SET', exhaustive, obligation(O)),
    assertion(O.members == ["closed", "open"]).

test(numeric_fact_obligation_negates_forbid, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-RETRY-MIN', "Retry minimum", active, [
        fact_kind=property_value, subject_key="client", property_key="retry_count",
        operator=gte, value_type=int, value_int=0
    ]),
    assert_fixture_entity(fact, 'FACT-RETRY-FORBID', "Retry cap", active, [
        fact_kind=property_value, subject_key="client", property_key="retry_count",
        operator=gt, value_type=int, value_int=5, polarity=forbid
    ]),
    claim_obligations:fact_obligation('FACT-RETRY-MIN', arithmetic, obligation(Min)),
    assertion(Min.operator == "gte"),
    assertion(Min.value =:= 0),
    assertion(Min.variable == "retry_count"),
    claim_obligations:fact_obligation('FACT-RETRY-FORBID', smt, obligation(Cap)),
    assertion(Cap.operator == "lte"),
    claim_obligations:fact_obligation('FACT-RETRY-MIN', exhaustive, incompatible(_)).

test(obligations_compare_as_sets_and_numbers, [nondet]) :-
    claim_obligations:obligation_equal(
        _{kind: "set_equals", members: ["b", "a"]},
        _{kind: set_equals, members: [a, b]}),
    claim_obligations:obligation_equal(
        _{kind: "numeric_constraint", variable: "x", value_type: "int", operator: "gte", value: 0},
        _{kind: "numeric_constraint", variable: x, value_type: int, operator: gte, value: "0"}),
    \+ claim_obligations:obligation_equal(
        _{kind: "set_equals", members: ["a"]},
        _{kind: "set_equals", members: ["a", "b"]}).

test(claim_obligation_resolves_status_and_grounding, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    claim_obligations:claim_obligation('REQ-COLORS'-'CLAIM-00000000000000A1', exhaustive, obligation('FACT-COLOR-SET', _)),
    claim_obligations:claim_obligation('REQ-COLORS'-'CLAIM-00000000000000A2', exhaustive, attested('FACT-COLOR-RENDERS')),
    claim_obligations:claim_obligation('REQ-COLORS'-'CLAIM-00000000000000A3', exhaustive, unresolved(Ambiguous)),
    assertion(sub_string(Ambiguous, _, _, _, "is ambiguous")),
    claim_obligations:claim_obligation('REQ-COLORS'-'CLAIM-00000000000000A4', exhaustive, unresolved(Context)),
    assertion(sub_string(Context, _, _, _, "nonlogical")),
    claim_obligations:claim_obligation('REQ-COLORS'-'CLAIM-0000000000000099', exhaustive, unresolved(_)).

test(test_claim_obligations_json_reaches_requirements_through_scenarios, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    assert_fixture_entity(scenario, 'SCEN-COLORS', "Colors scenario", active, []),
    assert_fixture_entity(test, 'TEST-COLORS', "Colors proof", passing, []),
    kb_assert_relationship(specified_by, 'REQ-COLORS', 'SCEN-COLORS', []),
    kb_assert_relationship(validates, 'TEST-COLORS', 'SCEN-COLORS', []),
    claim_obligations:test_claim_obligations_json('TEST-COLORS',
        '["CLAIM-00000000000000A1","CLAIM-00000000000000A2","CLAIM-0000000000000099"]',
        exhaustive, Json),
    atom_json_dict(Json, Rows, [value_string_as(string)]),
    Rows = [Set, Renders, Unknown],
    assertion(Set.result == "obligation"),
    assertion(Set.requirement_id == "REQ-COLORS"),
    assertion(Renders.result == "attested"),
    assertion(Unknown.result == "unresolved"),
    assertion(\+ get_dict(requirement_id, Unknown, _)).

claim_bound_evidence(Bindings, Level, Certificate, Evidence) :-
    Evidence = _{testId: 'TEST-COLORS', state: passed, kind: exhaustive,
                 evidenceLevel: Level, claimBindings: Bindings, certificate: Certificate}.

colors_certificate(Members, _{domain: _{symbol_id: "SYM-COLORS", members: Members}}).

derived_binding(_{claim_key: "CLAIM-00000000000000A1", requirement_id: "REQ-COLORS",
                  fact_id: "FACT-COLOR-SET", binding: "derived", scope: "code",
                  obligation: _{kind: "set_equals", members: ["blue", "green", "red"]}}).

test(derived_binding_proves_only_its_claim, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    derived_binding(Derived),
    Attested = _{claim_key: "CLAIM-00000000000000A2", requirement_id: "REQ-COLORS",
                 fact_id: "FACT-COLOR-RENDERS", binding: "attested", scope: "code"},
    colors_certificate(["red", "green", "blue"], Certificate),
    claim_bound_evidence([Derived, Attested], proved, Certificate, Evidence),
    claim_fixture_inventory(Json),
    atom_json_dict(Json, Inventory, [value_string_as(string)]),
    maplist(requirement_proof:claim_entry('REQ-COLORS', tested, asserted, ['TEST-COLORS'-Evidence]),
            Inventory, Entries),
    Entries = [SetClaim, RendersClaim, Vague, Context],
    assertion(SetClaim.level == proved),
    assertion(RendersClaim.level == tested),
    assertion(Vague.level == asserted),
    assertion(Vague.blocker == unresolved_semantic_proposition),
    assertion(Context.applicable == false),
    requirement_proof:claim_summary(Entries, Summary, Unproved),
    assertion(Summary = _{applicable: 3, proved: 1, attested: 1, tested: 1, unresolved: 1}),
    assertion(Unproved == ['CLAIM-00000000000000A2', 'CLAIM-00000000000000A3']).

test(derived_binding_is_rejected_when_the_fact_or_certificate_drifts, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    derived_binding(Derived),
    % The certificate no longer re-checks.
    colors_certificate(["red", "green", "blue"], Certificate),
    claim_bound_evidence([Derived], tested, Certificate, Stale),
    requirement_proof:test_claim_binding('REQ-COLORS', 'CLAIM-00000000000000A1', ['TEST-COLORS'-Stale], B1),
    assertion(B1.binding == rejected),
    % The recorded obligation is not what the fact asks today.
    Changed = Derived.put(obligation, _{kind: "set_equals", members: ["red", "green"]}),
    claim_bound_evidence([Changed], proved, Certificate, Drifted),
    requirement_proof:test_claim_binding('REQ-COLORS', 'CLAIM-00000000000000A1', ['TEST-COLORS'-Drifted], B2),
    assertion(B2.binding == rejected),
    assertion(sub_atom(B2.reason, _, _, _, 'changed since the receipt')),
    % The certificate's domain is not the fact's set.
    colors_certificate(["red", "green"], Partial),
    claim_bound_evidence([Derived], proved, Partial, Narrow),
    requirement_proof:test_claim_binding('REQ-COLORS', 'CLAIM-00000000000000A1', ['TEST-COLORS'-Narrow], B3),
    assertion(B3.binding == rejected),
    % An intent-scope derivation never proves the claim.
    Intent = Derived.put(scope, "intent"),
    claim_bound_evidence([Intent], proved, Certificate, IntentEvidence),
    claim_fixture_inventory(Json),
    atom_json_dict(Json, [First|_], [value_string_as(string)]),
    requirement_proof:claim_entry('REQ-COLORS', tested, asserted, ['TEST-COLORS'-IntentEvidence], First, Entry),
    assertion(Entry.level == tested).

colors_contract_test(TestId, Contract) :-
    atom_json_dict(ContractJson, Contract, []),
    assert_fixture_entity(test, TestId, "Colors proof", passing, [proof_contract=ContractJson]),
    ( kb_relationship(specified_by, 'REQ-COLORS', 'SCEN-COLORS')
    -> true
    ;  assert_fixture_entity(scenario, 'SCEN-COLORS', "Colors scenario", active, []),
       kb_assert_relationship(specified_by, 'REQ-COLORS', 'SCEN-COLORS', [])
    ),
    kb_assert_relationship(validates, TestId, 'SCEN-COLORS', []).

test(claim_status_enumerates_every_claim, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    findall(Key-Status, claim_obligations:requirement_claim_status('REQ-COLORS', Key, Status), Pairs),
    assertion(length(Pairs, 4)),
    assertion(memberchk('CLAIM-00000000000000A3'-ambiguous, Pairs)).

test(proof_contract_claim_issues_report_missing_and_unprovable_claims, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    colors_contract_test('TEST-COLORS-NONE', _{kind: "exhaustive"}),
    colors_contract_test('TEST-COLORS-GOOD', _{kind: "exhaustive",
        proves: ["CLAIM-00000000000000A1", "CLAIM-00000000000000A2"]}),
    colors_contract_test('TEST-COLORS-BAD', _{kind: "arithmetic",
        proves: ["CLAIM-00000000000000A1", "CLAIM-00000000000000A3"]}),
    colors_contract_test('TEST-COLORS-E2E', _{kind: "e2e"}),
    claim_obligations:proof_contract_claim_issues_json(Json),
    atom_json_dict(Json, Rows, [value_string_as(string)]),
    findall(Test-Key,
        ( member(Row, Rows), get_dict(test_id, Row, Test),
          ( get_dict(claim_key, Row, Key) -> true ; Key = none ) ),
        Issues),
    msort(Issues, Sorted),
    assertion(Sorted == ["TEST-COLORS-BAD"-"CLAIM-00000000000000A1",
                         "TEST-COLORS-BAD"-"CLAIM-00000000000000A3",
                         "TEST-COLORS-NONE"-none]).

test(proof_contract_claim_candidates_list_every_reached_claim, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    claim_fixture,
    colors_contract_test('TEST-COLORS-NONE', _{kind: "typecheck"}),
    colors_contract_test('TEST-COLORS-NUMERIC', _{kind: "smt"}),
    claim_obligations:proof_contract_claim_candidates_json(Json),
    atom_json_dict(Json, Rows, [value_string_as(string)]),
    % Every modeled claim the test reaches is listed with the binding its
    % kind would get, so a review never comes back empty.
    member(None, Rows), None.test_id == "TEST-COLORS-NONE", !,
    assertion(None.candidates = [
        _{claim_key: "CLAIM-00000000000000A1", requirement_id: "REQ-COLORS",
          fact_id: "FACT-COLOR-SET", binding: "derived"},
        _{claim_key: "CLAIM-00000000000000A2", requirement_id: "REQ-COLORS",
          fact_id: "FACT-COLOR-RENDERS", binding: "attested"}]),
    member(Numeric, Rows), Numeric.test_id == "TEST-COLORS-NUMERIC", !,
    findall(Key-Binding,
        (member(C, Numeric.candidates), Key = C.claim_key, Binding = C.binding),
        Bindings),
    assertion(Bindings == ["CLAIM-00000000000000A1"-"incompatible",
                           "CLAIM-00000000000000A2"-"attested"]),
    Numeric.candidates = [Set|_],
    assertion(sub_string(Set.reason, _, _, _, "set fact")).

:- end_tests(claim_bound_proofs).

% The references reader's members are names: an excluded item covers what
% lies under it, a trailing * is a prefix, and a call on a receiver Kibi
% cannot name (*.m) may be any X.m, so it fails excludes and never
% satisfies includes.  Other readers keep comparing spellings exactly.
:- begin_tests(reference_member_matching).

reference_relation(Reader, Operator, Actual, Expected, Result) :-
    Certificate = _{version: "kibi.code-certificate.v1", kind: "source",
                    test_id: "TEST-R",
                    source: _{reader: Reader, files: ["src/A.java"], extract: "calls"},
                    model: _{members: Actual}},
    model_check:model_check_obligation(source,
        _{kind: "set_relation", operator: Operator, members: Expected},
        Certificate, Result).

reference_ok(Operator, Actual, Expected) :-
    reference_relation("references", Operator, Actual, Expected, Result),
    assertion(Result == ok).

reference_problem(Operator, Actual, Expected, Fragment) :-
    reference_relation("references", Operator, Actual, Expected, Result),
    assertion(Result = problem(_)),
    Result = problem(Reason),
    assertion(sub_string(Reason, _, _, _, Fragment)).

test(excludes_covers_members_under_an_item) :-
    reference_problem("excludes", ["java.sql.Connection"], ["java.sql.*"], "java.sql.Connection (within java.sql.*)"),
    reference_problem("excludes", ["java.sql.Connection"], ["java.sql"], "within java.sql"),
    reference_problem("excludes", ["github.com/labstack/echo/v4/middleware"], ["github.com/labstack/echo/v4"], "echo/v4/middleware"),
    reference_problem("excludes", ["std::env::var"], ["std::env"], "within std::env"),
    reference_problem("excludes", ["os.Exit"], ["*.Exit"], "within *.Exit"),
    reference_ok("excludes", ["github.com/labstack/echo/v4extra", "DATABASE_URL"], ["github.com/labstack/echo/v4", "DATABASE"]).

test(excludes_fails_on_what_may_be_the_item) :-
    reference_problem("excludes", ["*.delete", "get"], ["java.io.File.delete"], "a call of delete on a receiver Kibi cannot name, in src/A.java; it may be java.io.File.delete"),
    reference_problem("excludes", ["*.close"], ["java.sql.*"], "Kibi cannot decide the claim"),
    reference_problem("excludes", ["java.sql.*"], ["java.sql.Connection"], "a wildcard that may cover java.sql.Connection"),
    reference_problem("excludes", ["File.delete"], ["java.io.File.delete"], "a shorter name that may be java.io.File.delete"),
    reference_problem("excludes", ["com.google.common.base.Preconditions.checkNotNull"], ["checkNotNull"], "com.google.common.base.Preconditions.checkNotNull (it may be the checkNotNull the fact excludes)"),
    reference_problem("excludes", ["Preconditions.checkNotNull"], ["checkNotNull"], "it may be the checkNotNull"),
    reference_problem("excludes", ["std::process::exit"], ["process::exit"], "it may be the process::exit"),
    reference_ok("excludes", ["Preconditions.checkNotNullOrEmpty", "checkNotNullX"], ["checkNotNull"]),
    reference_ok("excludes", ["*.close", "os.Getenv"], ["java.io.File.delete", "os.Exit"]).

test(includes_and_subset_need_a_certain_member) :-
    reference_problem("includes", ["*.delete"], ["java.io.File.delete"], "do not include java.io.File.delete"),
    reference_problem("includes", ["java.sql.Connection"], ["java.sql"], "do not include java.sql"),
    reference_ok("includes", ["java.sql.Connection", "x.y.delete"], ["java.sql.*", "*.delete"]),
    reference_problem("subset_of", ["os/exec"], ["os"], "include os/exec"),
    reference_problem("subset_of", ["*.m"], ["X.m"], "allowed only when the set lists it as *.m"),
    reference_ok("subset_of", ["os.path", "*.m", "java.sql.*"], ["os.*", "*.m", "java.*"]),
    reference_ok("subset_of", ["anything"], ["*"]).

test(php_names_split_at_backslashes) :-
    reference_problem("excludes", ["Foo\\Bar::make"], ["Foo\\Bar"], "within Foo\\Bar"),
    reference_problem("excludes", ["app\\svc\\exec"], ["exec"], "it may be the exec"),
    reference_ok("includes", ["Foo\\Bar\\Baz"], ["Foo\\Bar\\*"]),
    reference_ok("excludes", ["Foo\\Barista"], ["Foo\\Bar"]).

test(excludes_ignores_letter_case_for_names) :-
    reference_problem("excludes", ["App\\Mail\\Mailer::SEND"], ["App\\Mail\\Mailer::send"], "the names differ only in letter case"),
    reference_problem("excludes", ["*.SEND"], ["App\\Mail\\Mailer::send"], "Kibi cannot decide the claim"),
    reference_problem("excludes", ["runtimeexception"], ["RuntimeException"], "Kibi cannot decide the claim"),
    reference_ok("excludes", ["App\\Mail\\Mailer::sender"], ["App\\Mail\\Mailer::send"]),
    % Values and environment names keep their case.
    Certificate = _{version: "kibi.code-certificate.v1", kind: "source",
                    test_id: "TEST-R",
                    source: _{reader: "references", files: ["a.php"], extract: "string_args"},
                    model: _{members: ["Private"]}},
    model_check:model_check_obligation(source,
        _{kind: "set_relation", operator: "excludes", members: ["private"]},
        Certificate, Values),
    assertion(Values == ok).

test(eq_and_other_readers_compare_spellings) :-
    reference_problem("eq", ["*.m"], ["X.m"], "missing X.m"),
    reference_ok("eq", ["java.sql.*"], ["java.sql.*"]),
    reference_relation("json", "excludes", ["a.b"], ["a"], Json),
    assertion(Json == ok),
    reference_relation("json", "excludes", ["a.b"], ["a.*"], JsonPattern),
    assertion(JsonPattern == ok).

test(names_fold_for_thrown_and_imports_too) :-
    forall(member(Extract, ["thrown", "imports"]),
           (   Certificate = _{version: "kibi.code-certificate.v1", kind: "source",
                               test_id: "TEST-R",
                               source: _{reader: "references", files: ["a.php"], extract: Extract},
                               model: _{members: ["app\\errors\\fatal"]}},
               model_check:model_check_obligation(source,
                   _{kind: "set_relation", operator: "excludes", members: ["App\\Errors\\Fatal"]},
                   Certificate, Result),
               assertion(Result = problem(_))
           )).

test(an_excluded_member_read_exactly_is_named_alone) :-
    reference_relation("references", "excludes", ["os.Exit"], ["os.Exit"], Result),
    assertion(Result = problem(_)),
    Result = problem(Reason),
    assertion(sub_string(Reason, _, _, _, "os.Exit")),
    assertion(\+ sub_string(Reason, _, _, _, "within")),
    assertion(\+ sub_string(Reason, _, _, _, "letter case")).

test(other_readers_include_only_exact_spellings) :-
    reference_relation("json", "includes", ["a.b"], ["a.*"], Json),
    assertion(Json = problem(_)).

:- end_tests(reference_member_matching).

:- begin_tests(validity_window_overlap).

test(an_open_end_overlaps_every_later_start) :-
    assertion(kb:intervals_overlap('2026-01-01', '', '2026-01-01', '')),
    assertion(kb:intervals_overlap('2026-01-01', '', '2027-06-01', '2027-12-31')),
    assertion(kb:intervals_overlap('2027-06-01', '2027-12-31', '2026-01-01', '')).

test(an_open_start_overlaps_every_earlier_end) :-
    assertion(kb:intervals_overlap('', '2026-01-01', '2025-01-01', '2025-02-01')),
    assertion(kb:intervals_overlap('', '', '2025-01-01', '2025-02-01')).

test(closed_windows_overlap_only_when_they_meet) :-
    assertion(kb:intervals_overlap('2026-01-01', '2026-06-30', '2026-06-30', '2026-12-31')),
    assertion(\+ kb:intervals_overlap('2026-01-01', '2026-06-30', '2026-07-01', '2026-12-31')),
    assertion(\+ kb:intervals_overlap('2026-07-01', '', '2026-01-01', '2026-06-30')).

:- end_tests(validity_window_overlap).

% Helpers for the storage tests below. They are prefixed `ks_` because the
% mutation lane loads every plunit file into one module.

ks_journal_marker('{"format":"kibi.rdf-journal.v1","schemaVersion":1}\n').

ks_journaled_store(Dir) :-
    test_kb_dir(Dir),
    make_directory_path(Dir),
    atom_concat(Dir, '/storage.json', Marker),
    ks_journal_marker(Text),
    ks_write_file(Marker, Text).

ks_write_file(File, Text) :-
    setup_call_cleanup(open(File, write, Out, [encoding(utf8)]),
                       write(Out, Text),
                       close(Out)).

ks_read_file(File, Text) :-
    read_file_to_string(File, Text, []).

ks_req_props(Id, [
    id=Id,
    title="Storage requirement",
    status=active,
    created_at="2026-02-17T00:00:00Z",
    updated_at="2026-02-17T00:00:00Z",
    source="test://kb.plt"
]).

ks_assert_req(Id) :-
    ks_req_props(Id, Props),
    kb_assert_entity(req, Props).

%% ks_stderr(:Goal, -Text)
% Text is what Goal writes to user_error.
ks_stderr(Goal, Text) :-
    new_memory_file(Memory),
    stream_property(Error, alias(user_error)),
    setup_call_cleanup(
        open_memory_file(Memory, write, Capture),
        setup_call_cleanup(
            set_stream(Capture, alias(user_error)),
            once(Goal),
            set_stream(Error, alias(user_error))),
        close(Capture)),
    memory_file_to_string(Memory, Text),
    free_memory_file(Memory).

% The marker lines of Text, without the informational messages of rdf_save.
ks_stage_lines(Text, Stages) :-
    split_string(Text, "\n", "", Lines),
    include(ks_stage_line, Lines, Stages).

ks_stage_line(Line) :-
    sub_string(Line, 0, _, _, "__KIBI_").

% The streams still open on File. Only this file counts: a stream that an
% earlier test cut short (by a time limit, say) left open on its own store
% is no concern of the test asking.
ks_open_file_streams(File, Streams) :-
    findall(Stream, stream_property(Stream, file_name(File)), Streams).

ks_temp_snapshots(Dir, Temps) :-
    directory_files(Dir, Files),
    include(ks_temp_snapshot_name, Files, Temps).

ks_temp_snapshot_name(File) :-
    sub_atom(File, 0, _, _, 'kb.rdf.tmp.').

%% ks_with_locked_rdf_store(+PersistencyDirectory, :Goal)
% Run Goal while a child process holds the rdf_persistency lock on
% PersistencyDirectory.
ks_with_locked_rdf_store(PersistencyDirectory, Goal) :-
    make_directory_path(PersistencyDirectory),
    atom_concat(PersistencyDirectory, '/lock', Lock),
    ks_with_locked_file(Lock, update, Goal).

%% ks_with_locked_file(+File, +Mode, :Goal)
% Run Goal while a child process holds a write lock on File, opened in Mode.
ks_with_locked_file(File, Mode, Goal) :-
    atom_concat(File, '.ready', Ready),
    atom_concat(File, '.release', Release),
    format(atom(ChildGoal),
           'open(~q, ~q, S, [lock(write)]), open(~q, write, R), close(R), \c
            (between(1, 400, _), exists_file(~q) -> true ; sleep(0.025), fail), \c
            close(S)',
           [File, Mode, Ready, Release]),
    process_create(path(swipl), ['-q', '-g', ChildGoal, '-t', halt],
                   [process(Pid), stdin(null), stdout(null), stderr(null)]),
    setup_call_cleanup(
        wait_for_isolation_files([Ready], 1000),
        once(Goal),
        ( ks_write_file(Release, ''),
          process_wait(Pid, _),
          catch(delete_file(Ready), _, true),
          catch(delete_file(Release), _, true) )).

%% ks_caught(+Caught, +Pattern)
% Caught is an error (not a still-unbound catch variable) of Pattern's form.
ks_caught(Caught, Pattern) :-
    nonvar(Caught),
    subsumes_term(Pattern, Caught).

:- begin_tests(kb_storage_lane).

test(journaled_attach_records_its_owner_until_detach, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    kb_attach(Dir),
    atom_concat(Dir, '/rdf', Rdf),
    assertion(exists_directory(Rdf)),
    atom_concat(Dir, '/.kibi-lock-owner.json', OwnerFile),
    setup_call_cleanup(open(OwnerFile, read, In),
                       json_read_dict(In, Owner, []),
                       close(In)),
    kb_detach,
    current_prolog_flag(pid, Pid),
    kb:boot_id('/proc/sys/kernel/random/boot_id', BootId),
    atom_string(Dir, DirString),
    assertion(Owner.pid == Pid),
    assertion(Owner.workspaceRoot == DirString),
    assertion(Owner.bootId == BootId),
    assertion(string_length(Owner.startedAt, 20)),
    assertion(parse_time(Owner.startedAt, iso_8601, _)),
    assertion(sub_string(Owner.startedAt, 19, 1, 0, "Z")),
    assertion(\+ exists_file(OwnerFile)),
    atom_concat(OwnerFile, '.tmp', OwnerTmp),
    assertion(\+ exists_file(OwnerTmp)).

test(boot_id_is_the_first_line_or_empty, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    make_directory_path(Dir),
    atom_concat(Dir, '/boot_id', File),
    ks_write_file(File, 'first\r\nsecond\n'),
    kb:boot_id(File, BootId),
    assertion(BootId == "first"),
    % Only the line break ends the id; its own characters are kept.
    ks_write_file(File, 'a-mutalog-a\n'),
    kb:boot_id(File, Kept),
    assertion(Kept == "a-mutalog-a"),
    atom_concat(Dir, '/missing', Missing),
    kb:boot_id(Missing, Empty),
    assertion(Empty == "").

test(locked_store_reports_the_recorded_owner, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/rdf', Rdf),
    atom_concat(Dir, '/.kibi-lock-owner.json', OwnerFile),
    make_directory_path(Rdf),
    ks_write_file(OwnerFile, '{"pid":1}'),
    ks_with_locked_rdf_store(Rdf, catch(kb_attach(Dir), Error, true)),
    assertion(\+ kb:kb_attached(_)),
    assertion(nonvar(Error)),
    Error = error(permission_error(attach, kb_store, Culprit),
                  kb_store_locked(OwnerJson, LockedDirectory, OriginalText)),
    assertion(Culprit == Dir),
    assertion(OwnerJson == "{\"pid\":1}"),
    assertion(LockedDirectory == Rdf),
    assertion(string(OriginalText)),
    assertion(sub_string(OriginalText, _, _, _, "Database is in use")).

test(locked_store_without_owner_reports_an_empty_owner, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/rdf', Rdf),
    ks_with_locked_rdf_store(Rdf, catch(kb_attach(Dir), Error, true)),
    assertion(nonvar(Error)),
    Error = error(permission_error(attach, kb_store, _),
                  kb_store_locked(OwnerJson, _, _)),
    assertion(OwnerJson == "").

% 'file://' plus a leading '/' encode to 16 bytes ("file%3A%2F%2F%2F"), so a
% directory of '/' and N letters encodes to 16 + N bytes; at most 247 fit.
ks_graph_uri_is_file_uri(Directory) :-
    kb:journal_expected_graph_uri(Directory, URI),
    atom_concat('file://', Directory, URI).

ks_graph_uri_is_digest(Directory) :-
    kb:journal_expected_graph_uri(Directory, URI),
    sha_hash(Directory, Hash, [algorithm(sha1)]),
    hash_atom(Hash, Digest),
    atom_concat('urn:kibi:store:', Digest, URI).

ks_directory(Prefix, Count, Char, Suffix, Directory) :-
    length(Chars, Count),
    maplist(=(Char), Chars),
    atomic_list_concat(Chars, Middle),
    atomic_list_concat(['/', Prefix, Middle, Suffix], Directory).

test(journal_graph_uri_is_the_file_uri_while_its_encoded_name_fits) :-
    ks_directory('', 231, a, '', Fits),
    assertion(ks_graph_uri_is_file_uri(Fits)),
    ks_directory('', 232, a, '', TooLong),
    assertion(ks_graph_uri_is_digest(TooLong)).

test(journal_graph_uri_counts_an_underscore_as_one_byte) :-
    ks_directory('', 231, '_', '', Fits),
    assertion(ks_graph_uri_is_file_uri(Fits)).

test(journal_graph_uri_counts_punctuation_as_three_bytes) :-
    % 77 dashes encode to 231 bytes: the URI is short, the file name is not.
    ks_directory('', 77, '-', '', Fits),
    assertion(ks_graph_uri_is_file_uri(Fits)),
    ks_directory('', 78, '-', '', TooLong),
    assertion(ks_graph_uri_is_digest(TooLong)).

test(journal_graph_uri_counts_a_non_ascii_letter_as_three_bytes) :-
    ks_directory('', 228, a, '\u00e9', Fits),
    assertion(ks_graph_uri_is_file_uri(Fits)),
    ks_directory('', 229, a, '\u00e9', TooLong),
    assertion(ks_graph_uri_is_digest(TooLong)).

test(journal_graph_uri_counts_a_newline_as_six_bytes) :-
    ks_directory('', 225, a, '\n', Fits),
    assertion(ks_graph_uri_is_file_uri(Fits)),
    ks_directory('', 226, a, '\n', TooLong),
    assertion(ks_graph_uri_is_digest(TooLong)).

% A store under a deep workspace whose path is full of '-' and '/': the
% file:// URI is at most 200 characters, but its encoded journal name exceeds
% the 255-byte file name limit.  Writing to it used to abort SWI-Prolog.
test(a_journaled_store_under_a_punctuated_path_saves_and_reloads, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Base),
    atom_concat('file://', Base, BaseURI),
    atom_length(BaseURI, BaseLength),
    Room is 200 - BaseLength - 1,
    Pairs is Room // 2,
    length(Parts, Pairs),
    maplist(=('x-'), Parts),
    atomic_list_concat(Parts, Tail),
    atomic_list_concat([Base, '/', Tail], Dir),
    atom_concat('file://', Dir, FileURI),
    atom_length(FileURI, URILength),
    assertion(URILength =< 200),
    assertion(ks_graph_uri_is_digest(Dir)),
    ks_journaled_store_at(Dir, ks_assert(req, 'REQ-DEEP-PATH')),
    kb_attach(Dir),
    kb_entity_ids(Ids),
    kb_detach,
    assertion(Ids == ['REQ-DEEP-PATH']).

% A store written before the short graph URIs, at a path whose encoded name
% fits a journal (`.jrn`) but not a snapshot (`.trp.new`), kept appending to
% its journal and could never be compacted.
ks_unwritable_graph(Graph) :-
    length(Dashes, 78),
    maplist(=('-'), Dashes),
    atomic_list_concat(['file:///'|Dashes], Graph).

test(a_store_restored_under_an_unwritable_graph_moves_to_its_short_graph, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_unwritable_graph(Long),
    assertion(\+ kb:journal_file_name_fits(Long)),
    ks_journaled_store(Dir),
    kb_attach(Dir),
    kb:kb_graph(Short),
    kb_detach,
    kb_attach(Dir),
    rdf_assert('urn:test:old', 'urn:test:title', literal(old), Long),
    rdf_assert('urn:test:old', 'urn:test:status', literal(open), Long),
    kb_detach,
    kb_attach(Dir),
    kb:kb_graph(Graph),
    aggregate_all(count, rdf('urn:test:old', _, _, Short), Moved),
    kb_storage_compact,
    kb_detach,
    assertion(Graph == Short),
    assertion(Moved == 2),
    assertion(\+ rdf_graph(Long)),
    kb_attach(Dir),
    aggregate_all(count, rdf('urn:test:old', _, _), Reloaded),
    kb_detach,
    assertion(Reloaded == 2).

test(journaled_attach_loads_legacy_entity_files_and_builds_the_index, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/legacy.pl', LegacyFile),
    ks_write_file(LegacyFile,
                  'entity(req, \'REQ-LEGACY-J\', "Legacy", [title("Legacy")]).\n'),
    kb_attach(Dir),
    assertion(kb:kb_index_entity_count(1)),
    assertion(kb:kb_index_entity('REQ-LEGACY-J', req)),
    kb_entity_ids(Ids),
    kb_detach,
    assertion(Ids == ['REQ-LEGACY-J']).

test(legacy_save_reports_its_stages_and_releases_the_branch_lock, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert_req('REQ-SAVE-STAGES'),
    ks_stderr(kb_save, Text),
    ks_stage_lines(Text, Stages),
    assertion(Stages == ["__KIBI_STAGE__:snapshot_save", "__KIBI_STAGE__:audit_sync",
                         "__KIBI_STAGE__:snapshot_save"]),
    test_kb_dir(Dir),
    atom_concat(Dir, '/kb.lock', Lock),
    ks_open_file_streams(Lock, Streams),
    assertion(Streams == []),
    atom_concat(Dir, '/kb.rdf', DataFile),
    assertion(exists_file(DataFile)).

test(save_without_an_attached_store_does_nothing, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_stderr(kb_save, Text),
    assertion(Text == "").

test(legacy_save_refuses_a_snapshot_another_writer_replaced, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    atom_concat(Dir, '/kb.rdf', DataFile),
    ks_assert_req('REQ-STALE-1'),
    kb_save,
    setup_call_cleanup(open(DataFile, append, Out), nl(Out), close(Out)),
    ks_assert_req('REQ-STALE-2'),
    catch(ks_stderr(kb_save, _), Error, true),
    assertion(Error == error(permission_error(save, kb, stale_snapshot), kb_save/0)),
    ks_temp_snapshots(Dir, Temps),
    assertion(Temps == []).

test(legacy_save_failure_removes_the_temporary_snapshot, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Dir),
    atom_concat(Dir, '/kb.rdf', DataFile),
    make_directory_path(DataFile),
    kb_attach(Dir),
    ks_assert_req('REQ-RENAME-FAILS'),
    catch(ks_stderr(kb_save, _), Error, true),
    kb_detach,
    assertion(nonvar(Error)),
    ks_temp_snapshots(Dir, Temps),
    assertion(Temps == []).

test(journaled_save_publishes_one_commit_per_dirty_save, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/CURRENT', Head),
    atom_concat(Dir, '/kb.rdf', DataFile),
    kb_attach(Dir),
    kb_storage_status(Status0),
    kb_save,
    assertion(\+ exists_file(Head)),
    ks_assert_req('REQ-JOURNAL-SAVE'),
    ks_stderr(kb_save, Stages),
    ks_read_file(Head, Head1),
    kb_storage_status(Status1),
    kb_sync_checkpoint,
    ks_read_file(Head, Head2),
    kb_detach,
    kb_attach(Dir),
    kb_storage_status(Status3),
    kb_detach,
    assertion(Status0.mode == journaled),
    assertion(Status0.directory == Dir),
    assertion(Status0.generation == 'generation-1'),
    assertion(Status0.sequence == 0),
    assertion(Status0.journalBytes == 0),
    assertion(Stages == "__KIBI_STAGE__:journal_flush\n"),
    assertion(Head1 == "generation-1:1\n"),
    assertion(Status1.sequence == 1),
    assertion(Status1.journalBytes > 0),
    assertion(Head2 == "generation-1:2\n"),
    assertion(Status3.sequence == 2),
    assertion(Status3.generation == 'generation-1'),
    assertion(\+ exists_file(DataFile)).

test(legacy_storage_status_counts_the_audit_log, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    kb_storage_status(Status0),
    ks_assert_req('REQ-LEGACY-STATUS'),
    kb_storage_status(Status1),
    atom_concat(Dir, '/audit.log', AuditLog),
    size_file(AuditLog, AuditBytes),
    dict_pairs(Status0, _, Pairs0),
    assertion(Pairs0 == [directory-Dir, generation-unknown, journalBytes-0,
                         mode-legacy, sequence-0]),
    assertion(AuditBytes > 0),
    assertion(Status1.journalBytes == AuditBytes).

test(compaction_publishes_pending_writes_and_empties_the_journal, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/CURRENT', Head),
    kb_attach(Dir),
    ks_assert_req('REQ-COMPACT'),
    kb_storage_compact_if_needed,
    assertion(\+ exists_file(Head)),
    ks_stderr(kb_storage_compact, _),
    ks_read_file(Head, HeadText),
    kb_storage_status(Status),
    kb_detach,
    assertion(HeadText == "generation-1:1\n"),
    assertion(Status.journalBytes == 0).

test(compaction_rewrites_the_head_without_new_writes, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/CURRENT', Head),
    ks_write_file(Head, 'generation-7:4\n'),
    kb_attach(Dir),
    kb_storage_compact,
    ks_read_file(Head, HeadText),
    kb_detach,
    assertion(HeadText == "generation-7:4\n").

test(compaction_head_defaults_without_commit_state, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/CURRENT', Head),
    kb_attach(Dir),
    retractall(kb:kb_generation(_)),
    retractall(kb:kb_commit_sequence(_)),
    kb_storage_compact,
    ks_read_file(Head, HeadText),
    kb_detach,
    assertion(HeadText == "generation-1:0\n").

test(a_commit_without_commit_state_starts_the_first_generation, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/CURRENT', Head),
    ks_write_file(Head, 'generation-7:4\n'),
    kb_attach(Dir),
    retractall(kb:kb_generation(_)),
    retractall(kb:kb_commit_sequence(_)),
    ks_assert(req, 'REQ-FIRST-GENERATION'),
    kb_save,
    ks_read_file(Head, HeadText),
    findall(Generation, kb:kb_generation(Generation), Generations),
    kb_detach,
    assertion(HeadText == "generation-1:1\n"),
    assertion(Generations == ['generation-1']).

test(a_new_journaled_store_ignores_an_empty_graph, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    rdf_create_graph('urn:kibi:test:empty'),
    ks_journaled_attached(Dir),
    kb:kb_graph(Graph),
    kb_detach,
    rdf_unload_graph('urn:kibi:test:empty'),
    kb:journal_expected_graph_uri(Dir, Expected),
    assertion(Graph == Expected).

test(a_journaled_store_keeps_its_own_empty_graph, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    kb:journal_expected_graph_uri(Dir, Expected),
    rdf_create_graph(Expected),
    rdf_assert('urn:kibi:test:s', 'urn:kibi:test:p', "o", 'urn:kibi:test:foreign'),
    kb_attach(Dir),
    kb:kb_graph(Graph),
    kb_detach,
    rdf_unload_graph('urn:kibi:test:foreign'),
    assertion(Graph == Expected).

test(a_new_journaled_store_takes_a_restored_graph_of_one_triple, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    rdf_assert('urn:kibi:test:s', 'urn:kibi:test:p', "o", 'urn:kibi:test:restored'),
    ks_journaled_attached(_),
    kb:kb_graph(Graph),
    kb_detach,
    assertion(Graph == 'urn:kibi:test:restored').

test(detach_needs_no_owner_file, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    atom_concat(Dir, '/.kibi-lock-owner.json', Owner),
    delete_file(Owner),
    assertion(kb_detach),
    assertion(\+ kb:kb_attached(_)).

test(a_journaled_save_records_the_commit_it_publishes, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    ks_assert(req, 'REQ-SAVED-SNAPSHOT'),
    kb_save,
    kb:kb_generation(Generation),
    kb:kb_commit_sequence(Sequence),
    findall(Snapshot, kb:kb_attached_snapshot(Snapshot), Snapshots),
    assertion(Sequence == 1),
    assertion(Snapshots == [journal_snapshot(Generation, Sequence)]).

test(compaction_threshold_is_sixteen_mebibytes) :-
    assertion(\+ kb:journal_needs_compaction(16777215)),
    assertion(kb:journal_needs_compaction(16777216)),
    assertion(\+ kb:journal_needs_compaction(0)).

test(legacy_stores_are_not_compacted, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assertion(\+ kb_storage_compact),
    assertion(\+ kb_storage_compact_if_needed).

test(mark_index_dirty_records_one_marker, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    retractall(kb:kb_index_dirty),
    kb:kb_mark_index_dirty,
    kb:kb_mark_index_dirty,
    aggregate_all(count, kb:kb_index_dirty, Count),
    assertion(Count == 1).

:- end_tests(kb_storage_lane).

ks_entity_props(Id, Title, [
    id=Id,
    title=Title,
    status=active,
    created_at="2026-02-17T00:00:00Z",
    updated_at="2026-02-17T00:00:00Z",
    source="test://kb.plt"
]).

ks_assert(Type, Id) :-
    ks_entity_props(Id, "Migrated entity", Props),
    kb_assert_entity(Type, Props).

%% ks_legacy_source(-Source, -Target)
% A saved legacy store with a requirement, its implementing symbol and the
% three audit entries, and the path of a staged journaled store beside it.
ks_legacy_source(Source, Target) :-
    test_kb_dir(Source),
    atom_concat(Source, '/staged', Target),
    kb_attach(Source),
    ks_assert(req, 'REQ-MIGRATE'),
    ks_assert(symbol, 'SYM-MIGRATE'),
    kb_assert_relationship(implements, 'SYM-MIGRATE', 'REQ-MIGRATE', []),
    kb_save.

ks_raw_triple(Subject, Predicate, Object) :-
    kb:kb_graph(Graph),
    rdf_assert(Subject, Predicate, Object, Graph).

ks_migration_error(Source, Target, Error) :-
    catch(ks_stderr(kb_migrate_legacy(Source, Target), _), Error, true),
    assertion(nonvar(Error)).

ks_audit_indexes(Indexes) :-
    kb:kb_graph(Graph),
    findall(Index,
            ( rdf(Audit, 'urn:kibi:audit/operation', _, Graph),
              atomic_list_concat(Parts, '-', Audit),
              last(Parts, IndexAtom),
              atom_number(IndexAtom, Index) ),
            Indexes0),
    msort(Indexes0, Indexes).

%% ks_journaled_store_at(+Dir, :Goal)
% Run Goal in a new journaled store at Dir, then save and detach it.
ks_journaled_store_at(Dir, Goal) :-
    make_directory_path(Dir),
    atom_concat(Dir, '/storage.json', Marker),
    ks_journal_marker(Text),
    ks_write_file(Marker, Text),
    kb_attach(Dir),
    once(Goal),
    kb_save,
    kb_detach.

:- begin_tests(kb_storage_migration).

test(migration_copies_entities_relationships_and_audits, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    % An extension field that the current schema no longer models stays in
    % the copied graph without failing validation.
    entity_id_to_uri_atom('REQ-MIGRATE', ReqURI),
    ks_raw_triple(ReqURI, 'kb:legacy_extension', "kept"^^'http://www.w3.org/2001/XMLSchema#string'),
    ks_stderr(kb_migrate_legacy(Source, Target), _),
    assertion(\+ kb:kb_attached(_)),
    atom_concat(Target, '/storage.json', Marker),
    ks_read_file(Marker, MarkerText),
    ks_journal_marker(ExpectedMarker),
    atom_string(ExpectedMarker, ExpectedMarkerText),
    assertion(MarkerText == ExpectedMarkerText),
    atom_concat(Target, '/CURRENT', Head),
    ks_read_file(Head, HeadText),
    current_prolog_flag(pid, Pid),
    format(string(GenerationPrefix), "generation-~w-", [Pid]),
    assertion(sub_string(HeadText, 0, _, _, GenerationPrefix)),
    assertion(sub_string(HeadText, _, _, 0, ":1\n")),
    split_string(HeadText, ":", "\n", [Generation, "1"]),
    sub_string(Generation, _, _, 0, MillisText),
    \+ sub_string(MillisText, _, _, _, "-"),
    number_string(Millis, MillisText),
    get_time(Now),
    assertion(Millis =< floor(Now * 1000)),
    assertion(Millis > floor((Now - 600) * 1000)),
    kb_attach(Target),
    kb_storage_status(Status),
    assertion(Status.mode == journaled),
    assertion(Status.sequence == 1),
    assertion(once(kb_entity('REQ-MIGRATE', req, _))),
    assertion(once(kb_entity('SYM-MIGRATE', symbol, _))),
    assertion(kb_relationship(implements, 'SYM-MIGRATE', 'REQ-MIGRATE')),
    ks_audit_indexes(Indexes),
    kb_detach,
    assertion(Indexes == [1, 2, 3]),
    kb_attach(Source),
    kb_storage_status(SourceStatus),
    assertion(SourceStatus.mode == legacy),
    assertion(once(kb_entity('REQ-MIGRATE', req, _))).

test(migration_into_an_existing_empty_directory, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    make_directory_path(Target),
    ks_stderr(kb_migrate_legacy(Source, Target), _),
    kb_attach(Target),
    assertion(once(kb_entity('REQ-MIGRATE', req, _))).

test(migration_needs_the_attached_legacy_source, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Source),
    atom_concat(Source, '/staged', Target),
    assertion(\+ kb_migrate_legacy(Source, Target)),
    kb_attach(Source),
    atom_concat(Source, '/other', Other),
    assertion(\+ kb_migrate_legacy(Other, Target)),
    kb_detach,
    atom_concat(Source, '/journaled', Journaled),
    ks_journaled_store_at(Journaled, true),
    kb_attach(Journaled),
    assertion(\+ kb_migrate_legacy(Journaled, Target)),
    assertion(\+ exists_directory(Target)).

test(migration_does_not_wait_for_a_held_branch_lock, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    atom_concat(Source, '/kb.lock', Lock),
    ks_with_locked_file(Lock, append,
                        catch(kb_migrate_legacy(Source, Target), Error, true)),
    assertion(ks_caught(Error, error(permission_error(lock, _, _), _))),
    assertion(kb:kb_attached(Source)),
    assertion(\+ exists_directory(Target)),
    ks_open_file_streams(Lock, Streams),
    assertion(Streams == []).

test(migration_lock_is_released_after_the_copy, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    ks_stderr(kb_migrate_legacy(Source, Target), _),
    atom_concat(Source, '/kb.lock', Lock),
    ks_open_file_streams(Lock, Streams),
    assertion(Streams == []).

test(migration_refuses_extra_triples_in_the_staged_store, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Source),
    atom_concat(Source, '/staged', Target),
    ks_journaled_store_at(Target, ks_assert(req, 'REQ-LEFTOVER')),
    kb_attach(Source),
    ks_assert(req, 'REQ-MIGRATE'),
    kb_save,
    ks_migration_error(Source, Target, Error),
    assertion(Error == error(migration_validation(triple_count, 7, 14),
                             kb_migrate_legacy/2)).

test(migration_refuses_extra_audits_in_the_staged_store, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Source),
    atom_concat(Source, '/staged', Target),
    ks_journaled_store_at(Target, kb_retract_entity('REQ-NEVER')),
    kb_attach(Source),
    ks_assert(req, 'REQ-MIGRATE'),
    kb_save,
    ks_migration_error(Source, Target, Error),
    assertion(Error == error(migration_validation(audit_count, 1, 2),
                             kb_migrate_legacy/2)).

test(migration_refuses_entities_that_fail_the_schema, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    entity_id_to_uri_atom('REQ-BROKEN', BrokenURI),
    ks_raw_triple(BrokenURI, 'urn-kibi:type', "req"^^'http://www.w3.org/2001/XMLSchema#string'),
    ks_raw_triple(BrokenURI, 'kb:id', "REQ-BROKEN"^^'http://www.w3.org/2001/XMLSchema#string'),
    ks_migration_error(Source, Target, Error),
    assertion(Error == error(migration_validation(entity_schema,
                                                  [problem('REQ-BROKEN', req)]),
                             kb_migrate_legacy/2)).

test(migration_refuses_dangling_and_invalid_relationships, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    ks_assert(req, 'REQ-OTHER'),
    entity_id_to_uri_atom('REQ-MIGRATE', ReqURI),
    entity_id_to_uri_atom('REQ-OTHER', OtherURI),
    entity_id_to_uri_atom('SYM-MIGRATE', SymURI),
    entity_id_to_uri_atom('GHOST', GhostURI),
    ks_raw_triple(GhostURI, 'urn-kibi:implements', ReqURI),
    ks_raw_triple(SymURI, 'urn-kibi:implements', GhostURI),
    ks_raw_triple(ReqURI, 'urn-kibi:implements', OtherURI),
    kb_save,
    ks_migration_error(Source, Target, Error),
    Error = error(migration_validation(relationships, Problems), Context),
    assertion(Context == kb_migrate_legacy/2),
    msort(Problems, Sorted),
    assertion(Sorted == [problem(implements, 'GHOST', 'REQ-MIGRATE'),
                         problem(implements, 'REQ-MIGRATE', 'REQ-OTHER'),
                         problem(implements, 'SYM-MIGRATE', 'GHOST')]).

test(migration_decodes_values_by_their_schema_kind) :-
    String = 'http://www.w3.org/2001/XMLSchema#string',
    deterministic(kb:normalize_migration_props(fact, [
        id='F-1'^^String,
        title='Title Atom',
        retired_extension=x,
        value_int="12"^^String,
        value_number='1.5',
        predicate_arity=3,
        claim_span_start="not a number",
        claim_span_end=[1],
        polarity=literal(type(String, deny)),
        created_at=12,
        updated_at=at(noon),
        scope=literal(lang(en, "global")),
        value_bool=literal(true),
        tags=[a, "b"],
        closed_world="1",
        unit="ms"
    ], Normalized)),
    assertion(Normalized == [
        id='F-1',
        title="Title Atom",
        value_int=12,
        value_number=1.5,
        predicate_arity=3,
        claim_span_start="not a number",
        claim_span_end=[1],
        polarity=deny,
        created_at="12",
        updated_at="at(noon)",
        scope="global",
        value_bool=true,
        tags=[a, "b"],
        closed_world="1",
        unit="ms"
    ]).

test(export_writes_the_graph_and_a_readable_audit_log, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    kb_attach(Dir),
    ks_assert(req, 'REQ-EXPORT'),
    atom_concat(Dir, '/export', Export),
    ks_stderr(kb_storage_export(Export), _),
    atom_concat(Export, '/kb.rdf', ExportedGraph),
    atom_concat(Export, '/audit.log', ExportedAudit),
    read_file_to_terms(ExportedAudit, Terms, []),
    ks_read_file(ExportedGraph, GraphText),
    ks_stderr(kb_storage_export(Export), _),
    read_file_to_terms(ExportedAudit, TermsAgain, []),
    kb_detach,
    assertion(sub_string(GraphText, _, _, _, "REQ-EXPORT")),
    assertion(sub_string(GraphText, _, _, _, "urn-kibi:")),
    assertion(Terms = [changeset(_^^_, "upsert"^^_, "'REQ-EXPORT'"^^_, Data^^_)]),
    [changeset(_, _, _, Data^^_)] = Terms,
    assertion(sub_string(Data, 0, _, _, "req-[change_kind=created,id='REQ-EXPORT'")),
    assertion(TermsAgain == Terms).

:- end_tests(kb_storage_migration).

entity_id_to_uri_atom(Id, URI) :-
    atom_concat('kb:entity/', Id, URI).

ks_journaled_attached(Dir) :-
    ks_journaled_store(Dir),
    kb_attach(Dir).

ks_head(Dir, Text) :-
    atom_concat(Dir, '/CURRENT', Head),
    (   exists_file(Head)
    ->  ks_read_file(Head, Text)
    ;   Text = none
    ).

ks_set_env(Name, Value) :-
    (   var(Value)
    ->  unsetenv(Name)
    ;   setenv(Name, Value)
    ).

ks_saved_env(Names, Saved) :-
    findall(Name-Value, ( member(Name, Names), (getenv(Name, Value) -> true ; true) ), Saved).

ks_restore_env(Saved) :-
    forall(member(Name-Value, Saved), ks_set_env(Name, Value)).

ks_runtime_env(['KIBI_RUNTIME_NAME', 'KIBI_RUNTIME_VERSION', 'KIBI_PACKAGE_VERSIONS']).

ks_audit_ops(Ops) :-
    findall(Op-Entity, changeset(_, Op, Entity, _), Ops).

:- begin_tests(kb_storage_commits).

test(journaled_commit_classifies_by_its_own_id, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_assert(req, 'REQ-EXISTING'),
    kb_save,
    ks_entity_props('REQ-NEW', "New", Props),
    ks_stderr(deterministic(kb_commit_upsert(req, Props, [], true, Kind)), Text),
    ks_head(Dir, Head),
    assertion(Kind == created),
    ks_stage_lines(Text, Stages),
    assertion(Stages == ["__KIBI_STAGE__:rdf_mutation", "__KIBI_STAGE__:entity_audit",
                         "__KIBI_STAGE__:relationship_audit", "__KIBI_STAGE__:journal_flush"]),
    assertion(Head == "generation-1:2\n"),
    ks_entity_props('REQ-NEW', "Renamed", Props2),
    ks_stderr(kb_commit_upsert(req, Props2, [], false, Kind2), Text2),
    ks_stage_lines(Text2, Stages2),
    assertion(Kind2 == updated),
    assertion(Stages2 == ["__KIBI_STAGE__:rdf_mutation", "__KIBI_STAGE__:contradiction_check",
                          "__KIBI_STAGE__:entity_audit", "__KIBI_STAGE__:relationship_audit",
                          "__KIBI_STAGE__:journal_flush"]).

test(journaled_commit_refuses_an_unknown_skip_flag, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_entity_props('REQ-SKIP', "Skip", Props),
    assertion(\+ kb_commit_upsert(req, Props, [], maybe, _)),
    assertion(\+ once(kb_entity('REQ-SKIP', _, _))),
    ks_head(Dir, Head),
    assertion(Head == none).

test(journaled_commit_audits_every_relationship, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    ks_assert(symbol, 'SYM-A'),
    ks_assert(req, 'REQ-A'),
    ks_assert(req, 'REQ-B'),
    ks_entity_props('SYM-COMMIT', "Symbol", Props),
    ks_stderr(kb_commit_upsert(symbol, Props,
                               [rel(implements, 'SYM-COMMIT', 'REQ-A', [note]),
                                rel(implements, 'SYM-COMMIT', 'REQ-B', [])],
                               true, _), _),
    kb:kb_graph(Graph),
    findall(Entity,
            ( rdf(Audit, 'urn:kibi:audit/operation', "upsert_rel"^^_, Graph),
              rdf(Audit, 'urn:kibi:audit/entity', Entity^^_, Graph) ),
            Entities0),
    msort(Entities0, Entities),
    assertion(Entities == ["'SYM-COMMIT->REQ-A'", "'SYM-COMMIT->REQ-B'"]).

test(failed_journaled_commit_keeps_the_dirty_bit_it_found, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_assert(req, 'REQ-PENDING'),
    assertion(kb:kb_dirty),
    ks_entity_props('SYM-DANGLING', "Symbol", Props),
    catch(ks_stderr(kb_commit_upsert(symbol, Props,
                                     [rel(implements, 'SYM-DANGLING', 'REQ-MISSING', [])],
                                     true, _), _),
          Error, true),
    assertion(ks_caught(Error, error(existence_error(entity, 'REQ-MISSING'), _))),
    assertion(\+ once(kb_entity('SYM-DANGLING', _, _))),
    assertion(kb:kb_dirty),
    kb_save,
    ks_head(Dir, Head),
    assertion(Head == "generation-1:1\n").

test(failed_journaled_mutation_drops_a_dirty_bit_it_set, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    assertion(\+ kb:kb_dirty),
    context_module(Module),
    catch(kb:kb_run_journaled_mutation(Module:(ks_assert(req, 'REQ-ROLLED'), throw(rolled))),
          Caught, true),
    assertion(Caught == rolled),
    assertion(\+ kb:kb_dirty),
    assertion(\+ once(kb_entity('REQ-ROLLED', _, _))),
    kb_save,
    ks_head(Dir, Head),
    assertion(Head == none).

test(failed_journaled_mutation_keeps_an_earlier_dirty_bit, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    ks_assert(req, 'REQ-EARLIER'),
    context_module(Module),
    catch(kb:kb_run_journaled_mutation(Module:(ks_assert(req, 'REQ-ROLLED'), throw(rolled))),
          Caught, true),
    assertion(Caught == rolled),
    assertion(kb:kb_dirty).

test(mark_dirty_records_one_marker, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    kb:kb_mark_dirty,
    kb:kb_mark_dirty,
    aggregate_all(count, kb:kb_dirty, Count),
    assertion(Count == 1).

test(legacy_commit_reports_runtime_and_stages, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    ks_runtime_env(Names),
    ks_saved_env(Names, Saved),
    ks_entity_props('REQ-LEGACY-COMMIT', "Legacy", Props),
    setup_call_cleanup(
        ( setenv('KIBI_RUNTIME_NAME', 'kibi-test'),
          setenv('KIBI_RUNTIME_VERSION', '9.9.9'),
          unsetenv('KIBI_PACKAGE_VERSIONS') ),
        ks_stderr(deterministic(kb_commit_upsert(req, Props, [], true, Kind)), Text),
        ks_restore_env(Saved)),
    assertion(Kind == created),
    current_prolog_flag(pid, Pid),
    format(string(Runtime),
           "__KIBI_RUNTIME__:pid=~w;audit=~w/audit.log;runtime=kibi-test@9.9.9;packages=unknown",
           [Pid, Dir]),
    ks_stage_lines(Text, Stages),
    assertion(Stages == ["__KIBI_STAGE__:runtime", Runtime, "__KIBI_STAGE__:lock",
                         "__KIBI_STAGE__:rdf_mutation", "__KIBI_STAGE__:entity_audit",
                         "__KIBI_STAGE__:relationship_audit",
                         "__KIBI_STAGE__:snapshot_save", "__KIBI_STAGE__:audit_sync",
                         "__KIBI_STAGE__:snapshot_save"]),
    atom_concat(Dir, '/audit.log', AuditLog),
    ks_open_file_streams(AuditLog, Streams),
    assertion(Streams == []).

test(legacy_commit_refuses_an_unknown_skip_flag, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-SKIP', "Skip", Props),
    assertion(\+ kb_commit_upsert(req, Props, [], maybe, _)),
    assertion(\+ once(kb_entity('REQ-SKIP', _, _))).

test(legacy_commit_refuses_a_locked_audit_log, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    ks_assert(req, 'REQ-FIRST'),
    atom_concat(Dir, '/audit.log', AuditLog),
    assertion(exists_file(AuditLog)),
    ks_entity_props('REQ-BLOCKED', "Blocked", Props),
    ks_with_locked_file(AuditLog, append,
                        catch(ks_stderr(kb_commit_upsert(req, Props, [], true, _), _),
                              Error, true)),
    assertion(ks_caught(Error, error(permission_error(lock, audit_log, AuditLog),
                            context(kb_commit_upsert/5, _)))),
    assertion(\+ once(kb_entity('REQ-BLOCKED', _, _))).

test(legacy_commit_without_an_audit_log_yet, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    atom_concat(Dir, '/audit.log', AuditLog),
    assertion(\+ exists_file(AuditLog)),
    ks_entity_props('REQ-FIRST-COMMIT', "First", Props),
    ks_stderr(kb_commit_upsert(req, Props, [], true, Kind), _),
    assertion(Kind == created).

test(change_kind_has_one_answer, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-KIND'),
    findall(Kind, kb:upsert_change_kind('REQ-KIND', Kind), Kinds),
    assertion(Kinds == [updated]),
    findall(Kind, kb:upsert_change_kind('REQ-NONE', Kind), NewKinds),
    assertion(NewKinds == [created]).

test(contradiction_check_runs_once_for_requirements_only, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-CHECKED'),
    ks_stderr(deterministic(kb:kb_maybe_check_req_contradiction(req, 'REQ-CHECKED', false)), Text),
    assertion(Text == "__KIBI_STAGE__:contradiction_check\n"),
    ks_stderr(kb:kb_maybe_check_req_contradiction(req, 'REQ-CHECKED', true), Skipped),
    assertion(Skipped == ""),
    ks_stderr(kb:kb_maybe_check_req_contradiction(symbol, 'REQ-CHECKED', false), Other),
    assertion(Other == "").

test(journaled_batch_commits_every_entry_in_one_flush, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_assert(req, 'REQ-BATCH-OLD'),
    kb_save,
    ks_entity_props('REQ-BATCH-OLD', "Updated", OldProps),
    ks_entity_props('REQ-BATCH-NEW', "Created", NewProps),
    ks_stderr(deterministic(kb_commit_upsert_batch([
        upsert(req, NewProps, [], true),
        upsert(req, OldProps, [], false)
    ], Kinds)), Text),
    ks_head(Dir, Head),
    ks_stage_lines(Text, Stages),
    kb:kb_graph(Graph),
    aggregate_all(count, rdf(_, 'urn:kibi:audit/operation', "upsert"^^_, Graph), Upserts),
    assertion(Kinds == [created, updated]),
    assertion(Stages == ["__KIBI_STAGE__:rdf_mutation", "__KIBI_STAGE__:contradiction_check",
                         "__KIBI_STAGE__:journal_flush"]),
    assertion(Head == "generation-1:2\n"),
    assertion(Upserts == 3),
    assertion(once(kb_entity('REQ-BATCH-NEW', req, _))).

test(failed_journaled_batch_writes_nothing, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_entity_props('REQ-BATCH-1', "First", Props1),
    ks_entity_props('SYM-BATCH-2', "Second", Props2),
    catch(ks_stderr(kb_commit_upsert_batch([
        upsert(req, Props1, [], true),
        upsert(symbol, Props2, [rel(implements, 'SYM-BATCH-2', 'REQ-GONE', [])], true)
    ], _), _), Error, true),
    assertion(ks_caught(Error, error(existence_error(entity, 'REQ-GONE'), _))),
    assertion(\+ once(kb_entity('REQ-BATCH-1', _, _))),
    assertion(\+ kb:kb_dirty),
    ks_head(Dir, Head),
    assertion(Head == none).

test(legacy_batch_commits_and_saves_once, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    ks_assert(req, 'REQ-LBATCH-OLD'),
    ks_entity_props('REQ-LBATCH-OLD', "Updated", OldProps),
    ks_entity_props('REQ-LBATCH-NEW', "Created", NewProps),
    ks_stderr(deterministic(kb_commit_upsert_batch([
        upsert(req, NewProps, [], true),
        upsert(req, OldProps, [], true)
    ], Kinds)), Text),
    ks_stage_lines(Text, Stages),
    assertion(Kinds == [created, updated]),
    Stages = [Runtime, Runtime2, Lock|Rest],
    assertion(Runtime == "__KIBI_STAGE__:runtime"),
    assertion(sub_string(Runtime2, 0, _, _, "__KIBI_RUNTIME__:pid=")),
    assertion(Lock == "__KIBI_STAGE__:lock"),
    assertion(Rest == ["__KIBI_STAGE__:rdf_mutation",
                       "__KIBI_STAGE__:snapshot_save", "__KIBI_STAGE__:audit_sync",
                       "__KIBI_STAGE__:snapshot_save"]),
    ks_audit_ops(Ops),
    assertion(Ops == ['upsert'-'REQ-LBATCH-OLD', upsert-'REQ-LBATCH-NEW', upsert-'REQ-LBATCH-OLD']),
    kb_detach,
    kb_attach(Dir),
    assertion(once(kb_entity('REQ-LBATCH-NEW', req, _))).

test(legacy_batch_refuses_a_stale_snapshot, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    ks_assert(req, 'REQ-LBATCH-STALE'),
    kb_save,
    atom_concat(Dir, '/kb.rdf', DataFile),
    setup_call_cleanup(open(DataFile, append, Out), nl(Out), close(Out)),
    ks_entity_props('REQ-LBATCH-LATE', "Late", Props),
    catch(ks_stderr(kb_commit_upsert_batch([upsert(req, Props, [], true)], _), _),
          Error, true),
    assertion(ks_caught(Error, error(permission_error(save, kb, stale_snapshot), _))),
    assertion(\+ once(kb_entity('REQ-LBATCH-LATE', _, _))).

test(retracting_entity_relationships_keeps_properties_and_incoming_edges, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    forall(member(Mode, [legacy, journaled]),
           ks_retract_relationships_in(Mode)).

test(retracting_all_relationships_keeps_entities, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    forall(member(Mode, [legacy, journaled]),
           ks_retract_all_in(Mode)).

test(retracting_one_relationship_keeps_every_other_edge, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    forall(member(Mode, [legacy, journaled]),
           ks_retract_one_in(Mode)).

:- end_tests(kb_storage_commits).

ks_store_in(legacy, Dir) :-
    test_kb_dir(Base),
    atom_concat(Base, '/legacy', Dir),
    kb_attach(Dir).
ks_store_in(journaled, Dir) :-
    test_kb_dir(Base),
    atom_concat(Base, '/journaled', Dir),
    make_directory_path(Dir),
    atom_concat(Dir, '/storage.json', Marker),
    ks_journal_marker(Text),
    ks_write_file(Marker, Text),
    kb_attach(Dir).

ks_edge_fixture :-
    ks_assert(req, 'REQ-EDGE-A'),
    ks_assert(req, 'REQ-EDGE-B'),
    ks_assert(symbol, 'SYM-EDGE'),
    kb_assert_relationship(depends_on, 'REQ-EDGE-A', 'REQ-EDGE-B', []),
    kb_assert_relationship(implements, 'SYM-EDGE', 'REQ-EDGE-A', []).

ks_edges(Edges) :-
    findall(T-F-O, ( kibi_relationships:relationship_type(T), kb_relationship(T, F, O) ), Edges0),
    msort(Edges0, Edges).

ks_retract_relationships_in(Mode) :-
    ks_store_in(Mode, _),
    ks_edge_fixture,
    ks_saved_clean(Mode),
    ks_foreign_edge(Foreign),
    kb_retract_entity_relationships('REQ-EDGE-A'),
    ks_foreign_edge_kept(Foreign, Kept),
    ks_edges(Edges),
    once(kb_entity('REQ-EDGE-A', req, Props)),
    ( Mode == journaled -> Dirty = true ; Dirty = false ),
    ( kb:kb_dirty -> ActualDirty = true ; ActualDirty = false ),
    kb_detach,
    assertion(Edges == [implements-'SYM-EDGE'-'REQ-EDGE-A']),
    assertion(memberchk(title=_, Props)),
    assertion(ActualDirty == Dirty),
    assertion(Kept == true).

ks_retract_all_in(Mode) :-
    ks_store_in(Mode, _),
    ks_edge_fixture,
    ks_saved_clean(Mode),
    ks_foreign_edge(Foreign),
    kb_retract_all_relationships,
    ks_foreign_edge_kept(Foreign, Kept),
    ks_edges(Edges),
    kb_entity_ids(Ids),
    kb:kb_graph(Graph),
    aggregate_all(count, rdf(_, 'urn:kibi:audit/operation', _, Graph), Audits),
    ( Mode == journaled -> Dirty = true ; Dirty = false ),
    ( kb:kb_dirty -> ActualDirty = true ; ActualDirty = false ),
    kb_detach,
    assertion(Edges == []),
    assertion(Ids == ['REQ-EDGE-A', 'REQ-EDGE-B', 'SYM-EDGE']),
    assertion(ActualDirty == Dirty),
    assertion(Kept == true),
    ( Mode == journaled -> assertion(Audits == 5) ; assertion(Audits == 0) ).

%% ks_saved_clean(+Mode)
% Save a journaled store so that its dirty mark is clear before the next write.
ks_saved_clean(legacy).
ks_saved_clean(journaled) :-
    ks_stderr(kb_save, _),
    assertion(\+ kb:kb_dirty).

%% ks_foreign_edge(-Edge)
% An A->B relates_to triple held in a graph other than the KB graph.
ks_foreign_edge(rdf(From, Rel, To, 'urn:kibi:test:foreign')) :-
    kb:entity_id_to_uri('REQ-EDGE-A', From),
    kb:entity_id_to_uri('REQ-EDGE-B', To),
    kb:kb_uri(Base),
    atom_concat(Base, relates_to, Rel),
    rdf_assert(From, Rel, To, 'urn:kibi:test:foreign').

%% ks_foreign_edge_kept(+Edge, -Kept)
% Kept is true when the foreign triple survived; the foreign graph is dropped.
ks_foreign_edge_kept(rdf(From, Rel, To, Graph), Kept) :-
    (   rdf(From, Rel, To, Graph) -> Kept = true ; Kept = false ),
    rdf_unload_graph(Graph).

ks_retract_one_in(Mode) :-
    ks_store_in(Mode, _),
    forall(member(Id, ['REQ-EDGE-A', 'REQ-EDGE-B', 'REQ-EDGE-C']), ks_assert(req, Id)),
    kb_assert_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-B', []),
    kb_assert_relationship(depends_on, 'REQ-EDGE-A', 'REQ-EDGE-B', []),
    kb_assert_relationship(relates_to, 'REQ-EDGE-C', 'REQ-EDGE-B', []),
    kb_assert_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-C', []),
    ks_saved_clean(Mode),
    ks_foreign_edge(Foreign),
    kb_retract_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-B'),
    ks_foreign_edge_kept(Foreign, Kept),
    ks_edges(Edges),
    kb:kb_graph(Graph),
    findall(Entity,
            ( rdf(Audit, 'urn:kibi:audit/operation', "delete_rel"^^_, Graph),
              rdf(Audit, 'urn:kibi:audit/entity', Entity^^_, Graph) ),
            Deletes),
    ( kb:kb_dirty -> ActualDirty = true ; ActualDirty = false ),
    kb_detach,
    assertion(Kept == true),
    assertion(Edges == [depends_on-'REQ-EDGE-A'-'REQ-EDGE-B',
                        relates_to-'REQ-EDGE-A'-'REQ-EDGE-C',
                        relates_to-'REQ-EDGE-C'-'REQ-EDGE-B']),
    (   Mode == journaled
    ->  assertion(Deletes == ["'REQ-EDGE-A->REQ-EDGE-B'"]),
        assertion(ActualDirty == true)
    ;   assertion(Deletes == []),
        assertion(ActualDirty == false)
    ).

ks_fact(Id, Extra) :-
    ks_entity_props(Id, "Fact", Base),
    append(Base, Extra, Props),
    kb_assert_entity(fact, Props).

ks_legacy_file(Dir, Name, Clauses) :-
    atom_concat(Dir, '/', Prefix),
    atom_concat(Prefix, Name, File),
    setup_call_cleanup(open(File, write, Out, [encoding(utf8)]),
                       forall(member(Clause, Clauses),
                              format(Out, '~q.~n', [Clause])),
                       close(Out)).

ks_attach_with_legacy(Clauses) :-
    test_kb_dir(Dir),
    make_directory_path(Dir),
    ks_legacy_file(Dir, 'legacy.pl', Clauses),
    kb_attach(Dir).

ks_rows_ids(Rows, Ids) :-
    findall(Id, member([Id|_], Rows), Ids).

ks_verification_req(Req, Facts) :-
    ks_assert(req, Req),
    format(string(Subject), "requirement.~w.verification", [Req]),
    atom_concat(Req, '-SUBJECT', SubjectFact),
    ks_fact(SubjectFact, [fact_kind=subject, subject_key=Subject]),
    kb_assert_relationship(constrains, Req, SubjectFact, []),
    forall(member(Suffix-Extra, Facts),
           ( atom_concat(Req, Suffix, FactId),
             ks_fact(FactId, [fact_kind=property_value, subject_key=Subject,
                              value_type=string|Extra]),
             kb_assert_relationship(requires_property, Req, FactId, []) )).

:- begin_tests(kb_storage_queries).

test(index_verification_key_names_the_generation_and_legacy_count, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    kb:index_verification_key(3, Detached),
    rdf_generation(DetachedGeneration),
    assertion(Detached == key(DetachedGeneration, 0, 3)),
    ks_attach_with_legacy([entity(req, 'REQ-LEGACY-KEY', "Legacy", [title("Legacy")])]),
    kb:index_verification_key(7, Attached),
    rdf_generation(Generation),
    assertion(Attached == key(Generation, 1, 7)),
    kb_entity_ids(_),
    kb:kb_index_verified_key(Verified),
    assertion(ground(Verified)).

test(rebuild_needs_an_attached_store, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    assertion(\+ kb_rebuild_indexes),
    assertion(\+ kb:kb_index_entity_count(_)).

test(entities_by_tag_and_indexed_sources, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_indexed_sources(None),
    assertion(None == []),
    ks_entity_props('REQ-TAG-1', "Tagged", Props1),
    kb_assert_entity(req, [tags=[alpha, "Beta"]|Props1]),
    ks_entity_props('REQ-TAG-2', "Tagged", Props2),
    kb_assert_entity(req, [tags=[alpha]|Props2]),
    kb_entities_by_tag(alpha, Alpha),
    kb_entities_by_tag("Beta", Beta),
    kb_entities_by_tag(gamma, Gamma),
    kb_indexed_sources(Sources),
    assertion(Alpha == ['REQ-TAG-1', 'REQ-TAG-2']),
    assertion(Beta == ['REQ-TAG-1']),
    assertion(Gamma == []),
    assertion(Sources == ['test://kb.plt']).

test(proof_contract_pages_count_only_contracted_tests, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(test, 'TEST-A-PLAIN'),
    ks_entity_props('TEST-B-CONTRACT', "Contract", Props),
    kb_assert_entity(test, [proof_contract="{\"v\":1}"|Props]),
    entity_id_to_uri_atom('REQ-A-CONTRACT', ReqURI),
    ks_raw_triple(ReqURI, 'urn-kibi:type', "req"^^'http://www.w3.org/2001/XMLSchema#string'),
    ks_raw_triple(ReqURI, 'kb:proof_contract', "{}"^^'http://www.w3.org/2001/XMLSchema#string'),
    kb_query_proof_contracts(none, 1, 0, Rows),
    assertion(Rows = [['TEST-B-CONTRACT', test, _]]),
    Rows = [[_, _, Projected]],
    assertion(\+ memberchk(proof_bindings=_, Projected)),
    assertion(Projected == [id='TEST-B-CONTRACT', proof_contract="{\"v\":1}",
                            source="test://kb.plt"^^'http://www.w3.org/2001/XMLSchema#string']),
    kb_query_proof_contracts(some('TEST-B-CONTRACT'), 5, 0, Some),
    ks_rows_ids(Some, SomeIds),
    assertion(SomeIds == ['TEST-B-CONTRACT']),
    kb_query_proof_contracts(some('TEST-A-PLAIN'), 5, 0, Plain),
    assertion(Plain == []).

test(proof_contract_pages_include_legacy_tests, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_attach_with_legacy([
        entity(test, 'TEST-LEGACY-BARE', "Bare", [proof_contract="{}"]),
        entity(test, 'TEST-LEGACY-FULL', "Full",
               [proof_contract="{}", proof_bindings="[]", source="tests/full.md"]),
        entity(test, 'TEST-LEGACY-NONE', "None", [title("None")])
    ]),
    ks_assert(test, 'TEST-RDF-PLAIN'),
    kb_query_proof_contracts(none, 10, 0, Rows),
    assertion(Rows == [['TEST-LEGACY-BARE', test, [id='TEST-LEGACY-BARE', proof_contract="{}"]],
                       ['TEST-LEGACY-FULL', test, [id='TEST-LEGACY-FULL', proof_contract="{}",
                                                   proof_bindings="[]", source="tests/full.md"]]]),
    kb_query_proof_contracts(some(_), 10, 0, Unbound),
    assertion(Unbound == []).

test(entity_pages_past_the_end_are_empty, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-PAGE-1'),
    ks_assert(req, 'REQ-PAGE-2'),
    deterministic(kb_query_entities(req, none, [], none, 1, 0, First, Count)),
    ks_rows_ids(First, FirstIds),
    assertion(FirstIds == ['REQ-PAGE-1']),
    assertion(Count == 2),
    kb_query_entities(req, none, [], none, 5, 7, Past, PastCount),
    assertion(Past == []),
    assertion(PastCount == 2).

test(search_candidates_project_every_ranking_field, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    Keys = [id, title, status, priority, severity, owner, tags, source, sourceFile,
            sourceLine, sourceColumn, sourceEndLine, sourceEndColumn, source_line,
            source_end_line, updated_at, created_at, semantic_text, text_ref, body,
            content, markdownBody, markdown_body],
    findall(Key=v, (member(Key, Keys), Key \== id), Props0),
    append(Props0, [proof_receipts=v, rule_ir=v], Props),
    ks_attach_with_legacy([entity(symbol, 'SYM-ALL-FIELDS', "All", Props)]),
    kb_list_search_candidates(symbol, 5, 0, Rows, Count),
    assertion(Count == 1),
    Rows = [['SYM-ALL-FIELDS', symbol, Projected]],
    findall(Key, member(Key=_, Projected), ProjectedKeys),
    msort(ProjectedKeys, SortedKeys),
    msort([id|Keys], Expected0),
    exclude(==(id), Expected0, Expected1),
    msort(Expected1, Expected),
    assertion(SortedKeys == Expected).

test(symbol_roles_cannot_mix_test_and_production_edges, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-ROLE'),
    ks_assert(test, 'TEST-ROLE'),
    ks_assert(symbol, 'SYM-TEST-ROLE'),
    ks_assert(symbol, 'SYM-COVERED'),
    ks_assert(symbol, 'SYM-OWNER'),
    kb_assert_relationship(executable_for, 'SYM-TEST-ROLE', 'TEST-ROLE', []),
    catch(kb_assert_relationship(implements, 'SYM-TEST-ROLE', 'REQ-ROLE', []), Implements, true),
    catch(kb_assert_relationship(covered_by, 'SYM-TEST-ROLE', 'TEST-ROLE', []), Covered, true),
    kb_assert_relationship(covered_by, 'SYM-COVERED', 'TEST-ROLE', []),
    catch(kb_assert_relationship(executable_for, 'SYM-COVERED', 'TEST-ROLE', []), Executable, true),
    kb_assert_relationship(implements, 'SYM-OWNER', 'REQ-ROLE', []),
    catch(kb_assert_relationship(executable_for, 'SYM-OWNER', 'TEST-ROLE', []), Owner, true),
    Message = 'symbol SYM-TEST-ROLE cannot mix executable_for with production ownership/coverage relationships',
    assertion(Implements == error(validation_error(Message), Message)),
    assertion(Covered == error(validation_error(Message), Message)),
    assertion(ks_caught(Executable, error(validation_error(_), _))),
    assertion(ks_caught(Owner, error(validation_error(_), _))),
    assertion(\+ kb_relationship(implements, 'SYM-TEST-ROLE', _)),
    assertion(\+ kb_relationship(executable_for, 'SYM-COVERED', _)),
    assertion(\+ mixed_role_symbol('SYM-TEST-ROLE')),
    assertion(\+ mixed_role_symbol('SYM-OWNER')).

test(typed_literals_keep_their_datatypes, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_fact('FACT-NUMBER', [fact_kind=property_value, subject_key="s", property_key="p",
                            operator=eq, value_type=number, value_number=3]),
    ks_fact('FACT-BOOL', [fact_kind=property_value, subject_key="s", property_key="p",
                          operator=eq, value_type=bool, value_bool=true]),
    ks_entity_props('REQ-INVENTORY', "Inventory", ReqProps),
    kb_assert_entity(req, [proof_exempt=true, semantic_inventory="[{\"a\":1}]"|ReqProps]),
    kb_entity('FACT-NUMBER', fact, NumberProps),
    kb_entity('FACT-BOOL', fact, BoolProps),
    kb_entity('REQ-INVENTORY', req, InventoryProps),
    memberchk(value_number=_^^NumberType, NumberProps),
    memberchk(value_bool=Bool, BoolProps),
    memberchk(proof_exempt=Exempt, InventoryProps),
    findall(V, member(semantic_inventory=V, InventoryProps), Inventories),
    assertion(NumberType == 'http://www.w3.org/2001/XMLSchema#decimal'),
    assertion(Bool == true^^'http://www.w3.org/2001/XMLSchema#boolean'),
    assertion(Exempt == "true"^^'http://www.w3.org/2001/XMLSchema#string'),
    assertion(Inventories == ["[{\"a\":1}]"]).

test(structured_literals_unwrap_every_form) :-
    kb:structured_literal_value("a"^^t, A),
    kb:structured_literal_value(literal(type(t, b)), B),
    kb:structured_literal_value(literal(lang(en, c)), C),
    kb:structured_literal_value(literal(d), D),
    kb:structured_literal_value(e, E),
    findall(X, kb:structured_literal_value(literal(lang(en, f)), X), Fs),
    assertion([A, B, C, D, E] == ["a", b, c, d, e]),
    assertion(Fs == [f]).

test(scenarios_are_verified_through_either_edge, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(scenario, 'SCN-VALIDATED'),
    ks_assert(scenario, 'SCN-VERIFIED'),
    ks_assert(test, 'TEST-ONE'),
    ks_assert(test, 'TEST-TWO'),
    kb_assert_relationship(validates, 'TEST-ONE', 'SCN-VALIDATED', []),
    kb_assert_relationship(validates, 'TEST-TWO', 'SCN-VALIDATED', []),
    kb_assert_relationship(verified_by, 'SCN-VERIFIED', 'TEST-TWO', []),
    findall(T, scenario_verified_by_test('SCN-VALIDATED', T), Validated),
    findall(T, scenario_verified_by_test('SCN-VERIFIED', T), Verified),
    assertion(Validated == ['TEST-ONE', 'TEST-TWO']),
    assertion(Verified == ['TEST-TWO']).

test(requirement_test_semantics_follow_the_verification_facts, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_verification_req('REQ-SEM', [
        '-SCOPE'-[property_key="verification_scope", operator=eq, value_string="end_to_end", polarity=require],
        '-PERSPECTIVE'-[property_key="verification_perspective", operator=eq, value_string="consumer", polarity=require],
        '-NEQ'-[property_key="verification_scope", operator=neq, value_string="unit", polarity=require],
        '-FORBID'-[property_key="verification_scope", operator=eq, value_string="integration", polarity=forbid],
        '-OTHER'-[property_key="other_key", operator=eq, value_string="x", polarity=require]
    ]),
    ks_entity_props('TEST-SEM-OK', "Ok", OkProps),
    kb_assert_entity(test, [verification_scope=end_to_end, verification_perspective=consumer|OkProps]),
    ks_entity_props('TEST-SEM-SCOPE', "Scope only", ScopeProps),
    kb_assert_entity(test, [verification_scope=end_to_end|ScopeProps]),
    ks_entity_props('TEST-SEM-UNIT', "Unit", UnitProps),
    kb_assert_entity(test, [verification_scope=unit, verification_perspective=consumer|UnitProps]),
    ks_assert(req, 'REQ-PLAIN'),
    assertion(test_satisfies_requirement_semantics('TEST-SEM-OK', 'REQ-SEM')),
    assertion(\+ test_satisfies_requirement_semantics('TEST-SEM-SCOPE', 'REQ-SEM')),
    assertion(\+ test_satisfies_requirement_semantics('TEST-SEM-UNIT', 'REQ-SEM')),
    assertion(\+ test_satisfies_requirement_semantics('TEST-MISSING', 'REQ-SEM')),
    assertion(test_satisfies_requirement_semantics('TEST-MISSING', 'REQ-PLAIN')),
    findall(K-E, kb:required_test_semantic('REQ-SEM', K, E), Pairs0),
    msort(Pairs0, Pairs),
    assertion(Pairs == [verification_perspective-consumer, verification_scope-end_to_end]).

:- end_tests(kb_storage_queries).

:- begin_tests(kb_storage_inference).

test(impact_spreads_through_edges_in_both_directions, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-IMPACT-A'),
    ks_assert(req, 'REQ-IMPACT-B'),
    ks_assert(req, 'REQ-IMPACT-C'),
    ks_assert(req, 'REQ-IMPACT-ALONE'),
    ks_assert(symbol, 'SYM-IMPACT'),
    kb_assert_relationship(depends_on, 'REQ-IMPACT-A', 'REQ-IMPACT-B', []),
    kb_assert_relationship(depends_on, 'REQ-IMPACT-B', 'REQ-IMPACT-C', []),
    kb_assert_relationship(implements, 'SYM-IMPACT', 'REQ-IMPACT-A', []),
    findall(E, impacted_by_change(E, 'REQ-IMPACT-A'), Impacted0),
    sort(Impacted0, Impacted),
    assertion(Impacted == ['REQ-IMPACT-A', 'REQ-IMPACT-B', 'REQ-IMPACT-C', 'SYM-IMPACT']),
    findall(E, impacted_by_change(E, 'REQ-IMPACT-ALONE'), Alone),
    assertion(Alone == ['REQ-IMPACT-ALONE']).

test(a_test_on_any_path_counts, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(R, ['REQ-T1', 'REQ-T2', 'REQ-T3', 'REQ-T4', 'REQ-T5']), ks_assert(req, R)),
    forall(member(S, ['SCN-T3', 'SCN-T4', 'SCN-T5']), ks_assert(scenario, S)),
    ks_assert(test, 'TEST-T'),
    kb_assert_relationship(validates, 'TEST-T', 'REQ-T1', []),
    kb_assert_relationship(verified_by, 'REQ-T2', 'TEST-T', []),
    kb_assert_relationship(specified_by, 'REQ-T3', 'SCN-T3', []),
    kb_assert_relationship(validates, 'TEST-T', 'SCN-T3', []),
    kb_assert_relationship(specified_by, 'REQ-T4', 'SCN-T4', []),
    kb_assert_relationship(verified_by, 'SCN-T4', 'TEST-T', []),
    kb_assert_relationship(specified_by, 'REQ-T5', 'SCN-T5', []),
    forall(member(R, ['REQ-T1', 'REQ-T2', 'REQ-T3', 'REQ-T4']),
           assertion(deterministic(kb:has_test(R)))),
    assertion(\+ kb:has_test('REQ-T5')).

test(superseded_requirements_are_not_current, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-OLD-CURRENT'),
    ks_assert(req, 'REQ-NEW-CURRENT'),
    kb_assert_relationship(supersedes, 'REQ-NEW-CURRENT', 'REQ-OLD-CURRENT', []),
    assertion(kb:current_req('REQ-NEW-CURRENT')),
    assertion(\+ kb:current_req('REQ-OLD-CURRENT')).

:- end_tests(kb_storage_inference).

ks_must_req(Id) :-
    ks_entity_props(Id, "Must requirement", Base),
    append(Base, [priority=must], Props),
    kb_assert_entity(req, Props).

ks_index_count(Count) :-
    kb:kb_index_entity_count(Count).

:- begin_tests(kb_storage_values).

test(incremental_index_updates_keep_the_entity_count, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-INDEX-KEPT'),
    kb:kb_ensure_indexes,
    ks_index_count(Before),
    ks_assert(req, 'REQ-INDEX-NEW'),
    ks_index_count(Added),
    assertion(Added =:= Before + 1),
    ks_assert(req, 'REQ-INDEX-NEW'),
    ks_index_count(Replaced),
    assertion(Replaced =:= Before + 1),
    kb_retract_entity('REQ-INDEX-NEW'),
    ks_index_count(Removed),
    assertion(Removed =:= Before),
    kb_retract_entity('REQ-INDEX-NEW'),
    ks_index_count(Again),
    assertion(Again =:= Before),
    assertion(\+ kb:kb_index_entity('REQ-INDEX-NEW', _)),
    assertion(kb:kb_index_entity('REQ-INDEX-KEPT', req)).

test(boolean_fields_type_only_boolean_values) :-
    Boolean = 'http://www.w3.org/2001/XMLSchema#boolean',
    String = 'http://www.w3.org/2001/XMLSchema#string',
    kb:value_to_literal(value_bool, true, True),
    assertion(True == true^^Boolean),
    kb:value_to_literal(closed_world, true, ClosedTrue),
    assertion(ClosedTrue == true^^Boolean),
    kb:value_to_literal(value_bool, false, False),
    assertion(False == false^^Boolean),
    kb:value_to_literal(value_bool, maybe, Maybe),
    assertion(Maybe == maybe^^String),
    kb:value_to_literal(closed_world, false, Closed),
    assertion(Closed == false^^Boolean),
    kb:value_to_literal(closed_world, maybe, Open),
    assertion(Open == maybe^^String).

test(structured_fields_decode_once) :-
    String = 'http://www.w3.org/2001/XMLSchema#string',
    forall(member(Key, [semantic_inventory, pair_reviews, proof_receipts, proof_contract, proof_bindings, rule_ir, argument_constants, argument_aliases, origin]),
           ( deterministic(kb:literal_to_value(Key, "[1]"^^String, Value)),
             assertion(Value == "[1]") )),
    % Schema list properties parse bracketed text into Prolog lists.
    deterministic(kb:list_property_key(tags)),
    \+ kb:list_property_key(title),
    deterministic(kb:literal_to_value(tags, "[1]"^^String, Parsed)),
    assertion(Parsed == [1]),
    kb:literal_to_value(tags, '[2]'^^String, FromAtom),
    assertion(FromAtom == [2]),
    kb:literal_to_value(tags, literal(type(String, "[1]")), ParsedLegacy),
    assertion(ParsedLegacy == [1]),
    % Scalar string properties never parse bracketed text into Prolog lists.
    forall(member(ScalarKey, [title, value_string]),
           ( deterministic(kb:literal_to_value(ScalarKey, "[1, 2]"^^String, ScalarTyped)),
             assertion(ScalarTyped == "[1, 2]"^^String),
             kb:literal_to_value(ScalarKey, literal(type(String, "[1, 2]")), ScalarPlain),
             assertion(ScalarPlain == "[1, 2]") )),
    % Only text that starts with the bracket is read as a list.
    forall(member(Spaced, [' [3]', " [3]"]),
           ( kb:literal_to_value(tags, Spaced^^String, Kept),
             assertion(Kept == Spaced^^String),
             kb:literal_to_value(tags, literal(type(String, Spaced)), KeptText),
             assertion(KeptText == Spaced) )),
    % Neither is a term that is not text.
    kb:literal_to_value(tags, f([1])^^String, Typed),
    assertion(Typed == f([1])^^String),
    kb:literal_to_value(tags, literal(type(String, f([1]))), Plain),
    assertion(Plain == f([1])).

test(structured_literal_values_unwrap_once) :-
    forall(member(Literal-Expected,
                  [ v^^t-v,
                    literal(type(t, v))-v,
                    literal(lang(en, v))-v,
                    literal(v)-v,
                    v-v ]),
           ( deterministic(kb:structured_literal_value(Literal, Value)),
             assertion(Value == Expected) )).

test(term_atom_lists_accept_wrapped_lists) :-
    kb:normalize_term_atom_list([a, "b"]^^t, Wrapped),
    assertion(Wrapped == [a, b]),
    kb:normalize_term_atom_list([c], Plain),
    assertion(Plain == [c]),
    assertion(\+ kb:normalize_term_atom_list(abc^^t, _)),
    assertion(\+ kb:normalize_term_atom_list([a|_], _)).

test(unspecified_units_and_scopes_match_anything) :-
    assertion(kb:unit_compatible('', ms)),
    assertion(kb:unit_compatible(ms, '')),
    assertion(kb:unit_compatible(ms, ms)),
    assertion(\+ kb:unit_compatible(ms, s)),
    assertion(kb:scope_intersects('', eu)),
    assertion(kb:scope_intersects(eu, '')),
    assertion(kb:scope_intersects(eu, eu)),
    assertion(\+ kb:scope_intersects(eu, us)).

test(refreshing_an_absent_entity_keeps_the_count, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-INDEX-PRESENT'),
    kb:kb_ensure_indexes,
    ks_index_count(Before),
    kb:kb_refresh_entity_index('REQ-INDEX-ABSENT'),
    ks_index_count(After),
    assertion(After == Before),
    assertion(\+ kb:kb_index_entity('REQ-INDEX-ABSENT', _)),
    % An indexed entity whose triples are gone drops out of the count.
    kb:kb_graph(Graph),
    rdf_retractall('kb:entity/REQ-INDEX-PRESENT', _, _, Graph),
    kb:kb_refresh_entity_index('REQ-INDEX-PRESENT'),
    ks_index_count(Dropped),
    assertion(Dropped =:= Before - 1),
    assertion(\+ kb:kb_index_entity('REQ-INDEX-PRESENT', _)).

test(legacy_entity_audit_needs_a_known_change_kind, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assertion(\+ kb_log_entity_upsert(renamed, req, [id='REQ-AUDIT-KIND'])),
    ks_audit_ops(None),
    assertion(\+ memberchk(_-'REQ-AUDIT-KIND', None)),
    kb_log_entity_upsert(updated, req, [id='REQ-AUDIT-KIND']),
    ks_audit_ops(Ops),
    assertion(memberchk(upsert-'REQ-AUDIT-KIND', Ops)).

test(unaudited_relationship_needs_its_source, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-REL-TARGET'),
    catch(kb_assert_relationship_no_audit(depends_on, 'REQ-REL-MISSING', 'REQ-REL-TARGET', []), Error, true),
    assertion(Error == error(existence_error(entity, 'REQ-REL-MISSING'),
                             context(kb_assert_relationship, 'Source entity does not exist'))).

test(journaled_relationship_audit_has_one_answer, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    assertion(deterministic(kb_log_relationship_upsert(depends_on, 'REQ-A', 'REQ-B', []))).

test(coverage_gaps_name_only_the_missing_side, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_must_req('REQ-GAP-SCN'),
    ks_must_req('REQ-GAP-TEST'),
    ks_must_req('REQ-GAP-BOTH'),
    ks_must_req('REQ-GAP-NONE'),
    ks_assert(req, 'REQ-GAP-UNRANKED'),
    ks_assert(req, 'REQ-GAP-UNRANKED-TESTED'),
    ks_assert(req, 'REQ-GAP-UNRANKED-SPECIFIED'),
    ks_entity_props('REQ-GAP-RETIRED', "Retired requirement", RetiredBase0),
    select(status=_, RetiredBase0, RetiredBase),
    append(RetiredBase, [status=deprecated, priority=must], RetiredProps),
    kb_assert_entity(req, RetiredProps),
    ks_entity_props('REQ-GAP-RETIRED-STATUS', "Retired-status requirement", RetiredStatusBase0),
    select(status=_, RetiredStatusBase0, RetiredStatusBase),
    append(RetiredStatusBase, [status=retired, retired_reason="The behavior was removed.", priority=must], RetiredStatusProps),
    kb_assert_entity(req, RetiredStatusProps),
    ks_must_req('REQ-GAP-REPLACED'),
    ks_assert(req, 'REQ-GAP-REPLACEMENT'),
    kb_assert_relationship(supersedes, 'REQ-GAP-REPLACEMENT', 'REQ-GAP-REPLACED', []),
    ks_entity_props('REQ-GAP-CLOSED', "Closed requirement", ClosedBase0),
    select(status=_, ClosedBase0, ClosedBase),
    append(ClosedBase, [status=closed, priority=must, tags=[done]], ClosedProps),
    kb_assert_entity(req, ClosedProps),
    ks_entity_props('REQ-GAP-SHIPPED', "Shipped requirement", ShippedBase0),
    select(status=_, ShippedBase0, ShippedBase),
    append(ShippedBase, [status=closed, priority=must, tags=[implemented]], ShippedProps),
    kb_assert_entity(req, ShippedProps),
    ks_entity_props('REQ-GAP-SHOULD', "Should requirement", ShouldBase),
    append(ShouldBase, [priority=should], ShouldProps),
    kb_assert_entity(req, ShouldProps),
    ks_assert(scenario, 'SCN-GAP'),
    ks_assert(test, 'TEST-GAP'),
    kb_assert_relationship(specified_by, 'REQ-GAP-SCN', 'SCN-GAP', []),
    kb_assert_relationship(specified_by, 'REQ-GAP-RETIRED-STATUS', 'SCN-GAP', []),
    kb_assert_relationship(validates, 'TEST-GAP', 'REQ-GAP-TEST', []),
    kb_assert_relationship(specified_by, 'REQ-GAP-NONE', 'SCN-GAP', []),
    kb_assert_relationship(validates, 'TEST-GAP', 'REQ-GAP-NONE', []),
    kb_assert_relationship(validates, 'TEST-GAP', 'REQ-GAP-UNRANKED-TESTED', []),
    kb_assert_relationship(specified_by, 'REQ-GAP-UNRANKED-SPECIFIED', 'SCN-GAP', []),
    forall(member(Req-Expected,
                  [ 'REQ-GAP-SCN'-[missing_test],
                    'REQ-GAP-TEST'-[missing_scenario],
                    'REQ-GAP-BOTH'-[missing_scenario_and_test],
                    'REQ-GAP-NONE'-[],
                    'REQ-GAP-UNRANKED'-[],
                    'REQ-GAP-UNRANKED-TESTED'-[],
                    'REQ-GAP-UNRANKED-SPECIFIED'-[],
                    'REQ-GAP-RETIRED'-[],
                    'REQ-GAP-RETIRED-STATUS'-[],
                    'REQ-GAP-REPLACED'-[],
                    'REQ-GAP-CLOSED'-[],
                    'REQ-GAP-SHIPPED'-[missing_scenario_and_test],
                    'REQ-GAP-SHOULD'-[] ]),
           ( findall(Reason, coverage_gap(Req, Reason), Reasons),
             assertion(Reasons == Expected) )).

test(predicate_polarities_oppose_both_ways) :-
    assertion(kb:opposite_predicate_polarity(assert, deny)),
    assertion(kb:opposite_predicate_polarity(deny, assert)),
    assertion(\+ kb:opposite_predicate_polarity(deny, deny)).

test(eq_and_neq_conflict_only_on_the_same_value) :-
    assertion(kb:values_conflict(eq, 7, neq, 7, int)),
    assertion(\+ kb:values_conflict(eq, 7, neq, 8, int)),
    assertion(kb:values_conflict(neq, 7, eq, 7.0, number)),
    assertion(\+ kb:values_conflict(neq, 7, eq, 8, number)).

test(includes_conflicts_with_eq_only_on_a_left_out_member) :-
    assertion(kb:values_conflict(includes, [a, c], eq, [a, b], set)),
    assertion(\+ kb:values_conflict(includes, [a], eq, [a, b], set)),
    assertion(kb:values_conflict(eq, [a, b], includes, [c], set)),
    assertion(\+ kb:values_conflict(eq, [a, b], includes, [b], set)),
    assertion(\+ kb:values_conflict(includes, [a], includes, [b], set)).

test(subset_of_conflicts_with_a_required_member_outside_it) :-
    forall(member(Op, [eq, includes]),
           ( assertion(kb:values_conflict(subset_of, [a], Op, [a, b], set)),
             assertion(\+ kb:values_conflict(subset_of, [a, b], Op, [a], set)),
             assertion(kb:values_conflict(Op, [a, b], subset_of, [a], set)),
             assertion(\+ kb:values_conflict(Op, [b], subset_of, [a, b], set)) )),
    assertion(\+ kb:values_conflict(subset_of, [a], excludes, [b], set)),
    assertion(\+ kb:values_conflict(subset_of, [a], subset_of, [b], set)),
    assertion(\+ kb:values_conflict(subset_of, [a], neq, [b], set)).

test(excludes_conflicts_with_a_required_shared_member) :-
    forall(member(Op, [eq, includes]),
           ( assertion(kb:values_conflict(excludes, [a], Op, [a, b], set)),
             assertion(\+ kb:values_conflict(excludes, [c], Op, [a, b], set)),
             assertion(kb:values_conflict(Op, [a, b], excludes, [b], set)),
             assertion(\+ kb:values_conflict(Op, [a, b], excludes, [c], set)) )),
    assertion(\+ kb:values_conflict(excludes, [a], excludes, [a], set)),
    assertion(\+ kb:values_conflict(excludes, [a], neq, [a], set)).

test(journaled_attach_records_the_current_commit, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    kb:kb_generation(Generation),
    kb:kb_commit_sequence(Sequence),
    kb:kb_attached_snapshot(Snapshot),
    assertion(Snapshot == journal_snapshot(Generation, Sequence)).

test(a_predicate_witness_skips_partners_that_agree, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Req-Polarity-Claim,
                  [ 'REQ-PRED-A'-assert-"CLAIM-AAAAAAAAAAAAAAAA",
                    'REQ-PRED-B'-assert-"CLAIM-BBBBBBBBBBBBBBBB",
                    'REQ-PRED-C'-deny-"CLAIM-CCCCCCCCCCCCCCCC" ]),
           ks_predicate_req(Req, Polarity, Claim)),
    findall(Other, req_conflict_witness('REQ-PRED-A', Other, _), Others),
    assertion(Others == ['REQ-PRED-C']),
    req_conflict_witness('REQ-PRED-A', 'REQ-PRED-C', Witness),
    assertion(Witness.reason == "Predicate conflict on default:archive_rule(editor,archive,draft): REQ-PRED-A asserts assert while REQ-PRED-C asserts deny"),
    assertion(Witness.schemaIds == []),
    assert_fixture_entity(fact, 'FACT-ARCHIVE-PAIR-SCHEMA', "Two-place archiving schema", active, [
        fact_kind=predicate_schema,
        predicate_name="archive_rule",
        predicate_namespace="default",
        predicate_arity=2,
        argument_names=[role, action],
        argument_types=[atom, atom]
    ]),
    req_conflict_witness('REQ-PRED-A', 'REQ-PRED-C', Paired),
    assertion(Paired.schemaIds == []),
    assert_fixture_entity(fact, 'FACT-ARCHIVE-SCHEMA', "Archiving schema", active, [
        fact_kind=predicate_schema,
        predicate_name="archive_rule",
        predicate_namespace="default",
        predicate_arity=3,
        argument_names=[role, action, item],
        argument_types=[atom, atom, atom]
    ]),
    req_conflict_witness('REQ-PRED-A', 'REQ-PRED-C', Schemed),
    assertion(Schemed.schemaIds == ['FACT-ARCHIVE-SCHEMA']),
    findall(Other, req_conflict_witness(Other, 'REQ-PRED-C', _), Partners),
    assertion(Partners == ['REQ-PRED-A', 'REQ-PRED-B']).

test(a_shared_fact_is_no_candidate_pair, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_predicate_req('REQ-SHARED-A', assert, "CLAIM-DDDDDDDDDDDDDDDD"),
    ks_assert(req, 'REQ-SHARED-B'),
    kb_assert_relationship(requires_predicate, 'REQ-SHARED-B', 'FACT-REQ-SHARED-A', []),
    assert_fixture_entity(fact, 'FACT-SHARED-ALLOW', "Shared permission", active, [
        fact_kind=predicate,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_args=["coach", "read", "shared_request", "allow"],
        polarity=assert,
        canonical_key="permission_rule(coach,read,shared_request,allow)",
        claim_key="CLAIM-EEEEEEEEEEEEEEEE",
        claim_text="Coaches read shared requests"
    ]),
    ks_assert(req, 'REQ-SHARED-C'),
    kb_assert_relationship(requires_predicate, 'REQ-SHARED-C', 'FACT-SHARED-ALLOW', []),
    ks_assert(req, 'REQ-SHARED-D'),
    kb_assert_relationship(requires_predicate, 'REQ-SHARED-D', 'FACT-SHARED-ALLOW', []),
    kb_domain_contradiction_pairs_examined(Pairs),
    assertion(Pairs == 0).

test(only_predicate_facts_state_predicates, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_fact('FACT-NOT-PREDICATE', [fact_kind=subject, subject_key="archive",
                                   predicate_name="archive_rule", predicate_args=[a]]),
    assertion(\+ kb:predicate_fact('FACT-NOT-PREDICATE', _, _, _, _)).

test(property_constraints_need_the_constrained_subject, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-UNCONSTRAINED'),
    ks_fact('FACT-LOOSE-SUBJECT', [fact_kind=subject, subject_key="loose.subject"]),
    ks_fact('FACT-LOOSE-VALUE', [fact_kind=property_value, subject_key="loose.subject",
                                 property_key="mode", operator=eq, value_type=string,
                                 value_string="on"]),
    kb_assert_relationship(requires_property, 'REQ-UNCONSTRAINED', 'FACT-LOOSE-VALUE', []),
    assertion(\+ kb:effective_req_property('REQ-UNCONSTRAINED', _, _, _, _, _, _, _, _)).

test(journaled_attach_clears_an_earlier_dirty_mark, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    kb:kb_mark_dirty,
    ks_journaled_attached(_),
    assertion(\+ kb:kb_dirty).

test(a_moved_journaled_store_keeps_its_graph, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    test_kb_dir(Root),
    atom_concat(Root, '/before', Before),
    atom_concat(Root, '/after', After),
    ks_journaled_store_at(Before, ks_assert(req, 'REQ-MOVED')),
    rename_file(Before, After),
    rdf_create_graph('urn:kibi:test:empty'),
    kb_attach(After),
    kb:kb_graph(Graph),
    atom_concat('file://', Before, Expected),
    assertion(Graph == Expected),
    assertion(kb_entity('REQ-MOVED', req, _)),
    kb_detach,
    rdf_unload_graph('urn:kibi:test:empty').

test(journaled_save_rejects_a_replaced_sentinel, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_assert(req, 'REQ-SENTINEL'),
    atom_concat(Dir, '/kb.rdf', Sentinel),
    ks_write_file(Sentinel, "replaced"),
    catch(kb_save, Error, true),
    assertion(Error == error(permission_error(save, kb, stale_snapshot), kb_save/0)).

test(a_dirty_index_is_rebuilt_even_when_counts_agree, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-DIRTY-OLD'),
    kb:kb_ensure_indexes,
    kb:kb_graph(Graph),
    String = 'http://www.w3.org/2001/XMLSchema#string',
    rdf_retractall('kb:entity/REQ-DIRTY-OLD', _, _, Graph),
    rdf_assert('kb:entity/REQ-DIRTY-NEW', kb:type, "req"^^String, Graph),
    kb:kb_mark_index_dirty,
    kb:kb_ensure_indexes,
    assertion(kb:kb_index_entity('REQ-DIRTY-NEW', req)),
    assertion(\+ kb:kb_index_entity('REQ-DIRTY-OLD', _)).

test(equal_decisions_never_conflict, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Req-Polarity-Claim,
                  [ 'REQ-SAME-ALLOW-A'-assert-"CLAIM-FFFFFFFFFFFFFFF1",
                    'REQ-SAME-ALLOW-B'-deny-"CLAIM-FFFFFFFFFFFFFFF2" ]),
           ks_decision_req(Req, ["coach", "read", "same_request", "allow"], Polarity, Claim)),
    % Only the opposite polarities conflict; the equal decisions add no
    % second witness.
    findall(Witness, req_conflict_witness('REQ-SAME-ALLOW-A', _, Witness), Witnesses),
    assertion(length(Witnesses, 1)),
    Witnesses = [Only],
    assertion(sub_string(Only.reason, 0, _, _, "Predicate conflict")).

test(a_decision_witness_names_the_project_schema, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-PERMISSION-SCHEMA', "Permission schema", active, [
        fact_kind=predicate_schema,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_arity=4,
        argument_names=[role, action, resource, decision],
        argument_types=[atom, atom, atom, atom],
        key_arguments=[role, action, resource]
    ]),
    % A schema of the same name with another arity is not this predicate's.
    assert_fixture_entity(fact, 'FACT-PERMISSION-SCHEMA-3', "Permission schema of arity 3", active, [
        fact_kind=predicate_schema,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_arity=3,
        argument_names=[role, action, resource],
        argument_types=[atom, atom, atom],
        key_arguments=[role, action]
    ]),
    ks_decision_req('REQ-SCHEMA-ALLOW', ["coach", "read", "schema_request", "allow"], assert, "CLAIM-FFFFFFFFFFFFFFF3"),
    ks_decision_req('REQ-SCHEMA-DENY', ["coach", "read", "schema_request", "deny"], deny, "CLAIM-FFFFFFFFFFFFFFF4"),
    req_conflict_witness('REQ-SCHEMA-ALLOW', 'REQ-SCHEMA-DENY', Witness),
    assertion(Witness.schemaIds == ['FACT-PERMISSION-SCHEMA']).

test(a_property_fact_defaults_to_eq, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % Validation requires an operator, so only a stored legacy fact lacks one.
    assert_raw_entity(fact, 'FACT-NO-OPERATOR', [fact_kind=property_value, subject_key="defaults",
                                                 property_key="mode", value_type=string, value_string="on"]),
    kb:fact_property_tuple('FACT-NO-OPERATOR', _, _, Op, _, _, _, _, _),
    assertion(Op == eq).

test(literal_atom_lists_keep_each_member_verbatim) :-
    kb:normalize_literal_atom_list(['Mixed Case', "text", 3, f(x), 'a/b'^^t], Atoms),
    assertion(Atoms == ['Mixed Case', text, '3', 'f(x)', 'a/b']).

test(equal_or_numeric_types_are_compatible) :-
    forall(member(A-B, [int-int, string-string, int-number, number-int]),
           assertion(kb:compatible_types(A, B))),
    forall(member(A-B, [int-string, string-number, set-string]),
           assertion(\+ kb:compatible_types(A, B))).

test(polarity_conflicts_need_require_against_forbid) :-
    kb:polarity_conflict(s, p, eq, string, v, '', '', require, eq, string, v, '', '', forbid, Required),
    assertion(Required == 'Polarity conflict on s.p: eq v vs forbid'),
    kb:polarity_conflict(s, p, eq, string, v, '', '', forbid, eq, string, v, '', '', require, Forbidden),
    assertion(Forbidden == 'Polarity conflict on s.p: forbid vs eq v'),
    forall(member(PA-PB, [require-require, forbid-forbid]),
           assertion(\+ kb:polarity_conflict(s, p, eq, string, v, '', '', PA, eq, string, v, '', '', PB, _))),
    assertion(\+ kb:polarity_conflict(s, p, eq, string, v, '', '', require, eq, string, w, '', '', forbid, _)),
    assertion(\+ kb:polarity_conflict(s, p, eq, string, v, '', '', require, gt, string, v, '', '', forbid, _)),
    assertion(\+ kb:polarity_conflict(s, p, eq, string, v, ms, '', require, eq, string, v, s, '', forbid, _)),
    assertion(\+ kb:polarity_conflict(s, p, eq, string, v, '', eu, require, eq, string, v, '', us, forbid, _)),
    assertion(\+ kb:polarity_conflict(s, p, eq, string, v, '', '', require, eq, int, v, '', '', forbid, _)).

test(an_unwritable_lock_owner_does_not_block_attach, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_store(Dir),
    atom_concat(Dir, '/.kibi-lock-owner.json.tmp', Blocked),
    make_directory_path(Blocked),
    kb_attach(Dir),
    assertion(kb:kb_attached(Dir)),
    atom_concat(Dir, '/.kibi-lock-owner.json', Owner),
    assertion(\+ exists_file(Owner)).

test(strict_lane_pairing_checks_the_target_fact_kind, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id-Kind, ['FACT-LANE-SUBJECT'-subject, 'FACT-LANE-OBSERVATION'-observation,
                            'FACT-LANE-META'-meta, 'FACT-LANE-VALUE'-property_value]),
           assert_raw_entity(fact, Id, [title="Lane fact", status=active, fact_kind=Kind])),
    assert_raw_entity(fact, 'FACT-LANE-LEGACY', [title="Legacy fact", status=active]),
    forall(member(Id, ['FACT-LANE-SUBJECT', 'FACT-LANE-OBSERVATION', 'FACT-LANE-META', 'FACT-LANE-LEGACY']),
           assertion(kb:validate_strict_lane_pairing(constrains, 'REQ-LANE', Id))),
    forall(member(Id, ['FACT-LANE-VALUE', 'FACT-LANE-OBSERVATION', 'FACT-LANE-META', 'FACT-LANE-LEGACY']),
           assertion(kb:validate_strict_lane_pairing(requires_property, 'REQ-LANE', Id))),
    ConstrainsMessage = 'constrains target FACT-LANE-VALUE must be a subject, observation, or meta fact',
    catch(kb:validate_strict_lane_pairing(constrains, 'REQ-LANE', 'FACT-LANE-VALUE'), Constrains, true),
    assertion(Constrains == error(validation_error(ConstrainsMessage), ConstrainsMessage)),
    RequiresMessage = 'requires_property target FACT-LANE-SUBJECT must be a property_value, observation, or meta fact',
    catch(kb:validate_strict_lane_pairing(requires_property, 'REQ-LANE', 'FACT-LANE-SUBJECT'), Requires, true),
    assertion(Requires == error(validation_error(RequiresMessage), RequiresMessage)),
    MissingMessage = 'constrains target FACT-LANE-MISSING must be a subject, observation, or meta fact',
    catch(kb:validate_strict_lane_pairing(constrains, 'REQ-LANE', 'FACT-LANE-MISSING'), Missing, true),
    assertion(Missing == error(validation_error(MissingMessage), MissingMessage)),
    MissingValueMessage = 'requires_property target FACT-LANE-MISSING must be a property_value, observation, or meta fact',
    catch(kb:validate_strict_lane_pairing(requires_property, 'REQ-LANE', 'FACT-LANE-MISSING'), MissingValue, true),
    assertion(MissingValue == error(validation_error(MissingValueMessage), MissingValueMessage)),
    findall(x, kb:validate_strict_lane_pairing(constrains, 'REQ-LANE', 'FACT-LANE-SUBJECT'), Once),
    assertion(Once == [x]),
    findall(x, kb:validate_strict_lane_pairing(requires_property, 'REQ-LANE', 'FACT-LANE-VALUE'), OnceValue),
    assertion(OnceValue == [x]),
    assertion(kb:validate_strict_lane_pairing(depends_on, 'REQ-LANE', 'FACT-LANE-MISSING')).

:- end_tests(kb_storage_values).

ks_decision_req(Req, Args, Polarity, Claim) :-
    atom_concat('FACT-', Req, Fact),
    atomic_list_concat(Args, ',', ArgsText),
    format(string(CanonicalKey), "permission_rule(~w)", [ArgsText]),
    assert_fixture_entity(fact, Fact, "Permission decision", active, [
        fact_kind=predicate,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_args=Args,
        polarity=Polarity,
        canonical_key=CanonicalKey,
        claim_key=Claim,
        claim_text="Coaches read requests"
    ]),
    assert_fixture_entity(req, Req, "Permission requirement", open, [logic_claims=[Claim]]),
    kb_assert_relationship(requires_predicate, Req, Fact, []).

ks_predicate_req(Req, Polarity, Claim) :-
    atom_concat('FACT-', Req, Fact),
    assert_fixture_entity(fact, Fact, "Archiving rule", active, [
        fact_kind=predicate,
        predicate_name="archive_rule",
        predicate_namespace="default",
        predicate_args=["editor", "archive", "draft"],
        polarity=Polarity,
        canonical_key="archive_rule(editor,archive,draft)",
        claim_key=Claim,
        claim_text="Editors archive drafts"
    ]),
    assert_fixture_entity(req, Req, "Archiving requirement", open, [logic_claims=[Claim]]),
    kb_assert_relationship(requires_predicate, Req, Fact, []).

%% ks_large_journal
% Journal one literal of 16 MiB, the size at which a journal is merged into a
% snapshot on detach and compacted when the client queue drains.
ks_large_journal :-
    kb:kb_graph(Graph),
    ks_double_string(24, "x", Text),
    kb:kb_run_journaled_mutation(
        rdf_assert('urn:kibi:test:large', 'urn:kibi:test:text',
                   Text^^'http://www.w3.org/2001/XMLSchema#string', Graph)).

ks_double_string(0, Text, Text) :- !.
ks_double_string(Steps, Half, Text) :-
    Next is Steps - 1,
    string_concat(Half, Half, Doubled),
    ks_double_string(Next, Doubled, Text).

ks_store_files(Dir, Extension, Files) :-
    findall(File,
            ( directory_member(Dir, File, [recursive(true)]),
              file_name_extension(_, Extension, File) ),
            Files).

ks_outcome(Goal, Outcome) :-
    catch(( call(Goal) -> Outcome = true ; Outcome = false ), Error, Outcome = error(Error)).

:- begin_tests(kb_storage_paths).

test(detach_merges_a_large_journal_into_a_snapshot, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_large_journal,
    kb_detach,
    ks_store_files(Dir, trp, Snapshots),
    ks_store_files(Dir, jrn, Journals),
    assertion(Snapshots = [_]),
    assertion(Journals == []).

test(idle_compaction_runs_once_the_journal_is_large, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_large_journal,
    ks_stderr(kb_storage_compact_if_needed, _),
    kb_storage_status(Status),
    ks_head(Dir, Head),
    kb_detach,
    assertion(Status.journalBytes == 0),
    assertion(Head == "generation-1:1\n").

test(export_saves_only_the_kb_graph, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_assert(req, 'REQ-EXPORT-ONLY'),
    rdf_assert('urn:kibi:test:outside', 'urn:kibi:test:p', 'urn:kibi:test:o', 'urn:kibi:test:foreign'),
    atom_concat(Dir, '/export', Export),
    ks_stderr(kb_storage_export(Export), _),
    rdf_unload_graph('urn:kibi:test:foreign'),
    kb_detach,
    atom_concat(Export, '/kb.rdf', ExportedGraph),
    ks_read_file(ExportedGraph, GraphText),
    assertion(sub_string(GraphText, _, _, _, "REQ-EXPORT-ONLY")),
    assertion(\+ sub_string(GraphText, _, _, _, "urn:kibi:test:outside")).

test(batch_audits_each_staged_relationship, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    ks_assert(req, 'REQ-BATCH-REL'),
    ks_entity_props('SYM-BATCH-REL', "Batch symbol", Props),
    ks_stderr(kb_commit_upsert_batch([
        upsert(symbol, Props, [rel(implements, 'SYM-BATCH-REL', 'REQ-BATCH-REL', [])], true)
    ], Kinds), _),
    kb:kb_graph(Graph),
    findall(Entity,
            ( rdf(Audit, 'urn:kibi:audit/operation', "upsert_rel"^^_, Graph),
              rdf(Audit, 'urn:kibi:audit/entity', Entity^^_, Graph) ),
            Audited),
    kb_detach,
    assertion(Kinds == [created]),
    assertion(Audited == ["'SYM-BATCH-REL->REQ-BATCH-REL'"]).

test(preview_restores_the_index_and_checks_its_flag, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-PREVIEW-KEPT'),
    kb_rebuild_indexes,
    ks_index_count(Before),
    ks_entity_props('REQ-PREVIEW-STAGED', "Staged", Props),
    kb_preview_upsert_contradiction(req, Props, [], true),
    ks_index_count(After),
    assertion(Before == 1),
    assertion(After == 1),
    assertion(\+ kb:kb_index_entity('REQ-PREVIEW-STAGED', _)),
    ks_outcome(kb_preview_upsert_contradiction(req, Props, [], maybe), Outcome),
    assertion(Outcome == false),
    ks_entity_props('REQ-PREVIEW-UNNAMED', "No id", Named),
    selectchk(id='REQ-PREVIEW-UNNAMED', Named, NoId),
    ks_outcome(kb_preview_upsert_contradiction(req, NoId, []), NoIdOutcome),
    assertion(NoIdOutcome == false).

test(audit_store_probe_leaves_a_missing_log_absent, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:kb_audit_db(AuditLog),
    (   exists_file(AuditLog) -> delete_file(AuditLog) ; true ),
    kb:audit_store_writable,
    assertion(\+ exists_file(AuditLog)).

test(audit_store_probe_closes_the_log_it_opens, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-PROBED'),
    kb:kb_audit_db(AuditLog),
    assertion(exists_file(AuditLog)),
    kb:audit_store_writable,
    ks_open_file_streams(AuditLog, Streams),
    assertion(Streams == []).

test(legacy_delete_audits_what_it_removed, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-DELETED'),
    kb:entity_id_to_uri('REQ-DELETED', URI),
    rdf_assert(URI, 'urn:kibi:test:p', 'urn:kibi:test:o', 'urn:kibi:test:foreign'),
    kb_retract_entity('REQ-DELETED'),
    kb_retract_entity('REQ-NEVER-STORED'),
    (   rdf(URI, 'urn:kibi:test:p', 'urn:kibi:test:o', 'urn:kibi:test:foreign')
    ->  Kept = true
    ;   Kept = false
    ),
    rdf_unload_graph('urn:kibi:test:foreign'),
    findall(Entity-Data, changeset(_, delete, Entity, Data), Deletes),
    assertion(Kept == true),
    assertion(\+ kb_entity('REQ-DELETED', _, _)),
    assertion(Deletes == ['REQ-DELETED'-(req-[id='REQ-DELETED', title="Migrated entity",
                                               source="test://kb.plt"]),
                          'REQ-NEVER-STORED'-(unknown-['id'='REQ-NEVER-STORED'])]).

test(legacy_pair_props_convert_once) :-
    findall(Key-Value, kb:convert_legacy_prop(priority-must, Key, Value), Pairs),
    assertion(Pairs == [priority-must]).

test(index_lookups_rebuild_a_dirty_index, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-STALE-INDEX', "Stale", Props),
    kb_assert_entity(req, [tags=[alpha]|Props]),
    forall(member(Lookup, [source, tag, sources, search, list]),
           (   kb:kb_mark_index_dirty,
               forall(member(Row, [kb_index_entity(_, _), kb_index_type(_, _),
                                   kb_index_tag(_, _), kb_index_source(_, _),
                                   kb_index_token(_, _)]),
                      retractall(kb:Row)),
               ks_index_lookup(Lookup, Found),
               assertion(Found \== [])
           )).

test(pages_need_natural_limits_and_offsets, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-PAGE-ZERO', "Zero page", ReqProps),
    kb_assert_entity(req, ReqProps),
    ks_entity_props('TEST-PAGE-ZERO', "Zero page", TestProps),
    kb_assert_entity(test, [proof_contract="{}"|TestProps]),
    forall(member(Page, [query, search, list, proof]),
           (   ks_page(Page, 0, 0, Empty),
               ks_page(Page, 5, 0, Full),
               ks_page(Page, 5, 7, Past),
               findall(Limit-Offset,
                       ( member(Limit-Offset, [(-1)-0, 0-(-1), a-0, 0-a]),
                         ks_outcome(ks_page(Page, Limit, Offset, _), Outcome),
                         Outcome \== false ),
                       Accepted),
               assertion(Empty == []),
               assertion(Full = [_]),
               assertion(Past == []),
               assertion(Accepted == [])
           )),
    kb_query_entities(adr, none, [], none, 5, 3, NoQueryRows, NoQueryCount),
    kb_search_entities(req, "unmatched", 5, 3, NoSearchRows, NoSearchCount),
    kb_list_search_candidates(adr, 5, 3, NoListRows, NoListCount),
    assertion([NoQueryRows, NoSearchRows, NoListRows] == [[], [], []]),
    assertion([NoQueryCount, NoSearchCount, NoListCount] == [0, 0, 0]).

test(search_matches_every_token_and_keeps_markdown_documents, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(req, 'REQ-SEARCH-HIT', "Ledger rounding rule", active, [source="src/ledger.ts"]),
    assert_fixture_entity(test, 'TEST-SEARCH-HIT', "Ledger rounding test", active, [source="tests/ledger.ts"]),
    assert_fixture_entity(req, 'REQ-SEARCH-HALF', "Ledger only", active, [source="src/half.ts"]),
    assert_fixture_entity(req, 'REQ-SEARCH-DOC', "Unrelated words", active, [source="docs/guide.md"]),
    ks_search_ids(none, "ledger rounding", Any, AnyCount),
    ks_search_ids(test, "ledger rounding", Tests, _),
    ks_search_ids(req, "ledger", Reqs, _),
    aggregate_all(count, kb:kb_search_ids_memo(_, _, _, _), Memos),
    kb_search_entities(req, "ledger rounding", 10, 0, [[_, _, Projected]|_], _),
    assertion(Any == ['REQ-SEARCH-DOC', 'REQ-SEARCH-HIT', 'TEST-SEARCH-HIT']),
    assertion(AnyCount == 3),
    assertion(Tests == ['TEST-SEARCH-HIT']),
    assertion(Reqs == ['REQ-SEARCH-DOC', 'REQ-SEARCH-HALF', 'REQ-SEARCH-HIT']),
    assertion(Memos == 1),
    assertion(Projected = [id=_|_]).

test(proof_contract_candidates_come_from_the_kb_graph, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('TEST-PROOF-KB', "Contract", Props),
    kb_assert_entity(test, [proof_contract="{}"|Props]),
    Foreign = 'urn:kibi:test:foreign',
    rdf_assert('kb:entity/TEST-PROOF-AWAY', 'urn-kibi:type', "test"^^'http://www.w3.org/2001/XMLSchema#string', Foreign),
    rdf_assert('kb:entity/TEST-PROOF-AWAY', 'kb:proof_contract', "{}"^^'http://www.w3.org/2001/XMLSchema#string', Foreign),
    kb_query_proof_contracts(none, 1, 0, Rows),
    rdf_unload_graph(Foreign),
    ks_rows_ids(Rows, Ids),
    assertion(Ids == ['TEST-PROOF-KB']).

test(entity_queries_filter_by_id_and_tag, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-QF-A', "Filtered", PropsA),
    kb_assert_entity(req, [tags=[alpha]|PropsA]),
    ks_entity_props('REQ-QF-B', "Filtered", PropsB),
    kb_assert_entity(req, [tags=[beta]|PropsB]),
    kb_query_entities(none, 'REQ-QF-B', [], none, 10, 0, ById, ByIdCount),
    ks_outcome(kb_query_entities(none, none, alpha, none, 10, 0, _, _), NotAList),
    assertion(NotAList == false),
    kb_query_entities(none, 'REQ-QF-NONE', [], none, 10, 0, _, NoneCount),
    kb_query_entities(none, none, [alpha], none, 10, 0, ByTag, ByTagCount),
    ks_rows_ids(ById, ByIdIds),
    ks_rows_ids(ByTag, ByTagIds),
    assertion(ByIdIds-ByIdCount == ['REQ-QF-B']-1),
    assertion(NoneCount == 0),
    assertion(ByTagIds-ByTagCount == ['REQ-QF-A']-1).

test(relationship_edges_read_both_uri_forms_of_the_kb_graph, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['REQ-URI-A', 'REQ-URI-B', 'REQ-URI-C', 'REQ-URI-D']), ks_assert(req, Id)),
    kb_assert_relationship(depends_on, 'REQ-URI-A', 'REQ-URI-B', []),
    kb_assert_relationship(depends_on, 'REQ-URI-B', 'REQ-URI-C', []),
    kb:kb_uri(Base),
    atomic_list_concat([Base, 'entity/REQ-URI-A'], ExpandedA),
    atomic_list_concat([Base, 'entity/REQ-URI-D'], ExpandedD),
    atom_concat(Base, depends_on, DependsOn),
    ks_raw_triple(ExpandedA, DependsOn, ExpandedD),
    rdf_assert('kb:entity/REQ-URI-A', DependsOn, 'kb:entity/REQ-URI-C', 'urn:kibi:test:foreign'),
    kb_relationship_edges([depends_on], ['REQ-URI-A'], Edges0),
    rdf_unload_graph('urn:kibi:test:foreign'),
    msort(Edges0, Edges),
    assertion(Edges == [[depends_on, 'REQ-URI-A', 'REQ-URI-B'],
                        [depends_on, 'REQ-URI-A', 'REQ-URI-D']]).

test(audit_sequence_counts_up_from_one, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    retractall(kb:kb_audit_sequence(_)),
    kb:next_audit_sequence(First),
    kb:next_audit_sequence(Second),
    findall(Last, kb:kb_audit_sequence(Last), Stored),
    assertion(First == 1),
    assertion(Second == 2),
    assertion(Stored == [2]).

:- end_tests(kb_storage_paths).

ks_index_lookup(source, Ids) :-
    kb_entities_by_source('test://kb.plt', Ids).
ks_index_lookup(tag, Ids) :-
    kb_entities_by_tag(alpha, Ids).
ks_index_lookup(sources, Sources) :-
    kb_indexed_sources(Sources).
ks_index_lookup(search, Rows) :-
    kb_search_entities(none, "stale", 10, 0, Rows, _).
ks_index_lookup(list, Rows) :-
    kb_list_search_candidates(none, 10, 0, Rows, _).

ks_page(query, Limit, Offset, Rows) :-
    kb_query_entities(req, none, [], none, Limit, Offset, Rows, _).
ks_page(search, Limit, Offset, Rows) :-
    kb_search_entities(req, "zero", Limit, Offset, Rows, _).
ks_page(list, Limit, Offset, Rows) :-
    kb_list_search_candidates(req, Limit, Offset, Rows, _).
ks_page(proof, Limit, Offset, Rows) :-
    kb_query_proof_contracts(none, Limit, Offset, Rows).

ks_search_ids(Type, Query, Ids, Count) :-
    kb_search_entities(Type, Query, 10, 0, Rows, Count),
    findall(Id, member([Id, _, _], Rows), Ids).

ks_entities(Type, Ids) :-
    forall(member(Id, Ids), ks_assert(Type, Id)).

ks_edges_of(Type, Pairs) :-
    forall(member(From-To, Pairs), kb_assert_relationship(Type, From, To, [])).

ks_adr(Id, Status) :-
    assert_fixture_entity(adr, Id, "Decision", Status, []).

%% ks_aged_req(+Id, +Seconds)
% A requirement last updated Seconds before now.
ks_aged_req(Id, Seconds) :-
    get_time(Now),
    Stamp is Now - Seconds,
    format_time(string(Updated), '%FT%T%:z', Stamp),
    ks_entity_props(Id, "Aged", Props0),
    selectchk(updated_at=_, Props0, updated_at=Updated, Props),
    kb_assert_entity(req, Props).

:- begin_tests(kb_inference_paths).

test(verifying_tests_come_from_both_directions, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(req, ['REQ-VER']),
    ks_entities(test, ['TEST-VER-1', 'TEST-VER-2', 'TEST-VER-3']),
    ks_edges_of(validates, ['TEST-VER-1'-'REQ-VER', 'TEST-VER-2'-'REQ-VER']),
    ks_edges_of(verified_by, ['REQ-VER'-'TEST-VER-3']),
    findall(Test, kb:requirement_verified_by_test('REQ-VER', Test), Tests0),
    msort(Tests0, Tests),
    assertion(Tests == ['TEST-VER-1', 'TEST-VER-2', 'TEST-VER-3']).

test(transitive_dependencies_follow_chains_without_looping, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(req, ['REQ-DEP-A', 'REQ-DEP-B', 'REQ-DEP-C', 'REQ-DEP-D', 'REQ-DEP-E']),
    ks_edges_of(depends_on, ['REQ-DEP-A'-'REQ-DEP-A', 'REQ-DEP-A'-'REQ-DEP-B', 'REQ-DEP-A'-'REQ-DEP-C',
                             'REQ-DEP-C'-'REQ-DEP-D', 'REQ-DEP-D'-'REQ-DEP-C']),
    findall(Req, transitively_depends('REQ-DEP-A', Req), Reqs),
    assertion(Reqs == ['REQ-DEP-A', 'REQ-DEP-B', 'REQ-DEP-C', 'REQ-DEP-D', 'REQ-DEP-C']),
    assertion(\+ transitively_depends('REQ-DEP-B', _)),
    assertion(\+ transitively_depends('REQ-DEP-A', 'REQ-DEP-E')).

test(impact_reaches_each_linked_entity_once, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(req, ['REQ-IMP-A', 'REQ-IMP-B']),
    ks_edges_of(depends_on, ['REQ-IMP-A'-'REQ-IMP-B']),
    findall(Entity, impacted_by_change(Entity, 'REQ-IMP-A'), Entities),
    assertion(Entities == ['REQ-IMP-A', 'REQ-IMP-B']).

test(affected_symbols_include_dependent_requirements_only, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(req, ['REQ-AFF-A', 'REQ-AFF-B', 'REQ-AFF-C']),
    ks_entities(symbol, ['SYM-AFF-1', 'SYM-AFF-2', 'SYM-AFF-3']),
    ks_edges_of(depends_on, ['REQ-AFF-B'-'REQ-AFF-A']),
    ks_edges_of(implements, ['SYM-AFF-1'-'REQ-AFF-A', 'SYM-AFF-2'-'REQ-AFF-B', 'SYM-AFF-3'-'REQ-AFF-C']),
    findall(Symbols, affected_symbols('REQ-AFF-A', Symbols), Affected),
    findall(Symbols, affected_symbols('REQ-AFF-NONE', Symbols), None),
    assertion(Affected == [['SYM-AFF-1', 'SYM-AFF-2']]),
    assertion(None == [[]]).

test(untested_symbols_have_one_answer, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(symbol, ['SYM-UNT-1', 'SYM-UNT-2']),
    ks_entities(test, ['TEST-UNT']),
    ks_edges_of(covered_by, ['SYM-UNT-2'-'TEST-UNT']),
    findall(Symbols, untested_symbols(Symbols), Answers),
    assertion(Answers == [['SYM-UNT-1']]).

test(stale_measures_age_in_days_against_a_natural_bound, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_aged_req('REQ-AGED', 8640050),
    findall(Max-Outcome,
            ( member(Max, [0, 100, 101, -1, ten]),
              ks_outcome(stale('REQ-AGED', Max), Outcome) ),
            Outcomes),
    assertion(Outcomes == [0-true, 100-true, 101-false, (-1)-false, ten-false]).

test(orphaned_symbols_lack_every_link, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(req, ['REQ-ORP']),
    ks_entities(test, ['TEST-ORP']),
    ks_adr('ADR-ORP', accepted),
    Symbols = ['SYM-ORP-PLAIN', 'SYM-ORP-IMPL', 'SYM-ORP-COV', 'SYM-ORP-ADR', 'SYM-ORP-EXEC'],
    ks_entities(symbol, Symbols),
    ks_edges_of(implements, ['SYM-ORP-IMPL'-'REQ-ORP']),
    ks_edges_of(covered_by, ['SYM-ORP-COV'-'TEST-ORP']),
    ks_edges_of(constrained_by, ['SYM-ORP-ADR'-'ADR-ORP']),
    ks_edges_of(executable_for, ['SYM-ORP-EXEC'-'TEST-ORP']),
    include(orphaned, Symbols, Orphans),
    assertion(Orphans == ['SYM-ORP-PLAIN']).

test(conflicting_adrs_pair_once, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_adr('ADR-CON-1', accepted),
    ks_adr('ADR-CON-2', accepted),
    ks_entities(symbol, ['SYM-CON']),
    ks_edges_of(constrained_by, ['SYM-CON'-'ADR-CON-1', 'SYM-CON'-'ADR-CON-2']),
    findall(A-B, conflicting(A, B), Pairs),
    assertion(Pairs == ['ADR-CON-1'-'ADR-CON-2']).

test(deprecated_adrs_list_the_symbols_they_still_constrain, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_adr('ADR-DEP-OLD', deprecated),
    ks_adr('ADR-DEP-OK', accepted),
    ks_entities(symbol, ['SYM-DEP-1', 'SYM-DEP-2', 'SYM-DEP-3']),
    ks_edges_of(constrained_by, ['SYM-DEP-2'-'ADR-DEP-OLD', 'SYM-DEP-1'-'ADR-DEP-OLD',
                                 'SYM-DEP-3'-'ADR-DEP-OK']),
    findall(Used, deprecated_still_used('ADR-DEP-OLD', Used), Old),
    findall(Used, deprecated_still_used('ADR-DEP-OK', Used), Ok),
    assertion(Old == [['SYM-DEP-1', 'SYM-DEP-2']]),
    assertion(Ok == [[]]).

test(current_adrs_are_accepted_and_not_superseded, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_adr('ADR-CUR-OLD', accepted),
    ks_adr('ADR-CUR-NEW', accepted),
    ks_adr('ADR-CUR-DRAFT', proposed),
    ks_edges_of(supersedes, ['ADR-CUR-NEW'-'ADR-CUR-OLD']),
    include(current_adr, ['ADR-CUR-OLD', 'ADR-CUR-NEW', 'ADR-CUR-DRAFT'], Current),
    findall(New, superseded_by('ADR-CUR-OLD', New), Successors),
    assertion(Current == ['ADR-CUR-NEW']),
    assertion(Successors == ['ADR-CUR-NEW']),
    assertion(\+ superseded_by('ADR-CUR-NEW', _)).

test(adr_chains_run_to_the_current_adr, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    forall(member(Id, ['ADR-CH-A', 'ADR-CH-B', 'ADR-CH-C', 'ADR-CH-X', 'ADR-CH-Y']),
           ks_adr(Id, accepted)),
    ks_edges_of(supersedes, ['ADR-CH-B'-'ADR-CH-A', 'ADR-CH-C'-'ADR-CH-B',
                             'ADR-CH-X'-'ADR-CH-Y', 'ADR-CH-Y'-'ADR-CH-X']),
    findall(Chain, adr_chain('ADR-CH-A', Chain), FromOldest),
    findall(Chain, adr_chain('ADR-CH-C', Chain), FromNewest),
    findall(Chain, adr_chain('ADR-CH-X', Chain), Cycle),
    assertion(FromOldest == [['ADR-CH-A', 'ADR-CH-B', 'ADR-CH-C']]),
    assertion(FromNewest == [['ADR-CH-C']]),
    assertion(Cycle == []).

:- end_tests(kb_inference_paths).

%% ks_decision_fact(+Req, +Fact, +Args, +Status)
% Req (with Status) states the permission_rule fact Fact over Args.
ks_decision_fact(Req, Fact, Args, Status) :-
    atomic_list_concat(Args, ',', ArgsText),
    format(string(CanonicalKey), "permission_rule(~w)", [ArgsText]),
    variant_sha1(Fact, Hash),
    sub_atom(Hash, 0, 16, _, Digits),
    upcase_atom(Digits, Upper),
    atomic_list_concat(['CLAIM-', Upper], ClaimAtom),
    atom_string(ClaimAtom, Claim),
    (   memberchk(deny, Args) -> Polarity = deny ; Polarity = assert ),
    assert_fixture_entity(fact, Fact, "Permission decision", active, [
        fact_kind=predicate,
        predicate_name="permission_rule",
        predicate_namespace="default",
        predicate_args=Args,
        polarity=Polarity,
        canonical_key=CanonicalKey,
        claim_key=Claim,
        claim_text="Coaches read requests"
    ]),
    (   kb_entity(Req, req, _)
    ->  true
    ;   assert_fixture_entity(req, Req, "Permission requirement", Status, [])
    ),
    kb_assert_relationship(requires_predicate, Req, Fact, []).

ks_witness_partners(Req, Lefts, Rights) :-
    findall(Other, req_conflict_witness(Other, Req, _), Lefts),
    findall(Other, req_conflict_witness(Req, Other, _), Rights).

:- begin_tests(kb_decision_pairs).

test(decision_pairs_match_arity_keys_and_current_partners, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_decision_fact('REQ-DEC-B', 'FACT-DEC-B', [coach, read, requests, deny], open),
    ks_decision_fact('REQ-DEC-A', 'FACT-DEC-A', [coach, read, requests, allow], open),
    ks_decision_fact('REQ-DEC-AK', 'FACT-DEC-AK', [coach, write, requests, allow], open),
    ks_decision_fact('REQ-DEC-AO', 'FACT-DEC-AO', [coach, read, requests, allow], deprecated),
    ks_decision_fact('REQ-DEC-AW', 'FACT-DEC-AW', [coach, read, requests, allow, extra], open),
    ks_decision_fact('REQ-DEC-AZ', 'FACT-DEC-AZ', [coach, read, requests, deny, extra], open),
    ks_decision_fact('REQ-DEC-S', 'FACT-DEC-S1', [coach, read, files, allow], open),
    ks_decision_fact('REQ-DEC-S', 'FACT-DEC-S2', [coach, read, files, deny], open),
    ks_witness_partners('REQ-DEC-B', BLeft, BRight),
    ks_witness_partners('REQ-DEC-A', ALeft, ARight),
    ks_witness_partners('REQ-DEC-AW', WLeft, WRight),
    ks_witness_partners('REQ-DEC-S', SLeft, SRight),
    kb_domain_contradiction_pairs_examined(Pairs),
    assertion(BLeft-BRight == ['REQ-DEC-A']-[]),
    assertion(ALeft-ARight == []-['REQ-DEC-B']),
    assertion(WLeft-WRight == []-[]),
    assertion(SLeft-SRight == []-[]),
    assertion(Pairs == 1),
    req_conflict_witness('REQ-DEC-A', 'REQ-DEC-B', Witness),
    assertion(Witness.left.requirementSource == 'test://kb.plt'),
    findall(Keys-Decision, kb:decision_predicate(default, permission_rule, 4, Keys, Decision), Builtin),
    findall(Keys, kb:decision_predicate(default, permission_rule, 5, Keys, _), Wider),
    assertion(Builtin == [[1, 2, 3]-4]),
    assertion(Wider == []).

test(decision_signatures_keep_one_memo, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:decision_signatures(Before),
    ks_assert(req, 'REQ-DEC-MEMO'),
    kb:decision_signatures(After),
    aggregate_all(count, kb:kb_decision_signature_memo(_, _), Memos),
    assertion(Before == After),
    assertion(Memos == 1).

test(a_shared_property_fact_is_no_candidate_pair, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_fixture_entity(fact, 'FACT-SHARED-SUBJECT', "Shared subject", active,
                          [fact_kind=subject, subject_key="api.shared"]),
    assert_fixture_entity(fact, 'FACT-SHARED-LIMIT', "Shared limit", active,
                          [fact_kind=property_value, subject_key="api.shared", property_key="rate_limit",
                           operator=eq, value_type=int, value_int=5,
                           claim_key="CLAIM-5555555555555555", claim_text="The shared limit is five"]),
    forall(member(Req, ['REQ-SHARED-P', 'REQ-SHARED-Q']),
           (   assert_fixture_entity(req, Req, "Shared limit requirement", open, []),
               kb_assert_relationship(constrains, Req, 'FACT-SHARED-SUBJECT', []),
               kb_assert_relationship(requires_property, Req, 'FACT-SHARED-LIMIT', [])
           )),
    kb_domain_contradiction_pairs_examined(Pairs),
    assertion(Pairs == 0),
    assertion(\+ req_conflict_witness('REQ-SHARED-P', 'REQ-SHARED-Q', _)).

:- end_tests(kb_decision_pairs).

ks_clear_changed_symbols :-
    retractall(kb:changed_symbol(_)),
    retractall(kb:changed_symbol_req(_, _)),
    retractall(kb:changed_symbol_loc(_, _, _, _, _)),
    retractall(kb:changed_symbol_kind(_, _)),
    retractall(kb:changed_symbol_callable(_)).

:- begin_tests(kb_changed_symbols, [cleanup(ks_clear_changed_symbols)]).

test(changed_symbols_count_unique_requirement_links, [setup(setup_kb), cleanup((ks_clear_changed_symbols, cleanup_kb))]) :-
    ks_entities(req, ['REQ-CH-1', 'REQ-CH-2']),
    ks_entities(test, ['TEST-CH']),
    ks_entities(symbol, ['SYM-CH-A', 'SYM-CH-K', 'SYM-CH-N', 'SYM-CH-T', 'SYM-CH-U']),
    ks_edges_of(implements, ['SYM-CH-A'-'REQ-CH-1', 'SYM-CH-K'-'REQ-CH-1']),
    ks_edges_of(executable_for, ['SYM-CH-T'-'TEST-CH']),
    forall(member(Symbol, ['SYM-CH-A', 'SYM-CH-K', 'SYM-CH-N', 'SYM-CH-T']), assertz(kb:changed_symbol(Symbol))),
    assertz(kb:changed_symbol_req('SYM-CH-A', 'REQ-CH-1')),
    assertz(kb:changed_symbol_req('SYM-CH-A', 'REQ-CH-2')),
    assertz(kb:changed_symbol_loc('SYM-CH-A', 'src/a.ts', 7, 3, 'alpha')),
    findall(Symbol-Count-File-Line-Col-Name,
            kb:changed_symbol_violation(Symbol, 3, Count, File, Line, Col, Name),
            Violations),
    findall(Symbol-Count, kb:changed_symbol_missing_req(Symbol, 2, Count), UnderTwo0),
    exclude(==('SYM-CH-K'-1), UnderTwo0, UnderTwo),
    assertion(Violations == ['SYM-CH-A'-2-'src/a.ts'-7-3-alpha, 'SYM-CH-K'-1-''-0-0-'',
                             'SYM-CH-N'-0-''-0-0-'']),
    assertion(UnderTwo == ['SYM-CH-N'-0]).


test(changed_linkless_non_behavioral_record_needs_no_link_unless_behavioral_kind, [setup(setup_kb), cleanup((ks_clear_changed_symbols, cleanup_kb))]) :-
    forall(member(Id-Role-Kind, ['SYM-RK-CONST'-config-variable, 'SYM-RK-TYPE'-'type-shape'-interface,
                                 'SYM-RK-NOKIND'-structural-none, 'SYM-RK-FN'-config-function,
                                 'SYM-RK-CLASS'-structural-class, 'SYM-RK-METHOD'-module-method,
                                 'SYM-RK-PROP'-config-property, 'SYM-RK-ACC'-config-accessor,
                                 'SYM-RK-ARROW'-config-variable, 'SYM-RK-BEH'-behavioral-variable]),
           (   assert_fixture_entity(symbol, Id, "Changed", active, [symbol_role=Role]),
               assertz(kb:changed_symbol(Id)),
               (   Kind == none -> true ; assertz(kb:changed_symbol_kind(Id, Kind)) )
           )),
    assertz(kb:changed_symbol_callable('SYM-RK-ARROW')),
    findall(Symbol, kb:changed_symbol_violation(Symbol, 1, 0, _, _, _, _), Violations0),
    sort(Violations0, Violations),
    assertion(Violations == ['SYM-RK-ACC', 'SYM-RK-ARROW', 'SYM-RK-BEH', 'SYM-RK-CLASS',
                             'SYM-RK-FN', 'SYM-RK-METHOD', 'SYM-RK-PROP']).

:- end_tests(kb_changed_symbols).

:- begin_tests(kb_symbol_coverage).

test(production_coverage_needs_a_matching_requirement_path, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(req, ['REQ-CV-S', 'REQ-CV-D', 'REQ-CV-SD']),
    ks_verification_req('REQ-CV-M', [
        '-SCOPE'-[property_key="verification_scope", operator=eq, value_string="end_to_end", polarity=require]
    ]),
    ks_verification_req('REQ-CV-M2', [
        '-SCOPE'-[property_key="verification_scope", operator=eq, value_string="end_to_end", polarity=require]
    ]),
    assert_fixture_entity(test, 'TEST-CV-M2', "Direct unit test", active, [verification_scope=unit]),
    ks_entities(symbol, ['SYM-CV-M2']),
    ks_edges_of(verified_by, ['REQ-CV-M2'-'TEST-CV-M2']),
    ks_edges_of(covered_by, ['SYM-CV-M2'-'TEST-CV-M2']),
    ks_entities(scenario, ['SCEN-CV-S', 'SCEN-CV-SD', 'SCEN-CV-M']),
    forall(member(Test, ['TEST-CV-S', 'TEST-CV-D', 'TEST-CV-SD']), ks_assert(test, Test)),
    assert_fixture_entity(test, 'TEST-CV-M', "Unit test", active, [verification_scope=unit]),
    ks_entities(symbol, ['SYM-CV-S', 'SYM-CV-D', 'SYM-CV-SD', 'SYM-CV-M', 'SYM-CV-NONE', 'SYM-CV-EXEC']),
    ks_edges_of(specified_by, ['REQ-CV-S'-'SCEN-CV-S', 'REQ-CV-SD'-'SCEN-CV-SD', 'REQ-CV-M'-'SCEN-CV-M']),
    ks_edges_of(validates, ['TEST-CV-S'-'SCEN-CV-S', 'TEST-CV-M'-'SCEN-CV-M']),
    ks_edges_of(verified_by, ['REQ-CV-D'-'TEST-CV-D', 'REQ-CV-SD'-'TEST-CV-SD', 'REQ-CV-M'-'TEST-CV-M']),
    ks_edges_of(covered_by, ['SYM-CV-S'-'TEST-CV-S', 'SYM-CV-D'-'TEST-CV-D',
                             'SYM-CV-SD'-'TEST-CV-SD', 'SYM-CV-M'-'TEST-CV-M']),
    ks_edges_of(executable_for, ['SYM-CV-EXEC'-'TEST-CV-S']),
    assert_raw_relationship(covered_by, 'SYM-CV-EXEC', 'TEST-CV-D'),
    findall(Symbol-Req, kb:production_symbol_covered_for_requirement(Symbol, Req), Covered0),
    msort(Covered0, Covered),
    findall(Symbol-Req, kb:symbol_has_req_coverage(Symbol, Req), Has0),
    msort(Has0, Has),
    assertion(Has == Covered),
    findall(Symbol, symbol_no_req_coverage(Symbol, _), Gaps0),
    msort(Gaps0, Gaps),
    findall(Symbol, kb:symbol_uncovered(Symbol), Uncovered0),
    msort(Uncovered0, Uncovered),
    findall(Symbol, production_symbol_untested(Symbol), Untested),
    assertion(Covered == ['SYM-CV-D'-'REQ-CV-D', 'SYM-CV-S'-'REQ-CV-S']),
    assertion(Gaps == ['SYM-CV-M', 'SYM-CV-M2', 'SYM-CV-NONE', 'SYM-CV-SD']),
    assertion(Uncovered == Gaps),
    assertion(Untested == ['SYM-CV-NONE']).

test(timestamps_coerce_to_one_atom) :-
    forall(member(Raw, ["2026-05-01"^^'http://www.w3.org/2001/XMLSchema#string',
                        literal(type(t, '2026-05-01')), '2026-05-01', "2026-05-01"]),
           (   findall(Atom, kb:coerce_timestamp_atom(Raw, Atom), Atoms),
               assertion(Atoms == ['2026-05-01'])
           )),
    findall(Atom, kb:coerce_timestamp_atom(20260501, Atom), Numbers),
    assertion(Numbers == ['20260501']).

test(evidence_fields_read_each_property_or_default_to_empty, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_raw_entity(fact, 'FACT-EV-FULL', [source="docs/ev.md", claim_key="CLAIM-EV",
                                              claim_text="Evidence text", canonical_key="ev(1)"]),
    assert_raw_entity(fact, 'FACT-EV-BARE', [title="Bare"]),
    assert_raw_entity(req, 'REQ-EV-FULL', [source="docs/req.md"]),
    assert_raw_entity(req, 'REQ-EV-BARE', [title="Bare"]),
    kb:fact_evidence_fields('FACT-EV-FULL', Source, ClaimKey, ClaimText, CanonicalKey),
    kb:fact_evidence_fields('FACT-EV-BARE', BareSource, BareKey, BareText, BareCanonical),
    kb:entity_evidence_source('REQ-EV-FULL', req, ReqSource),
    kb:entity_evidence_source('REQ-EV-BARE', req, BareReqSource),
    assertion([Source, ClaimKey, ClaimText, CanonicalKey]
              == ['docs/ev.md', 'CLAIM-EV', 'Evidence text', 'ev(1)']),
    assertion([BareSource, BareKey, BareText, BareCanonical] == ['', '', '', '']),
    assertion(ReqSource == 'docs/req.md'),
    assertion(BareReqSource == ''),
    assertion(\+ kb:entity_evidence_source('REQ-EV-MISSING', req, _)).

test(evidence_terms_become_atoms) :-
    findall(Atom,
            ( member(Raw, [plain, "text", "wrapped"^^'http://www.w3.org/2001/XMLSchema#string', f(x), 7]),
              kb:evidence_term_atom(Raw, Atom) ),
            Atoms),
    assertion(Atoms == [plain, text, wrapped, 'f(x)', '7']).

test(schema_scan_reads_only_schema_facts, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    Fields = [predicate_name="audit_rule", predicate_namespace="default", predicate_arity=1,
              argument_names=[actor], argument_types=[atom]],
    assert_raw_entity(fact, 'FACT-SCAN-SCHEMA', [fact_kind=predicate_schema|Fields]),
    assert_raw_entity(fact, 'FACT-SCAN-OTHER', [fact_kind=predicate|Fields]),
    findall(Id-Name-Arity, kb:predicate_schema_scan(Id, _, Name, Arity, _, _), Scanned),
    assertion(Scanned == ['FACT-SCAN-SCHEMA'-audit_rule-1]).

test(literal_atom_lists_need_proper_lists) :-
    assertion(\+ kb:normalize_literal_atom_list([a|_], _)),
    kb:normalize_literal_atom_list([a, "b", 3, 2.5], Atoms),
    assertion(Atoms == [a, b, '3', '2.5']).

test(term_integers_decode_each_form) :-
    findall(Integer,
            ( member(Raw, [4, '5', "6", "7"^^'http://www.w3.org/2001/XMLSchema#integer',
                           ("8"^^'http://www.w3.org/2001/XMLSchema#integer')^^'http://www.w3.org/2001/XMLSchema#integer']),
              kb:normalize_term_integer(Raw, Integer) ),
            Integers),
    assertion(Integers == [4, 5, 6, 7, 8]).

test(property_facts_follow_the_constrained_subject_once, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_fact('FACT-PF-SUBJECT-A', [fact_kind=subject, subject_key="pf.alpha"]),
    ks_fact('FACT-PF-SUBJECT-A2', [fact_kind=subject, subject_key="pf.alpha"]),
    ks_fact('FACT-PF-SUBJECT-B', [fact_kind=subject, subject_key="pf.beta"]),
    ks_fact('FACT-PF-ALPHA', [fact_kind=property_value, subject_key="pf.alpha", property_key="mode",
                              operator=eq, value_type=string, value_string="on"]),
    ks_fact('FACT-PF-BETA', [fact_kind=property_value, subject_key="pf.beta", property_key="mode",
                             operator=eq, value_type=string, value_string="off"]),
    ks_assert(req, 'REQ-PF'),
    ks_edges_of(constrains, ['REQ-PF'-'FACT-PF-SUBJECT-A', 'REQ-PF'-'FACT-PF-SUBJECT-A2']),
    ks_edges_of(requires_property, ['REQ-PF'-'FACT-PF-ALPHA', 'REQ-PF'-'FACT-PF-BETA']),
    findall(Key-Fact,
            kb:effective_req_property_fact('REQ-PF', Key, Fact, _, _, _, _, _, _, _, _, _),
            Facts),
    assertion(Facts == ['pf.alpha'-'FACT-PF-ALPHA', 'pf.alpha'-'FACT-PF-ALPHA']).

test(conflict_types_and_term_atoms_have_one_answer) :-
    findall(Type, kb:conflict_value_type(int, number, Type), Types),
    findall(Atom, kb:normalize_term_atom(literal(type(t, abc)), Atom), Atoms),
    assertion(Types == [number]),
    assertion(Atoms == [abc]).

test(real_bounds_are_not_integer_bounds) :-
    assertion(\+ kb:values_conflict(gt, 1.5, lt, 2.0, number)),
    assertion(kb:values_conflict(gt, 1, lt, 2, int)).

test(numeric_conflicts_answer_once_and_only_for_numeric_comparisons) :-
    findall(OpA-OpB,
            ( member(OpA-ValA-OpB-ValB, [eq-5-eq-6, eq-5-neq-5, neq-5-eq-5, lt-1-gt-2, lt-3-eq-5]),
              kb:values_conflict(OpA, ValA, OpB, ValB, int) ),
            Conflicts),
    assertion(Conflicts == [eq-eq, eq-neq, neq-eq, lt-gt, lt-eq]),
    findall(Case,
            ( member(Case-(OpA-ValA-OpB-ValB-Type),
                     [string-(lt-1-gt-2-string), operator-(includes-1-gt-2-int),
                      other-(lt-1-includes-2-int), value-(lt-a-gt-b-int)]),
              ks_outcome(kb:values_conflict(OpA, ValA, OpB, ValB, Type), Outcome),
              Outcome \== false ),
            Accepted),
    assertion(Accepted == []).

test(conflict_value_types_widen_only_numeric_pairs) :-
    findall(A-B-Type,
            ( member(A-B, [int-int, int-number, string-int, int-string, string-string]),
              kb:conflict_value_type(A, B, Type) ),
            Types),
    assertion(Types == [int-int-int, int-number-number, string-int-string,
                        int-string-int, string-string-string]).

test(removing_an_entity_keeps_a_built_index_count, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entities(req, ['REQ-RM-A', 'REQ-RM-B']),
    kb_rebuild_indexes,
    kb_retract_entity('REQ-RM-A'),
    ks_index_count(AfterOne),
    kb_retract_entity('REQ-RM-NEVER'),
    ks_index_count(AfterMissing),
    kb_retract_entity('REQ-RM-B'),
    ks_index_count(AfterLast),
    kb:kb_refresh_entity_index('REQ-RM-GONE'),
    ks_index_count(AfterRefresh),
    assertion(AfterRefresh == 0),
    ks_assert(req, 'REQ-RM-C'),
    retractall(kb:kb_index_entity_count(_)),
    kb_retract_entity('REQ-RM-C'),
    assertion(AfterOne == 1),
    assertion(AfterMissing == 1),
    assertion(AfterLast == 0),
    assertion(\+ kb:kb_index_entity_count(_)).

test(journaled_delete_runs_once_and_keeps_other_graphs, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    ks_assert(req, 'REQ-JDEL'),
    kb:entity_id_to_uri('REQ-JDEL', URI),
    rdf_assert(URI, 'urn:kibi:test:p', 'urn:kibi:test:o', 'urn:kibi:test:foreign'),
    findall(done, kb_retract_entity('REQ-JDEL', req, [id='REQ-JDEL']), Runs),
    (   rdf(URI, 'urn:kibi:test:p', 'urn:kibi:test:o', 'urn:kibi:test:foreign') -> Kept = true ; Kept = false ),
    rdf_unload_graph('urn:kibi:test:foreign'),
    kb_detach,
    assertion(Runs == [done]),
    assertion(Kept == true).

test(contradiction_checks_run_only_for_unskipped_requirements, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-STAGE-CHECK', "Checked", ReqProps),
    ks_entity_props('SYM-STAGE-CHECK', "Unchecked", SymProps),
    ks_stderr(kb_preview_upsert_contradiction(req, ReqProps, [], false), Checked),
    ks_stderr(kb_preview_upsert_contradiction(req, ReqProps, [], true), Skipped),
    ks_stderr(kb_preview_upsert_contradiction(symbol, SymProps, [], false), Other),
    findall(Text-Has,
            ( member(Text, [Checked, Skipped, Other]),
              ( sub_string(Text, _, _, _, "__KIBI_STAGE__:contradiction_check") -> Has = true ; Has = false ) ),
            Stages),
    Stages = [_-CheckedHas, _-SkippedHas, _-OtherHas],
    assertion([CheckedHas, SkippedHas, OtherHas] == [true, false, false]),
    findall(done, kb:kb_maybe_check_req_contradiction(symbol, 'SYM-STAGE-CHECK', false), Once),
    assertion(Once == [done]).

test(batches_need_a_known_skip_flag, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-BATCH-FLAG', "Flag", Props),
    ks_outcome(ks_stderr(kb_commit_upsert_batch([upsert(req, Props, [], maybe)], _), _), Outcome),
    assertion(Outcome == false),
    assertion(\+ kb_entity('REQ-BATCH-FLAG', _, _)).

test(proof_contracts_need_a_test_in_the_kb_graph, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    assert_raw_entity(test, 'TEST-RAW-CONTRACT', [proof_contract="{}"]),
    assert_raw_entity(req, 'REQ-RAW-CONTRACT', [proof_contract="{}"]),
    ks_assert(test, 'TEST-PLAIN-HERE'),
    Foreign = 'urn:kibi:test:foreign',
    rdf_assert('kb:entity/TEST-PLAIN-HERE', 'urn-kibi:type', "test"^^'http://www.w3.org/2001/XMLSchema#string', Foreign),
    rdf_assert('kb:entity/TEST-PLAIN-HERE', 'kb:proof_contract', "{}"^^'http://www.w3.org/2001/XMLSchema#string', Foreign),
    kb_query_proof_contracts(some('TEST-RAW-CONTRACT'), 5, 0, Raw),
    kb_query_proof_contracts(some('REQ-RAW-CONTRACT'), 5, 0, NotATest),
    kb_query_proof_contracts(some('TEST-PLAIN-HERE'), 5, 0, Elsewhere),
    rdf_unload_graph(Foreign),
    assertion(Raw == [['TEST-RAW-CONTRACT', test, [id='TEST-RAW-CONTRACT', proof_contract="{}"]]]),
    assertion(NotATest == []),
    assertion(Elsewhere == []).

test(legacy_proof_candidates_need_a_contract, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_attach_with_legacy([
        entity(test, 'TEST-LEGACY-A-NONE', "None", [title("None")]),
        entity(test, 'TEST-LEGACY-B-BARE', "Bare", [proof_contract="{}"])
    ]),
    kb_query_proof_contracts(none, 1, 0, Rows),
    ks_rows_ids(Rows, Ids),
    assertion(Ids == ['TEST-LEGACY-B-BARE']).

test(verification_semantics_come_from_the_requirement_verification_subject, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-VSUB'),
    ks_fact('FACT-VSUB-OTHER', [fact_kind=subject, subject_key="other.subject"]),
    ks_fact('FACT-VSUB-SCOPE', [fact_kind=property_value, subject_key="other.subject",
                                property_key="verification_scope", operator=eq,
                                value_type=string, value_string="end_to_end", polarity=require]),
    ks_edges_of(constrains, ['REQ-VSUB'-'FACT-VSUB-OTHER']),
    ks_edges_of(requires_property, ['REQ-VSUB'-'FACT-VSUB-SCOPE']),
    findall(Key-Expected, kb:required_test_semantic('REQ-VSUB', Key, Expected), Semantics),
    assertion(Semantics == []).

test(deprecated_adrs_without_a_successor, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_adr('ADR-NS-OLD', deprecated),
    ks_adr('ADR-NS-SUP', superseded),
    ks_adr('ADR-NS-REPLACED', deprecated),
    ks_adr('ADR-NS-NEW', accepted),
    ks_adr('ADR-NS-OK', accepted),
    ks_edges_of(supersedes, ['ADR-NS-NEW'-'ADR-NS-REPLACED']),
    include(deprecated_no_successor,
            ['ADR-NS-OLD', 'ADR-NS-SUP', 'ADR-NS-REPLACED', 'ADR-NS-NEW', 'ADR-NS-OK'], Lint),
    assertion(Lint == ['ADR-NS-OLD', 'ADR-NS-SUP']).

test(migration_copies_audits_from_the_change_log_only, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    ks_raw_triple('urn:kibi:audit/stray-1', 'urn:kibi:audit/operation',
                  "upsert"^^'http://www.w3.org/2001/XMLSchema#string'),
    ks_stderr(kb_save, _),
    ks_stderr(kb_migrate_legacy(Source, Target), _),
    kb_attach(Target),
    ks_audit_indexes(Indexes),
    (   rdf('urn:kibi:audit/stray-1', _, _) -> Stray = true ; Stray = false ),
    kb_detach,
    assertion(Indexes == [1, 2, 3]),
    assertion(Stray == false).

:- end_tests(kb_symbol_coverage).

:- begin_tests(kb_write_paths).

test(an_upsert_its_schema_refuses_says_so, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-NO-TITLE', "gone", Props0),
    selectchk(title=_, Props0, Props),
    catch(kb_commit_upsert(req, Props, [], true, _), Error, true),
    assertion(subsumes_term(error(validation_error(_), _), Error)),
    Error = error(validation_error(Message), _),
    assertion(Message == 'Entity REQ-NO-TITLE does not meet the schema rules for type req: property title is required'),
    assertion(\+ kb_entity('REQ-NO-TITLE', _, _)).

test(an_update_drops_the_index_rows_of_the_old_version, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_entity_props('REQ-REINDEX', "Zebra crossing", Old0),
    selectchk(source=_, Old0, Old1),
    kb_assert_entity(req, [source="src/old.md", tags=[alpha]|Old1]),
    assertion(kb:kb_index_tag(alpha, 'REQ-REINDEX')),
    assertion(kb:kb_index_source('src/old.md', 'REQ-REINDEX')),
    assertion(kb:kb_index_token(zebra, 'REQ-REINDEX')),
    ks_entity_props('REQ-REINDEX', "Yak path", New0),
    selectchk(source=_, New0, New1),
    kb_assert_entity(req, [source="src/new.md", tags=[beta]|New1]),
    findall(Tag, kb:kb_index_tag(Tag, 'REQ-REINDEX'), Tags),
    findall(Source, kb:kb_index_source(Source, 'REQ-REINDEX'), Sources),
    assertion(Tags == [beta]),
    assertion(Sources == ['src/new.md']),
    assertion(\+ kb:kb_index_token(zebra, 'REQ-REINDEX')),
    assertion(\+ kb:kb_index_token(old, 'REQ-REINDEX')),
    assertion(kb:kb_index_token(yak, 'REQ-REINDEX')),
    % A tag's words are search tokens too.
    assertion(kb:kb_index_token(beta, 'REQ-REINDEX')),
    assertion(\+ kb:kb_index_token(alpha, 'REQ-REINDEX')).

test(a_write_leaves_an_unbuilt_index_to_the_next_rebuild, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    retractall(kb:kb_index_entity_count(_)),
    ks_assert_req('REQ-UNBUILT'),
    assertion(\+ kb:kb_index_entity_count(_)),
    assertion(\+ kb:kb_index_entity('REQ-UNBUILT', _)),
    kb_entity_ids(Ids),
    assertion(Ids == ['REQ-UNBUILT']),
    assertion(kb:kb_index_entity_count(1)).

test(a_new_entity_beside_others_is_logged_as_created, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert_req('REQ-FIRST'),
    ks_assert_req('REQ-SECOND'),
    findall(Kind,
            ( changeset(_, upsert, 'REQ-SECOND', req-Props),
              memberchk(change_kind=Kind, Props) ),
            Kinds),
    assertion(Kinds == [created]).

test(a_journaled_relationship_marks_the_store_dirty, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    ks_assert(req, 'REQ-EDGE-A'),
    ks_assert(req, 'REQ-EDGE-B'),
    ks_saved_clean(journaled),
    kb_assert_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-B', []),
    assertion(kb:kb_dirty).

test(a_relationship_against_the_schema_is_a_type_error, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-WRONG-WAY'),
    ks_assert(symbol, 'SYM-WRONG-WAY'),
    catch(kb_assert_relationship(implements, 'REQ-WRONG-WAY', 'SYM-WRONG-WAY', []), Error, true),
    assertion(ks_caught(Error, error(type_error(relationship, implements), _))),
    assertion(\+ kb_relationship(implements, _, _)).

test(an_executable_symbol_keeps_its_other_relationships, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(symbol, 'SYM-EXEC-OTHER'),
    ks_assert(test, 'TEST-EXEC-OTHER'),
    ks_assert(adr, 'ADR-EXEC-OTHER'),
    kb_assert_relationship(executable_for, 'SYM-EXEC-OTHER', 'TEST-EXEC-OTHER', []),
    kb_assert_relationship(constrained_by, 'SYM-EXEC-OTHER', 'ADR-EXEC-OTHER', []),
    assertion(kb_relationship(constrained_by, 'SYM-EXEC-OTHER', 'ADR-EXEC-OTHER')).

test(relationships_are_read_from_the_kb_graph_only, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert(req, 'REQ-EDGE-A'),
    ks_assert(req, 'REQ-EDGE-B'),
    ks_foreign_edge(Foreign),
    findall(F-T, kb_relationship(relates_to, F, T), Edges),
    (   kb_relationship(relates_to, 'REQ-EDGE-A', 'REQ-EDGE-B') -> Bound = found ; Bound = none ),
    ks_foreign_edge_kept(Foreign, _),
    assertion(Edges == []),
    assertion(Bound == none).

test(index_verification_skips_the_recount_while_its_key_holds, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    ks_assert_req('REQ-VERIFIED'),
    kb_entity_ids(_),
    findall(Key, kb:kb_index_verified_key(Key), [Key]),
    % A row dropped behind the index's back stays dropped: the index is
    % neither recounted into a rebuild nor rebuilt while the key holds.
    retract(kb:kb_index_type(req, 'REQ-VERIFIED')),
    kb_entity_ids(_),
    assertion(\+ kb:kb_index_type(req, 'REQ-VERIFIED')),
    ks_assert_req('REQ-VERIFIED-2'),
    kb_entity_ids(_),
    findall(Next, kb:kb_index_verified_key(Next), Keys),
    assertion(Keys = [_]),
    assertion(Keys \== [Key]).

test(numbers_are_typed_only_under_their_keys) :-
    String = 'http://www.w3.org/2001/XMLSchema#string',
    Decimal = 'http://www.w3.org/2001/XMLSchema#decimal',
    kb:value_to_literal(value_number, 2.5, Number),
    assertion(Number == 2.5^^Decimal),
    kb:value_to_literal(title, 7, Seven),
    assertion(Seven == '7'^^String),
    kb:value_to_literal(value_number, "2.5", Text),
    assertion(Text == '2.5'^^String),
    kb:value_to_literal(title, "Plain", Plain),
    assertion(Plain == 'Plain'^^String).

test(property_tuples_default_and_read_the_value_type, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    % Legacy entities skip validation, so a property fact can lack its
    % value_type or the value field it names.
    ks_attach_with_legacy([
        entity(fact, 'FACT-UNTYPED', "Untyped",
               [fact_kind=property_value, subject_key=svc, property_key=limit, value_int=3]),
        entity(fact, 'FACT-TYPED', "Typed",
               [fact_kind=property_value, subject_key=svc, property_key=limit, value_type="int"])
    ]),
    kb:fact_property_tuple('FACT-UNTYPED', _, _, _, UntypedType, UntypedValue, _, _, _),
    kb:fact_property_tuple('FACT-TYPED', _, _, _, TypedType, TypedValue, _, _, _),
    kb_detach,
    assertion(UntypedType-UntypedValue == string-''),
    assertion(TypedType-TypedValue == int-'').

test(every_project_decision_schema_is_a_decision_signature, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    % The decision is found by name, after a non-key argument, and never
    % among the key arguments.
    forall(member(Id-Name-Names-Keys,
                  [ 'FACT-SCHEMA-GRANT'-"grant_rule"-[resource, decision]-[resource],
                    'FACT-SCHEMA-SHARE'-"share_rule"-[resource, note, decision]-[resource],
                    'FACT-SCHEMA-LOCK'-"lock_rule"-[resource, decision]-[resource, decision] ]),
           ( length(Names, Arity),
             length(Names, Count), length(Types, Count), maplist(=(atom), Types),
             assert_fixture_entity(fact, Id, "Decision schema", active, [
                 fact_kind=predicate_schema,
                 predicate_name=Name,
                 predicate_namespace="default",
                 predicate_arity=Arity,
                 argument_names=Names,
                 argument_types=Types,
                 key_arguments=Keys
             ]) )),
    kb:decision_signatures(Signatures),
    assertion(Signatures == [decision_signature(default, grant_rule, 2, [1], 2),
                             decision_signature(default, share_rule, 3, [1], 3),
                             decision_signature(default, permission_rule, 4, [1, 2, 3], 4)]).

test(every_conflicting_pair_has_its_own_witness, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb_cert_property('FACT-WIT-A1', 'REQ-WIT-A1', "alpha.svc", "limit", eq, int, 1, []),
    kb_cert_property('FACT-WIT-A2', 'REQ-WIT-A2', "alpha.svc", "limit", eq, int, 2, []),
    kb_cert_property('FACT-WIT-B1', 'REQ-WIT-B1', "beta.svc", "limit", eq, int, 1, []),
    kb_cert_property('FACT-WIT-B2', 'REQ-WIT-B2', "beta.svc", "limit", eq, int, 2, []),
    findall(Reqs, ( req_conflict_witness(_, _, Witness), Reqs = Witness.requirements ), Pairs0),
    msort(Pairs0, Pairs),
    assertion(Pairs == [['REQ-WIT-A1', 'REQ-WIT-A2'], ['REQ-WIT-B1', 'REQ-WIT-B2']]).

test(migration_reads_only_the_store_graph, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    % A triple already loaded into the staged store's graph is one the
    % source does not hold, so the copy is refused for it.
    ks_legacy_source(Source, Target),
    kb:journal_expected_graph_uri(Target, TargetGraph),
    kb:entity_id_to_uri('REQ-MIGRATE', Subject),
    rdf_assert(Subject, 'urn-kibi:foreign', "elsewhere", TargetGraph),
    ks_migration_error(Source, Target, Error),
    assertion(ks_caught(Error, error(migration_validation(triple_count, _, _), _))),
    Error = error(migration_validation(triple_count, Expected, Actual), _),
    assertion(Actual =:= Expected + 1).

test(migration_names_the_generation_after_the_process_and_time, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_legacy_source(Source, Target),
    get_time(Before),
    ks_stderr(kb_migrate_legacy(Source, Target), _),
    get_time(After),
    atom_concat(Target, '/CURRENT', Head),
    read_file_to_string(Head, Text, []),
    current_prolog_flag(pid, Pid),
    format(atom(Prefix), 'generation-~w-', [Pid]),
    sub_atom(Text, 0, PrefixLength, _, Prefix),
    sub_atom(Text, PrefixLength, _, 0, Rest),
    sub_atom(Rest, MillisLength, _, _, ':'),
    sub_atom(Rest, 0, MillisLength, _, MillisAtom),
    atom_number(MillisAtom, Millis),
    assertion(Millis >= floor(Before * 1000)),
    assertion(Millis =< ceiling(After * 1000)).

test(evidence_fields_keep_atoms_verbatim, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_attach_with_legacy([
        entity(fact, 'FACT-ATOM-SOURCE', "Atom source",
               [fact_kind=meta, source='docs/a b.md', claim_key='CLAIM-ATOM'])
    ]),
    kb:fact_evidence_fields('FACT-ATOM-SOURCE', Source, ClaimKey, ClaimText, CanonicalKey),
    kb_detach,
    assertion(Source-ClaimKey == 'docs/a b.md'-'CLAIM-ATOM'),
    assertion(ClaimText-CanonicalKey == ''-'').

test(numeric_conflicts_need_numbers) :-
    assertion(\+ kb:values_conflict(lt, abc, gt, 5, int)),
    assertion(\+ kb:values_conflict(lt, 3, gt, abc, int)),
    assertion(kb:values_conflict(lt, 3, gt, 5, int)).

test(integer_bounds_without_an_integer_between_conflict) :-
    assertion(kb:values_conflict(lt, 3, gt, 2, int)),
    assertion(\+ kb:values_conflict(lt, 3, gt, 2, number)),
    assertion(kb:values_conflict(lt, 2, gt, 3, number)).

test(only_numeric_values_compare_numerically) :-
    assertion(kb:same_value(int, 1, number, 1.0)),
    assertion(kb:same_value(string, "ab", string, "ab")),
    assertion(\+ kb:same_value(string, "ab", int, 1)),
    assertion(\+ kb:same_value(int, 1, string, "ab")).

test(req_predicate_memo_contract, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    kb:index_verification_key(req_predicates, Key),
    list_to_assoc([sentinel-[1-'REQ-SENTINEL']], Sentinel),
    retractall(kb:kb_req_predicate_memo(_, _)),
    assertz(kb:kb_req_predicate_memo(Key, Sentinel)),
    kb:req_predicate_index(Memo),
    assertion(Memo == Sentinel),
    retractall(kb:kb_req_predicate_memo(_, _)),
    assertz(kb:kb_req_predicate_memo(stale_key, Sentinel)),
    kb:req_predicate_index(Fresh),
    assertion(assoc_to_list(Fresh, [])),
    findall(K, kb:kb_req_predicate_memo(K, _), Keys),
    assertion(Keys == [Key]).

test(property_conflicts_need_compatible_units_and_types) :-
    assertion(kb:property_conflict(s, p, eq, int, 1, '', require, eq, int, 2, '', require, _)),
    assertion(\+ kb:property_conflict(s, p, eq, int, 1, 'GB', require, eq, int, 2, 'MB', require, _)),
    assertion(\+ kb:property_conflict(s, p, eq, string, "a", '', require, eq, int, 2, '', require, _)).

test(a_journaled_audit_event_records_its_time, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(_),
    get_time(Before),
    ks_assert(req, 'REQ-AUDIT-TIME'),
    get_time(After),
    kb:kb_graph(Graph),
    findall(Text, rdf(_, 'urn:kibi:audit/timestamp', Text^^_, Graph), [Text]),
    parse_time(Text, iso_8601, Stamp),
    assertion(Stamp >= floor(Before)),
    assertion(Stamp =< ceiling(After)).

test(a_reopened_journaled_store_continues_its_audit_numbering, [setup(cleanup_test_kb), cleanup(cleanup_test_kb)]) :-
    ks_journaled_attached(Dir),
    ks_assert(req, 'REQ-AUDIT-SEQ-1'),
    ks_assert(req, 'REQ-AUDIT-SEQ-2'),
    kb_detach,
    kb_attach(Dir),
    ks_assert(req, 'REQ-AUDIT-SEQ-3'),
    kb:kb_graph(Graph),
    findall(Sequence,
            ( rdf(Audit, 'urn:kibi:audit/operation', _, Graph),
              atomic_list_concat(Parts, '-', Audit),
              last(Parts, Last),
              atom_number(Last, Sequence)
            ),
            Sequences0),
    msort(Sequences0, Sequences),
    assertion(Sequences == [1, 2, 3]).

test(saving_a_journaled_store_needs_no_attachment) :-
    assertion(\+ kb:kb_attached(_)),
    assertion(kb:kb_save_journaled).

test(a_legacy_temp_snapshot_is_named_after_the_process_and_time) :-
    get_time(Before),
    kb:temp_rdf_file('/store', File),
    get_time(After),
    current_prolog_flag(pid, Pid),
    format(atom(Prefix), '/store/kb.rdf.tmp.~w.', [Pid]),
    atom_concat(Prefix, MillisAtom, File),
    atom_number(MillisAtom, Millis),
    assertion(Millis >= floor(Before * 1000)),
    assertion(Millis =< ceiling(After * 1000)).

test(a_legacy_snapshot_holds_only_the_store_graph, [setup(setup_kb), cleanup(cleanup_kb)]) :-
    test_kb_dir(Dir),
    ks_assert_req('REQ-SNAPSHOT'),
    ks_foreign_edge_free(Foreign),
    kb_save,
    ks_foreign_edge_kept(Foreign, _),
    atom_concat(Dir, '/kb.rdf', DataFile),
    read_file_to_string(DataFile, Saved, []),
    assertion(sub_string(Saved, _, _, _, "REQ-SNAPSHOT")),
    assertion(\+ sub_string(Saved, _, _, _, "foreign-only")).

:- end_tests(kb_write_paths).

%% ks_foreign_edge_free(-Edge)
% A triple about an entity outside the store, held in another graph.
ks_foreign_edge_free(rdf(Subject, 'urn-kibi:title', "foreign-only", 'urn:kibi:test:foreign')) :-
    kb:entity_id_to_uri('REQ-FOREIGN-ONLY', Subject),
    rdf_assert(Subject, 'urn-kibi:title', "foreign-only", 'urn:kibi:test:foreign').
