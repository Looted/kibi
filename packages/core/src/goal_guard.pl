% Module: kibi_goal_guard
% Which goals a client of the engine socket may run.
%
% The guard reads the goal text the way the query server reads it and walks
% the term before anything runs. It is an allow list with one rule: every
% position a goal can be run from is walked, every branch included, and what
% stands there must be written out as a listed predicate. The walk tracks no
% bindings, so it never has to guess what a variable will hold: a variable in
% goal position, in the module of a goal, in a format string, in a thrown
% term or in what use_module/1 loads is refused, whatever might bind it first
% (an enclosing closure, a lambda, a template or a later unification).
:- module(kibi_goal_guard, [
    kibi_check_goal/1
]).

:- use_module(library(lists), [member/2, memberchk/2, append/3]).
:- use_module(error_report, [kibi_printable_formal/1]).

%% kibi_check_goal(+Text) is det.
%  Succeeds when the goal in Text may run. Raises
%  `error(permission_error(call, kibi_engine_goal, Culprit), _)` otherwise,
%  also for text that does not read as exactly one term. A resource error
%  while reading or walking the goal is raised as it is: it says nothing
%  about whether the goal is allowed.
kibi_check_goal(Text) :-
    (   catch(one_term(Text, Goal), error(syntax_error(_), _), fail),
        nonvar(Goal)
    ->  true
    ;   refuse(unreadable_goal)
    ),
    % Functional notation on dicts calls predicates when the goal is expanded.
    (   sub_term_dot(Goal)
    ->  refuse(dict_functional_notation)
    ;   true
    ),
    walk(Goal).

% The one term of the text: the query server runs the first term and nothing
% after it, so text holding more than one is not what will run. A client may
% leave out the closing full stop, so the text is read with one added first,
% and as it is when that does not read: a failed read costs several times a
% good one, and most goals have no full stop.
one_term(Text, Term) :-
    (   string_concat(Text, "\n.", Ended),
        catch(only_term(Ended, Read), error(syntax_error(_), _), fail)
    ->  Term = Read
    ;   only_term(Text, Term)
    ).

only_term(Text, Term) :-
    setup_call_cleanup(
        open_string(Text, Stream),
        (   read_term(Stream, Term, []),
            read_term(Stream, End, []),
            % The atom end_of_file reads like the end; more text may follow.
            peek_char(Stream, end_of_file)
        ),
        close(Stream)),
    End == end_of_file.

refuse(Culprit) :-
    throw(error(permission_error(call, kibi_engine_goal, Culprit), _)).

% A list is walked on its tail by last call, so its length costs no stack.
sub_term_dot(Term) :-
    compound(Term),
    compound_name_arity(Term, Name, Arity),
    (   ( Name == '.' ; Name == '$dot' )
    ->  true
    ;   is_dict(Term)
    ->  dict_pairs(Term, _, Pairs),
        once(( member(_-Value, Pairs), sub_term_dot(Value) ))
    ;   Arity > 0,
        argument_dot(1, Arity, Term)
    ).

argument_dot(Arity, Arity, Term) :-
    !,
    arg(Arity, Term, Argument),
    sub_term_dot(Argument).
argument_dot(Index, Arity, Term) :-
    arg(Index, Term, Argument),
    (   sub_term_dot(Argument)
    ->  true
    ;   Next is Index + 1,
        argument_dot(Next, Arity, Term)
    ).

% walk(+Goal): Goal, and every goal it can run, is on the allow list.
walk(Goal) :-
    var(Goal),
    !,
    refuse(variable_goal).
walk(Goal) :-
    \+ callable(Goal),
    !,
    refuse(not_callable).
walk(Module:Goal) :-
    !,
    walk_qualified(Module, Goal).
walk(Goal) :-
    meta_goal(Goal, Inner),
    !,
    walk_inner(Inner).
walk(Goal) :-
    functor(Goal, Name, Arity),
    (   allowed_goal(Goal, Name, Arity)
    ->  true
    ;   refuse(Name/Arity)
    ).

walk_inner([]).
walk_inner([Goal-Extra|Goals]) :-
    (   var(Goal)
    ->  refuse(variable_goal)
    ;   extend_goal(Goal, Extra, Extended)
    ->  true
    ;   refuse(not_callable)
    ),
    walk(Extended),
    walk_inner(Goals).

% A closure with the arguments the meta-predicate adds to it. A lambda takes
% them as its parameters and hands any left over to its body.
extend_goal(Lambda, Extra, Extended) :-
    nonvar(Lambda),
    Lambda = (Parameters >> Body),
    !,
    lambda_parameters(Parameters, List),
    is_list(List),
    length(List, Count),
    Left is Extra - Count,
    Left >= 0,
    nonvar(Body),
    extend_goal(Body, Left, Extended).
