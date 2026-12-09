import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import {
  configurationOnlyNote,
  isConfigurationFile,
} from "../../../src/operations/mutation/config-links.js";
import {
  type ImplementedByDeps,
  executeUpsertRequest,
} from "../../../src/operations/mutation/implemented-by.js";
import type {
  UpsertInput,
  UpsertPayload,
} from "../../../src/operations/mutation/types.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import {
  createTempDir,
  git,
  removeTempDir,
} from "../../helpers/in-process-workspace.js";

const CONFIG = `export const orderLimits = {
  maxOrdersPerDay: 20,
  nested: { mailBudget: 5 },
  tiny: 1,
};
`;

const SERVICE = `import { orderLimits } from "../config/order-limits";

export function assertOrderQuota(count: number): void {
  if (count >= orderLimits.maxOrdersPerDay) throw new Error("limit");
}

export function sendReceipt(): number {
  return orderLimits.nested.mailBudget;
}
`;

function manifest(links: Array<[string, string]>): string {
  return `symbols:\n${links
    .map(
      ([file, title]) => `  - id: SYM-${title}
    title: ${title}
    sourceFile: ${file}
    status: active
    relationships:
      - type: implements
        target: REQ-order-limit
`,
    )
    .join("")}`;
}

let root: string;

function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

beforeEach(() => {
  root = createTempDir("kibi-config-links-");
  write("src/config/order-limits.ts", CONFIG);
  write("src/orders/service.ts", SERVICE);
  write("src/orders/service.test.ts", "orderLimits.maxOrdersPerDay;\n");
  write("src/orders/handler.ts", "export function other(): void {}\n");
});

afterEach(() => removeTempDir(root));

describe("isConfigurationFile", () => {
  test("a path segment or file name with config, configuration or settings as a word", () => {
    for (const file of [
      "src/config/db.ts",
      "organizations.config.ts",
      "src/appConfig.ts",
      "app/settings.py",
      "conf/configuration.yaml",
      ".env",
      ".env.production",
      "deploy/prod.env",
    ])
      expect(isConfigurationFile(file)).toBe(true);
    for (const file of [
      "src/orders/service.ts",
      "src/reconfigure.ts",
      "src/environment.ts",
      "src/envelope.ts",
    ])
      expect(isConfigurationFile(file)).toBe(false);
  });
});

describe("configurationOnlyNote", () => {
  test("names the functions that read the settings of a config-only requirement", () => {
    write(
      ".kb/symbols.yaml",
      manifest([["src/config/order-limits.ts", "orderLimits"]]),
    );
    const note = configurationOnlyNote(root, "REQ-order-limit") as string;
    expect(note).toContain(
      "linked only to configuration (src/config/order-limits.ts)",
    );
    expect(note).toContain("assertOrderQuota (src/orders/service.ts)");
    expect(note).toContain("sendReceipt (src/orders/service.ts)");
    // Tests and configuration files are not readers.
    expect(note).not.toContain("service.test.ts");
    expect(note).toContain("Link the function that applies the rule too");
  });

  test("works over a Git checkout the same way", () => {
    write(
      ".kb/symbols.yaml",
      manifest([["src/config/order-limits.ts", "orderLimits"]]),
    );
    git(root, "init -b main --template=");
    git(root, "add -A");
    expect(configurationOnlyNote(root, "REQ-order-limit")).toContain(
      "assertOrderQuota (src/orders/service.ts)",
    );
  });

  test("says so when no function reads the settings", () => {
    write(
      ".kb/symbols.yaml",
      manifest([["src/config/order-limits.ts", "orderLimits"]]),
    );
    write("src/orders/service.ts", "export function none(): void {}\n");
    expect(configurationOnlyNote(root, "REQ-order-limit")).toContain(
      "No function reading these settings was found",
    );
  });

  test("a requirement also linked to a non-config symbol, or to none, gets nothing", () => {
    write(
      ".kb/symbols.yaml",
      manifest([
        ["src/config/order-limits.ts", "orderLimits"],
        ["src/orders/service.ts", "assertOrderQuota"],
      ]),
    );
    expect(configurationOnlyNote(root, "REQ-order-limit")).toBeUndefined();
    expect(configurationOnlyNote(root, "REQ-other")).toBeUndefined();
    write(".kb/symbols.yaml", "symbols: [\n");
    expect(configurationOnlyNote(root, "REQ-order-limit")).toBeUndefined();
  });
});

describe("a requirement write that leaves it linked only to configuration", () => {
  const context = (): OperationContext => ({
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date(0),
  });
  const deps = (): ImplementedByDeps =>
    ({
      execute: async () => ({
        content: [{ type: "text", text: "wrote" }],
        structuredContent: {
          created: 1,
          updated: 0,
          relationships_created: 0,
          warnings: [],
        } satisfies UpsertPayload,
      }),
      validate: async () => ({ validated: {} }),
      storedSymbols: async () => [],
      captureReads: () => undefined,
      quantityWarnings: () => [],
      pluginDeclarations: async () => ({
        candidates: [],
        aliases: new Map(),
      }),
    }) as unknown as ImplementedByDeps;
  const input = {
    type: "req",
    id: "REQ-order-limit",
    properties: { title: "Orders per day are limited", status: "open" },
  } as UpsertInput;

  test("the result names the readers in its warnings and nextActions", async () => {
    write(
      ".kb/symbols.yaml",
      manifest([["src/config/order-limits.ts", "orderLimits"]]),
    );
    const result = await executeUpsertRequest(input, context(), deps());
    const content = result.structuredContent as UpsertPayload;
    expect(content.warnings.join("\n")).toContain("assertOrderQuota");
    expect(content.nextActions).toEqual([
      {
        operation: "kb_upsert",
        reason: expect.stringContaining(
          "assertOrderQuota (src/orders/service.ts)",
        ),
        required: false,
      },
    ]);
  });

  test("a requirement linked to code adds nothing", async () => {
    write(
      ".kb/symbols.yaml",
      manifest([["src/orders/service.ts", "assertOrderQuota"]]),
    );
    const result = await executeUpsertRequest(input, context(), deps());
    expect(result.structuredContent as UpsertPayload).not.toHaveProperty(
      "nextActions",
    );
  });
});
