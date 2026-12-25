/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * Says why an activated external capability provider gave no answer. This is
 * reporting only: nothing here decides which providers run.
 */

import type { CapabilityId, PluginMode } from "@getkibi/plugin-sdk";

import type { SemanticClassifierDiagnostic } from "./compose-semantic-classifier.js";
import { requiresOfflineExternalProvider } from "./external-allowlist.js";
import type {
  CapabilityModeResolution,
  CapabilityProviderBinding,
  CapabilityRegistry,
} from "./registry.js";

export type NotConsultedReason =
  | "builtin_resolved"
  | "replace_answered"
  | "operation_not_allowed"
  | "offline_only"
  | "missing_secret"
  | "provider_error"
  | "not_run";

export type ProviderNotConsulted = Readonly<{
  /** Absent when the plugin was never loaded. */
  pluginId?: string;
  packageName: string;
  capability: string;
  mode: PluginMode;
  reason: NotConsultedReason;
  /** The provider's error code, for missing_secret and provider_error. */
  code?: string;
  /** Names of the declared secrets that are not set; never their values. */
  secrets?: readonly string[];
  message: string;
}>;

/**
 * The providers a composition called: null when the provider answered, its
 * diagnostic when the call failed. A provider absent from the map never ran.
 */
export type ProviderCalls = Map<object, SemanticClassifierDiagnostic | null>;

const MISSING_SECRET_CODE =
  /^missing[_-](api[_-]?key|key|secrets?|credentials?)$/i;

function capabilityLabel(capability: string): string {
  return capability
    .replace(/^kibi\./, "")
    .replace(/\.v\d+$/, "")
    .replaceAll("-", " ");
}

function entry(
  provider: Readonly<{
    pluginId?: string;
    packageName: string;
    capability: string;
    mode: PluginMode;
  }>,
  reason: NotConsultedReason,
  detail: string,
  extra: Readonly<{ code?: string; secrets?: readonly string[] }> = {},
): ProviderNotConsulted {
  return {
    ...provider,
    reason,
    ...extra,
    message: `${provider.packageName} (${capabilityLabel(provider.capability)}) not consulted: ${detail}`,
  };
}

/** Removes the values of the provider's declared secrets from its own text. */
function withoutSecretValues(text: string, secrets: readonly string[]): string {
  return secrets.reduce((current, name) => {
    const value = process.env[name]?.trim();
    return value ? current.replaceAll(value, "[redacted]") : current;
  }, text);
}

function failureEntry(
  provider: Parameters<typeof entry>[0],
  declaredSecrets: readonly string[],
  diagnostic: SemanticClassifierDiagnostic,
): ProviderNotConsulted {
  const code = withoutSecretValues(diagnostic.code, declaredSecrets);
  const unset = declaredSecrets.filter((name) => !process.env[name]?.trim());
  const saysMissing =
    MISSING_SECRET_CODE.test(diagnostic.code) ||
    (unset.some((name) => diagnostic.message.includes(name)) &&
      /missing|not set|required|undefined/i.test(diagnostic.message));
  if (unset.length > 0 && saysMissing) {
    const one = unset.length === 1;
    return entry(
      provider,
      "missing_secret",
      `${unset.join(", ")} ${one ? "is" : "are"} not set. Set ${one ? "it" : "them"} in ~/.config/kibi/env or <workspace>/.env.kibi, then restart Kibi.`,
      { code, secrets: unset },
    );
  }
  return entry(
    provider,
    "provider_error",
    `the call to it failed (${code}): ${withoutSecretValues(diagnostic.message, declaredSecrets)}`,
    { code },
  );
}

/**
 * One entry for every external binding of the resolution, as configured before
 * any operation filter, that gave no answer to this composition.
 */
