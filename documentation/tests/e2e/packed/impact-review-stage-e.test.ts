import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import {
  type Tarballs,
  type TestSandbox,
  checkPrologAvailable,
  createSandbox,
  kibi,
  languagePackSpecs,
  packAll,
  run,
} from "./helpers.js";
import {
  sendMcpRequest,
  startMcpServer,
} from "./mcp-cli-operation-parity-support.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";
const REPOSITORY_ROOT = resolve(
  process.env.KIBI_PROOF_REPO_ROOT?.trim() || process.cwd(),
);
const COMMAND_TIMEOUT_MS = 120_000;
const REQUIREMENT_IDS = [
  "REQ-IMPACT-FIRST",
  "REQ-IMPACT-SECOND",
  "REQ-IMPACT-ADDED",
] as const;
const SOURCE_PATH = "src/service.ts";
const SOURCE_BEFORE = [
  'export function first(): string { return "approved"; }',
  "export function second(): number { return 2; }",
  "",
].join("\n");
const SOURCE_AFTER = [
  'export function first(): string { return "revised"; }',
  "export function second(): number { return 2; }",
  "export function newBehavior(): boolean { return true; }",
  "",
].join("\n");
const TEST_ID = "TEST-IMPACT-RECEIPT-CYCLE";
const TEST_SYMBOL_ID = "SYM-IMPACT-FIRST";
const TEST_INTEGRATION_ID = "impact-fixture-command";
const DECORATOR_REQUIREMENT_ID = "REQ-IMPACT-PYTHON-DECORATOR";
const DECORATOR_SYMBOL_ID = "SYM-IMPACT-PYTHON-DECORATOR";
const DECORATOR_SOURCE_PATH = "src/decorated.py";
const DECORATOR_BASELINE_SOURCE = 'def decorated():\n    return "decorated"\n';
const DECORATOR_STAGED_SOURCE =
  '@identity\ndef decorated():\n    return "decorated"\n';

type CommandResult = Readonly<{
  stdout: string;
  stderr: string;
  exitCode: number;
}>;

type KibiEnvelope = Readonly<{
  status?: unknown;
  data?: unknown;
  structuredContent?: unknown;
  proofSnapshot?: unknown;
}>;

type AnalysisResult = Readonly<{
  status: "ok" | "partial" | "unsupported" | "failed";
  providerId: string | null;
  providerFingerprint: string | null;
  diagnostics?: readonly Readonly<{ code: string }>[];
  diagnosticCodes: readonly string[];
  uncoveredRanges: readonly unknown[];
}>;
type SourceChange = Readonly<{
  before: AnalysisResult | null;
  after: AnalysisResult | null;
}>;
type Snapshot = Readonly<{
  baseTree: string;
  inventory: readonly unknown[];
}>;
type PreparedFile = Readonly<{
  path: string;
  before: Readonly<{ analysis?: AnalysisResult }> | null;
  after: Readonly<{ analysis?: AnalysisResult }> | null;
}>;
type PreparedImpactReview = Readonly<{
  policy: Readonly<{
    allowedPartial: readonly Readonly<{
      providerId: string;
      providerFingerprint: string;
      diagnosticCode: string;
      limitationClass: string;
    }>[];
  }>;
  files: readonly PreparedFile[];
  scopedRequirementIdsByPath: ReadonlyMap<string, readonly string[]>;
  baseEntities: ReadonlyMap<
    string,
    Readonly<{ fingerprint: string; artifactPath: string }>
  >;
  headEntities: ReadonlyMap<
    string,
    Readonly<{ fingerprint: string; artifactPath: string }>
  >;
}>;
type AnalysisReview =
  | Readonly<{
      kind: "unsupported_review";
      side: "before" | "after";
      wholeFile: true;
      rationale: string;
    }>
  | Readonly<{
      kind: "partial_review";
      side: "before" | "after";
      limitationClass: string;
      ranges: readonly unknown[];
      rationale: string;
    }>;
type ImpactDecision =
  | Readonly<{
      kind: "impact";
      requirementIds: readonly string[];
      knowledge:
        | Readonly<{ state: "still_current"; rationale: string }>
        | Readonly<{
            state: "updated";
            entities: readonly Readonly<{
              entityId: string;
              artifactPath: string;
              beforeFingerprint: string | null;
              afterFingerprint: string;
            }>[];
            stillCurrent?: readonly Readonly<{
              requirementId: string;
              rationale: string;
            }>[];
          }>;
    }>
  | Readonly<{
      kind: "no_impact";
      reason: string;
      rationale: string;
    }>
  | Readonly<{
      kind: "not_applicable";
      policyReason: string;
      rationale: string;
    }>;
type ReviewDecisionEntry = Readonly<{
  decision: ImpactDecision;
  analysisReviews?: readonly AnalysisReview[];
}>;
type ImpactReviewRecord = Readonly<{
  files: readonly Readonly<{
    path: string;
    analysisReviews: readonly AnalysisReview[];
    decision: ImpactDecision;
  }>[];
  scope: Readonly<{ providerSetFingerprint: string; fingerprint: string }>;
  reviewer: Readonly<{ id: string; source: string }>;
  reviewedAt: string;
}>;
type ImpactEvaluation = Readonly<{
  passed: boolean;
  scopeFingerprint?: string;
}>;
type EvaluationOptions = Readonly<{
  providerSetFingerprint: string;
  evaluatorFingerprint: string;
  analyses: ReadonlyMap<string, SourceChange>;
}>;
type SourceAnalysisService = Readonly<{
  analyzeTextV2: (path: string, content: string) => Promise<AnalysisResult>;
}>;
type SnapshotApi = Readonly<{
  captureStagedSnapshot: (repoDir: string) => Snapshot;
}>;
type EvaluatorApi = Readonly<{
  createImpactReviewRecord: (
    prepared: PreparedImpactReview,
    decisions: ReadonlyMap<string, ReviewDecisionEntry>,
    reviewerId: string,
  ) => ImpactReviewRecord;
  evaluateImpactReview: (
    snapshot: Snapshot,
    options: EvaluationOptions,
  ) => ImpactEvaluation;
  fingerprintImpactEvaluator: () => string;
}>;
type SourceAnalysisApi = Readonly<{
  analyzeSourceChanges: (
    inventory: readonly unknown[],
    service: unknown,
  ) => Promise<Map<string, SourceChange>>;
}>;
type MaintenanceApi = Readonly<{
  createMaintenanceSourceAnalysisService: (
    repoDir: string,
    config: unknown,
  ) => SourceAnalysisService;
  fingerprintMaintenanceSourceSet: (repoDir: string, config: unknown) => string;
  readSnapshotSourceConfig: (snapshot: Snapshot, baseTree: string) => unknown;
}>;
type SemanticApi = Readonly<{
  analyzeSemanticAdvisorInput: (input: {
    payload: Record<string, unknown>;
  }) => Readonly<{
    receipt: Readonly<{
      inventory_contract: Readonly<{
        source_field: string;
        source_hash: string;
        version: string;
      }>;
      propositions: readonly Readonly<{
        claim_key: string;
        claim_text: string;
        role: string;
        status: string;
        span: unknown;
        reason?: string;
      }>[];
    }>;
  }>;
}>;

type InstalledImpactApi = Readonly<{
  snapshot: SnapshotApi;
  evaluator: EvaluatorApi;
  sourceAnalysis: SourceAnalysisApi;
  maintenance: MaintenanceApi;
  semantic: SemanticApi;
}>;

function outputOf(result: CommandResult): string {
  return `${result.stdout}\n${result.stderr}`;
}

function assertExit(
  result: CommandResult,
  expected: number,
  label: string,
): void {
  assert.equal(
    result.exitCode,
    expected,
    `${label} exited ${result.exitCode}; expected ${expected}.\n${outputOf(result)}`,
  );
}

function parseJson(result: CommandResult, label: string): KibiEnvelope {
  try {
    const parsed: unknown = JSON.parse(result.stdout);
    if (!isRecord(parsed)) {
      throw new Error("JSON root must be an object");
    }
    return {
      status: parsed.status,
      data: parsed.data,
      structuredContent: parsed.structuredContent,
      proofSnapshot: parsed.proofSnapshot,
    };
  } catch (error) {
    throw new Error(
      `${label} did not return JSON: ${String(error)}\n${outputOf(result)}`,
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${label} must be an object`);
  return value;
}

function requireString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string {
  const value = record[key];
  if (typeof value !== "string") {
    throw new Error(`${label}.${key} must be a string`);
  }
  return value;
}

function parseJsonObject(text: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} did not return JSON: ${String(error)}`);
  }
  return requireRecord(parsed, `${label} JSON root`);
}

function objectArray(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value.map((entry, index) =>
    requireRecord(entry, `${label}[${index}]`),
  );
}

function assertModuleFunctions<T extends object>(
  candidate: unknown,
  label: string,
  names: readonly (keyof T & string)[],
): asserts candidate is T {
  const module = requireRecord(candidate, `Installed ${label} module`);
  for (const name of names) {
    if (typeof module[name] !== "function") {
      throw new Error(`Installed ${label} module omitted function ${name}`);
    }
  }
}

let requestCounter = 0;
async function kibiInput(
  sandbox: TestSandbox,
  operation: string,
  payload: unknown,
): Promise<CommandResult> {
  const requestPath = join(
    sandbox.baseDir,
    `kibi-request-${requestCounter++}.json`,
  );
  writeFileSync(requestPath, `${JSON.stringify(payload)}\n`, "utf8");
  try {
    return await kibi(sandbox, [operation, "--input", requestPath], {
      timeoutMs: COMMAND_TIMEOUT_MS,
    });
  } finally {
    unlinkSync(requestPath);
  }
}

