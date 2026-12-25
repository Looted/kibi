import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  describePluginOffer,
  pluginOfferNote,
  trackedFiles,
} from "@getkibi/agent-core/plugin-offers";
import { REFERENCE_PLUGIN_PACKAGE } from "../plugins/proof-reference-extractors.js";
import type { OperationContext } from "../public/operations/runtime-types.js";
import { type PluginOffer, pluginOffers } from "./bootstrap/plugin-offers.js";

/**
 * The bootstrap plugin offers for a Kibi workspace from its tracked files, for
 * the surfaces that plan no bootstrap. Empty outside a Kibi project, without
 * Git, or when the workspace cannot be read: the offer is advice only.
 */
async function workspacePluginOffers(
  workspaceRoot: string,
): Promise<readonly PluginOffer[]> {
  if (!existsSync(path.join(workspaceRoot, ".kb", "manifest.json"))) return [];
  const files = trackedFiles(workspaceRoot);
  // rationale: without the listing the fit rules below throw and are caught,
  // so this only says so sooner.
  // Stryker disable next-line ConditionalExpression
  if (files === null) return [];
  try {
    return await pluginOffers(
      {
        workspaceRoot,
        fs: { readFile: (file: string) => readFile(file, "utf8") },
      } as unknown as OperationContext,
      files,
      { activationAnswers: true },
    );
  } catch {
    return [];
  }
}

/**
 * The tree-sitter reason bootstrap gives also spells out the install command
 * and the package.json entry, which `enable` already says: what was found is
 * enough here.
 */
function briefly(offer: PluginOffer): PluginOffer {
  if (offer.package !== REFERENCE_PLUGIN_PACKAGE) return offer;
  return { ...offer, reason: offer.reason.replace(/; .*/s, "") };
}

/** The offers as `kb_status` reports them, with the line an agent reads. */
export async function workspacePluginOfferReport(workspaceRoot: string) {
  const offers = (await workspacePluginOffers(workspaceRoot)).map(briefly);
  return {
    notices: offers.map(describePluginOffer),
    note: pluginOfferNote(offers),
  };
}