extend_goal(Goal, 0, Goal) :- !.
extend_goal(Module:Goal, Extra, Module:Extended) :-
    !,
    nonvar(Goal),
    extend_goal(Goal, Extra, Extended).
extend_goal(Goal, Extra, Extended) :-
    callable(Goal),
    \+ control(Goal),
    Goal =.. List,
    length(Added, Extra),
    append(List, Added, ExtendedList),
    Extended =.. ExtendedList.

lambda_parameters(Parameters, List) :-
    nonvar(Parameters),
    Parameters = _Free/Inner,
    !,
    List = Inner.
lambda_parameters(List, List).

control((_,_)).
control((_;_)).
control((_->_)).
control((_*->_)).
control(\+ _).

% meta_goal(+Goal, -InnerGoals): the goals Goal runs, each with the number of
% arguments Goal adds to it.
meta_goal((A, B), [A-0, B-0]).
meta_goal((A ; B), [A-0, B-0]).
meta_goal((A -> B), [A-0, B-0]).
meta_goal((A *-> B), [A-0, B-0]).
meta_goal(catch(G, _, Recovery), [G-0, Recovery-0]).
meta_goal(\+ G, [G-0]).
meta_goal(not(G), [G-0]).
meta_goal(once(G), [G-0]).
meta_goal(ignore(G), [G-0]).
meta_goal(forall(C, A), [C-0, A-0]).
meta_goal(findall(_, G, _), [G-0]).
meta_goal(findall(_, G, _, _), [G-0]).
meta_goal(aggregate_all(_, G, _), [G-0]).
meta_goal(aggregate_all(_, G, _, _), [G-0]).
meta_goal(bagof(_, G0, _), [G-0]) :- strip_existential(G0, G).
meta_goal(setof(_, G0, _), [G-0]) :- strip_existential(G0, G).
meta_goal(setup_call_cleanup(Setup, G, Cleanup), [Setup-0, G-0, Cleanup-0]).
meta_goal(call_cleanup(G, Cleanup), [G-0, Cleanup-0]).
meta_goal(limit(_, G), [G-0]).
meta_goal(offset(_, G), [G-0]).
meta_goal(distinct(G), [G-0]).
meta_goal(distinct(_, G), [G-0]).
meta_goal(order_by(_, G), [G-0]).
meta_goal(with_output_to(_, G), [G-0]).
meta_goal(with_mutex(_, G), [G-0]).
meta_goal(Goal, Inner) :- kibi_meta(_, Goal, Inner).
meta_goal(rdf_transaction(G), [G-0]).
meta_goal(rdf_transaction(G, _), [G-0]).
meta_goal(snapshot(G), [G-0]).
meta_goal(predsort(Compare, _, _), [Compare-3]).
meta_goal(partition(Pred, _, _, _), [Pred-1]).
meta_goal(Goal, [Closure-Extra]) :-
    compound(Goal),
    compound_name_arguments(Goal, Name, [Closure|Rest]),
    length(Rest, Count),
    closure_predicate(Name, Count, Extra).

% closure_predicate(Name, ArgumentsAfterTheClosure, ArgumentsItAdds)
closure_predicate(call, Count, Count) :- Count >= 0.
closure_predicate(maplist, Count, Count) :- Count >= 1.
closure_predicate(foldl, Count, Count) :- Count >= 3.
closure_predicate(include, 2, 1).
closure_predicate(exclude, 2, 1).

% The Kibi predicates that run a goal argument.
kibi_meta(kb, with_kb_mutex(G), [G-0]).
kibi_meta(checks, with_kb_schema_version(_, G), [G-0]).

strip_existential(Goal, Stripped) :-
    (   nonvar(Goal), Goal = _^Inner
    ->  strip_existential(Inner, Stripped)
    ;   Stripped = Goal
    ).

walk_qualified(Module, _) :-
    \+ atom(Module),
    !,
    refuse(variable_module).
walk_qualified(_, Goal) :-
    var(Goal),
    !,
    refuse(variable_goal).
walk_qualified(Module, Goal) :-
    kibi_meta(Module, Goal, Inner),
    !,
    walk_inner(Inner).
walk_qualified(Module, Goal) :-
    (   callable(Goal),
        functor(Goal, Name, Arity),
        qualified_allowed(Module, Name, Arity)
    ->  true
    ;   ( callable(Goal) -> functor(Goal, Name, Arity) ; Name = Goal, Arity = 0 ),
        refuse(Module:Name/Arity)
    ).

