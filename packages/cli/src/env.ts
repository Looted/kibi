/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

function getEnvValue(key: string): string | undefined {
  return process.env[key];
}

export function getBranchOverride(): string | undefined {
  // Branch identity is exact and must not be normalized. Preserve whitespace
  // so the Git-ref validator rejects an accidental value instead of silently
  // attaching a different branch.
  // An empty value means no override.
  return getEnvValue("KIBI_BRANCH") || undefined;
}

export function getKbPlPathOverride(): string | undefined {
  return getEnvValue("KIBI_KB_PL_PATH");
}

export function isCliDebugEnabled(): boolean {
  return Boolean(getEnvValue("KIBI_DEBUG"));
}

export function isCliTraceEnabled(): boolean {
  return Boolean(getEnvValue("KIBI_TRACE"));
}

export function isCliTraceOrDebugEnabled(): boolean {
  return isCliTraceEnabled() || isCliDebugEnabled();
}

export const DEFAULT_PROLOG_TIMEOUT_MS = 120_000;
export const PROLOG_TIMEOUT_ENV = "KIBI_PROLOG_TIMEOUT_MS";

export function getPrologTimeoutMs(
  explicit?: number,
  fallback: number = DEFAULT_PROLOG_TIMEOUT_MS,
): number {
  if (explicit !== undefined) return explicit;
  const raw = getEnvValue(PROLOG_TIMEOUT_ENV)?.trim();
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function isPrologDebugEnabled(): boolean {
  return Boolean(getEnvValue("KIBI_PROLOG_DEBUG"));
}
