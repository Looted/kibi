---
title: A new coverage-only test file is refused
status: active
fact_kind: property_value
subject_key: kibi.repository.coverage_only_tests
property_key: new_file_refused
operator: eq
value_type: bool
value_bool: true
origin:
  kind: agent
  recorded_at: '2026-12-23T03:39:34.913Z'
id: FACT-coverage-only-test-new-file-refused
type: fact
claim_key: CLAIM-FFCD31FF0B15BBD6
claim_text: The pre-commit hook and pull request CI must refuse a change that adds or renames a file to a coverage-only test name outside a coverage-isolates directory
---
A change that adds or renames a file to a coverage-only test name is refused.
