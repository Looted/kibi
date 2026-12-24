import { describe, expect, it } from "bun:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  type ClaimComparisonPair,
  type CompareClaimsInput,
  type HarvestOnboardingInput,
  KIBI_PLUGIN_API_VERSION,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
  ONTOLOGY_PACK_CAPABILITY_ID,
  type OnboardingSymbolInput,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  SEMANTIC_CLASSIFIER_CAPABILITY_ID,
  VOCABULARY_ALIGNMENT_CAPABILITY_ID,
  defineKibiPlugin,
  validateKibiPlugin,
} from "@getkibi/plugin-sdk";
import { createLocalSemanticPlugin } from "../../../../plugin-local-semantic/src/index.js";
import { createOnboardingPlugin } from "../../../../plugin-onboarding/src/index.js";

import {
  asImportedRule,
  strictPlan,
} from "../../../src/operations/bootstrap/candidate-helpers.js";
import {
  enrichBootstrapWithOfflineSemantics,
  hasActiveOfflineBootstrapPlugins,
  looksLikeCredentialText,
} from "../../../src/operations/bootstrap/semantic-enrichment.js";
import type {
  BootstrapEvidence,
  Candidate,
  SourceOnlySignal,
} from "../../../src/operations/bootstrap/types.js";
import type { LoadedPlugin } from "../../../src/plugins/load-plugin.js";
import { createCapabilityRegistry } from "../../../src/plugins/registry.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import {
  type SemanticClaim,
  buildStrictWriteSet,
} from "../../../src/utils/strict-modeling.js";

const repoRoot = path.resolve(
  fileURLToPath(new URL("../../../../../", import.meta.url)),
);
const localSemanticDir = path.join(
  repoRoot,
  "packages",
  "plugin-local-semantic",
);
const onboardingDir = path.join(repoRoot, "packages", "plugin-onboarding");

function makeStrictCandidate(
  id: string,
  statement: string,
  claim: SemanticClaim,
  extra?: { rationale?: string; body?: string },
): Candidate {
  const ws = buildStrictWriteSet({ claim, statement });
  if (!ws.isStrict) throw new Error("Expected strict write set");
  const applyPlan = strictPlan(ws).map((step) => {
    if (step.type !== "req") return step;
    let next: Readonly<Record<string, unknown>> = claim.provenance
      ? asImportedRule(step, claim.provenance)
      : step;
    if (extra?.rationale) {
      next = {
        ...next,
        properties: {
          ...(next.properties as Record<string, unknown>),
          rationale: extra.rationale,
        },
      };
    }
    if (extra?.body) {
      next = { ...next, document: { body: extra.body } };
    }
    return next;
  });
  return {
    candidateId: id,
    entityType: "req",
    title: statement,
    sourceKind: "generic_markdown",
    sourcePath: claim.provenance ?? "docs/spec.md",
    confidence: claim.confidence,
    confidenceBand: "high",
    evidence: [`normative_statement:${claim.provenance ?? "docs/spec.md#L1"}`],
    relationships: ws.relationships.map(({ type, from, to }) => ({
      type,
      from,
      to,
    })),
    applyPlan,
  };
}

