% Module: kibi_query_server
% Framed query server: answers goals read from stdin with length-prefixed
% frames on stdout, one Prolog thread per connection.
%
% Protocol (UTF-8 text, LF line ends, every length counts BYTES). Both ends
% are binary streams, so no platform rewrites a line end or a character, and a
% carriage return inside a goal or an answer is just a byte:
%
%   request   Q <connection> <id> <bytes>\n<goal text of <bytes> bytes>
%   check     C <connection> <id> <bytes>\n<goal text of <bytes> bytes>
%   rpc       J <connection> <id> <bytes>\n<JSON request of <bytes> bytes>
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
% A check frame runs nothing from its text: kibi_goal_guard judges it, and the
% answer says whether a client may run it. The text travels as it is, never
% inside a goal, so checking a large goal costs one parse and one walk.
%
% Id 0 is the ready frame the server sends once it listens. The process ends
% when stdin does.

:- module(kibi_query_server, [kibi_serve/0]).

:- use_module(library(readutil), [read_line_to_string/2]).
:- use_module(library(http/json), [json_write_dict/3]).
:- use_module('rpc_server.pl', [dispatch_rpc_json/3]).
:- use_module(error_report, [kibi_print_error/1]).
:- use_module(goal_guard, []).

% The stream the frames go to, taken before any goal can rebind user_output.
:- dynamic frame_out/1.
% Connections whose thread exists.
:- dynamic connection_thread/2.
% The request a connection thread is answering, so a dying thread still
% answers it.
:- thread_local inflight/1.
% Memory files allocated by the current connection thread while building an
% answer, so an exception or thread exit mid-serialization frees every handle.
:- thread_local owned_memory_file/1.

kibi_serve :-
    set_stream(user_input, type(binary)),
    stream_property(Out, alias(user_output)),
    set_stream(Out, type(binary)),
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
    ;   (   split_string(Line, " ", "", ["Q", ConnText, IdText, BytesText]),
            number_string(Conn, ConnText),
            number_string(Id, IdText),
            number_string(Bytes, BytesText)
        ->  read_text(In, Bytes, Goal),
            dispatch(Conn, query(Id, run(Goal)))
        ;   split_string(Line, " ", "", ["C", ConnText, IdText, BytesText]),
            number_string(Conn, ConnText),
            number_string(Id, IdText),
            number_string(Bytes, BytesText)
        ->  read_text(In, Bytes, Goal),
            dispatch(Conn, query(Id, check(Goal)))
        ;   split_string(Line, " ", "", ["J", ConnText, IdText, BytesText]),
            number_string(Conn, ConnText),
            number_string(Id, IdText),
            number_string(Bytes, BytesText)
        ->  read_text(In, Bytes, JsonText),
            dispatch(Conn, rpc(Id, JsonText))
        ;   true
        ),
        serve(In)
    ).

% The next Bytes bytes of In as UTF-8 text. They go through a memory file, so
% no list of the text is ever built: a list takes some 24 bytes a character,
% which the stack limit does not hold for the largest goals.
read_text(In, Bytes, Text) :-
    setup_call_cleanup(
        new_memory_file(Memory),
        (   setup_call_cleanup(
                open_memory_file(Memory, write, Write, [encoding(octet)]),
                copy_stream_data(In, Write, Bytes),
                close(Write)),
            memory_file_to_string(Memory, Text, utf8)
        ),
        free_memory_file(Memory)).

dispatch(Conn, Request) :-
    with_mutex(kibi_connection_threads,
               (   connection_thread(Conn, Thread)
               ->  Found = yes(Thread)
               ;   Found = no
               )),
    (   Found = yes(Thread),
        catch(thread_send_message(Thread, Request),
              error(existence_error(thread, _), _),
              fail)
    ->  true
    ;   spawn_connection(Conn, Request)
    ).

spawn_connection(Conn, Request) :-
    thread_create(connection_loop, ThreadId,
                  [ detached(true),
                    at_exit(connection_exit)
                  ]),
    with_mutex(kibi_connection_threads,
               (   retractall(connection_thread(Conn, _)),
                   assertz(connection_thread(Conn, ThreadId))
               )),
    thread_send_message(ThreadId, Request).

connection_loop :-
    thread_get_message(Request),
    request_id(Request, Id),
    asserta(inflight(Id)),
    call_cleanup(
        (   (   catch(answer_request(Request, Status, Segments), Error,
                      error_answer(Error, Status, Segments))
            ->  true
            ;   Status = 'F',
                Segments = [""]
            ),
            retractall(inflight(_)),
            send_frame(Id, Status, Segments)
        ),
        free_owned_memory_files),
    trim_stacks,
    connection_loop.

request_id(query(Id, _), Id).
request_id(rpc(Id, _), Id).

answer_request(query(_, Query), Status, Segments) :-
    answer(Query, Status, Segments).
answer_request(rpc(_, JsonText), Status, Segments) :-
    answer_rpc(JsonText, Status, Segments).

% A thread that stops with a request in flight still answers it.
% Retract connection_thread/2 before answering so a client that immediately
% sends the next request spawns a fresh thread instead of racing the exit.
connection_exit :-
    thread_self(Me),
    with_mutex(kibi_connection_threads,
               retractall(connection_thread(_, Me))),
    free_owned_memory_files,
    (   inflight(Id)
    ->  retractall(inflight(_)),
        send_frame(Id, 'F',
                   ["ERROR: the query thread stopped before it answered\n"])
    ;   true
    ).

