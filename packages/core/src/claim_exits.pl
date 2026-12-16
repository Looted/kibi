%
% Exits of the code that implements a requirement (report-only spike).  An
% exit is a point on the path from an implementing symbol to the verdict
% where a subject stops being judged or is judged another way: a skip, an
% abort or a miss.  The TypeScript walker derives them from code; this
% module only accounts for them and drafts the test case each unaccounted
% exit asks for.  Nothing here changes a proof status, like claim_mutants.pl.
%
% An exit is accounted when
%   - a mechanical discharge holds: vacuous, owned_elsewhere or
%     claim_condition (decided by the walker, handed in as exit_discharge/3),
%   - or an advisor record names it: stated_exception, no_effect or
%     unreachable (exit_account/3).
% Every other exit is unaccounted and becomes a draft case in the case/7
% shape of cases.pl: generator exit_pair, the constraint "claim condition
% holds and the exit predicate is true", and the outcome the claim predicts.
:- module(claim_exits, [
    exit_status/3,
    unaccounted_exit/2,
    exit_case/3,
    exit_case_dict/2,
    exit_report/2
]).

:- use_module(library(crypto)).
:- use_module(library(lists)).
:- use_module(library(apply)).

% claim_exit(Req, ExitId, File:Line, Kind, Predicate, Reads)
%   Kind is skip, abort or miss; Reads is a list of atoms.
% exit_discharge(Req, ExitId, Rule)
% exit_account(Req, ExitId, Account)
%   Account is stated_exception(ClaimKey), no_effect(Witness) or
%   unreachable(Reason).
% exit_claim(Req, ExitId, ClaimKey, ClaimText)
%   The claim the exit bears on, chosen by the walker.
:- dynamic claim_exit/6, exit_discharge/3, exit_account/3, exit_claim/4.

%% exit_status(?Req, ?ExitId, -Status)
% Status is discharged(Rule), accounted(Account) or unaccounted.
exit_status(Req, ExitId, Status) :-
    claim_exit(Req, ExitId, _, _, _, _),
    (   exit_discharge(Req, ExitId, Rule)
    ->  Status = discharged(Rule)
    ;   exit_account(Req, ExitId, Account)
    ->  Status = accounted(Account)
    ;   Status = unaccounted
    ).

%% unaccounted_exit(?Req, ?ExitId)
unaccounted_exit(Req, ExitId) :-
    exit_status(Req, ExitId, unaccounted).

%% predicted_outcome(+ClaimText, -Predicted)
% Rejection for a claim that says fail, block, refuse or reject; success
% for any other; unspecified when no claim is known.
predicted_outcome(none, unspecified) :- !.
predicted_outcome(Text, Predicted) :-
    downcase_atom(Text, Lower),
    (   member(Word, [fail, fails, block, blocks, refuse, refuses, reject, rejects, deny, denies, prevent, prevents, never]),
        atom_concat_word(Lower, Word)
    ->  Predicted = rejection
    ;   Predicted = success
    ).

atom_concat_word(Text, Word) :-
    atomic_list_concat(Parts, ' ', Text),
    memberchk(Word, Parts).

%% exit_case(+Req, +ExitId, -Case)
% case(Id, ClaimKey, none, Req-ExitId, exit_pair, exit(Predicate), Predicted)
exit_case(Req, ExitId, case(Id, ClaimKey, none, Req-ExitId, exit_pair, exit(Predicate), Predicted)) :-
    unaccounted_exit(Req, ExitId),
    claim_exit(Req, ExitId, _, _, Predicate, _),
    (   exit_claim(Req, ExitId, ClaimKey, ClaimText)
    ->  true
    ;   ClaimKey = none, ClaimText = none
    ),
    predicted_outcome(ClaimText, Predicted),
    term_to_atom(ClaimKey-exit_pair-ExitId, Key),
    crypto_data_hash(Key, Hash, [algorithm(sha256)]),
    sub_atom(Hash, 0, 16, _, Short),
    atom_concat('CASE-', Short, Id).

%% exit_case_dict(+Case, -Dict)
exit_case_dict(case(Id, ClaimKey, FactId, Req-ExitId, Generator, exit(Predicate), Predicted), Dict) :-
    claim_exit(Req, ExitId, Where, Kind, _, Reads),
    format(atom(Constraint), 'claim condition holds and (~w) is true', [Predicate]),
    Dict = _{
        caseId: Id,
        claimKey: ClaimKey,
        factId: FactId,
        generator: Generator,
        constraint: Constraint,
        predicted: Predicted,
        assumption: _{exit_id: ExitId, exit_kind: Kind, where: Where, reads: Reads}
    }.

%% exit_report(+Req, -Report)
% Counts per status and the draft cases of the requirement's unaccounted exits.
exit_report(Req, Report) :-
    findall(Status, exit_status(Req, _, Status), Statuses),
    length(Statuses, Total),
    include(==(unaccounted), Statuses, Open),
    length(Open, Unaccounted),
    findall(Rule, member(discharged(Rule), Statuses), Rules),
    length(Rules, Discharged),
    findall(Dict,
        (   unaccounted_exit(Req, ExitId),
            exit_case(Req, ExitId, Case),
            exit_case_dict(Case, Dict)
        ),
        Cases),
    Report = _{requirement: Req, exits: Total, discharged: Discharged,
               unaccounted: Unaccounted, cases: Cases}.
