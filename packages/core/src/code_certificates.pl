% Module: code_certificates
%
% Re-checks the kibi.code-certificate.v1 a certificate-kind proof contract
% leaves in its receipt.  A receipt counts as proved only when its
% certificate re-checks here, so a test that claims to have covered every
% case cannot earn proved by saying so.  The checks never search:
%
%   exhaustive  The domain lists at least one member, no member twice, and
%               the results name every member exactly once, each passed.
%               (Kibi checks at ingest that the proof imported the domain
%               from its source instead of hand-listing it.)
%   typecheck   The witness names a file and its sha256 and the compiler
%               that accepted it; the outcome is passed.  (Kibi checks at
%               ingest that the witness is the file in the workspace and
%               imports the domain.)
%   arithmetic  The assumptions on one variable are satisfiable and entail
%               the claim, decided exactly by intervals.pl: the assumptions
%               plus the negated claim admit no value.
%   smt         The query asks (check-sat) and the solver answered unsat.
%               (Kibi re-runs the solver on the query at ingest.)
%   rule        Every domain lists distinct values, every predicate table
%               holds exactly one boolean for every combination of its
%               argument domains, and no call failed.  (Kibi recomputes the
%               domains and tables from the code at ingest.)
%   state_machine
%               The machine lists distinct states, and its transitions and
%               initial states are pairs and states of that list.  (Kibi
%               reads the machine from the code at ingest.)
%   regex       The certificate holds the code's pattern (source, flags and
%               flavor) or string constant.  (Kibi reads it from the code
%               at ingest and decides the claim's language exactly.)
%   source      The certificate names a project source (a reader and its
%               spec) and holds what Kibi read from it: the members as a
%               sorted list of distinct strings, and for schema, validator
%               and route readers the tables, objects or routes.  (Kibi
%               reads the source itself at ingest and stores its own read.)
%
% The digest a receipt records is the sha256 of the certificate's canonical
% JSON as canonical_json/2 below spells it. The CLI records the digest this
% module returns at ingest, so ingest and every later re-check hash the
% certificate the same way.

:- module(code_certificates, [
    code_certificate_check/2,
    code_certificate_digest/2,
    code_certificate_check_json/2
]).

:- use_module(library(http/json)).
:- use_module(library(crypto)).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(yall)).
:- use_module('intervals.pl', [
    numeric_constraints_satisfiable/2,
    numeric_constraint_entailed/3
]).

code_certificate_version("kibi.code-certificate.v1").

%% code_certificate_check(+Certificate, -Result)
% Result is ok or rejected(Reason) with Reason a string naming what failed.
code_certificate_check(Certificate, Result) :-
    (   catch(certificate_problem(Certificate, Reason), _, (Reason = "the certificate is malformed"))
    ->  Result = rejected(Reason)
    ;   Result = ok
    ).

%% code_certificate_digest(+Certificate, -Digest)
code_certificate_digest(Certificate, Digest) :-
    canonical_json(Certificate, Json),
    crypto_data_hash(Json, Digest, [algorithm(sha256), encoding(utf8)]).

%% code_certificate_check_json(+CertificateJson, -ResultJson)
% Entry point for the CLI: {"accepted": true, "digest": D} or
% {"accepted": false, "reason": R}.
code_certificate_check_json(CertificateJson, ResultJson) :-
    (   catch(( atom_json_dict(CertificateJson, Certificate, [value_string_as(string)]),
                  is_dict(Certificate) ),
              _, fail)
    ->  code_certificate_check(Certificate, Result),
        code_certificate_digest(Certificate, Digest),
        (   Result == ok
        ->  Out = _{accepted: true, digest: Digest}
        ;   Result = rejected(Reason),
            Out = _{accepted: false, digest: Digest, reason: Reason}
        )
    ;   Out = _{accepted: false, reason: "the certificate is not a JSON object"}
    ),
    with_output_to(string(ResultJson), json_write_dict(current_output, Out, [width(0)])).

