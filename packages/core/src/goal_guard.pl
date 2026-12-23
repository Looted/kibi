% Module: kibi_goal_guard
% Which goals a client of the engine socket may run.
%
% The guard reads the goal text the way the query server reads it and walks
% the term before anything runs. It is an allow list: every goal position,
% including the closures handed to meta-predicates, must name a predicate
% listed here or a Kibi predicate, so a predicate nobody listed is refused
% however it is wrapped. A variable in goal position is refused, because
% what it will call is not known before the goal runs.
:- module(kibi_goal_guard, [
    kibi_check_goal/1,
    kibi_check_goal_base64/1
]).

:- use_module(library(apply), [maplist/3, foldl/4]).
:- use_module(library(base64), [base64/2]).
:- use_module(library(lists), [member/2, memberchk/2, append/3]).
:- use_module(error_report, [kibi_printable_formal/1]).

%% kibi_check_goal_base64(+Base64) is det.
%  kibi_check_goal/1 on the UTF-8 goal text Base64 encodes. The encoding
%  keeps the text of the goal out of the text of the check, which the engine
%  classifies and caches like any other goal.
kibi_check_goal_base64(Base64) :-
    base64(Octets, Base64),
    atom_codes(Octets, Bytes),
    utf8_text(Bytes, Text),
    kibi_check_goal(Text).

utf8_text(Bytes, Text) :-
    string_bytes(String, Bytes, utf8),
    atom_string(Text, String).

%% kibi_check_goal(+Text) is det.
%  Succeeds when the goal in Text may run. Raises
%  `error(permission_error(call, kibi_engine_goal, Culprit), _)` otherwise,
%  also for text that does not read as one term.
kibi_check_goal(Text) :-
    (   catch(read_term_from_atom(Text, Goal, []), _, fail),
        nonvar(Goal)
    ->  true
    ;   refuse(unreadable_goal)
    ),
    % Functional notation on dicts calls predicates when the goal is expanded.
    (   sub_term_dot(Goal)
    ->  refuse(dict_functional_notation)
    ;   true
    ),
    walk(Goal, state([], []), _).

refuse(Culprit) :-
    throw(error(permission_error(call, kibi_engine_goal, Culprit), _)).

sub_term_dot(Term) :-
    compound(Term),
    (   compound_name_arity(Term, Name, _),
        ( Name == '.' ; Name == '$dot' )
    ->  true
    ;   is_dict(Term)
    ->  dict_pairs(Term, _, Pairs),
        member(_-Value, Pairs),
        sub_term_dot(Value)
    ;   compound_name_arguments(Term, _, Arguments),
        member(Argument, Arguments),
        sub_term_dot(Argument)
    ),
    !.

% walk(+Goal, +State0, -State)
% State is state(Seen, Trusted): the variables met so far; and those bound to
% a path inside Kibi's own core directory, with caught(Ball) for the ball of
% each recovery being walked.
walk(Goal, _, _) :-
    var(Goal),
    !,
    refuse(variable_goal).
walk(Goal, _, _) :-
    \+ callable(Goal),
    !,
    refuse(not_callable).
walk((A, B), S0, S) :-
    !,
    walk(A, S0, S1),
    walk(B, S1, S).
% The one fallback the core-module loader writes: the else branch of a test
% that cannot fail while kb.pl is loaded, on a variable nothing bound before.
walk((Condition -> Then ; _Fallback), S0, S) :-
    nonvar(Condition),
    Condition = module_property(Module, file(File)),
    Module == kb,
    var(File),
    S0 = state(Seen, _),
    \+ var_member(File, Seen),
    !,
    walk((Condition, Then), S0, S1),
    branch_state(S0, S1, S).
walk((Either ; Or), S0, S) :-
    !,
    walk(Either, S0, S1),
    walk(Or, S0, S2),
    branch_state(S0, S1, S3),
    branch_state(S3, S2, S).
walk((If -> Then), S0, S) :-
    !,
    walk((If, Then), S0, S).
walk((If *-> Then), S0, S) :-
    !,
    walk((If, Then), S0, S).
% Only the recovery sees what was caught, in a catcher nothing bound before;
% that is the one term message_to_string/2 may translate.
walk(catch(Goal, Catcher, Recovery), S0, S) :-
    !,
    S0 = state(Seen0, Trusted),
    (   var(Catcher),
        \+ var_member(Catcher, Seen0)
    ->  Caught = [caught(Catcher)|Trusted]
    ;   Caught = Trusted
    ),
    walk_inner([Goal-0], S0, state(Seen1, _)),
    walk_inner([Recovery-0], state(Seen1, Caught), state(Seen2, _)),
    note_seen(Catcher, state(Seen2, Trusted), S).
walk(message_to_string(Ball, Text), S0, S) :-
    !,
    (   S0 = state(_, Trusted),
        var(Ball),
        var_member(caught(Ball), Trusted)
    ->  note_seen(Ball-Text, S0, S)
    ;   refuse(message_to_string/2)
    ).
