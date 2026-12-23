:- encoding(utf8).
:- use_module(library(plunit)).
:- use_module(library(base64), [base64/2]).
:- use_module('../src/kb.pl', []).
:- use_module('../src/checks.pl', []).
:- use_module('../src/goal_guard.pl').

% Which goals the engine socket runs: an allow list checked over the parsed
% goal, meta-predicate arguments included.

verdict(Text, Verdict) :-
    catch(
        (   kibi_check_goal(Text),
            Verdict = accepted
        ),
        error(permission_error(call, kibi_engine_goal, Culprit), _),
        Verdict = refused(Culprit)
    ).

:- begin_tests(goal_guard).

test(accepts_the_shapes_the_operations_send, forall(member(Goal, [
    "kb_entity(Id, Type, Props)",
    "findall(Id-T, (member(Id, ['A']), kb_entity(Id, T, _)), L)",
    "findall(S, (kb_entity(S, symbol, P), include([K=_]>>memberchk(K, [title]), P, F)), R)",
    "rdf_transaction((kb_retract_entity('A'), kb_save))",
    "(use_module(library(http/json)), kb:current_req(R))",
    "call(checks:with_kb_schema_version(2, checks:check_all_json(J)))",
    "\\+ \\+ (module_property(kb, file(F)) -> file_directory_name(F, D), directory_file_path(D, 'checks.pl', M), use_module(M) ; use_module('/x/checks.pl'))",
    "with_output_to(string(J), json:json_write_dict(current_output, _{a: 1}, [width(0)]))",
    "format(atom(A), '~q ~a', [x, y])"
]))) :-
    verdict(Goal, Verdict),
    assertion(Verdict == accepted).

test(refuses_escapes_however_they_are_wrapped, forall(member(Goal-Culprit, [
    "shell(x)"-shell/1,
    "ignore(shell(x))"-shell/1,
    "forall(true, shell(x))"-shell/1,
    "maplist(shell, [x])"-shell/1,
    "foldl(shell, [x], 0, A)"-shell/3,
    "maplist([X]>>shell(X), [x])"-shell/1,
    "catch(true, _, shell(x))"-shell/1,
    "kb:with_kb_mutex(shell(x))"-shell/1,
    "checks:with_kb_schema_version(1, shell(x))"-shell/1,
    "assert(x)"-assert/1,
    "retract(x)"-retract/1,
    "tell(f)"-tell/1,
    "see(f)"-see/1,
    "tmp_file(a, F)"-tmp_file/2,
    "tmp_file_stream(text, F, S)"-tmp_file_stream/3,
    "kb:shell(x)"-(kb:shell/1),
    "user:shell(x)"-(user:shell/1),
    "M:shell(x)"-variable_module,
    "term_to_atom(G, 'shell(x)'), G"-variable_goal,
    "call(G)"-variable_goal,
    "maplist(G, [x])"-variable_goal,
    "use_module('/tmp/evil.pl')"-use_module/1,
    "F = '/tmp/evil.pl', \\+ \\+ (module_property(kb, file(F)) -> true ; use_module('/tmp/evil.pl'))"-use_module/1,
    "use_module(library(process))"-use_module/1,
    "format('~@', [halt])"-format/2,
    "format(F, [x])"-format/2,
    "atom_length(a{}.shell(x), N)"-dict_functional_notation,
    "true), halt, (true"-unreadable_goal,
    "X"-unreadable_goal
]))) :-
    verdict(Goal, Verdict),
    assertion(Verdict == refused(Culprit)).

test(every_unexported_predicate_on_the_list_exists,
     forall(kibi_goal_guard:kibi_private(Module, Name/Arity))) :-
    functor(Head, Name, Arity),
    assertion(predicate_property(Module:Head, defined)).

test(reads_a_base64_encoded_utf8_goal) :-
    string_bytes("kb_entity('é', T, P)", Bytes, utf8),
    atom_codes(Octets, Bytes),
    base64(Octets, Encoded),
    kibi_check_goal_base64(Encoded).

:- end_tests(goal_guard).
