% Module: kibi_error_report
% Prints a thrown term without letting it choose what runs. SWI-Prolog's
% message translation takes some terms as messages: format(Format, Args) and
% error(format(Format, Args), _) are formatted as given, and the ~@ directive
% runs a goal. A goal a client sends can throw such a term, so only terms
% whose translation never reads them as a format are translated; every other
% term is written out as data.
:- module(kibi_error_report, [
    kibi_print_error/1,
    kibi_printable_formal/1
]).

%% kibi_print_error(+Error) is det.
%  Report Error on the error stream.
kibi_print_error(Error) :-
    nonvar(Error),
    Error = error(Formal, _),
    nonvar(Formal),
    Formal = resource_error(Resource),
    !,
    % Written here: SWI-Prolog's own translation of a stack overflow raises an
    % instantiation error without the context it was thrown with.
    format(user_error, "ERROR: Not enough resources: ~W~n",
           [Resource, [quoted(true), max_depth(8)]]).
kibi_print_error(Error) :-
    (   translatable(Error, Safe)
    ->  print_message(error, Safe)
    ;   format(user_error, "ERROR: Unknown exception: ~W~n",
               [Error, [quoted(true), max_depth(8)]])
    ).

translatable(Error, Error) :-
    atom(Error),
    !.
translatable(Error, error(Formal, Context)) :-
    nonvar(Error),
    Error = error(Formal, Given),
    nonvar(Formal),
    kibi_printable_formal(Formal),
    printable_context(Given, Context).

% The contexts SWI prints as data; any other one is left out.
printable_context(Given, Context) :-
    (   nonvar(Given),
        ( Given = context(_, _) ; Given = string(_, _) )
    ->  Context = Given
    ;   true
    ).

%% kibi_printable_formal(+Formal) is semidet.
%  Formal is an error class whose arguments SWI and Kibi only ever print.
kibi_printable_formal(instantiation_error).
kibi_printable_formal(uninstantiation_error(_)).
kibi_printable_formal(type_error(_, _)).
kibi_printable_formal(domain_error(_, _)).
kibi_printable_formal(existence_error(_, _)).
kibi_printable_formal(existence_error(_, _, _)).
kibi_printable_formal(permission_error(_, _, _)).
kibi_printable_formal(representation_error(_)).
kibi_printable_formal(evaluation_error(_)).
kibi_printable_formal(resource_error(_)).
kibi_printable_formal(syntax_error(_)).
kibi_printable_formal(validation_error(_)).
kibi_printable_formal(kb_contradiction(_)).
kibi_printable_formal(kb_fact_contradiction(_, _)).
kibi_printable_formal(migration_validation(_, _)).
kibi_printable_formal(migration_validation(_, _, _)).
