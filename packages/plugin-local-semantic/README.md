# @getkibi/plugin-local-semantic

Optional offline, zero-API-key capability plugin for Kibi (`permissions: { network: false, metered: false, secrets: [] }`).

Provides four capabilities backed by a quantized `int8` static WordPiece backbone and 5 lightweight neural heads (`KLSM v7.1`) executed in pure TypeScript with zero native dependencies:

- `kibi.semantic-classifier.v1` — 5-lane + ambiguity classifier
- `kibi.vocabulary-alignment.v1` — dual-gate subject ranking (`rankSubjects`) and symmetric-difference claim comparison (`compareClaims`) with hard SI-quantity/operator conflict vetoes
- `kibi.property-alignment.v1` — property-key synonym alignment (`rankProperties`) with hard physical-dimension vetoes
- `kibi.ontology-pack.v1` — 78-schema predicate matcher with role-aware typed slot binding and 100% closed-vocabulary validity

## Activation

Kibi does not offer this plugin during bootstrap or in upgrade notices; you install it by hand. Install the package in your project and declare the capabilities in `package.json`, all in `shadow` mode:

```json
{
  "kibi": {
    "plugins": [
      {
        "package": "@getkibi/plugin-local-semantic",
        "capabilities": {
          "kibi.semantic-classifier.v1": { "mode": "shadow" },
          "kibi.vocabulary-alignment.v1": { "mode": "shadow" },
          "kibi.property-alignment.v1": { "mode": "shadow" },
          "kibi.ontology-pack.v1": { "mode": "shadow" }
        }
      }
    ]
  }
}
```

The bundled weights have not passed the real-repo gates in [docs/ml-model-iteration.md](https://github.com/Looted/kibi/blob/develop/docs/ml-model-iteration.md), so run every capability in `shadow` mode. The model's answers are then not applied: `kb_semantic_advisor` and `kb_compile_intent` only report the classifier's and ontology pack's answers beside the built-in ones, and `kb_plan_bootstrap` does not use the model. Switch to `augment` or `replace` only after a bundle passes the gates.

## Shadow log (opt-in, for evaluating the model)

Off by default. Set `KIBI_SHADOW_LOG=1` in the process environment or in `~/.config/kibi/env` to record each shadow answer next to the built-in's answer; a project `.env.kibi` cannot turn it on. While it is on, `.kb/briefs/shadow/answers.jsonl` in your project gets one JSON line per answer. The file holds your requirement text. It stays on your machine, is ignored by Git and is never sent anywhere. At 5 MiB it is renamed to `answers.jsonl.1`, replacing the previous one.

Each line has `at`, `operation`, `capability`, `pluginId`, `pluginVersion`, `model`, `itemId`, `input` (what the model saw), `builtin`, `shadow`, `confidence` (the model's) and `agree`. `builtin` and `agree` are `null` when the built-in gave no answer. To list the disagreements:

```bash
jq -c 'select(.agree == false) | {capability, builtin, shadow, confidence, input}' .kb/briefs/shadow/answers.jsonl
```
