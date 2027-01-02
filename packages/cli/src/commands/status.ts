import { PLUGIN_OFFER_HEADER } from "@getkibi/agent-core/plugin-offers";
import { notCheckedLine } from "@getkibi/agent-core/version-control";
import type { StatusPayload } from "../public/operations/discovery-executors.js";
import { executeOperation } from "../public/operations/runtime-types.js";
import { statusSpec } from "../public/operations/specs/discovery.js";
import { createCliRuntime } from "../runtime/cli-runtime.js";
import { printSchemaMigrationHint } from "../utils/migrate-hint.js";
import { printDiscoveryResult } from "./discovery-shared.js";

interface StatusOptions {
  readonly format?: "json" | "table";
}

export async function statusCommand(options: StatusOptions): Promise<void> {
  const result = await executeOperation(
    createCliRuntime(),
    statusSpec,
    {},
    { workspaceRoot: process.cwd() },
  );
  // JSON carries schemaStatus and migrationPlan; text says it in one line.
  if (options.format !== "json") printSchemaMigrationHint(process.cwd());
  printDiscoveryResult(
    options.format,
    result.structuredContent,
    result.content[0]?.text ?? "Status unavailable",
  );
  // The table shows fields, not the text: print the plugin offer under it,
  // as the operation computed it for its workspace. (JSON carries
  // pluginOffers.)
  const notChecked = (result.structuredContent as StatusPayload | undefined)
    ?.notChecked;
  if (options.format !== "json" && notChecked !== undefined)
    console.log(notCheckedLine());
  const offered = (result.structuredContent as StatusPayload | undefined)
    ?.pluginOffers;
  if (options.format !== "json" && offered !== undefined) {
    const text = result.content[0]?.text as string;
    console.log(text.slice(text.indexOf(PLUGIN_OFFER_HEADER)));
  }
}
