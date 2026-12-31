---
"@getkibi/core": patch
---

<!-- release: behaviour -->

**Rules with several independent alternative groups are now decided.** For a rule with several `any` groups, each with its own variable, coverage used to stop at its search bound. It now answers: a scenario that exercises such a rule is counted, and an obligation left `unspecified` because another rule could not be decided can become a firm prediction or an opposing one, which can report coverage gaps that were not reported before. <!-- test: packages/core/tests/test_obligations.plt::independent_alternative_groups_decide_whether_a_rule_applies -->

Technical summary: conditions that share no unbound variable are settled separately instead of retrying every combination of the groups. <!-- test: packages/core/tests/test_obligations.plt::independent_alternative_groups_are_settled_once -->
