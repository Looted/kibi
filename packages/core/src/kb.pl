% Module: kb
% Core Knowledge Base module with RDF persistence and audit logging
:- module(kb, [
    kb_attach/1,
    kb_detach/0,
    kb_save/0,
    kb_sync_checkpoint/0,
    kb_storage_status/1,
    kb_storage_compact/0,
    kb_storage_compact_if_needed/0,
    kb_storage_export/1,
    kb_migrate_legacy/2,
    with_kb_mutex/1,
    kb_use_core_module/1,
    kb_assert_entity/2,
    kb_assert_entity_no_audit/2,
    kb_commit_upsert/5,
    kb_commit_upsert_batch/2,
    kb_commit_upsert_batch/3,
    kb_preview_upsert_contradiction/3,
    kb_preview_upsert_contradiction/4,
    kb_log_entity_upsert/3,
    kb_retract_entity/1,
    kb_retract_entity/3,
    kb_retract_entity_relationships/1,
    kb_retract_relationship/3,
    kb_retract_all_relationships/0,
    kb_entities_by_tag/2,
    kb_indexed_sources/1,
    kb_query_entities/8,
    kb_query_entities/9,
    kb_search_entities/6,
    kb_relationship_edges/3,
    kb_negative_path_facts/2,
    kb_list_search_candidates/5,
    kb_list_search_candidates/6,
    kb_entity_ids/1,
    kb_rebuild_indexes/0,
    kb_entity/3,
    kb_entity_summary/3,
    kb_entities_by_source/2,
    kb_entities_in_source/2,
    kb_assert_relationship/4,
    kb_assert_relationships_reporting/2,
    kb_query_proof_contracts/4,
    kb_assert_relationship_no_audit/4,
    kb_retract_relationship_no_audit/3,
    kb_log_relationship_upsert/4,
    kb_relationship/3,
    symbol_owns_requirement/2,
    kb_domain_contradiction_pairs_examined/1,
    scenario_verified_by_test/2,
    requirement_test_fallback_allowed/1,
    test_satisfies_requirement_semantics/2,
    production_symbol_covered_for_requirement/2,
    production_symbol_untested/1,
    executable_test_symbol/1,
    mixed_role_symbol/1,
    transitively_implements/2,
    transitively_depends/2,
    impacted_by_change/2,
    affected_symbols/2,
    coverage_gap/2,
    untested_symbols/1,
    stale/2,
    orphaned/1,
    conflicting/2,
    deprecated_still_used/2,
    current_adr/1,
    superseded_by/2,
    adr_chain/2,
    deprecated_no_successor/1,
    symbol_no_req_coverage/2,
    linkless_non_behavioral_symbol/1,
    changed_symbol_no_req_coverage/2,
    predicate_schema/6,
    predicate_schema_keys/4,
    predicate_fact/5,
    canonical_property_tuple/9,
    contradicting_reqs/3,
    req_conflict_witness/3,
    check_req_contradiction/1,
    normalize_term_atom/2,
    normalize_term_atom_list/2,
    normalize_literal_atom_list/2,
    changeset/4, % Export for testing
    kb_uri/1
]).

:- use_module(library(semweb/rdf11)).
:- use_module(library(semweb/rdf_persistency)).
:- use_module(library(persistency)).
:- use_module(library(thread)).
:- use_module(library(prolog_wrap), [wrap_predicate/4]).
:- use_module(library(filesex)).
:- use_module(library(readutil)).
:- use_module(library(sha), [sha_hash/3, hash_atom/2]).
:- use_module(library(http/json)).
:- use_module(library(aggregate), [aggregate_all/3]).
:- use_module(library(lists), [sum_list/2, subtract/3, intersection/3]).
:- use_module(library(ordsets)).
:- use_module(library(assoc), [list_to_assoc/2, get_assoc/3]).
:- use_module(library(pairs), [group_pairs_by_key/2, pairs_values/2]).
:- use_module(library(solution_sequences), [distinct/1, limit/2, offset/2, order_by/2]).
:- use_module('../schema/entities.pl', [entity_type/1, entity_property/3, required_property/2]).
:- use_module('../schema/relationships.pl', [relationship_type/1, valid_relationship/3]).
:- use_module('units.pl', [canonical_quantity/6]).
:- use_module('symbol_classification.pl', [non_behavioral_role/1, behavioral_kind/1]).
:- use_module('intervals.pl', [numeric_constraints_satisfiable/2]).
:- use_module('../schema/validation.pl', [validate_entity/2, entity_refusal/3, validate_relationship/3]).

% Constants
kb_uri('urn-kibi:').

% RDF namespace for KB entities and relationships
:- kb_uri(URI), rdf_register_prefix(kb, URI).
:- rdf_register_prefix(xsd, 'http://www.w3.org/2001/XMLSchema#').
:- rdf_meta
    kb_entity(?, ?, ?),
    kb_relationship(?, ?, ?).

% Persistent audit log declaration
:- persistent
    changeset(timestamp:atom, operation:atom, entity_id:atom, data:any).

% Dynamic facts to track KB state
:- dynamic kb_attached/1.
:- dynamic kb_audit_db/1.
:- dynamic kb_graph/1.
:- dynamic kb_attached_snapshot/1.
:- dynamic kb_storage_mode/1.           % legacy | journaled
:- dynamic kb_persistency_directory/1.
:- dynamic kb_commit_sequence/1.
:- dynamic kb_generation/1.
:- dynamic kb_legacy_sentinel_stamp/1.
:- dynamic kb_audit_sequence/1.
:- dynamic kb_dirty/0.
% Rebuildable read indexes. RDF remains authoritative; a dirty marker causes
% the next unbound discovery query to rebuild these daemon-lifetime indexes.
:- dynamic kb_index_dirty/0.
:- dynamic kb_index_entity/2.
:- dynamic kb_index_type/2.
:- dynamic kb_index_tag/2.
:- dynamic kb_index_source/2.
:- dynamic kb_index_token/2.
:- dynamic kb_index_entity_count/1.
:- dynamic kb_index_triple_count/1.
% Read memo for per-entity property lists, valid only for the recorded
% Graph-Generation key of kb_store_generation/1.
:- dynamic kb_entity_props_memo/2.
:- dynamic kb_entity_props_memo_key/1.
:- dynamic kb_decision_signature_memo/2.
:- dynamic kb_req_predicate_memo/2.
:- dynamic kb_req_subject_memo/2.
:- dynamic kb_contradiction_witness_memo/2.
:- dynamic kb_consistency_memo/3.
:- dynamic kb_predicate_schema_memo/2.
:- dynamic kb_requirement_proof_memo/3.
:- dynamic kb_requirement_ladder_memo/3.
:- dynamic kb_test_receipt_memo/4.
:- dynamic kb_status_source_index_memo/2.
:- dynamic kb_scenario_feasibility_memo/3.
:- dynamic kb_property_fact_index/7.
:- dynamic kb_search_ids_memo/4.
:- dynamic kb_query_ids_memo/3.
:- dynamic kb_index_verified_key/1.
:- dynamic entity/4.  % Support legacy .pl file format (Type, Id, Title, Props)

%% kb_attach(+Directory)
% Attach to a KB directory.  New stores use SWI's journaled RDF persistence;
% unmarked directories retain the legacy RDF/XML path for migration and
% backwards-compatible temporary KBs.
% Creates directory if it doesn't exist.
kb_attach(Directory) :-
    (   kb_attached(_)
    ->  throw(error(permission_error(attach, kb, Directory), kb_attach/1))
    ;   true
    ),
    % Ensure directory exists
    (   exists_directory(Directory)
    ->  true
    ;   make_directory_path(Directory)
    ),
    (   journaled_store(Directory)
    ->  kb_attach_journaled(Directory)
    ;   kb_attach_legacy(Directory)
    ).

journaled_store(Directory) :-
    atom_concat(Directory, '/storage.json', Marker),
    exists_file(Marker),
    catch(
        read_file_to_string(Marker, Contents, []),
        _,
        fail
    ),
    sub_string(Contents, _, _, _, "kibi.rdf-journal.v1").

kb_attach_journaled(Directory) :-
    % kb_attach/1 has created Directory, and rdf_attach_db/2 creates the
    % rdf directory inside it.
    atom_concat(Directory, '/rdf', PersistencyDirectory),
    % rdf_persistency owns the database lock for the lifetime of the engine.
    % A failed attach throws a structured store_locked term carrying the
    % ownership journal (if any) so callers can surface the holder or take
    % over when the holder is provably dead.
    % mutalog-disable-next-line literal: the load concurrency changes how fast the store loads, not what it holds
    AttachOptions = [access(read_write), silent(true), concurrency(4)],
    catch(rdf_attach_db(PersistencyDirectory, AttachOptions),
          error(permission_error(_, _, _), Original),
          kb_throw_store_locked(PersistencyDirectory, Directory, Original)),
    catch(kb_write_lock_owner(Directory), _, true),
    % Create RDF graph name from directory.  Do not unload a graph here:
    % rdf_attach_db has already restored it from its snapshot/journal.  A
    % staged migration can have been atomically moved after the graph was
    % first persisted, so accept the single restored graph URI as well.
    journal_graph_uri(Directory, GraphURI),
    kb_repair_duplicate_triples(Directory, GraphURI),
    read_journal_metadata(Directory, Generation, Sequence),
    assert(kb_attached(Directory)),
    assert(kb_graph(GraphURI)),
    assert(kb_storage_mode(journaled)),
    assert(kb_persistency_directory(PersistencyDirectory)),
    assert(kb_generation(Generation)),
    assert(kb_commit_sequence(Sequence)),
    assert(kb_attached_snapshot(journal_snapshot(Generation, Sequence))),
    retractall(kb_dirty),
    initialize_journal_audit_sequence(GraphURI),
    atom_concat(Directory, '/kb.rdf', SentinelFile),
    current_data_stamp(SentinelFile, SentinelStamp),
    assert(kb_legacy_sentinel_stamp(SentinelStamp)),

    load_kb_pl_files(Directory),
    kb_rebuild_indexes.

%% kb_repair_duplicate_triples(+Directory, +GraphURI)
% A snapshot written while rdf_db still held reindexed triples that its
% garbage collector had not reclaimed holds each of them twice (see
% kb_flush_journals/1), so loading it gives rdf/4 two copies of every such
% triple. Kibi before this repair wrote such snapshots, so a store on disk can
% carry them. The repair keeps one copy of each duplicated triple, writes a
% clean snapshot, says so on stderr and records it in .kibi-store-repair.json
% for kb_status and kibi doctor. A repair that fails leaves the store as it
% loaded.
%
% Comparing every triple costs more than loading them on a large store, and
% only loading a snapshot can double a triple, so the check runs once for each
% snapshot: a clean one is recorded by the name, size and time of its files.
kb_repair_duplicate_triples(Directory, GraphURI) :-
    catch(check_snapshot_duplicates(Directory, GraphURI), Error,
          print_message(warning, Error)).

check_snapshot_duplicates(Directory, GraphURI) :-
    snapshot_stamp(Directory, Stamp),
    (   checked_snapshot(Directory, Stamp),
        \+ pending_store_repair(Directory, _)
    ->  true
    ;   repair_duplicate_triples(Directory, GraphURI)
    ).

% The snapshot files of the store, as text that changes when one is rewritten.
snapshot_stamp(Directory, Stamp) :-
    atom_concat(Directory, '/rdf', PersistencyDirectory),
    findall(File-Size-Time,
            ( directory_member(PersistencyDirectory, File,
                               [recursive(true), extensions([trp])]),
              size_file(File, Size),
              time_file(File, Time) ),
            Files0),
    msort(Files0, Files),
    format(string(Stamp), '~q', [Files]).

checked_snapshot_path(Directory, Path) :-
    atom_concat(Directory, '/.kibi-snapshot-checked', Path).

checked_snapshot(Directory, Stamp) :-
    checked_snapshot_path(Directory, Path),
    exists_file(Path),
    read_file_to_string(Path, Stamp, []).

% A record that cannot be written only means the next attach checks again.
record_checked_snapshot(Directory) :-
    snapshot_stamp(Directory, Stamp),
    checked_snapshot_path(Directory, Path),
    (   Stamp == "[]"
    ->  true
    ;   catch(setup_call_cleanup(open(Path, write, Stream),
                                 write(Stream, Stamp),
                                 close(Stream)),
              error(_, _),
              true)
    ).

% It compares the graph's own triples, which rdf/4 answers copy by copy.
% rdf/3 cannot tell: once rdf_db has built its duplicate administration,
% which it does in a long-lived engine, rdf/3 answers the copies of a freshly
% loaded snapshot too, until the administration catches up.
repair_duplicate_triples(Directory, GraphURI) :-
    findall(S-P-O, rdf(S, P, O, GraphURI), Triples),
    msort(Triples, Sorted),
    duplicated_triples(Sorted, Duplicated, 0, Extra),
    (   Duplicated == []
    ->  (   pending_store_repair(Directory, Pending)
        ->  finish_store_repair(Directory, Pending)
        ;   retry_given_up_repair(Directory)
        ->  true
        ;   record_checked_snapshot(Directory)
        )
    ;   length(Triples, Loaded),
        length(Duplicated, Repaired),
        % Written before the change, so an attach that follows a crash
        % between the change and the snapshot still writes both. A repair
        % already pending keeps its record, with the attempts it counts.
        (   pending_store_repair(Directory, _)
        ->  true
        ;   write_pending_store_repair(Directory, Loaded, Repaired, Extra)
        ),
        rdf_transaction(
            forall(member(S-P-O, Duplicated),
                   ( rdf_retractall(S, P, O, GraphURI),
                     rdf_assert(S, P, O, GraphURI) ))),
        pending_store_repair(Directory, Written),
        finish_store_repair(Directory, Written)
    ).

% Writes the clean snapshot of a repair that is already in the journal, then
% reports it. A flush may keep the journal instead of writing a snapshot, or
% throw: the snapshot on disk then still holds the copies, so the pending record
% stays and a later attach tries again. After store_repair_attempts/1 attempts
% the record says Kibi gave up, so that kb_status and kibi doctor report it,
% and no attach flushes again. The repair is reported once: the retries only
% write.
finish_store_repair(Directory, Repair) :-
    get_dict(gaveUp, Repair, true),
    !,
    forget_rewritten_store_repair(Directory, Repair).
finish_store_repair(Directory, Repair) :-
    repair_attempts(Repair, Made),
    Attempt is Made + 1,
    pending_store_repair_path(Directory, Pending),
    % Counted before the flush, so an attempt that dies in it counts too.
    write_json_replacing(Pending, Repair.put(attempts, Attempt)),
    catch(kb_flush_journals([]), Error, print_message(warning, Error)),
    (   get_dict(reported, Repair, true)
    ->  true
    ;   report_store_repair(Directory, Repair)
    ),
    (   \+ store_journal_left(Directory)
    ->  delete_file(Pending),
        forget_given_up_repair(Directory)
    ;   store_repair_attempts(Limit),
        Attempt < Limit
    ->  write_json_replacing(Pending,
                             Repair.put(_{attempts:Attempt, reported:true}))
    ;   give_up_store_repair(Directory, Repair.put(attempts, Attempt))
    ).

store_repair_attempts(5).

repair_attempts(Repair, Made) :-
    (   get_dict(attempts, Repair, Made), integer(Made)
    ->  true
    ;   Made = 0
    ).

% The snapshot stamp tells a later attach whether the files were rewritten.
% Once the journal is replayed the graph holds every triple once, so only a
% second copy of the record, kept beside the pending one, still says that the
% snapshot on disk holds the copies after someone deletes the pending record.
give_up_store_repair(Directory, Repair) :-
    snapshot_stamp(Directory, Stamp),
    pending_store_repair_path(Directory, Pending),
    get_time(Now),
    stamp_date_time(Now, NowUTC, 'UTC'),
    format_time(atom(At), '%FT%TZ', NowUTC),
    GivenUp = Repair.put(_{reported:true, gaveUp:true,
                           snapshot:Stamp, at:At}),
    given_up_repair_path(Directory, Kept),
    write_json_replacing(Kept, GivenUp),
    write_json_replacing(Pending, GivenUp),
    format(user_error,
           'kibi: gave up rewriting the snapshot of branch store ~w after ~d attempts; its journal keeps the repair. Check the free space and permissions of the store, then delete ~w to try again.~n',
           [Directory, Repair.attempts, Pending]).

% A later save that wrote a snapshot wrote a clean one.
forget_rewritten_store_repair(Directory, Repair) :-
    snapshot_stamp(Directory, Stamp),
    (   get_dict(snapshot, Repair, Stamp)
    ->  true
    ;   pending_store_repair_path(Directory, Pending),
        delete_file(Pending),
        forget_given_up_repair(Directory)
    ).

% Someone deleted the pending record of a repair Kibi gave up on, to have it
% tried again: while the snapshot it gave up on is still the one on disk, the
% repair is pending again, with its attempts counted afresh. Fails when there
% is nothing to retry.
retry_given_up_repair(Directory) :-
    given_up_repair_path(Directory, Kept),
    read_repair_record(Kept, Repair),
    snapshot_stamp(Directory, Stamp),
    get_dict(snapshot, Repair, Stamp),
    del_dict(gaveUp, Repair, _, Retried),
    pending_store_repair_path(Directory, Pending),
    write_json_replacing(Pending, Retried.put(attempts, 0)),
    pending_store_repair(Directory, Written),
    finish_store_repair(Directory, Written).

forget_given_up_repair(Directory) :-
    given_up_repair_path(Directory, Kept),
    (   exists_file(Kept)
    ->  delete_file(Kept)
    ;   true
    ).

given_up_repair_path(Directory, Path) :-
    atom_concat(Directory, '/.kibi-store-repair.given-up.json', Path).

report_store_repair(Directory, Repair) :-
    format(user_error,
           'kibi: repaired branch store ~w: removed ~D duplicate copies of ~D triples (~D loaded)~n',
           [Directory, Repair.removedCopies, Repair.duplicatedTriples,
            Repair.loadedTriples]),
    write_store_repair(Directory, Repair).

store_journal_left(Directory) :-
    atom_concat(Directory, '/rdf', PersistencyDirectory),
    directory_member(PersistencyDirectory, _,
                     [recursive(true), extensions([jrn])]),
    !.

pending_store_repair_path(Directory, Path) :-
    atom_concat(Directory, '/.kibi-store-repair.pending.json', Path).

% The repair a crash left unreported; a record that cannot be read is none.
pending_store_repair(Directory, Repair) :-
    pending_store_repair_path(Directory, Path),
    read_repair_record(Path, Repair).

read_repair_record(Path, Repair) :-
    exists_file(Path),
    catch(setup_call_cleanup(open(Path, read, Stream),
                             json_read_dict(Stream, Repair),
                             close(Stream)),
          error(_, _),
          fail),
    is_dict(Repair),
    get_dict(loadedTriples, Repair, _),
    get_dict(duplicatedTriples, Repair, _),
    get_dict(removedCopies, Repair, _).

write_pending_store_repair(Directory, Loaded, Repaired, Extra) :-
    pending_store_repair_path(Directory, Path),
    write_json_replacing(Path,
                         _{loadedTriples:Loaded,
                           duplicatedTriples:Repaired,
                           removedCopies:Extra}).

% duplicated_triples(+Sorted, -Duplicated, +Extra0, -Extra): the triples that
% occur more than once in Sorted, each once, and the number of extra copies.
duplicated_triples([], [], Extra, Extra).
duplicated_triples([T, T|Rest], [T|Duplicated], Extra0, Extra) :-
    !,
    skip_copies(T, Rest, Remaining, Extra0, Extra1),
    duplicated_triples(Remaining, Duplicated, Extra1, Extra).
duplicated_triples([_|Rest], Duplicated, Extra0, Extra) :-
    duplicated_triples(Rest, Duplicated, Extra0, Extra).

% skip_copies(+T, +List, -Rest, +Extra0, -Extra): drops the further copies of
% T that start List, and adds to Extra0 every copy of T after the first.
skip_copies(T, [T|Rest], Remaining, Extra0, Extra) :-
    !,
    Extra1 is Extra0 + 1,
    skip_copies(T, Rest, Remaining, Extra1, Extra).
skip_copies(_, Rest, Rest, Extra0, Extra) :-
    Extra is Extra0 + 1.

kb_store_repair_path(Directory, Path) :-
    atom_concat(Directory, '/.kibi-store-repair.json', Path).

write_store_repair(Directory, Repair) :-
    kb_store_repair_path(Directory, Path),
    get_time(Now),
    stamp_date_time(Now, NowUTC, 'UTC'),
    format_time(atom(At), '%FT%TZ', NowUTC),
    write_json_replacing(Path, Repair.put(at, At)).

write_json_replacing(Path, Dict) :-
    atom_concat(Path, '.tmp', TmpPath),
    setup_call_cleanup(
        open(TmpPath, write, Stream),
        json_write_dict(Stream, Dict, []),
        (close(Stream), rename_file(TmpPath, Path))).

