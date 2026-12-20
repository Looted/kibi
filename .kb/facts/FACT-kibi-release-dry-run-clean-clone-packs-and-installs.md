---
title: The release dry run builds, packs and installs from a clean clone
status: active
fact_kind: property_value
subject_key: kibi.release.dry_run_clean_clone
property_key: builds_packs_and_installs_from_clean_clone
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-2284616EF90C7594
claim_text: The release dry run must build, pack and install the packages from a full clean clone that has no dist or node_modules, failing when a tarball lacks a file its package.json points at or when the install prints a peer-dependency, deprecated or engine warning
text_ref: REQ-release-dry-run-build-pack-install
origin:
  kind: agent
  recorded_at: '2026-12-18T16:09:23.780Z'
id: FACT-kibi-release-dry-run-clean-clone-packs-and-installs
type: fact
---
