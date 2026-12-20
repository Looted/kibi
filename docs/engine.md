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
answer:   R <id> <T|F> <segments>\n
          then per segment: <bytes>\n<text, <bytes> bytes>
```

- A *connection* is a logical channel. Each one is served by its own Prolog
  thread, so queries on one connection run in order and queries on different
  connections can run at the same time. Connection 0 serves every query; the
  read pool that follows uses connections 1..N for reads.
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
