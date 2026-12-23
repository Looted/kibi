# Engine: framed Prolog protocol

The engine daemon owns one SWI-Prolog child per workspace and branch. This
page describes how the daemon talks to that child.

## The query protocol

The child runs `packages/core/src/query_server.pl`. The daemon writes query
frames to the child's standard input and reads answer frames from its
standard output. Standard input and output are the one transport that behaves
the same on Linux, macOS and Windows with SWI-Prolog 9.0 and later and with
the bundled runtime: no port, no socket file, no firewall prompt, and no
authentication to get wrong, because the pipe belongs to the process that
started the child.

The framing and the thread-per-connection model follow SWI-Prolog's Machine
Query Interface (MQI), but the server is Kibi's own and small. Kibi's
queries already build JSON text, so a frame carries a goal and answers carry
text, with no term serialisation in between.

Both ends are binary streams, so no platform rewrites a line end or a
character, and a carriage return inside a goal or an answer is just a byte.
Every length counts bytes.

```
query:    Q <connection> <id> <bytes>\n<goal text, <bytes> bytes>
check:    C <connection> <id> <bytes>\n<goal text, <bytes> bytes>
answer:   R <id> <T|F> <segments>\n
          then per segment: <bytes>\n<text, <bytes> bytes>
```

- A *connection* is a logical channel. Each one is served by its own Prolog
  thread, so queries on one connection run in order and queries on different
  connections can run at the same time. Connection 0 serves every query; the
  read pool that follows uses connections 1..N for reads.
