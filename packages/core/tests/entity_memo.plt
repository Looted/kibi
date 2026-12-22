% The decoded-entity memo serves every entity looked up in one graph
% generation and nothing from an older one.
:- begin_tests(entity_memo).

:- use_module('../src/kb.pl').
:- use_module(library(semweb/rdf11)).
:- use_module(library(filesex), [delete_directory_and_contents/1]).

setup_store(Dir) :-
    tmp_file(kibi_entity_memo, Dir),
    make_directory(Dir),
    directory_file_path(Dir, 'storage.json', Marker),
    setup_call_cleanup(
        open(Marker, write, Stream),
        write(Stream, '{"format":"kibi.rdf-journal.v1"}'),
        close(Stream)),
    kb_attach(Dir).

cleanup_store(Dir) :-
    catch(kb_detach, _, true),
    catch(delete_directory_and_contents(Dir), _, true).

add_entity(Graph, I) :-
    format(atom(Uri), 'kb:entity/REQ-memo-~d', [I]),
    format(atom(Id), 'REQ-memo-~d', [I]),
    rdf_assert(Uri, kb:type, req^^xsd:string, Graph),
    rdf_assert(Uri, kb:id, Id^^xsd:string, Graph).

look_up(Count) :-
    forall(between(1, Count, I),
           ( format(atom(Id), 'REQ-memo-~d', [I]),
             once(kb_entity(Id, _, _)) )).

memo_size(Size) :-
    aggregate_all(count, kb:kb_entity_props_memo(_, _), Size).

% A bounded first-in-first-out memo misses every lookup of a repeated pass over
% more entities than its bound, so the memo keeps all of them.
test(memo_keeps_every_looked_up_entity_until_a_write,
     [setup(setup_store(Dir)), cleanup(cleanup_store(Dir))]) :-
    kb:kb_graph(Graph),
    rdf_transaction(forall(between(1, 5000, I), add_entity(Graph, I))),
    look_up(5000),
    memo_size(Full),
    look_up(5000),
    memo_size(AfterSecondPass),
    assertion(Full == 5000),
    assertion(AfterSecondPass == 5000),
    % Any change to the graph drops what was decoded before it.
    rdf_assert('kb:entity/REQ-memo-1', kb:title, renamed^^xsd:string, Graph),
    once(kb_entity('REQ-memo-1', _, Props)),
    memo_size(AfterWrite),
    assertion(memberchk(title=_, Props)),
    assertion(AfterWrite == 1).

:- end_tests(entity_memo).