walk(Module:Goal, S0, S) :-
    !,
    walk_qualified(Module, Goal, S0, S).
walk(Goal, S0, S) :-
    meta_goal(Goal, Inner),
    !,
    walk_inner(Inner, S0, S1),
    note_seen(Goal, S1, S).
walk(Goal, S0, S) :-
    functor(Goal, Name, Arity),
    (   allowed_goal(Goal, Name, Arity, S0)
    ->  true
    ;   refuse(Name/Arity)
    ),
    path_step(Goal, S0, S1),
    note_seen(Goal, S1, S).

% What a disjunction or an inner goal leaves behind: its variables count as
% seen, and nothing it bound is trusted.
branch_state(state(_, Trusted), state(Seen, _), state(Seen, Trusted)).

walk_inner([], S, S).
walk_inner([Goal-Extra|Goals], S0, S) :-
    (   var(Goal)
    ->  refuse(variable_goal)
    ;   extend_goal(Goal, Extra, Extended)
    ->  true
    ;   refuse(not_callable)
    ),
    walk(Extended, S0, S1),
    branch_state(S0, S1, S2),
    walk_inner(Goals, S2, S).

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

walk_qualified(Module, _, _, _) :-
    \+ atom(Module),
    !,
    refuse(variable_module).
walk_qualified(_, Goal, _, _) :-
    var(Goal),
    !,
    refuse(variable_goal).
walk_qualified(Module, Goal, S0, S) :-
    kibi_meta(Module, Goal, Inner),
    !,
    walk_inner(Inner, S0, S1),
    note_seen(Goal, S1, S).
walk_qualified(Module, Goal, S0, S) :-
    (   callable(Goal),
        functor(Goal, Name, Arity),
        qualified_allowed(Module, Name, Arity, Goal)
    ->  note_seen(Goal, S0, S)
    ;   ( callable(Goal) -> functor(Goal, Name, Arity) ; Name = Goal, Arity = 0 ),
        refuse(Module:Name/Arity)
    ).

qualified_allowed(Module, Name, Arity, _) :-
    kibi_module(Module),
    (   kibi_export(Module, Name/Arity)
    ->  true
    ;   kibi_private(Module, Name/Arity)
    ).
qualified_allowed(json, json_write, Arity, _) :- json_write_arity(Arity).
qualified_allowed(json, json_write_dict, Arity, _) :- json_write_arity(Arity).
qualified_allowed(json, atom_json_term, 3, _).
qualified_allowed(json, atom_json_dict, 3, _).
qualified_allowed(sha, sha_hash, 3, _).
qualified_allowed(sha, hash_atom, 2, _).
qualified_allowed(kibi_relationships, relationship_type, 1, _).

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
allowed_goal(Goal, Name, Arity, _) :-
    builtin(Name/Arity),
    !,
    safe_arguments(Goal).
allowed_goal(use_module(Spec), _, _, state(_, Trusted)) :-
    !,
    loadable(Spec, Trusted).
allowed_goal(_, Name, Arity, _) :-
    kibi_module(Module),
    kibi_export(Module, Name/Arity),
    !.

% use_module/1 loads only listed libraries and Kibi's own core modules:
% loading a file runs its directives.
loadable(Spec, Trusted) :-
    var(Spec),
    !,
    var_member(Spec, Trusted).
loadable(library(Library), _) :-
    !,
    ground(Library),
    memberchk(Library, [http/json, semweb/rdf_db, apply, lists, sha]).
loadable(Path, _) :-
    atom(Path),
    core_directory(Directory),
    file_base_name(Path, Base),
    file_name_extension(Module, pl, Base),
    kibi_module(Module),
    absolute_file_name(Path, Absolute),
    atomic_list_concat([Directory, '/', Base], Own),
    absolute_file_name(Own, Absolute).

% The steps that lead from the loaded kb module to a file next to it.
path_step(module_property(Module, file(File)), state(Seen, Trusted), state(Seen, [File|Trusted])) :-
    Module == kb,
    var(File),
    \+ var_member(File, Seen),
    !.
path_step(file_directory_name(Path, Directory), state(Seen, Trusted), state(Seen, [Directory|Trusted])) :-
    var(Path),
    var_member(Path, Trusted),
    var(Directory),
    \+ var_member(Directory, Seen),
    !.
path_step(directory_file_path(Directory, Name, Path), state(Seen, Trusted), state(Seen, [Path|Trusted])) :-
    var(Directory),
    var_member(Directory, Trusted),
    atom(Name),
    file_name_extension(Module, pl, Name),
    kibi_module(Module),
    var(Path),
    \+ var_member(Path, Seen),
    !.
path_step(_, State, State).

note_seen(Term, state(Seen0, Trusted), state(Seen, Trusted)) :-
    term_variables(Seen0-Term, Seen).

var_member(Var, List) :-
    member(Item, List),
    Item == Var,
    !.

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