export function notConsultedProviders<T>(
  resolution: CapabilityModeResolution<T>,
  run: Readonly<{
    calls: ProviderCalls;
    capability: CapabilityId;
    operationName: string;
    /** Whether this operation may call external providers of the capability. */
    allowed: boolean;
  }>,
): ProviderNotConsulted[] {
  const replaceCall = resolution.replace
    ? run.calls.get(resolution.replace)
    : undefined;
  const augmentAnswered = resolution.augment.some(
    (binding) => run.calls.get(binding) === null,
  );
  const bindings: readonly CapabilityProviderBinding<T>[] = [
    ...(resolution.replace ? [resolution.replace] : []),
    ...resolution.augment,
    ...resolution.shadow,
  ];
  return bindings.flatMap((binding) => {
    const call = run.calls.get(binding);
    if (call === null) return [];
    const provider = {
      pluginId: binding.pluginId,
      // External bindings always name their package.
      packageName: binding.packageName as string,
      capability: run.capability,
      mode: binding.mode as PluginMode,
    };
    if (call !== undefined) {
      return [failureEntry(provider, binding.permissions.secrets, call)];
    }
    const label = capabilityLabel(provider.capability);
    if (!run.allowed) {
      return [
        entry(
          provider,
          "operation_not_allowed",
          `${run.operationName} never calls external ${label} providers.`,
        ),
      ];
    }
    if (
      requiresOfflineExternalProvider(run.operationName) &&
      binding.permissions.network !== false
    ) {
      return [
        entry(
          provider,
          "offline_only",
          `${run.operationName} calls only providers that declare network: false.`,
        ),
      ];
    }
    // Only an augment provider is left: replace and shadow providers that pass
    // the two filters above are always called.
    if (replaceCall === null) {
      return [
        entry(
          provider,
          "replace_answered",
          "a replace provider answered, so augment providers did not run.",
        ),
      ];
    }
    if (replaceCall !== undefined) {
      return [
        entry(
          provider,
          "not_run",
          "the replace provider failed, and Kibi falls back to the built-in provider without running augment providers.",
        ),
      ];
    }
    if (run.calls.get(resolution.builtin)) {
      return [
        entry(
          provider,
          "not_run",
          "the built-in provider failed, so there was nothing to refine.",
        ),
      ];
    }
    return [
      entry(
        provider,
        "builtin_resolved",
        augmentAnswered
          ? "the earlier providers resolved every item."
          : "the built-in answer resolved every item.",
      ),
    ];
  });
}

/**
 * `not_run` entries for a capability's configured external providers, for an
 * operation that never reached it. Reads the project configuration only, so no
 * plugin package is imported for a note.
 */
export async function providersNotRun(
  ensurePlugins: (() => Promise<CapabilityRegistry>) | undefined,
  capability: CapabilityId,
  detail: string,
): Promise<ProviderNotConsulted[]> {
  if (!ensurePlugins) return [];
  try {
    const config = await (await ensurePlugins()).getProjectConfig();
    return (config.plugins ?? []).flatMap((plugin) => {
      const mode = plugin.capabilities[capability]?.mode;
      return mode
        ? [
            entry(
              { packageName: plugin.package, capability, mode },
              "not_run",
              detail,
            ),
          ]
        : [];
    });
  } catch {
    // A note must not fail an operation that did not need the plugins.
    return [];
  }
}

const FAILURES: ReadonlySet<NotConsultedReason> = new Set([
  "missing_secret",
  "provider_error",
]);

/**
 * One operation's entries from several compositions: a provider that was
 * called in any of them is not reported as skipped, and each provider,
 * capability and reason appears once.
 */
export function mergeNotConsulted(
  entries: readonly ProviderNotConsulted[],
  consulted: readonly Readonly<{ pluginId: string; capability: string }>[],
): ProviderNotConsulted[] {
  const failed = new Set(
    entries
      .filter((item) => FAILURES.has(item.reason))
      .map((item) => `${item.packageName} ${item.capability}`),
  );
  const answered = new Set(
    consulted.map((stamp) => `${stamp.pluginId} ${stamp.capability}`),
  );
  const unique = new Map<string, ProviderNotConsulted>();
  for (const item of entries) {
    const skipped = !FAILURES.has(item.reason);
    if (
      skipped &&
      (failed.has(`${item.packageName} ${item.capability}`) ||
        answered.has(`${item.pluginId} ${item.capability}`))
    ) {
      continue;
    }
    const key = `${item.packageName} ${item.capability} ${item.reason}`;
    if (!unique.has(key)) unique.set(key, item);
  }
  return [...unique.values()];
}
