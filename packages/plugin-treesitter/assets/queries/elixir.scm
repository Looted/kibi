; Kibi-authored module query. Upstream tags.scm cannot qualify a function by
; its module, give it an arity or group its clauses; the analyzer reads the
; whole tree for that (declarations-elixir.ts).
(call
  target: (identifier) @name
  (#eq? @name "defmodule")) @definition.class
