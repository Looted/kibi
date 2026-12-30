---
title: Bootstrap planning must not offer @getkibi/plugin-local-semantic until a bundle passes the…
status: open
firmness: firm
origin:
  kind: human
  ref: Stop offering it for now
  recorded_at: '2026-12-29T20:35:54.265Z'
rationale: A model in shadow mode with the log off changes nothing for users, so offering it advertises a download with no benefit; it should be offered again only once a bundle is good enough to be switched on. Almost every repository has a README and a changelog, so counting them offered the plugin where there was no prose to enrich. Hand grading of a benchmark round found most of the model's picks wrong with near-certain confidence, and in replace or augment mode those picks override the built-in; in shadow mode the model's answers are not applied.
semantic_text: Bootstrap planning must not offer @getkibi/plugin-local-semantic until a bundle passes the real-repo evaluation gates in docs/ml-model-iteration.md and is approved to run outside shadow mode, and when installed by hand its capabilities must run in shadow mode.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8c22748029a22604378c5a691f4a38a1d0150ecfb04b7f14386b107d1d23cd0b
semantic_inventory:
  - claim_key: CLAIM-320A27C8B870DB96
    claim_text: Bootstrap planning must not offer @getkibi/plugin-local-semantic until a bundle passes the real-repo evaluation gates in docs/ml-model-iteration.md and is approved to run outside shadow mode, and when installed by hand its capabilities must run in shadow mode
    role: normative
    status: modeled
    span:
      start: 0
      end: 259
    subjects:
      - kibi.bootstrap.plugin_offer
logic_claims:
  - CLAIM-320A27C8B870DB96
id: REQ-bootstrap-planning-not-offer-getkibi-plugin
type: req
---
Bootstrap planning must not offer @getkibi/plugin-local-semantic until a bundle passes the real-repo evaluation gates in docs/ml-model-iteration.md and is approved to run outside shadow mode, and when installed by hand its capabilities must run in shadow mode.

## Context

A model in shadow mode with the log off changes nothing for users, so offering it advertises a download with no benefit; it should be offered again only once a bundle is good enough to be switched on. Almost every repository has a README and a changelog, so counting them offered the plugin where there was no prose to enrich. Hand grading of a benchmark round found most of the model's picks wrong with near-certain confidence, and in replace or augment mode those picks override the built-in; in shadow mode the model's answers are not applied.

## Source

> Stop offering it for now

## Why this changed

A model in shadow mode with the log off changes nothing for users, so offering it advertises a download with no benefit; it should be offered again only once a bundle is good enough to be switched on. Almost every repository has a README and a changelog, so counting them offered the plugin where there was no prose to enrich. Hand grading of a benchmark round found most of the model's picks wrong with near-certain confidence, and in replace or augment mode those picks override the built-in; in shadow mode the model's answers are not applied.