qualified_allowed(Module, Name, Arity) :-
    kibi_module(Module),
    \+ engine_only(Module, Name/Arity),
    (   kibi_export(Module, Name/Arity)
    ->  true
    ;   kibi_private(Module, Name/Arity)
    ).
qualified_allowed(json, json_write, Arity) :- json_write_arity(Arity).
qualified_allowed(json, json_write_dict, Arity) :- json_write_arity(Arity).
qualified_allowed(json, atom_json_term, 3).
qualified_allowed(json, atom_json_dict, 3).
qualified_allowed(sha, sha_hash, 3).
qualified_allowed(sha, hash_atom, 2).
qualified_allowed(kibi_relationships, relationship_type, 1).

json_write_arity(2).
json_write_arity(3).

% The Kibi modules a client may call into. Other core modules (the query
% server, the SPARQL client, the guard itself) are not part of the contract.
kibi_module(kb).
kibi_module(checks).
kibi_module(status).
kibi_module(discovery).
kibi_module(requirement_proof).
kibi_module(code_certificates).
kibi_module(claim_obligations).
kibi_module(domain_subjects).
kibi_module(semantic_quality).

% Exports only the engine itself calls. Attaching or migrating a store consults
% the .pl files of the directory named, which runs their directives, and a
% client has no store of its own to attach: the daemon serves the one it
% attached.
engine_only(kb, kb_attach/1).
engine_only(kb, kb_detach/0).
engine_only(kb, kb_migrate_legacy/2).

% Predicates the operations call that their module does not export. None of
% them calls an argument.
kibi_private(kb, bind_key_arguments/3).
kibi_private(kb, builtin_decision_predicate/5).
kibi_private(kb, builtin_predicate_signature/3).
kibi_private(kb, changed_symbol_violation/7).
kibi_private(kb, current_req/1).
kibi_private(kb, decision_req_fact/9).
kibi_private(kb, decision_signatures/1).
kibi_private(kb, effective_decision/3).
kibi_private(kb, fact_subject_key/2).
kibi_private(kb, kb_relationship/3).
kibi_private(kb, validate_relationship/3).
kibi_private(checks, check_all_json_with_options/2).
kibi_private(checks, stored_rule_fact/3).

% The export list is read from the module's source, so a module the goal
% itself loads is judged like one that is already there.
:- dynamic cached_exports/2.

kibi_export(Module, Indicator) :-
    module_exports(Module, Exports),
    memberchk(Indicator, Exports).

module_exports(Module, Exports) :-
    cached_exports(Module, Exports),
    !.
module_exports(Module, Exports) :-
    core_file(Module, File),
    setup_call_cleanup(
        open(File, read, Stream, [encoding(utf8)]),
        read_term(Stream, (:- module(Module, Declared)), []),
        close(Stream)),
    findall(Name/Arity, member(Name/Arity, Declared), Exports),
    assertz(cached_exports(Module, Exports)).

core_directory(Directory) :-
    module_property(kibi_goal_guard, file(Own)),
    file_directory_name(Own, Directory).

core_file(Module, File) :-
    core_directory(Directory),
    format(atom(File), '~w/~w.pl', [Directory, Module]),
    exists_file(File).

% Unqualified predicates.
allowed_goal(Goal, Name, Arity) :-
    builtin(Name/Arity),
    !,
    safe_arguments(Goal).
allowed_goal(use_module(Spec), _, _) :-
    !,
    loadable(Spec).
allowed_goal(_, Name, Arity) :-
    kibi_module(Module),
    kibi_export(Module, Name/Arity),
    \+ engine_only(Module, Name/Arity),
    !.

% use_module/1 loads only listed libraries and Kibi's own core modules, each
% written out: loading a file runs its directives.
loadable(library(Library)) :-
    !,
    ground(Library),
    memberchk(Library, [http/json, semweb/rdf_db, apply, lists, sha]).
loadable(Path) :-
    atom(Path),
    core_directory(Directory),
    file_base_name(Path, Base),
    file_name_extension(Module, pl, Base),
    kibi_module(Module),
    absolute_file_name(Path, Absolute),
    atomic_list_concat([Directory, '/', Base], Own),
    absolute_file_name(Own, Absolute).

