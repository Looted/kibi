/*
 * E2E: externally observable capability-plugin behavior.
 *
 * REQ-capability-plugin-observable-behavior-v2 — activation is explicit,
 * undeclared/path/global packages are rejected, inactive plugins are not
 * imported, builtin-only is the default, replace/augment/shadow follow the
 * documented contract, maintenance operations do not import third-party
 * plugins, Jev is absent from the default dependency graph, and Jev
 * configuration or provider failure stays local to the provider.
 *
 * Run via `bun run documentation/tests/e2e/capability-plugins.e2e.ts`.
 */
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { doctorCommand } from "../../../packages/cli/src/commands/doctor.ts";
import { analyzeSemanticAdvisorInputWithPlugins } from "../../../packages/cli/src/operations/semantic-advisor/plugin-orchestration.ts";
import {
  CapabilityRegistry,
  allowsExternalSemanticClassifier,
  assertBarePackageName,
  composeSemanticClassification,
  describeConfiguredCapabilityPlugins,
  hasDeclaredProjectDependency,
  isProjectScopedPackage,
  loadPluginPackage,
  publicCapabilityStamp,
  readProjectKibiConfig,
} from "../../../packages/cli/src/plugins/index.ts";
import { createStubBuiltinPlugin } from "../../../packages/cli/src/plugins/registry.ts";
import { recordCaseWitness } from "../../../packages/cli/src/public/proof-certificates.ts";
import {
  createBuiltinOntologyPack,
  createBuiltinSemanticClassifier,
  createBuiltinTsMorphSymbolExtractorV2,
} from "../../../packages/plugin-builtin/src/index.ts";
import {
  JEV_DEFAULT_MODEL,
  JEV_MAX_TIMEOUT_MS,
  JevProviderError,
  createJevSemanticClassifier,
  kibiPlugin,
  resolveJevModel,
  resolveJevTimeoutMs,
} from "../../../packages/plugin-jev/src/index.ts";
const SEMANTIC_CLASSIFIER_CAPABILITY_ID = "kibi.semantic-classifier.v1";

function assert(condition: unknown, message: string): void {
  if (!condition) {
    console.error(`E2E FAILURE: ${message}`);
    process.exit(1);
  }
}

const REPO_ROOT = join(import.meta.dir, "../../..");
const root = mkdtempSync(join(tmpdir(), "kibi-capability-plugins-"));
const originalCwd = process.cwd();
const originalWorkspace = process.env.KIBI_WORKSPACE;
const originalModel = process.env.KIBI_JEV_MODEL;
const originalTimeout = process.env.KIBI_JEV_TIMEOUT_MS;
const WORKSPACE_ENV_KEYS = [
  "KIBI_WORKSPACE",
  "KIBI_PROJECT_ROOT",
  "KIBI_ROOT",
] as const;

function pinKibiWorkspace(workspaceRoot: string): () => void {
  const previous = WORKSPACE_ENV_KEYS.map(
    (key) => [key, process.env[key]] as const,
  );
  for (const key of WORKSPACE_ENV_KEYS) process.env[key] = workspaceRoot;
  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    }
  };
}

function restoreWorkspace(): void {
  if (originalWorkspace === undefined) {
    // biome-ignore lint/performance/noDelete: unset must remove the key; assigning undefined stringifies it.
    delete process.env.KIBI_WORKSPACE;
  } else process.env.KIBI_WORKSPACE = originalWorkspace;
}

function restoreEnv(): void {
  restoreWorkspace();
  if (originalModel === undefined) {
    // biome-ignore lint/performance/noDelete: unset must remove the key; assigning undefined stringifies it.
    delete process.env.KIBI_JEV_MODEL;
  } else process.env.KIBI_JEV_MODEL = originalModel;
  if (originalTimeout === undefined) {
    // biome-ignore lint/performance/noDelete: unset must remove the key; assigning undefined stringifies it.
    delete process.env.KIBI_JEV_TIMEOUT_MS;
  } else process.env.KIBI_JEV_TIMEOUT_MS = originalTimeout;
}