error_answer(Error, 'F', [Text]) :-
    with_output_to(string(Text),
                   ( current_output(Err),
                     set_stream(Err, alias(user_error)),
                     report_error(Error)
                   )).

%% answer(+Request, -Status, -Segments)
% Run or check the goal in Request with the standard streams captured.
answer(Request, Status, [Diagnostics|Bindings]) :-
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
              execute(Request, Status, Bindings)
            )),
        ( close(Null), close(Empty) )).

%% answer_rpc(+JsonText, -Status, -Segments)
% Dispatch a typed JSON-RPC command frame with standard streams captured.
answer_rpc(JsonText, Status, [Diagnostics, "json", JsonSegment]) :-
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
              dispatch_rpc_json(JsonText, Status, ResponseDict),
              json_value_segment(ResponseDict, JsonSegment)
            )),
        ( close(Null), close(Empty) )).

json_value_segment(Dict, value(MemoryFile, Bytes)) :-
    setup_call_cleanup(
        ( new_memory_file(MemoryFile),
          assertz(owned_memory_file(MemoryFile)),
          open_memory_file(MemoryFile, write, Stream, [encoding(utf8)])
        ),
        ( set_stream(Stream, newline(posix)),
          json_write_dict(Stream, Dict, [width(0)])
        ),
        close(Stream)),
    size_memory_file(MemoryFile, Bytes, octet).

execute(Request, Status, Bindings) :-
    (   catch(perform(Request, Variables), Error, (report_error(Error), fail))
    ->  Status = 'T',
        binding_segments(Variables, Bindings)
    ;   Status = 'F',
        Bindings = []
    ).

perform(run(Text), Variables) :-
    run_goal(Text, Variables).
perform(check(Text), []) :-
    kibi_goal_guard:kibi_check_goal(Text).

run_goal(Text, Variables) :-
    % Not read_term_from_atom/3: on text of some millions of characters it
    % raises an instantiation error in place of reading it.
    term_string(Goal0, Text, [variable_names(Variables)]),
    % Only dict functional notation needs expanding. Expanding any other goal
    % recurses through its lists, and one of some millions of elements runs
    % out of stack there.
    (   kibi_goal_guard:sub_term_dot(Goal0)
    ->  expand_goal(user:Goal0, Goal)
    ;   Goal = Goal0
    ),
    once(user:Goal).

% The structured term first, then SWI's own report; PrologProcess reads both.
report_error(Error) :-
    write(user_error, '__KIBI_ERROR__:'),
    write_term(user_error, Error, [quoted(true), max_depth(8)]),
    nl(user_error),
    kibi_print_error(Error).

% A value goes straight into a UTF-8 memory file, so a large answer is
% written once and its size is known without another pass over it.
binding_segments([], []).
binding_segments([Name=Value|Rest], Segments) :-
    (   (   sub_atom(Name, 0, _, _, '_')
        ;   var(Value)
        )
    ->  Segments = Tail
    ;   atom_string(Name, NameText),
        value_segment(Value, Segment),
        Segments = [NameText, Segment|Tail]
    ),
    binding_segments(Rest, Tail).

value_segment(Value, value(MemoryFile, Bytes)) :-
    setup_call_cleanup(
        ( new_memory_file(MemoryFile),
          assertz(owned_memory_file(MemoryFile)),
          open_memory_file(MemoryFile, write, Stream, [encoding(utf8)])
        ),
        ( set_stream(Stream, newline(posix)),
          write_term(Stream, Value,
                     [quoted(true), max_depth(0), priority(699)])
        ),
        close(Stream)),
    size_memory_file(MemoryFile, Bytes, octet).

free_owned_memory_files :-
    forall(retract(owned_memory_file(MemoryFile)),
           catch(free_memory_file(MemoryFile), _, true)).

free_value_memory_file(MemoryFile) :-
    retractall(owned_memory_file(MemoryFile)),
    catch(free_memory_file(MemoryFile), _, true).

%% send_frame(+Id, +Status, +Segments)
% A segment is text or value(MemoryFile, Bytes). The frame is written to a
% binary stream, so a text segment goes out as its UTF-8 bytes.
send_frame(Id, Status, Segments) :-
    frame_out(Out),
    length(Segments, Count),
    call_cleanup(
        with_mutex(kibi_frame_out,
                   ( format(Out, 'R ~d ~w ~d~n', [Id, Status, Count]),
                     forall(member(Segment, Segments),
                            send_segment(Out, Segment)),
                     flush_output(Out)
                   )),
        forall(member(value(MemoryFile, _), Segments),
               free_value_memory_file(MemoryFile))).

send_segment(Out, value(MemoryFile, Bytes)) :-
    !,
    format(Out, '~d~n', [Bytes]),
    setup_call_cleanup(
        open_memory_file(MemoryFile, read, In, [encoding(octet)]),
        copy_stream_data(In, Out),
        close(In)).
send_segment(Out, Text) :-
    string_bytes(Text, Codes, utf8),
    length(Codes, Bytes),
    format(Out, '~d~n~s', [Bytes, Codes]).
