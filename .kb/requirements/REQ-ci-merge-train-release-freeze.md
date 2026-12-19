---
title: The merge train keeps feature pull requests off the train during a release freeze
status: open
priority: should
required_evidence: tested
tags:
  - ci
  - proof
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T15:28:26.484Z'
semantic_text: The merge train boards no pull request that is not release work, a release pull request or a receipt refresh from the lead time before an announced release freeze until the freeze ends.
rationale: Five pull requests that boarded in the seven hours before a release freeze brought 14 of the 43 defects a pre-release bug hunt found, and none had been reviewed. A freeze kept by hand, by taking labels off pull requests, did not hold, so the train reads the announced window from the base branch and keeps feature work off until the release is done. Release fixes, the release pull request and receipt refreshes still have to land, and a freeze file it cannot read holds feature work rather than lifting the freeze.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f3f7637fec29835f352f3574710f6a8a31efd09d9481d4e176f414b26e01ab19
semantic_inventory:
  - claim_key: CLAIM-89C1F14735CD4D22
    claim_text: The merge train boards no pull request that is not release work, a release pull request or a receipt refresh from the lead time before an announced release freeze until the freeze ends
    role: normative
    status: modeled
    span:
      start: 0
      end: 184
logic_claims:
  - CLAIM-89C1F14735CD4D22
id: REQ-ci-merge-train-release-freeze
type: req
---
The merge train boards no pull request that is not release work, a release pull request or a receipt refresh from the lead time before an announced release freeze until the freeze ends.

## Context

Five pull requests that boarded in the seven hours before a release freeze brought 14 of the 43 defects a pre-release bug hunt found, and none had been reviewed. A freeze kept by hand, by taking labels off pull requests, did not hold, so the train reads the announced window from the base branch and keeps feature work off until the release is done. Release fixes, the release pull request and receipt refreshes still have to land, and a freeze file it cannot read holds feature work rather than lifting the freeze.
