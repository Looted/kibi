import type { Violation } from "../public/check-types.js";
import { KB_PATHS } from "../utils/kb-paths.js";
import { symbolsManifestDrift } from "../utils/symbols-manifest-canonical.js";

/** The staged finding for a manifest that is not in the layout CI compares. */
export function manifestLayoutViolations(content: Buffer): Violation[] {
  return symbolsManifestDrift(content)
    ? [
        {
          rule: "symbols-manifest-layout",
          entityId: KB_PATHS.symbolsManifest,
          description: `${KB_PATHS.symbolsManifest} is not in the canonical layout CI requires. Run kibi sync --refresh-symbol-coordinates, review the diff, and stage it.`,
        },
      ]
    : [];
}