async function upsert(
  sandbox: TestSandbox,
  payload: Record<string, unknown>,
): Promise<void> {
  // kb_validate_upsert checks the entity, not its document body.
  const { document: _document, ...entity } = payload;
  const validation = await kibiInput(sandbox, "validate-upsert", entity);
  assertExit(validation, 0, `validate ${String(payload.id)}`);
  const preflight = parseJson(validation, `validate ${String(payload.id)}`);
  assert.equal(preflight.status, "success", outputOf(validation));
  const preflightData = requireRecord(
    preflight.data,
    `validate ${String(payload.id)} data`,
  );
  assert.equal(preflightData.valid, true, outputOf(validation));

  const mutation = await kibiInput(sandbox, "upsert", payload);
  assertExit(mutation, 0, `upsert ${String(payload.id)}`);
  const result = parseJson(mutation, `upsert ${String(payload.id)}`);
  assert.equal(result.status, "success", outputOf(mutation));
}

function sourceHash(sandbox: TestSandbox): string {
  return createHash("sha256")
    .update(readFileSync(join(sandbox.repoDir, SOURCE_PATH)))
    .digest("hex");
}

function createRuntimeNetworkGuard(sandbox: TestSandbox): void {
  const guardPath = join(sandbox.baseDir, "deny-network.cjs");
  writeFileSync(
    guardPath,
    `"use strict";
const path = require("node:path");
const net = require("node:net");
const http = require("node:http");
const https = require("node:https");
const tls = require("node:tls");
const dns = require("node:dns");
const { syncBuiltinESMExports } = require("node:module");
const blocked = (name) => function blockedNetworkOperation() {
  throw new Error("Packed E2E runtime network access is disabled: " + name);
};
const unixSocketPath = (address) => {
  if (Array.isArray(address)) {
    for (const nested of address) {
      const found = unixSocketPath(nested);
      if (found) return found;
    }
    return undefined;
  }
  const candidate = typeof address === "string"
    ? address
    : address && typeof address === "object"
      ? address.path
      : undefined;
  return typeof candidate === "string" && path.isAbsolute(candidate)
    ? candidate
    : undefined;
};
const NativeSocket = net.Socket;
const nativeSocketConnect = NativeSocket.prototype.connect;
NativeSocket.prototype.connect = function guardedSocketConnect(...args) {
  if (unixSocketPath(args[0])) return nativeSocketConnect.apply(this, args);
  throw new Error("Packed E2E runtime network access is disabled: TCP socket");
};
const guardConnection = (original, name) => function guardedConnection(...args) {
  if (unixSocketPath(args[0])) return original.apply(this, args);
  throw new Error("Packed E2E runtime network access is disabled: " + name);
};
net.connect = guardConnection(net.connect, "net.connect");
net.createConnection = guardConnection(net.createConnection, "net.createConnection");
for (const transport of [http, https]) {
  transport.request = blocked("HTTP request");
  transport.get = blocked("HTTP GET");
}
tls.connect = blocked("TLS socket");
for (const name of ["lookup", "resolve", "resolve4", "resolve6", "resolveAny", "resolveCname", "resolveMx", "resolveNaptr", "resolveNs", "resolvePtr", "resolveSoa", "resolveSrv", "resolveTxt", "reverse"]) {
  if (typeof dns[name] === "function") dns[name] = blocked("DNS " + name);
}
if (dns.promises) {
  for (const name of Object.keys(dns.promises)) {
    if (typeof dns.promises[name] === "function") dns.promises[name] = blocked("DNS promise " + name);
  }
}
globalThis.fetch = blocked("fetch");
globalThis.KIBI_E2E_NETWORK_GUARD = "active";
syncBuiltinESMExports();
`,
    "utf8",
  );
  sandbox.env.NODE_OPTIONS = [
    sandbox.env.NODE_OPTIONS,
    `--require=${JSON.stringify(guardPath)}`,
  ]
    .filter(Boolean)
    .join(" ");
}

async function installedModule(
  sandbox: TestSandbox,
  relativePath: string,
): Promise<unknown> {
  const modulePath = join(
    sandbox.npmPrefix,
    "node_modules",
    "@getkibi",
    "cli",
    "dist",
    relativePath,
  );
  const imported: unknown = await import(pathToFileURL(modulePath).href);
  return imported;
}

async function loadImpactApi(
  sandbox: TestSandbox,
): Promise<InstalledImpactApi> {
  // Dynamic imports deliberately bind the test to installed tarball modules,
  // rather than workspace declarations or build output.
  const [snapshot, evaluator, sourceAnalysis, maintenance, semantic] =
    await Promise.all([
      installedModule(sandbox, "traceability/git-change-snapshot.js"),
      installedModule(sandbox, "traceability/impact-evaluator.js"),
      installedModule(sandbox, "plugins/source-change-analysis.js"),
      installedModule(sandbox, "plugins/maintenance-source-analysis.js"),
      installedModule(sandbox, "operations/semantic-advisor/analyze-prose.js"),
    ]);

  assertModuleFunctions<InstalledImpactApi["snapshot"]>(snapshot, "snapshot", [
    "captureStagedSnapshot",
  ]);
  assertModuleFunctions<InstalledImpactApi["evaluator"]>(
    evaluator,
    "impact evaluator",
    [
      "createImpactReviewRecord",
      "evaluateImpactReview",
      "fingerprintImpactEvaluator",
    ],
  );
  assertModuleFunctions<InstalledImpactApi["sourceAnalysis"]>(
    sourceAnalysis,
    "source analysis",
    ["analyzeSourceChanges"],
  );
  assertModuleFunctions<InstalledImpactApi["maintenance"]>(
    maintenance,
    "maintenance source analysis",
    [
      "createMaintenanceSourceAnalysisService",
      "fingerprintMaintenanceSourceSet",
      "readSnapshotSourceConfig",
    ],
  );
  assertModuleFunctions<InstalledImpactApi["semantic"]>(
    semantic,
    "semantic advisor",
    ["analyzeSemanticAdvisorInput"],
  );

  return { snapshot, evaluator, sourceAnalysis, maintenance, semantic };
}

function assertInstalledTarballProvenance(
  sandbox: TestSandbox,
  tarballs: Tarballs,
): void {
  const installManifest = parseJsonObject(
    readFileSync(join(sandbox.npmPrefix, "package.json"), "utf8"),
    "packed install manifest",
  );
  const dependencies = requireRecord(
    installManifest.dependencies,
    "packed install dependencies",
  );
  const inputs = {
    "@getkibi/core": tarballs.core,
    "@getkibi/cli": tarballs.cli,
    "@getkibi/runtime": tarballs.runtime,
    "@getkibi/mcp": tarballs.mcp,
    "@getkibi/opencode": tarballs.opencode,
    "@getkibi/codex": tarballs.codex,
    "@getkibi/cursor": tarballs.cursor,
    "@getkibi/pi": tarballs.pi,
    "@getkibi/plugin-sdk": tarballs["plugin-sdk"],
    "@getkibi/plugin-builtin": tarballs["plugin-builtin"],
  };
  const evidence = Object.entries(inputs).map(([packageName, tarballPath]) => {
    assert.equal(
      dependencies[packageName],
      `file:${tarballPath}`,
      `${packageName} install manifest must point at this run's candidate tarball`,
    );
    const installedManifest = parseJsonObject(
      readFileSync(
        join(sandbox.npmPrefix, "node_modules", packageName, "package.json"),
        "utf8",
      ),
      `${packageName} installed package manifest`,
    );
    const digest = createHash("sha256")
      .update(readFileSync(tarballPath))
      .digest("hex");
    assert.equal(
      requireString(installedManifest, "name", packageName),
      packageName,
    );
    const version = requireString(installedManifest, "version", packageName);
    return {
      package: packageName,
      version,
      tarball: tarballPath,
      sha256: digest,
    };
  });
  process.stdout.write(
    `STAGE_E_PACKED_INSTALL_PROVENANCE ${JSON.stringify(evidence)}\n`,
  );
}

async function prepareReview(
  sandbox: TestSandbox,
  options: Readonly<{ verifyMcpParity?: boolean }> = {},
): Promise<
  Readonly<{
    record: ImpactReviewRecord;
    prepared: PreparedImpactReview;
  }>
