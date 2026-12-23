:- encoding(utf8).
:- use_module(library(plunit)).
:- use_module('../src/kb.pl', []).
:- use_module('../src/checks.pl', []).
:- use_module('../src/discovery.pl', []).
:- use_module('../src/status.pl', []).
:- use_module('../src/requirement_proof.pl', []).
:- use_module('../src/code_certificates.pl', []).
:- use_module('../src/claim_obligations.pl', []).
:- use_module('../src/domain_subjects.pl', []).
:- use_module('../src/semantic_quality.pl', []).
:- use_module(library(random), [random_between/3, random_member/2]).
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
    "kb:kb_use_core_module('checks.pl')",
    "with_output_to(string(J), json:json_write_dict(current_output, _{a: 1}, [width(0)]))",
    "format(atom(A), '~q ~a', [x, y])",
    "catch(atom_concat(a, B, C), E, true)",
    "catch(true, error(permission_error(A, B, C), D), throw(error(permission_error(A, B, C), D)))",
    "use_module(library(http/json))"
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
    "maplist([File]>>(module_property(kb, file(File)) -> true ; shell(x)), [nope])"-shell/1,
    "module_property(kb, file(F)), use_module(F)"-use_module/1,
    "maplist(use_module, ['/tmp/evil.pl'])"-use_module/1,
    "once((true ; true -> true ; shell(x)))"-shell/1,
    "[]>>shell(x)"-('>>'/2),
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
    "catch(throw(format(\"~@\", [shell(x)])), E, true)"-(throw/1),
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
    "true. end_of_file. shell(x)"-unreadable_goal,
    "X"-unreadable_goal
]))) :-
    verdict(Goal, Verdict),
    assertion(Verdict == refused(Culprit)).

% Random nestings of every construct that runs a goal, with one goal at one
% leaf. A forbidden leaf must be refused wherever it lands, and the same
% nesting around a harmless leaf must be accepted, so the refusal is not the
% wrapper's doing.
wrapper(G, (G, true)).
wrapper(G, (true, G)).
wrapper(G, (G ; true)).
wrapper(G, (fail ; G)).
wrapper(G, (G -> true ; true)).
wrapper(G, (true -> G ; true)).
wrapper(G, (true -> true ; G)).
wrapper(G, (G *-> true ; true)).
wrapper(G, (true -> G)).
wrapper(G, (module_property(kb, file(F)) -> true ; G, atom(F))).
wrapper(G, (\+ G)).
wrapper(G, not(G)).
wrapper(G, once(G)).
wrapper(G, ignore(G)).
wrapper(G, forall(true, G)).
wrapper(G, forall(G, true)).
wrapper(G, findall(x, G, _)).
wrapper(G, findall(x, G, _, [])).
wrapper(G, aggregate_all(count, G, _)).
wrapper(G, bagof(X, X^G, _)).
wrapper(G, setof(x, G, _)).
wrapper(G, setup_call_cleanup(G, true, true)).
wrapper(G, setup_call_cleanup(true, G, true)).
wrapper(G, setup_call_cleanup(true, true, G)).
wrapper(G, call_cleanup(true, G)).
wrapper(G, catch(G, _, true)).
wrapper(G, catch(true, _, G)).
wrapper(G, limit(1, G)).
wrapper(G, offset(0, G)).
wrapper(G, distinct(G)).
wrapper(G, distinct(x, G)).
wrapper(G, order_by([asc(x)], G)).
wrapper(G, with_output_to(string(_), G)).
wrapper(G, with_mutex(m, G)).
wrapper(G, kb:with_kb_mutex(G)).
wrapper(G, with_kb_mutex(G)).
wrapper(G, checks:with_kb_schema_version(1, G)).
wrapper(G, rdf_transaction(G)).
wrapper(G, snapshot(G)).
wrapper(G, call(G)).
wrapper(G, call([X]>>(atom(X), G), a)).
wrapper(G, maplist([_]>>G, [a])).
wrapper(G, maplist([_, _]>>G, [a], [b])).
wrapper(G, maplist(Free/[_]>>(atom(Free), G), [a])).
wrapper(G, foldl([_, A, A]>>G, [a], 0, _)).
wrapper(G, include([_]>>G, [a], _)).
wrapper(G, exclude([_]>>G, [a], _)).
wrapper(G, partition([_]>>G, [a], _, _)).
wrapper(G, predsort([O, _, _]>>(O = (<), G), [b, a], _)).

% Forbidden goals, plain and as they look when the walker could be tempted to
% trust something bound later: by a lambda, a list, a template, a unification.
forbidden(shell(x)).
forbidden(halt).
forbidden(assertz(x)).
forbidden(user:shell(x)).
forbidden(maplist(shell, [x])).
forbidden(call(shell, x)).
forbidden(maplist([G]>>G, [shell(x)])).
forbidden(maplist([M]>>(M:true), [user])).
forbidden((G = shell(x), G)).
forbidden((M = user, M:shell(x))).
forbidden((findall(shell(x), true, [G]), call(G))).
forbidden((F = '/tmp/evil.pl', use_module(F))).
forbidden(maplist(use_module, ['/tmp/evil.pl'])).
forbidden(maplist([F]>>(module_property(kb, file(F)) -> true ; use_module(F)), ['/tmp/evil.pl'])).
forbidden(maplist([F]>>(module_property(kb, file(F)) -> true ; shell(F)), [nope])).
forbidden(maplist([F]>>format(F, [x]), ["~@"])).
forbidden((F = "~@", format(F, [shell(x)]))).
forbidden(maplist([B]>>throw(B), [format("~@", [shell(x)])])).
forbidden(maplist([E]>>catch(true, E, message_to_string(E, _)), [x])).
forbidden(use_module(library(process))).