% certificate_problem(+Certificate, -Reason): its first answer is the first
% problem. The caller commits to that answer, so the clauses need no cuts.
certificate_problem(Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the caller commits to the first answer
    \+ is_dict(Certificate),
    Reason = "the certificate is not an object".
certificate_problem(Certificate, Reason) :-
    code_certificate_version(Version),
    \+ get_dict(version, Certificate, Version),
    format(string(Reason), "the certificate version is not ~w", [Version]).
certificate_problem(Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the caller commits to the first answer
    \+ (get_dict(test_id, Certificate, TestId), nonempty_string(TestId)),
    Reason = "the certificate names no test_id".
certificate_problem(Certificate, Reason) :-
    (   get_dict(kind, Certificate, KindString), string(KindString)
    ->  atom_string(Kind, KindString)
    ;   Kind = none
    ),
    (   kind_problem(Kind, Certificate, Reason0)
    ->  Reason = Reason0
    ;   \+ memberchk(Kind, [exhaustive, typecheck, arithmetic, smt, rule, state_machine, regex, source,
                            dependency_boundary, conformance_matrix, metamorphic, fault_recovery])
    ->  Reason = "the certificate kind is not exhaustive, typecheck, arithmetic, smt, rule, state_machine, regex, source, dependency_boundary, conformance_matrix, metamorphic or fault_recovery"
    ).

kind_problem(dependency_boundary, Certificate, Reason) :-
    (   \+ (get_dict(layers, Certificate, Layers), is_list(Layers), Layers \== [], maplist(nonempty_string, Layers))
    ->  Reason = "dependency_boundary certificate must list non-empty layers"
    ;   \+ (get_dict(allowed_edges, Certificate, Allowed), is_list(Allowed), maplist(edge_pair_ok, Allowed))
    ->  Reason = "dependency_boundary certificate allowed_edges must be a list of [from, to] pairs"
    ;   \+ (get_dict(observed_edges, Certificate, Observed), is_list(Observed), maplist(edge_pair_ok, Observed))
    ->  Reason = "dependency_boundary certificate observed_edges must be a list of [from, to] pairs"
    ;   get_dict(violations, Certificate, Violations),
        is_list(Violations),
        Violations \== []
    ->  Reason = "dependency_boundary certificate recorded layer violations"
    ;   get_dict(observed_edges, Certificate, Observed),
        get_dict(allowed_edges, Certificate, Allowed),
        member([From, To], Observed),
        From \== To,
        \+ memberchk([From, To], Allowed)
    ->  format(string(Reason), "dependency_boundary observed disallowed edge ~s -> ~s", [From, To])
    ;   fail
    ).

kind_problem(conformance_matrix, Certificate, Reason) :-
    (   \+ (get_dict(implementations, Certificate, Impls), is_list(Impls), Impls \== [], maplist(nonempty_string, Impls))
    ->  Reason = "conformance_matrix certificate must list non-empty implementations"
    ;   \+ (get_dict(cases, Certificate, Cases), is_list(Cases), Cases \== [], maplist(nonempty_string, Cases))
    ->  Reason = "conformance_matrix certificate must list non-empty cases"
    ;   \+ (get_dict(results, Certificate, Results), is_list(Results))
    ->  Reason = "conformance_matrix certificate must list results"
    ;   get_dict(implementations, Certificate, Impls),
        get_dict(cases, Certificate, Cases),
        get_dict(results, Certificate, Results),
        member(Impl, Impls),
        member(Case, Cases),
        \+ (member(Row, Results), is_dict(Row),
            get_dict(implementation, Row, Impl),
            get_dict(case, Row, Case),
            get_dict(passed, Row, true))
    ->  format(string(Reason), "conformance_matrix missing passing result for ~s x ~s", [Impl, Case])
    ;   fail
    ).

kind_problem(metamorphic, Certificate, Reason) :-
    (   \+ (get_dict(relation, Certificate, Rel), nonempty_string(Rel))
    ->  Reason = "metamorphic certificate must name a relation"
    ;   \+ (get_dict(trials, Certificate, Trials), integer(Trials), Trials >= 1)
    ->  Reason = "metamorphic certificate must record trials >= 1"
    ;   \+ (get_dict(seed, Certificate, Seed), integer(Seed))
    ->  Reason = "metamorphic certificate must record an integer seed"
    ;   \+ (get_dict(counterexamples, Certificate, CEs), is_list(CEs), CEs == [])
    ->  Reason = "metamorphic certificate recorded counterexamples"
    ;   fail
    ).

kind_problem(fault_recovery, Certificate, Reason) :-
    (   \+ (get_dict(fault_kind, Certificate, FK), nonempty_string(FK))
    ->  Reason = "fault_recovery certificate must name fault_kind"
    ;   \+ (get_dict(injected_at, Certificate, At), nonempty_string(At))
    ->  Reason = "fault_recovery certificate must name injected_at"
    ;   \+ get_dict(recovered, Certificate, true)
    ->  Reason = "fault_recovery certificate did not recover"
    ;   \+ get_dict(invariant_preserved, Certificate, true)
    ->  Reason = "fault_recovery certificate did not preserve invariant"
    ;   fail
    ).

kind_problem(exhaustive, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, domain, Domain),
    field(Domain, symbol_id, Symbol),
    field(Domain, members, Members),
    field(Certificate, results, Results),
    (   \+ is_dict(Domain)
    ->  Reason = "the certificate has no domain"
    ;   \+ nonempty_string(Symbol)
    ->  Reason = "the domain names no symbol_id"
    ;   \+ (is_list(Members), Members \== [])
    ->  Reason = "the domain lists no members"
    ;   \+ maplist(nonempty_string, Members)
    ->  Reason = "every domain member must be a non-empty string"
    ;   msort(Members, Sorted), sort(Members, Unique), Sorted \== Unique
    ->  Reason = "the domain lists a member twice"
    ;   \+ is_list(Results)
    ->  Reason = "the certificate has no results"
    ;   \+ maplist(result_row, Results)
    ->  Reason = "every result must name a member and an outcome"
    ;   findall(M, (member(Row, Results), get_dict(member, Row, M)), Named),
        msort(Named, NamedSorted),
        msort(Members, MembersSorted),
        NamedSorted \== MembersSorted
    ->  Reason = "the results do not name every domain member exactly once"
    ;   member(Row, Results),
        get_dict(outcome, Row, Outcome),
        Outcome \== "passed"
    ->  get_dict(member, Row, Failed),
        format(string(Reason), "member ~w did not pass", [Failed])
    ).
kind_problem(typecheck, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, witness, Witness),
    field(Witness, path, Path),
    field(Witness, sha256, Hash),
    field(Certificate, domain, Domain),
    field(Domain, symbol_id, Symbol),
    field(Certificate, compiler, Compiler),
    field(Compiler, name, Name),
    field(Compiler, version, CompilerVersion),
    field(Certificate, outcome, Outcome),
    (   \+ nonempty_string(Path)
    ->  Reason = "the certificate names no witness path"
    ;   \+ sha256_string(Hash)
    ->  Reason = "the witness has no sha256"
    ;   \+ nonempty_string(Symbol)
    ->  Reason = "the certificate names no domain symbol_id"
    ;   \+ (nonempty_string(Name), nonempty_string(CompilerVersion))
    ->  Reason = "the certificate names no compiler and version"
    ;   Outcome \== "passed"
    ->  Reason = "the type checker did not accept the witness"
    ).
kind_problem(arithmetic, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, variable, Variable),
    field(Certificate, value_type, Type),
    field(Certificate, assumptions, Assumptions),
    field(Certificate, claim, Claim),
    (   \+ nonempty_string(Variable)
    ->  Reason = "the certificate names no variable"
    ;   \+ memberchk(Type, ["int", "real"])
    ->  Reason = "value_type must be int or real"
    ;   \+ (is_list(Assumptions), Assumptions \== [])
    ->  Reason = "the certificate states no assumptions"
    ;   \+ maplist(arithmetic_constraint(_), Assumptions, _)
    ->  Reason = "every assumption must be {operator, value} with a comparison operator and a number"
    ;   \+ arithmetic_constraint(_, Claim, _)
    ->  Reason = "the claim must be {operator, value} with a comparison operator and a number"
    ;   maplist(arithmetic_constraint(X), Assumptions, Premises),
        arithmetic_constraint(X, Claim, Goal),
        integer_variables(Type, X, Integers),
        (   \+ numeric_constraints_satisfiable(Premises, Integers)
        ->  maplist(constraint_text(Variable), Assumptions, Texts),
            atomic_list_concat(Texts, ' and ', Joined),
            format(string(Reason),
                   "the assumptions contradict each other (~w), so no value satisfies them and they prove nothing about the claim",
                   [Joined])
        ;   \+ numeric_constraint_entailed(Premises, Goal, Integers)
        ->  (   arithmetic_counterexample(Type, Assumptions, Claim, Value)
            ->  format(string(Reason),
                       "the assumptions do not entail the claim: ~w = ~w satisfies them and breaks it",
                       [Variable, Value])
            ;   Reason = "the assumptions do not entail the claim: some value satisfies them and breaks it"
            )
        )
    ).
kind_problem(smt, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, solver, Solver),
    field(Solver, name, Name),
    field(Solver, version, SolverVersion),
    field(Certificate, query, Query),
    field(Certificate, result, Result),
    (   \+ (nonempty_string(Name), nonempty_string(SolverVersion))
    ->  Reason = "the certificate names no solver and version"
    ;   \+ nonempty_string(Query)
    ->  Reason = "the certificate has no query"
    ;   \+ sub_string(Query, _, _, _, "(check-sat)")
    ->  Reason = "the query never asks (check-sat)"
    ;   Result \== "unsat"
    ->  Reason = "the solver did not answer unsat"
    ).

kind_problem(rule, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, domains, Domains),
    field(Certificate, predicates, Predicates),
    (   \+ (is_dict(Domains), dict_pairs(Domains, _, DomainPairs), DomainPairs \== [])
    ->  Reason = "the certificate has no domains"
    ;   dict_pairs(Domains, _, DomainPairs),
        member(Type-Domain, DomainPairs),
        field(Domain, members, Members),
        \+ distinct_strings(Members)
    ->  format(string(Reason), "the domain ~w must list distinct values, at least one", [Type])
    ;   \+ (is_dict(Predicates), dict_pairs(Predicates, _, PredicatePairs), PredicatePairs \== [])
    ->  Reason = "the certificate has no predicate tables"
    ;   dict_pairs(Predicates, _, PredicatePairs),
        member(Name-Table, PredicatePairs),
        table_problem(Name, Table, Domains, Reason0)
    ->  Reason = Reason0
    ).
kind_problem(state_machine, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, machine, Machine),
    field(Machine, symbol_id, Symbol),
    field(Machine, states, States),
    field(Machine, transitions, Transitions),
    (   \+ is_dict(Machine)
    ->  Reason = "the certificate has no machine"
    ;   \+ nonempty_string(Symbol)
    ->  Reason = "the machine names no symbol_id"
    ;   \+ distinct_strings(States)
    ->  Reason = "the machine must list distinct states, at least one"
    ;   \+ is_list(Transitions)
    ->  Reason = "the machine has no transitions list"
    ;   member(Edge, Transitions),
        \+ ( Edge = [From, To], memberchk(From, States), memberchk(To, States) )
    ->  Reason = "every transition must be a [from, to] pair of the machine's states"
    ;   msort(Transitions, SortedEdges), sort(Transitions, UniqueEdges), SortedEdges \== UniqueEdges
    ->  Reason = "the machine lists a transition twice"
    ;   get_dict(initial, Machine, Initial),
        \+ ( is_list(Initial), forall(member(S, Initial), memberchk(S, States)) )
    ->  Reason = "the machine's initial states must be states of the machine"
    ).
kind_problem(regex, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, pattern, Pattern),
    field(Pattern, symbol_id, Symbol),
    field(Pattern, type, Type),
    (   \+ is_dict(Pattern)
    ->  Reason = "the certificate has no pattern"
    ;   \+ nonempty_string(Symbol)
    ->  Reason = "the pattern names no symbol_id"
    ;   Type == "regexp"
    ->  field(Pattern, source, Source),
        field(Pattern, flags, Flags),
        field(Pattern, flavor, Flavor),
        (   \+ (string(Source), string(Flags))
        ->  Reason = "a regexp pattern must give its source and flags"
        ;   \+ memberchk(Flavor, ["js", "python"])
        ->  Reason = "a regexp pattern's flavor must be js or python"
        )
    ;   Type == "string"
    ->  field(Pattern, value, Value),
        \+ string(Value),
        Reason = "a string pattern must give its value"
    ;   Reason = "the pattern's type must be regexp or string"
    ).

kind_problem(source, Certificate, Reason) :-
    % mutalog-disable-next-line cut_insert: the kinds are distinct and the kind is bound
    field(Certificate, source, Source),
    field(Certificate, model, Model),
    field(Model, members, Members),
    (   \+ ( is_dict(Source), get_dict(reader, Source, Reader), nonempty_string(Reader) )
    ->  Reason = "the certificate names no source reader"
    ;   \+ is_dict(Model)
    ->  Reason = "the certificate has no model of what Kibi read"
    ;   \+ sorted_distinct_strings(Members)
    ->  Reason = "the source model's members must be a sorted list of distinct strings"
    ;   get_dict(entities, Model, Entities),
        \+ maplist(source_entity_ok, Entities)
    ->  Reason = "every source entity must have a name and columns of {name, nullable, optional}"
    ;   get_dict(routes, Model, Routes),
        \+ maplist(source_route_ok, Routes)
    ->  Reason = "every source route must have a method, a path and a middleware list"
    ;   get_dict(sequence, Model, Sequence),
        % Members are strings, so sorting to them admits only strings.
        \+ ( is_list(Sequence), sort(Sequence, Members) )
    ->  Reason = "the source model's sequence must list the members in the order read"
    ).

sorted_distinct_strings(List) :-
    is_list(List),
    forall(member(Item, List), string(Item)),
    sort(List, Sorted),
    Sorted == List.

source_entity_ok(Entity) :-
    is_dict(Entity),
    get_dict(name, Entity, Name), nonempty_string(Name),
    get_dict(columns, Entity, Columns), is_list(Columns),
    forall(member(Column, Columns),
           ( is_dict(Column),
             get_dict(name, Column, ColumnName), nonempty_string(ColumnName),
             get_dict(nullable, Column, Nullable), memberchk(Nullable, [true, false]),
             get_dict(optional, Column, Optional), memberchk(Optional, [true, false]) )),
    (   get_dict(foreign_keys, Entity, Keys) -> is_list(Keys), forall(member(K, Keys), string(K)) ; true ).

source_route_ok(Route) :-
    is_dict(Route),
    get_dict(method, Route, Method), nonempty_string(Method),
    get_dict(path, Route, Path), nonempty_string(Path),
    get_dict(middleware, Route, Middleware), is_list(Middleware),
    forall(member(M, Middleware), string(M)).

% table_problem(+Name, +Table, +Domains, -Reason): the first problem with
% one predicate table.
table_problem(Name, Table, Domains, Reason) :-
    field(Table, symbol_id, Symbol),
    field(Table, arg_types, Types),
    field(Table, rows, Rows),
    (   \+ nonempty_string(Symbol)
    ->  format(string(Reason), "the table for ~w names no symbol_id", [Name])
    ;   \+ (is_list(Types), Types \== [], length(Types, Arity), Arity =< 8,
             forall(member(T, Types), (string(T), atom_string(TA, T), get_dict(TA, Domains, _))))
    ->  format(string(Reason), "the table for ~w must name 1 to 8 argument types, each with a domain", [Name])
    ;   \+ is_list(Rows)
    ->  format(string(Reason), "the table for ~w has no rows", [Name])
    ;   member(Row, Rows),
        get_dict(error, Row, Error),
        get_dict(args, Row, Args)
    ->  atomic_list_concat(Args, ', ', ArgText),
        format(string(Reason), "~w(~w) failed: ~w", [Name, ArgText, Error])
    ;   member(Row, Rows),
        \+ table_row(Row, Types, Domains)
    ->  format(string(Reason), "every row of ~w must give one value per argument from its domain and a boolean", [Name])
    ;   findall(Args, (member(Row, Rows), get_dict(args, Row, Args)), AllArgs),
        msort(AllArgs, SortedArgs),
        sort(AllArgs, UniqueArgs),
        SortedArgs \== UniqueArgs
    ->  format(string(Reason), "the table for ~w lists a combination twice", [Name])
    ;   length(Rows, Count),
        foldl(domain_product(Domains), Types, 1, Expected),
        Count =\= Expected
    ->  format(string(Reason), "the table for ~w has ~d rows, not one per combination of its domains (~d)", [Name, Count, Expected])
    ).

domain_product(Domains, Type, Count0, Count) :-
    atom_string(TypeKey, Type),
    get_dict(TypeKey, Domains, Domain),
    get_dict(members, Domain, Members),
    length(Members, N),
    Count is Count0 * N.

% Row is a dict: the error check before it raises on any other row.
table_row(Row, Types, Domains) :-
    get_dict(args, Row, Args),
    same_length(Args, Types),
    forall(nth1(I, Args, Arg),
           ( nth1(I, Types, T), atom_string(TA, T), get_dict(TA, Domains, D),
             get_dict(members, D, Members), memberchk(Arg, Members) )),
    get_dict(value, Row, Value),
    memberchk(Value, [true, false]).

distinct_strings(Values) :-
    Values \== [],
    maplist(string, Values),
    msort(Values, Sorted),
    sort(Values, Unique),
    Sorted == Unique.

% field(+Dict, +Key, -Value): the value, or '$missing' when absent.
field(Dict, Key, Value) :-
    (   is_dict(Dict), get_dict(Key, Dict, Value0)
    ->  Value = Value0
    ;   Value = '$missing'
    ).

result_row(Row) :-
    is_dict(Row),
    get_dict(member, Row, _),
    get_dict(outcome, Row, _).

arithmetic_constraint(X, Row, c(Op, X, Value)) :-
    is_dict(Row),
    get_dict(operator, Row, OpString),
    string(OpString),
    atom_string(Op, OpString),
    memberchk(Op, [eq, neq, lt, lte, gt, gte]),
    get_dict(value, Row, Value),
    number(Value).

% "count = 4", for naming an assumption in a rejection.
constraint_text(Variable, Row, Text) :-
    get_dict(operator, Row, OpString),
    get_dict(value, Row, Value),
    atom_string(Op, OpString),
    operator_symbol(Op, Symbol),
    format(atom(Text), "~w ~w ~w", [Variable, Symbol, Value]).

operator_symbol(eq, '=').
operator_symbol(neq, '!=').
operator_symbol(lt, '<').
operator_symbol(lte, '<=').
operator_symbol(gt, '>').
operator_symbol(gte, '>=').

% arithmetic_counterexample(+Type, +Assumptions, +Claim, -Value): a value
% next to one of the constants that satisfies every assumption and breaks the
% claim, so a rejection can name it (a count of 5 against "exactly 4").
arithmetic_counterexample(Type, Assumptions, Claim, Value) :-
    findall(C, (member(Row, [Claim|Assumptions]), get_dict(value, Row, C)), Constants),
    % mutalog-disable-next-line literal: the probes sit on both sides of each constant, so a negated step probes the same values
    (   Type == "int" -> Step = 1 ; Step = 0.5 ),
    findall(V,
            (   member(C, [0|Constants]),
                member(D, [0, -1, 1]),
                % mutalog-disable-next-line arith: D ranges over 0, -1 and 1, so C - D*Step probes the same values
                V is C + D*Step,
                (   Type == "int" -> integer(V) ; true )
            ),
            Candidates0),
    sort(Candidates0, Candidates),
    member(Value, Candidates),
    forall(member(Row, Assumptions), concrete_holds(Row, Value)),
    \+ concrete_holds(Claim, Value).

concrete_holds(Row, X) :-
    arithmetic_constraint(Y, Row, c(Op, Y, V)),
    concrete_op(Op, X, V).

% mutalog-disable-next-line cut_insert: a comparison has one answer and the operators are distinct
concrete_op(eq, X, V) :- X =:= V.
% mutalog-disable-next-line cut_insert: a comparison has one answer and the operators are distinct
concrete_op(neq, X, V) :- X =\= V.
% mutalog-disable-next-line cut_insert: a comparison has one answer and the operators are distinct
concrete_op(lt, X, V) :- X < V.
% mutalog-disable-next-line cut_insert: a comparison has one answer and the operators are distinct
concrete_op(lte, X, V) :- X =< V.
% mutalog-disable-next-line cut_insert: a comparison has one answer and the operators are distinct
concrete_op(gt, X, V) :- X > V.
concrete_op(gte, X, V) :- X >= V.

integer_variables("int", X, [X]).
% mutalog-disable-next-line literal: [_] names no variable, so it equals []
integer_variables("real", _, []).

nonempty_string(Value) :-
    string(Value),
    Value \== "".

edge_pair_ok([From, To]) :-
    nonempty_string(From),
    nonempty_string(To).

sha256_string(Value) :-
    string(Value),
    string_length(Value, 64),
    string_codes(Value, Codes),
    forall(member(C, Codes), (code_type(C, digit) ; between(0'a, 0'f, C))).

% The canonical JSON is spelled out here rather than left to json_write, so
% it does not depend on the stream encoding or on how a key was read (a YAML
% key and a JSON key for the same text are the same key): object keys sorted
% by code point, no whitespace, ", \ and the JSON control escapes, other
% control characters and every non-ASCII character as \u escapes of their
% UTF-16 code units, integers in decimal.
canonical_json(Value, Json) :-
    is_dict(Value), !,
    dict_pairs(Value, _, Pairs0),
    maplist(string_keyed, Pairs0, Pairs1),
    keysort(Pairs1, Pairs),
    maplist(canonical_pair, Pairs, Parts),
    atomics_to_string(Parts, ",", Body),
    format(string(Json), "{~s}", [Body]).
canonical_json(Value, Json) :-
    is_list(Value), !,
    maplist(canonical_json, Value, Parts),
    atomics_to_string(Parts, ",", Body),
    format(string(Json), "[~s]", [Body]).
canonical_json(Value, Json) :-
    string(Value), !,
    canonical_string(Value, Json).
canonical_json(Value, Json) :-
    memberchk(Value, [true, false, null]), !,
    atom_string(Value, Json).
canonical_json(Value, Json) :-
    atom(Value), !,
    atom_string(Value, String),
    canonical_string(String, Json).
% Numbers: json_write writes an integer in decimal and never breaks a number
% across lines, so it needs no width option.
canonical_json(Value, Json) :-
    with_output_to(string(Json), json_write(current_output, Value)).

% Keys as code lists, so keysort orders them by code point whatever the
% reader made of them (an atom, or a small integer for a numeric key).
string_keyed(Key-Value, Codes-Value) :-
    format(string(String), "~w", [Key]),
    string_codes(String, Codes).

canonical_pair(Codes-Value, Json) :-
    string_codes(Key, Codes),
    canonical_string(Key, KeyJson),
    canonical_json(Value, ValueJson),
    format(string(Json), "~s:~s", [KeyJson, ValueJson]).

canonical_string(String, Json) :-
    string_codes(String, Codes),
    phrase(escaped_codes(Codes), Escaped),
    string_codes(Body, Escaped),
    format(string(Json), "\"~s\"", [Body]).

escaped_codes([]) --> [].
escaped_codes([C|Cs]) --> escaped_code(C), escaped_codes(Cs).

escaped_code(0'") --> !, "\\\"".
escaped_code(0'\\) --> !, "\\\\".
escaped_code(0'\b) --> !, "\\b".
escaped_code(0'\f) --> !, "\\f".
escaped_code(0'\n) --> !, "\\n".
escaped_code(0'\r) --> !, "\\r".
escaped_code(0'\t) --> !, "\\t".
escaped_code(C) --> { C >= 0x20, C =< 0x7e }, !, [C].
escaped_code(C) -->
    { C > 0xffff }, !,
    { V is C - 0x10000,
      High is 0xd800 + (V >> 10),
      Low is 0xdc00 + (V /\ 0x3ff) },
    unit_escape(High),
    unit_escape(Low).
escaped_code(C) --> unit_escape(C).

unit_escape(Unit) -->
    { format(codes(Codes), "\\u~|~`0t~16r~4+", [Unit]) },
    Codes.