try {
  const dependencyNames = (relativePath: string): string[] => {
    const manifest = JSON.parse(
      readFileSync(join(REPO_ROOT, relativePath), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return [
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.optionalDependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
      ...Object.keys(manifest.devDependencies ?? {}),
    ];
  };
  for (const relativePath of [
    "packages/cli/package.json",
    "packages/mcp/package.json",
    "packages/runtime/package.json",
  ]) {
    const names = dependencyNames(relativePath);
    assert(
      !names.includes("@getkibi/plugin-jev") &&
        !names.includes("@typesafe-ai/sdk"),
      `${relativePath} must not depend on optional Jev`,
    );
  }
  assert(
    dependencyNames("packages/cli/package.json").includes(
      "@getkibi/plugin-builtin",
    ),
    "kibi-cli keeps the builtin plugin",
  );

  assert(
    readProjectKibiConfig(root).plugins === undefined,
    "missing package.json is builtin-only",
  );
  assert(
    describeConfiguredCapabilityPlugins(root).length === 0,
    "missing package.json describes no plugins",
  );
  // No plugin at all: zero replace providers for the capability, accepted.
  recordCaseWitness({
    version: "kibi.case-witness.v1",
    test_id: "TEST-e2e-capability-plugins",
    subject: "kibi.capability_plugins.providers",
    property: "replace_providers_per_capability",
    value: 0,
    outcome: "success",
  });

  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      dependencies: { "example-capability-plugin": "1.2.3" },
      kibi: {
        plugins: [
          {
            package: "../evil",
            capabilities: {
              [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "augment" },
            },
          },
        ],
      },
    }),
  );
  let pathRejected = false;
  try {
    readProjectKibiConfig(root);
  } catch (error) {
    pathRejected =
      error instanceof Error && /bare package name/.test(error.message);
  }
  assert(pathRejected, "path packages are rejected at config validation");
  let bareRejected = false;
  try {
    assertBarePackageName("./relative");
  } catch {
    bareRejected = true;
  }
  assert(bareRejected, "assertBarePackageName rejects relative paths");
  assert(
    isProjectScopedPackage(
      root,
      "left-pad",
      "/usr/lib/node_modules/left-pad",
    ) === false,
    "global packages are outside the project scope",
  );

  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      kibi: {
        plugins: [
          {
            package: "example-capability-plugin",
            capabilities: {
              [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "augment" },
            },
          },
        ],
      },
    }),
  );
  assert(
    hasDeclaredProjectDependency(root, "example-capability-plugin") === false,
    "activation without a declared dependency is not declared",
  );
  assert(
    describeConfiguredCapabilityPlugins(root)[0]?.declared === false,
    "doctor rows report undeclared packages",
  );
  process.chdir(root);
  const undeclaredDoctorLogs: string[] = [];
  const undeclaredOriginalLog = console.log;
  console.log = (...args: unknown[]) => {
    undeclaredDoctorLogs.push(args.map(String).join(" "));
  };
  const restoreUndeclaredWorkspace = pinKibiWorkspace(root);
  try {
    await doctorCommand({ format: "json" });
  } finally {
    restoreUndeclaredWorkspace();
    console.log = undeclaredOriginalLog;
    process.chdir(originalCwd);
    restoreWorkspace();
  }
  const undeclaredDoctor = JSON.parse(undeclaredDoctorLogs[0] ?? "{}") as {
    checks?: Array<{
      name: string;
      passed?: boolean;
      message: string;
      remediation?: string;
    }>;
  };
  const undeclaredPluginCheck = undeclaredDoctor.checks?.find(
    (check) => check.name === "Capability plugins",
  );
  assert(
    undeclaredPluginCheck?.passed === false &&
      undeclaredPluginCheck.message ===
        "example-capability-plugin kibi.semantic-classifier.v1 augment declared=no" &&
      undeclaredPluginCheck.remediation ===
        "Add the configured plugin package to dependencies, devDependencies, or optionalDependencies, or remove the kibi.plugins activation entry.",
    `kibi doctor fails configured plugins that are not declared dependencies; actual check=${JSON.stringify(undeclaredPluginCheck)}`,
  );
  let undeclared = false;
  try {
    await loadPluginPackage(root, "example-capability-plugin");
  } catch (error) {
    undeclared =
      error instanceof Error &&
      /UNDECLARED_DEPENDENCY|must be listed/.test(error.message);
  }
  assert(undeclared, "undeclared packages are not loaded");

  let inactiveLoads = 0;
  const inactive = new CapabilityRegistry({
    workspaceRoot: root,
    projectConfig: {},
    builtinFactory: () => createStubBuiltinPlugin(),
    loadPlugin: async () => {
      inactiveLoads += 1;
      throw new Error("inactive plugin was imported");
    },
  });
  await inactive.resolveSemanticClassifiers();
  assert(
    inactiveLoads === 0,
    "installed-but-inactive plugins are not imported",
  );

  const pluginRoot = join(root, "node_modules", "example-capability-plugin");
  mkdirSync(pluginRoot, { recursive: true });
  writeFileSync(
    join(pluginRoot, "package.json"),
    JSON.stringify({
      name: "example-capability-plugin",
      version: "1.2.3",
      type: "module",
      main: "index.js",
    }),
  );
  writeFileSync(
    join(pluginRoot, "index.js"),
    `export const kibiPlugin = {
      apiVersion: "kibi.plugin.v1",
      id: "example-capability-plugin",
      version: "1.2.3",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        semanticClassifier: {
          id: "example.classifier",
          model: "example-model",
          async classify(input) {
            return {
              decisions: input.propositions.map((proposition) => ({
                claimKey: proposition.claimKey,
                lane: "predicate",
                confidence: 0.8,
                ambiguity: { ambiguous: false, confidence: 0.1 },
              })),
            };
          },
        },
      },
    };
`,
  );
  const shadowRoot = join(root, "node_modules", "example-shadow-plugin");
  mkdirSync(shadowRoot, { recursive: true });
  writeFileSync(
    join(shadowRoot, "package.json"),
    JSON.stringify({
      name: "example-shadow-plugin",
      version: "9.9.9",
      type: "module",
      main: "index.js",
    }),
  );
  writeFileSync(
    join(shadowRoot, "index.js"),
    `export const kibiPlugin = {
      apiVersion: "kibi.plugin.v1",
      id: "example-shadow-plugin",
      version: "9.9.9",
      permissions: { network: true, metered: true, secrets: [] },
      capabilities: {
        semanticClassifier: {
          id: "example.shadow",
          model: "shadow-model",
          async classify(input) {
            return {
              decisions: input.propositions.map((proposition) => ({
                claimKey: proposition.claimKey,
                lane: "rule",
                confidence: 0.2,
              })),
            };
          },
        },
      },
    };
`,
  );
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      dependencies: {
        "example-capability-plugin": "1.2.3",
        "example-shadow-plugin": "9.9.9",
      },
      kibi: {
        plugins: [
          {
            package: "example-capability-plugin",
            capabilities: {
              [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "augment" },
            },
          },
          {
            package: "example-shadow-plugin",
            capabilities: {
              [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "shadow" },
            },
          },
        ],
      },
    }),
  );
  const described = describeConfiguredCapabilityPlugins(root);
  assert(
    described.length === 2 &&
      described[0]?.package === "example-capability-plugin" &&
      described[0]?.mode === "augment" &&
      described[0]?.declared === true &&
      described[1]?.mode === "shadow",
    "configured plugins are described from package.json",
  );

  const active = new CapabilityRegistry({
    workspaceRoot: root,
    builtinFactory: () => createStubBuiltinPlugin(),
  });
  const resolution = await active.resolveSemanticClassifiers();
  const composed = await composeSemanticClassification(
    resolution,
    {
      propositions: [
        { claimKey: "c1", statement: "Users must own their records" },
      ],
    },
    { operationName: "kb_compile_intent" },
  );
  assert(
    composed.decisions[0]?.lane === "predicate",
    "augment supplies a lane when builtin abstains",
  );
  assert(
    composed.shadowComparisons[0]?.decisions[0]?.lane === "rule",
    "shadow comparison is recorded",
  );
  assert(
    composed.decisions.every((decision) => decision.lane !== "rule"),
    "shadow cannot change the canonical lane",
  );
  const rawStamp = composed.stamps.find(
    (entry) => entry.pluginId === "example-capability-plugin",
  );
  assert(rawStamp !== undefined, "augment stamp is present");
  const stamp = publicCapabilityStamp(rawStamp);
  assert(stamp.pluginVersion === "1.2.3", "stamp includes the package version");
  assert(stamp.model === "example-model", "stamp includes the effective model");
  assert(
    stamp.external === true && stamp.network === false,
    "stamp includes trust flags",
  );

  const blocked = await composeSemanticClassification(
    resolution,
    {
      propositions: [
        { claimKey: "c1", statement: "Users must own their records" },
      ],
    },
    { operationName: "kb_check" },
  );
  assert(
    blocked.decisions[0]?.lane !== "predicate" &&
      blocked.shadowComparisons.length === 0,
    "maintenance composition does not invoke external classifiers",
  );

  let ensureCalls = 0;
  await analyzeSemanticAdvisorInputWithPlugins(
    {
      payload: {
        type: "req",
        id: "REQ-E2E-PLUGIN",
        properties: {
          title: "Preview",
          status: "open",
          source: "e2e",
          semantic_text: "Users must own their records.",
        },
      },
    },
    {
      operationName: "kb_check",
      ensurePlugins: async () => {
        ensureCalls += 1;
        return active;
      },
    },
  );
  assert(ensureCalls === 0, "maintenance operations do not import plugins");
  for (const operationName of [
    "kb_sync",
    "kb_status",
    "kb_upsert",
    "kb_suggest_predicates",
    "kb_model_requirement",
  ]) {
    assert(
      allowsExternalSemanticClassifier(operationName) === false,
      `${operationName} is not an external classifier operation`,
    );
  }
  assert(
    allowsExternalSemanticClassifier("kb_semantic_advisor") &&
      allowsExternalSemanticClassifier("kb_compile_intent") &&
      allowsExternalSemanticClassifier("kb_plan_bootstrap"),
    "advisor, compile-intent, and offline bootstrap remain the classifier allowlist",
  );

  const driftedRoot = join(root, "node_modules", "example-drifted-plugin");
  mkdirSync(driftedRoot, { recursive: true });
  writeFileSync(
    join(driftedRoot, "package.json"),
    JSON.stringify({
      name: "example-drifted-plugin",
      version: "1.0.0",
      type: "module",
      main: "index.js",
    }),
  );
  writeFileSync(
    join(driftedRoot, "index.js"),
    `export const kibiPlugin = {
      apiVersion: "kibi.plugin.v1",
      id: "example-drifted-plugin",
      version: "2.0.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        semanticClassifier: {
          id: "example.drifted",
          model: "drifted-model",
          async classify() {
            return { decisions: [] };
          },
        },
      },
    };
`,
  );
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      dependencies: { "example-drifted-plugin": "1.0.0" },
    }),
  );
  let versionDriftRefused = false;
  try {
    await loadPluginPackage(root, "example-drifted-plugin");
  } catch (error) {
    versionDriftRefused =
      error instanceof Error &&
      (error as Error & { code?: string }).code === "PLUGIN_VERSION_MISMATCH";
  }
  assert(
    versionDriftRefused,
    "an exported provider version that differs from the resolved package version is refused",
  );

  const replaceRoot = join(root, "node_modules", "example-replace-plugin");
  mkdirSync(replaceRoot, { recursive: true });
  writeFileSync(
    join(replaceRoot, "package.json"),
    JSON.stringify({
      name: "example-replace-plugin",
      version: "2.0.0",
      type: "module",
      main: "index.js",
    }),
  );
  writeFileSync(
    join(replaceRoot, "index.js"),
    `export const kibiPlugin = {
      apiVersion: "kibi.plugin.v1",
      id: "example-replace-plugin",
      version: "2.0.0",
      permissions: { network: true, metered: true, secrets: [] },
      capabilities: {
        semanticClassifier: {
          id: "example.replace",
          model: "replace-model",
          async classify() {
            const error = new Error("provider down");
            error.code = "network";
            error.model = "replace-model";
            throw error;
          },
        },
      },
    };
`,
  );
  const replaceRegistry = new CapabilityRegistry({
    workspaceRoot: root,
    builtinFactory: () => createStubBuiltinPlugin(),
    projectConfig: {
      plugins: [
        {
          package: "example-replace-plugin",
          capabilities: {
            [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "replace" },
          },
        },
      ],
    },
    loadPlugin: async () => loadPluginPackage(root, "example-replace-plugin"),
  });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      dependencies: { "example-replace-plugin": "2.0.0" },
    }),
  );
  const replaced = await composeSemanticClassification(
    await replaceRegistry.resolveSemanticClassifiers(),
    {
      propositions: [
        { claimKey: "c1", statement: "Users must own their records" },
      ],
    },
    { operationName: "kb_semantic_advisor" },
  );
  assert(
    replaced.fallbackUsed === true,
    "replace failure falls back to builtin",
  );
  // One replace provider for a capability is the bound of the claim: accepted.
  recordCaseWitness({
    version: "kibi.case-witness.v1",
    test_id: "TEST-e2e-capability-plugins",
    subject: "kibi.capability_plugins.providers",
    property: "replace_providers_per_capability",
    value: 1,
    outcome: "success",
  });
  assert(
    replaced.diagnostics.some(
      (diagnostic) =>
        diagnostic.model === "replace-model" &&
        diagnostic.code === "network" &&
        !diagnostic.message.includes("TYPESAFE_API_KEY"),
    ),
    "fallback diagnostics include the model and not credentials",
  );

  // A second package asking to replace the same capability is refused: a
  // capability has at most one replace provider.
  const secondReplaceRoot = join(
    root,
    "node_modules",
    "example-second-replace-plugin",
  );
  mkdirSync(secondReplaceRoot, { recursive: true });
  writeFileSync(
    join(secondReplaceRoot, "package.json"),
    JSON.stringify({
      name: "example-second-replace-plugin",
      version: "1.0.0",
      type: "module",
      main: "index.js",
    }),
  );
  writeFileSync(
    join(secondReplaceRoot, "index.js"),
    `export const kibiPlugin = {
      apiVersion: "kibi.plugin.v1",
      id: "example-second-replace-plugin",
      version: "1.0.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        semanticClassifier: {
          id: "example.second-replace",
          model: "second-replace-model",
          async classify() {
            return { decisions: [] };
          },
        },
      },
    };
`,
  );
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      dependencies: {
        "example-replace-plugin": "2.0.0",
        "example-second-replace-plugin": "1.0.0",
      },
    }),
  );
  let secondReplaceRefused = false;
  let secondReplaceClassified = false;
  try {
    const doubleReplaceRegistry = new CapabilityRegistry({
      workspaceRoot: root,
      builtinFactory: () => createStubBuiltinPlugin(),
      projectConfig: {
        plugins: [
          "example-replace-plugin",
          "example-second-replace-plugin",
        ].map((pluginPackage) => ({
          package: pluginPackage,
          capabilities: {
            [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "replace" as const },
          },
        })),
      },
      loadPlugin: async (_workspaceRoot: string, pluginPackage: string) =>
        loadPluginPackage(root, pluginPackage),
    });
    await doubleReplaceRegistry.resolveSemanticClassifiers();
    secondReplaceClassified = true;
  } catch (error) {
    secondReplaceRefused =
      error instanceof Error &&
      error.message.includes(
        `At most one replace provider is allowed for ${SEMANTIC_CLASSIFIER_CAPABILITY_ID}`,
      ) &&
      error.message.includes("example-second-replace-plugin");
  }
  assert(
    secondReplaceRefused && !secondReplaceClassified,
    "a second replace provider for the same capability is refused",
  );
  recordCaseWitness({
    version: "kibi.case-witness.v1",
    test_id: "TEST-e2e-capability-plugins",
    subject: "kibi.capability_plugins.providers",
    property: "replace_providers_per_capability",
    value: 2,
    outcome: "rejection",
  });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      dependencies: { "example-replace-plugin": "2.0.0" },
    }),
  );

  // biome-ignore lint/performance/noDelete: unset must remove the key; assigning undefined stringifies it.
  delete process.env.KIBI_JEV_MODEL;
  // biome-ignore lint/performance/noDelete: unset must remove the key; assigning undefined stringifies it.
  delete process.env.KIBI_JEV_TIMEOUT_MS;
  assert(
    kibiPlugin.apiVersion === "kibi.plugin.v1",
    "Jev named export loads offline",
  );
  assert(
    resolveJevModel(undefined) === JEV_DEFAULT_MODEL,
    "default model is jev-latest",
  );
  assert(JEV_MAX_TIMEOUT_MS === 120_000, "timeout bound stays 120000ms");
  let factoryCalls = 0;
  const lazy = createJevSemanticClassifier({
    clientFactory: () => {
      factoryCalls += 1;
      throw new Error("client constructed");
    },
  });
  assert(
    factoryCalls === 0 && lazy.model === JEV_DEFAULT_MODEL,
    "construction does not call the client",
  );
  process.env.KIBI_JEV_MODEL = "env-model";
  process.env.KIBI_JEV_TIMEOUT_MS = "nope";
  let malformed = false;
  try {
    createJevSemanticClassifier({ model: "explicit-model" });
  } catch (error) {
    malformed =
      error instanceof JevProviderError &&
      error.code === "malformed" &&
      error.model === "explicit-model" &&
      error.message.includes(String(JEV_MAX_TIMEOUT_MS));
  }
  assert(
    malformed,
    "malformed KIBI_JEV_TIMEOUT_MS fails with the effective model",
  );
  for (const outOfRange of ["0", String(JEV_MAX_TIMEOUT_MS + 1)]) {
    process.env.KIBI_JEV_TIMEOUT_MS = outOfRange;
    let refused = false;
    let clientCalls = 0;
    try {
      createJevSemanticClassifier({
        model: "explicit-model",
        clientFactory: () => {
          clientCalls += 1;
          throw new Error("client constructed");
        },
      });
    } catch (error) {
      refused =
        error instanceof JevProviderError &&
        error.code === "malformed" &&
        error.model === "explicit-model" &&
        error.message.includes(String(JEV_MAX_TIMEOUT_MS));
    }
    assert(
      refused && clientCalls === 0,
      `KIBI_JEV_TIMEOUT_MS=${outOfRange} outside 1..${JEV_MAX_TIMEOUT_MS} fails before any client call`,
    );
    recordCaseWitness({
      version: "kibi.case-witness.v1",
      test_id: "TEST-e2e-capability-plugins",
      subject: "kibi.plugin.jev",
      property: "timeout_ms",
      value: Number(outOfRange),
      outcome: "rejection",
      // The bound the value breaks: at least 1, or at most the maximum.
      fact:
        Number(outOfRange) < 1
          ? "FACT-PRED-4F2880B080A3"
          : "FACT-PRED-61EC1F54D4EB",
    });
  }
  process.env.KIBI_JEV_TIMEOUT_MS = "1500";
  assert(resolveJevTimeoutMs(4000) === 4000, "programmatic timeout wins");
  for (const fact of ["FACT-PRED-4F2880B080A3", "FACT-PRED-61EC1F54D4EB"]) {
    recordCaseWitness({
      version: "kibi.case-witness.v1",
      test_id: "TEST-e2e-capability-plugins",
      subject: "kibi.plugin.jev",
      property: "timeout_ms",
      value: 4000,
      outcome: "success",
      fact,
    });
  }
  assert(
    resolveJevModel("") === "env-model",
    "blank programmatic model is unset",
  );

  process.chdir(root);
  process.env.KIBI_WORKSPACE = root;
  const doctorLogs: string[] = [];
  const originalLog = console.log;
  console.log = (...args: unknown[]) => {
    doctorLogs.push(args.map(String).join(" "));
  };
  const restoreDeclaredWorkspace = pinKibiWorkspace(root);
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({
        name: "consumer",
        devDependencies: { "example-capability-plugin": "1.2.3" },
        kibi: {
          plugins: [
            {
              package: "example-capability-plugin",
              capabilities: {
                [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "augment" },
              },
            },
          ],
        },
      }),
    );
    await doctorCommand({ format: "json" });
  } finally {
    restoreDeclaredWorkspace();
    console.log = originalLog;
    process.chdir(originalCwd);
    restoreWorkspace();
  }
  const doctor = JSON.parse(doctorLogs[0] ?? "{}") as {
    checks?: Array<{ name: string; message: string }>;
  };
  const pluginCheck = doctor.checks?.find(
    (check) => check.name === "Capability plugins",
  );
  assert(
    pluginCheck?.message ===
      "example-capability-plugin kibi.semantic-classifier.v1 augment declared=yes",
    "kibi doctor reports configured plugins",
  );

  // Builtin providers: deterministic ontology matching across the core,
  // policy and product rule sets, network-free classification, and ts-morph
  // declaration symbols with Class.method names and no private members.
  const ontology = createBuiltinOntologyPack();
  for (const [statement, predicateName] of [
    ["Paid launches must stay disabled until the budget is approved.", "guard"],
    ["Customer data must be stored in the EU region.", "data_residency_rule"],
    [
      "Mobile builds must pass smoke tests before TestFlight distribution.",
      "release_gate_rule",
    ],
  ] as const) {
    const first = JSON.stringify(ontology.match({ statement }));
    const hits = ontology.match({ statement });
    assert(
      hits[0]?.predicateName === predicateName,
      `builtin ontology matches ${predicateName} for "${statement}"`,
    );
    assert(
      JSON.stringify(hits) === first,
      `builtin ontology matching is deterministic for ${predicateName}`,
    );
  }
  assert(
    ontology.match({ statement: "Session tokens should be handled carefully." })
      .length === 0,
    "builtin ontology returns no candidate for unmatched prose",
  );

  const realFetch = globalThis.fetch;
  let networkCalls = 0;
  globalThis.fetch = (async () => {
    networkCalls += 1;
    throw new Error("network is not allowed for the builtin classifier");
  }) as unknown as typeof fetch;
  let classified: Awaited<
    ReturnType<ReturnType<typeof createBuiltinSemanticClassifier>["classify"]>
  >;
  try {
    const classifier = createBuiltinSemanticClassifier();
    const input = {
      propositions: [
        {
          claimKey: "CLAIM-EXPIRY",
          statement: "Session tokens must expire after 30 days.",
        },
        {
          claimKey: "CLAIM-GUARD",
          statement:
            "Paid launches must stay disabled until the budget is approved.",
        },
        { claimKey: "CLAIM-NONE", statement: "The team likes coffee." },
      ],
    };
    classified = await classifier.classify(input);
    const again = await classifier.classify(input);
    assert(
      JSON.stringify(again) === JSON.stringify(classified),
      "builtin classifier is deterministic",
    );
  } finally {
    globalThis.fetch = realFetch;
  }
  assert(networkCalls === 0, "builtin classifier makes no network call");
  assert(
    classified.decisions.map((d) => d.lane).join(",") ===
      "strict_property,predicate,none",
    "builtin classifier assigns strict_property, predicate and none lanes",
  );

  const tsResult = await createBuiltinTsMorphSymbolExtractorV2().analyze({
    path: "src/ledger.ts",
    content: [
      "export class Ledger {",
      "  record(x: number) { return x; }",
      "  private hide() {}",
      "  #secret() {}",
      "}",
      "export function total(xs: number[]) { return xs.length; }",
      "",
    ].join("\n"),
  });
  const tsNames = tsResult.symbols.map((symbol) => symbol.name).sort();
  assert(
    tsResult.module.analysisMode === "parser" &&
      tsNames.join(",") === "Ledger,Ledger.record,total",
    `builtin ts-morph extractor names Class.method and skips private members (got ${tsNames.join(",")})`,
  );

  console.log("capability plugin e2e passed");
} finally {
  restoreEnv();
  try {
    process.chdir(originalCwd);
  } catch {
    // The original directory is still available for cleanup.
  }
  rmSync(root, { recursive: true, force: true });
}
