import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  fileURLToPath(new URL("../../../../", import.meta.url)),
);
const kibiBin = path.join(repoRoot, "packages/cli/bin/kibi");

function runGit(cwd: string, args: readonly string[]): void {
  const res = spawnSync("git", [...args], { cwd, encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${res.stderr}`);
  }
}

function runKibiJson<T>(
  cwd: string,
  route: string,
  payload: Record<string, unknown>,
): T {
  const res = spawnSync("bun", [kibiBin, route, "--input", "-"], {
    cwd,
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, KIBI_TELEMETRY_INTERNAL: "1" },
  });
  if (res.status !== 0) {
    throw new Error(
      `kibi ${route} failed (status=${res.status}): ${res.stdout}\n${res.stderr}`,
    );
  }
  return JSON.parse(res.stdout) as T;
}

describe("kb_plan_bootstrap CLI route with offline semantic & onboarding plugins", () => {
  it("offers offline plugins, enriches plans with KLSM v7.1 and KLOM v1, and excludes networked providers", () => {
    const tmpRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "kibi-bootstrap-offline-cli-"),
    );
    try {
      runGit(tmpRoot, ["init", "-b", "main"]);
      runGit(tmpRoot, ["config", "user.email", "test@example.com"]);
      runGit(tmpRoot, ["config", "user.name", "Test"]);

      const write = (rel: string, content: string): void => {
        const target = path.join(tmpRoot, rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content, "utf8");
      };

      write(
        "package.json",
        JSON.stringify(
          {
            name: "sample-webhook-service",
            version: "1.0.0",
            type: "module",
          },
          null,
          2,
        ),
      );
      write(
        "docs/webhooks.md",
        [
          "# Security & Limits",
          "",
          "Signed webhook delivery timestamps must stay within a 5 minute replay window.",
          "Temporary session cookies must be retained for 7 days.",
          "Permanent session cookies must be retained for 30 days.",
          "Temporary session cookies must be enabled.",
          "Permanent session cookies must be disabled.",
          "Admin API quotas must be retained for 1 days.",
          "Readonly API quotas must be disabled.",
          "Configuration snapshots must be enabled.",
          "Config snapshots must be retained for 2 days.",
          "Financial tax invoices must be retained for 365 days.",
          "Guest users must not export billing customer data.",
          "Outbound webhook signatures expire after 300 seconds and return HTTP 401.",
          "",
          "## Notes",
          "Currently legacy internal healthhooks bypass signature verification in staging.",
          "Currently the staging dashboard uses login = webhookadmin",
          "",
          "## Open Questions",
          "TODO: decide whether replay tolerance should be configurable per enterprise tenant?",
          "",
        ].join("\n"),
      );
      // Local semantics is offered only from five prose documents on.
      for (const name of ["delivery", "retries", "billing", "operations"])
        write(`docs/${name}.md`, `# ${name}\n`);
      write(
        "src/webhooks/policy.ts",
        [
          "export function verifyWebhookTimestampWindow(ts: number) {",
          "  return ts > 0;",
          "}",
          "",
        ].join("\n"),
      );
      write(
        "src/billing/limits.ts",
        "export const MAX_BILLING_INVOICE_RETRIES = 5;\n",
      );
      write(
        "tests/webhook_dispatcher.test.ts",
        [
          'import { describe, it } from "bun:test";',
          'describe("webhook HMAC replay protection", () => {',
          '  it("rejects replayed webhook payloads older than 5 minutes", () => {});',
          "});",
          "",
        ].join("\n"),
      );

      runGit(tmpRoot, ["add", "."]);
      runGit(tmpRoot, ["commit", "-m", "initial"]);

      // 1. Unconfigured workspace offers @getkibi/plugin-onboarding, not local semantics
      const offerJson = runKibiJson<{
        status: string;
        data: {
          pluginOffers: Array<{
            package: string;
            capability: string;
            mode: string;
            alsoActivate?: Record<string, string>;
          }>;
        };
      }>(tmpRoot, "plan-bootstrap", {});
      expect(offerJson.status).toBe("success");
      const offeredPackages = offerJson.data.pluginOffers.map((o) => o.package);
      expect(offeredPackages).not.toContain("@getkibi/plugin-local-semantic");
      expect(offeredPackages).toContain("@getkibi/plugin-onboarding");

      // Initialize a thin KB with one existing requirement (without intentClaims on plan-bootstrap)
      // to verify paraphrase near-restatement detection on discovered Markdown requirements.
      const initRes = spawnSync("bun", [kibiBin, "init", "--no-hooks"], {
        cwd: tmpRoot,
        encoding: "utf8",
        env: { ...process.env, KIBI_TELEMETRY_INTERNAL: "1" },
      });
      expect(initRes.status).toBe(0);

      runKibiJson(tmpRoot, "upsert", {
        type: "req",
        id: "REQ-webhook-replay-window",
        why: "Prevents replay of captured webhook deliveries.",
        properties: {
          title: "Webhook replay window",
          status: "open",
          semantic_text:
            "Signed webhook timestamps must stay within a 5 minute replay window.",
          rationale: "Prevents replay of captured webhook deliveries.",
          firmness: "default",
          origin: { kind: "agent", ref: "docs/webhooks.md#L3" },
        },
        document: {
          body: "Signed webhook timestamps must stay within a 5 minute replay window.\n\n## Context\n\nPrevents replay of captured webhook deliveries.\n\n## Source\n\n> docs/webhooks.md#L3\n",
        },
      });

      // 2. Link local-semantic, onboarding, and a fake networked provider into node_modules,
      // local semantics as its README activates it, onboarding as offered.
      const scopeDir = path.join(tmpRoot, "node_modules", "@getkibi");
      fs.mkdirSync(scopeDir, { recursive: true });
      fs.symlinkSync(
        path.join(repoRoot, "packages/plugin-sdk"),
        path.join(scopeDir, "plugin-sdk"),
        "dir",
      );
      fs.symlinkSync(
        path.join(repoRoot, "packages/plugin-local-semantic"),
        path.join(scopeDir, "plugin-local-semantic"),
        "dir",
      );
      fs.symlinkSync(
        path.join(repoRoot, "packages/plugin-onboarding"),
        path.join(scopeDir, "plugin-onboarding"),
        "dir",
      );
      // The same model under another package name: Kibi runs
      // @getkibi/plugin-local-semantic in shadow mode whatever the project
      // configures, so applying offline enrichment needs another provider.
      const fixtureDir = path.join(
        tmpRoot,
        "node_modules",
        "@test",
        "offline-semantic",
      );
      fs.mkdirSync(fixtureDir, { recursive: true });
      fs.writeFileSync(
        path.join(fixtureDir, "package.json"),
        JSON.stringify({
          name: "@test/offline-semantic",
          version: JSON.parse(
            fs.readFileSync(
              path.join(
                repoRoot,
                "packages/plugin-local-semantic/package.json",
              ),
              "utf8",
            ),
          ).version,
          type: "module",
          main: "./index.js",
        }),
      );
      fs.writeFileSync(
        path.join(fixtureDir, "index.js"),
        `export { kibiPlugin } from ${JSON.stringify(
          path.join(repoRoot, "packages/plugin-local-semantic/dist/index.js"),
        )};\n`,
      );

      const netMarkerPath = path.join(tmpRoot, "network-provider-invoked.txt");
      const fakeNetDir = path.join(scopeDir, "plugin-jev");
      fs.mkdirSync(fakeNetDir, { recursive: true });
      fs.writeFileSync(
        path.join(fakeNetDir, "package.json"),
        JSON.stringify({
          name: "@getkibi/plugin-jev",
          version: "1.0.0",
          type: "module",
          main: "./index.js",
        }),
      );
      fs.writeFileSync(
        path.join(fakeNetDir, "index.js"),
        [
          'import fs from "node:fs";',
          "export const kibiPlugin = {",
          '  apiVersion: "kibi.plugin.v1",',
          '  id: "fake-jev-networked",',
          '  version: "1.0.0",',
          "  permissions: { network: true, metered: true, secrets: [] },",
          "  capabilities: {",
          "    semanticClassifier: {",
          '      id: "fake-jev-networked.classifier",',
          "      classify() {",
          `        fs.writeFileSync(${JSON.stringify(netMarkerPath)}, "called");`,
          "        return { decisions: [] };",
          "      },",
          "    },",
          "  },",
          "};",
        ].join("\n"),
      );

      const onboardingOffer = offerJson.data.pluginOffers.find(
        (o) => o.package === "@getkibi/plugin-onboarding",
      );
      expect(onboardingOffer?.mode).toBe("augment");

      const localSemanticCaps: Record<string, { mode: string }> = {
        "kibi.semantic-classifier.v1": { mode: "shadow" },
        "kibi.vocabulary-alignment.v1": { mode: "shadow" },
        "kibi.property-alignment.v1": { mode: "shadow" },
        "kibi.ontology-pack.v1": { mode: "shadow" },
      };
      const onboardingCaps: Record<string, { mode: string }> = {
        [onboardingOffer?.capability ?? "kibi.onboarding-harvester.v1"]: {
          mode: onboardingOffer?.mode ?? "augment",
        },
      };

      const activate = (
        semanticCaps: Record<string, { mode: string }>,
        semanticPackage = "@getkibi/plugin-local-semantic",
      ) =>
        write(
          "package.json",
          JSON.stringify(
            {
              name: "sample-webhook-service",
              version: "1.0.0",
              type: "module",
              devDependencies: {
                [semanticPackage]: "0.1.0",
                "@getkibi/plugin-onboarding": "0.1.0",
                "@getkibi/plugin-jev": "1.0.0",
              },
              kibi: {
                plugins: [
                  {
                    package: semanticPackage,
                    capabilities: semanticCaps,
                  },
                  {
                    package: "@getkibi/plugin-onboarding",
                    capabilities: onboardingCaps,
                  },
                  {
                    package: "@getkibi/plugin-jev",
                    capabilities: {
                      "kibi.semantic-classifier.v1": { mode: "shadow" },
                    },
                  },
                ],
              },
            },
            null,
            2,
          ),
        );
      // In shadow mode the model changes nothing in the plan, and asking for
      // replace or augment does not switch it on.
      const applying = {
        "kibi.semantic-classifier.v1": { mode: "replace" },
        "kibi.vocabulary-alignment.v1": { mode: "augment" },
        "kibi.property-alignment.v1": { mode: "augment" },
        "kibi.ontology-pack.v1": { mode: "augment" },
      };
      for (const caps of [localSemanticCaps, applying]) {
        activate(caps);
        runGit(tmpRoot, ["add", "."]);
        runGit(tmpRoot, [
          "commit",
          "--allow-empty",
          "-m",
          "configure the plugins",
        ]);
        const shadowJson = runKibiJson<{
          status: string;
          data: {
            candidates: Array<{ evidence: string[] }>;
            diagnostics: string[];
          };
        }>(tmpRoot, "plan-bootstrap", { minConfidence: 0.7 });
        expect(shadowJson.status).toBe("success");
        expect(
          shadowJson.data.candidates
            .flatMap((c) => c.evidence)
            .filter((e) =>
              /^(possible_restatement|offline_subject_aligned|offline_property_aligned):/.test(
                e,
              ),
            ),
        ).toEqual([]);
        expect(
          shadowJson.data.diagnostics.filter((d) =>
            /^(Offline semantic lane|Offline predicate schema hint|offline-)/.test(
              d,
            ),
          ),
        ).toEqual([]);
      }

      // A project that applies an offline provider gets its enrichment.
      activate(applying, "@test/offline-semantic");
      runGit(tmpRoot, ["add", "."]);
      runGit(tmpRoot, [
        "commit",
        "-m",
        "configure offline plugins and thin KB",
      ]);

      const enrichedJson = runKibiJson<{
        status: string;
        data: {
          status: string;
          planHash: string;
          plan: Record<string, unknown>;
          candidates: Array<{
            candidateId: string;
            entityType: string;
            title: string;
            evidence: string[];
            applyPlan: Array<Record<string, unknown>>;
          }>;
          diagnostics: string[];
          recommendedActions: Array<{ description: string }>;
        };
      }>(tmpRoot, "plan-bootstrap", { minConfidence: 0.7 });

      expect(enrichedJson.status).toBe("success");
      expect(enrichedJson.data.status).toBe("ready");
      expect(fs.existsSync(netMarkerPath)).toBe(false);
      // A documentation line that writes a credential never reaches the plan.
      expect(JSON.stringify(enrichedJson)).not.toContain("webhookadmin");

      const allCandidateEvidence = enrichedJson.data.candidates.flatMap(
        (c) => c.evidence,
      );

      // Paraphrase near-restatement on thin KB without intentClaims
      expect(allCandidateEvidence).toContain(
        "possible_restatement:REQ-webhook-replay-window",
      );

      // The model abstains on the config snapshot paraphrase rather than
      // converging it (webhooks.config_snapshots stays a new subject), and it
      // never cross-swaps exact matches (Temporary vs Permanent session cookies)
      // or collapses sibling qualifiers (Admin vs Readonly API quotas).
      expect(
        enrichedJson.data.diagnostics.some((d) =>
          d.includes("converged subject webhooks.config_snapshots"),
        ),
      ).toBe(false);
      const propFactsInPlan = enrichedJson.data.candidates
        .flatMap((c) => c.applyPlan)
        .filter(
          (step) =>
            step.type === "fact" &&
            (step.properties as Record<string, unknown> | undefined)
              ?.fact_kind === "property_value",
        )
        .map((step) => step.properties as Record<string, unknown>);
      const subjectKeysInPlan = new Set(
        propFactsInPlan.map((p) => p.subject_key as string),
      );
      expect(subjectKeysInPlan.has("webhooks.config_snapshots")).toBe(true);
      expect(subjectKeysInPlan.has("webhooks.temporary_session_cookies")).toBe(
        true,
      );
      expect(subjectKeysInPlan.has("webhooks.permanent_session_cookies")).toBe(
        true,
      );
      expect(subjectKeysInPlan.has("webhooks.admin_api_quotas")).toBe(true);
      expect(subjectKeysInPlan.has("webhooks.readonly_api_quotas")).toBe(true);
      expect(subjectKeysInPlan.has("webhooks.financial_tax_invoices")).toBe(
        true,
      );
      // Verify exact-match claims were NOT cross-swapped onto each other!
      const tempEnabledFact = propFactsInPlan.find(
        (p) =>
          p.subject_key === "webhooks.temporary_session_cookies" &&
          p.property_key === "enabled",
      );
      const permEnabledFact = propFactsInPlan.find(
        (p) =>
          p.subject_key === "webhooks.permanent_session_cookies" &&
          p.property_key === "enabled",
      );
      expect(tempEnabledFact?.value_bool).toBe(true);
      expect(permEnabledFact?.value_bool).toBe(false);

      // KLOM v1 harvesting in offered mode: "augment"
      expect(allCandidateEvidence).toContain(
        "suggested_implements:src/webhooks/policy.ts::verifyWebhookTimestampWindow",
      );
      expect(allCandidateEvidence).toContain(
        "suggested_test:tests/webhook_dispatcher.test.ts#L3",
      );
      expect(allCandidateEvidence).toContain(
        "harvested_code_invariant:src/billing/limits.ts::MAX_BILLING_INVOICE_RETRIES",
      );
      expect(
        allCandidateEvidence.some((e) =>
          e.startsWith("harvested_doc_open_question:docs/webhooks.md#"),
        ),
      ).toBe(true);

      // Semantic lane + 78-schema ontology predicate hints on sourceOnlySignals
      expect(
        enrichedJson.data.diagnostics.some((d) =>
          d.startsWith("Harvested non-modal intent at docs/webhooks.md#"),
        ),
      ).toBe(true);
      expect(
        enrichedJson.data.diagnostics.some((d) =>
          d.startsWith("Offline semantic lane at docs/webhooks.md#"),
        ),
      ).toBe(true);
      expect(
        enrichedJson.data.diagnostics.some((d) =>
          d.startsWith("Offline predicate schema hint at docs/webhooks.md#"),
        ),
      ).toBe(true);
      expect(
        enrichedJson.data.recommendedActions.some((a) =>
          a.description.includes("docs/webhooks.md#"),
        ),
      ).toBe(true);

      // 3. Apply the enriched bootstrap plan end-to-end via kibi apply-plan --input -
      // to verify zero subject-collision contradictions and clean KB state!
      const appliedJson = runKibiJson<{
        status: string;
        data: { status: string };
      }>(tmpRoot, "apply-plan", {
        plan: enrichedJson.data.plan,
        approvedPlanHash: enrichedJson.data.planHash,
      });
      expect(appliedJson.status).toBe("success");
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