> {
  const input = { scope: { kind: "staged" } };
  const preparationResult = await kibiInput(
    sandbox,
    "prepare-impact-review",
    input,
  );
  assertExit(
    preparationResult,
    0,
    "prepare staged impact review through the public CLI",
  );
  const preparationEnvelope = parseJson(
    preparationResult,
    "public staged impact review preparation",
  );
  const preparation = requireRecord(
    preparationEnvelope.data,
    "public preparation data",
  );
  if (options.verifyMcpParity) {
    await assertInstalledMcpPreparationParity(
      sandbox,
      input,
      preparationEnvelope.data,
    );
  }
  assert.equal(
    preparation.preparationVersion,
    "kibi.impact-review-preparation.v2",
  );
  const rows = objectArray(preparation.files, "prepared file rows");
  assert.equal(preparation.fileCount, rows.length);
  const authoring = requireRecord(preparation.authoring, "authoring");
  assert.equal(authoring.operation, "kb_author_impact_review");
  // Complete evidence comes only for the paths a call names.
  assert.equal(preparation.evidence, undefined);
  // Named evidence pages with its rows; collect every page.
  const namedEvidence: Record<string, unknown>[] = [];
  for (let offset: number | undefined = 0; offset !== undefined; ) {
    const namedResult = await kibiInput(sandbox, "prepare-impact-review", {
      ...input,
      offset,
      paths: rows.map((row) => requireString(row, "path", "file row")),
    });
    assertExit(namedResult, 0, "prepare named impact-review evidence");
    const named = requireRecord(
      parseJson(namedResult, "named impact-review evidence").data,
      "named preparation data",
    );
    assert.deepEqual(named.recordHeaders, preparation.recordHeaders);
    assert.equal(named.fileCount, rows.length);
    namedEvidence.push(...objectArray(named.evidence, "named evidence"));
    const truncation = isRecord(named.truncation) ? named.truncation : {};
    offset =
      typeof truncation.nextOffset === "number"
        ? truncation.nextOffset
        : undefined;
  }
  assert.equal(namedEvidence.length, rows.length);
  const recordTemplate = {
    ...requireRecord(preparation.recordHeaders, "record headers"),
    files: namedEvidence.map(
      ({ requirements: _requirements, ...file }) => file,
    ),
  };
  const scopesByPath = new Map(
    rows.map((row) => [
      requireString(row, "path", "file row"),
      Array.isArray(row.requirementIds) ? (row.requirementIds as string[]) : [],
    ]),
  );
  const bindings = objectArray(preparation.requirements, "requirements");
  const rowsFor = (side: "before" | "after") =>
    new Map(
      bindings.flatMap((binding) => {
        const row = isRecord(binding[side]) ? binding[side] : {};
        if (
          row.state !== "present" ||
          typeof binding.id !== "string" ||
          typeof row.entityFingerprint !== "string" ||
          typeof row.artifactPath !== "string"
        )
          return [];
        return [
          [
            binding.id,
            {
              fingerprint: row.entityFingerprint,
              artifactPath: row.artifactPath,
            },
          ] as const,
        ];
      }),
    );
  const fileEvidence = recordTemplate.files;
  const publicObligations = objectArray(
    preparation.residualReviewObligations,
    "residualReviewObligations",
  );
  const prepared: PreparedImpactReview = {
    policy: {
      allowedPartial: publicObligations.flatMap((obligation) => {
        if (obligation.kind !== "partial_review") return [];
        const evidence = fileEvidence.find(
          (file) => file.path === obligation.path,
        );
        const side = obligation.side === "before" ? "before" : "after";
        const analysis = isRecord(evidence?.[side])
          ? evidence[side].analysis
          : undefined;
        if (!isRecord(analysis) || !Array.isArray(analysis.diagnosticCodes))
          return [];
        return analysis.diagnosticCodes.map((diagnosticCode) => ({
          providerId: String(analysis.providerId),
          providerFingerprint: String(analysis.providerFingerprint),
          diagnosticCode: String(diagnosticCode),
          limitationClass: String(obligation.limitationClass),
        }));
      }),
    },
    files: fileEvidence as unknown as PreparedImpactReview["files"],
    scopedRequirementIdsByPath: scopesByPath,
    baseEntities: rowsFor("before"),
    headEntities: rowsFor("after"),
  };
  const changedRequirementIds = new Set<string>(REQUIREMENT_IDS);
  const decisions = new Map<string, ReviewDecisionEntry>();
  const obligations = publicObligations;
  for (const file of prepared.files) {
    const scoped = prepared.scopedRequirementIdsByPath.get(file.path) ?? [];
    let decision: ImpactDecision;
    if (scoped.length === 0) {
      decision = {
        kind: "no_impact",
        reason: "supporting-evidence",
        rationale:
          "This captured path contains supporting fixture metadata and has no scoped requirement.",
      };
    } else {
      const entities = scoped.flatMap((entityId) => {
        if (!changedRequirementIds.has(entityId)) return [];
        const before = prepared.baseEntities.get(entityId);
        const after = prepared.headEntities.get(entityId);
        if (!after || before?.fingerprint === after.fingerprint) return [];
        return [
          {
            entityId,
            artifactPath: after.artifactPath,
            beforeFingerprint: before?.fingerprint ?? null,
            afterFingerprint: after.fingerprint,
          },
        ];
      });
      if (entities.length > 0) {
        const updated = new Set(entities.map((item) => item.entityId));
        decision = {
          kind: "impact",
          requirementIds: scoped,
          knowledge: {
            state: "updated",
            entities,
            stillCurrent: scoped
              .filter((entityId) => !updated.has(entityId))
              .map((requirementId: string) => ({
                requirementId,
                rationale:
                  "This scoped requirement remains accurate for the reviewed source change.",
              })),
          },
        };
      } else {
        decision = {
          kind: "impact",
          requirementIds: scoped,
          knowledge: {
            state: "still_current",
            rationale:
              "Every scoped requirement remains accurate for the reviewed source change.",
          },
        };
      }
    }

    const analysisReviews: AnalysisReview[] = obligations
      .filter((obligation) => obligation.path === file.path)
      .map((obligation) => {
        if (obligation.kind === "unsupported_review")
          return {
            kind: "unsupported_review" as const,
            side: obligation.side as "before" | "after",
            wholeFile: true as const,
            rationale:
              "The trusted policy permits a self-claimed human review of this unsupported text file; the entire captured file was considered.",
          };
        return {
          kind: "partial_review" as const,
          side: obligation.side as "before" | "after",
          limitationClass: String(obligation.limitationClass),
          ranges: objectArray(obligation.ranges, "partial review ranges"),
          rationale:
            "The exact uncovered ranges on this side were reviewed without inferring unsupported declarations.",
        };
      });
    decisions.set(file.path, { decision, analysisReviews });
  }

  const templateFiles = recordTemplate.files;
  const record = {
    ...recordTemplate,
    reviewer: {
      id: "packed-impact-review-fixture",
      source: "self-claimed-local",
    },
    reviewedAt: new Date().toISOString(),
    files: templateFiles.map((file) => {
      const path = requireString(file, "path", "template file");
      const authored = decisions.get(path);
      assert.ok(authored, `missing explicit fixture authorship for ${path}`);
      return {
        ...file,
        analysisReviews: authored.analysisReviews ?? [],
        decision: authored.decision,
      };
    }),
  } as unknown as ImpactReviewRecord;
  return { record, prepared };
}

async function assertInstalledMcpPreparationParity(
  sandbox: TestSandbox,
  input: Readonly<Record<string, unknown>>,
  cliData: unknown,
): Promise<void> {
  const mcp = startMcpServer(sandbox);
  try {
    const initialized = await sendMcpRequest(mcp, 1, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "impact-review-parity", version: "1.0.0" },
    });
    assert.ifError(initialized.error);
    mcp.stdin?.write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
    );
    const response = await sendMcpRequest(mcp, 2, "tools/call", {
      name: "kb_prepare_impact_review",
      arguments: input,
    });
    assert.ifError(response.error);
    const result = requireRecord(response.result, "MCP preparation result");
    assert.notEqual(result.isError, true);
    const envelope = requireRecord(
      result.structuredContent,
      "MCP preparation envelope",
    );
    assert.equal(envelope.operation, "kb_prepare_impact_review");
    assert.equal(envelope.status, "success");
    assert.deepEqual(
      envelope.data,
      cliData,
      "installed MCP runtime and CLI must expose identical preparation data",
    );
  } finally {
    if (mcp.exitCode === null && mcp.signalCode === null) {
      const exited = new Promise<void>((resolveExit) => {
        mcp.once("exit", () => resolveExit());
      });
      mcp.kill();
      await exited;
    }
  }
}

function stage(
  sandbox: TestSandbox,
  paths: readonly string[],
): Promise<CommandResult> {
  return run("git", ["add", "--", ...paths], {
    cwd: sandbox.repoDir,
    env: sandbox.env,
    timeoutMs: COMMAND_TIMEOUT_MS,
  });
}

async function assertGit(
  sandbox: TestSandbox,
  args: readonly string[],
  label: string,
): Promise<string> {
  const result = await run("git", [...args], {
    cwd: sandbox.repoDir,
    env: sandbox.env,
    timeoutMs: COMMAND_TIMEOUT_MS,
  });
  assertExit(result, 0, label);
  return result.stdout.trim();
}

type GateInputSnapshot = Readonly<{
  indexTree: string;
  headCommit: string;
  sourceBytes: Buffer;
}>;

async function captureGateInputSnapshot(
  sandbox: TestSandbox,
  sourcePath: string,
  label: string,
): Promise<GateInputSnapshot> {
  return {
    indexTree: await assertGit(sandbox, ["write-tree"], `${label} index`),
    headCommit: await assertGit(
      sandbox,
      ["rev-parse", "HEAD"],
      `${label} HEAD`,
    ),
    sourceBytes: readFileSync(sourcePath),
  };
}

async function assertGateInputsPreserved(
  sandbox: TestSandbox,
  sourcePath: string,
  expected: GateInputSnapshot,
  label: string,
): Promise<void> {
  assert.deepEqual(
    readFileSync(sourcePath),
    expected.sourceBytes,
    `${label} must preserve the current source bytes`,
  );
  assert.equal(
    await assertGit(sandbox, ["write-tree"], `${label} index after gate`),
    expected.indexTree,
    `${label} must preserve the Git index`,
  );
  assert.equal(
    await assertGit(sandbox, ["rev-parse", "HEAD"], `${label} HEAD after gate`),
    expected.headCommit,
    `${label} must preserve HEAD`,
  );
}

