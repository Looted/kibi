% Module: kibi_query_server
% Framed query server: answers goals read from stdin with length-prefixed
% frames on stdout, one Prolog thread per connection.
%
% Protocol (UTF-8 text, LF line ends, every length counts BYTES):
%
%   request   Q <connection> <id> <chars>\n<goal text of <chars> characters>
%   response  R <id> <status> <segments>\n  then <segments> times  <bytes>\n<text>
%
% <connection> picks the Prolog thread that runs the goal: requests of one
% connection run in order, different connections run side by side. <status>
% is T (the goal succeeded) or F (it failed or raised). The first segment is
% everything the goal wrote to user_error (error reports included); a
% successful answer adds one name and one value segment per named variable,
% the value written as the toplevel prints it (quoted, without depth limit).
% Whatever the goal writes to user_output is discarded, and user_input is
% empty while a goal runs, so a goal cannot disturb the frames.
%
% Id 0 is the ready frame the server sends once it listens. The process ends
% when stdin does.

:- module(kibi_query_server, [kibi_serve/0]).

:- use_module(library(readutil), [read_line_to_string/2]).

% The stream the frames go to, taken before any goal can rebind user_output.
:- dynamic frame_out/1.
% Connections whose thread exists.
:- dynamic connection_thread/2.
% The request a connection thread is answering, so a dying thread still
% answers it.
:- thread_local inflight/1.

kibi_serve :-
    set_stream(user_input, encoding(utf8)),
    set_stream(user_input, newline(posix)),
    stream_property(Out, alias(user_output)),
    retractall(frame_out(_)),
    assertz(frame_out(Out)),
    % Threads copy the creator's flags: no "[Thread N]" prefix in the error
    % reports a connection thread captures.
    set_prolog_flag(message_context, []),
    stream_property(Err, alias(user_error)),
    create_prolog_flag(kibi_diagnostic_stream, Err, [type(term)]),
    send_frame(0, 'T', [""]),
    serve(user_input).

serve(In) :-
    read_line_to_string(In, Line),
    (   Line == end_of_file
    ->  true
    ;   (   split_string(Line, " ", "", ["Q", ConnText, IdText, CharsText]),
            number_string(Conn, ConnText),
            number_string(Id, IdText),
            number_string(Chars, CharsText)
        ->  read_string(In, Chars, Goal),
            dispatch(Conn, Id, Goal)
        ;   true
        ),
        serve(In)
    ).

dispatch(Conn, Id, Goal) :-
    connection_thread(Conn, Thread),
    !,
    thread_send_message(Thread, query(Id, Goal)).
dispatch(Conn, Id, Goal) :-
    format(atom(Alias), 'kibi_conn_~d', [Conn]),
    thread_create(connection_loop, _,
                  [ alias(Alias),
                    detached(true),
                    at_exit(connection_exit)
                  ]),
    assertz(connection_thread(Conn, Alias)),
    thread_send_message(Alias, query(Id, Goal)).

connection_loop :-
    thread_get_message(query(Id, Goal)),
    asserta(inflight(Id)),
    (   catch(answer(Goal, Status, Segments), Error,
              error_answer(Error, Status, Segments))
    ->  true
    ;   Status = 'F',
        Segments = [""]
    ),
    retractall(inflight(_)),
    send_frame(Id, Status, Segments),
    trim_stacks,
    connection_loop.

% A thread that stops with a request in flight still answers it.
connection_exit :-
    (   inflight(Id)
    ->  retractall(inflight(_)),
        send_frame(Id, 'F',
                   ["ERROR: the query thread stopped before it answered\n"])
    ;   true
    ),
    thread_self(Me),
    retractall(connection_thread(_, Me)).

error_answer(Error, 'F', [Text]) :-
    with_output_to(string(Text),
                   ( current_output(Err),
                     set_stream(Err, alias(user_error)),
                     report_error(Error)
                   )).

%% answer(+Text, -Status, -Segments)
% Run the goal in Text with the standard streams captured.
answer(Text, Status, [Diagnostics|Bindings]) :-
    open_null_stream(Null),
    set_stream(Null, newline(posix)),
    open_string("", Empty),
    call_cleanup(
        with_output_to(
            string(Diagnostics),
            ( current_output(Err),
              set_stream(Err, alias(user_error)),
              set_stream(Null, alias(user_output)),
              set_stream(Empty, alias(user_input)),
              set_output(Null),
              set_input(Empty),
              execute(Text, Status, Bindings)
            )),
        ( close(Null), close(Empty) )).

execute(Text, Status, Bindings) :-
    (   catch(run_goal(Text, Variables), Error, (report_error(Error), fail))
    ->  Status = 'T',
        binding_segments(Variables, Bindings)
    ;   Status = 'F',
        Bindings = []
    ).

run_goal(Text, Variables) :-
    read_term_from_atom(Text, Goal0, [variable_names(Variables)]),
    expand_goal(user:Goal0, Goal),
    once(Goal).

% The structured term first, then SWI's own report; PrologProcess reads both.
report_error(Error) :-
    write(user_error, '__KIBI_ERROR__:'),
    write_term(user_error, Error, [quoted(true), max_depth(8)]),
    nl(user_error),
    print_message(error, Error).

binding_segments([], []).
binding_segments([Name=Value|Rest], Segments) :-
    (   (   sub_atom(Name, 0, _, _, '_')
        ;   var(Value)
        )
    ->  Segments = Tail
    ;   atom_string(Name, NameText),
        with_output_to(string(ValueText),
                       write_term(Value, [quoted(true), max_depth(0), priority(699)])),
        Segments = [NameText, ValueText|Tail]
    ),
    binding_segments(Rest, Tail).

%% send_frame(+Id, +Status, +Segments)
send_frame(Id, Status, Segments) :-
    frame_out(Out),
    length(Segments, Count),
    maplist(sized_segment, Segments, Sized),
    with_mutex(kibi_frame_out,
               ( format(Out, 'R ~d ~w ~d~n', [Id, Status, Count]),
                 forall(member(Bytes-Text, Sized),
                        format(Out, '~d~n~w', [Bytes, Text])),
                 flush_output(Out)
               )).

sized_segment(Text, Bytes-Text) :-
    setup_call_cleanup(
        open_null_stream(Null),
        ( set_stream(Null, encoding(utf8)),
          set_stream(Null, newline(posix)),
          write(Null, Text),
          byte_count(Null, Bytes)
        ),
        close(Null)).
