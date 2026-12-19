:- module(kb, [kb_attach/1, kb_detach/0, kb_entity/3]).

kb_attach(_).
kb_detach.

kb_entity(Id, req, [title="skillopt transport fixture xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", status=open]) :-
    getenv('KIBI_TEST_ENTITY_COUNT', CountAtom),
    atom_number(CountAtom, Count),
    between(1, Count, Index),
    maybe_stderr(Index),
    maybe_delay(Index),
    atom_concat('REQ-skillopt-', Index, Id).

maybe_delay(1) :-
    getenv('KIBI_TEST_DELAY_SECONDS', DelayAtom),
    atom_number(DelayAtom, Delay),
    Delay > 0,
    !,
    sleep(Delay).
maybe_delay(_).

maybe_stderr(1) :-
    getenv('KIBI_TEST_STDERR_BYTES', BytesAtom),
    atom_number(BytesAtom, Bytes),
    Bytes > 0,
    !,
    Chunks is Bytes // 1024,
    Rest is Bytes mod 1024,
    forall(between(1, Chunks, _), format(user_error, '~*c', [1024, 120])),
    format(user_error, '~*c', [Rest, 120]),
    flush_output(user_error).
maybe_stderr(_).