function requirementPayload(
  semantic: InstalledImpactApi["semantic"],
  id: string,
  title: string,
  semanticText: string,
): Record<string, unknown> {
  const { receipt } = semantic.analyzeSemanticAdvisorInput({
    payload: {
      type: "req",
      id,
      properties: { title, status: "active", semantic_text: semanticText },
    },
  });
  const propositions = receipt.propositions;
  const inventoryContract = receipt.inventory_contract;
  return {
    type: "req",
    id,
    properties: {
      title,
      status: "active",
      semantic_text: semanticText,
      semantic_source_field: inventoryContract.source_field,
      semantic_source_hash: inventoryContract.source_hash,
      semantic_inventory_version: inventoryContract.version,
      logic_claims: propositions.map((proposition) => proposition.claim_key),
      semantic_inventory: propositions.map((proposition) => ({
        claim_key: proposition.claim_key,
        claim_text: proposition.claim_text,
        role: proposition.role,
        status: proposition.status,
        span: proposition.span,
        ...(proposition.reason ? { reason: proposition.reason } : {}),
      })),
    },
    document: {
      body: "## Context\n\nFixture requirement for the installed impact review lifecycle: it owns one function of the fixture service.",
    },
  };
}

function setupEntities(
  semantic: InstalledImpactApi["semantic"],
): readonly Record<string, unknown>[] {
  const req1 = REQUIREMENT_IDS[0];
  const req2 = REQUIREMENT_IDS[1];
  return [
    requirementPayload(
      semantic,
      req1,
      "The first service behavior remains specified",
      "The first service function returns the approved value.",
    ),
    requirementPayload(
      semantic,
      req2,
      "The second service behavior remains specified",
      "The second service function returns the numeric value two.",
    ),
    {
      type: "test",
      id: TEST_ID,
      properties: {
        title: "The installed CLI accepts only current impact evidence",
        status: "active",
        verification_scope: "end_to_end",
        verification_perspective: "consumer",
        proof_contract: {
          version: "kibi.proof-contract.v1",
          integration: TEST_INTEGRATION_ID,
          required_proofs: [{ symbol_id: TEST_SYMBOL_ID, target: "default" }],
          success_policy: "all_required_first_attempt",
        },
      },
      relationships: [
        { type: "validates", from: TEST_ID, to: req1 },
        { type: "validates", from: TEST_ID, to: req2 },
      ],
    },
    {
      type: "symbol",
      id: TEST_SYMBOL_ID,
      properties: {
        title: "first",
        status: "active",
        sourceFile: SOURCE_PATH,
        symbol_role: "behavioral",
      },
      relationships: [
        { type: "implements", from: TEST_SYMBOL_ID, to: req1 },
        { type: "covered_by", from: TEST_SYMBOL_ID, to: TEST_ID },
      ],
    },
    {
      type: "symbol",
      id: "SYM-IMPACT-SECOND",
      properties: {
        title: "second",
        status: "active",
        sourceFile: SOURCE_PATH,
        symbol_role: "behavioral",
      },
      relationships: [
        { type: "implements", from: "SYM-IMPACT-SECOND", to: req2 },
      ],
    },
  ];
}