% Arguments through which an otherwise harmless predicate would call a goal:
% the ~@ format directive runs its argument, ~W and the write options take a
% portray_goal, and a thrown term is translated as a message by whatever
% reports it, so a goal throws only an atom or a known error class.
safe_arguments(throw(Ball)) :- !, safe_ball(Ball).
safe_arguments(format(Format)) :- !, safe_format(Format).
safe_arguments(format(Format, _)) :- !, safe_format(Format).
safe_arguments(format(_, Format, _)) :- !, safe_format(Format).
safe_arguments(_).

% A '$' atom is one of SWI's own control balls, '$aborted' among them.
safe_ball(Ball) :-
    atom(Ball),
    !,
    \+ sub_atom(Ball, 0, _, _, '$').
safe_ball(Ball) :-
    nonvar(Ball),
    Ball = error(Formal, _),
    nonvar(Formal),
    kibi_printable_formal(Formal).

safe_format(Format) :-
    nonvar(Format),
    catch(text_to_string(Format, Text), _, fail),
    string_chars(Text, Chars),
    safe_directives(Chars).

safe_directives([]).
safe_directives(['~'|Chars0]) :-
    !,
    skip_argument(Chars0, Chars1),
    Chars1 = [Directive|Chars],
    Directive \== '@',
    Directive \== 'W',
    safe_directives(Chars).
safe_directives([_|Chars]) :-
    safe_directives(Chars).

% A directive's numeric argument (digits, * or `c) and the : modifier.
skip_argument(['*'|Chars0], Chars) :- !, skip_modifier(Chars0, Chars).
skip_argument(['`', _|Chars0], Chars) :- !, skip_modifier(Chars0, Chars).
skip_argument([Digit|Chars0], Chars) :-
    char_type(Digit, digit(_)),
    !,
    skip_argument(Chars0, Chars).
skip_argument(Chars0, Chars) :- skip_modifier(Chars0, Chars).

skip_modifier([':'|Chars], Chars) :- !.
skip_modifier(Chars, Chars).

% Built-ins and library predicates that only compute, or write to the streams
% the query server discards.
builtin(true/0).
builtin(fail/0).
builtin(false/0).
builtin(!/0).
builtin((=)/2).
builtin((\=)/2).
builtin((==)/2).
builtin((\==)/2).
builtin((@<)/2).
builtin((@>)/2).
builtin((@=<)/2).
builtin((@>=)/2).
builtin((<)/2).
builtin((>)/2).
builtin((=<)/2).
builtin((>=)/2).
builtin((=:=)/2).
builtin((=\=)/2).
builtin((is)/2).
builtin(var/1).
builtin(nonvar/1).
builtin(atom/1).
builtin(string/1).
builtin(number/1).
builtin(integer/1).
builtin(atomic/1).
builtin(compound/1).
builtin(callable/1).
builtin(ground/1).
builtin(is_list/1).
builtin(is_dict/1).
builtin(is_dict/2).
builtin(throw/1).
builtin(atom_codes/2).
builtin(atom_length/2).
builtin(atom_concat/3).
builtin(atom_string/2).
builtin(atom_number/2).
builtin(number_codes/2).
builtin(string_codes/2).
builtin(string_concat/3).
builtin(string_length/2).
builtin(sub_atom/5).
builtin(sub_string/5).
builtin(split_string/4).
builtin(atomic_list_concat/2).
builtin(atomic_list_concat/3).
builtin(upcase_atom/2).
builtin(downcase_atom/2).
builtin(term_to_atom/2).
builtin(term_string/2).
builtin(format/1).
builtin(format/2).
builtin(format/3).
builtin(length/2).
builtin(member/2).
builtin(memberchk/2).
builtin(sort/2).
builtin(sort/4).
builtin(msort/2).
builtin(predsort/3).
builtin(nth0/3).
builtin(nth1/3).
builtin(append/2).
builtin(append/3).
builtin(reverse/2).
builtin(last/2).
builtin(select/3).
builtin(subtract/3).
builtin(intersection/3).
builtin(union/3).
builtin(delete/3).
builtin(sum_list/2).
builtin(max_list/2).
builtin(min_list/2).
builtin(list_to_set/2).
builtin(between/3).
builtin(pairs_keys_values/3).
builtin(pairs_keys/2).
builtin(pairs_values/2).
builtin(list_to_assoc/2).
builtin(get_assoc/3).
builtin(get_dict/3).
builtin(put_dict/4).
builtin(dict_pairs/3).
builtin(atom_json_term/3).
builtin(atom_json_dict/3).
builtin(current_predicate/1).
builtin(predicate_property/2).
builtin(module_property/2).
builtin(file_directory_name/2).
builtin(directory_file_path/3).
builtin(get_time/1).
builtin(format_time/3).