describe("enrichBootstrapWithOfflineSemantics", () => {
  it("returns inputs unchanged when ensurePlugins is absent, throws, or has only networked external providers", async () => {
    const baseInput = {
      builtCandidates: [],
      claimedCandidates: [],
      builtSignals: [
        {
          kind: "req" as const,
          title: "Author requirement: X",
          sourcePath: "docs/a.md",
          confidence: 0.8,
          evidence: ["e1"],
        },
      ],
      claimedSignals: [],
      existingRequirements: [],
    };

    const noPlugins = await enrichBootstrapWithOfflineSemantics(
      { workspaceRoot: "/ws" } as OperationContext,
      baseInput,
    );
    expect(noPlugins.builtSignals).toBe(baseInput.builtSignals);

    const throwing = await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => {
          throw new Error("boom");
        },
      } as unknown as OperationContext,
      baseInput,
    );
    expect(throwing.builtSignals).toBe(baseInput.builtSignals);

    // Networked plugin (permissions.network = true) is strictly excluded on kb_plan_bootstrap
    let netCalled = false;
    const netPlugin = validateKibiPlugin(
      defineKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "fake-networked-jev",
        version: "1.0.0",
        permissions: {
          network: true,
          metered: true,
          secrets: ["TYPESAFE_API_KEY"],
        },
        capabilities: {
          semanticClassifier: {
            id: "fake-networked-jev.classifier",
            classify: () => {
              netCalled = true;
              return { decisions: [] };
            },
          },
        },
      }),
    );
    const netRegistry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-jev",
            capabilities: {
              [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async () =>
        ({
          packageName: "@getkibi/plugin-jev",
          plugin: netPlugin,
        }) as unknown as LoadedPlugin,
    });

    const netResult = await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => netRegistry,
      } as unknown as OperationContext,
      baseInput,
    );
    expect(netCalled).toBe(false);
    expect(netResult.builtSignals).toBe(baseInput.builtSignals);

    // Offline providers bound only in shadow mode never change canonical results
    const shadowRegistry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-local-semantic",
            capabilities: {
              [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "shadow" },
              [VOCABULARY_ALIGNMENT_CAPABILITY_ID]: { mode: "shadow" },
              [PROPERTY_ALIGNMENT_CAPABILITY_ID]: { mode: "shadow" },
              [ONTOLOGY_PACK_CAPABILITY_ID]: { mode: "shadow" },
            },
          },
          {
            package: "@getkibi/plugin-onboarding",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "shadow" },
            },
          },
        ],
      },
      loadPlugin: async (_root, packageName) =>
        ({
          packageName,
          plugin:
            packageName === "@getkibi/plugin-local-semantic"
              ? validateKibiPlugin(
                  createLocalSemanticPlugin(localSemanticDir, "0.1.0"),
                )
              : validateKibiPlugin(
                  createOnboardingPlugin(onboardingDir, "0.1.0"),
                ),
        }) as unknown as LoadedPlugin,
    });
    const shadowCtx = {
      workspaceRoot: "/ws",
      ensurePlugins: async () => shadowRegistry,
    } as unknown as OperationContext;
    expect(await hasActiveOfflineBootstrapPlugins(shadowCtx)).toBe(false);
    const shadowResult = await enrichBootstrapWithOfflineSemantics(shadowCtx, {
      ...baseInput,
      includeGenericMarkdown: true,
      evidence: [
        {
          provider: "generic_repo_docs",
          kind: "generic_markdown",
          label: "docs/todo.md",
          relativePath: "docs/todo.md",
          content:
            "# Webhooks\n\nTODO: should webhook retries back off exponentially?\n",
          data: {},
        },
      ],
    });
    expect(shadowResult.builtSignals).toBe(baseInput.builtSignals);
    expect(shadowResult.builtCandidates).toBe(baseInput.builtCandidates);
    expect(shadowResult.diagnostics).toEqual([]);
  });

  it("enriches bootstrap plans end-to-end using real @getkibi/plugin-local-semantic (KLSM v3) and @getkibi/plugin-onboarding (KLOM v1)", async () => {
    const klsmPlugin = validateKibiPlugin(
      createLocalSemanticPlugin(localSemanticDir, "0.1.0"),
    );
    const klomPlugin = validateKibiPlugin(
      createOnboardingPlugin(onboardingDir, "0.1.0"),
    );

    const registry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-local-semantic",
            capabilities: {
              [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "replace" },
              [VOCABULARY_ALIGNMENT_CAPABILITY_ID]: { mode: "augment" },
              [PROPERTY_ALIGNMENT_CAPABILITY_ID]: { mode: "augment" },
              [ONTOLOGY_PACK_CAPABILITY_ID]: { mode: "augment" },
            },
          },
          {
            package: "@getkibi/plugin-onboarding",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async (_root, packageName) =>
        ({
          packageName,
          plugin:
            packageName === "@getkibi/plugin-local-semantic"
              ? klsmPlugin
              : klomPlugin,
        }) as unknown as LoadedPlugin,
    });

    const cand1 = makeStrictCandidate(
      "norm:req-webhook-window",
      "Inbound signed webhook timestamps must fall within a 5 minute replay window.",
      {
        source: "bootstrap:generic:docs/webhooks.md",
        subjectKey: "webhook_dispatcher.signature_tolerance",
        propertyKey: "replay_window_seconds",
        operator: "lte",
        value: 300,
        confidence: 0.9,
        provenance: "docs/webhooks.md#L4",
      },
      { rationale: "Prevents replay attacks.", body: "Body 1" },
    );

    // Synonymous property + subject candidate to test convergence & paraphrase restatement
    const cand2 = makeStrictCandidate(
      "norm:req-webhook-window-syn",
      "Signed webhook delivery timestamps must stay within a 300 second tolerance window.",
      {
        source: "bootstrap:generic:docs/security.md",
        subjectKey: "webhook_dispatcher.signature_tolerance",
        propertyKey: "timestamp_tolerance_sec",
        operator: "lte",
        value: 300,
        confidence: 0.88,
        provenance: "docs/security.md#L9",
      },
    );

    const evidence: BootstrapEvidence[] = [
      {
        provider: "generic_repo_docs",
        kind: "generic_markdown",
        label: "docs/webhooks.md",
        relativePath: "docs/webhooks.md",
        content: [
          "# Security & Limits",
          "",
          "```bash",
          "npm install && echo fenced ignored",
          "```",
          "<!-- BEGIN kibi-managed -->",
          "Managed section ignored.",
          "<!-- END kibi-managed -->",
          "Inbound signed webhook timestamps must fall within a 5 minute replay window.",
          "Outbound webhook signatures expire after 300 seconds and return HTTP 401.",
          "## Notes",
          "Currently legacy internal healthhooks bypass signature verification in staging.",
          "## Open Questions",
          "TODO: decide whether replay tolerance should be configurable per enterprise tenant?",
        ].join("\n"),
        data: {},
      },
      {
        provider: "source_symbols",
        kind: "source_symbols",
        label: "src/webhooks/policy.ts",
        relativePath: "src/webhooks/policy.ts",
        content: [
          "// webhook policy",
          "export function verifyWebhookTimestampWindow(ts: number)",
          "export interface WebhookVerifyOptions { readonly windowSec: number; }",
          "export const MAX_BILLING_INVOICE_RETRIES = 5;",
        ].join("\n"),
        data: {},
      },
      {
        provider: "source_symbols",
        kind: "source_symbols",
        label: "src/worker.py",
        relativePath: "src/worker.py",
        content: [
          "MAX_QUEUE_BATCH_LIMIT = 250",
          "def prune_expired_jobs(now_sec):",
          "    pass",
        ].join("\n"),
        data: {},
      },
      {
        provider: "source_symbols",
        kind: "source_symbols",
        label: "src/guard.rs",
        relativePath: "src/guard.rs",
        content: "pub fn enforce_quota_limit(n: usize) -> bool { n <= 10 }",
        data: {},
      },
      {
        provider: "source_symbols",
        kind: "source_symbols",
        label: "pkg/auth/verify.go",
        relativePath: "pkg/auth/verify.go",
        content: "func VerifyBearerToken(tok string) error { return nil }",
        data: {},
      },
      {
        provider: "test_topology",
        kind: "test_topology",
        label: "tests/webhook_dispatcher.test.ts",
        relativePath: "tests/webhook_dispatcher.test.ts",
        content: [
          'describe("webhook HMAC replay protection", () => {',
          '  it("rejects replayed webhook payloads older than 5 minutes", () => {});',
          "});",
        ].join("\n"),
        data: {},
      },
      {
        provider: "test_topology",
        kind: "test_topology",
        label: "tests/test_worker.py",
        relativePath: "tests/test_worker.py",
        content: "def test_prune_expired_jobs():\n    pass\n",
        data: {},
      },
      {
        provider: "test_topology",
        kind: "test_topology",
        label: "tests/guard_test.rs",
        relativePath: "tests/guard_test.rs",
        content: "#[test]\nfn enforces_quota_ceiling() {}\n",
        data: {},
      },
      {
        provider: "test_topology",
        kind: "test_topology",
        label: "pkg/auth/verify_test.go",
        relativePath: "pkg/auth/verify_test.go",
        content: "func TestVerifyBearerToken(t *testing.T) {}\n",
        data: {},
      },
    ];

    const builtSignals: SourceOnlySignal[] = [
      {
        kind: "req",
        title:
          "Author requirement: After 30 days, audit_log must be archived by retention_worker.",
        claimStatement:
          "After 30 days, audit_log must be archived by retention_worker.",
        sourcePath: "docs/retention.md#L12",
        confidence: 0.82,
        evidence: ["normative_statement:docs/retention.md#L12"],
      },
    ];

    const enriched = await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => registry,
      } as unknown as OperationContext,
      {
        builtCandidates: [cand1, cand2],
        claimedCandidates: [],
        builtSignals,
        claimedSignals: [],
        existingRequirements: [
          {
            id: "REQ-webhook-replay-window",
            title: "Webhook replay tolerance",
            semanticText:
              "Inbound signed webhook timestamps must stay within a 5 minute replay window.",
            modeled: true,
          },
        ],
        evidence,
        includeGenericMarkdown: true,
      },
    );

    // 1. Paraphrase near-restatement detected by KLSM compareClaims
    expect(
      enriched.builtCandidates[0]?.evidence.some((e) =>
        e.startsWith("possible_restatement:REQ-webhook-replay-window"),
      ),
    ).toBe(true);

    // 2. KLOM cross-modal symbol & test linking attached to webhook requirement candidate
    const webhookEvidence = [
      ...(enriched.builtCandidates[0]?.evidence ?? []),
      ...(enriched.builtCandidates[1]?.evidence ?? []),
    ];
    expect(webhookEvidence).toContain(
      "suggested_implements:src/webhooks/policy.ts::verifyWebhookTimestampWindow",
    );
    expect(webhookEvidence).toContain(
      "suggested_test:tests/webhook_dispatcher.test.ts#L2",
    );

    // 3. KLOM harvested non-modal open_question, observation, and undocumented code invariants as cited observation facts
    const factCandidates = enriched.builtCandidates.filter(
      (c) => c.entityType === "fact",
    );
    expect(
      factCandidates.some((c) =>
        c.evidence.some((e) => e.startsWith("harvested_doc_open_question:")),
      ),
    ).toBe(true);
    expect(
      factCandidates.some((c) =>
        c.evidence.some((e) => e.startsWith("harvested_doc_observation:")),
      ),
    ).toBe(true);
    expect(
      factCandidates.some(
        (c) =>
          c.evidence.includes(
            "harvested_code_invariant:src/billing/limits.ts::MAX_BILLING_INVOICE_RETRIES",
          ) ||
          c.evidence.includes(
            "harvested_code_invariant:src/webhooks/policy.ts::MAX_BILLING_INVOICE_RETRIES",
          ),
      ),
    ).toBe(true);

    // 4. KLOM harvested non-modal normative_intent as a req SourceOnlySignal AND KLSM attached semantic_lane + suggested_schema!
    expect(
      enriched.builtSignals.some((s) =>
        s.evidence.some((e) => e.startsWith("harvested_doc_intent:")),
      ),
    ).toBe(true);
    expect(
      enriched.builtSignals[0]?.evidence.some((e) =>
        e.startsWith("semantic_lane:"),
      ),
    ).toBe(true);
  });

  it("converges strict candidate subjects and properties across polarity, boolean, number, set, and string claim shapes", async () => {
    const fakePlugin = validateKibiPlugin(
      defineKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "offline-align-stub",
        version: "1.0.0",
        permissions: { network: false, metered: false, secrets: [] },
        capabilities: {
          vocabularyAlignment: {
            id: "offline-align-stub.vocab",
            rankSubjects: (inp) => ({
              decisions: inp.clauses.map((cl) => ({
                claimKey: cl.claimKey,
                choice: cl.candidates[0]?.subjectKey ?? "new_subject",
                confidence: 0.91,
              })),
            }),
            compareClaims: (inp) => ({
              judgments: inp.pairs.map((p) => ({
                pairKey: p.pairKey,
                sameObligation: false,
                confidence: 0,
              })),
            }),
          },
          propertyAlignment: {
            id: "offline-align-stub.prop",
            rankProperties: (inp) => ({
              decisions: inp.clauses.map((cl) => ({
                claimKey: cl.claimKey,
                choice: cl.candidates[0]?.propertyKey ?? "new_property",
                confidence: 0.89,
              })),
            }),
          },
        },
      }),
    );

    const registry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "offline-align-stub",
            capabilities: {
              [VOCABULARY_ALIGNMENT_CAPABILITY_ID]: { mode: "replace" },
              [PROPERTY_ALIGNMENT_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async () =>
        ({
          packageName: "offline-align-stub",
          plugin: fakePlugin,
        }) as unknown as LoadedPlugin,
    });

    const base = makeStrictCandidate(
      "c-base",
      "Auth tokens must expire after 60 seconds.",
      {
        source: "bootstrap",
        subjectKey: "auth.session",
        propertyKey: "ttl",
        operator: "eq",
        value: 60.5,
        confidence: 0.9,
        provenance: "docs/auth.md#L1",
      },
    );
    const boolCand = makeStrictCandidate(
      "c-bool",
      "Session cookies must enforce secure transport.",
      {
        source: "bootstrap",
        subjectKey: "auth.cookies",
        propertyKey: "secure_flag",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/auth.md#L5",
      },
      { rationale: "TLS only", body: "Custom body" },
    );
    const rawPolCand = makeStrictCandidate(
      "c-pol",
      "Plaintext tokens must be prohibited.",
      {
        source: "bootstrap",
        subjectKey: "auth.tokens",
        propertyKey: "plaintext",
        operator: "polarity",
        value: "forbid",
        confidence: 0.9,
      },
    );
    const polCand: Candidate = {
      ...rawPolCand,
      applyPlan: rawPolCand.applyPlan.map((step) =>
        step.type === "req"
          ? {
              ...step,
              properties: {
                ...(step.properties as Record<string, unknown>),
                text_ref: undefined,
              },
            }
          : step,
      ),
    };
    const setCand = makeStrictCandidate(
      "c-set",
      "Allowed roles must equal admin or editor.",
      {
        source: "bootstrap",
        subjectKey: "auth.roles",
        propertyKey: "allowed_set",
        operator: "includes",
        value: ["admin", "editor"],
        confidence: 0.9,
      },
    );
    const strCand = makeStrictCandidate(
      "c-str",
      "Hash algorithm must equal sha256.",
      {
        source: "bootstrap",
        subjectKey: "auth.hash",
        propertyKey: "algo",
        operator: "eq",
        value: "sha256",
        confidence: 0.9,
      },
    );
    const compatibleTtlCand = makeStrictCandidate(
      "c-ttl-compat",
      "Bearer session tokens must have lifetime at most 120 seconds.",
      {
        source: "bootstrap",
        subjectKey: "auth.bearer_session",
        propertyKey: "lifetime",
        operator: "lte",
        value: 120.5,
        confidence: 0.9,
        provenance: "docs/auth.md#L12",
      },
    );
    const conflictingTtlCand = makeStrictCandidate(
      "c-ttl-conflict",
      "Financial invoices must expire after 365 seconds.",
      {
        source: "bootstrap",
        subjectKey: "billing.invoices",
        propertyKey: "ttl",
        operator: "eq",
        value: 365.5,
        confidence: 0.9,
        provenance: "docs/billing.md#L4",
      },
    );
    const dbBase = makeStrictCandidate(
      "c-db-base",
      "Database connections must be pooled.",
      {
        source: "bootstrap",
        subjectKey: "pool.database_connections",
        propertyKey: "pooled",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/db.md#L1",
      },
    );
    const dbAbbrev = makeStrictCandidate(
      "c-db-abbrev",
      "DB connections must time out after 30 seconds.",
      {
        source: "bootstrap",
        subjectKey: "pool.db_connections",
        propertyKey: "timeout",
        operator: "eq",
        value: 30,
        confidence: 0.9,
      },
      { rationale: "Pool timeout policy", body: "Custom db timeout body" },
    );
    const dbTypeConflictAbbrev = makeStrictCandidate(
      "c-db-type-conflict",
      "DB connections must have pooled count 2.",
      {
        source: "bootstrap",
        subjectKey: "pool.db_connections",
        propertyKey: "pooled",
        operator: "eq",
        value: 2,
        confidence: 0.9,
      },
    );
    const polConflictBase = makeStrictCandidate(
      "c-pol-conflict-base",
      "Authentication tokens must prohibit plaintext storage.",
      {
        source: "bootstrap",
        subjectKey: "tokens.authentication_tokens",
        propertyKey: "plaintext",
        operator: "polarity",
        value: "forbid",
        confidence: 0.9,
      },
    );
    const polConflictAbbrev = makeStrictCandidate(
      "c-pol-conflict-abbrev",
      "Auth tokens must allow plaintext storage.",
      {
        source: "bootstrap",
        subjectKey: "tokens.auth_tokens",
        propertyKey: "plaintext",
        operator: "polarity",
        value: "require",
        confidence: 0.9,
      },
    );
    const longNonAbbrev = makeStrictCandidate(
      "c-db-long-nonabbrev",
      "Distributed broker connections must use TLS.",
      {
        source: "bootstrap",
        subjectKey: "pool.distributed_connections",
        propertyKey: "tls",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/db.md#L3",
      },
    );
    const exactSubjSameProp = makeStrictCandidate(
      "c-exact-subj-prop",
      "Database connections must remain pooled.",
      {
        source: "bootstrap",
        subjectKey: "pool.database_connections",
        propertyKey: "pooled",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/db.md#L4",
      },
    );
    const cfgBase = makeStrictCandidate(
      "c-cfg-base",
      "Config settings must be immutable.",
      {
        source: "bootstrap",
        subjectKey: "pool.config_settings",
        propertyKey: "immutable",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/db.md#L5",
      },
    );
    const rawCfgSubseqAbbrev = makeStrictCandidate(
      "c-cfg-abbrev",
      "Cfg settings must be validated.",
      {
        source: "bootstrap",
        subjectKey: "pool.cfg_settings",
        propertyKey: "validated",
        operator: "bool",
        value: true,
        confidence: 0.9,
      },
    );
    const cfgSubseqAbbrev: Candidate = {
      ...rawCfgSubseqAbbrev,
      applyPlan: rawCfgSubseqAbbrev.applyPlan.map((step) =>
        step.type === "req"
          ? {
              ...step,
              properties: {
                ...(step.properties as Record<string, unknown>),
                text_ref: undefined,
              },
            }
          : step,
      ),
    };
    const cfgNonMatchSubseq = makeStrictCandidate(
      "c-cfz-nonmatch",
      "Cfz settings must be isolated.",
      {
        source: "bootstrap",
        subjectKey: "pool.cfz_settings",
        propertyKey: "isolated",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/db.md#L7",
      },
    );
    const disambigBase = makeStrictCandidate(
      "c-disambig-base",
      "MFA login flow must log attempts.",
      {
        source: "bootstrap",
        subjectKey: "mfa.login_flow",
        propertyKey: "logged",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/mfa.md#L1",
      },
    );
    const disambigChild = makeStrictCandidate(
      "c-disambig-child",
      "Scoped MFA login flow must require TOTP.",
      {
        source: "bootstrap",
        subjectKey: "mfa.login_flow.totp",
        propertyKey: "required",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/mfa.md#L2",
      },
    );
    const tempCookieSibling = makeStrictCandidate(
      "c-temp-cookie",
      "Temporary session cookies must expire after 7 days.",
      {
        source: "bootstrap",
        subjectKey: "cookies.temporary_session_cookies",
        propertyKey: "retention_days",
        operator: "eq",
        value: 7,
        confidence: 0.9,
        provenance: "docs/cookies.md#L1",
      },
    );
    const permCookieSibling = makeStrictCandidate(
      "c-perm-cookie",
      "Permanent session cookies must expire after 30 days.",
      {
        source: "bootstrap",
        subjectKey: "cookies.permanent_session_cookies",
        propertyKey: "retention_days",
        operator: "eq",
        value: 30,
        confidence: 0.9,
        provenance: "docs/cookies.md#L2",
      },
    );
    const genericCookieWithRivals = makeStrictCandidate(
      "c-generic-cookie-rival",
      "Session cookies must use HTTPS.",
      {
        source: "bootstrap",
        subjectKey: "cookies.session_cookies",
        propertyKey: "https_only",
        operator: "bool",
        value: true,
        confidence: 0.9,
        provenance: "docs/cookies.md#L3",
      },
    );
    const dotlessCand: Candidate = {
      ...strCand,
      candidateId: "c-dotless-subj",
      applyPlan: strCand.applyPlan.map((step) =>
        step.type === "fact"
          ? {
              ...step,
              properties: {
                ...(step.properties as Record<string, unknown>),
                subject_key: "dotless_subject",
              },
            }
          : step,
      ),
    };
    const malformedKeyCand: Candidate = {
      ...strCand,
      candidateId: "c-malformed-key",
      evidence: ["possible_restatement:REQ-existing"],
      applyPlan: [
        { type: "req", id: "REQ-m1", properties: {} },
        { type: "fact", id: "FACT-s1", properties: { fact_kind: "subject" } },
        {
          type: "fact",
          id: "FACT-p1",
          properties: { fact_kind: "property_value" },
        },
      ],
    };
    const malformedValCand: Candidate = {
      ...strCand,
      candidateId: "c-malformed-val",
      applyPlan: [
        { type: "req", id: "REQ-m2", properties: {} },
        { type: "fact", id: "FACT-s2", properties: { fact_kind: "subject" } },
        {
          type: "fact",
          id: "FACT-p2",
          properties: {
            fact_kind: "property_value",
            subject_key: "auth.x",
            property_key: "p",
            operator: "eq",
          },
        },
      ],
    };

    const res = await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => registry,
      } as unknown as OperationContext,
      {
        builtCandidates: [
          base,
          compatibleTtlCand,
          conflictingTtlCand,
          disambigBase,
          disambigChild,
          dbBase,
          dbAbbrev,
          dbTypeConflictAbbrev,
          polConflictBase,
          polConflictAbbrev,
          longNonAbbrev,
          exactSubjSameProp,
          cfgBase,
          cfgSubseqAbbrev,
          cfgNonMatchSubseq,
          tempCookieSibling,
          permCookieSibling,
          genericCookieWithRivals,
          dotlessCand,
          boolCand,
          polCand,
          setCand,
          strCand,
          malformedKeyCand,
          malformedValCand,
        ],
        claimedCandidates: [],
        builtSignals: [],
        claimedSignals: [],
        existingRequirements: [
          { id: "REQ-existing", title: "Existing", semanticText: "Existing." },
        ],
      },
    );

    expect(
      res.diagnostics.some((d) => d.startsWith("offline-subject-aligned:")),
    ).toBe(true);
    expect(
      res.diagnostics.some((d) => d.startsWith("offline-property-aligned:")),
    ).toBe(true);
    const byId = new Map(
      res.builtCandidates.map((c) => [c.candidateId, c] as const),
    );
    expect(
      byId
        .get("c-ttl-compat")
        ?.evidence.some((e) =>
          e.startsWith(
            "offline_subject_aligned:auth.bearer_session->auth.session",
          ),
        ),
    ).toBe(true);
    expect(
      byId
        .get("c-ttl-conflict")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);
    expect(
      byId
        .get("c-disambig-child")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);
    expect(
      byId
        .get("c-db-abbrev")
        ?.evidence.some((e) =>
          e.startsWith(
            "offline_subject_aligned:pool.db_connections->pool.database_connections",
          ),
        ),
    ).toBe(true);
    expect(
      byId
        .get("c-db-type-conflict")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);
    expect(
      byId
        .get("c-pol-conflict-abbrev")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);
    expect(
      byId
        .get("c-db-long-nonabbrev")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);
    expect(
      byId
        .get("c-exact-subj-prop")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);
    expect(
      byId
        .get("c-cfg-abbrev")
        ?.evidence.some((e) =>
          e.startsWith(
            "offline_subject_aligned:pool.cfg_settings->pool.config_settings",
          ),
        ),
    ).toBe(true);
    expect(
      byId
        .get("c-cfz-nonmatch")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);
    expect(
      byId
        .get("c-generic-cookie-rival")
        ?.evidence.some((e) => e.startsWith("offline_subject_aligned:")),
    ).toBe(false);

    // Also cover onboardingHarvester when generic markdown is disabled (only testBlocks present)
    const klomOnly = validateKibiPlugin(
      createOnboardingPlugin(onboardingDir, "0.1.0"),
    );
    const klomReg = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-onboarding",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async () =>
        ({
          packageName: "@getkibi/plugin-onboarding",
          plugin: klomOnly,
        }) as unknown as LoadedPlugin,
    });
    const alreadyExistingCand: Candidate = {
      ...base,
      candidateId: "md:.kb/requirements/REQ-existing-auth.md:REQ-existing-auth",
      title: "Auth tokens expire after 60 seconds",
      applyPlan: [
        {
          type: "req",
          id: "REQ-existing-auth",
          properties: { id: "REQ-existing-auth" },
        },
      ],
    };
    const testOnlyRes = await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => klomReg,
      } as unknown as OperationContext,
      {
        builtCandidates: [alreadyExistingCand, base],
        claimedCandidates: [],
        builtSignals: [],
        claimedSignals: [],
        existingRequirements: [
          {
            id: "REQ-existing-auth",
            title: "Auth tokens expire after 60 seconds",
            semanticText: "Auth tokens expire after 60 seconds.",
          },
        ],
        includeGenericMarkdown: false,
        evidence: [
          {
            provider: "test_topology",
            kind: "test_topology",
            label: "tests/auth.test.ts",
            relativePath: "tests/auth.test.ts",
            content: 'it("expires auth tokens after 60 seconds", () => {});\n',
            data: {},
          },
        ],
      },
    );
    expect(testOnlyRes.builtCandidates).toHaveLength(2);
    expect(
      testOnlyRes.builtCandidates[0]?.evidence.some((e) =>
        e.startsWith("suggested_test:"),
      ),
    ).toBe(false);
    expect(
      testOnlyRes.builtCandidates[1]?.evidence.some((e) =>
        e.startsWith("suggested_test:"),
      ),
    ).toBe(true);
  });

  it("keeps documentation lines that carry credentials out of the harvest", async () => {
    const seenSpans: string[] = [];
    const seenHeadings: Array<string | undefined> = [];
    const stubPlugin = validateKibiPlugin({
      apiVersion: "kibi.plugin.v1",
      id: "stub-onboarding-docs",
      version: "0.1.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        onboardingHarvester: {
          id: "stub-onboarding-docs.harvester",
          model: "klom-v1-int8",
          harvest(input: HarvestOnboardingInput) {
            for (const span of input.docSpans ?? []) {
              seenSpans.push(span.text);
              seenHeadings.push(span.heading);
            }
            return {
              docDecisions: (input.docSpans ?? []).map((span) => ({
                spanKey: span.spanKey,
                kind: "observation" as const,
                confidence: 0.9,
              })),
              symbolDecisions: [],
              testDecisions: [],
            };
          },
        },
      },
    });
    const registry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-onboarding",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async () =>
        ({
          packageName: "@getkibi/plugin-onboarding",
          plugin: stubPlugin,
        }) as unknown as LoadedPlugin,
    });
    const token = "ghp_8fK2mQ9xLr4Tz7Vb1Nc6Hd3Ws5Ja0Ye";
    const res = await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => registry,
      } as unknown as OperationContext,
      {
        builtCandidates: [],
        claimedCandidates: [],
        builtSignals: [],
        claimedSignals: [],
        existingRequirements: [],
        includeGenericMarkdown: true,
        evidence: [
          {
            provider: "generic_repo_docs",
            kind: "generic_markdown",
            label: "docs/setup.md",
            relativePath: "docs/setup.md",
            content: [
              "# Setup",
              "",
              `Use the deploy token ${token} for the staging pipeline.`,
              "The mirror lives at https://deploy:hunter2pass@mirror.example.com/repo.",
              "The production database currently uses the password Winter2024! for the app user.",
              "Currently the shared staging password is Tr0ub4dor&3, which everyone uses.",
              "The test API key sk_test_4eC39Hq works against the sandbox only.",
              "Nightly builds call example.com/T0AB12CD/B9xY7zQ3kLm2Pq8RsT4v after tagging.",
              "The archive bucket keeps files under ReleaseArchiveStorageFolder forever.",
              "Currently the staging admin password is letmein.",
              "Currently we set DB_PASS=Tr0ub4dor on the staging hosts.",
              "Release builds are published from the master branch nightly.",
              "Rotate the signing secret whenever a maintainer leaves the team.",
              "## Admin password Zx9vQ2wE",
              "",
              "Admin access is limited to the operations rota each week.",
              "",
            ].join("\n"),
            data: {},
          },
        ],
      },
    );
    expect(seenSpans).toEqual([
      "The archive bucket keeps files under ReleaseArchiveStorageFolder forever.",
      "Release builds are published from the master branch nightly.",
      "Rotate the signing secret whenever a maintainer leaves the team.",
      "Admin access is limited to the operations rota each week.",
    ]);
    expect(seenHeadings).toEqual(["Setup", "Setup", "Setup", undefined]);
    const plan = JSON.stringify(res);
    for (const secret of [
      token,
      "hunter2pass",
      "Winter2024!",
      "Tr0ub4dor&3",
      "sk_test_4eC39Hq",
      "Zx9vQ2wE",
      "letmein",
      "B9xY7zQ3kLm2Pq8RsT4v",
      "DB_PASS=",
    ]) {
      expect(plan).not.toContain(secret);
    }
  });

  it("screens credential words only where a value is written after them", async () => {
    const leaks = [
      "Currently the door passcode is 90210 for everyone.",
      "The service passcode was rotated to Zx9vQ2wE last week.",
      "Currently the voicemail PIN: 4821 is shared by the team.",
      "The alarm pin code is 773311 on every floor.",
      "Staging terminals accept PIN 4821 for the operator.",
      "Currently the staging box uses login = admin",
      "The router login is admin / hunter2 for now.",
      "The **login:** `admin/letmein` works on staging.",
      "Currently the kiosk login is operator7 everywhere.",
      "The mirror account uses pw: x for uploads.",
      "Currently the database_pw=swordfish on test hosts.",
      "Currently the old server pwd is swordfish there.",
      "The registry file holds _auth=dXNlcjpsZXRtZWlu",
      "Currently the proxy auth = deploy:letmein on staging.",
      "Send the header auth: Bearer abc123def456 to it.",
    ];
    const prose = [
      "Pin the version in package.json before publishing.",
      "Currently we pin 3 dependencies to exact versions.",
      "The login page redirects to /auth/callback afterwards.",
      "Login: the user enters their email address first.",
      "Currently the login is required on older browsers.",
      "Run pw commands from the Playwright CLI only.",
      "Auth: OAuth2 with the company identity provider.",
      "Currently auth is handled by the API gateway service.",
      "The GPIO pin = 13 drives the status light on boards.",
      "The mapping: 4821 rows are imported every night.",
    ];
    const seen: string[] = [];
    const stubPlugin = validateKibiPlugin({
      apiVersion: "kibi.plugin.v1",
      id: "stub-onboarding-screen",
      version: "0.1.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        onboardingHarvester: {
          id: "stub-onboarding-screen.harvester",
          model: "klom-v1-int8",
          harvest(input: HarvestOnboardingInput) {
            for (const span of input.docSpans ?? []) seen.push(span.text);
            return {
              docDecisions: [],
              symbolDecisions: [],
              testDecisions: [],
            };
          },
        },
      },
    });
    const registry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-onboarding",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async () =>
        ({
          packageName: "@getkibi/plugin-onboarding",
          plugin: stubPlugin,
        }) as unknown as LoadedPlugin,
    });
    await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => registry,
      } as unknown as OperationContext,
      {
        builtCandidates: [],
        claimedCandidates: [],
        builtSignals: [],
        claimedSignals: [],
        existingRequirements: [],
        includeGenericMarkdown: true,
        evidence: [
          {
            provider: "generic_repo_docs",
            kind: "generic_markdown",
            label: "docs/access.md",
            relativePath: "docs/access.md",
            content: [...leaks, ...prose].join("\n"),
            data: {},
          },
        ],
      },
    );
    const normalized = (line: string) =>
      seen.some((text) => line.includes(text.replace(/[.]$/, "")));
    expect(leaks.filter(normalized)).toEqual([]);
    expect(seen).toHaveLength(prose.length);
  });

  it("redacts source literals from code-invariant facts and skips credential-like constants", async () => {
    const stubPlugin = validateKibiPlugin({
      apiVersion: "kibi.plugin.v1",
      id: "stub-onboarding-harvester",
      version: "0.1.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        onboardingHarvester: {
          id: "stub-onboarding-harvester.harvester",
          model: "klom-v1-int8",
          harvest(input: HarvestOnboardingInput) {
            return {
              docDecisions: [],
              symbolDecisions: (input.symbols ?? []).map(
                (s: OnboardingSymbolInput) => ({
                  symbolKey: s.symbolKey,
                  role: "config_invariant",
                  matchedRequirementKey: "no_match",
                  confidence:
                    s.name === "STRIPE_SECRET_KEY"
                      ? 0.83
                      : s.name === "DATABASE_URL"
                        ? 0.73
                        : 0.85,
                }),
              ),
              testDecisions: [],
            };
          },
        },
      },
    });
    const registry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-onboarding",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async () =>
        ({
          packageName: "@getkibi/plugin-onboarding",
          plugin: stubPlugin,
        }) as unknown as LoadedPlugin,
    });

    const res = await enrichBootstrapWithOfflineSemantics(
      {
        workspaceRoot: "/ws",
        ensurePlugins: async () => registry,
      } as unknown as OperationContext,
      {
        builtCandidates: [],
        claimedCandidates: [],
        builtSignals: [],
        claimedSignals: [],
        existingRequirements: [],
        evidence: [
          {
            provider: "source_symbols",
            kind: "source_symbols",
            label: "src/config.ts",
            relativePath: "src/config.ts",
            content: [
              'export const STRIPE_SECRET_KEY = "sk_live_abc123def456";',
              'export const DATABASE_URL = "postgres://admin:hunter2@db:5432/app";',
              'export const VENDOR_PAYLOAD = "aB3dE9fG2hJ5kL8mN1pQ4rS7tU0vW6xY";',
              "export const MAX_BILLING_RETRIES = 5;",
              "export const ADMIN_PASS = process.env.ADMIN_PASS;",
              'export const REPEATED_PADDING = "aaaaaaaaaaaaaaaaaaaa";',
              "",
            ].join("\n"),
            data: {},
          },
        ],
      },
    );

    const serialized = JSON.stringify(res.builtCandidates);
    expect(serialized).not.toContain("sk_live_");
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("aB3dE9fG");
    expect(serialized).not.toContain("STRIPE_SECRET_KEY");
    expect(serialized).not.toContain("DATABASE_URL");
    expect(serialized).not.toContain("ADMIN_PASS");
    expect(serialized).not.toContain("VENDOR_PAYLOAD");
    expect(serialized).not.toContain("= 5");
    expect(serialized).not.toContain("aaaaaaaaaaaaaaaaaaaa");

    const safeCand = res.builtCandidates.find((c) =>
      c.evidence.includes(
        "harvested_code_invariant:src/config.ts::MAX_BILLING_RETRIES",
      ),
    );
    expect(safeCand).toBeDefined();
    expect(safeCand?.title).toBe(
      "Code invariant MAX_BILLING_RETRIES in src/config.ts",
    );
    const props = (
      safeCand?.applyPlan[0] as { properties?: Record<string, unknown> }
    )?.properties;
    expect(props?.text_ref).toBe("src/config.ts#L4");
    expect(res.builtCandidates).toHaveLength(2);
  });

  it("batches paraphrase comparisons and pre-filters large existing requirement lists, and reports active offline plugins", async () => {
    expect(
      await hasActiveOfflineBootstrapPlugins({
        workspaceRoot: "/ws",
      } as unknown as OperationContext),
    ).toBe(false);
    expect(
      await hasActiveOfflineBootstrapPlugins({
        workspaceRoot: "/ws",
        ensurePlugins: async () => {
          throw new Error("load failed");
        },
      } as unknown as OperationContext),
    ).toBe(false);
    const emptyRegistry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: { plugins: [] },
      loadPlugin: async () => {
        throw new Error("no plugins configured");
      },
    });
    expect(
      await hasActiveOfflineBootstrapPlugins({
        workspaceRoot: "/ws",
        ensurePlugins: async () => emptyRegistry,
      } as unknown as OperationContext),
    ).toBe(false);

    let compareCalls = 0;
    let lastPairCount = 0;
    const vocabStub = validateKibiPlugin({
      apiVersion: "kibi.plugin.v1",
      id: "stub-vocab-align",
      version: "0.1.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        vocabularyAlignment: {
          id: "stub-vocab-align.aligner",
          rankSubjects: () => ({ results: [] }),
          compareClaims(input: CompareClaimsInput) {
            compareCalls += 1;
            lastPairCount = input.pairs.length;
            return {
              judgments: input.pairs.map((p: ClaimComparisonPair) => ({
                pairKey: p.pairKey,
                sameObligation: p.sharedKey === "REQ-target",
                confidence: p.sharedKey === "REQ-target" ? 0.91 : 0.1,
              })),
            };
          },
        },
      },
    });
    const registry = createCapabilityRegistry({
      workspaceRoot: "/ws",
      projectConfig: {
        plugins: [
          {
            package: "@getkibi/plugin-local-semantic",
            capabilities: {
              [VOCABULARY_ALIGNMENT_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
      loadPlugin: async () =>
        ({
          packageName: "@getkibi/plugin-local-semantic",
          plugin: vocabStub,
        }) as unknown as LoadedPlugin,
    });

    const ctx = {
      workspaceRoot: "/ws",
      ensurePlugins: async () => registry,
    } as unknown as OperationContext;
    expect(await hasActiveOfflineBootstrapPlugins(ctx)).toBe(true);

    const existing = [
      ...Array.from({ length: 24 }, (_, i) => ({
        id: `REQ-noise-${i}`,
        title: `Unrelated billing retention rule ${i}`,
        semanticText: `Unrelated billing retention rule ${i}.`,
      })),
      {
        id: "REQ-target",
        title: "Webhook timestamps must stay within 5 minutes.",
        semanticText: "Webhook timestamps must stay within 5 minutes.",
      },
    ];
    const candA = makeStrictCandidate(
      "cand-a",
      "Webhook timestamps must stay within 300 seconds.",
      {
        source: "bootstrap",
        subjectKey: "webhooks.timestamps",
        propertyKey: "replay_window",
        operator: "lte",
        value: 300,
        confidence: 0.9,
        provenance: "docs/a.md#L1",
      },
    );
    const candB = makeStrictCandidate("cand-b", "Go.", {
      source: "bootstrap",
      subjectKey: "misc.empty",
      propertyKey: "enabled",
      operator: "bool",
      value: true,
      confidence: 0.9,
      provenance: "docs/b.md#L1",
    });

    const res = await enrichBootstrapWithOfflineSemantics(ctx, {
      builtCandidates: [candA, candB],
      claimedCandidates: [],
      builtSignals: [],
      claimedSignals: [],
      existingRequirements: existing,
    });

    expect(compareCalls).toBe(1);
    expect(lastPairCount).toBe(1);
    expect(res.builtCandidates[0]?.evidence).toContain(
      "possible_restatement:REQ-target",
    );
    expect(
      res.builtCandidates[1]?.evidence.some((e) =>
        e.startsWith("possible_restatement:"),
      ),
    ).toBe(false);
  });
});

describe("looksLikeCredentialText", () => {
  it.each([
    "Use the deploy token ghp_8fK2mQ9xLr4Tz7Vb1Nc6Hd3Ws5Ja0Ye for staging.",
    "The mirror lives at https://deploy:hunter2pass@mirror.example.com/repo.",
    "The production database uses the password Winter2024! for the app user.",
    "The shared staging password is Tr0ub4dor&3, which everyone uses.",
    "Use Tr0ub4dor&3 as the shared password.",
    "The test API key sk_test_4eC39Hq works against the sandbox only.",
    "Builds call example.com/T0AB12CD/B9xY7zQ3kLm2Pq8RsT4v after tagging.",
    "The staging admin password is letmein.",
    "We set DB_PASS=Tr0ub4dor on the staging hosts.",
    "Export PASS=letmein before the run.",
    "Keep SIGNING_KEY=abcdef out of logs.",
    "Set api_key=abcdef in the file.",
    "## Admin password Zx9vQ2wE",
    "The admin console password must be Zx9vQ2wE77.",
    "The deploy service shall use the password letmein99 for uploads.",
    "ADR decision: admin password = Hh7788zzKK",
    "The password for the admin account is hunter22.",
    "The admin password for staging: hunter22",
    "Admin credentials are admin / hunter2 on test.",
    "Admin credentials are admin:hunter2 on test.",
    "The secret key hunter22x is shared.",
    "Log in with pass hunter22 today.",
    "Set the token to abc123XYZ for tests.",
    "The API token is abcdefgh.",
    "The signing secret: correcthorse",
    "Rotate AKIAIOSFODNN7EXAMPLE before release.",
    "The webhook uses a1b2c3d4e5f6g7h8i9j0k1l2 as its value.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "symbol SYM-login-handler constrained_by adr ADR-session-token-storage",
    "adr ADR-session-token-storage-v2 supersedes adr ADR-session-token-storage",
    "# .kb/facts/FACT-LIMIT-3.md",
    "The packages (`@getkibi/swipl-linux-x64-gnu`, `@getkibi/swipl-darwin-arm64`) must be populated.",
    "The test file must be a `*.test.*` file, run with `bun test <file> -t <title>`.",
    "The server MUST support stdio. [discourse](https://swi-prolog.discourse.group/t/scaling/380)",
    "Session tokens must use SHA-256.",
    "An extractor key must export `symbolExtractorV2` from legacyInputFromV2Context.",
    "The tarball token is pinned as sha512-9aB3xY7zQ3kLm2Pq8RsT4vB9xY7zQ3kLm2Pq8RsT4v== and must match.",
    "The commit 3c46c2c6a1b2c3d4e5f60718293a4b5c6d7e8f90 must stay.",
    "Each token must follow v2.14.1 of the format in docs/token2.md.",
    "Credential constants (`*_KEY`, `user:pass@` URLs) must never leak.",
    "Arc pass: 18/18 versus 17/18 overall.",
    "Tokens per pass = median output tokens divided by the pass rate.",
    "printf '%s\\n' 'TYPESAFE_API_KEY=...' >> ~/.config/kibi/env",
    "export AINODE_API_KEY=<key for the endpoint>",
    "CI uses `https://x-access-token:…@github.com/owner/repo` as the remote.",
    "Audit invoices must be retained for 365 days.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText and requirement wording", () => {
  it.each([
    "The password must be tiger for the demo.",
    'The shared password must be "letmein".',
    "The SSH passphrase must be opensesame.",
    "The password for the staging DB must be `blue-elephant-42`.",
    "The admin account must use the password correcthorsebattery.",
    "The password, which must stay private, is OrangeJuice99.",
    "The default credentials should be admin/admin123.",
    "Users should log in with admin / hunter2.",
    "The webhook signing secret should be whsec_a8f7c6d5e4b3.",
    "The PIN must be 4821.",
    "The API token must be abcdefghij for the sandbox.",
    "The service must authenticate with Bearer 9f8e7d6c5b4a3210ffee.",
    "The aws secret access key should be wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY.",
    "## Admin login admin pa55word",
    "The password must be swordfish.",
    "The passcode must be swordfish.",
    "The API key shall be abcdefghijkl for tests.",
    "The client secret must be set to topsecretvalue.",
    "Set the root password to hunter2.",
    "Use letmein as the admin password.",
    "Use correcthorse as the password.",
    "The guest login is guest / welcome.",
    "The password is monkey.",
    'The secret should be "swordfish".',
    "Sign in with admin:swordfish1.",
    "Passphrase must be purple monkey dishwasher.",
    "Connect with passphrase opensesame.",
    "Send Authorization: Bearer 9f8e7d6c5b4a3210ffee with each call.",
    "The PIN shall be set to 4821.",
    "Mot de passe must be Soleil.",
    "The password must be 12345678.",
    "The password must be tiger!",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The signing key must be Ed25519.",
    "The cache key must be sha256 of the URL.",
    "The token must be base64url encoded.",
    "The key must be RSA4096 or larger.",
    "The encryption key must be AES256.",
    "Session tokens should be argon2id hashed.",
    "The token must be Base64Url.",
    "The secret key must be ed25519 keys.",
    "The partition key must be tenant42.",
    "The password must be rotated.",
    "The password must be private.",
    "The password must be at least 12 characters.",
    "The password must be hashed.",
    "The password must be stored in the vault.",
    "The password should be strong.",
    "The password must be unique per user.",
    "Passwords must be case sensitive.",
    "The password must be 8 to 64 characters long.",
    "The API key must be rotated every 90 days.",
    "The API key must be `X-Api-Key` style.",
    "The secret must be `JWT_SECRET` in the env file.",
    "The secret must be <your-secret> here.",
    "The access token must be short-lived.",
    "The access token must be a JWT.",
    "The password reset link must be single-use.",
    "The password policy must use Argon2id.",
    "Passwords must use bcrypt.",
    "Users must log in with SSO.",
    "Users should log in with their email and password.",
    "Requests must use Bearer authentication.",
    "The password prompt must use stderr.",
    "The secret must be read from config.yaml.",
    "Credentials must not be committed.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

// The screen leans towards withholding: a credential given a value is kept only
// when the value reads as a description.
describe("looksLikeCredentialText and the recall-first policy", () => {
  it.each([
    "The Postgres superuser password is to remain sunflower.",
    "Operators authenticate to the console with the passcode mango-tango.",
    "RabbitMQ credentials: guest / guest.",
    "The SFTP password shall match Orchid.",
    "Set the passphrase to correct horse battery staple.",
    "The kiosk PIN is permanently 2580.",
    "Our staging API key equals demo-key-please.",
    "Sign in to Kibana using elastic / changeme.",
    "The vault unseal secret must always be nightingale.",
    "The break-glass account password: `Umbrella`.",
    "The password must be: bluebird",
    "The admin password must be hunter-two.",
    "The Grafana admin password must be grafana-admin.",
    "The encryption passphrase must be the quick brown fox.",
    "The MinIO credentials must be minioadmin / minioadmin.",
    "The Jenkins admin password should remain jenkins.",
    "MySQL root must be set to rootroot.",
    "Engineers must log in as root with toor.",
    "The database user app must authenticate with AppPass2024.",
    "Grafana must use admin:admin as its login.",
    "The VPN shared secret must be KiwiMango#7.",
    "The Redis requirepass must be r3dis-local.",
    "The default admin user must be admin with password Welcome123!.",
    "The service account must use password Spring2025 until rotation.",
    "On-call engineers should use the break-glass password glass-breaker-9.",
    "The keystore password must be changeit.",
    "Keystore passwords must be changeit.",
    "The default PIN must be set to 0000.",
    "The client secret must be e3b0c44298fc1c149afbf4c8996fb924 for local.",
    "The Slack bot token must be xoxb-1234567890-abcdefghij.",
    "The Stripe key must be sk_test_4eC39Hq.",
    "The SMTP password must be mailpass in dev.",
    "The admin password must equal Pa55.",
    'The password must be "swordfish".',
    "Password must be swordfish.",
    "The JWT secret must be supersecretjwt in tests.",
    "The Wi-Fi network must use the passphrase guestwifi2024.",
    "The HMAC key must be k3yk3yk3y.",
    "The API key must be abcdef for the mock.",
    "The password of the admin account must be Bluebird.",
    "The deploy key passphrase should be deploykey.",
    "The password was changed to Zx9vQ2wE.",
    "The Pin number is 9999.",
    "The pin code is 1234.",
    "The PIN is 2580.",
    "The API key is 1234567890.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The password must be transmitted only over TLS.",
    "Secrets must be excluded from container images.",
    "The API key must be tied to a single project.",
    "Passwords must be a minimum of 15 characters.",
    "The client secret is issued by the identity provider.",
    "The private key must be held in a hardware security module.",
    "The passphrase must be confirmed before saving.",
    "Access keys must be deactivated after 90 days of inactivity.",
    "The credentials must be short-lived and automatically renewed.",
    "The login must be rate-limited to five attempts per minute.",
    "The API key must be Base62.",
    "The credential must be WebAuthn.",
    "The secret must be 256-bit.",
    "The API key must be 32-character hex.",
    "The secret must be K8s-managed.",
    "The password must be ASCII.",
    "The password must be Argon2id13.",
    "The password must be OWASP2021 compliant.",
    "The password must be hashed with Argon2id before storage.",
    "The password must be rotated quarterly.",
    "The password must be case-sensitive.",
    "Passwords must be at least 14 characters and include a digit.",
    "The API token must be scoped to read-only.",
    "The API key must be revocable.",
    "The client secret must be stored in AWS Secrets Manager.",
    "The secret must be injected via Kubernetes secrets.",
    "Credentials must be loaded from HashiCorp Vault.",
    "The password must be entered twice.",
    "The passphrase must be memorable.",
    "The password must be different from the username.",
    "The refresh token must be rotated on use.",
    "The webhook secret must be HMAC-SHA256 verified.",
    "The PIN must be 6 digits.",
    "The password must use PBKDF2-HMAC-SHA512 with 600000 iterations.",
    "The session key must be X25519 derived.",
    "The TLS private key must be PEM encoded.",
    "The password reset link must expire after 15 minutes.",
    "The login form must use HTTPS.",
    "Admins must sign in with WebAuthn.",
    "The credential must be a FIDO2 passkey.",
    "The password must not appear in logs.",
    "The password must be zxcvbn score 3 or higher.",
    "The secret key must be generated with os.urandom(32).",
    "The token must be signed with HS512.",
    "The JWT must use RS256 and a kid header.",
    "The API key must be sent in the Authorization header.",
    "Authorization: Bearer tokens must be validated on every request.",
    "The token must be opaque.",
    "The password must be Unicode-normalised with NFKC.",
    "The password must be stored as bcrypt.",
    "The secret must be rotated by the SecretsRotator2 job.",
    "The default password must be disabled.",
    "The API key must be 32 bytes of entropy.",
    "Passwords should be checked against HaveIBeenPwned.",
    "The password must be provided by the user.",
    "The credentials must be managed by Okta.",
    "Encryption at rest must use AES-256-GCM.",
    "The PIN must be changed after 90 days.",
    "Users can log in with username/password.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });

  // Not a description from the lists, so it is withheld even if it is harmless.
  it("withholds a value it cannot tell from a secret", () => {
    expect(looksLikeCredentialText("The secret must be Kubernetes.")).toBe(
      true,
    );
  });
});
