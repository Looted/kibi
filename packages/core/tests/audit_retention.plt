% Compaction of a journaled store keeps the whole audit history.
:- begin_tests(audit_retention).

:- use_module('../src/kb.pl').
:- use_module(library(semweb/rdf11)).
:- use_module(library(filesex), [delete_directory_and_contents/1]).

setup_store(Dir) :-
    tmp_file(kibi_audit_retention, Dir),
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

audit_triples(Triples) :-
    findall(S-P-O,
            (   rdf(S, P, O),
                sub_atom(S, 0, _, _, 'urn:kibi:audit/')
            ),
            Unsorted),
    sort(Unsorted, Triples).

% Far more events than one compaction interval of ordinary work records.
record_events(Count) :-
    kb:kb_graph(Graph),
    rdf_transaction(forall(between(1, Count, I), record_event(Graph, I))).

record_event(Graph, I) :-
    format(atom(Event), 'urn:kibi:audit/event-~d', [I]),
    rdf_assert(Event, 'urn:kibi:audit/operation', upsert^^xsd:string, Graph),
    rdf_assert(Event, 'urn:kibi:audit/timestamp',
               '2026-01-01T00:00:00Z'^^xsd:string, Graph).

test(compaction_never_removes_audit_triples,
     [setup(setup_store(Dir)), cleanup(cleanup_store(Dir))]) :-
    kb_assert_entity(req, [
        id='REQ-audited',
        title="Audited requirement",
        status=open,
        created_at="2026-01-01T00:00:00Z",
        updated_at="2026-01-01T00:00:00Z",
        source="test://audit_retention.plt"
    ]),
    record_events(6000),
    kb_save,
    audit_triples(Before),
    length(Before, Count),
    assertion(Count >= 12000),
    kb_storage_compact,
    audit_triples(AfterCompaction),
    kb_storage_compact_if_needed,
    kb_detach,
    kb_attach(Dir),
    audit_triples(AfterReattach),
    assertion(AfterCompaction == Before),
    assertion(AfterReattach == Before).

:- end_tests(audit_retention).