nested(0, Goal, Goal) :- !.
nested(Depth, Leaf, Nested) :-
    findall(G-W, wrapper(G, W), Wrappers),
    random_member(Template, Wrappers),
    copy_term(Template, Inner-Nested),
    Less is Depth - 1,
    nested(Less, Leaf, Inner).

goal_text(Goal, Text) :-
    with_output_to(string(Text),
                   ( \+ \+ ( numbervars(Goal, 0, _, [singletons(true)]),
                             write_term(Goal, [quoted(true), numbervars(true)]) ) )).

test(a_forbidden_goal_is_refused_however_deeply_it_is_nested) :-
    set_random(seed(1192)),
    findall(F, forbidden(F), Forbidden),
    forall(
        ( between(1, 3000, _),
          random_between(1, 5, Depth),
          random_member(Leaf0, Forbidden),
          copy_term(Leaf0, Leaf) ),
        ( nested(Depth, Leaf, Goal),
          goal_text(Goal, Text),
          verdict(Text, Verdict),
          assertion(Text-Verdict \= Text-accepted) )).

test(the_same_nestings_around_a_harmless_goal_are_accepted) :-
    set_random(seed(1192)),
    forall(
        ( between(1, 1000, _), random_between(1, 5, Depth) ),
        ( nested(Depth, true, Goal),
          goal_text(Goal, Text),
          verdict(Text, Verdict),
          assertion(Text-Verdict == Text-accepted) )).

test(every_wrapper_hides_a_forbidden_goal_from_no_one,
     forall((wrapper(G, W), forbidden(F)))) :-
    copy_term(G-W, F-Goal),
    goal_text(Goal, Text),
    verdict(Text, Verdict),
    assertion(Verdict \== accepted).

% An export that takes a goal must be walked as a meta-predicate.
test(no_allowed_export_takes_a_goal_unwalked) :-
    forall(
        ( kibi_goal_guard:kibi_module(Module),
          kibi_goal_guard:kibi_export(Module, Name/Arity),
          functor(Head, Name, Arity),
          predicate_property(Module:Head, meta_predicate(Spec)),
          arg(_, Spec, Mode),
          ( integer(Mode) ; Mode == (^) ; Mode == (//) ) ),
        assertion(kibi_goal_guard:kibi_meta(Module, Head, _))).

test(loads_only_the_core_modules_clients_call, [
    error(domain_error(kibi_core_module, '../../evil.pl'), _)
]) :-
    kb:kb_use_core_module('../../evil.pl').

test(loads_a_core_module_from_beside_kb) :-
    kb:kb_use_core_module('checks.pl').

test(every_unexported_predicate_on_the_list_exists,
     forall(kibi_goal_guard:kibi_private(Module, Name/Arity))) :-
    functor(Head, Name, Arity),
    assertion(predicate_property(Module:Head, defined)).

% The query server runs only the first term of a text, so more than one is
% refused; a full stop or a comment after the one term is not more text.
test(one_term_may_end_in_a_full_stop_or_a_comment,
     forall(member(Text, [
         "kb_entity(X, T, P).",
         "kb_entity(X, T, P). % done",
         "kb_entity(X, T, P) /* done */"
     ]))) :-
    kibi_check_goal(Text).

test(text_after_the_first_term_is_refused, [
    forall(member(Text, [
        "kb_entity(X, T, P). halt.",
        "kb_entity(X, T, P). kb_entity(Y, U, Q)",
        "kb_entity(X, T, P). )"
    ])),
    error(permission_error(call, kibi_engine_goal, unreadable_goal))
]) :-
    kibi_check_goal(Text).

% A goal too large to check says so; it is not reported as a refused goal.
test(running_out_of_memory_is_not_a_refusal) :-
    length(Zeros, 200000),
    maplist(=(0), Zeros),
    format(string(Text), "member(X, ~w)", [Zeros]),
    thread_create(kibi_check_goal(Text), Thread, [stack_limit(2 000 000)]),
    thread_join(Thread, Status),
    assertion(subsumes_term(exception(error(resource_error(_), _)), Status)).

% A client has no store of its own to attach, and attaching one consults the
% .pl files of the directory, so only the engine does it.
test(attaching_and_migrating_stores_is_the_engines_alone, [
    forall(member(Text, [
        "kb_attach('/tmp/store')",
        "kb:kb_attach('/tmp/store')",
        "kb_detach",
        "kb:kb_detach",
        "kb_migrate_legacy('/tmp/a', '/tmp/b')",
        "kb:kb_migrate_legacy('/tmp/a', '/tmp/b')",
        "maplist(kb_attach, ['/tmp/store'])",
        "kb_detach, kb_attach('/tmp/store')"
    ])),
    error(permission_error(call, kibi_engine_goal, _))
]) :-
    kibi_check_goal(Text).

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

% SWI-Prolog's own translation of a stack overflow raises an instantiation
% error without the context it was thrown with.
test(a_stack_overflow_is_reported_as_one) :-
    with_output_to(string(Text),
                   ( current_output(Out),
                     stream_property(Err, alias(user_error)),
                     setup_call_cleanup(
                         set_stream(Out, alias(user_error)),
                         kibi_error_report:kibi_print_error(
                             error(resource_error(stack), _)),
                         set_stream(Err, alias(user_error)))
                   )),
    assertion(Text == "ERROR: Not enough resources: stack\n").

:- end_tests(goal_guard).
