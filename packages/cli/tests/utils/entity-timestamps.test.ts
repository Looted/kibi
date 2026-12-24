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

import { describe, expect, test } from "bun:test";
import { parseDocument } from "yaml";
import {
  keptTimestamps,
  sameAuthoredValue,
  writeTimestampsInUtc,
} from "../../src/utils/entity-timestamps.js";

const written = (value: unknown): unknown => {
  const entity: Record<string, unknown> = { valid_from: value };
  writeTimestampsInUtc(entity, new Set());
  return entity.valid_from;
};

describe("writeTimestampsInUtc", () => {
  test("writes an offset or a missing zone as UTC with a Z", () => {
    for (const [sent, utc] of [
      ["2026-10-07T13:40:00+02:00", "2026-10-07T11:40:00.000Z"],
      ["2026-10-07t13:40+0200", "2026-10-07T11:40:00.000Z"],
      ["2026-10-07 \t13:40:00 +02", "2026-10-07T11:40:00.000Z"],
      ["2026-10-07T13:40:00.5-03:30", "2026-10-07T17:10:00.500Z"],
      ["2026-10-07 09:15:00", "2026-10-07T09:15:00.000Z"],
    ]) {
      expect(written(sent)).toBe(utc);
    }
  });

  test("leaves UTC times, dates and text that is no timestamp as sent", () => {
    for (const sent of [
      "2026-10-07T13:40Z",
      "2026-10-07",
      "soon",
      "due 2026-10-07T13:40:00+02:00",
      "2026-10-07T13:40:00+02:00 or later",
      "2026-13-07T13:40:00+02:00",
      "2026-02-30T13:40:00+02:00",
      "2026-10-07T25:00:00+02:00",
      7,
    ]) {
      expect(written(sent)).toBe(sent as string);
    }
  });

  test("covers every declared date-time and only those", () => {
    const sent = "2026-10-07T13:40:00+02:00";
    const utc = "2026-10-07T11:40:00.000Z";
    const origin = { kind: "agent", ref: sent, recorded_at: sent };
    const entity: Record<string, unknown> = {
      title: sent,
      created_at: sent,
      updated_at: sent,
      valid_from: sent,
      valid_to: sent,
      origin,
    };
    writeTimestampsInUtc(entity, new Set());
    expect(entity).toStrictEqual({
      title: sent,
      created_at: utc,
      updated_at: utc,
      valid_from: utc,
      valid_to: utc,
      origin: { kind: "agent", ref: sent, recorded_at: utc },
    });
    // The caller's own mapping is not changed.
    expect(origin.recorded_at).toBe(sent);
  });

  test("leaves carried, absent and unmapped properties alone", () => {
    const sent = "2026-10-07T13:40:00+02:00";
    const entity: Record<string, unknown> = {
      valid_from: sent,
      origin: { recorded_at: sent },
    };
    writeTimestampsInUtc(entity, new Set(["valid_from", "origin"]));
    expect(entity).toStrictEqual({
      valid_from: sent,
      origin: { recorded_at: sent },
    });
    for (const origin of [{ kind: "agent" }, "elsewhere", null]) {
      const other: Record<string, unknown> = { origin };
      writeTimestampsInUtc(other, new Set());
      expect(other).toStrictEqual({ origin });
    }
  });
});

describe("sameAuthoredValue", () => {
  const stored = "2026-10-07T11:40:00.000Z";

  test("compares date-times by the instant they name", () => {
    const authored = "2026-10-07T13:40:00+02:00";
    expect(sameAuthoredValue(authored, stored, "valid_from")).toBe(true);
    expect(sameAuthoredValue(authored, new Date(stored), "valid_from")).toBe(
      true,
    );
    expect(sameAuthoredValue(authored, authored, "title")).toBe(true);
    expect(sameAuthoredValue(authored, stored, "title")).toBe(false);
    expect(
      sameAuthoredValue("2026-10-07", "2026-10-07T00:00:00Z", "valid_to"),
    ).toBe(true);
    expect(sameAuthoredValue("soon", "later", "valid_to")).toBe(false);
    expect(sameAuthoredValue("soon", "soon", "valid_to")).toBe(true);
    // A list is not the timestamp it holds.
    expect(sameAuthoredValue([stored], stored, "valid_to")).toBe(false);
  });

  test("compares a nested date-time and its siblings", () => {
    const authored = { kind: "agent", recorded_at: "2026-10-07 11:40:00" };
    const incoming = { kind: "agent", recorded_at: stored };
    expect(sameAuthoredValue(authored, incoming, "origin")).toBe(true);
    expect(
      sameAuthoredValue(authored, { ...incoming, kind: "person" }, "origin"),
    ).toBe(false);
    expect(sameAuthoredValue(authored, incoming, "other")).toBe(false);
    expect(sameAuthoredValue(["a"], ["a"], "tags")).toBe(true);
    expect(sameAuthoredValue(["a"], { 0: "a" }, "tags")).toBe(false);
  });
});

describe("keptTimestamps", () => {
  const authored = parseDocument(
    [
      "title: 2026-10-07 09:15:00",
      "valid_from: 2026-10-07T13:40:00+02:00",
      "valid_to: soon",
      "origin:",
      "  kind: agent",
      "  recorded_at: 2026-10-07 09:15:00",
    ].join("\n"),
  ).contents;
  const paths = (incoming: unknown, prefix = "") =>
    keptTimestamps(authored, incoming, prefix).map((kept) => [
      kept.path,
      kept.scalar.value,
    ]);

  test("names the authored scalars whose instant stays", () => {
    expect(
      paths({
        title: "2026-10-07T09:15:00.000Z",
        valid_from: "2026-10-07T11:40:00.000Z",
        valid_to: "later",
        created_at: "2026-10-07T11:40:00.000Z",
        origin: { kind: "person", recorded_at: "2026-10-07T09:15:00Z" },
      }),
    ).toStrictEqual([
      [["valid_from"], "2026-10-07T13:40:00+02:00"],
      [["origin", "recorded_at"], "2026-10-07 09:15:00"],
    ]);
  });

  test("keeps nothing that changed or is not a mapping", () => {
    expect(
      paths({
        valid_from: "2026-10-07T13:40:00.000Z",
        origin: "2026-10-07T09:15:00Z",
      }),
    ).toStrictEqual([]);
    expect(paths(undefined)).toStrictEqual([]);
    expect(keptTimestamps(undefined, { valid_from: "soon" }, "")).toStrictEqual(
      [],
    );
    expect(
      paths({ recorded_at: "2026-10-07T09:15:00Z" }, "origin."),
    ).toStrictEqual([]);
  });
});