- A check frame runs nothing from its text: it asks whether a client may run
  it (see [Which goals a client may run](#which-goals-a-client-may-run)).
- A goal's text is read from the frame as a string, never as a list of its
  characters, so a goal as large as the socket takes (64 MiB a request) is
  read. A goal of many terms can still exceed Prolog's stack limit (some tens
  of millions of list elements); that is reported as
  `Not enough resources: stack`.
- Segment 0 holds what the goal wrote to `user_error` (messages, warnings,
  `__KIBI_ERROR__:` terms). On success the other segments are name/value
  pairs of the goal's variables, written quoted. Variables whose name starts
  with `_` and unbound variables are left out; a shared variable appears once
  per name with its own value, and an unbound variable inside a term is
  written as `_N`.
- Output the goal writes to `user_output` is discarded and `user_input` is
  empty while a goal runs, so a goal cannot disturb the frames. Stage markers
  (`__KIBI_STAGE__`, `__KIBI_RUNTIME__`) still reach the parent live: the
  server names the process's own standard error in the `kibi_diagnostic_stream`
  flag and `kb_live_diagnostic` writes them there as well.
- Frame id 0 is the ready frame the server sends once the knowledge base
  modules are loaded.
- The client bounds each answer frame by `maxOutputBytes`; a larger frame
  ends the session with the output-overflow error. Timeouts and cancellation
  still end the whole process, and the daemon starts a fresh one.
- Binding values are written once into a UTF-8 memory file, so a large answer
  is framed with its byte length known without a second pass over the text.

## Concurrent reads

`ReadWriteQueue` (`packages/cli/src/read-write-queue.ts`) orders the daemon's
tasks: reads run beside each other up to the number of read connections, a
write waits for the reads before it, runs alone, and holds back every task
queued after it. This keeps the single-writer rule: writes are exclusive and
reads are shared.

`engineRequestKind` decides which tasks are reads. Typed read methods
(`entities`, `search`, status and check commands) are reads. A query goal is a
read only when every predicate it calls is on the allowlist in
`engine-read-goals.ts`; any goal that calls something else runs alone, on the
main connection. The allowlist is default-deny per report module: it names
each reviewed read predicate of `checks`, `status`, `discovery`,
`domain_subjects`, `claim_obligations` and `code_certificates` explicitly, and
a module-qualified call to any other predicate of those modules — or of
`semantic_quality` or `requirement_proof`, which list no read predicate at
all — makes the goal exclusive, so a write predicate is safe before anyone
lists it. The pool has `min(4, cores)` read connections; set
`KIBI_ENGINE_READ_CONNECTIONS` (0 to 64) to change it, 0 meaning every
request runs alone.

When a session is lost while reads run (timeout, cancellation or crash of the
process), every read in flight ends with the interrupted error. The daemon
runs each such read once more on the recycled session unless its client has
left or cancelled it.

## Which goals a client may run

The `query` method takes Prolog text. Before the daemon runs it, it sends the
text in a check frame to `kibi_goal_guard`
(`packages/core/src/goal_guard.pl`), which reads it as the query server does
and walks the term. It is an allow list with one rule:
every position a goal can be run from is walked, every branch of a disjunction
or if-then-else and every meta-predicate argument and closure included
(`maplist`, `foldl`, `forall`, `ignore`, `catch`, `findall`, `>>` lambdas and
the rest). The walk tracks no bindings, so what stands in such a position, and
what decides what runs, must be written out in the goal:

- the control constructs, a fixed set of built-ins and list predicates, and
  the Kibi predicates the typed operations call;
- `use_module/1` only of a short list of libraries and Kibi's own modules,
  never of a variable;
- `format` only with a constant format string without `~@` or `~W`;
- `throw` only of an atom or a standard or Kibi error class.

`kb_attach/1`, `kb_detach/0` and `kb_migrate_legacy/2` are refused although
`kb` exports them: attaching or migrating a store consults the `.pl` files of
the directory named, which runs their directives. The daemon attaches the
store it serves itself, and Kibi's other callers of these run a Prolog process
of their own.

A client loads a core module with `kb:kb_use_core_module(File)`, which takes
the file name of one of the modules clients call and loads the copy beside the
engine's `kb.pl`.

Anything else is refused, and so are a variable in goal or module position,
dict functional notation and text that does not read as exactly one term (a
closing full stop may be left out; text after it is refused). A goal the guard
runs out of resources on is reported as that, not as refused. A new
predicate an operation needs must be added to the guard. The guard limits what
the socket runs; the socket's directory permissions remain what keeps other
users out, and an allowed Kibi predicate still does what it says, including
writing the store or exporting it to a path the client names.

A certificate bundle does not travel as goal text: the typed `certificates`
command carries it as data, and the daemon puts it in, or reads it from, a
temporary file of its own.

SWI-Prolog reads some terms as messages and formats them, and a format runs a
goal. So errors are reported through `kibi_error_report`
(`packages/core/src/error_report.pl`), which translates only known error
classes and writes every other thrown term out as data.

## Audit of the dynamic predicates

Reads run on several Prolog threads, so every dynamic predicate in
`packages/core/src/*.pl` has a reviewed rule. "Exclusive writes" means only
requests classified as writes assert or retract it, and writes run alone.
"Keyed memo" means a lookup by a key that includes the graph generation:
equal key means equal value, and under Prolog's logical update view a reader
sees either the old or the new fact, so a racing recompute is harmless.

| Predicates | Rule |
| --- | --- |
| `kb_attached/1`, `kb_audit_db/1`, `kb_graph/1`, `kb_attached_snapshot/1`, `kb_storage_mode/1`, `kb_persistency_directory/1`, `kb_commit_sequence/1`, `kb_generation/1`, `kb_legacy_sentinel_stamp/1`, `kb_audit_sequence/1`, `kb_dirty/0`, `entity/4` | Exclusive writes (attach, commit, save, migrate). Reads only look them up. |
| `kb_index_entity/2`, `kb_index_type/2`, `kb_index_tag/2`, `kb_index_source/2`, `kb_index_token/2`, `kb_index_entity_count/1`, `kb_index_triple_count/1`, `kb_index_dirty/0`, `kb_index_verified_key/1` | Rebuilt under `with_kb_mutex` (`kb_lock`, recursive) with a double check (`kb_indexes_current` before and inside the lock); other writes are exclusive. A reader that waits for a rebuild finds the index current and does not rebuild. |
| `json_text_memo/2`, `json_text_memo_size/1`, `logic_rule_memo/2`, `logic_rule_memo_size/1`, `pure_memo/3`, `pure_memo_size/1` | Mutex (`kibi_json_text_memo`, `kibi_logic_rule_memo`, `kibi_pure_memo`): the size counter and the table must change together. |
| `kb_property_fact_index/7` | Mutex (`kibi_property_fact_index`) with a completion sentinel (`kb_property_fact_index(Key, -, -, -, -, -, -)`) and double check: multi-row table populated under the lock so concurrent readers never observe a partial listing or duplicate rows. |
| `kb_entity_props_memo/2`, `kb_entity_props_memo_key/1`, `kb_decision_signature_memo/2`, `kb_req_predicate_memo/2`, `kb_req_subject_memo/2`, `kb_contradiction_witness_memo/2`, `kb_consistency_memo/3`, `kb_predicate_schema_memo/2`, `kb_requirement_proof_memo/3`, `kb_requirement_ladder_memo/3`, `kb_test_receipt_memo/4`, `kb_status_source_index_memo/2`, `kb_scenario_feasibility_memo/3`, `kb_search_ids_memo/4`, `kb_query_ids_memo/3`, `coverage_memo/4`, `domain_index_memo/2`, `workspace_root_memo/2` | Keyed memo: safe as is. |
| `derived_coverage_gap/2`, `derived_symbol_gap/2`, `snapshot_must_req/1`, `snapshot_scenario/1`, `snapshot_test/1`, `snapshot_production_symbol/1`, `snapshot_symbol_req_coverage/1` | `thread_local`: scratch tables of one derivation, private to its thread. |
| `kb_schema_version_override/1` | `thread_local` (already): a per-query override. |
| `changed_symbol/1`, `changed_symbol_loc/5`, `changed_symbol_req/2`, `changed_symbol_kind/2`, `changed_symbol_callable/1`, `ontology_quality_override/2` | Exclusive writes: loaded and cleared by requests that are not on the read allowlist. |
| `cached_exports/2` (`goal_guard.pl`) | Keyed memo of a module's export list, read from its source: two threads may add the same row, which lookups accept. |
| `frame_out/1`, `connection_thread/2` (`query_server.pl`) | `frame_out/1` is written once at startup; `connection_thread/2` is guarded by the mutex `kibi_connection_threads`; `inflight/1` and `owned_memory_file/1` are `thread_local`. |

`what_if_analysis` and `kb_preview_upsert_contradiction` update the entity
index outside a transaction, so they are not on the read allowlist and run
alone.