async function createBaseline(
  sandbox: TestSandbox,
  semantic: InstalledImpactApi["semantic"],
): Promise<void> {
  await sandbox.initGitRepo();
  await assertGit(sandbox, ["branch", "-m", "main"], "rename fixture branch");
  await assertGit(
    sandbox,
    ["commit", "--allow-empty", "-m", "fixture repository start"],
    "empty fixture commit",
  );

  const packageConfig = {
    name: "impact-review-installed-consumer",
    private: true,
    kibi: { plugins: [] },
  };
  mkdirSync(join(sandbox.repoDir, ".kibi"), { recursive: true });
  writeFileSync(
    join(sandbox.repoDir, "package.json"),
    `${JSON.stringify(packageConfig, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    join(sandbox.repoDir, ".kibi/impact-policy.json"),
    `${JSON.stringify(
      {
        contractVersion: "kibi.impact-policy.v1",
        id: "impact-installed-fixture",
        version: "1",
        allowUnsupportedReview: true,
        allowedPartial: [],
        notApplicablePaths: [],
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  const initialized = await kibi(sandbox, ["init", "--no-hooks"], {
    timeoutMs: COMMAND_TIMEOUT_MS,
  });
  assertExit(
    initialized,
    0,
    "initialize isolated Kibi workspace without hooks",
  );

  // This is disposable integration fixture configuration, authored in the
  // packed consumer only. It runs a harmless Node child and never imports or
  // executes source under review.
  mkdirSync(join(sandbox.repoDir, ".kb/proof"), { recursive: true });
  writeFileSync(
    join(sandbox.repoDir, ".kb/proof/integrations.json"),
    `${JSON.stringify(
      {
        version: "kibi.proof-integration.v1",
        integrations: [
          {
            id: TEST_INTEGRATION_ID,
            producer: "command",
            command: [
              "node",
              "-e",
              "process.stdout.write('fixture proof run')",
            ],
            description:
              "A harmless command used only to exercise receipt ingestion.",
          },
        ],
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  for (const payload of setupEntities(semantic)) await upsert(sandbox, payload);
  mkdirSync(dirname(join(sandbox.repoDir, SOURCE_PATH)), { recursive: true });
  writeFileSync(join(sandbox.repoDir, SOURCE_PATH), SOURCE_BEFORE, "utf8");

  const synced = await kibi(sandbox, ["sync", "--refresh-symbol-coordinates"], {
    timeoutMs: COMMAND_TIMEOUT_MS,
  });
  assertExit(synced, 0, "compile fixture baseline through Kibi sync");

  const staged = await stage(sandbox, [
    "package.json",
    ".kibi",
    ".gitignore",
    ".kb",
    "src",
  ]);
  assertExit(staged, 0, "stage Kibi-authored fixture baseline");
  const committed = await assertGit(
    sandbox,
    ["commit", "-m", "trusted impact policy and authored Kibi baseline"],
    "commit protected target baseline",
  );
  assert.ok(committed.length > 0);
  const baselineCheck = await kibi(sandbox, [
    "check",
    "--staged",
    "--format",
    "json",
  ]);
  assertExit(baselineCheck, 0, "clean installed baseline staged check");

  await assertGit(
    sandbox,
    ["switch", "-c", "feature/impact-review"],
    "create reviewed feature branch",
  );
}

async function stageFixtureKnowledge(sandbox: TestSandbox): Promise<void> {
  const result = await stage(sandbox, [".kb"]);
  assertExit(result, 0, "stage canonical Kibi source writes");
}

function stagedViolations(
  result: CommandResult,
): Array<Record<string, unknown>> {
  const output = parseJson(result, "staged check");
  const content = requireRecord(
    output.structuredContent,
    `staged check structured content.\n${outputOf(result)}`,
  );
  const violations = objectArray(content.violations, "staged check violations");
  assert.equal(content.count, violations.length);
  return violations;
}

function stagedFileDiagnostics(
  result: CommandResult,
): Array<Record<string, unknown>> {
  const output = parseJson(result, "staged check");
  const content = requireRecord(
    output.structuredContent,
    `staged check structured content.\n${outputOf(result)}`,
  );
  return objectArray(content.diagnostics, "staged check file diagnostics");
}

async function runInstalledDerivedCoordinateWorkflow(
  tarballs: Tarballs,
): Promise<void> {
  const sandbox = createSandbox();
  try {
    await sandbox.install(tarballs);
    assertInstalledTarballProvenance(sandbox, tarballs);
    await sandbox.verifyKibiCliResolution();
    await sandbox.initGitRepo();
    await assertGit(
      sandbox,
      ["branch", "-m", "main"],
      "name coordinate fixture base",
    );
    await assertGit(
      sandbox,
      ["commit", "--allow-empty", "-m", "coordinate fixture start"],
      "create coordinate fixture start commit",
    );

    const sourceConfig = {
      plugins: [
        {
          package: "@getkibi/plugin-treesitter",
          capabilities: {
            "kibi.symbol-extractor.v2": { mode: "augment" },
          },
        },
      ],
    };
    const packageConfig = {
      name: "stage-e-generated-coordinate-consumer",
      private: true,
      dependencies: { "@getkibi/plugin-treesitter": "*" },
      kibi: sourceConfig,
    };
    writeFileSync(
      join(sandbox.repoDir, "package.json"),
      `${JSON.stringify(packageConfig, null, 2)}\n`,
      "utf8",
    );

    const parserInstall = await run(
      "npm",
      [
        "install",
        "--prefix",
        sandbox.repoDir,
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--no-save",
        "--package-lock=false",
        `file:${tarballs["plugin-sdk"]}`,
        `file:${tarballs["plugin-treesitter"]}`,
        ...languagePackSpecs(tarballs),
      ],
      {
        cwd: sandbox.repoDir,
        env: sandbox.env,
        timeoutMs: COMMAND_TIMEOUT_MS,
      },
    );
    assertExit(
      parserInstall,
      0,
      "install the exact packed source parser in the fixture",
    );
    const installedParser = parseJsonObject(
      readFileSync(
        join(
          sandbox.repoDir,
          "node_modules/@getkibi/plugin-treesitter/package.json",
        ),
        "utf8",
      ),
      "installed Tree-sitter package manifest",
    );
    assert.equal(
      requireString(installedParser, "name", "installed Tree-sitter package"),
      "@getkibi/plugin-treesitter",
    );
    packageConfig.dependencies["@getkibi/plugin-treesitter"] = requireString(
      installedParser,
      "version",
      "installed Tree-sitter package",
    );
    writeFileSync(
      join(sandbox.repoDir, "package.json"),
      `${JSON.stringify(packageConfig, null, 2)}\n`,
      "utf8",
    );

    const api = await loadImpactApi(sandbox);
    // Impact review runs only release-qualified analyzers whose installed
    // files match their approval: the packed Tree-sitter analyzer passes, a
    // package without an approval is refused before it can run.
    assert.ok(
      api.maintenance.fingerprintMaintenanceSourceSet(
        sandbox.repoDir,
        sourceConfig,
      ),
      "the release-qualified Tree-sitter analyzer is approved",
    );
    assert.throws(
      () =>
        api.maintenance.fingerprintMaintenanceSourceSet(sandbox.repoDir, {
          plugins: [
            {
              package: "kibi-unapproved-analyzer",
              capabilities: {
                "kibi.symbol-extractor.v2": { mode: "augment" },
              },
            },
          ],
        }),
      /Source analyzer is not approved for impact review: kibi-unapproved-analyzer/,
      "an analyzer without a release approval must be refused",
    );
    const approvals = (await installedModule(
      sandbox,
      "plugins/approved-source-analyzers.js",
    )) as Readonly<{
      APPROVED_SOURCE_ANALYZERS: readonly Readonly<{
        packageName: string;
        files: Readonly<Record<string, string>>;
      }>[];
    }>;
    const treeSitterApproval = approvals.APPROVED_SOURCE_ANALYZERS.find(
      (approval) => approval.packageName === "@getkibi/plugin-treesitter",
    );
    assert.ok(treeSitterApproval, "Tree-sitter has a release approval");
    const verifier = (await installedModule(
      sandbox,
      "plugins/maintenance-source-analysis.js",
    )) as Readonly<{
      verifyApprovedSourceAnalyzer: (root: string, approval: unknown) => string;
    }>;
    const treeSitterRoot = join(
      sandbox.repoDir,
      "node_modules",
      "@getkibi",
      "plugin-treesitter",
    );
    const [pinnedFile] = Object.keys(treeSitterApproval.files);
    assert.ok(pinnedFile, "the approval pins at least one installed file");
    const pinnedPath = join(treeSitterRoot, pinnedFile);
    const pinnedBytes = readFileSync(pinnedPath);
    writeFileSync(pinnedPath, Buffer.concat([pinnedBytes, Buffer.from("\n")]));
    try {
      assert.throws(
        () =>
          verifier.verifyApprovedSourceAnalyzer(
            treeSitterRoot,
            treeSitterApproval,
          ),
        /Source analyzer integrity mismatch/,
        "an installed analyzer file that differs from its approval must be refused",
      );
    } finally {
      writeFileSync(pinnedPath, pinnedBytes);
    }
    assert.ok(
      verifier.verifyApprovedSourceAnalyzer(treeSitterRoot, treeSitterApproval),
      "the restored analyzer matches its approval again",
    );
    const analysisService = (await installedModule(
      sandbox,
      "plugins/source-analysis-service.js",
    )) as Readonly<{ providerBudgetMs: (hostTimeoutMs: number) => number }>;
    for (const hostTimeoutMs of [50, 5_000, 30_000]) {
      const budget = analysisService.providerBudgetMs(hostTimeoutMs);
      assert.ok(
        budget > 0 && budget < hostTimeoutMs,
        `the provider budget ${budget} must stay inside the host deadline ${hostTimeoutMs}`,
      );
    }
    const initialized = await kibi(sandbox, ["init", "--no-hooks"], {
      timeoutMs: COMMAND_TIMEOUT_MS,
    });
    assertExit(
      initialized,
      0,
      "initialize the isolated generated-coordinate fixture",
    );
    assert.match(
      readFileSync(join(sandbox.repoDir, ".gitignore"), "utf8"),
      /^\.kb\/symbol-coordinates\.yaml$/m,
      "kibi init must gitignore the derived coordinate cache",
    );
    await upsert(
      sandbox,
      requirementPayload(
        api.semantic,
        DECORATOR_REQUIREMENT_ID,
        "The decorated Python handler remains explicitly authored",
        "The decorated Python handler returns the reviewed string value.",
      ),
    );
    await upsert(sandbox, {
      type: "symbol",
      id: DECORATOR_SYMBOL_ID,
      properties: {
        title: "decorated",
        status: "active",
        sourceFile: DECORATOR_SOURCE_PATH,
        symbol_role: "behavioral",
      },
      relationships: [
        {
          type: "implements",
          from: DECORATOR_SYMBOL_ID,
          to: DECORATOR_REQUIREMENT_ID,
        },
      ],
    });
    mkdirSync(join(sandbox.repoDir, "src"), { recursive: true });
    writeFileSync(
      join(sandbox.repoDir, DECORATOR_SOURCE_PATH),
      DECORATOR_BASELINE_SOURCE,
      "utf8",
    );
    // Sync only discovers tracked manifests, so stage the authored baseline first.
    const baselineSources = await stage(sandbox, [
      "package.json",
      ".kb",
      ".gitignore",
      "src",
    ]);
    assertExit(
      baselineSources,
      0,
      "stage authored baseline sources before sync",
    );
    const baselineSync = await kibi(
      sandbox,
      ["sync", "--refresh-symbol-coordinates"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(
      baselineSync,
      0,
      "compile and coordinate the authored Python baseline",
    );
    const baselineGenerated = await stage(sandbox, [".kb"]);
    assertExit(baselineGenerated, 0, "stage the normalized baseline manifest");
    const coordinatesPath = join(
      sandbox.repoDir,
      ".kb/symbol-coordinates.yaml",
    );
    assert.equal(existsSync(coordinatesPath), true);
    assert.equal(
      await assertGit(
        sandbox,
        ["ls-files", "--", ".kb/symbol-coordinates.yaml"],
        "list tracked coordinate cache",
      ),
      "",
      "the derived coordinate cache must stay out of the index",
    );
    const baselineCoordinateCheck = await kibi(
      sandbox,
      ["check-generated", "--staged"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(
      baselineCoordinateCheck,
      0,
      "confirm the baseline symbols manifest is in canonical layout",
    );
    await assertGit(
      sandbox,
      ["commit", "-m", "authored Python baseline"],
      "commit the fixture base",
    );
    await assertGit(
      sandbox,
      ["switch", "-c", "feature/decorated-python"],
      "create generated-coordinate feature branch",
    );

    const sourcePath = join(sandbox.repoDir, DECORATOR_SOURCE_PATH);
    const symbolsPath = join(sandbox.repoDir, ".kb/symbols.yaml");
    const stagedSourceBytes = Buffer.from(DECORATOR_STAGED_SOURCE, "utf8");
    writeFileSync(sourcePath, stagedSourceBytes);
    const sourceStage = await stage(sandbox, [DECORATOR_SOURCE_PATH]);
    assertExit(sourceStage, 0, "stage the decorated Python declaration");

    // Partial decorator analysis only moves coordinates, which are derived
    // locally: the generated gate passes without any review record.
    const generatedPass = await kibi(sandbox, ["check-generated", "--staged"], {
      timeoutMs: COMMAND_TIMEOUT_MS,
    });
    assertExit(
      generatedPass,
      0,
      "generated gate needs no review for derived decorator coordinates",
    );

    // This fixture never enabled an impact policy, so a staged change to an
    // owned declaration keeps the existing staged check behavior.
    const noPolicyCheck = await kibi(
      sandbox,
      ["check", "--staged", "--format", "json"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    parseJsonObject(noPolicyCheck.stdout, "staged check without impact policy");
    assert.doesNotMatch(
      outputOf(noPolicyCheck),
      /Staged impact review failed|impact review record missing/i,
      "a project without an impact policy must not be held to impact review",
    );

    const coordinateSync = await kibi(
      sandbox,
      ["sync", "--refresh-symbol-coordinates"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(
      coordinateSync,
      0,
      "refresh only the authored decorated declaration coordinates",
    );
    assert.match(
      outputOf(coordinateSync),
      /Coordinate-only refresh for src\/decorated\.py; source analysis remains partial:/i,
      "coordinate sync must state that Python analysis remains partial",
    );
    assert.match(
      outputOf(coordinateSync),
      /Python decorators are not evaluated and may alter or synthesize declarations/i,
    );
    assert.deepEqual(readFileSync(sourcePath), stagedSourceBytes);
    const authoredBaseline = await assertGit(
      sandbox,
      ["show", "HEAD:.kb/symbols.yaml"],
      "read authored baseline symbols",
    );
    const declaredSymbolIds = (content: string): string[] =>
      [...content.matchAll(/\bid:\s*(SYM-[A-Z0-9-]+)/g)]
        .map((match) => match[1] as string)
        .sort();
    assert.deepEqual(
      declaredSymbolIds(readFileSync(symbolsPath, "utf8")),
      declaredSymbolIds(authoredBaseline),
      "coordinate refresh must retain authored identities without synthesizing symbol declarations",
    );

    const queried = await kibi(sandbox, [
      "query",
      "symbol",
      "--format",
      "json",
      "--id",
      DECORATOR_SYMBOL_ID,
    ]);
    assertExit(
      queried,
      0,
      "query authored Python coordinate through the installed CLI",
    );
    const queriedSymbols = objectArray(
      JSON.parse(queried.stdout) as unknown,
      "installed symbol query result",
    );
    assert.equal(queriedSymbols.length, 1);
    const queriedSymbol = queriedSymbols[0];
    assert.ok(queriedSymbol);
    assert.deepEqual(
      {
        id: queriedSymbol.id,
        sourceFile: queriedSymbol.sourceFile,
        sourceLine: queriedSymbol.sourceLine,
        sourceColumn: queriedSymbol.sourceColumn,
        sourceEndLine: queriedSymbol.sourceEndLine,
        sourceEndColumn: queriedSymbol.sourceEndColumn,
      },
      {
        id: DECORATOR_SYMBOL_ID,
        sourceFile: DECORATOR_SOURCE_PATH,
        sourceLine: 2,
        sourceColumn: 0,
        sourceEndLine: 3,
        sourceEndColumn: 22,
      },
    );

    // A force-staged coordinate cache is rejected without touching the
    // source, the index or HEAD.
    const forced = await run(
      "git",
      ["add", "-f", "--", ".kb/symbol-coordinates.yaml"],
      { cwd: sandbox.repoDir, env: sandbox.env, timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(forced, 0, "force-stage the derived coordinate cache");
    const forcedBeforeGate = await captureGateInputSnapshot(
      sandbox,
      sourcePath,
      "staged coordinate cache gate",
    );
    const forcedGate = await kibi(sandbox, ["check-generated", "--staged"], {
      timeoutMs: COMMAND_TIMEOUT_MS,
    });
    assert.notEqual(forcedGate.exitCode, 0);
    assert.match(
      outputOf(forcedGate),
      /symbol coordinates are derived locally and never committed/i,
    );
    await assertGateInputsPreserved(
      sandbox,
      sourcePath,
      forcedBeforeGate,
      "staged coordinate cache gate",
    );
  } finally {
    await sandbox.cleanup();
  }
}

async function runInstalledImpactPolicyWorkflow(
  tarballs: Tarballs,
): Promise<void> {
  const sandbox = createSandbox();
  try {
    await sandbox.install(tarballs);
    assertInstalledTarballProvenance(sandbox, tarballs);
    await sandbox.verifyKibiCliResolution();
    createRuntimeNetworkGuard(sandbox);

    const guardProbe = await run(
      "node",
      [
        "-e",
        `const assert = require("node:assert/strict"); const net = require("node:net"); assert.equal(globalThis.KIBI_E2E_NETWORK_GUARD, "active"); assert.throws(() => new net.Socket().connect(9, "127.0.0.1"), /network access is disabled/); assert.throws(() => fetch("https://example.invalid"), /network access is disabled/); process.stdout.write("active");`,
      ],
      { cwd: sandbox.repoDir, env: sandbox.env },
    );
    assertExit(guardProbe, 0, "offline runtime guard probe");
    assert.equal(guardProbe.stdout, "active");

    const api = await loadImpactApi(sandbox);
    await createBaseline(sandbox, api.semantic);

    writeFileSync(join(sandbox.repoDir, SOURCE_PATH), SOURCE_AFTER, "utf8");
    mkdirSync(join(sandbox.repoDir, "docs"), { recursive: true });
    writeFileSync(
      join(sandbox.repoDir, "docs/review-note.unclassified"),
      "A complete whole-file review is required for this unsupported note.\n",
      "utf8",
    );
    const initialStage = await stage(sandbox, [
      SOURCE_PATH,
      "docs/review-note.unclassified",
    ]);
    assertExit(initialStage, 0, "stage source and unsupported-note changes");

    await upsert(
      sandbox,
      requirementPayload(
        api.semantic,
        REQUIREMENT_IDS[0],
        "The first service behavior remains specified",
        "The first service function returns the revised value.",
      ),
    );
    await stageFixtureKnowledge(sandbox);
    const synced = await kibi(
      sandbox,
      ["sync", "--refresh-symbol-coordinates"],
      {
        timeoutMs: COMMAND_TIMEOUT_MS,
      },
    );
    assertExit(synced, 0, "sync first source and knowledge change");
    await stageFixtureKnowledge(sandbox);

    const missingReview = await kibi(
      sandbox,
      ["check", "--staged", "--format", "json"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(missingReview, 1, "missing impact review negative case");
    assert.match(outputOf(missingReview), /Staged impact review failed/i);
    assert.match(outputOf(missingReview), /impact review record missing/i);

    const incompleteReview = await prepareReview(sandbox, {
      verifyMcpParity: true,
    });
    assert.deepEqual(
      incompleteReview.prepared.scopedRequirementIdsByPath.get(SOURCE_PATH),
      [REQUIREMENT_IDS[0], REQUIREMENT_IDS[1]],
      "the source review must account for its complete baseline requirement set",
    );
    const incompleteRecord = {
      ...incompleteReview.record,
      files: incompleteReview.record.files.map((file) =>
        file.path === "docs/review-note.unclassified"
          ? { ...file, analysisReviews: [] }
          : file,
      ),
    };
    const reviewPath = join(sandbox.repoDir, ".kibi/impact-review.json");
    writeFileSync(
      reviewPath,
      `${JSON.stringify(incompleteRecord, null, 2)}\n`,
      "utf8",
    );
    const stagedIncomplete = await stage(sandbox, [".kibi/impact-review.json"]);
    assertExit(stagedIncomplete, 0, "stage incomplete unsupported review");
    const omittedUnsupported = await kibi(
      sandbox,
      ["check", "--staged", "--format", "json"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(
      omittedUnsupported,
      1,
      "policy review requires explicit unsupported-file evidence",
    );
    assert.match(
      outputOf(omittedUnsupported),
      /Unsupported side lacks one explicit whole-file review/i,
    );

    const partialAnalysis = incompleteReview;
    const unsupportedPath = partialAnalysis.prepared.files.find(
      (file) => file.path === "docs/review-note.unclassified",
    );
    assert.ok(
      unsupportedPath,
      "unsupported note must remain in complete impact inventory",
    );
    assert.equal(unsupportedPath.after?.analysis?.status, "unsupported");
    const supportedFileReview = partialAnalysis.record.files.find(
      (file) => file.path === "docs/review-note.unclassified",
    );
    assert.deepEqual(supportedFileReview?.analysisReviews, [
      {
        kind: "unsupported_review",
        side: "after",
        wholeFile: true,
        rationale:
          "The trusted policy permits a self-claimed human review of this unsupported text file; the entire captured file was considered.",
      },
    ]);
    // The public write operation turns the same decisions into the same
    // record, from the evidence it captures itself.
    const authored = await kibiInput(sandbox, "author-impact-review", {
      scope: { kind: "staged" },
      scopeFingerprint: partialAnalysis.record.scope.fingerprint,
      reviewer: { id: partialAnalysis.record.reviewer.id },
      reviewedAt: partialAnalysis.record.reviewedAt,
      files: partialAnalysis.record.files.map((file) => ({
        path: file.path,
        decision: file.decision,
        analysisReviews: file.analysisReviews,
      })),
    });
    assertExit(authored, 0, "write the impact review through the public CLI");
    assert.deepEqual(
      JSON.parse(readFileSync(reviewPath, "utf8")),
      JSON.parse(JSON.stringify(partialAnalysis.record)),
    );
    const stageValidReview = await stage(sandbox, [".kibi/impact-review.json"]);
    assertExit(stageValidReview, 0, "stage complete initial impact review");

    const ownershipNegative = await kibi(
      sandbox,
      ["check", "--staged", "--format", "json"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(ownershipNegative, 1, "unowned declaration negative case");
    const missingOwner = stagedViolations(ownershipNegative).filter(
      (violation) =>
        violation.file === SOURCE_PATH && violation.name === "newBehavior",
    );
    assert.equal(
      missingOwner.length,
      1,
      `staged validation must report the actual unowned declaration.\n${outputOf(ownershipNegative)}`,
    );
    assert.equal(missingOwner[0]?.currentLinks, 0);
    assert.equal(missingOwner[0]?.requiredLinks, 1);
    const sourceHashBeforeRepair = sourceHash(sandbox);

    await upsert(
      sandbox,
      requirementPayload(
        api.semantic,
        REQUIREMENT_IDS[2],
        "The new service behavior is specified",
        "The new service function returns the boolean value true.",
      ),
    );
    await upsert(sandbox, {
      type: "symbol",
      id: "SYM-IMPACT-ADDED",
      properties: {
        title: "newBehavior",
        status: "active",
        sourceFile: SOURCE_PATH,
        symbol_role: "behavioral",
      },
      relationships: [
        {
          type: "implements",
          from: "SYM-IMPACT-ADDED",
          to: REQUIREMENT_IDS[2],
        },
        { type: "covered_by", from: "SYM-IMPACT-ADDED", to: TEST_ID },
      ],
    });
    await upsert(sandbox, {
      type: "test",
      id: TEST_ID,
      properties: {
        title: "The installed CLI accepts only current impact evidence",
        status: "active",
        verification_scope: "end_to_end",
        verification_perspective: "consumer",
        proof_contract: {
          version: "kibi.proof-contract.v1",
          integration: TEST_INTEGRATION_ID,
          required_proofs: [{ symbol_id: TEST_SYMBOL_ID, target: "default" }],
          success_policy: "all_required_first_attempt",
        },
      },
      relationships: [
        { type: "validates", from: TEST_ID, to: REQUIREMENT_IDS[0] },
        { type: "validates", from: TEST_ID, to: REQUIREMENT_IDS[1] },
        { type: "validates", from: TEST_ID, to: REQUIREMENT_IDS[2] },
      ],
    });
    const repairedSync = await kibi(
      sandbox,
      ["sync", "--refresh-symbol-coordinates"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(
      repairedSync,
      0,
      "refresh coordinates after CLI ownership authoring",
    );
    await stageFixtureKnowledge(sandbox);
    assert.equal(
      sourceHash(sandbox),
      sourceHashBeforeRepair,
      "the ownership repair must not rewrite the reviewed source bytes",
    );

    const staleReview = await kibi(
      sandbox,
      ["check", "--staged", "--format", "json"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(staleReview, 1, "old review must fail after knowledge changes");
    assert.match(outputOf(staleReview), /Staged impact review failed/i);
    assert.match(outputOf(staleReview), /captured-knowledge binding is stale/i);

    const canonicalReview = await prepareReview(sandbox);
    assert.deepEqual(
      canonicalReview.prepared.scopedRequirementIdsByPath.get(SOURCE_PATH),
      [...REQUIREMENT_IDS].sort(),
      "updated review must partition every scoped requirement",
    );
    const sourceDecision = canonicalReview.record.files.find(
      (file) => file.path === SOURCE_PATH,
    )?.decision;
    assert.ok(sourceDecision?.kind === "impact");
    assert.equal(sourceDecision?.kind, "impact");
    assert.ok(sourceDecision.knowledge.state === "updated");
    assert.equal(sourceDecision?.knowledge.state, "updated");
    assert.deepEqual(
      sourceDecision.knowledge.entities.map((entity) => entity.entityId),
      [REQUIREMENT_IDS[2], REQUIREMENT_IDS[0]],
      "both changed requirements must be fingerprinted, including the newly authored owner",
    );
    assert.deepEqual(
      (sourceDecision.knowledge.stillCurrent ?? []).map(
        (item) => item.requirementId,
      ),
      [REQUIREMENT_IDS[1]],
      "the unchanged requirement must be explicitly accounted for",
    );
    assert.ok(
      (sourceDecision.knowledge.stillCurrent?.[0]?.rationale.trim().length ??
        0) > 0,
      "still-current partition requires a rationale",
    );
    writeFileSync(
      reviewPath,
      `${JSON.stringify(canonicalReview.record, null, 2)}\n`,
      "utf8",
    );
    const stageCanonicalReview = await stage(sandbox, [
      ".kibi/impact-review.json",
    ]);
    assertExit(
      stageCanonicalReview,
      0,
      "stage canonical repaired impact review",
    );

    const stagedSnapshot = api.snapshot.captureStagedSnapshot(sandbox.repoDir);
    const stagedConfig = api.maintenance.readSnapshotSourceConfig(
      stagedSnapshot,
      stagedSnapshot.baseTree,
    );
    const stagedService =
      api.maintenance.createMaintenanceSourceAnalysisService(
        sandbox.repoDir,
        stagedConfig,
      );
    const stagedAnalyses = await api.sourceAnalysis.analyzeSourceChanges(
      stagedSnapshot.inventory,
      stagedService,
    );
    const stagedEvaluation = api.evaluator.evaluateImpactReview(
      stagedSnapshot,
      {
        providerSetFingerprint: api.maintenance.fingerprintMaintenanceSourceSet(
          sandbox.repoDir,
          stagedConfig,
        ),
        evaluatorFingerprint: api.evaluator.fingerprintImpactEvaluator(),
        analyses: stagedAnalyses,
      },
    );
    assert.equal(
      stagedEvaluation.passed,
      true,
      JSON.stringify(stagedEvaluation),
    );
    assert.match(
      String(stagedEvaluation.scopeFingerprint),
      /^sha256:[0-9a-f]{64}$/,
    );

    const stagedPositive = await kibi(
      sandbox,
      ["check", "--staged", "--format", "json"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    assertExit(stagedPositive, 0, "canonical repaired staged check");
    assert.equal(stagedViolations(stagedPositive).length, 0);
    const positiveFileDiagnostics = stagedFileDiagnostics(stagedPositive);
    assert.equal(
      positiveFileDiagnostics.some(
        (diagnostic) => diagnostic.id === "staged_file_impact_review_needed",
      ),
      false,
      "a complete impact review resolves legacy staged-impact advisories",
    );
    assert.equal(
      positiveFileDiagnostics.some(
        (diagnostic) =>
          diagnostic.id === "staged_file_ownership_missing" &&
          diagnostic.path === ".kibi/impact-review.json",
      ),
      false,
      "the exact added/modified impact-review transport is not a source file",
    );
    assert.ok(
      positiveFileDiagnostics.some(
        (diagnostic) =>
          diagnostic.id === "staged_file_ownership_missing" &&
          diagnostic.path === "docs/review-note.unclassified",
      ),
      "suppressing the review transport must preserve unrelated file-ownership advisories",
    );

    const targetCommit = await assertGit(
      sandbox,
      ["rev-parse", "HEAD"],
      "read protected target commit",
    );
    await assertGit(
      sandbox,
      ["commit", "-m", "reviewed source change and canonical impact record"],
      "commit reviewed change normally",
    );
    const reviewedHead = await assertGit(
      sandbox,
      ["rev-parse", "HEAD"],
      "read reviewed commit",
    );

    const beforeReceipt = parseJson(
      await kibi(sandbox, ["status", "--format", "json"]),
      "status before proof receipt",
    );
    const beforeReceiptHash = beforeReceipt.proofSnapshot;
    assert.match(String(beforeReceiptHash), /^[0-9a-f]{64}$/);
    const reviewedSourceHash = sourceHash(sandbox);

    const proved = await kibi(sandbox, ["prove", "--test", TEST_ID], {
      timeoutMs: COMMAND_TIMEOUT_MS,
    });
    assertExit(
      proved,
      0,
      "canonical harmless fixture proof run and receipt ingest",
    );
    assert.match(outputOf(proved), /"applied"\s*:\s*true|"applied": true/);
    assert.equal(sourceHash(sandbox), reviewedSourceHash);
    const afterReceipt = parseJson(
      await kibi(sandbox, ["status", "--format", "json"]),
      "status after proof receipt",
    );
    assert.equal(
      afterReceipt.proofSnapshot,
      beforeReceiptHash,
      "canonical receipt append must preserve the projected workspace fingerprint",
    );

    const receiptStage = await stage(sandbox, [
      ".kb/tests/TEST-IMPACT-RECEIPT-CYCLE.md",
    ]);
    assertExit(
      receiptStage,
      0,
      "stage only the canonical proof receipt source",
    );
    await assertGit(
      sandbox,
      ["commit", "-m", "append canonical proof receipt"],
      "commit receipt-only source change normally",
    );
    const receiptHead = await assertGit(
      sandbox,
      ["rev-parse", "HEAD"],
      "read receipt-appended head commit",
    );

    const eventPath = join(sandbox.baseDir, "pull-request-event.json");
    const repository = "fixture/impact-review";
    writeFileSync(
      eventPath,
      `${JSON.stringify(
        {
          repository: { full_name: repository },
          pull_request: {
            base: {
              ref: "main",
              sha: targetCommit,
              repo: { full_name: repository },
            },
            head: { sha: receiptHead },
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await assertGit(
      sandbox,
      ["switch", "main"],
      "checkout protected target for PR gate",
    );
    const checkDiff = await run("node", [sandbox.kibiBin, "check-diff"], {
      cwd: sandbox.repoDir,
      env: {
        ...sandbox.env,
        GITHUB_EVENT_NAME: "pull_request_target",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_REPOSITORY: repository,
        KIBI_IMPACT_TRUSTED_TARGET_REF: "refs/heads/main",
        GITHUB_SHA: targetCommit,
      },
      timeoutMs: COMMAND_TIMEOUT_MS,
    });
    assertExit(checkDiff, 0, "installed trusted aggregate PR impact gate");
    const diffResult = parseJsonObject(
      checkDiff.stdout,
      "installed check-diff result",
    );
    assert.equal(diffResult.status, "passed", checkDiff.stdout);
    assert.equal(diffResult.reviewerAuthority, "self-claimed-local");
    assert.equal(
      diffResult.scopeFingerprint,
      stagedEvaluation.scopeFingerprint,
      "the staged review and PR diff gate must bind the same captured source/knowledge bytes after receipt-only append",
    );
    assert.notEqual(reviewedHead, receiptHead);

    // A pull request that edits the impact policy is refused by the trusted
    // gate instead of being judged by its own candidate policy.
    await assertGit(
      sandbox,
      ["switch", "-c", "feature/impact-policy-change", receiptHead],
      "branch a candidate policy change from the reviewed head",
    );
    const policyPath = join(sandbox.repoDir, ".kibi/impact-policy.json");
    const candidatePolicy = parseJsonObject(
      readFileSync(policyPath, "utf8"),
      "trusted impact policy",
    );
    writeFileSync(
      policyPath,
      `${JSON.stringify({ ...candidatePolicy, notApplicablePaths: ["src"] }, null, 2)}\n`,
      "utf8",
    );
    assertExit(
      await stage(sandbox, [".kibi/impact-policy.json"]),
      0,
      "stage the candidate policy change",
    );
    await assertGit(
      sandbox,
      ["commit", "-m", "loosen the impact policy in the candidate"],
      "commit the candidate policy change",
    );
    const policyHead = await assertGit(
      sandbox,
      ["rev-parse", "HEAD"],
      "read the candidate policy head",
    );
    const policyEventPath = join(
      sandbox.baseDir,
      "policy-change-pull-request-event.json",
    );
    writeFileSync(
      policyEventPath,
      `${JSON.stringify(
        {
          repository: { full_name: repository },
          pull_request: {
            base: {
              ref: "main",
              sha: targetCommit,
              repo: { full_name: repository },
            },
            head: { sha: policyHead },
          },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    await assertGit(
      sandbox,
      ["switch", "main"],
      "return to the protected target for the policy-change gate",
    );
    const policyChangeGate = await run(
      "node",
      [sandbox.kibiBin, "check-diff"],
      {
        cwd: sandbox.repoDir,
        env: {
          ...sandbox.env,
          GITHUB_EVENT_NAME: "pull_request_target",
          GITHUB_EVENT_PATH: policyEventPath,
          GITHUB_REPOSITORY: repository,
          KIBI_IMPACT_TRUSTED_TARGET_REF: "refs/heads/main",
          GITHUB_SHA: targetCommit,
        },
        timeoutMs: COMMAND_TIMEOUT_MS,
      },
    );
    assertExit(
      policyChangeGate,
      1,
      "trusted gate refuses a candidate that edits the impact policy",
    );
    assert.match(
      outputOf(policyChangeGate),
      /Impact policy changes must be merged to the protected target separately before reviewed changes/,
    );

    writeFileSync(
      join(sandbox.repoDir, "src/malformed.ts"),
      "export function broken( {\r\n",
      "utf8",
    );
    const malformedStage = await stage(sandbox, ["src/malformed.ts"]);
    assertExit(malformedStage, 0, "stage malformed parser regression input");
    const malformedSnapshot = api.snapshot.captureStagedSnapshot(
      sandbox.repoDir,
    );
    const malformedConfig = api.maintenance.readSnapshotSourceConfig(
      malformedSnapshot,
      malformedSnapshot.baseTree,
    );
    const malformedService =
      api.maintenance.createMaintenanceSourceAnalysisService(
        sandbox.repoDir,
        malformedConfig,
      );
    const malformedAnalyses = await api.sourceAnalysis.analyzeSourceChanges(
      malformedSnapshot.inventory,
      malformedService,
    );
    const malformedResult = malformedAnalyses.get("src/malformed.ts")?.after;
    assert.ok(
      malformedResult,
      "installed builtin analyzer did not inspect malformed bytes",
    );
    assert.equal(malformedResult.status, "partial");
    assert.ok((malformedResult.diagnostics?.length ?? 0) > 0);
    assert.ok(malformedResult.uncoveredRanges.length > 0);
    const malformedPreparation = await kibiInput(
      sandbox,
      "prepare-impact-review",
      { scope: { kind: "staged" } },
    );
    assertExit(
      malformedPreparation,
      1,
      "reject malformed source during public impact-review preparation",
    );
    assert.match(
      outputOf(malformedPreparation),
      /a parser, syntax, timeout or integrity diagnostic affects the whole file/i,
      "syntax-derived partial output must remain non-waivable under the explicit unsupported-review policy",
    );

    await assertSnapshotAndAnalysisGateContracts(sandbox);

    assertExplicitMigrationDocumentation();
  } finally {
    await sandbox.cleanup();
  }
}

type GateRange = Readonly<{ startLine: number; endLine: number }>;
type GateInput = Readonly<{
  status: "ok" | "partial" | "unsupported" | "failed";
  diagnosticCodes: readonly string[];
  uncoveredRanges: readonly (GateRange & Readonly<{ reason: string }>)[];
}>;
type InstalledSnapshot = Readonly<{
  headTree: string;
  inventory: readonly Readonly<{ path: string; content?: string }>[];
  assertUnchanged: () => void;
}>;

/**
 * Change snapshots and the analysis gate, through the installed modules: a
 * staged snapshot is one tree written from the index, so a working-tree edit
 * never enters it and a later index change is detected; a revision diff
 * resolves the explicit base and head; failed analysis and non-local gaps
 * block only on the after side.
 */
async function assertSnapshotAndAnalysisGateContracts(
  sandbox: TestSandbox,
): Promise<void> {
  const snapshots = (await installedModule(
    sandbox,
    "traceability/git-change-snapshot.js",
  )) as Readonly<{
    captureStagedSnapshot: (repoDir: string) => InstalledSnapshot;
    captureDiffSnapshot: (
      repoDir: string,
      base: string,
      head: string,
    ) => InstalledSnapshot;
  }>;
  const indexSnapshot = snapshots.captureStagedSnapshot(sandbox.repoDir);
  writeFileSync(
    join(sandbox.repoDir, "src/malformed.ts"),
    "export function unstagedWorkingTreeEdit(): void {}\n",
    "utf8",
  );
  const afterWorkingTreeEdit = snapshots.captureStagedSnapshot(sandbox.repoDir);
  assert.equal(
    afterWorkingTreeEdit.headTree,
    indexSnapshot.headTree,
    "an unstaged working-tree edit must not change the staged snapshot tree",
  );
  assert.doesNotMatch(
    afterWorkingTreeEdit.inventory.find(
      (entry) => entry.path === "src/malformed.ts",
    )?.content ?? "",
    /unstagedWorkingTreeEdit/,
    "the staged snapshot must inventory index objects, not working-tree bytes",
  );
  indexSnapshot.assertUnchanged();
  const restage = await stage(sandbox, ["src/malformed.ts"]);
  assertExit(restage, 0, "stage the working-tree edit");
  assert.throws(
    () => indexSnapshot.assertUnchanged(),
    /Git index or HEAD changed during staged analysis/,
    "a staged snapshot must detect an index change made after capture",
  );
  const sameRevision = snapshots.captureDiffSnapshot(
    sandbox.repoDir,
    "HEAD",
    "HEAD",
  );
  assert.equal(
    sameRevision.inventory.length,
    0,
    "a revision diff between identical explicit revisions has no changes",
  );
  assert.throws(
    () =>
      snapshots.captureDiffSnapshot(
        sandbox.repoDir,
        "HEAD",
        "no-such-revision-for-kibi",
      ),
    "a revision diff must refuse a head revision that does not resolve",
  );

  const gate = (await installedModule(
    sandbox,
    "traceability/analysis-gate.js",
  )) as Readonly<{
    analysisObligation: (
      side: "before" | "after",
      analysis: GateInput,
      hunks: readonly Readonly<{ start: number; end: number }>[],
    ) => Readonly<{ kind: string; reason?: string }>;
  }>;
  const failed: GateInput = {
    status: "failed",
    diagnosticCodes: ["PROVIDER_CRASHED"],
    uncoveredRanges: [],
  };
  const syntaxGap: GateInput = {
    status: "partial",
    diagnosticCodes: ["SYNTAX_ERROR"],
    uncoveredRanges: [{ startLine: 1, endLine: 1, reason: "syntax error" }],
  };
  const localGap: GateInput = {
    status: "partial",
    diagnosticCodes: [],
    uncoveredRanges: [{ startLine: 10, endLine: 12, reason: "decorator" }],
  };
  assert.equal(
    gate.analysisObligation("after", failed, []).kind,
    "blocked",
    "failed after-side analysis must block",
  );
  assert.equal(
    gate.analysisObligation("after", syntaxGap, [{ start: 40, end: 41 }]).kind,
    "blocked",
    "a non-local after-side gap must block even away from the changed lines",
  );
  assert.equal(
    gate.analysisObligation("after", localGap, [{ start: 1, end: 2 }]).kind,
    "none",
    "a local after-side gap away from the changed lines does not block",
  );
  for (const analysis of [failed, syntaxGap, localGap]) {
    assert.deepEqual(
      gate.analysisObligation("before", analysis, [{ start: 1, end: 12 }]),
      { kind: "none" },
      `a before-side ${analysis.status} analysis must stay informational`,
    );
  }
}

function assertExplicitMigrationDocumentation(): void {
  const migration = readFileSync(
    join(REPOSITORY_ROOT, "documentation/impact-review-stage-e.md"),
    "utf8",
  );
  assert.match(migration, /initial migration is explicit/i);
  assert.match(
    migration,
    /merge this policy to the protected target in a separate change before enabling/i,
  );

  const example = join(
    REPOSITORY_ROOT,
    "documentation/examples/kibi-impact-gate.yml",
  );
  assert.equal(
    existsSync(example),
    true,
    "the documented workflow example should remain available",
  );
  const workflows = join(REPOSITORY_ROOT, ".github/workflows");
  const activeWorkflowText = existsSync(workflows)
    ? readdirSync(workflows)
        .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
        .map((name) => readFileSync(join(workflows, name), "utf8"))
        .join("\n")
    : "";
  assert.doesNotMatch(
    activeWorkflowText,
    /documentation\/examples\/kibi-impact-gate\.yml/,
    "the sample trusted workflow must remain inactive until separately adopted",
  );
}

// executable_for TEST-impact-policy-stage-e-installed-e2e
export async function runInstalledImpactPolicyE2E(
  tarballs: Tarballs,
): Promise<void> {
  await runInstalledImpactPolicyWorkflow(tarballs);
  await runInstalledDerivedCoordinateWorkflow(tarballs);
}

if (RUN_NODE_TEST_SUITE) {
  describe("Packed installed Stage E impact review lifecycle", () => {
    let tarballs: Tarballs;

    before(
      async () => {
        assert.ok(
          checkPrologAvailable(),
          "SWI-Prolog is required for the installed CLI impact-review workflow",
        );
        tarballs = await packAll();
      },
      { timeout: 300_000 },
    );

    it(
      "keeps exact staged and trusted-diff impact evidence through ownership repair and canonical receipt append",
      { timeout: 900_000 },
      async () => runInstalledImpactPolicyE2E(tarballs),
    );
  });
}
