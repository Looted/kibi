:- encoding(utf8).
:- use_module(library(plunit)).
:- use_module(library(base64), [base64/2]).
:- use_module('../src/kb.pl', []).
:- use_module('../src/checks.pl', []).
:- use_module('../src/goal_guard.pl').
:- use_module('../src/error_report.pl').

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
    "format(atom(A), '~q ~a', [x, y])",
    "catch((true -> true ; throw(staged_goal_failed)), E, (message_to_string(E, D), format(atom(M), '~s: ~s', [\"a\", D]), throw(error(validation_error(M), context(projectStagedEntities, \"a\")))))",
    "catch(atom_concat(a, B, C), E, message_to_string(E, D))",
    "catch(true, error(permission_error(A, B, C), D), throw(error(permission_error(A, B, C), D)))"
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
    "message_to_string(format(\"~@\", [shell(x)]), S)"-(message_to_string/2),
    "message_to_string(E, S)"-(message_to_string/2),
    "E = format(\"~@\", [shell(x)]), message_to_string(E, S)"-(message_to_string/2),
    "E = format(\"~@\", [shell(x)]), catch(atom_concat(a, B, C), E, message_to_string(E, S))"-(message_to_string/2),
    "catch(true, format(F, A), message_to_string(format(F, A), S))"-(message_to_string/2),
    "catch(true, E, true), message_to_string(E, S)"-(message_to_string/2),
    "catch(message_to_string(E, S), E, true)"-(message_to_string/2),
    "maplist(message_to_string, [format(\"~@\", [shell(x)])], S)"-(message_to_string/2),
    "maplist([E]>>message_to_string(E, _), [format(\"~@\", [shell(x)])])"-(message_to_string/2),
    "throw('$aborted')"-(throw/1),
    "throw(format(\"~@\", [shell(x)]))"-(throw/1),
    "throw(error(format(\"~@\", [shell(x)]), _))"-(throw/1),
    "throw(error(format(\"~@\"), _))"-(throw/1),
    "throw(message_lines([x]))"-(throw/1),
    "T = format(\"~@\", [shell(x)]), throw(T)"-(throw/1),
    "F = format(\"~@\", [shell(x)]), throw(error(F, _))"-(throw/1),
    "maplist(throw, [format(\"~@\", [shell(x)])])"-(throw/1),
    "call(throw, format(\"~@\", [shell(x)]))"-(throw/1),
    "catch(throw(format(\"~@\", [shell(x)])), E, message_to_string(E, S))"-(throw/1),
    "format(\"~@\", [shell(x)])"-(format/2),
    "format(atom(A), \"~W\", [a, [portray_goal(shell)]])"-(format/3),
    "F = \"~@\", format(F, [shell(x)])"-(format/2),
    "maplist(format, [\"~@\"], [[shell(x)]])"-(format/2),
    "maplist([F]>>format(F, [shell(x)]), [\"~@\"])"-(format/2),
    "print_message(error, format(\"~@\", [shell(x)]))"-(print_message/2),
    "print_message_lines(user_error, '', [])"-(print_message_lines/3),
    "message_to_codes(format(\"~@\", [shell(x)]), C, K)"-(message_to_codes/3),
    "read_term(user_input, T, [])"-(read_term/3),
    "assertion(shell(x))"-(assertion/1),
    "debug(x, \"~@\", [shell(x)])"-(debug/3),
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

% The report is the second line of defence: a term a goal threw is never read
% as a format, so nothing in it runs.
report(Error, Text) :-
    with_output_to(string(Text),
                   ( current_output(Out),
                     stream_property(Before, alias(user_error)),
                     setup_call_cleanup(
                         set_stream(Out, alias(user_error)),
                         kibi_print_error(Error),
                         set_stream(Before, alias(user_error))) )).

:- dynamic ran/0.

test(reporting_a_thrown_term_runs_nothing_in_it, forall(member(Error, [
    format("~@", [assertz(plunit_goal_guard:ran)]),
    error(format("~@", [assertz(plunit_goal_guard:ran)]), _),
    message_lines(["~@"-[assertz(plunit_goal_guard:ran)]]),
    error(type_error(atom, 1), format("~@", [assertz(plunit_goal_guard:ran)])),
    ansi(red, "~@", [assertz(plunit_goal_guard:ran)])
]))) :-
    report(Error, Text),
    assertion(\+ ran),
    assertion(sub_string(Text, _, _, _, "ERROR")).

test(a_known_error_class_keeps_its_message) :-
    report(error(permission_error(save, kb, stale_snapshot), kb_save/0), Text),
    assertion(sub_string(Text, _, _, _, "No permission to save")),
    assertion(sub_string(Text, _, _, _, "stale_snapshot")).

test(an_atom_keeps_its_message) :-
    report(time_limit_exceeded, Text),
    assertion(sub_string(Text, _, _, _, "ERROR")).

:- end_tests(goal_guard).
