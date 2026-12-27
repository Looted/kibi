---
title: The portable artifact packages the seven Kibi skills
status: active
fact_kind: property_value
subject_key: kibi.cursor.kibi_plugin
property_key: agent_plugin_bundled_skills
operator: eq
value_type: set
value_set:
  - kibi-bootstrap
  - kibi-commit-review
  - kibi-decisions
  - kibi-freshness
  - kibi-provable-code
  - kibi-traceability
  - kibi-usage
claim_text: The kibi-cursor portable Agent Plugin artifact must package the kibi-bootstrap, kibi-commit-review, kibi-decisions, kibi-freshness, kibi-provable-code, kibi-traceability and kibi-usage skills, and no others under its skills directory
claim_key: CLAIM-8AE72DEF7EF73CAE
text_ref: REQ-cursor-agent-plugin-package
origin:
  kind: agent
  recorded_at: '2026-10-27T07:56:49.946Z'
id: FACT-agent-plugin-skills
type: fact
---
Each skill is a skills/<name>/SKILL.md file in the artifact.