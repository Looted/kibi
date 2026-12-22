# @getkibi/plugin-onboarding

Optional offline zero-API-key neural onboarding harvester (`KLOM v1`, ~2.6 MB `int8` bundle) for `kb_plan_bootstrap`.

## Capabilities

Implements `kibi.onboarding-harvester.v1` with `permissions: { network: false, metered: false, secrets: [] }`:

- **Non-modal Markdown harvesting:** classifies repository Markdown lines without explicit `must`/`shall`/`should` modals (with or without section headings) into `normative_intent`, `rationale`, `observation`, `open_question`, or `ignore`.
- **Symbol role & undocumented code-invariant surfacing:** classifies exported declarations into `behavioral`, `type_only`, `wiring`, or `config_invariant`, surfacing unmatched non-credential policy constants as cited `bootstrap:code-invariant` observation facts for human confirmation (without copying source literals).
- **Cross-modal traceability hints:** matches exported symbols and test blocks (`describe`/`it`/`test`/`def test_`/`func Test`/`#[test]`) to planned requirements (`suggested_implements` and `suggested_test`).

## Configuration

```json
{
  "kibi": {
    "plugins": [
      {
        "package": "@getkibi/plugin-onboarding",
        "capabilities": {
          "kibi.onboarding-harvester.v1": { "mode": "replace" }
        }
      }
    ]
  }
}
```
