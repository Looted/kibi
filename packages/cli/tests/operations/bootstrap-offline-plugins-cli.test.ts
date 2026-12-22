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

describe("kb_plan_bootstrap CLI route with offline semantic & onboarding plugins", () => {
  it("offers offline plugins, enriches plans with KLSM v3 and KLOM v1, and excludes networked providers", () => {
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
          "Inbound signed webhook timestamps must fall within a 5 minute replay window.",
          "Outbound webhook signatures expire after 300 seconds and return HTTP 401.",
          "",
          "## Notes",
          "Currently legacy internal healthhooks bypass signature verification in staging.",
          "",
          "## Open Questions",
          "TODO: decide whether replay tolerance should be configurable per enterprise tenant?",
          "",
        ].join("\n"),
      );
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

      // 1. Unconfigured workspace offers both @getkibi/plugin-local-semantic and @getkibi/plugin-onboarding
      const offerRun = spawnSync(
        "bun",
        [kibiBin, "plan-bootstrap", "--input", "-"],
        {
          cwd: tmpRoot,
          input: JSON.stringify({}),
          encoding: "utf8",
          env: { ...process.env, KIBI_TELEMETRY_INTERNAL: "1" },
        },
      );
      expect(offerRun.status).toBe(0);
      const offerJson = JSON.parse(offerRun.stdout) as {
        status: string;
        data: { pluginOffers: Array<{ package: string }> };
      };
      expect(offerJson.status).toBe("success");
      const offeredPackages = offerJson.data.pluginOffers.map((o) => o.package);
      expect(offeredPackages).toContain("@getkibi/plugin-local-semantic");
      expect(offeredPackages).toContain("@getkibi/plugin-onboarding");

      // 2. Link local-semantic, onboarding, and a fake networked provider into node_modules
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

      write(
        "package.json",
        JSON.stringify(
          {
            name: "sample-webhook-service",
            version: "1.0.0",
            type: "module",
            devDependencies: {
              "@getkibi/plugin-local-semantic": "0.1.0",
              "@getkibi/plugin-onboarding": "0.1.0",
              "@getkibi/plugin-jev": "1.0.0",
            },
            kibi: {
              plugins: [
                {
                  package: "@getkibi/plugin-local-semantic",
                  capabilities: {
                    "kibi.semantic-classifier.v1": { mode: "replace" },
                    "kibi.vocabulary-alignment.v1": { mode: "augment" },
                    "kibi.property-alignment.v1": { mode: "augment" },
                    "kibi.ontology-pack.v1": { mode: "augment" },
                  },
                },
                {
                  package: "@getkibi/plugin-onboarding",
                  capabilities: {
                    "kibi.onboarding-harvester.v1": { mode: "replace" },
                  },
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
      runGit(tmpRoot, ["add", "package.json"]);
      runGit(tmpRoot, ["commit", "-m", "configure offline plugins"]);

      const enrichedRun = spawnSync(
        "bun",
        [kibiBin, "plan-bootstrap", "--input", "-"],
        {
          cwd: tmpRoot,
          input: JSON.stringify({ minConfidence: 0.7 }),
          encoding: "utf8",
          env: { ...process.env, KIBI_TELEMETRY_INTERNAL: "1" },
        },
      );
      expect(enrichedRun.status).toBe(0);
      expect(fs.existsSync(netMarkerPath)).toBe(false);

      const enrichedJson = JSON.parse(enrichedRun.stdout) as {
        status: string;
        data: {
          candidates: Array<{
            entityType: string;
            evidence: string[];
          }>;
          diagnostics: string[];
          recommendedActions: Array<{ description: string }>;
        };
      };
      expect(enrichedJson.status).toBe("success");

      const allCandidateEvidence = enrichedJson.data.candidates.flatMap(
        (c) => c.evidence,
      );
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
        enrichedJson.data.recommendedActions.some((a) =>
          a.description.includes("docs/webhooks.md#"),
        ),
      ).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