% rdf_persistency names a graph's journal and snapshot files after the graph
% URI, percent-encoding every character except ASCII letters, digits and `_`,
% so a `/`, `-` or `.` takes three bytes.  A file name over the file system's
% 255-byte limit makes the journal write throw inside SWI's RDF monitor, and
% SWI-Prolog 10.0.2 aborts the whole process on an exception there ("invalid
% term_t ... out of range").  A store whose file:// URI would encode to a name
% that, with the longest suffix rdf_persistency adds (`.trp.new`), exceeds the
% limit uses a short digest-based graph URI instead; every other store keeps
% the file:// URI it always had.
journal_expected_graph_uri(Directory, Expected) :-
    atom_concat('file://', Directory, FileURI),
    (   journal_file_name_fits(FileURI)
    ->  Expected = FileURI
    ;   sha_hash(Directory, Hash, [algorithm(sha1)]),
        hash_atom(Hash, Digest),
        atom_concat('urn:kibi:store:', Digest, Expected)
    ).

% The longest file rdf_persistency derives from a graph name is
% `<encoded name>.trp.new` (8 bytes of suffix), so the encoded name may take
% at most 255 - 8 bytes.
journal_file_name_fits(GraphURI) :-
    atom_codes(GraphURI, Codes),
    foldl(journal_encoded_length, Codes, 0, Length),
    Length =< 247.

% Bounds rdf_persistency's url_to_filename/2 encoding from above: ASCII
% letters, digits and `_` take one byte, a newline six (`%0D%0A`) and any
% other character at most three (a space, written as `+`, takes one).
journal_encoded_length(Code, Length0, Length) :-
    (   (   Code =:= 0'_
        ;   Code < 128, code_type(Code, alnum)
        )
    ->  Length is Length0 + 1
    ;   Code =:= 0'\n
    ->  Length is Length0 + 6
    ;   Length is Length0 + 3
    ).

journal_graph_uri(Directory, GraphURI) :-
    journal_expected_graph_uri(Directory, Expected),
    forall(( rdf_graph(Graph),
             Graph \== Expected,
             \+ journal_file_name_fits(Graph) ),
           merge_graph(Graph, Expected)),
    (   rdf_graph(Expected)
    ->  GraphURI = Expected
    ;   rdf_graph_property(Graph, triples(Triples)),
        Triples > 0
    ->  GraphURI = Graph
    ;   GraphURI = Expected
    ).

% A store restored under a graph URI whose snapshot file name does not fit
% (written before the short URIs, at a path whose name encodes to 248-251
% bytes) could append to its journal but never write a snapshot.  Its triples
% move to the short graph in one transaction, each once, and the old graph is
% unloaded, which deletes its files.  A move cut off before the unload is
% finished by the next attach, which finds every triple already moved.
merge_graph(From, To) :-
    rdf_transaction(
        forall(rdf(S, P, O, From),
               (   rdf(S, P, O, To)
               ->  true
               ;   rdf_assert(S, P, O, To)
               ))),
    rdf_unload_graph(From).

kb_attach_legacy(Directory) :-
    % Create RDF graph name from directory
    atom_concat('file://', Directory, GraphURI),
    % If a graph with this URI is already present, unload it to avoid duplicates.
    (   rdf_graph(GraphURI)
    ->  rdf_unload_graph(GraphURI)
    ;   true
    ),
    % Load existing RDF data if present
    atom_concat(Directory, '/kb.rdf', DataFile),
    (   exists_file(DataFile)
    ->  rdf_load(DataFile, [graph(GraphURI), silent(true)])
    ;   true
    ),
    current_data_stamp(DataFile, SnapshotStamp),
    % Set up audit log - only attach if not already attached
    atom_concat(Directory, '/audit.log', AuditLog),
    (   db_attached(AuditLog)
    ->  true  % Already attached
    ;   % Close the journal stream after each write.  The default `flush`
        % mode retains an exclusive write lock for the lifetime of a
        % long-running MCP process and blocks writers in other runtimes.
        db_attach(AuditLog, [sync(close)])
    ),
    % Track attachment state
    assert(kb_attached(Directory)),
    assert(kb_audit_db(AuditLog)),
    assert(kb_graph(GraphURI)),
    assert(kb_storage_mode(legacy)),
    assert(kb_attached_snapshot(SnapshotStamp)),

    % Load legacy .pl entity files if present
    load_kb_pl_files(Directory),
    kb_rebuild_indexes.


%% Store lock ownership journal.
% rdf_persistency holds the branch-store lock while an engine is attached, but
% records nothing about the holder. The journal bridges that gap: kibi writes
% who attached (pid, workspace, boot id, started at) next to the lock so a
% later store_locked failure can surface the holder and self-heal when the
% holder is provably dead (crash, kill, removed worktree).

kb_lock_owner_path(Directory, Path) :-
    atom_concat(Directory, '/.kibi-lock-owner.json', Path).

kb_write_lock_owner(Directory) :-
    kb_lock_owner_path(Directory, Path),
    current_prolog_flag(pid, Pid),
    boot_id('/proc/sys/kernel/random/boot_id', BootId),
    get_time(Now),
    stamp_date_time(Now, NowUTC, 'UTC'),
    format_time(atom(StartedAt), '%FT%TZ', NowUTC),
    atom_concat(Path, '.tmp', TmpPath),
    setup_call_cleanup(
        open(TmpPath, write, Stream),
        json_write_dict(Stream,
                        _{pid:Pid,
                          workspaceRoot:Directory,
                          bootId:BootId,
                          startedAt:StartedAt},
                        []),
        (close(Stream), rename_file(TmpPath, Path))).

% The first line of File, or "" where the system keeps no boot id there.
boot_id(File, BootId) :-
    catch(( read_file_to_string(File, BootIdRaw, []),
            split_string(BootIdRaw, "\r\n", "", [BootId|_]) ),
          _,
          BootId = "").

% Only kb_detach/0 calls it, for an attached journaled store; an owner file
% that was never written is nothing to remove.
kb_remove_lock_owner :-
    kb_attached(Directory),
    kb_lock_owner_path(Directory, Path),
    catch(delete_file(Path), _, true).

kb_throw_store_locked(PersistencyDirectory, Directory, Original) :-
    kb_lock_owner_path(Directory, Path),
    % No ownership journal (or an unreadable one) leaves the owner empty.
    catch(read_file_to_string(Path, OwnerJson, []), _, OwnerJson = ""),
    term_string(Original, OriginalText),
    throw(error(permission_error(attach, kb_store, Directory),
                kb_store_locked(OwnerJson, PersistencyDirectory, OriginalText))).

%% kb_detach
% Safely detach from KB without persisting pending changes.
% Call kb_save/0 explicitly before kb_detach/0 when durability is required.
kb_detach :-
    % Every step is a no-op when nothing is attached, so detaching an
    % unattached KB needs no separate guard.
    (   kb_storage_mode(journaled)
    ->  catch(kb_flush_journals([min_size(16384)]), _, true),
        catch(rdf_detach_db, _, true),
        catch(kb_remove_lock_owner, _, true)
    ;   true
    ),
    % Unload RDF graph from memory to prevent duplication on reattach
    (   kb_graph(GraphURI)
    ->  rdf_unload_graph(GraphURI)
    ;   true
    ),
    (   db_attached(_)
    ->  catch(db_detach, _, true)
    ;   true
    ),
    % Clear state
    retractall(kb_attached(_)),
    retractall(kb_audit_db(_)),
    retractall(kb_graph(_)),
    retractall(kb_attached_snapshot(_)),
    retractall(kb_storage_mode(_)),
    retractall(kb_persistency_directory(_)),
    retractall(kb_commit_sequence(_)),
    retractall(kb_generation(_)),
    retractall(kb_legacy_sentinel_stamp(_)),
    retractall(kb_audit_sequence(_)),
    retractall(kb_dirty),
    retractall(kb_index_dirty),
    retractall(kb_index_verified_key(_)),
    retractall(kb_entity_props_memo(_, _)),
    retractall(kb_entity_props_memo_key(_)),
    retractall(kb_decision_signature_memo(_, _)),
    retractall(kb_req_predicate_memo(_, _)),
    retractall(kb_req_subject_memo(_, _)),
    retractall(kb_contradiction_witness_memo(_, _)),
    retractall(kb_consistency_memo(_, _, _)),
    retractall(kb_predicate_schema_memo(_, _)),
    retractall(kb_requirement_proof_memo(_, _, _)),
    retractall(kb_requirement_ladder_memo(_, _, _)),
    retractall(kb_test_receipt_memo(_, _, _, _)),
    retractall(kb_status_source_index_memo(_, _)),
    retractall(kb_scenario_feasibility_memo(_, _, _)),
    retractall(kb_property_fact_index(_, _, _, _, _, _, _)),
    retractall(kb_search_ids_memo(_, _, _, _)),
    retractall(kb_query_ids_memo(_, _, _)),
    retractall(kb_index_entity(_, _)),
    retractall(kb_index_type(_, _)),
    retractall(kb_index_tag(_, _)),
    retractall(kb_index_source(_, _)),
    retractall(kb_index_token(_, _)),
    retractall(kb_index_entity_count(_)),
    retractall(kb_index_triple_count(_)).

%% kb_save
% Save RDF graph and sync audit log to disk
kb_save :-
    (   kb_storage_mode(journaled)
    ->  kb_save_journaled
    ;   kb_attached(Directory)
    ->  with_kb_mutex(with_kb_file_lock(Directory, kb_save_legacy_locked(Directory)))
    ;   true
    ).

with_kb_file_lock(Directory, Goal) :-
    atom_concat(Directory, '/kb.lock', LockFile),
    setup_call_cleanup(
        open(LockFile, append, LockStream, [lock(write)]),
        call(Goal),
        close(LockStream)
    ).

kb_save_legacy_locked(Directory) :-
    atom_concat(Directory, '/kb.rdf', DataFile),
    temp_rdf_file(Directory, TempFile),
    catch(
        (
            ensure_snapshot_current(DataFile),
            kb_stage(snapshot_save),
            save_rdf_snapshot(TempFile),
            % The audit log is attached with sync(close), so every audit
            % write is already on disk when this stage is reported.  Keep
            % the durable RDF rename after it: the temporary snapshot can be
            % discarded if an audit-stage failure occurs, so a failed commit
            % cannot publish new RDF state.
            kb_stage(audit_sync),
            kb_stage(snapshot_save),
            rename_file(TempFile, DataFile),
            current_data_stamp(DataFile, UpdatedStamp),
            retractall(kb_attached_snapshot(_)),
            assert(kb_attached_snapshot(UpdatedStamp))
        ),
        Error,
        (
            cleanup_temp_file(TempFile),
            throw(Error)
        )
    ).

% Journaled stores never rewrite kb.rdf on the hot path.  SWI's monitor
% appends RDF edits to a per-source journal; flushing with min_size(16384)
% makes a compact binary snapshot only after a journal reaches 16 MiB.
kb_save_journaled :-
    (   kb_attached(Directory)
    ->  with_kb_mutex(kb_save_journaled_locked(Directory))
    ;   true
    ).

%% kb_sync_checkpoint
% Publish compiler freshness even when a successful sync has no RDF delta.
% The commit sequence remains the durable ordering boundary used by status;
% shutdown still uses kb_save/0 and therefore does not mint phantom commits.
kb_sync_checkpoint :-
    kb_mark_dirty,
    kb_save_journaled.

%% kb_flush_journals(+Options)
% rdf_flush_journals/1, written while no triple is reindexed.  A snapshot
% written while SWI-Prolog's rdf_db holds reindexed triples that its garbage
% collector has not reclaimed can contain each of those triples twice, and
% every later load then returns both copies.  rdf_db's background collector
% can also start reindexing (optimizing its hash tables) while the snapshot is
% being written, so it is held for the write, and the store is collected and
% optimized in this thread first.  When that cannot finish, the journal is
% kept instead: loading a journal never doubles a triple, and a later save
% writes the snapshot.  Only a write that makes a snapshot pays for this.
kb_flush_journals(Options) :-
    (   snapshot_due(Options)
    ->  with_background_rdf_gc_held(
            (   collect_store_garbage
            ->  rdf_flush_journals(Options)
            ;   true
            ))
    ;   rdf_flush_journals(Options)
    ).

% with_background_rdf_gc_held(:Goal): runs Goal while rdf_db's background
% garbage-collection thread waits on kb_rdf_gc_hold.  The thread takes the
% signal between two collections, so this waits for it to finish the one it
% is running.  A thread that does not answer within ten seconds (or that does
% not exist yet) is not waited for; when it answers later it passes the
% released mutex at once.  Inside a hold this thread already has, Goal runs
% as it is.
:- meta_predicate with_background_rdf_gc_held(0).
with_background_rdf_gc_held(Goal) :-
    thread_self(Me),
    (   catch(mutex_property(kb_rdf_gc_hold, status(locked(Me, _))), _, fail)
    ->  call(Goal)
    ;   catch(thread_property('__rdf_GC', status(running)), _, fail)
    ->  Ref = gc_hold(Me),
        setup_call_cleanup(
            mutex_lock(kb_rdf_gc_hold),
            ( catch(thread_signal('__rdf_GC',
                                  ( thread_send_message(Me, rdf_gc_held(Ref)),
                                    with_mutex(kb_rdf_gc_hold, true) )),
                    _, true),
              ignore(thread_get_message(Me, rdf_gc_held(Ref), [timeout(10)])),
              call(Goal) ),
            mutex_unlock(kb_rdf_gc_hold))
    ;   call(Goal)
    ).

% rdf_gc/0 repeats until nothing is left to collect or optimize, which never
% happens while another thread's open query holds the generation a triple was
% reindexed in.  This gives such a reader about a second, and then fails,
% saying on stderr that the snapshot waits for a later save.
collect_store_garbage :-
    collect_store_garbage(50).

collect_store_garbage(Rounds) :-
    rdf_db:rdf_gc_info_(Info),
    arg(2, Info, Garbage),
    arg(3, Info, Reindexed),
    arg(4, Info, Optimizable),
    (   Garbage + Reindexed + Optimizable =:= 0
    ->  true
    ;   Rounds =:= 0
    ->  format(user_error,
               'kibi: kept the store journal instead of writing a snapshot: ~D reindexed and ~D garbage triples are not yet reclaimed; a later save writes it~n',
               [Reindexed, Garbage]),
        fail
    ;   rdf_db:rdf_gc(_),
        rdf_db:rdf_gc_info_(After),
        (   After == Info
        ->  sleep(0.02)
        ;   true
        ),
        Next is Rounds - 1,
        collect_store_garbage(Next)
    ).

% True when rdf_flush_journals(Options) would write a snapshot for a graph:
% without min_size(KB) for any graph with a journal, and with it only for a
% journal of KB or more.
snapshot_due(Options) :-
    rdf_journal_file(_Graph, JournalFile),
    exists_file(JournalFile),
    (   memberchk(min_size(KB), Options)
    ->  size_file(JournalFile, Size),
        Size / 1024 >= KB
    ;   true
    ),
    !.

kb_save_journaled_locked(Directory) :-
    ensure_journal_sentinel_current(Directory),
    (   kb_dirty
    ->  kb_stage(journal_flush),
        % mutalog-disable-next-line goal_true,literal: this only folds a journal of 16 MiB or more into a snapshot; the store holds the same triples either way
        kb_flush_journals([min_size(16384)]),
        next_journal_commit(Generation, Sequence),
        write_journal_head(Directory, Generation, Sequence),
        retractall(kb_attached_snapshot(_)),
        assert(kb_attached_snapshot(journal_snapshot(Generation, Sequence))),
        retractall(kb_dirty)
    ;   true
    ).

kb_mark_dirty :-
    (kb_dirty -> true ; assertz(kb_dirty)).

kb_mark_index_dirty :-
    (kb_index_dirty -> true ; assertz(kb_index_dirty)).

drop_entity_index_rows(Id) :-
    retractall(kb_index_entity(Id, _)),
    retractall(kb_index_type(_, Id)),
    retractall(kb_index_tag(_, Id)),
    retractall(kb_index_source(_, Id)),
    retractall(kb_index_token(_, Id)).

% Only a built index (one with a recorded entity count, which only
% kb_rebuild_indexes/0 records) is kept up to date.
% kb_ensure_indexes/0 rebuilds an unbuilt or dirty index from scratch, so an
% update to a dirty one is harmless and none is needed for an unbuilt one.
kb_refresh_entity_index(Id) :-
    (   kb_index_entity_count(Count)
    ->  (kb_index_entity(Id, _) -> Before = 1 ; Before = 0),
        drop_entity_index_rows(Id),
        (   once(kb_entity_raw(Id, Type, Props))
        ->  index_entity_row(Id, Type, Props),
            After = 1
        ;   After = 0
        ),
        NextCount is max(0, Count - Before + After),
        retractall(kb_index_entity_count(_)),
        assertz(kb_index_entity_count(NextCount))
    ;   true
    ).

kb_remove_entity_index(Id) :-
    (   kb_index_entity_count(Count)
    ->  (   kb_index_entity(Id, _)
        ->  NextCount is max(0, Count - 1)
        ;   NextCount = Count
        ),
        drop_entity_index_rows(Id),
        retractall(kb_index_entity_count(_)),
        assertz(kb_index_entity_count(NextCount))
    ;   true
    ).

% A journaled attach records the sentinel stamp, and only an attached store
% is saved.
ensure_journal_sentinel_current(Directory) :-
    atom_concat(Directory, '/kb.rdf', SentinelFile),
    current_data_stamp(SentinelFile, CurrentStamp),
    kb_legacy_sentinel_stamp(ExpectedStamp),
    (   CurrentStamp == ExpectedStamp
    ->  true
    ;   throw(error(permission_error(save, kb, stale_snapshot), kb_save/0))
    ).

next_journal_commit(Generation, Sequence) :-
    (   kb_generation(Generation)
    ->  true
    ;   Generation = 'generation-1',
        assert(kb_generation(Generation))
    ),
    (   kb_commit_sequence(CurrentSequence)
    ->  Sequence is CurrentSequence + 1
    ;   Sequence = 1
    ),
    retractall(kb_commit_sequence(_)),
    assert(kb_commit_sequence(Sequence)).

read_journal_metadata(Directory, Generation, Sequence) :-
    atom_concat(Directory, '/CURRENT', HeadFile),
    % A head that exists but cannot be read is an error, not a fresh store.
    (   exists_file(HeadFile),
        read_file_to_string(HeadFile, Contents, []),
        split_string(Contents, ':\n\r', ' \t', Parts),
        Parts = [GenerationString, SequenceString|_],
        atom_string(Generation, GenerationString),
        number_string(Sequence, SequenceString)
    ->  true
    ;   Generation = 'generation-1',
        Sequence = 0
    ).

write_journal_head(Directory, Generation, Sequence) :-
    atom_concat(Directory, '/CURRENT.tmp', TempFile),
    atom_concat(Directory, '/CURRENT', HeadFile),
    setup_call_cleanup(
        open(TempFile, write, Stream, [encoding(utf8)]),
        format(Stream, '~w:~w~n', [Generation, Sequence]),
        close(Stream)
    ),
    rename_file(TempFile, HeadFile).

%% kb_storage_status(-Status)
% Return a compact operational view without scanning the RDF graph.
kb_storage_status(Status) :-
    kb_storage_mode(Mode),
    kb_attached(Directory),
    (kb_generation(Generation) -> true ; Generation = unknown),
    (kb_commit_sequence(Sequence) -> true ; Sequence = 0),
    journal_bytes(Directory, JournalBytes),
    Status = _{
        mode: Mode,
        directory: Directory,
        generation: Generation,
        sequence: Sequence,
        journalBytes: JournalBytes
    }.

journal_bytes(Directory, Bytes) :-
    (   kb_persistency_directory(_PersistencyDirectory)
    ->  (   findall(Size,
                    ( rdf_journal_file(_Graph, JournalFile),
                      size_file(JournalFile, Size) ),
                Sizes),
            sum_list(Sizes, Bytes)
        )
    ;   atom_concat(Directory, '/audit.log', AuditLog),
        (exists_file(AuditLog) -> size_file(AuditLog, Bytes) ; Bytes = 0)
    ).

%% kb_storage_compact
kb_storage_compact :-
    % mutalog-disable-next-line goal_true: a legacy store records no journal sentinel stamp, so the save inside the compaction fails for it as well
    kb_storage_mode(journaled),
    kb_attached(Directory),
    with_kb_mutex((
        kb_storage_compact_locked(Directory),
        snapshot_written
    )).

% kb_flush_journals/1 keeps the journal when it cannot write a clean snapshot,
% so an explicit compaction that left a journal says so instead of passing.
snapshot_written :-
    (   snapshot_due([])
    ->  throw(error(resource_error(kb_store_snapshot),
                    context(kb_storage_compact/0,
                            'the store journal was kept and no snapshot was written; the data is safe, run the compaction again later')))
    ;   true
    ).

%% kb_storage_compact_if_needed
% Compact only when the live journal has crossed the 16 MiB idle-compaction
% threshold.  The engine invokes this predicate after the client queue drains;
% ordinary writes only append durable journal records and never rewrite a
% snapshot on the hot path.
kb_storage_compact_if_needed :-
    kb_storage_mode(journaled),
    kb_attached(Directory),
    with_kb_mutex((
        journal_bytes(Directory, JournalBytes),
        (   journal_needs_compaction(JournalBytes)
        ->  kb_storage_compact_locked(Directory)
        ;   true
        )
    )).

journal_needs_compaction(JournalBytes) :-
    JournalBytes >= 16777216.

kb_storage_compact_locked(Directory) :-
    % A caller may explicitly compact immediately after a low-level mutation
    % that has not gone through kb_save/0. Publish that dirty transaction
    % first so CURRENT never points at an older commit sequence.
    kb_save_journaled_locked(Directory),
    % mutalog-disable-next-line literal: an unbound option names no option, so [_] flushes every journal too
    kb_flush_journals([]),
    (   kb_generation(Generation) -> true ; Generation = 'generation-1' ),
    (   kb_commit_sequence(Sequence) -> true ; Sequence = 0 ),
    write_journal_head(Directory, Generation, Sequence).

%% kb_storage_export(+TargetDirectory)
% Export a journaled branch to the legacy RDF/XML shape without changing the
% active store.  The human-readable audit export is intentionally derived.
kb_storage_export(TargetDirectory) :-
    kb_graph(GraphURI),
    make_directory_path(TargetDirectory),
    atom_concat(TargetDirectory, '/kb.rdf', TargetFile),
    rdf_save(TargetFile,
             [graph(GraphURI), base_uri('urn-kibi:'), namespaces([kb, xsd])]),
    atom_concat(TargetDirectory, '/audit.log', AuditFile),
    setup_call_cleanup(
        open(AuditFile, write, Stream, [encoding(utf8)]),
        export_audit_events(Stream, GraphURI),
        close(Stream)
    ).

%% kb_migrate_legacy(+SourceDirectory, +TargetDirectory)
% Copy a legacy RDF/audit graph into a fresh journaled directory.  The caller
% publishes the staged directory atomically; this predicate deliberately
% leaves the source untouched on failure.
kb_migrate_legacy(SourceDirectory, TargetDirectory) :-
    kb_attached(SourceDirectory),
    kb_storage_mode(legacy),
    % Hold the legacy branch lock for the complete import and audit copy so a
    % pre-cutover writer cannot change the source between validation and
    % publication.
    with_kb_file_lock_nowait(
        SourceDirectory,
        kb_migrate_legacy_locked(SourceDirectory, TargetDirectory)
    ).

% Migration is a cutover operation, not a background writer.  Never leave a
% CLI/engine request blocked indefinitely behind an old MCP process that still
% owns the legacy lock; surface the lock owner to the caller so it can stop the
% old client and retry.  Ordinary legacy saves retain their blocking lock
% semantics for compatibility.
with_kb_file_lock_nowait(Directory, Goal) :-
    atom_concat(Directory, '/kb.lock', LockFile),
    setup_call_cleanup(
        open(LockFile, append, LockStream, [lock(write), wait(false)]),
        call(Goal),
        close(LockStream)
    ).

kb_migrate_legacy_locked(_SourceDirectory, TargetDirectory) :-
    kb_graph(SourceGraph),
    findall(
        t(S, P, O),
        (   rdf(S, P, O, SourceGraph),
            \+ audit_resource(S)
        ),
        Triples
    ),
    findall(c(TS, Op, Entity, Data),
            changeset(TS, Op, Entity, Data),
            Audits),
    length(Triples, TripleCount),
    length(Audits, AuditCount),
    kb_detach,
    make_directory_path(TargetDirectory),
    write_journal_marker(TargetDirectory),
    kb_attach(TargetDirectory),
    kb_graph(TargetGraph),
    forall(member(t(S, P, O), Triples), rdf_assert(S, P, O, TargetGraph)),
    assert_migration_audits(Audits, 1),
    kb_mark_dirty,
    validate_migrated_graph(TargetGraph, TripleCount, AuditCount),
    kb_save_journaled,
    kb_detach.

% The target holds the source triples it was given plus whatever the staged
% store already held, so its triples are exactly the source's when their count
% is: comparing the count is comparing the triples.
validate_migrated_graph(Graph, ExpectedTriples, ExpectedAudits) :-
    findall(
        t(S, P, O),
        (   rdf(S, P, O, Graph),
            \+ audit_resource(S)
        ),
        Triples
    ),
    length(Triples, ActualTriples),
    (   ActualTriples =:= ExpectedTriples
    ->  true
    ;   throw(error(migration_validation(triple_count, ExpectedTriples, ActualTriples),
                    kb_migrate_legacy/2))
    ),
    findall(Audit,
            rdf(Audit, 'urn:kibi:audit/operation', _, Graph),
            AuditResources),
    length(AuditResources, ActualAudits),
    (   ActualAudits =:= ExpectedAudits
    ->  true
    ;   throw(error(migration_validation(audit_count, ExpectedAudits, ActualAudits),
                    kb_migrate_legacy/2))
    ),
    % Re-run the schema and relationship invariants before publication. This
    % catches missing required fields and dangling edges while the staged
    % generation is still disposable.
    findall(
        problem(Id, Type),
        (   kb_entity(Id, Type, Props),
            normalize_migration_props(Type, Props, ValidationProps),
            \+ validate_entity(Type, ValidationProps)
        ),
        EntityProblems
    ),
    (   EntityProblems == []
    ->  true
    ;   throw(error(migration_validation(entity_schema, EntityProblems),
                    kb_migrate_legacy/2))
    ),
    findall(
        problem(RelType, FromId, ToId),
        (   relationship_type(RelType),
            kb_relationship(RelType, FromId, ToId),
            (   \+ once(kb_entity(FromId, _, _))
            ;   \+ once(kb_entity(ToId, _, _))
            ;   once(kb_entity(FromId, FromType, _)),
                once(kb_entity(ToId, ToType, _)),
                \+ validate_relationship(RelType, FromType, ToType)
            )
        ),
        RelationshipProblems
    ),
    (   RelationshipProblems == []
    ->  true
    ;   throw(error(migration_validation(relationships, RelationshipProblems),
                    kb_migrate_legacy/2))
    ).

assert_migration_audits([], _).
assert_migration_audits([c(TS, Op, Entity, Data)|Rest], Index) :-
    kb_assert_audit_event_with_timestamp(TS, Op, Entity, Data, Index),
    NextIndex is Index + 1,
    assert_migration_audits(Rest, NextIndex).

% Fields outside the current schema are left out: they stay in the copied
% graph, but an older schema version's extension that the validator no longer
% models must not reject an otherwise valid entity. Required and currently
% typed fields are still validated.
normalize_migration_props(Type, Props, NormalizedProps) :-
    findall(Key=Normalized,
            (   member(Key=Raw, Props),
                once(entity_property(Type, Key, Kind)),
                structured_literal_value(Raw, Value),
                normalize_migration_kind(Kind, Value, Normalized)
            ),
            NormalizedProps).

% Legacy RDF reads intentionally preserve typed literal wrappers for the
% public query API.  Validation, however, needs the schema-level value (atom,
% string, number, boolean, or list) that an upsert would have received.  Use
% the entity schema as the decoder instead of maintaining another list of
% fields that can drift as the schema evolves.  A value that does not decode
% to its kind is passed on unchanged, so validate_entity/2 rejects it rather
% than the entity escaping validation.
normalize_migration_kind(atom, Value, Normalized) :-
    !,
    normalize_term_atom(Value, Normalized).
normalize_migration_kind(Kind, Value, Normalized) :-
    memberchk(Kind, [string, uri, datetime]),
    !,
    migration_string(Value, Normalized).
normalize_migration_kind(Kind, Value, Normalized) :-
    memberchk(Kind, [integer, number]),
    ( atom(Value) ; string(Value) ),
    atom_number(Value, Number),
    !,
    Normalized = Number.
normalize_migration_kind(_, Value, Value).

migration_string(Value, Value) :- string(Value), !.
migration_string(Value, String) :- atom(Value), !, atom_string(Value, String).
migration_string(Value, String) :- term_string(Value, String).

% Resource is an RDF subject, so always an atom.
audit_resource(Resource) :-
    sub_atom(Resource, 0, _, _, 'urn:kibi:audit/').

write_journal_marker(Directory) :-
    atom_concat(Directory, '/storage.json', Marker),
    setup_call_cleanup(
        open(Marker, write, Stream, [encoding(utf8)]),
        format(Stream,
               '{"format":"kibi.rdf-journal.v1","schemaVersion":1}~n',
               []),
        close(Stream)
    ),
    get_time(Now),
    Millis is floor(Now * 1000),
    current_prolog_flag(pid, Pid),
    format(atom(Generation), 'generation-~w-~w', [Pid, Millis]),
    atom_concat(Directory, '/CURRENT', HeadFile),
    setup_call_cleanup(
        open(HeadFile, write, HeadStream, [encoding(utf8)]),
        format(HeadStream, '~w:0~n', [Generation]),
        close(HeadStream)
    ).

export_audit_events(Stream, GraphURI) :-
    forall(
        rdf(Audit, 'urn:kibi:audit/operation', Operation, GraphURI),
        (
            rdf(Audit, 'urn:kibi:audit/timestamp', Timestamp, GraphURI),
            rdf(Audit, 'urn:kibi:audit/entity', Entity, GraphURI),
            rdf(Audit, 'urn:kibi:audit/data', Data, GraphURI),
            format(Stream, 'changeset(~q, ~q, ~q, ~q).~n',
                   [Timestamp, Operation, Entity, Data])
        )
    ).

temp_rdf_file(Directory, TempFile) :-
    get_time(Timestamp),
    Millis is floor(Timestamp * 1000),
    current_prolog_flag(pid, Pid),
    format(atom(TempFile), '~w/kb.rdf.tmp.~w.~w', [Directory, Pid, Millis]).

% Only an attached legacy store is saved, so the KB graph is always known.
save_rdf_snapshot(TargetFile) :-
    kb_graph(GraphURI),
    rdf_save(TargetFile, [graph(GraphURI), base_uri('urn-kibi:'), namespaces([kb, xsd])]).

cleanup_temp_file(TempFile) :-
    catch(delete_file(TempFile), _, true).

current_data_stamp(DataFile, missing) :-
    \+ exists_file(DataFile),
    !.
current_data_stamp(DataFile, stamp(MTime, Size)) :-
    time_file(DataFile, MTime),
    size_file(DataFile, Size).

% A legacy attach records the snapshot stamp, and only an attached store is
% saved or written.
ensure_snapshot_current(DataFile) :-
    kb_attached_snapshot(ExpectedStamp),
    current_data_stamp(DataFile, CurrentStamp),
    (   ExpectedStamp == CurrentStamp
    ->  true
    ;   throw(error(permission_error(save, kb, stale_snapshot), kb_save/0))
    ).

%% kb_use_core_module(+File)
% Load into user the core module File that sits next to this module, so a
% client of a shared engine loads the engine's own copy, never its own. File
% is one of the modules clients call; loading any other file would run it.
kb_use_core_module(File) :-
    (   kb_client_module(File)
    ->  true
    ;   throw(error(domain_error(kibi_core_module, File), kb_use_core_module/1))
    ),
    module_property(kb, file(Own)),
    file_directory_name(Own, Directory),
    directory_file_path(Directory, File, Path),
    user:use_module(Path).

kb_client_module('certificates.pl').
kb_client_module('certificate_check.pl').
kb_client_module('checks.pl').
kb_client_module('status.pl').
kb_client_module('discovery.pl').
kb_client_module('requirement_proof.pl').
kb_client_module('code_certificates.pl').
kb_client_module('claim_obligations.pl').
kb_client_module('domain_subjects.pl').
kb_client_module('semantic_quality.pl').

%% with_kb_mutex(+Goal)
% Execute Goal with KB mutex protection for thread safety.
with_kb_mutex(Goal) :-
    with_mutex(kb_lock, Goal).

% Run a journaled RDF mutation atomically and only mark the branch dirty after
% the transaction commits.  A failed validation/contradiction check therefore
% cannot make a later shutdown publish a phantom commit sequence.  Preserve a
% pre-existing dirty bit for callers that intentionally batch several writes
% before an explicit kb_save/0.
kb_run_journaled_mutation(Goal) :-
    (   kb_dirty
    ->  rdf_transaction(Goal)
    ;   catch(rdf_transaction(Goal), Error, (retractall(kb_dirty), throw(Error)))
    ),
    kb_mark_dirty.

%% load_kb_pl_files(+Directory)
% Load legacy .pl entity files from the KB directory.
% These files use entity/4 format: entity(Type, Id, Title, Props).
load_kb_pl_files(Directory) :-
    catch(abolish(entity/4), _, true),
    dynamic(entity/4),
    retractall(entity(_, _, _, _)),
    directory_files(Directory, Files),
    forall(
        (
            member(File, Files),
            sub_atom(File, _, 3, 0, '.pl'),
            \+ memberchk(File, ['entities.pl', 'relationships.pl', 'validation.pl'])
        ),
        (
            atom_concat(Directory, '/', Prefix),
            atom_concat(Prefix, File, FullPath),
            catch(consult(FullPath), Error, (print_message(warning, Error), fail))
        )
    ).

%% kb_assert_entity(+Type, +Properties)
% Assert an entity into the KB with audit logging.
% Properties is a list of Key=Value pairs.
kb_assert_entity(Type, Props) :-
    memberchk(id=Id, Props),
    (   once(kb_entity(Id, _, _))
    ->  ChangeKind = updated
    ;   ChangeKind = created
    ),
    (   kb_storage_mode(journaled)
    ->  kb_run_journaled_mutation((
            kb_assert_entity_no_audit(Type, Props),
            kb_log_entity_upsert(ChangeKind, Type, Props)
        ))
    ;   kb_assert_entity_no_audit(Type, Props),
        kb_log_entity_upsert(ChangeKind, Type, Props)
    ).

%% kb_assert_entity_no_audit(+Type, +Properties)
% Assert an entity RDF payload without recording audit side effects.
% Used by write-gated MCP transactions so failed contradiction checks do not
% leave partial audit residue.
kb_assert_entity_no_audit(Type, Props) :-
    % Validate entity
    validate_entity(Type, Props),
    % Extract ID
    memberchk(id=Id, Props),
    % Get current graph
    kb_graph(Graph),
    % Execute RDF operations with mutex protection
    with_kb_mutex((
        % Create entity URI using prefix notation for namespace expansion
        entity_id_to_uri(Id, EntityURI),
        % Upsert semantics: remove only property triples, preserving relationships.
        % Relationship triples have entity URI objects (kb:entity/...);
        % property triples have typed literal objects (_^^xsd:...).
        forall(
            (   rdf(EntityURI, Prop, Obj, Graph),
                (   atom(Obj)
                ->  \+ entity_uri_to_id(Obj, _)
                ;   true
                )
            ),
            rdf_retractall(EntityURI, Prop, Obj, Graph)
        ),
        % Store type as string literal to prevent URI interpretation
        atom_string(Type, TypeStr),
        rdf_assert(EntityURI, kb:type, TypeStr^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        % Store all properties
        forall(
            member(Key=Value, Props),
            store_property(EntityURI, Key, Value, Graph)
        )
    )),
    kb_refresh_entity_index(Id).

%% kb_commit_upsert(+Type, +Properties, +Relationships, +SkipContradiction, -ChangeKind)
% Commit an entity upsert, its relationships, audit entries, and RDF snapshot
% as one bounded operation.  The branch lock is held before any RDF mutation,
% so concurrent runtimes cannot observe or publish an intermediate upsert.
% Relationships use rel(Type, FromId, ToId, Metadata) terms.  Metadata is
% retained for the caller's serialization contract; the audit schema records
% only the relationship endpoints and type, as before.
kb_commit_upsert(Type, Props, Relationships, SkipContradiction, ChangeKind) :-
    (   kb_storage_mode(journaled)
    ->  kb_commit_upsert_journaled(Type, Props, Relationships, SkipContradiction, ChangeKind)
    ;   kb_commit_upsert_legacy(Type, Props, Relationships, SkipContradiction, ChangeKind)
    ).

kb_commit_upsert_journaled(Type, Props, Relationships, SkipContradiction, ChangeKind) :-
    memberchk(id=Id, Props),
    memberchk(SkipContradiction, [true, false]),
    upsert_change_kind(Id, ChangeKind),
    with_kb_mutex((
        kb_run_journaled_mutation((
            kb_stage(rdf_mutation),
            kb_stage_upsert_mutation(Type, Id, Props, Relationships, SkipContradiction),
            kb_stage(entity_audit),
            kb_log_entity_upsert(ChangeKind, Type, Props),
            kb_stage(relationship_audit),
            kb_commit_relationship_audits(Relationships)
        )),
        kb_save_journaled
    )).

kb_commit_upsert_legacy(Type, Props, Relationships, SkipContradiction, ChangeKind) :-
    memberchk(id=Id, Props),
    memberchk(SkipContradiction, [true, false]),
    kb_attached(Directory),
    atom_concat(Directory, '/kb.rdf', DataFile),
    kb_stage(runtime),
    kb_runtime_diagnostic,
    % Emit the lock marker before waiting so a timeout identifies a branch
    % lock held by another runtime instead of reporting only the prior stage.
    kb_stage(lock),
    with_kb_file_lock(Directory, (
        audit_store_writable,
        ensure_snapshot_current(DataFile),
        upsert_change_kind(Id, ChangeKind),
        rdf_transaction((
            kb_stage(rdf_mutation),
            kb_stage_upsert_mutation(Type, Id, Props, Relationships, SkipContradiction),
            kb_stage(entity_audit),
            kb_log_entity_upsert(ChangeKind, Type, Props),
            kb_stage(relationship_audit),
            kb_commit_relationship_audits(Relationships),
            kb_save_legacy_locked(Directory)
        ))
    )).

upsert_change_kind(Id, updated) :-
    once(kb_entity(Id, _, _)),
    !.
upsert_change_kind(_, created).

kb_commit_relationships_no_audit([]).
kb_commit_relationships_no_audit([
    rel(RelType, FromId, ToId, Metadata)|Rest
]) :-
    kb_assert_relationship_no_audit(RelType, FromId, ToId, Metadata),
    kb_commit_relationships_no_audit(Rest).

%% upsert_contradiction_baseline(+Type, +Id, +Relationships, +SkipContradiction, -Baseline)
% Read before an upsert mutates anything. For a fact write that runs the
% contradiction check, Baseline is fact_baseline(Reqs, Pairs): the
% requirements linked to the fact now or by Relationships, and the
% contradicting pairs they are already part of. A write is refused only for
% a pair it introduces, so a contradiction the KB already holds (kb_check's
% finding) never blocks an unrelated edit of the fact. Any other write has
% Baseline none.
upsert_contradiction_baseline(fact, Id, Relationships, false, fact_baseline(Reqs, Pairs)) :-
    !,
    fact_linked_reqs(Id, Relationships, Reqs),
    linked_req_conflict_pairs(Reqs, Pairs).
upsert_contradiction_baseline(_, _, _, _, none).

fact_req_link_type(requires_property).
fact_req_link_type(requires_predicate).
fact_req_link_type(requires_rule).
fact_req_link_type(constrains).

%% fact_linked_reqs(+FactId, +Relationships, -Reqs)
% The requirements grounded on FactId in the store, plus those a pending
% relationship in Relationships links to it, sorted.
fact_linked_reqs(FactId, Relationships, Reqs) :-
    findall(ReqId,
            ( fact_req_link_type(Link),
              (   kb_relationship(Link, ReqId, FactId)
              ;   memberchk(rel(Link, ReqId, FactId, _), Relationships)
              ) ),
            Reqs0),
    sort(Reqs0, Reqs).

%% linked_req_conflict_pairs(+Reqs, -Pairs)
% Every contradiction between two current requirements, one of them in
% Reqs, as sorted pair(ReqA, ReqB)-Reason terms with ReqA @< ReqB, one per
% requirement pair.
linked_req_conflict_pairs(Reqs, Pairs) :-
    findall(pair(A, B)-Reason,
            ( member(ReqId, Reqs),
              (   contradicting_reqs(ReqId, Other, Reason)
              ;   contradicting_reqs(Other, ReqId, Reason)
              ),
              ReqId \== Other,
              msort([ReqId, Other], [A, B]) ),
            Pairs0),
    keysort(Pairs0, Sorted),
    first_reason_per_pair(Sorted, Pairs).

first_reason_per_pair([], []).
first_reason_per_pair([Key-Reason|Rest], [Key-Reason|Pairs]) :-
    exclude(same_pair_key(Key), Rest, Others),
    first_reason_per_pair(Others, Pairs).

same_pair_key(Key, Key-_).

kb_maybe_check_req_contradiction(Type, Id, SkipContradiction) :-
    (   Type == req,
        SkipContradiction == false
    ->  kb_stage(contradiction_check),
        check_req_contradiction(Id)
    ;   true
    ).

%% kb_check_upsert_contradiction(+Type, +Id, +SkipContradiction, +Baseline)
% Run after the upsert's mutation: a requirement must not contradict any
% current requirement, and a fact write must not make two current
% requirements grounded on the fact contradict (check_fact_contradiction/2).
kb_check_upsert_contradiction(Type, Id, SkipContradiction, Baseline) :-
    kb_maybe_check_req_contradiction(Type, Id, SkipContradiction),
    (   Baseline = fact_baseline(Reqs0, Pairs0)
    ->  kb_stage(contradiction_check),
        check_fact_contradiction(Id, Reqs0, Pairs0)
    ;   true
    ).

%% check_fact_contradiction(+FactId, +ReqsBefore, +PairsBefore)
% Throws error(kb_fact_contradiction(FactId, Conflicts), Message) when the
% requirements linked to FactId after the write are in a contradicting pair
% that PairsBefore did not hold. Conflicts are conflict(ReqA, ReqB, Reason)
% terms. Changing a value fact one requirement is grounded on can leave a
% second requirement on the same subject and property with no common value;
% that is the same contradiction a requirement write is refused for.
check_fact_contradiction(FactId, ReqsBefore, PairsBefore) :-
    fact_linked_reqs(FactId, [], ReqsAfter),
    ord_union(ReqsBefore, ReqsAfter, Reqs),
    linked_req_conflict_pairs(Reqs, PairsAfter),
    findall(conflict(A, B, Reason),
            ( member(pair(A, B)-Reason, PairsAfter),
              \+ memberchk(pair(A, B)-_, PairsBefore) ),
            Conflicts),
    (   Conflicts == []
    ->  true
    ;   build_fact_contradiction_message(FactId, Conflicts, Message),
        throw(error(kb_fact_contradiction(FactId, Conflicts), Message))
    ).

build_fact_contradiction_message(FactId, Conflicts, Message) :-
    format(atom(Header), 'Contradiction detected for fact ~w: the write makes current requirements conflict:', [FactId]),
    findall(Line,
            ( member(conflict(A, B, Reason), Conflicts),
              format(atom(Line), '\n  - ~w conflicts with ~w: ~w', [A, B, Reason]) ),
            Lines),
    atomic_list_concat(Lines, Details),
    Remedy = '\n\nTo resolve:\n  1. Change the conflicting requirement in the same kb_apply_plan as this fact, OR\n  2. Supersede one requirement, or scope the two so they no longer constrain one quantity.',
    atomic_list_concat([Header, Details, Remedy], Message).

%% kb_stage_upsert_mutation(+Type, +Id, +Properties, +Relationships, +SkipContradiction)
% The RDF mutation and refusal rules of one upsert, shared by the commit and
% the dry-run preview so both refuse the same payloads: a relationship whose
% source or target entity does not exist, an invalid relationship direction,
% a symbol mixing executable_for with production ownership/coverage edges,
% for a requirement a contradiction, and for a fact a contradiction the
% write introduces between requirements grounded on it.
kb_stage_upsert_mutation(Type, Id, Props, Relationships, SkipContradiction) :-
    upsert_contradiction_baseline(Type, Id, Relationships, SkipContradiction, Baseline),
    kb_stage_upsert_mutation_unchecked(Type, Props, Relationships),
    kb_check_upsert_contradiction(Type, Id, SkipContradiction, Baseline).

kb_stage_upsert_mutation_unchecked(Type, Props, Relationships) :-
    % An entity its schema refuses is reported as that, with the rule, not as
    % a goal that found no solution.
    (   validate_entity(Type, Props)
    ->  true
    ;   memberchk(id=Id, Props),
        entity_refusal(Type, Props, Rule),
        format(atom(Msg), 'Entity ~w does not meet the schema rules for type ~w: ~w', [Id, Type, Rule]),
        throw(error(validation_error(Msg), Msg))
    ),
    kb_assert_entity_no_audit(Type, Props),
    kb_commit_relationships_no_audit(Relationships).

% Stage one upsert inside an already-open transaction, without its
% contradiction check: a batch checks once after every entry is staged.
kb_stage_upsert(Type, Props, Relationships, SkipContradiction, ChangeKind) :-
    memberchk(id=Id, Props),
    memberchk(SkipContradiction, [true, false]),
    upsert_change_kind(Id, ChangeKind),
    kb_stage_upsert_mutation_unchecked(Type, Props, Relationships),
    kb_log_entity_upsert(ChangeKind, Type, Props),
    kb_commit_relationship_audits(Relationships).

%% kb_preview_upsert_contradiction(+Type, +Properties, +Relationships)
%% kb_preview_upsert_contradiction(+Type, +Properties, +Relationships, +SkipContradiction)
% Stage one upsert in a transaction that is always rolled back and run every
% commit-time refusal rule (kb_stage_upsert_mutation/5) against the staged
% KB, so a kb_upsert dry run refuses exactly what the commit would refuse:
% missing relationship endpoints, invalid directions, mixed symbol roles and,
% unless skipped, requirement contradictions. Nothing is written and nothing
% marks the branch dirty: the no-audit assertions only touch the RDF store,
% which the transaction rolls back, and no audit entry, snapshot save or
% journal flush follows. The entity index is not transactional, so the
% staged id is re-indexed from the restored store.
kb_preview_upsert_contradiction(Type, Props, Relationships) :-
    kb_preview_upsert_contradiction(Type, Props, Relationships, false).

kb_preview_upsert_contradiction(Type, Props, Relationships, SkipContradiction) :-
    memberchk(id=Id, Props),
    memberchk(SkipContradiction, [true, false]),
    with_kb_mutex(
        call_cleanup(
            catch(
                rdf_transaction((
                    kb_stage(rdf_mutation),
                    kb_stage_upsert_mutation(Type, Id, Props, Relationships, SkipContradiction),
                    throw(kibi_preview_rolled_back)
                )),
                Caught,
                (   Caught == kibi_preview_rolled_back
                ->  true
                ;   throw(Caught)
                )
            ),
            kb_refresh_entity_index(Id)
        )
    ).

%% kb_stage_upserts(+Entries, -ChangeKinds)
%% kb_stage_upserts(+Entries, +Retractions, -ChangeKinds)
% Stage every entry, then retract the listed compiled edges, then run the
% contradiction checks once against the whole batch, so a kb_apply_plan that
% changes a fact and the requirement it would conflict with commits together
% instead of refusing its first step. Fact baselines are read before any
% entry is staged and include the requirements any entry links to the fact.
% Retractions are rel(Type, From, To, Metadata) terms: a kb_upsert that
% removes relationships changes them in the same transaction as its writes.
kb_stage_upserts(Entries, Kinds) :-
    kb_stage_upserts(Entries, [], Kinds).

kb_stage_upserts(Entries, Retractions, Kinds) :-
    findall(Rel,
            ( member(upsert(_, _, Rels, _), Entries),
              member(Rel, Rels) ),
            AllRelationships),
    findall(check(Type, Id, Skip, Baseline),
            ( member(upsert(Type, Props, _, Skip), Entries),
              memberchk(id=Id, Props),
              upsert_contradiction_baseline(Type, Id, AllRelationships, Skip, Baseline) ),
            Checks),
    kb_stage_upsert_entries(Entries, Kinds),
    kb_stage_relationship_retractions(Retractions),
    forall(member(check(Type, Id, Skip, Baseline), Checks),
           kb_check_upsert_contradiction(Type, Id, Skip, Baseline)).

kb_stage_relationship_retractions([]).
kb_stage_relationship_retractions([rel(RelType, FromId, ToId, _)|Rest]) :-
    kb_retract_relationship_no_audit(RelType, FromId, ToId),
    (   kb_storage_mode(journaled)
    ->  format(atom(RelId), '~w->~w', [FromId, ToId]),
        kb_assert_audit_event(delete_rel, RelId,
                              RelType-[from=FromId, to=ToId])
    ;   true
    ),
    kb_stage_relationship_retractions(Rest).

%% kb_retract_relationship_no_audit(+Type, +From, +To)
% Retract one compiled edge without recording audit side effects, inside the
% caller's transaction.
kb_retract_relationship_no_audit(RelType, FromId, ToId) :-
    kb_graph(Graph),
    entity_id_to_uri(FromId, FromURI),
    entity_id_to_uri(ToId, ToURI),
    kb_uri(BaseURI),
    atom_concat(BaseURI, RelType, RelURI),
    rdf_retractall(FromURI, RelURI, ToURI, Graph).

kb_stage_upsert_entries([], []).
kb_stage_upsert_entries([
    upsert(Type, Props, Relationships, SkipContradiction)|Rest
], [ChangeKind|Kinds]) :-
    kb_stage_upsert(Type, Props, Relationships, SkipContradiction, ChangeKind),
    kb_stage_upsert_entries(Rest, Kinds).

%% kb_commit_upsert_batch(+Entries, -ChangeKinds)
%% kb_commit_upsert_batch(+Entries, +Retractions, -ChangeKinds)
% Commit many upserts, and the compiled edges they retract, in one RDF
% transaction and one journal flush.
% Entries are upsert(Type, Props, Relationships, SkipContradiction) terms.
kb_commit_upsert_batch(Entries, ChangeKinds) :-
    kb_commit_upsert_batch(Entries, [], ChangeKinds).

kb_commit_upsert_batch(Entries, Retractions, ChangeKinds) :-
    (   kb_storage_mode(journaled)
    ->  kb_commit_upsert_batch_journaled(Entries, Retractions, ChangeKinds)
    ;   kb_commit_upsert_batch_legacy(Entries, Retractions, ChangeKinds)
    ).

kb_commit_upsert_batch_journaled(Entries, Retractions, ChangeKinds) :-
    with_kb_mutex((
        kb_run_journaled_mutation((
            kb_stage(rdf_mutation),
            kb_stage_upserts(Entries, Retractions, ChangeKinds)
        )),
        kb_save_journaled
    )).

kb_commit_upsert_batch_legacy(Entries, Retractions, ChangeKinds) :-
    kb_attached(Directory),
    atom_concat(Directory, '/kb.rdf', DataFile),
    kb_stage(runtime),
    kb_runtime_diagnostic,
    kb_stage(lock),
    with_kb_file_lock(Directory, (
        audit_store_writable,
        ensure_snapshot_current(DataFile),
        rdf_transaction((
            kb_stage(rdf_mutation),
            kb_stage_upserts(Entries, Retractions, ChangeKinds),
            kb_save_legacy_locked(Directory)
        ))
    )).

kb_commit_relationship_audits([]).
kb_commit_relationship_audits([
    rel(RelType, FromId, ToId, Metadata)|Rest
]) :-
    kb_log_relationship_upsert(RelType, FromId, ToId, Metadata),
    kb_commit_relationship_audits(Rest).

% Probe the existing journal without waiting.  A process running code from
% before the sync(close) fix may still retain the journal's write lock; fail
% before touching RDF so callers receive a safe, retryable diagnostic.
audit_store_writable :-
    kb_audit_db(AuditLog),
    (   exists_file(AuditLog)
    ->  catch(
        setup_call_cleanup(
                open(AuditLog, append, Stream,
                     [lock(write), wait(false), encoding(utf8)]),
                true,
                close(Stream)
            ),
            Error,
            throw(error(permission_error(lock, audit_log, AuditLog),
                        context(kb_commit_upsert/5, Error)))
        )
    ;   true
    ).

% Reserved stderr markers are consumed by PrologProcess diagnostics and never
% form part of the JSON result.  They make timeout errors stage-specific even
% when the child is blocked inside a filesystem primitive.
kb_stage(Stage) :-
    format(user_error, '__KIBI_STAGE__:~w~n', [Stage]),
    % mutalog-disable-next-line goal_true: the flush only matters to a parent reading the pipe while the goal still runs
    flush_output(user_error),
    kb_live_diagnostic('__KIBI_STAGE__:~w~n', [Stage]).

% The framed query server captures what a goal writes to user_error and
% sends it with the answer. A parent that waits on a goal still needs the
% stage markers while the goal runs, so they also go to the process's own
% standard error, which the server names in a flag.
kb_live_diagnostic(Format, Arguments) :-
    (   current_prolog_flag(kibi_diagnostic_stream, Stream)
    ->  format(Stream, Format, Arguments),
        flush_output(Stream)
    ;   true
    ).

kb_runtime_diagnostic :-
    % Only legacy commits report the runtime, and a legacy store always has
    % an audit log.
    current_prolog_flag(pid, Pid),
    kb_audit_db(AuditLog),
    kb_environment_value('KIBI_RUNTIME_NAME', RuntimeName),
    kb_environment_value('KIBI_RUNTIME_VERSION', RuntimeVersion),
    kb_environment_value('KIBI_PACKAGE_VERSIONS', PackageVersions),
    format(user_error,
           '__KIBI_RUNTIME__:pid=~w;audit=~w;runtime=~w@~w;packages=~w~n',
           [Pid, AuditLog, RuntimeName, RuntimeVersion, PackageVersions]),
    % mutalog-disable-next-line goal_true: the flush only matters to a parent reading the pipe while the goal still runs
    flush_output(user_error),
    kb_live_diagnostic('__KIBI_RUNTIME__:pid=~w;audit=~w;runtime=~w@~w;packages=~w~n',
                       [Pid, AuditLog, RuntimeName, RuntimeVersion, PackageVersions]).

kb_environment_value(Name, Value) :-
    (   getenv(Name, Value)
    ->  true
    ;   Value = unknown
    ).

%% kb_retract_entity_relationships(+Id)
% Remove all relationship triples for an entity, preserving property triples.
% Used by projectStagedEntities to clear stale relationships before re-asserting.
kb_retract_entity_relationships(Id) :-
    kb_graph(Graph),
    (   kb_storage_mode(journaled)
    ->  kb_run_journaled_mutation(with_kb_mutex((
            entity_id_to_uri(Id, EntityURI),
            forall(
                (   rdf(EntityURI, RelURI, TargetURI, Graph),
                    atom(TargetURI),
                    entity_uri_to_id(TargetURI, _)
                ),
                rdf_retractall(EntityURI, RelURI, TargetURI, Graph)
            )
        )))
    ;   with_kb_mutex((
            entity_id_to_uri(Id, EntityURI),
            forall(
                (   rdf(EntityURI, RelURI, TargetURI, Graph),
                    atom(TargetURI),
                    entity_uri_to_id(TargetURI, _)
                ),
                rdf_retractall(EntityURI, RelURI, TargetURI, Graph)
            )
        ))
    ).

%% kb_retract_relationship(+Type, +From, +To)
% Retract one compiled edge and its audit record atomically. This is used by
% relationship-shard deltas so a small shard edit never requires clearing and
% rebuilding every edge in the graph.
kb_retract_relationship(RelType, FromId, ToId) :-
    kb_graph(Graph),
    entity_id_to_uri(FromId, FromURI),
    entity_id_to_uri(ToId, ToURI),
    kb_uri(BaseURI),
    atom_concat(BaseURI, RelType, RelURI),
    (   kb_storage_mode(journaled)
    ->  kb_run_journaled_mutation(with_kb_mutex((
            rdf_retractall(FromURI, RelURI, ToURI, Graph),
            format(atom(RelId), '~w->~w', [FromId, ToId]),
            kb_assert_audit_event(delete_rel, RelId,
                                  RelType-[from=FromId, to=ToId])
        )))
    ;   with_kb_mutex(rdf_retractall(FromURI, RelURI, ToURI, Graph))
    ).

%% kb_retract_all_relationships/0
% Remove only entity-to-entity edges. This is used when a relationship shard
% changes: RDF property literals and audit resources remain untouched, while
% the current shard contents can be asserted again in one transaction.
kb_retract_all_relationships :-
    kb_graph(Graph),
    (   kb_storage_mode(journaled)
    ->  kb_run_journaled_mutation(with_kb_mutex(
            forall(
                (   rdf(SubjectURI, RelURI, ObjectURI, Graph),
                    atom(SubjectURI),
                    atom(ObjectURI),
                    entity_uri_to_id(SubjectURI, _),
                    entity_uri_to_id(ObjectURI, _)
                ),
                rdf_retractall(SubjectURI, RelURI, ObjectURI, Graph)
            )
        ))
    ;   with_kb_mutex(
            forall(
                (   rdf(SubjectURI, RelURI, ObjectURI, Graph),
                    atom(SubjectURI),
                    atom(ObjectURI),
                    entity_uri_to_id(SubjectURI, _),
                    entity_uri_to_id(ObjectURI, _)
                ),
                rdf_retractall(SubjectURI, RelURI, ObjectURI, Graph)
            )
        )
    ).

%% kb_log_entity_upsert(+ChangeKind, +Type, +Properties)
% Append the audit entry for a successfully committed entity upsert.
kb_log_entity_upsert(ChangeKind, Type, Props) :-
    memberchk(id=Id, Props),
    (   kb_storage_mode(journaled)
    ->  kb_assert_audit_event(upsert, Id, Type-[change_kind=ChangeKind|Props])
    ;   memberchk(ChangeKind, [created, updated]),
        with_kb_mutex((
            get_time(Timestamp),
            format_time(atom(TS), '%FT%T%:z', Timestamp),
            assert_changeset(TS, upsert, Id, Type-[change_kind=ChangeKind|Props])
        ))
    ).

%% kb_retract_entity(+Id)
% Remove an entity from the KB with audit logging.
kb_retract_entity(Id) :-
    (   once(kb_entity(Id, Type, Props))
    ->  entity_delete_audit_props(Id, Props, AuditProps)
    ;   Type = unknown,
        AuditProps = [id=Id]
    ),
    kb_retract_entity(Id, Type, AuditProps).

%% kb_retract_entity(+Id, +Type, +AuditProps)
% Remove an entity from the KB and log the provided delete payload.
kb_retract_entity(Id, Type, AuditProps) :-
    kb_storage_mode(journaled),
    !,
    kb_graph(Graph),
    kb_run_journaled_mutation(with_kb_mutex((
        entity_id_to_uri(Id, EntityURI),
        % A source delta may replace an entity that is still referenced by
        % another source. Remove both directions so the transaction cannot
        % leave a dangling relationship behind. The compiler re-adds valid
        % edges from the current source shards in the same sync.
        forall(
            (   rdf(SubjectURI, RelURI, EntityURI, Graph),
                entity_uri_to_id(SubjectURI, _)
            ),
            rdf_retractall(SubjectURI, RelURI, EntityURI, Graph)
        ),
        rdf_retractall(EntityURI, _, _, Graph),
        kb_assert_audit_event(delete, Id, Type-AuditProps),
        kb_remove_entity_index(Id)
    ))).
kb_retract_entity(Id, Type, AuditProps) :-
    kb_graph(Graph),
    with_kb_mutex((
        % Create entity URI
        entity_id_to_uri(Id, EntityURI),
        % Remove all triples for this entity
        rdf_retractall(EntityURI, _, _, Graph),
        % Log to audit
        get_time(Timestamp),
        format_time(atom(TS), '%FT%T%:z', Timestamp),
        assert_changeset(TS, delete, Id, Type-AuditProps),
        kb_remove_entity_index(Id)
    )).

entity_delete_audit_props(Id, Props, AuditProps) :-
    findall(Key=Value,
        (   member(Key, [title, source, text_ref, semantic_text]),
            memberchk(Key=RawValue, Props),
            structured_literal_value(RawValue, Value)
        ),
        OptionalProps),
    AuditProps = [id=Id|OptionalProps].

%% kb_entity(?Id, ?Type, ?Properties)
% Query entities from the KB.
% Properties is unified with a list of Key=Value pairs.
kb_entity(Id, Type, Props) :-
    (   nonvar(Id)
    ->  kb_entity_raw(Id, Type, Props)
    ;   kb_ensure_indexes,
        (   nonvar(Type)
        ->  kb_index_type(Type, IndexedId),
            kb_entity_raw(IndexedId, Type, Props),
            Id = IndexedId
        ;   kb_entity_raw(Id, Type, Props)
        )
    ).

% Raw RDF/entity facts are kept separate from the index wrapper.  Rebuilding
% an index must never recurse through the indexed query path.
kb_entity_raw(Id, Type, Props) :-
    (   nonvar(Id)
    ->  rdf_entity_solutions(Id, Solutions),
        member(Type-Props, Solutions)
    ;   kb_entity_raw_rdf(Id, Type, Props)
    ).

% Fallback: read from legacy entity/4 facts loaded from .pl files
kb_entity_raw(Id, Type, Props) :-
    entity(Type, Id, _Title, PropList),
    convert_legacy_props(PropList, Props).

%% kb_store_generation(-Generation)
% What every read memo is keyed by. rdf_generation/1 changes on each RDF
% modification, also inside a transaction, but goes back when a transaction is
% rolled back, so the next one reaches the same numbers with other triples.
% Inside a transaction the count of ended transactions keeps those apart.
% Outside one the number names committed triples only, so what was memoized
% before a rolled-back transaction still answers after it.
kb_store_generation(Generation) :-
    rdf_generation(Current),
    (   rdf_active_transaction(_)
    ->  flag(kb_rdf_transactions_ended, Ended, Ended),
        Generation = Current-Ended
    ;   Generation = Current
    ).

count_ended_rdf_transactions :-
    wrap_predicate(rdf_db:rdf_transaction(_, _, _), kibi_read_memos, Wrapped,
                   setup_call_cleanup(
                       true,
                       Wrapped,
                       flag(kb_rdf_transactions_ended, Ended, Ended + 1))).

:- initialization(count_ended_rdf_transactions, now).

%% rdf_entity_solutions(+Id, -Solutions)
% Coverage, proof, and check predicates look up the same entities tens of
% thousands of times, and every lookup materializes and decodes every
% property (including receipt histories). Memoize the decoded Type-Props
% solutions per entity for the current graph and RDF generation.
rdf_entity_solutions(Id, Solutions) :-
    (   kb_graph(Graph)
    ->  kb_store_generation(Generation),
        Key = Graph-Generation,
        (   kb_entity_props_memo_key(Current),
            Current == Key
        ->  true
        ;   retractall(kb_entity_props_memo(_, _)),
            retractall(kb_entity_props_memo_key(_)),
            assertz(kb_entity_props_memo_key(Key))
        ),
        (   kb_entity_props_memo(Id, Cached)
        ->  Solutions = Cached
        ;   findall(Type-Props, kb_entity_raw_rdf(Id, Type, Props), Solutions),
            assertz(kb_entity_props_memo(Id, Solutions))
        )
    ;   Solutions = []
    ).

%% kb_entity_summary(?Id, ?Type, -Props)
% Projected entity lookup that omits heavy JSON blob properties
% (`proof_receipts`, `semantic_inventory`) so list/search RPCs stay compact.
kb_entity_summary(Id, Type, SummaryProps) :-
    kb_entity(Id, Type, FullProps),
    exclude_heavy_blob_props(FullProps, SummaryProps).

heavy_blob_property(proof_receipts).
heavy_blob_property(semantic_inventory).

exclude_heavy_blob_props([], []).
exclude_heavy_blob_props([Key=_|Rest], Out) :-
    heavy_blob_property(Key), !,
    exclude_heavy_blob_props(Rest, Out).
exclude_heavy_blob_props([Pair|Rest], [Pair|Out]) :-
    exclude_heavy_blob_props(Rest, Out).

kb_entity_raw_rdf(Id, Type, Props) :-
    kb_graph(Graph),
    % Find entity by pattern - use unquoted namespace term kb:type
    (   var(Id)
    ->  rdf(EntityURI, kb:type, TypeLiteral, Graph),
        entity_uri_to_id(EntityURI, Id)
    ;   entity_id_to_uri(Id, EntityURI),
        rdf(EntityURI, kb:type, TypeLiteral, Graph)
    ),
    % Extract type - convert string literal to atom
    literal_to_atom(TypeLiteral, Type),
    % Collect all properties (exclude kb:type which expands to full URI)
    findall(Key=Value, (
        rdf(EntityURI, PropURI, ValueLiteral, Graph),
        kb_uri(BaseURI),
        atom_concat(BaseURI, type, TypeURI),
        PropURI \= TypeURI,
        uri_to_key(PropURI, Key),
        literal_to_value(Key, ValueLiteral, Value)
), Props).

% Verifying the index counts every type triple in the store. Remember the
% inputs of the last successful check (RDF generation, legacy fact count, and
% the index's own entity count) and skip the recount while all of them are
% unchanged: the recount would then return the same answer. The key needs no
% graph: attaching a store rebuilds the index, which forgets the key. The
% index count must be part of the key because incremental index updates are
% plain Prolog facts that an RDF rollback does not undo, while the RDF
% generation does revert.
%
% Engine reads run on several threads. The check itself is read-only, but a
% rebuild replaces every index table, so one thread rebuilds while the others
% wait and then find the index current: a thread that waited for the rebuild
% never starts a second one under readers that already use the first.
kb_ensure_indexes :-
    (   kb_indexes_current
    ->  true
    ;   with_kb_mutex((
            (   kb_indexes_current
            ->  true
            ;   kb_rebuild_indexes
            )
        ))
    ).

kb_indexes_current :-
    \+ kb_index_dirty,
    kb_index_entity_count(Expected),
    index_verification_key(Expected, Key),
    % mutalog-disable-next-line goal_fail: a recount gives the same answer; the key only saves it
    (   kb_index_verified_key(Key)
    ->  true
    ;   current_entity_index_count(Expected),
        retractall(kb_index_verified_key(_)),
        assertz(kb_index_verified_key(Key))
    ).

index_verification_key(IndexCount, key(Generation, LegacyCount, IndexCount)) :-
    kb_store_generation(Generation),
    % entity/4 stays declared dynamic, so its clause count is always known.
    predicate_property(kb:entity(_, _, _, _), number_of_clauses(LegacyCount)).

% Rebuild all acceleration structures from RDF/entity facts.  This is
% intentionally disposable: no query result is written back to RDF when an
% index is stale or externally invalidated.
kb_rebuild_indexes :-
    kb_attached(_),
    with_kb_mutex((
        retractall(kb_index_entity(_, _)),
        retractall(kb_index_type(_, _)),
        retractall(kb_index_tag(_, _)),
        retractall(kb_index_source(_, _)),
        retractall(kb_index_token(_, _)),
        findall(Id-Type-Props, kb_entity_raw(Id, Type, Props), Rows),
        forall(member(Id-Type-Props, Rows), index_entity_row(Id, Type, Props)),
        length(Rows, EntityCount),
        retractall(kb_index_entity_count(_)),
        assertz(kb_index_entity_count(EntityCount)),
        rdf_statistics(triples(TripleCount)),
        retractall(kb_index_triple_count(_)),
        assertz(kb_index_triple_count(TripleCount)),
        retractall(kb_index_dirty),
        retractall(kb_index_verified_key(_))
    )).

current_entity_index_count(Count) :-
    aggregate_all(count,
                  rdf(_, kb:type, _, _),
                  RdfCount),
    aggregate_all(count,
                  entity(_, _, _, _),
                  LegacyCount),
    Count is RdfCount + LegacyCount.

index_entity_row(Id, Type, Props) :-
    assertz(kb_index_entity(Id, Type)),
    assertz(kb_index_type(Type, Id)),
    (   entity_source_atom(Props, Source)
    ->  assertz(kb_index_source(Source, Id)),
        index_text_tokens(Source, SourceTokens),
        forall(member(Token, SourceTokens), assertz(kb_index_token(Token, Id)))
    ;   true
    ),
    (   memberchk(title=TitleValue, Props)
    ->  normalize_term_atom(TitleValue, Title),
        index_text_tokens(Title, TitleTokens),
        forall(member(Token, TitleTokens), assertz(kb_index_token(Token, Id)))
    ;   true
    ),
    index_text_tokens(Id, IdTokens),
    forall(member(Token, IdTokens), assertz(kb_index_token(Token, Id))),
    index_text_tokens(Type, TypeTokens),
    forall(member(Token, TypeTokens), assertz(kb_index_token(Token, Id))),
    forall(
        ( member(SearchKey, [owner, priority, severity, text_ref, semantic_text]),
          memberchk(SearchKey=SearchValue, Props) ),
        ( index_text_tokens(SearchValue, SearchTokens),
          forall(member(Token, SearchTokens), assertz(kb_index_token(Token, Id))) )
    ),
    (   memberchk(tags=RawTags, Props), is_list(RawTags)
    ->  forall(member(RawTag, RawTags),
               ( normalize_term_atom(RawTag, Tag),
                 assertz(kb_index_tag(Tag, Id)),
                 index_text_tokens(Tag, TagTokens),
                 forall(member(Token, TagTokens), assertz(kb_index_token(Token, Id)))
               ))
    ;   true
    ).

index_text_tokens(Value, Tokens) :-
    normalize_term_atom(Value, Atom),
    downcase_atom(Atom, Lower),
    atomic_list_concat(Parts, ' ', Lower),
    findall(Token,
            ( member(Part, Parts),
              atom_string(Part, PartString),
              split_string(PartString, "-_./:#", "-_./:#", Strings),
              member(String, Strings),
              atom_string(Token, String)
            ),
            RawTokens),
    sort(RawTokens, Tokens).

% Convert legacy property list format to Key=Value pairs
convert_legacy_props([], []).
convert_legacy_props([Prop|Rest], [Key=Value|OutRest]) :-
    convert_legacy_prop(Prop, Key, Value),
    convert_legacy_props(Rest, OutRest).

convert_legacy_prop(Prop, Key, Value) :-
    functor(Prop, Key, 1), !,
    arg(1, Prop, Value).
convert_legacy_prop(Key-Value, Key, Value) :- !.
convert_legacy_prop(Key=Value, Key, Value) :- !.
convert_legacy_prop(Prop, Prop, true).

%% kb_entities_by_source(+SourcePath, -Ids)
% Returns all entity IDs whose source property matches SourcePath (substring match).
kb_entities_by_source(SourcePath, Ids) :-
    kb_ensure_indexes,
    source_value_atom(SourcePath, SourceQuery),
    findall(Id,
            ( kb_index_source(SourceAtom, Id),
              sub_atom(SourceAtom, _, _, _, SourceQuery) ),
            RawIds),
    sort(RawIds, Ids).

%% kb_entities_in_source(+SourcePath, -Ids)
% The entities a lookup by file returns: those whose source contains
% SourcePath and those a symbol in that file implements.
kb_entities_in_source(SourcePath, Ids) :-
    kb_ensure_indexes,
    source_value_atom(SourcePath, SourceQuery),
    findall(Id,
            ( kb_index_entity(Id, _),
              indexed_source_match(SourceQuery, Id) ),
            RawIds),
    sort(RawIds, Ids).

%% kb_entities_by_tag(+Tag, -Ids)
% Index-backed tag lookup used by exact/paginated discovery queries.
kb_entities_by_tag(Tag, Ids) :-
    kb_ensure_indexes,
    normalize_term_atom(Tag, NormalizedTag),
    findall(Id, kb_index_tag(NormalizedTag, Id), RawIds),
    sort(RawIds, Ids).

%% kb_indexed_sources(-Sources)
% Return unique normalized source paths for freshness checks without
% materializing every entity property list.
kb_indexed_sources(Sources) :-
    kb_ensure_indexes,
    (   setof(Source, Id^kb_index_source(Source, Id), Sources)
    ->  true
    ;   Sources = []
    ).

%% kb_query_entities(+Type, +Id, +Tags, +Source, +Limit, +Offset, -Rows, -Count)
% Index-backed exact/paginated discovery.  Only the requested page is
% materialized into full property lists; RDF remains authoritative for the
% final rows and the index only supplies candidate IDs.
kb_query_entities(TypeFilter, IdFilter, Tags, SourceFilter, Limit, Offset, Rows, Count) :-
    kb_query_entities(TypeFilter, IdFilter, Tags, SourceFilter, Limit, Offset,
                      Rows, Count, _).

%% kb_query_entities(+Type, +Id, +Tags, +Source, +Limit, +Offset, -Rows, -Count, -Consumed)
% As kb_query_entities/8, also reporting how many matched ids, counted from
% Offset, the page consumed: the rows returned plus the ids that had no
% entity, up to where the page ended at its byte budget. A client continues
% at Offset plus Consumed.
kb_query_entities(TypeFilter, IdFilter, Tags, SourceFilter, Limit, Offset, Rows, Count, Consumed) :-
    integer(Limit),
    integer(Offset),
    Limit >= 0,
    Offset >= 0,
    is_list(Tags),
    kb_ensure_indexes,
    query_index_ids(TypeFilter, IdFilter, Tags, SourceFilter, Ids),
    length(Ids, Count),
    drop_index_ids(Offset, Ids, Remaining),
    take_index_ids(Limit, Remaining, PageIds),
    query_page_byte_budget(Budget),
    bounded_entity_rows(PageIds, Budget, 0, 0, Rows, Consumed).

%% query_page_byte_budget(-Bytes)
% The serialized size one page may reach. The host sets the flag from its
% bound on a query's output; a bare session gets half the default 8 MiB bound.
query_page_byte_budget(Bytes) :-
    (   current_prolog_flag(kibi_query_page_bytes, Flag),
        integer(Flag),
        Flag > 0
    ->  Bytes = Flag
    ;   Bytes = 4194304
    ).

% Rows of the page in id order, stopping before the row that would carry the
% page past Budget bytes. The first row is always returned, so a page makes
% progress. Consumed counts the ids passed, those without an entity included.
bounded_entity_rows([], _, _, Consumed, [], Consumed).
bounded_entity_rows([Id|Ids], Budget, Used, Passed, Rows, Consumed) :-
    findall([Id, Type, Props], kb_entity(Id, Type, Props), Mine),
    Next is Passed + 1,
    (   Mine == []
    ->  bounded_entity_rows(Ids, Budget, Used, Next, Rows, Consumed)
    ;   serialized_bytes(Mine, Bytes),
        Total is Used + Bytes,
        (   Used > 0,
            Total > Budget
        ->  Rows = [],
            Consumed = Passed
        ;   append(Mine, Rest, Rows),
            bounded_entity_rows(Ids, Budget, Total, Next, Rest, Consumed)
        )
    ).

% Bytes the host reads for Term, written as the answer is: quoted, UTF-8.
serialized_bytes(Term, Bytes) :-
    setup_call_cleanup(
        ( open_null_stream(Stream),
          set_stream(Stream, encoding(utf8)) ),
        ( write_term(Stream, Term, [quoted(true), max_depth(0)]),
          byte_count(Stream, Bytes) ),
        close(Stream)).

% Clients read a large result in bounded pages, each page a separate query,
% so the ids matched for the last filter are kept for its next pages instead
% of matching and sorting the whole index again per page. Keyed like the
% search memo, so any write starts a fresh match.
% The caller ensured the indexes, so the entity count is known.
query_index_ids(TypeFilter, IdFilter, Tags, SourceFilter, Ids) :-
    kb_index_entity_count(IndexCount),
    index_verification_key(IndexCount, Key),
    Filters = filters(TypeFilter, IdFilter, Tags, SourceFilter),
    (   kb_query_ids_memo(Key, Filters, Cached)
    ->  Ids = Cached
    ;   findall(Id,
                indexed_entity_match(TypeFilter, IdFilter, Tags, SourceFilter, Id),
                RawIds),
        sort(RawIds, Ids),
        retractall(kb_query_ids_memo(_, _, _)),
        assertz(kb_query_ids_memo(Key, Filters, Ids))
    ).

%% kb_query_proof_contracts(+Id, +Limit, +Offset, -Rows)
% Page proof-campaign candidates while reading only contract and binding RDF
% properties. In particular, do not call kb_entity/3 here: that materializes
% complete entity properties, including potentially large receipt histories.
kb_query_proof_contracts(IdFilter, Limit, Offset, Rows) :-
    integer(Limit),
    integer(Offset),
    Limit >= 0,
    Offset >= 0,
    findall([Id, test, Projected],
            ( limit(Limit,
                    offset(Offset,
                           order_by([asc(Id)],
                                    distinct(proof_contract_candidate(IdFilter, Id))))),
              proof_contract_properties(Id, Contract, Bindings, Source),
              optional_projected_property(proof_bindings, Bindings,
                                          BindingProps),
              optional_projected_property(source, Source, SourceProps),
              append([[id=Id, proof_contract=Contract],
                      BindingProps, SourceProps],
                     Projected) ),
            Rows).

optional_projected_property(_Key, Value, []) :-
    var(Value),
    !.
optional_projected_property(Key, Value, [Key=Value]).

% Source is projected alongside the contract so per-contract receipt binding
% can hash the authored document without materializing receipt histories.
proof_contract_properties(Id, Contract, Bindings, Source) :-
    (   (   kb_graph(Graph),
            entity_id_to_uri(Id, EntityURI),
            rdf(EntityURI, kb:type, TypeLiteral, Graph),
            literal_to_atom(TypeLiteral, test),
            kb_property_uri(proof_contract, ContractURI),
            rdf(EntityURI, ContractURI, ContractLiteral, Graph)
        )
    ->  literal_to_value(proof_contract, ContractLiteral, Contract),
        (   kb_property_uri(proof_bindings, BindingsURI),
            rdf(EntityURI, BindingsURI, BindingsLiteral, Graph)
        ->  literal_to_value(proof_bindings, BindingsLiteral, Bindings)
        ;   true
        ),
        (   kb_property_uri(source, SourceURI),
            rdf(EntityURI, SourceURI, SourceLiteral, Graph)
        ->  literal_to_value(source, SourceLiteral, Source)
        ;   true
        )
    ;   entity(test, Id, _, Properties),
        memberchk(proof_contract=Contract, Properties),
        (   memberchk(proof_bindings=Bindings, Properties)
        ->  true
        ;   true
        ),
        (   memberchk(source=Source, Properties)
        ->  true
        ;   true
        )
    ).

%% kb_property_uri(+Key, -URI)
% Property predicates are asserted in-session as the prefixed atom 'kb:Key',
% but a store reloaded from its snapshot carries the expanded 'urn-kibi:Key'
% form. Direct RDF lookups must accept both (as uri_to_key/2 already does),
% or projections silently miss every entity of a reloaded store.
kb_property_uri(Key, URI) :-
    kb_uri(BaseURI),
    atom_concat(BaseURI, Key, URI).
kb_property_uri(Key, URI) :-
    atom_concat('kb:', Key, URI).

proof_contract_candidate(none, Id) :-
    kb_graph(Graph),
    kb_property_uri(proof_contract, ContractURI),
    rdf(EntityURI, ContractURI, _, Graph),
    entity_uri_to_id(EntityURI, Id),
    rdf(EntityURI, kb:type, TypeLiteral, Graph),
    literal_to_atom(TypeLiteral, test).
proof_contract_candidate(none, Id) :-
    entity(test, Id, _, Properties),
    memberchk(proof_contract=_, Properties).
% The page reads the contract of every candidate, which drops an id that
% names no contracted test.
proof_contract_candidate(some(Id), Id) :-
    atom(Id).

indexed_entity_match(TypeFilter, IdFilter, Tags, SourceFilter, Id) :-
    (   IdFilter == none
    ->  kb_index_entity(Id, _)
    ;   Id = IdFilter,
        kb_index_entity(Id, _)
    ),
    (   TypeFilter == none
    ->  true
    ;   kb_index_type(TypeFilter, Id)
    ),
    (   Tags == []
    ->  true
    ;   member(Tag, Tags),
        kb_index_tag(Tag, Id)
    ),
    (   SourceFilter == none
    ->  true
    ;   source_value_atom(SourceFilter, SourceQuery),
        indexed_source_match(SourceQuery, Id)
    ).

% An entity is in a source file when its own indexed source contains the
% path, or when a symbol in that file implements it: a requirement is found
% by the code that implements it, which is what a lookup by file asks.
indexed_source_match(SourceQuery, Id) :-
    (   kb_index_source(Source, Id),
        sub_atom(Source, _, _, _, SourceQuery)
    ->  true
    ;   kb_relationship(implements, Symbol, Id),
        kb_index_source(SymbolSource, Symbol),
        sub_atom(SymbolSource, _, _, _, SourceQuery)
    ->  true
    ).

drop_index_ids(Offset, Ids, Remaining) :-
    (   Offset == 0
    ->  Remaining = Ids
    ;   Ids = [_|Rest]
    ->  Next is Offset - 1,
        drop_index_ids(Next, Rest, Remaining)
    ;   Remaining = []
    ).

take_index_ids(Limit, Ids, Page) :-
    (   Limit == 0
    ->  Page = []
    ;   Ids = [Id|Rest]
    ->  Page = [Id|Page1],
        Next is Limit - 1,
        take_index_ids(Next, Rest, Page1)
    ;   Page = []
    ).

%% kb_search_entities(+Type, +Query, +Limit, +Offset, -Rows, -Count)
% Return an index-filtered page for the higher-level deterministic ranking
% contract. Every normalized query token must match at least one indexed token
% for the entity. The TypeScript ranker remains responsible for scores,
% reasons, snippets, and final ordering.
kb_search_entities(TypeFilter, Query, Limit, Offset, Rows, Count) :-
    integer(Limit),
    integer(Offset),
    Limit >= 0,
    Offset >= 0,
    kb_ensure_indexes,
    % split_string/4 always yields a part, so every query has a token.
    index_text_tokens(Query, QueryTokens),
    search_index_ids(TypeFilter, QueryTokens, Ids),
    length(Ids, Count),
    drop_index_ids(Offset, Ids, Remaining),
    take_index_ids(Limit, Remaining, PageIds),
    search_candidate_rows(PageIds, Rows).

% Callers read a large candidate set page by page, each page a separate
% query, so the ids matched for the last query are kept for its next pages
% instead of scanning the token index again. The memo is keyed like the index
% verification (graph and RDF generation), so any write starts a fresh scan.
% The caller ensured the indexes, so the index matches that RDF state.
search_index_ids(TypeFilter, QueryTokens, Ids) :-
    index_verification_key(search_ids, Key),
    % mutalog-disable-next-line goal_fail: a recomputation gives the same ids; the memo only saves it
    (   kb_search_ids_memo(Key, TypeFilter, QueryTokens, Cached)
    ->  Ids = Cached
    ;   findall(Id,
                ( kb_index_entity(Id, _),
                  (TypeFilter == none -> true ; kb_index_type(TypeFilter, Id)),
                  ( indexed_markdown_source(Id)
                  ; forall(member(QueryToken, QueryTokens),
                           indexed_token_match(QueryToken, Id)) ) ),
                RawIds),
        sort(RawIds, Ids),
        retractall(kb_search_ids_memo(_, _, _, _)),
        assertz(kb_search_ids_memo(Key, TypeFilter, QueryTokens, Ids))
    ).

%% kb_list_search_candidates(+Type, +Limit, +Offset, -Rows, -Count)
% Page every indexed entity (optionally of one type) as projected search
% candidate rows, ordered by id. Semantic discovery uses it when no lexical
% token can pre-filter the candidate set.
kb_list_search_candidates(TypeFilter, Limit, Offset, Rows, Count) :-
    kb_list_search_candidates(TypeFilter, none, Limit, Offset, Rows, Count).

%% kb_list_search_candidates(+Type, +Source, +Limit, +Offset, -Rows, -Count)
% As kb_list_search_candidates/5, optionally restricted to entities whose
% indexed source contains Source (the kb_query_entities/8 source filter).
% Source-located search uses it so candidates stay projected rows instead of
% complete entities.
kb_list_search_candidates(TypeFilter, SourceFilter, Limit, Offset, Rows, Count) :-
    integer(Limit),
    integer(Offset),
    Limit >= 0,
    Offset >= 0,
    kb_ensure_indexes,
    findall(Id,
            indexed_entity_match(TypeFilter, none, [], SourceFilter, Id),
            RawIds),
    sort(RawIds, Ids),
    length(Ids, Count),
    drop_index_ids(Offset, Ids, Remaining),
    take_index_ids(Limit, Remaining, PageIds),
    search_candidate_rows(PageIds, Rows).

%% kb_entity_ids(-Ids)
% Every entity id, without materializing any properties.
kb_entity_ids(Ids) :-
    kb_ensure_indexes,
    findall(Id, kb_index_entity(Id, _), RawIds),
    sort(RawIds, Ids).

% Search candidates carry only the properties ranking, snippets, and summary
% output read. Large structured properties (receipt histories, proof
% contracts, semantic inventories, rule IR) stay in the store: a candidate
% page of receipt-bearing tests otherwise exceeds the bounded engine output.
% Callers that need complete entities reload the final page by id.
search_candidate_rows(PageIds, Rows) :-
    findall([Id, Type, Projected],
            ( member(Id, PageIds),
              kb_entity(Id, Type, Props),
              include(search_candidate_property, Props, Projected) ),
            Rows).

search_candidate_property(Key=_) :-
    search_candidate_key(Key).

search_candidate_key(id).
search_candidate_key(title).
search_candidate_key(status).
search_candidate_key(priority).
search_candidate_key(severity).
search_candidate_key(owner).
search_candidate_key(tags).
search_candidate_key(source).
search_candidate_key(sourceFile).
search_candidate_key(sourceLine).
search_candidate_key(sourceColumn).
search_candidate_key(sourceEndLine).
search_candidate_key(sourceEndColumn).
search_candidate_key(source_line).
search_candidate_key(source_end_line).
search_candidate_key(updated_at).
search_candidate_key(created_at).
search_candidate_key(semantic_text).
search_candidate_key(text_ref).
search_candidate_key(body).
search_candidate_key(content).
search_candidate_key(markdownBody).
search_candidate_key(markdown_body).

% Only called under forall/2, which needs one match and never backtracks in.
indexed_token_match(QueryToken, Id) :-
    kb_index_token(IndexedToken, Id),
    sub_atom(IndexedToken, _, _, _, QueryToken).

% Markdown bodies remain outside RDF and are ranked by the Node discovery
% layer. Keep those usually-small document entities in the candidate set so
% indexed search does not change the public body-search contract. Large symbol
% manifests still take the fast token-index path.
indexed_markdown_source(Id) :-
    kb_index_source(Source, Id),
    sub_atom(Source, _, _, _, '.md').

entity_source_atom(Props, SourceAtom) :-
    (   memberchk(sourceFile=RawSourceFile, Props)
    ->  source_value_atom(RawSourceFile, SourceAtom)
    ;   memberchk(source=RawSource, Props),
        source_value_atom(RawSource, SourceAtom)
    ).

source_value_atom(Value, Atom) :-
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ;   Value = ^^(Inner, _)
    ->  source_value_atom(Inner, Atom)
    ;   term_string(Value, Atom)
    ).

%% kb_assert_relationship(+Type, +From, +To, +Metadata)
% Assert a relationship between two entities with validation.
kb_assert_relationship(RelType, FromId, ToId, Metadata) :-
    (   kb_storage_mode(journaled)
    ->  kb_run_journaled_mutation((
            kb_assert_relationship_no_audit(RelType, FromId, ToId, Metadata),
            kb_log_relationship_upsert(RelType, FromId, ToId, Metadata)
        ))
    ;   kb_assert_relationship_no_audit(RelType, FromId, ToId, Metadata),
        kb_log_relationship_upsert(RelType, FromId, ToId, Metadata)
    ).

%% kb_assert_relationships_reporting(+Relationships, -FailedPositions)
% Assert each rel(Type, From, To) of Relationships with kb_assert_relationship/4
% (empty metadata), in order, keeping every one that succeeds. FailedPositions
% lists the 1-based positions of those that failed or raised; their writes are
% rolled back with their own transaction. Sync uses it after a batch
% transaction fails, so one dangling link no longer sends the whole batch
% through one round trip per relationship.
kb_assert_relationships_reporting(Relationships, FailedPositions) :-
    foldl(assert_relationship_reporting, Relationships, 1-[], _-Failed0),
    reverse(Failed0, FailedPositions).

assert_relationship_reporting(rel(RelType, FromId, ToId), Position-Failed0, Next-Failed) :-
    Next is Position + 1,
    % mutalog-disable-next-line literal: an unbound metadata entry is ignored like an empty list
    (   catch(kb_assert_relationship(RelType, FromId, ToId, []), _, fail)
    ->  Failed = Failed0
    ;   Failed = [Position|Failed0]
    ).

%% kb_assert_relationship_no_audit(+Type, +From, +To, +Metadata)
% Assert a relationship RDF payload without recording audit side effects.
% Used by write-gated MCP transactions so failed contradiction checks do not
% leave partial audit residue.
kb_assert_relationship_no_audit(RelType, FromId, ToId, _Metadata) :-
    kb_graph(Graph),
    % Validate source entity exists
    (   kb_entity_type(FromId, FromType)
    ->  true
    ;   throw(error(existence_error(entity, FromId),
                context(kb_assert_relationship, 'Source entity does not exist')))
    ),
    % Validate target entity exists
    (   kb_entity_type(ToId, ToType)
    ->  true
    ;   throw(error(existence_error(entity, ToId),
                context(kb_assert_relationship, 'Target entity does not exist')))
    ),
    % Validate relationship type and direction
    (   validate_relationship(RelType, FromType, ToType)
    ->  true
    ;   throw(error(type_error(relationship, RelType),
                context(kb_assert_relationship, 'Invalid relationship: ~w from ~w to ~w'-[RelType, FromType, ToType])))
    ),
    validate_symbol_role_compatibility(RelType, FromId, ToId),
    validate_strict_lane_pairing(RelType, FromId, ToId),
    % Execute RDF operations with mutex protection
    with_kb_mutex((
        % Create entity URIs
        entity_id_to_uri(FromId, FromURI),
        entity_id_to_uri(ToId, ToURI),
        % Create relationship property URI (full URI to match saved/loaded RDF)
        kb_uri(BaseURI),
        atom_concat(BaseURI, RelType, RelURI),
        % Upsert semantics: ensure the exact triple isn't duplicated.
        rdf_retractall(FromURI, RelURI, ToURI, Graph),
        % Assert relationship triple
        rdf_assert(FromURI, RelURI, ToURI, Graph)
    )).

%% kb_entity_type(+Id, -Type)
% The type once(kb_entity(Id, Type, _)) gives, read from the entity's type
% triple without decoding its properties. Every relationship write checks
% both endpoints, and each write starts a new RDF generation, so the decoded
% entity memo never helped there: projecting a store of 8.5k entities and
% 21k relationships decoded entities 54k times.
kb_entity_type(Id, Type) :-
    (   kb_graph(Graph),
        entity_id_to_uri(Id, EntityURI),
        once(rdf(EntityURI, kb:type, TypeLiteral, Graph))
    ->  literal_to_atom(TypeLiteral, Type)
    ;   once(entity(Type, Id, _, _))
    ).

validate_symbol_role_compatibility(RelType, FromId, _ToId) :-
    (   memberchk(RelType, [implements, covered_by, executable_for]),
        mixed_symbol_role(RelType, FromId)
    ->  format(atom(Msg), 'symbol ~w cannot mix executable_for with production ownership/coverage relationships', [FromId]),
        throw(error(validation_error(Msg), Msg))
    ;   true
    ).

% An executable_for edge clashes with implements or covered_by, and the
% other way round.
mixed_symbol_role(RelType, SymbolId) :-
    (   RelType == executable_for
    ->  (   kb_relationship(implements, SymbolId, _)
        ;   kb_relationship(covered_by, SymbolId, _)
        )
    ;   kb_relationship(executable_for, SymbolId, _)
    ).

%% kb_log_relationship_upsert(+Type, +From, +To, +Metadata)
% Append the audit entry for a successfully committed relationship upsert.
kb_log_relationship_upsert(RelType, FromId, ToId, _Metadata) :-
    format(atom(RelId), '~w->~w', [FromId, ToId]),
    (   kb_storage_mode(journaled)
    ->  kb_assert_audit_event(upsert_rel, RelId,
                              RelType-[from=FromId, to=ToId])
    ;   with_kb_mutex((
            get_time(Timestamp),
            format_time(atom(TS), '%FT%T%:z', Timestamp),
            assert_changeset(TS, upsert_rel, RelId, RelType-[from=FromId, to=ToId])
        ))
    ).

% Journaled audit records live in the same RDF graph and transaction as the
% domain mutation.  This keeps audit durability atomic without a second
% persistency lock or a second authoritative database.
kb_assert_audit_event(Operation, EntityId, Data) :-
    kb_graph(Graph),
    get_time(Timestamp),
    format_time(atom(TS), '%FT%T%:z', Timestamp),
    term_to_atom(Data, DataAtom),
    term_to_atom(EntityId, EntityAtom),
    term_to_atom(Operation, OperationAtom),
    next_audit_sequence(Sequence),
    format(atom(AuditURI), 'urn:kibi:audit/~16f-~w-~w-~w',
           [Timestamp, EntityId, Operation, Sequence]),
    with_kb_mutex((
        rdf_assert(AuditURI, 'urn:kibi:audit/operation',
                   OperationAtom^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        rdf_assert(AuditURI, 'urn:kibi:audit/timestamp',
                   TS^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        rdf_assert(AuditURI, 'urn:kibi:audit/entity',
                   EntityAtom^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        rdf_assert(AuditURI, 'urn:kibi:audit/data',
                   DataAtom^^'http://www.w3.org/2001/XMLSchema#string', Graph)
    )).

initialize_journal_audit_sequence(GraphURI) :-
    aggregate_all(count,
                  rdf(_, 'urn:kibi:audit/operation', _, GraphURI),
                  Count),
    % kb_detach/0 dropped the last store's sequence, and kb_attach/1 refuses
    % while one is attached, so there is none to replace.
    assert(kb_audit_sequence(Count)).

next_audit_sequence(Sequence) :-
    (   retract(kb_audit_sequence(Previous))
    ->  Sequence is Previous + 1
    ;   Sequence = 1
    ),
    assertz(kb_audit_sequence(Sequence)).

kb_assert_audit_event_with_timestamp(TS, Operation, EntityId, Data, Index) :-
    kb_graph(Graph),
    term_to_atom(Data, DataAtom),
    term_to_atom(EntityId, EntityAtom),
    term_to_atom(Operation, OperationAtom),
    format(atom(AuditURI), 'urn:kibi:audit/~w-~w-~w-~w',
           [TS, EntityId, Operation, Index]),
    with_kb_mutex((
        rdf_assert(AuditURI, 'urn:kibi:audit/operation',
                   OperationAtom^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        rdf_assert(AuditURI, 'urn:kibi:audit/timestamp',
                   TS^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        rdf_assert(AuditURI, 'urn:kibi:audit/entity',
                   EntityAtom^^'http://www.w3.org/2001/XMLSchema#string', Graph),
        rdf_assert(AuditURI, 'urn:kibi:audit/data',
                   DataAtom^^'http://www.w3.org/2001/XMLSchema#string', Graph)
    )).

%% validate_strict_lane_pairing(+RelType, +FromId, +ToId)
% Validate that constrains/requires_property relationships target facts
% with the correct fact_kind for strict-lane semantics: constrains targets
% must be subject, observation or meta facts, requires_property targets
% property_value, observation or meta facts.  A legacy fact without a
% fact_kind is accepted for either.  Every relationship write runs it, so a
% write that breaks the pairing is refused with a validation_error.
validate_strict_lane_pairing(RelType, _FromId, ToId) :-
    (   strict_lane_target_kinds(RelType, Kinds, Description)
    ->  (   strict_lane_target(ToId, Kinds)
        ->  true
        ;   format(atom(Msg), '~w target ~w must be ~w', [RelType, ToId, Description]),
            throw(error(validation_error(Msg), Msg))
        )
    ;   true
    ).

strict_lane_target_kinds(constrains, [subject, observation, meta],
                         'a subject, observation, or meta fact').
strict_lane_target_kinds(requires_property, [property_value, observation, meta],
                         'a property_value, observation, or meta fact').

strict_lane_target(ToId, Kinds) :-
    kb_entity(ToId, fact, Props),
    (   memberchk(fact_kind=KindRaw, Props)
    ->  normalize_term_atom(KindRaw, Kind),
        memberchk(Kind, Kinds)
    ;   true
    ).

%% kb_relationship(?Type, ?From, ?To)
% Query relationships from the KB.
kb_relationship(RelType, FromId, ToId) :-
    kb_graph(Graph),
    % Create relationship property URI (full URI to match loaded RDF)
    kb_uri(BaseURI),
    atom_concat(BaseURI, RelType, RelURI),
    kb_relationship_with_reluri(RelURI, Graph, FromId, ToId).

% A bound end narrows the lookup to its URI. Either end is then read back
% from the edge, which only confirms an end that was bound. The narrowing is
% routing only: without it the lookup scans every edge of the type, and
% reading the bound ends back keeps the same edges.
kb_relationship_with_reluri(RelURI, Graph, FromId, ToId) :-
    % mutalog-disable-next-line goal_true: routing only, see above
    bound_entity_uri(FromId, FromURI), bound_entity_uri(ToId, ToURI),
    rdf(FromURI, RelURI, ToURI, Graph),
    entity_uri_to_id(FromURI, FromId),
    entity_uri_to_id(ToURI, ToId).

% mutalog-disable-next-line goal_true: routing only, see kb_relationship_with_reluri/4
bound_entity_uri(Id, URI) :- ( var(Id) -> true ; entity_id_to_uri(Id, URI) ).

%% kb_relationship_edges(+Types, +Ids, -Edges)
% Every [Type, From, To] relationship of one of Types that starts or ends at
% one of Ids (a set), in the order and with the multiplicity of
%   findall([T,F,O], (member(T, Types), kb_relationship(T, F, O),
%                     (member(F, Ids) ; member(O, Ids))), Edges)
% Search reads the graph around its results this way. Ends are compared as
% URIs, so only the matching edges are converted back to ids rather than
% every edge of every type.
kb_relationship_edges(Types, Ids, Edges) :-
    kb_graph(Graph),
    kb_uri(BaseURI),
    atom_concat(BaseURI, 'entity/', Prefix),
    findall(URI,
            ( member(Id, Ids),
              (   atom_concat(Prefix, Id, URI)
              ;   atom_concat('kb:entity/', Id, URI)
              ) ),
            URIs0),
    sort(URIs0, URIs),
    findall([Type, From, To],
            ( member(Type, Types),
              atom_concat(BaseURI, Type, RelURI),
              rdf(FromURI, RelURI, ToURI, Graph),
              (   ord_memberchk(FromURI, URIs)
              ;   ord_memberchk(ToURI, URIs)
              ),
              entity_uri_to_id(FromURI, From),
              entity_uri_to_id(ToURI, To) ),
            Edges).

%% kb_negative_path_facts(+Ids, -Rows)
% The negative-path facts among Ids, each as [FactId, Guarded]. A
% negative-path fact describes a situation that must not happen: a scenario
% expecting rejection or error assumes it, and no requirement grounds a claim
% on it (requires_property, requires_predicate, requires_rule, constrains).
% Read alone its title states the forbidden situation as if it held, so
% search marks it and ranks it below what it guards. Guarded is the sorted
% current requirements that specify one of those scenarios. Rows follow the
% order of Ids, each fact once.
kb_negative_path_facts(Ids, Rows) :-
    findall([Id, Guarded],
            ( member(Id, Ids),
              negative_path_fact(Id, Guarded) ),
            Rows0),
    rows_first_per_id(Rows0, Rows).

negative_path_fact(FactId, Guarded) :-
    kb_entity(FactId, fact, _),
    findall(ScenarioId,
            ( kb_relationship(assumes, ScenarioId, FactId),
              rejecting_scenario(ScenarioId) ),
            Scenarios0),
    Scenarios0 \== [],
    \+ ( member(Link, [requires_property, requires_predicate, requires_rule, constrains]),
          kb_relationship(Link, _, FactId) ),
    sort(Scenarios0, Scenarios),
    findall(ReqId,
            ( member(ScenarioId, Scenarios),
              kb_relationship(specified_by, ReqId, ScenarioId),
              current_req(ReqId) ),
            Guarded0),
    sort(Guarded0, Guarded).

rejecting_scenario(ScenarioId) :-
    kb_entity(ScenarioId, scenario, Props),
    memberchk(expects=Raw, Props),
    normalize_term_atom(Raw, Outcome),
    memberchk(Outcome, [rejection, error]).

rows_first_per_id([], []).
rows_first_per_id([[Id, Guarded]|Rest], [[Id, Guarded]|Rows]) :-
    exclude(row_for_id(Id), Rest, Others),
    rows_first_per_id(Others, Rows).

row_for_id(Id, [Id, _]).

% Helper predicates

%% entity_id_to_uri(+Id, -URI)
% Build the canonical entity URI used for RDF read/write.
entity_id_to_uri(Id, URI) :-
    % Checks convert ids millions of times; atom_concat/3 gives the text
    % format/3 writes for any atomic id at a fraction of its cost.
    (   atomic(Id)
    ->  atom_concat('kb:entity/', Id, URI)
    ;   format(atom(URI), 'kb:entity/~w', [Id])
    ).

%% entity_uri_to_id(+URI, -Id)
% Extract entity ID from canonical or legacy entity URIs.
entity_uri_to_id(URI, Id) :-
    atom(URI),
    (   kb_uri(BaseURI),
        atom_concat(BaseURI, 'entity/', Prefix),
        atom_concat(Prefix, Id, URI)
    ->  true
    ;   atom_concat('kb:entity/', Id, URI)
    ).

%% store_property(+EntityURI, +Key, +Value, +Graph)
% Store a property as an RDF triple with appropriate datatype.
% All values are stored as typed string literals to avoid URI interpretation issues.
% Uses prefix notation (kb:Key) to enable proper namespace expansion.
% Typed fact fields (value_int, value_number, value_bool, closed_world) are stored
% with their appropriate XSD datatypes for round-trip preservation.
store_property(EntityURI, Key, Value, Graph) :-
    % Build property URI using prefix notation for namespace expansion
    format(atom(PropURI), 'kb:~w', [Key]),
    % Convert to literal with key-aware typing for typed fact fields
    value_to_literal(Key, Value, Literal),
    rdf_assert(EntityURI, PropURI, Literal, Graph).

%% value_to_literal(+Key, +Value, -Literal)
% Convert Prolog value to RDF literal with appropriate datatype.
% Key-aware: typed fact fields get specific XSD datatypes.
value_to_literal(Key, Value, Literal) :-
    % Typed fact fields with specific XSD datatypes
    (   integer_property_key(Key), integer(Value)
    ->  Literal = Value^^'http://www.w3.org/2001/XMLSchema#integer'
    ;   Key == value_number, number(Value)
    ->  Literal = Value^^'http://www.w3.org/2001/XMLSchema#decimal'
    ;   Key == value_bool, (Value == true ; Value == false)
    ->  Literal = Value^^'http://www.w3.org/2001/XMLSchema#boolean'
    ;   Key == closed_world, (Value == true ; Value == false)
    ->  Literal = Value^^'http://www.w3.org/2001/XMLSchema#boolean'
    % Default: an XSD string. A string value needs no case of its own: ~w
    % writes its text unchanged, and RDF stores an atom and a string with
    % the same text as the same literal.
    ;   is_list(Value)
    ->  with_output_to(atom(ListStr), write_term(Value, [quoted(true)])),
        Literal = ListStr^^'http://www.w3.org/2001/XMLSchema#string'
    ;   format(atom(Str), '~w', [Value]),
        Literal = Str^^'http://www.w3.org/2001/XMLSchema#string'
    ).

integer_property_key(Key) :-
    memberchk(Key, [
        value_int,
        predicate_arity,
        claim_span_start,
        claim_span_end,
        sourceLine,
        sourceColumn,
        sourceEndLine,
        sourceEndColumn
    ]).

%% literal_to_value(+Key, +Literal, -Value)
% Extract a property value from an RDF literal. JSON-backed fields must remain
% intact: JSON arrays are also valid Prolog list syntax, but parsing them as
% Prolog terms corrupts their object entries before the JSON decoder sees them.
list_property_key(Key) :-
    once(kibi_entities:entity_property(_, Key, list)).

literal_to_value(Key, Literal, Value) :-
    memberchk(Key, [semantic_inventory, pair_reviews, proof_receipts, proof_contract, proof_bindings, rule_ir, argument_constants, argument_aliases, origin]),
    !,
    structured_literal_value(Literal, Value).
literal_to_value(Key, Literal, Value) :-
    (   % Handle ^^/2 functor (RDF typed literal shorthand)
        Literal = ^^(StrVal, 'http://www.w3.org/2001/XMLSchema#string')
    ->  (   % Only schema-declared list properties decode bracketed strings into
            % Prolog lists; scalar string properties (title, value_string, etc.)
            % keep their exact string literal even when bracketed.
            list_property_key(Key),
            (atom(StrVal) ; string(StrVal)),
            (atom_concat('[', _, StrVal) ; string_concat("[", _, StrVal)),
            catch(atom_to_term(StrVal, ParsedValue, []), _, fail),
            is_list(ParsedValue)
        ->  Value = ParsedValue
        ;   Value = ^^(StrVal, 'http://www.w3.org/2001/XMLSchema#string')
        )
    ;   Literal = ^^(Val, Type)
    ->  Value = ^^(Val, Type)  % Preserve other typed literals as their functor
    ;   Literal = literal(type('http://www.w3.org/2001/XMLSchema#string', StrVal))
    ->  (   % Try to parse as Prolog list term only for schema list properties
            list_property_key(Key),
            (atom(StrVal) ; string(StrVal)),
            (atom_concat('[', _, StrVal) ; string_concat("[", _, StrVal)),
            catch(atom_to_term(StrVal, ParsedValue, []), _, fail),
            is_list(ParsedValue)
        ->  Value = ParsedValue
        ;   Value = StrVal
        )
    ;   Literal = literal(type(_, _))
    ->  Value = Literal  % Keep other typed literals as-is
    ;   Literal = literal(lang(_, Val))
    ->  Value = Val
    ;   Literal = literal(Value)
    ->  true
    ;   Value = Literal
    ).

structured_literal_value(^^(Value, _), Value) :- !.
structured_literal_value(literal(type(_, Value)), Value) :- !.
structured_literal_value(literal(lang(_, Value)), Value) :- !.
structured_literal_value(literal(Value), Value) :- !.
structured_literal_value(Value, Value).

%% literal_to_atom(+Literal, -Atom)
% Convert RDF literal to atom (for type field).
literal_to_atom(Literal, Atom) :-
    (   % Handle RDF typed literal shorthand functor ^^(Value, Type)
        Literal = ^^(Val, _Type)
    ->  (   % Val may be atom or string
            atom(Val)
        ->  Atom = Val
        ;   atom_string(Atom, Val)
        )
    ;   Literal = literal(type(_, StringVal))
    ->  atom_string(Atom, StringVal)
    ;   Literal = literal(Value)
    ->  (atom(Value) -> Atom = Value ; atom_string(Atom, Value))
    ;   atom(Literal)
    ->  Atom = Literal
    ;   atom_string(Atom, Literal)
    ).

%% uri_to_key(+URI, -Key)
% Convert URI to property key (strip kb: namespace prefix).
uri_to_key(URI, Key) :-
    (   kb_uri(BaseURI),
        atom_concat(BaseURI, Key, URI)
    ->  true
    ;   atom_concat('kb:', Key, URI)
    ->  true
    ;   URI = Key
    ).

%% ------------------------------------------------------------------
%% Inference predicates (Phase 1)
%% ------------------------------------------------------------------

%% symbol_owns_requirement(+Symbol, +Req)
% Direct requirement ownership for production code.
symbol_owns_requirement(Symbol, Req) :-
    kb_relationship(implements, Symbol, Req).

%% transitively_implements(+Symbol, +Req)
% Ownership is direct only; coverage/test traceability is handled separately.
transitively_implements(Symbol, Req) :-
    symbol_owns_requirement(Symbol, Req).

%% scenario_verified_by_test(+Scenario, +Test)
% Canonical scenario-to-test verification path.
scenario_verified_by_test(Scenario, Test) :-
    kb_relationship(validates, Test, Scenario).
scenario_verified_by_test(Scenario, Test) :-
    kb_relationship(verified_by, Scenario, Test).

%% requirement_test_fallback_allowed(+Req)
% Direct requirement-to-test fallback is only allowed when no scenario exists.
requirement_test_fallback_allowed(Req) :-
    \+ has_scenario(Req).

%% executable_test_symbol(+Symbol)
% Symbol represents executable test code rather than production code.
executable_test_symbol(Symbol) :-
    kb_relationship(executable_for, Symbol, _).

%% mixed_role_symbol(+Symbol)
% Invalid symbol carrying both executable test identity and production semantics.
mixed_role_symbol(Symbol) :-
    executable_test_symbol(Symbol),
    (   kb_relationship(implements, Symbol, _)
    ;   kb_relationship(covered_by, Symbol, _)
    ).

%% production_symbol(+Symbol)
% Internal helper for production-only symbol checks.
production_symbol(Symbol) :-
    kb_entity(Symbol, symbol, _),
    \+ executable_test_symbol(Symbol).

%% requirement_verified_by_test(+Req, +Test)
% Direct req<->test compatibility path.
requirement_verified_by_test(Req, Test) :-
    kb_relationship(validates, Test, Req).
requirement_verified_by_test(Req, Test) :-
    kb_relationship(verified_by, Req, Test).

%% test_satisfies_requirement_semantics(+Test, +Req)
% Matches requirement verification facts against typed test fields when present.
% If the requirement declares no verification semantics, compatibility passes.
test_satisfies_requirement_semantics(Test, Req) :-
    findall(Key-Expected,
            required_test_semantic(Req, Key, Expected),
            RequiredPairs0),
    sort(RequiredPairs0, RequiredPairs),
    (   RequiredPairs = []
    ->  true
    ;   kb_entity(Test, test, TestProps),
        forall(member(Key-Expected, RequiredPairs),
               test_matches_required_semantic(TestProps, Key, Expected))
    ).

required_test_semantic(Req, Key, Expected) :-
    member(Key, [verification_scope, verification_perspective]),
    verification_subject_key(Req, SubjectKey),
    effective_req_property(Req, SubjectKey, Key, Operator, _ValueType, Value, _Unit, _Scope, Polarity),
    Operator == eq,
    Polarity == require,
    normalize_term_atom(Value, Expected).

verification_subject_key(Req, SubjectKey) :-
    format(atom(SubjectKey), 'requirement.~w.verification', [Req]).

test_matches_required_semantic(TestProps, Key, Expected) :-
    memberchk(Key=ActualRaw, TestProps),
    normalize_term_atom(ActualRaw, Actual),
    Actual == Expected.

%% transitively_depends(+Req1, +Req2)
% Req1 transitively depends on Req2 through depends_on chains.
transitively_depends(Req1, Req2) :-
    transitively_depends_(Req1, Req2, []).

transitively_depends_(Req1, Req2, _) :-
    kb_relationship(depends_on, Req1, Req2).
transitively_depends_(Req1, Req2, Visited) :-
    kb_relationship(depends_on, Req1, Mid),
    Req1 \= Mid,
    \+ memberchk(Mid, Visited),
    transitively_depends_(Mid, Req2, [Req1|Visited]).

%% impacted_by_change(?Entity, +Changed)
% Entity is impacted if it is connected to Changed by any relationship
% direction via bounded, cycle-safe traversal.
impacted_by_change(Changed, Changed).
impacted_by_change(Entity, Changed) :-
    dif(Entity, Changed),
    connected_entity(Changed, Entity, [Changed]).

connected_entity(Current, Target, _Visited) :-
    linked_entity(Current, Target).
connected_entity(Current, Target, Visited) :-
    linked_entity(Current, Next),
    \+ memberchk(Next, Visited),
    connected_entity(Next, Target, [Next|Visited]).

linked_entity(A, B) :-
    relationship_type(RelType),
    kb_relationship(RelType, A, B).
linked_entity(A, B) :-
    relationship_type(RelType),
    kb_relationship(RelType, B, A).

%% affected_symbols(+Req, -Symbols)
% Symbols affected by a requirement change include symbols implementing Req,
% and symbols implementing requirements that depend on Req.
affected_symbols(Req, Symbols) :-
    setof(Symbol,
          RelatedReq^(requirement_in_scope(RelatedReq, Req),
                     transitively_implements(Symbol, RelatedReq)),
          Symbols),
    !.
affected_symbols(_, []).

requirement_in_scope(Req, Req).
requirement_in_scope(RelatedReq, Req) :-
    transitively_depends(RelatedReq, Req).

%% coverage_gap(+Req, -Reason)
% Detects missing scenario/test coverage for MUST requirements.
coverage_gap(Req, missing_scenario_and_test) :-
    must_requirement(Req),
    \+ has_scenario(Req),
    \+ has_test(Req).
coverage_gap(Req, missing_scenario) :-
    must_requirement(Req),
    \+ has_scenario(Req),
    has_test(Req).
coverage_gap(Req, missing_test) :-
    must_requirement(Req),
    has_scenario(Req),
    \+ has_test(Req).

% Only a current must-priority requirement owes scenario and test coverage.
must_requirement(Req) :-
    kb_entity(Req, req, Props),
    memberchk(priority=Priority, Props),
    must_priority(Priority),
    coverage_current_requirement(Req, Props).

%% must_priority(+Priority)
% A stored priority reads as must when it ends in "must" (must, p0-must).
% Every rule that asks whether a requirement is must reads it here.
must_priority(Priority) :-
    normalize_term_atom(Priority, PriorityAtom),
    atom_string(PriorityAtom, PriorityStr),
    sub_string(PriorityStr, _, 4, 0, "must").

%% coverage_current_requirement(+Req, +Props)
% A requirement is still owed coverage unless it is retired: superseded by
% another requirement (the target of `supersedes`), carrying a retired status,
% or `closed` without the `implemented` tag (a closed requirement is retired
% work unless it records that it was implemented, the same rule the
% coverage-depth review applies).  A requirement without a status keeps the
% obligation.
coverage_current_requirement(Req, Props) :-
    \+ kb_relationship(supersedes, _, Req),
    (   memberchk(status=RawStatus, Props)
    ->  normalize_term_atom(RawStatus, Status)
    ;   Status = missing
    ),
    \+ memberchk(Status, [deprecated, superseded, retired, archived, removed, deleted, rejected]),
    (   Status == closed
    ->  memberchk(tags=RawTags, Props),
        normalize_term_atom_list(RawTags, Tags),
        memberchk(implemented, Tags)
    ;   true
    ).

has_scenario(Req) :-
    once(kb_relationship(specified_by, Req, _)).

% A test validates Req or one of its scenarios, or Req or the scenario is
% verified by one. Callers ask only whether one exists.
has_test(Req) :-
    once((   kb_relationship(validates, _, Req)
         ;   kb_relationship(verified_by, Req, _)
         ;   kb_relationship(specified_by, Req, Scenario),
             (   kb_relationship(validates, _, Scenario)
             ;   kb_relationship(verified_by, Scenario, _)
             )
         )).

%% untested_symbols(-Symbols)
% Returns production symbols with no test coverage relationship.
untested_symbols(Symbols) :-
    setof(Symbol, production_symbol_untested(Symbol), Symbols),
    !.
untested_symbols([]).

%% stale(+Entity, +MaxAgeDays)
% Entity is stale if updated_at is older than MaxAgeDays.
stale(Entity, MaxAgeDays) :-
    number(MaxAgeDays),
    MaxAgeDays >= 0,
    kb_entity(Entity, _, Props),
    memberchk(updated_at=UpdatedAt, Props),
    coerce_timestamp_atom(UpdatedAt, UpdatedAtAtom),
    parse_time(UpdatedAtAtom, iso_8601, UpdatedTs),
    get_time(NowTs),
    AgeDays is (NowTs - UpdatedTs) / 86400,
    % mutalog-disable-next-line compare: AgeDays is a measured clock difference, so a test cannot make it equal the bound
    AgeDays > MaxAgeDays.

%% orphaned(+Symbol)
% Production symbol is orphaned if it has no core traceability links.
orphaned(Symbol) :-
    production_symbol(Symbol),
    \+ kb_relationship(implements, Symbol, _),
    \+ kb_relationship(covered_by, Symbol, _),
    \+ kb_relationship(constrained_by, Symbol, _).

%% conflicting(?Adr1, ?Adr2)
% ADRs conflict if they both constrain the same symbol and are distinct.
conflicting(Adr1, Adr2) :-
    kb_relationship(constrained_by, Symbol, Adr1),
    kb_relationship(constrained_by, Symbol, Adr2),
    Adr1 @< Adr2.

%% deprecated_still_used(+Adr, -Symbols)
% Deprecated/superseded ADRs that still constrain symbols.
deprecated_still_used(Adr, Symbols) :-
    kb_entity(Adr, adr, Props),
    memberchk(status=Status, Props),
    normalize_term_atom(Status, StatusAtom),
    memberchk(StatusAtom, [deprecated, superseded]),
    setof(Symbol, kb_relationship(constrained_by, Symbol, Adr), Symbols),
    !.
deprecated_still_used(_, []).

%% ------------------------------------------------------------------
%% ADR Supersession Predicates
%% ------------------------------------------------------------------

%% current_adr(+Id)
% True when Id is an accepted ADR not superseded by any other ADR.
current_adr(Id) :-
    kb_entity(Id, adr, Props),
    memberchk(status=Status, Props),
    normalize_term_atom(Status, accepted),
    \+ kb_relationship(supersedes, _, Id).

%% superseded_by(+OldId, -NewId)
% Direct supersession.
superseded_by(OldId, NewId) :-
    kb_relationship(supersedes, NewId, OldId).

%% adr_chain(+AnyId, -Chain)
% Full ordered chain from AnyId to the current ADR (newest last).
% Cycle-safe via visited accumulator.
adr_chain(Id, Chain) :-
    adr_chain_acc(Id, [], Chain).
% Every visited ADR is superseded, so only a superseded ADR needs the
% visited check.
adr_chain_acc(Id, Visited, [Id|Rest]) :-
    (   \+ kb_relationship(supersedes, _, Id)
    ->  Rest = []
    ;   \+ member(Id, Visited),
        kb_relationship(supersedes, Newer, Id),
        adr_chain_acc(Newer, [Id|Visited], Rest)
    ).

%% deprecated_no_successor(+OldId)
% Lint rule: ADR is superseded/deprecated but has no supersedes relationship pointing to it.
deprecated_no_successor(Id) :-
    kb_entity(Id, adr, Props),
    memberchk(status=Status, Props),
    normalize_term_atom(Status, StatusAtom),
    memberchk(StatusAtom, [superseded, deprecated]),
    \+ kb_relationship(supersedes, _, Id).

%% current_req(+Id)
% Requirement is current when not retired and not superseded by another requirement.
% Canonical current statuses: open, in_progress, closed. A retired requirement
% (status retired) no longer governs: the behavior it stated is gone.
% Legacy statuses accepted for backwards compatibility: active, approved.
current_req(Id) :-
    kb_entity(Id, req, Props),
    memberchk(status=Status, Props),
    normalize_term_atom(Status, StatusAtom),
    memberchk(StatusAtom, [open, in_progress, closed, active, approved]),
    \+ kb_relationship(supersedes, _, Id).

%% contradicting_reqs(-ReqA, -ReqB, -Reason)
% Two current requirements contradict if they constrain facts that have
% semantic conflicts (same subject/property but incompatible values or polarities).
% Checks in order of specificity: polarity conflicts, then value conflicts.
contradicting_reqs(ReqA, ReqB, Reason) :-
    req_conflict_witness(ReqA, ReqB, Witness),
    Reason = Witness.reason.

%% ------------------------------------------------------------------
%% Semantic Contradiction Helpers (Task 4)
%% ------------------------------------------------------------------

%% req_conflict_witness(+ReqA, +ReqB, -Witness)
% Return exact, source-bound evidence for one proven strict or predicate
% contradiction.  This remains deliberately syntactic: differently shaped
% terms are never treated as equivalent merely because their prose is similar.
req_conflict_witness(ReqA, ReqB, Witness) :-
    subject_conflict_pair(ReqA, ReqB, SubjectKey),
    effective_req_property_fact(ReqA, SubjectKey, FactA, PropertyKey, OpA, ValTypeA, ValA, UnitA, ScopeA, PolarityA, ValidFromA, ValidToA),
    % A fact shared by both requirements is one tuple, which never conflicts
    % with itself, so the pair needs no separate distinct-fact check.
    effective_req_property_fact(ReqB, SubjectKey, FactB, PropertyKey, OpB, ValTypeB, ValB, UnitB, ScopeB, PolarityB, ValidFromB, ValidToB),
    scope_intersects(ScopeA, ScopeB),
    intervals_overlap(ValidFromA, ValidToA, ValidFromB, ValidToB),
    % Compare canonical quantities (30 min == 1800 s); witnesses keep the
    % authored values so evidence still points at the source text.
    comparison_quantity(ValTypeA, ValA, UnitA, CanonTypeA, CanonValA, CanonUnitA),
    comparison_quantity(ValTypeB, ValB, UnitB, CanonTypeB, CanonValB, CanonUnitB),
    (   polarity_conflict(SubjectKey, PropertyKey, OpA, CanonTypeA, CanonValA, CanonUnitA, ScopeA, PolarityA,
                          OpB, CanonTypeB, CanonValB, CanonUnitB, ScopeB, PolarityB, Reason)
    ;   property_conflict(SubjectKey, PropertyKey, OpA, CanonTypeA, CanonValA, CanonUnitA, PolarityA,
                          OpB, CanonTypeB, CanonValB, CanonUnitB, PolarityB, Reason)
    ),
    property_conflict_side(ReqA, FactA, SubjectKey, PropertyKey, OpA, ValTypeA, ValA, UnitA, ScopeA, PolarityA, ValidFromA, ValidToA, Left),
    property_conflict_side(ReqB, FactB, SubjectKey, PropertyKey, OpB, ValTypeB, ValB, UnitB, ScopeB, PolarityB, ValidFromB, ValidToB, Right),
    Witness = _{
        kind: strict_property,
        status: contradiction,
        requirements: [ReqA, ReqB],
        reason: Reason,
        subjectKey: SubjectKey,
        propertyKey: PropertyKey,
        left: Left,
        right: Right
    }.
% A fact shared by both requirements has one polarity, so it never passes
% opposite_predicate_polarity/2.
req_conflict_witness(ReqA, ReqB, Witness) :-
    predicate_conflict_pair(ReqA, ReqB, FactA, FactB, Namespace, Name, Args, PolarityA, PolarityB),
    opposite_predicate_polarity(PolarityA, PolarityB),
    atomic_list_concat(Args, ',', ArgsText),
    format(
        string(Reason),
        "Predicate conflict on ~w:~w(~w): ~w asserts ~w while ~w asserts ~w",
        [Namespace, Name, ArgsText, ReqA, PolarityA, ReqB, PolarityB]
    ),
    predicate_conflict_side(ReqA, FactA, Namespace, Name, Args, PolarityA, Left),
    predicate_conflict_side(ReqB, FactB, Namespace, Name, Args, PolarityB, Right),
    length(Args, Arity),
    findall(SchemaId, predicate_schema(SchemaId, Namespace, Name, Arity, _ArgumentNames, _ArgumentTypes), SchemaIds0),
    sort(SchemaIds0, SchemaIds),
    Witness = _{
        kind: predicate,
        status: contradiction,
        requirements: [ReqA, ReqB],
        reason: Reason,
        predicateNamespace: Namespace,
        predicateName: Name,
        predicateArgs: Args,
        schemaIds: SchemaIds,
        left: Left,
        right: Right
    }.

% Opposite decisions on the same case: two asserted facts of a predicate
% whose key arguments determine a closed allow/deny decision argument (the
% built-in permission_rule, or a project schema that declares key_arguments
% and a `decision` argument) agree on every key argument but decide
% differently, e.g. permission_rule(coach, read, x, allow) against
% permission_rule(coach, read, x, deny).  kb_model writes a denial as
% decision deny with polarity deny, so a deny decision counts as a denial
% whatever its polarity; an allow decision counts only when asserted.
%
% Cost: the search answer layer and coverage ask for the witnesses of each
% requirement with the other side unbound.  The pairing therefore starts
% from whichever requirement is bound, filters its facts against the
% decision signatures (memoized per KB generation, so the project schemas
% are read once rather than once per fact), and pre-binds the partner's key
% arguments before enumerating partner requirements.
req_conflict_witness(ReqA, ReqB, Witness) :-
    decision_signatures(Signatures),
    % mutalog-disable-next-line goal_true,literal: with no signatures decision_req_fact fails anyway; this only skips the search, and a fresh [_] never equals Signatures
    Signatures \== [],
    decision_conflict_pair(Signatures, ReqA, ReqB, FactA, FactB, Namespace, Name,
                           ArgsA, ArgsB, PolarityA, PolarityB, KeyPositions, DecisionPosition),
    length(ArgsA, Arity),
    nth1(DecisionPosition, ArgsA, DecisionA),
    nth1(DecisionPosition, ArgsB, DecisionB),
    DecisionA \== DecisionB,
    effective_decision(DecisionA, PolarityA, EffectA),
    effective_decision(DecisionB, PolarityB, EffectB),
    EffectA \== EffectB,
    findall(KeyValue, (member(Position, KeyPositions), nth1(Position, ArgsA, KeyValue)), KeyValues),
    atomic_list_concat(KeyValues, ',', KeyText),
    format(
        string(Reason),
        "Decision conflict on ~w:~w(~w): ~w decides ~w while ~w decides ~w",
        [Namespace, Name, KeyText, ReqA, EffectA, ReqB, EffectB]
    ),
    predicate_conflict_side(ReqA, FactA, Namespace, Name, ArgsA, PolarityA, Left),
    predicate_conflict_side(ReqB, FactB, Namespace, Name, ArgsB, PolarityB, Right),
    findall(SchemaId, predicate_schema(SchemaId, Namespace, Name, Arity, _Names, _Types), SchemaIds0),
    sort(SchemaIds0, SchemaIds),
    Witness = _{
        kind: predicate,
        status: contradiction,
        requirements: [ReqA, ReqB],
        reason: Reason,
        predicateNamespace: Namespace,
        predicateName: Name,
        predicateArgs: ArgsA,
        keyArguments: KeyValues,
        schemaIds: SchemaIds,
        left: Left,
        right: Right
    }.

% Cost: the search answer layer and the upsert contradiction check ask for
% the witnesses of one requirement with the other side unbound, and kb_check
% asks for every pair. Enumerating every current requirement as the partner
% and only then reading either side's facts cost a full requirement scan per
% requirement (quadratic for kb_check). The pairings below return the same
% solutions in the same order as that enumeration: partners come from an
% index of the current requirements constraining each subject or stating
% each predicate, visited in the order current_req/1 enumerates them, so a
% requirement without such facts has no partners at all.
subject_conflict_pair(ReqA, ReqB, SubjectKey) :-
    % The mode tests only pick the cheapest route: every route gives the
    % same solutions in the same order for the arguments it is given.
    % mutalog-disable-next-line negate,goal_true,goal_fail: routing only; the later branches give the same pairs
    (   nonvar(ReqA), nonvar(ReqB)
    ->  current_req(ReqA),
        current_req(ReqB),
        ReqA @< ReqB
    % mutalog-disable-next-line negate,goal_true,goal_fail: routing only; the last branch gives the same pairs
    ;   nonvar(ReqB)
    ->  current_req(ReqB),
        req_subject_partners(ReqB, before, Partners),
        member(ReqA, Partners)
    ;   current_req(ReqA),
        req_subject_partners(ReqA, after, Partners),
        member(ReqB, Partners)
    ),
    kb_relationship(constrains, ReqA, SubjectFactA),
    kb_relationship(constrains, ReqB, SubjectFactB),
    fact_subject_key(SubjectFactA, SubjectKey),
    fact_subject_key(SubjectFactB, SubjectKey).

%% req_subject_partners(+ReqId, +Side, -Partners)
% Current requirements constraining a subject that ReqId constrains, in
% current_req/1 order: those after ReqId in standard order (Side = after) or
% before it (Side = before).
req_subject_partners(ReqId, Side, Partners) :-
    req_subject_index(Index),
    findall(Position-Partner,
            ( req_subject_fact_key(ReqId, SubjectKey),
              get_assoc(SubjectKey, Index, Entries),
              member(Position-Partner, Entries),
              subject_partner_side(Side, ReqId, Partner) ),
            Partners0),
    sort(Partners0, Partners1),
    pairs_values(Partners1, Partners).

% mutalog-disable-next-line cut_insert: the comparison has at most one solution
subject_partner_side(after, ReqId, Partner) :- ReqId @< Partner.
subject_partner_side(before, ReqId, Partner) :- Partner @< ReqId.

req_subject_fact_key(ReqId, SubjectKey) :-
    % mutalog-disable-next-line goal_true: extra partners are dropped by the pair's own constrains check
    kb_relationship(constrains, ReqId, SubjectFactId),
    fact_subject_key(SubjectFactId, SubjectKey).

% Memoized per KB generation, like the predicate index below.
req_subject_index(Index) :-
    index_verification_key(req_subjects, Key),
    (   kb_req_subject_memo(Key, Cached)
    ->  Index = Cached
    ;   findall(ReqId, current_req(ReqId), ReqIds),
        findall(SubjectKey-(Position-ReqId),
                ( nth1(Position, ReqIds, ReqId),
                  req_subject_fact_key(ReqId, SubjectKey) ),
                Pairs0),
        sort(Pairs0, Pairs),
        group_pairs_by_key(Pairs, Grouped),
        list_to_assoc(Grouped, Computed),
        retractall(kb_req_subject_memo(_, _)),
        assertz(kb_req_subject_memo(Key, Computed)),
        Index = Computed
    ).

predicate_conflict_pair(ReqA, ReqB, FactA, FactB, Namespace, Name, Args, PolarityA, PolarityB) :-
    % A bound ReqA with an unbound ReqB takes the last branch.
    % mutalog-disable-next-line goal_true,goal_fail: routing only; the last branch gives the same pairs
    (   nonvar(ReqB), var(ReqA)
    ->  current_req(ReqB),
        findall(Position-Partner,
                ( effective_req_predicate(ReqB, _, PartnerNs, PartnerName, PartnerArgs, _),
                  current_req_predicate(PartnerNs-PartnerName-PartnerArgs, Position, Partner),
                  Partner @< ReqB ),
                Partners0),
        sort(Partners0, Partners),
        member(_-ReqA, Partners)
    % mutalog-disable-next-line negate,goal_true,goal_fail: routing only; the last branch gives the same pairs
    ;   nonvar(ReqA), nonvar(ReqB)
    ->  current_req(ReqA),
        current_req(ReqB),
        ReqA @< ReqB
    ;   current_req(ReqA),
        findall(Position-Partner,
                ( effective_req_predicate(ReqA, _, PartnerNs, PartnerName, PartnerArgs, _),
                  current_req_predicate(PartnerNs-PartnerName-PartnerArgs, Position, Partner),
                  ReqA @< Partner ),
                Partners0),
        sort(Partners0, Partners),
        member(_-ReqB, Partners)
    ),
    effective_req_predicate(ReqA, FactA, Namespace, Name, Args, PolarityA),
    effective_req_predicate(ReqB, FactB, Namespace, Name, Args, PolarityB).

%% current_req_predicate(+Signature, -Position, -ReqId)
% A current requirement stating a predicate fact with Signature
% (Namespace-Name-Args), and its position in current_req/1 order.
current_req_predicate(Signature, Position, ReqId) :-
    req_predicate_index(Index),
    get_assoc(Signature, Index, Entries),
    member(Position-ReqId, Entries).

% Memoized per KB generation, like the decision signatures: reading a
% predicate fact decodes its entity, and every lookup would otherwise read
% the predicate facts of every requirement.
req_predicate_index(Index) :-
    index_verification_key(req_predicates, Key),
    % mutalog-disable-next-line goal_fail: a recomputation gives the same index; the memo only saves it
    (   kb_req_predicate_memo(Key, Cached)
    ->  Index = Cached
    ;   findall(ReqId, current_req(ReqId), ReqIds),
        findall((Namespace-Name-Args)-(Position-ReqId),
                ( nth1(Position, ReqIds, ReqId),
                  effective_req_predicate(ReqId, _, Namespace, Name, Args, _) ),
                Pairs0),
        sort(Pairs0, Pairs),
        group_pairs_by_key(Pairs, Grouped),
        list_to_assoc(Grouped, Computed),
        retractall(kb_req_predicate_memo(_, _)),
        assertz(kb_req_predicate_memo(Key, Computed)),
        Index = Computed
    ).

%% kb_domain_contradiction_pairs_examined(-Count)
% How many distinct pairs of requirement facts the domain-contradictions
% rule compared on the current KB: strict property facts of two current
% requirements constraining the same subject and property, predicate facts
% of two current requirements with the same namespace, name and ordered
% arguments, and decision-predicate facts agreeing on every key argument.
% A check that found no contradiction over zero pairs evaluated nothing, and
% kb_check says so; the count never implies the pairs are consistent.
kb_domain_contradiction_pairs_examined(Count) :-
    findall(FactA-FactB, domain_contradiction_candidate_pair(FactA, FactB), Pairs0),
    sort(Pairs0, Pairs),
    length(Pairs, Count).

domain_contradiction_candidate_pair(FactA, FactB) :-
    subject_conflict_pair(ReqA, ReqB, SubjectKey),
    effective_req_property_fact(ReqA, SubjectKey, FactA, PropertyKey, _, _, _, _, _, _, _, _),
    effective_req_property_fact(ReqB, SubjectKey, FactB, PropertyKey, _, _, _, _, _, _, _, _),
    FactA \= FactB.
domain_contradiction_candidate_pair(FactA, FactB) :-
    predicate_conflict_pair(_ReqA, _ReqB, FactA, FactB, _Namespace, _Name, _Args, _, _),
    FactA \= FactB.
domain_contradiction_candidate_pair(FactA, FactB) :-
    decision_signatures(Signatures),
    % mutalog-disable-next-line goal_true,literal: with no signatures decision_req_fact fails anyway; this only skips the search
    Signatures \== [],
    decision_conflict_pair(Signatures, _, _, FactA, FactB, _, _, _, _, _, _, _, _).

%% decision_conflict_pair(+Signatures, ?ReqA, ?ReqB, -FactA, -FactB, -Namespace, -Name, -ArgsA, -ArgsB, -PolarityA, -PolarityB, -KeyPositions, -DecisionPosition)
% Two decision-predicate facts of current requirements ReqA @< ReqB that
% agree on every key argument.  Starts from the bound requirement.
decision_conflict_pair(Signatures, ReqA, ReqB, FactA, FactB, Namespace, Name,
                       ArgsA, ArgsB, PolarityA, PolarityB, KeyPositions, DecisionPosition) :-
    % mutalog-disable-next-line negate,goal_true,goal_fail: routing only; the second branch gives the same pairs
    (   var(ReqA), nonvar(ReqB)
    ->  decision_req_fact(Signatures, ReqB, FactB, Namespace, Name, ArgsB, PolarityB, KeyPositions, DecisionPosition),
        length(ArgsB, Arity),
        length(ArgsA, Arity),
        bind_key_arguments(KeyPositions, ArgsB, ArgsA),
        current_req(ReqA),
        ReqA @< ReqB,
        effective_req_predicate(ReqA, FactA, Namespace, Name, ArgsA, PolarityA)
    ;   decision_req_fact(Signatures, ReqA, FactA, Namespace, Name, ArgsA, PolarityA, KeyPositions, DecisionPosition),
        length(ArgsA, Arity),
        length(ArgsB, Arity),
        bind_key_arguments(KeyPositions, ArgsA, ArgsB),
        current_req(ReqB),
        ReqA @< ReqB,
        effective_req_predicate(ReqB, FactB, Namespace, Name, ArgsB, PolarityB)
    ),
    FactA \= FactB.

decision_req_fact(Signatures, ReqId, FactId, Namespace, Name, Args, Polarity, KeyPositions, DecisionPosition) :-
    current_req(ReqId),
    effective_req_predicate(ReqId, FactId, Namespace, Name, Args, Polarity),
    length(Args, Arity),
    memberchk(decision_signature(Namespace, Name, Arity, KeyPositions, DecisionPosition), Signatures).

%% decision_predicate(?Namespace, ?Name, ?Arity, -KeyPositions, -DecisionPosition)
% A predicate whose key arguments (1-based KeyPositions) determine one
% allow/deny decision argument.  A project-local predicate_schema decides
% this for its own signature: it must declare key_arguments and name a
% non-key argument `decision`.  Without a project schema the built-in
% catalog entry applies.
decision_predicate(Namespace, Name, Arity, KeyPositions, DecisionPosition) :-
    decision_signatures(Signatures),
    member(decision_signature(Namespace, Name, Arity, KeyPositions, DecisionPosition), Signatures).

%% decision_signatures(-Signatures)
% All decision predicates of the current KB, memoized per graph, RDF
% generation and legacy fact count like the entity property memo.
decision_signatures(Signatures) :-
    index_verification_key(decision_signatures, Key),
    % mutalog-disable-next-line goal_fail: a recomputation gives the same signatures; the memo only saves it
    (   kb_decision_signature_memo(Key, Cached)
    ->  Signatures = Cached
    ;   compute_decision_signatures(Computed),
        retractall(kb_decision_signature_memo(_, _)),
        assertz(kb_decision_signature_memo(Key, Computed)),
        Signatures = Computed
    ).

compute_decision_signatures(Signatures) :-
    findall(Namespace-Name-Arity,
            predicate_schema(_SchemaId, Namespace, Name, Arity, _Names, _Types),
            SchemaSignatures0),
    sort(SchemaSignatures0, SchemaSignatures),
    findall(decision_signature(Namespace, Name, Arity, KeyPositions, DecisionPosition),
            (   member(Namespace-Name-Arity, SchemaSignatures),
                schema_decision_positions(Namespace, Name, Arity, KeyPositions, DecisionPosition)
            ),
            FromSchemas),
    findall(decision_signature(Namespace, Name, Arity, KeyPositions, DecisionPosition),
            (   builtin_decision_predicate(Namespace, Name, Arity, KeyPositions, DecisionPosition),
                \+ memberchk(Namespace-Name-Arity, SchemaSignatures)
            ),
            Builtins),
    append(FromSchemas, Builtins, Signatures).

schema_decision_positions(Namespace, Name, Arity, KeyPositions, DecisionPosition) :-
    once(( predicate_schema_keys(Namespace, Name, Arity, KeyPositions),
           predicate_schema(_SchemaId, Namespace, Name, Arity, ArgumentNames, _ArgumentTypes),
           nth1(DecisionPosition, ArgumentNames, decision),
           \+ memberchk(DecisionPosition, KeyPositions) )).

%% bind_key_arguments(+KeyPositions, +ArgsA, ?ArgsB)
% Unify ArgsB with ArgsA on every key position.
bind_key_arguments([], _ArgsA, _ArgsB).
bind_key_arguments([Position|Positions], ArgsA, ArgsB) :-
    nth1(Position, ArgsA, Value),
    nth1(Position, ArgsB, Value),
    bind_key_arguments(Positions, ArgsA, ArgsB).

%% builtin_decision_predicate(?Namespace, ?Name, ?Arity, ?KeyPositions, ?DecisionPosition)
% Built-in catalog predicates with a closed allow/deny decision.  Keep in
% step with key_arguments in packages/cli/src/operations/modeling/
% predicate-catalog-4.ts (permission_rule: actor, action, resource).
builtin_decision_predicate(default, permission_rule, 4, [1, 2, 3], 4).

%% builtin_predicate_signature(?Name, ?SchemaId, ?ArgumentNames)
% The catalog id and argument names of a built-in decision predicate.  The
% id is the one kb_model accepts as schemaId; no entity with that id is
% stored, so a kb_query by id finds nothing.  Keep in step with
% builtin_decision_predicate/5 and the catalog entry in
% packages/cli/src/operations/modeling/predicate-catalog-4.ts.
builtin_predicate_signature(permission_rule, 'FACT-SCHEMA-PERMISSION-RULE', [actor, action, resource, decision]).

%% effective_decision(+Decision, +Polarity, -Effect)
effective_decision(allow, assert, allow).
effective_decision(allow, deny, deny).
effective_decision(deny, _Polarity, deny).

property_conflict_side(ReqId, FactId, SubjectKey, PropertyKey, Operator, ValueType, Value, Unit, Scope, Polarity, ValidFrom, ValidTo, Side) :-
    entity_evidence_source(ReqId, req, RequirementSource),
    fact_evidence_fields(FactId, FactSource, ClaimKey, ClaimText, _CanonicalKey),
    Side = _{
        requirementId: ReqId,
        requirementSource: RequirementSource,
        factId: FactId,
        factSource: FactSource,
        claimKey: ClaimKey,
        claimText: ClaimText,
        term: _{
            subjectKey: SubjectKey,
            propertyKey: PropertyKey,
            operator: Operator,
            valueType: ValueType,
            value: Value,
            unit: Unit,
            scope: Scope,
            polarity: Polarity,
            validFrom: ValidFrom,
            validTo: ValidTo
        }
    }.

predicate_conflict_side(ReqId, FactId, Namespace, Name, Args, Polarity, Side) :-
    entity_evidence_source(ReqId, req, RequirementSource),
    fact_evidence_fields(FactId, FactSource, ClaimKey, ClaimText, CanonicalKey),
    Side = _{
        requirementId: ReqId,
        requirementSource: RequirementSource,
        factId: FactId,
        factSource: FactSource,
        claimKey: ClaimKey,
        claimText: ClaimText,
        term: _{
            namespace: Namespace,
            name: Name,
            args: Args,
            polarity: Polarity,
            canonicalKey: CanonicalKey
        }
    }.

entity_evidence_source(EntityId, Type, Source) :-
    kb_entity(EntityId, Type, Props),
    (memberchk(source=RawSource, Props) -> evidence_term_atom(RawSource, Source) ; Source = '').

fact_evidence_fields(FactId, Source, ClaimKey, ClaimText, CanonicalKey) :-
    kb_entity(FactId, fact, Props),
    (memberchk(source=RawSource, Props) -> evidence_term_atom(RawSource, Source) ; Source = ''),
    (memberchk(claim_key=RawClaimKey, Props) -> evidence_term_atom(RawClaimKey, ClaimKey) ; ClaimKey = ''),
    (memberchk(claim_text=RawClaimText, Props) -> evidence_term_atom(RawClaimText, ClaimText) ; ClaimText = ''),
    (memberchk(canonical_key=RawCanonicalKey, Props) -> evidence_term_atom(RawCanonicalKey, CanonicalKey) ; CanonicalKey = '').

evidence_term_atom(Raw, Atom) :-
    unwrap_rdf_value(Raw, Value),
    (   atom(Value)
    ->  Atom = Value
    ;   string(Value)
    ->  atom_string(Atom, Value)
    ;   term_string(Value, String), atom_string(Atom, String)
    ).

%% effective_req_predicate(+ReqId, -FactId, -Namespace, -Name, -Args, -Polarity)
% Ground predicate claim required by a requirement.
effective_req_predicate(ReqId, FactId, Namespace, Name, Args, Polarity) :-
    kb_relationship(requires_predicate, ReqId, FactId),
    predicate_fact(FactId, Namespace, Name, Args, Polarity).

opposite_predicate_polarity(assert, deny).
opposite_predicate_polarity(deny, assert).

%% fact_subject_key(+FactId, -SubjectKey)
% Extract the normalized subject key for strict subject facts.
fact_subject_key(FactId, SubjectKey) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=KindRaw, Props),
    normalize_term_atom(KindRaw, Kind),
    Kind = subject,
    memberchk(subject_key=SubjectRaw, Props),
    normalize_term_atom(SubjectRaw, SubjectKey).

%% fact_property_tuple(+FactId, -Subject, -Property, -Op, -ValType, -Value, -Unit, -Scope, -Polarity)
% Extract typed property_value fact properties with defaults.
fact_property_tuple(FactId, Subject, Property, Op, ValType, Value, Unit, Scope, Polarity) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=KindRaw, Props),
    normalize_term_atom(KindRaw, Kind),
    Kind = property_value,
    memberchk(subject_key=SubjectRaw, Props),
    normalize_term_atom(SubjectRaw, Subject),
    memberchk(property_key=PropertyRaw, Props),
    normalize_term_atom(PropertyRaw, Property),
    ( memberchk(operator=OpRaw, Props) -> normalize_term_atom(OpRaw, Op) ; Op = eq ),
    ( memberchk(value_type=ValTypeRaw, Props) -> normalize_term_atom(ValTypeRaw, ValType) ; ValType = string ),
    value_from_props(Props, ValType, Value),
    ( memberchk(unit=UnitRaw, Props) -> normalize_term_atom(UnitRaw, Unit) ; Unit = '' ),
    ( memberchk(scope=ScopeRaw, Props) -> normalize_term_atom(ScopeRaw, Scope) ; Scope = '' ),
    ( memberchk(polarity=PolarityRaw, Props) -> normalize_term_atom(PolarityRaw, Polarity) ; Polarity = require ).

%% canonical_property_tuple(+FactId, -Subject, -Property, -Op, -ValType, -Value, -Unit, -Scope, -Polarity)
% fact_property_tuple/9 with the quantity converted to its canonical base unit
% (units.pl). Used only for comparison; the authored fact is never rewritten.
canonical_property_tuple(FactId, Subject, Property, Op, CanonType, CanonValue, CanonUnit, Scope, Polarity) :-
    fact_property_tuple(FactId, Subject, Property, Op, ValType, Value, Unit, Scope, Polarity),
    canonical_quantity(ValType, Value, Unit, CanonType, CanonValue, CanonUnit).

%% comparison_quantity(+ValType, +Value, +Unit, -Type, -CanonValue, -CanonUnit)
% canonical_quantity/6 for comparisons that depend on the value domain.
% Canonicalization reports any integral value as int, but a value declared
% `number` keeps real semantics: number gt 0 and number lt 1 do not conflict
% even though 0 and 1 are integral.  An int that scales to a fraction
% (int 1 ms is 0.001 s) is compared as a number, which only admits more
% values.
comparison_quantity(ValType, Value, Unit, Type, CanonValue, CanonUnit) :-
    canonical_quantity(ValType, Value, Unit, CanonType, CanonValue, CanonUnit),
    % A number canonicalizes to int or number, so a number side always
    % compares as a number.
    (   ValType == number
    ->  Type = number
    ;   Type = CanonType
    ).

%% predicate_schema(+FactId, -Namespace, -Name, -Arity, -ArgumentNames, -ArgumentTypes)
% Read one project-local ontology predicate schema fact.
% Finding the schemas of a predicate scans every fact, and contradiction
% witnesses, decision signatures and key lookups ask for them per candidate,
% so the schema rows are memoized per KB generation (outside RDF
% transactions), in the order the scan finds them.
predicate_schema(FactId, Namespace, Name, Arity, ArgumentNames, ArgumentTypes) :-
    var(FactId),
    \+ rdf_active_transaction(_),
    !,
    predicate_schema_rows(Rows),
    member(schema(FactId, Namespace, Name, Arity, ArgumentNames, ArgumentTypes), Rows).
predicate_schema(FactId, Namespace, Name, Arity, ArgumentNames, ArgumentTypes) :-
    predicate_schema_scan(FactId, Namespace, Name, Arity, ArgumentNames, ArgumentTypes).

predicate_schema_rows(Rows) :-
    index_verification_key(predicate_schemas, Key),
    (   kb_predicate_schema_memo(Key, Cached)
    ->  Rows = Cached
    ;   findall(schema(FactId, Namespace, Name, Arity, ArgumentNames, ArgumentTypes),
                predicate_schema_scan(FactId, Namespace, Name, Arity, ArgumentNames, ArgumentTypes),
                Computed),
        retractall(kb_predicate_schema_memo(_, _)),
        assertz(kb_predicate_schema_memo(Key, Computed)),
        Rows = Computed
    ).

predicate_schema_scan(FactId, Namespace, Name, Arity, ArgumentNames, ArgumentTypes) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=KindRaw, Props),
    normalize_term_atom(KindRaw, predicate_schema),
    memberchk(predicate_name=NameRaw, Props),
    normalize_term_atom(NameRaw, Name),
    ( memberchk(predicate_namespace=NamespaceRaw, Props) -> normalize_term_atom(NamespaceRaw, Namespace) ; Namespace = default ),
    memberchk(predicate_arity=ArityRaw, Props),
    normalize_term_integer(ArityRaw, Arity),
    memberchk(argument_names=ArgumentNamesRaw, Props),
    normalize_term_atom_list(ArgumentNamesRaw, ArgumentNames),
    memberchk(argument_types=ArgumentTypesRaw, Props),
    normalize_term_atom_list(ArgumentTypesRaw, ArgumentTypes).

%% predicate_schema_keys(?Namespace, ?Name, ?Arity, -KeyPositions)
% A predicate_schema that declares key_arguments states a functional
% dependency: the remaining arguments are determined by the key arguments.
% KeyPositions are the 1-based positions of the named key arguments.  A
% predicate without this declaration is treated as multivalued, so two atoms
% of it are never assumed to describe the same fact.
predicate_schema_keys(Namespace, Name, Arity, KeyPositions) :-
    predicate_schema(FactId, Namespace, Name, Arity, ArgumentNames, _ArgumentTypes),
    kb_entity(FactId, fact, Props),
    memberchk(key_arguments=KeysRaw, Props),
    normalize_term_atom_list(KeysRaw, KeyNames),
    KeyNames \= [],
    length(ArgumentNames, Arity),
    maplist(argument_name_position(ArgumentNames), KeyNames, Positions0),
    sort(Positions0, KeyPositions).

argument_name_position(ArgumentNames, KeyName, Position) :-
    once(nth1(Position, ArgumentNames, KeyName)).

%% predicate_fact(+FactId, -Namespace, -Name, -Args, -Polarity)
% Read one ground ontology predicate fact.
predicate_fact(FactId, Namespace, Name, Args, Polarity) :-
    kb_entity(FactId, fact, Props),
    memberchk(fact_kind=KindRaw, Props),
    normalize_term_atom(KindRaw, predicate),
    memberchk(predicate_name=NameRaw, Props),
    normalize_term_atom(NameRaw, Name),
    ( memberchk(predicate_namespace=NamespaceRaw, Props) -> normalize_term_atom(NamespaceRaw, Namespace) ; Namespace = default ),
    memberchk(predicate_args=ArgsRaw, Props),
    normalize_term_atom_list(ArgsRaw, Args),
    ( memberchk(polarity=PolarityRaw, Props) -> normalize_term_atom(PolarityRaw, Polarity) ; Polarity = assert ).

normalize_term_atom_list(Raw, Atoms) :-
    unwrap_rdf_value(Raw, Value),
    is_list(Value),
    maplist(normalize_term_atom, Value, Atoms).

%% normalize_literal_atom_list(+Raw, -Atoms)
% The members of a stored list as atoms, verbatim. Unlike
% normalize_term_atom_list it keeps a member's '/' segments, so set members
% such as rxjs/operators, GET /api/users or finance/de stay whole.
normalize_literal_atom_list(Raw, Atoms) :-
    unwrap_rdf_value(Raw, Value),
    is_list(Value),
    maplist(normalize_literal_atom, Value, Atoms).

normalize_literal_atom(Raw, Atom) :-
    unwrap_rdf_value(Raw, Value),
    (   atom(Value) -> Atom = Value
    ;   string(Value) -> atom_string(Atom, Value)
    ;   term_string(Value, String), atom_string(Atom, String)
    ).

normalize_term_integer(Raw, Integer) :-
    unwrap_rdf_value(Raw, Value),
    (   integer(Value)
    ->  Integer = Value
    ;   atom(Value)
    ->  atom_number(Value, Integer)
    ;   string(Value)
    ->  number_string(Integer, Value)
    ;   Value = ^^(Nested, _Type)
    ->  normalize_term_integer(Nested, Integer)
    ).

%% fact_valid_interval(+FactId, -ValidFrom, -ValidTo)
% Extract optional validity bounds for property_value facts.
fact_valid_interval(FactId, ValidFrom, ValidTo) :-
    kb_entity(FactId, fact, Props),
    ( memberchk(valid_from=FromRaw, Props) -> normalize_term_atom(FromRaw, ValidFrom) ; ValidFrom = '' ),
    ( memberchk(valid_to=ToRaw, Props) -> normalize_term_atom(ToRaw, ValidTo) ; ValidTo = '' ).

%% effective_req_property(+ReqId, -SubjectKey, -PropertyKey, -Operator, -ValueType, -Value, -Unit, -Scope, -Polarity)
% Effective strict property constraint for a current requirement.
effective_req_property(ReqId, SubjectKey, PropertyKey, Operator, ValueType, Value, Unit, Scope, Polarity) :-
    effective_req_property_fact(ReqId, SubjectKey, _FactId, PropertyKey, Operator, ValueType, Value, Unit, Scope, Polarity, _ValidFrom, _ValidTo).

%% effective_req_property_fact(+ReqId, -SubjectKey, -FactId, -PropertyKey, -Operator, -ValueType, -Value, -Unit, -Scope, -Polarity, -ValidFrom, -ValidTo)
% Internal helper retaining the source property fact and validity window.
effective_req_property_fact(ReqId, SubjectKey, FactId, PropertyKey, Operator, ValueType, Value, Unit, Scope, Polarity, ValidFrom, ValidTo) :-
    kb_relationship(constrains, ReqId, SubjectFactId),
    fact_subject_key(SubjectFactId, SubjectKey),
    kb_relationship(requires_property, ReqId, FactId),
    fact_property_tuple(FactId, PropertySubjectKey, PropertyKey, Operator, ValueType, Value, Unit, Scope, Polarity),
    PropertySubjectKey = SubjectKey,
    fact_valid_interval(FactId, ValidFrom, ValidTo).

%% value_from_props(+Props, +ValType, -Value)
% Extract the appropriate value field based on value_type.
% Handles RDF literal values (^^(Value, Type)) by unwrapping them.
value_from_props(Props, ValType, Value) :-
    (   value_field_key(ValType, Key),
        memberchk(Key=ValueRaw, Props),
        field_value(ValType, ValueRaw, Value0)
    ->  Value = Value0
    ;   Value = ''
    ).

value_field_key(string, value_string).
value_field_key(int, value_int).
value_field_key(number, value_number).
value_field_key(bool, value_bool).
value_field_key(set, value_set).

% A set value is its sorted, unique members, so two facts naming the same set
% in any order compare equal.
field_value(ValType, ValueRaw, Value) :-
    (   ValType == set
    ->  normalize_literal_atom_list(ValueRaw, Atoms),
        sort(Atoms, Value)
    ;   unwrap_rdf_value(ValueRaw, Value)
    ).

%% unwrap_rdf_value(+Raw, -Value)
% Unwrap RDF literal ^^(Value, Type) to raw value.
unwrap_rdf_value(^^(Value, _Type), Value) :- !.
unwrap_rdf_value(Value, Value).

%% polarity_conflict(..., -Reason)
% Detect require vs forbid only when the rest of the normalized tuple matches.
% Every goal is deterministic, so there is at most one answer.
polarity_conflict(Subject, Property, OpA, TypeA, ValA, UnitA, ScopeA, PolarityA,
                  OpB, TypeB, ValB, UnitB, ScopeB, PolarityB, Reason) :-
    memberchk(PolarityA-PolarityB, [require-forbid, forbid-require]),
    compatible_types(TypeA, TypeB),
    unit_compatible(UnitA, UnitB),
    scope_intersects(ScopeA, ScopeB),
    OpA == OpB,
    same_value(TypeA, ValA, TypeB, ValB),
    (   PolarityA == require
    ->  format(atom(Reason), 'Polarity conflict on ~w.~w: ~w ~w vs forbid', [Subject, Property, OpA, ValA])
    ;   format(atom(Reason), 'Polarity conflict on ~w.~w: forbid vs ~w ~w', [Subject, Property, OpB, ValB])
    ).

%% property_conflict(..., -Reason)
% Detect value conflicts between two property constraints on the same subject/property.
property_conflict(Subject, Property, OpA, TypeA, ValA, UnitA, Polarity,
                  OpB, TypeB, ValB, UnitB, Polarity, Reason) :-
    unit_compatible(UnitA, UnitB),
    compatible_types(TypeA, TypeB),
    conflict_value_type(TypeA, TypeB, Type),
    values_conflict(OpA, ValA, OpB, ValB, Type),
    format(atom(Reason), 'Value conflict on ~w.~w: ~w ~w vs ~w ~w', [Subject, Property, OpA, ValA, OpB, ValB]).

%% conflict_value_type(+TypeA, +TypeB, -Type)
% The value domain both constraints are compared in.  A property is treated as
% integer-valued only when both sides declare int; a mixed int/number pair is
% compared over the reals so a conflict is never claimed from one side's
% narrower declaration.
conflict_value_type(int, int, int) :- !.
conflict_value_type(TypeA, TypeB, number) :-
    is_numeric_type(TypeA),
    is_numeric_type(TypeB),
    !.
conflict_value_type(Type, _, Type).

%% compatible_types(+TypeA, +TypeB)
% Types are compatible if they are the same or both numeric.
compatible_types(TypeA, TypeB) :-
    (   TypeA == TypeB
    ->  true
    ;   memberchk(TypeA-TypeB, [int-number, number-int])
    ).

%% unit_compatible(+UnitA, +UnitB)
% Units are compatible when equal or when one side is unspecified.
unit_compatible(UnitA, UnitB) :-
    (   UnitA == ''
    ->  true
    ;   UnitB == ''
    ->  true
    ;   UnitA == UnitB
    ).

%% scope_intersects(+ScopeA, +ScopeB)
% Scopes intersect when equal or when one side is unspecified.
scope_intersects(ScopeA, ScopeB) :-
    (   ScopeA == ''
    ->  true
    ;   ScopeB == ''
    ->  true
    ;   ScopeA == ScopeB
    ).

%% intervals_overlap(+FromA, +ToA, +FromB, +ToB)
% Validity windows overlap unless one ends strictly before the other begins.
intervals_overlap(FromA, ToA, FromB, ToB) :-
    \+ interval_ends_before(ToA, FromB),
    \+ interval_ends_before(ToB, FromA).

% An open end ('') never ends before anything, and nothing ends before an
% open start: '' sorts before every other atom.
interval_ends_before(To, From) :-
    To \== '',
    To @< From.

%% same_value(+TypeA, +ValA, +TypeB, +ValB)
% Compare scalar values with numeric coercion for int/number pairs.
same_value(TypeA, ValA, TypeB, ValB) :-
    (   is_numeric_type(TypeA),
        is_numeric_type(TypeB)
    ->  ValA =:= ValB
    ;   ValA == ValB
    ).

%% values_conflict(+OpA, +ValA, +OpB, +ValB, +Type)
% Detect specific value conflicts based on operators and types.

% Exact value conflict: eq X vs eq Y where X \= Y
values_conflict(eq, ValA, eq, ValB, Type) :-
    % mutalog-disable-next-line cut_insert: the numeric clause leaves eq against eq to this one
    \+ same_value(Type, ValA, Type, ValB).

% A set fact with includes says every member of its set has the property;
% eq on a set says exactly those members do. Two includes facts always agree
% (the members having the property include both sets); includes conflicts
% with eq only when it names a member the eq set leaves out.
values_conflict(includes, Included, eq, Exact, set) :-
    % mutalog-disable-next-line cut_insert: no later clause matches includes against eq
    \+ subtract(Included, Exact, []).
values_conflict(eq, Exact, includes, Included, set) :-
    % mutalog-disable-next-line cut_insert: no later clause matches eq against includes
    \+ subtract(Included, Exact, []).

% subset_of says every member with the property is in its set, excludes that
% no member of its set has it.  subset_of conflicts with a set that must have
% the property (eq or includes) when that set names a member outside it;
% excludes conflicts when the two sets share a member.  subset_of and excludes
% never conflict with each other or themselves: the empty set satisfies them.
values_conflict(subset_of, Allowed, Op, Required, set) :-
    % mutalog-disable-next-line cut_insert: no later clause matches subset_of against eq or includes
    memberchk(Op, [eq, includes]),
    \+ subtract(Required, Allowed, []).
values_conflict(Op, Required, subset_of, Allowed, set) :-
    % mutalog-disable-next-line cut_insert: no later clause matches eq or includes against subset_of
    memberchk(Op, [eq, includes]),
    \+ subtract(Required, Allowed, []).
values_conflict(excludes, Excluded, Op, Required, set) :-
    % mutalog-disable-next-line cut_insert: no later clause matches excludes against eq or includes
    memberchk(Op, [eq, includes]),
    intersection(Excluded, Required, [_|_]).
values_conflict(Op, Required, excludes, Excluded, set) :-
    % mutalog-disable-next-line cut_insert: no later clause matches eq or includes against excludes
    memberchk(Op, [eq, includes]),
    intersection(Excluded, Required, [_|_]).

% Eq/neq conflict on the same scalar value.
values_conflict(eq, ValA, neq, ValB, Type) :-
    % mutalog-disable-next-line cut_insert: the numeric clause leaves eq against neq to this one
    same_value(Type, ValA, Type, ValB).
values_conflict(neq, ValA, eq, ValB, Type) :-
    % mutalog-disable-next-line cut_insert: the numeric clause leaves neq against eq to this one
    same_value(Type, ValA, Type, ValB).

% Numeric conflict: the two comparisons admit no common value of the type's
% domain.  `number` ranges over the reals; `int` ranges over the integers, so
% gt 0 and lt 1 conflict for int (no integer lies strictly between them) but
% not for number.  This covers every operator pair (eq/gt, lte/gt at the same
% bound, gte/gt, ...) instead of a hand-written table.  neq/neq never
% conflicts and eq/neq is handled above.
values_conflict(OpA, ValA, OpB, ValB, Type) :-
    % Only the numeric types have integer variables to name.
    type_integer_variables(Type, IntegerVariables),
    numeric_operator(OpA),
    numeric_operator(OpB),
    \+ ( OpA == eq, OpB == eq ),
    % mutalog-disable-next-line goal_true: a numeric comparison against neq alone never conflicts
    \+ ( OpA == eq, OpB == neq ),
    % mutalog-disable-next-line goal_true: neq against one numeric comparison never conflicts
    \+ ( OpA == neq, OpB == eq ),
    number(ValA), number(ValB),
    \+ numeric_constraints_satisfiable([c(OpA, X, ValA), c(OpB, X, ValB)], IntegerVariables).

type_integer_variables(int, all).
% mutalog-disable-next-line literal: a fresh variable in the list names no constrained variable
type_integer_variables(number, []).

numeric_operator(Op) :- memberchk(Op, [eq, neq, lt, lte, gt, gte]).

%% is_numeric_type(+Type)
% True for numeric value types.
is_numeric_type(int).
is_numeric_type(number).

normalize_term_atom(Val^^_Type, Atom) :-
    !,
    normalize_term_atom(Val, Atom).
normalize_term_atom(literal(type(_, Val)), Atom) :-
    !,
    normalize_term_atom(Val, Atom).
normalize_term_atom(Val, Atom) :-
    string(Val),
    !,
    atom_string(ValAtom, Val),
    normalize_uri_atom(ValAtom, Atom).
normalize_term_atom(Val, Atom) :-
    atom(Val),
    !,
    normalize_uri_atom(Val, Atom).
normalize_term_atom(Val, Atom) :-
    term_string(Val, ValStr),
    atom_string(ValAtom, ValStr),
    normalize_uri_atom(ValAtom, Atom).

normalize_uri_atom(Value, Atom) :-
    (   sub_atom(Value, _, _, _, '/')
    ->  atomic_list_concat(Parts, '/', Value),
        last(Parts, Last),
        Atom = Last
    ;   Atom = Value
    ).

%% symbol_no_req_coverage(+Symbol, -Reason)
% Find symbols that lack canonical production requirement coverage.
% A linkless record of non-behavioral code (see
% linkless_non_behavioral_symbol/1) owns no requirement, so it owes no
% requirement coverage either.
symbol_no_req_coverage(Symbol, no_qualifying_production_coverage) :-
    production_symbol(Symbol),
    \+ linkless_non_behavioral_symbol(Symbol),
    \+ production_symbol_covered_for_requirement(Symbol, _).

%% linkless_non_behavioral_symbol(+Symbol)
% A symbol record whose symbol_role is structural, type-shape, config or
% module and that has no implements link. It records a declaration without
% claiming requirement ownership: symbol-traceability and symbol-coverage do
% not flag it. A missing, unknown or behavioral role is never exempt, and a
% non-behavioral symbol that does carry implements keeps every rule.
linkless_non_behavioral_symbol(Symbol) :-
    kb_entity(Symbol, symbol, Props),
    memberchk(symbol_role=RawRole, Props),
    normalize_term_atom(RawRole, Role),
    non_behavioral_role(Role),
    \+ kb_relationship(implements, Symbol, _).


%% production_symbol_covered_for_requirement(+Symbol, +Req)
% Production coverage requires a covered_by edge and a canonical requirement/test path.
production_symbol_covered_for_requirement(Symbol, Req) :-
    production_symbol(Symbol),
    kb_relationship(covered_by, Symbol, Test),
    test_covers_requirement(Test, Req).

symbol_has_req_coverage(Symbol, Req) :-
    production_symbol_covered_for_requirement(Symbol, Req).

% A test that validates a scenario does not make the scenario a requirement:
% scenarios count only through the requirement that specifies them.
test_covers_requirement(Test, Req) :-
    requirement_verified_by_test(Req, Test),
    once(kb_entity(Req, req, _)),
    requirement_test_fallback_allowed(Req),
    test_satisfies_requirement_semantics(Test, Req).
test_covers_requirement(Test, Req) :-
    % Coverage asks which requirement a known test covers; walking every
    % specified_by edge for each test made that quadratic. Start from the
    % bound end; the solutions are the same either way.
    (   var(Req), nonvar(Test)
    ->  scenario_verified_by_test(Scenario, Test),
        kb_relationship(specified_by, Req, Scenario)
    ;   kb_relationship(specified_by, Req, Scenario),
        scenario_verified_by_test(Scenario, Test)
    ),
    test_satisfies_requirement_semantics(Test, Req).

%% production_symbol_untested(+Symbol)
% Production symbol with no covered_by test evidence at all.
production_symbol_untested(Symbol) :-
    production_symbol(Symbol),
    \+ kb_relationship(covered_by, Symbol, _).

% Helper predicate for readability - symbols with no traceability
symbol_uncovered(Symbol) :-
    production_symbol(Symbol),
    \+ production_symbol_covered_for_requirement(Symbol, _).


coerce_timestamp_atom(Val^^_Type, Atom) :-
    !,
    coerce_timestamp_atom(Val, Atom).
coerce_timestamp_atom(literal(type(_, Val)), Atom) :-
    !,
    coerce_timestamp_atom(Val, Atom).
coerce_timestamp_atom(Val, Atom) :-
    atom(Val),
    !,
    Atom = Val.
coerce_timestamp_atom(Val, Atom) :-
    string(Val),
    !,
    atom_string(Atom, Val).
coerce_timestamp_atom(Val, Atom) :-
    term_string(Val, Str),
    atom_string(Atom, Str).


%% Staged symbol traceability predicates
%% These support the pre-commit traceability gate feature

%% Dynamic declarations for overlay facts
:- dynamic changed_symbol/1.
:- dynamic changed_symbol_loc/5.
:- dynamic changed_symbol_req/2.
:- dynamic changed_symbol_kind/2.
:- dynamic changed_symbol_callable/1.

%% changed_symbol_missing_req(+Symbol, +MinLinks, -Count)
% True if Symbol has fewer than MinLinks requirement connections.
% changed_symbol_req/2 overlay facts carry the implements links the symbol
% manifest resolves for a changed symbol (including a directory-local
% symbols.yaml); source code comments never produce one.
changed_symbol_missing_req(Symbol, MinLinks, Count) :-
    changed_symbol(Symbol),
    \+ executable_test_symbol(Symbol),
    \+ changed_symbol_link_exempt(Symbol),
    findall(Req, symbol_owns_requirement(Symbol, Req), KbReqs),
    findall(Req, changed_symbol_req(Symbol, Req), OverlayReqs),
    append(KbReqs, OverlayReqs, AllReqs),
    sort(AllReqs, UniqueReqs),
    length(UniqueReqs, Count),
    Count < MinLinks.

%% changed_symbol_link_exempt(+Symbol)
% A changed declaration recorded as linkless non-behavioral code needs no
% requirement link, unless the extractor reports a behavioral kind for it
% (function, class, method, property or accessor) or a variable whose value
% is a function (changed_symbol_callable/1): those always need one.
changed_symbol_link_exempt(Symbol) :-
    linkless_non_behavioral_symbol(Symbol),
    \+ (   changed_symbol_kind(Symbol, Kind),
            behavioral_kind(Kind)
        ),
    \+ changed_symbol_callable(Symbol).

%% changed_symbol_no_req_coverage(+ExtraSymbols, -Symbol)
% The full-check symbol-coverage rule restricted to a staged change set: the
% overlay changed_symbol/1 facts plus ExtraSymbols (symbols whose staged
% manifest entry changed). It reuses symbol_no_req_coverage/2, so the staged
% gate and `kibi check` judge coverage identically: a direct req->test edge
% counts only while the requirement has no scenario.
changed_symbol_no_req_coverage(ExtraSymbols, Symbol) :-
    findall(Candidate,
            (   changed_symbol(Candidate)
            ;   member(Candidate, ExtraSymbols)
            ),
            Candidates0),
    sort(Candidates0, Candidates),
    member(Symbol, Candidates),
    symbol_no_req_coverage(Symbol, _).

%% changed_symbol_violation(+Symbol, +MinLinks, -Count, -File, -Line, -Col, -Name)
% Full violation record for a changed symbol missing requirements.
changed_symbol_violation(Symbol, MinLinks, Count, File, Line, Col, Name) :-
    changed_symbol_missing_req(Symbol, MinLinks, Count),
    (   changed_symbol_loc(Symbol, FileRaw, Line, Col, NameRaw)
    ->  File = FileRaw, Name = NameRaw
    ;   File = '', Line = 0, Col = 0, Name = ''
    ).

%% check_req_contradiction(+ReqId)
% Validates that a requirement has no contradictions with current requirements.
% Called within a transaction after asserting entity and relationships.
% Throws error(kb_contradiction(Details)) if contradictions are found.
% A requirement that ReqId supersedes is no longer current, and every pair
% joins two current requirements, so a direct supersedes edge from the new
% requirement to the conflicting one already allows the write.
check_req_contradiction(ReqId) :-
    % Collect all contradictions involving this requirement
    findall(Reason-OtherReq, (
        contradicting_reqs(ReqId, OtherReq, Reason)
    ;   contradicting_reqs(OtherReq, ReqId, Reason)
    ), Pairs),
    (   Pairs == []
    ->  true
    ;   % Build actionable error message
        build_contradiction_message(ReqId, Pairs, Message),
        throw(error(kb_contradiction(Pairs), Message))
    ).

%% build_contradiction_message(+ReqId, +Pairs, -Message)
% Build an actionable error message for contradictions.
% Message includes conflicting req IDs, subject/property details, and remediation hints.
build_contradiction_message(ReqId, Pairs, Message) :-
    format(atom(Header), 'Contradiction detected for requirement ~w:', [ReqId]),
    build_contradiction_details(Pairs, Details),
    Remedy = '\n\nTo resolve:\n  1. Add a supersedes relationship from the new requirement to the conflicting one, OR\n  2. Deprecate the conflicting requirement before creating the new one.',
    atom_concat(Header, Details, Temp),
    atom_concat(Temp, Remedy, Message).

build_contradiction_details([], '').
build_contradiction_details([Reason-OtherReq|Rest], Details) :-
    format(atom(Line), '\n  - Conflicts with ~w: ~w', [OtherReq, Reason]),
    build_contradiction_details(Rest, RestDetails),
    atom_concat(Line, RestDetails, Details).
