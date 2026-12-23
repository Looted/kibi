# @getkibi/plugin-local-semantic

Optional offline, zero-API-key capability plugin for Kibi (`permissions: { network: false, metered: false, secrets: [] }`).

Provides four capabilities backed by a quantized `int8` static WordPiece backbone and 5 lightweight neural heads (`KLSM v3`) executed in pure TypeScript with zero native dependencies:

- `kibi.semantic-classifier.v1` — 5-lane + ambiguity classifier
- `kibi.vocabulary-alignment.v1` — dual-gate subject ranking (`rankSubjects`) and symmetric-difference claim comparison (`compareClaims`) with hard SI-quantity/operator conflict vetoes
- `kibi.property-alignment.v1` — property-key synonym alignment (`rankProperties`) with hard physical-dimension vetoes
- `kibi.ontology-pack.v1` — 78-schema predicate matcher with role-aware typed slot binding and 100% closed-vocabulary validity

## Activation

Install the package in your project and declare the capabilities you want in `package.json`:

```json
{
  "kibi": {
    "plugins": [
      {
        "package": "@getkibi/plugin-local-semantic",
        "capabilities": {
          "kibi.semantic-classifier.v1": { "mode": "replace" },
          "kibi.vocabulary-alignment.v1": { "mode": "augment" },
          "kibi.property-alignment.v1": { "mode": "augment" },
          "kibi.ontology-pack.v1": { "mode": "augment" }
        }
      }
    ]
  }
}
```
