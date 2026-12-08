/**
 * Held-out domains of the stopgap-assumption cases. They share the builders
 * of the public domains and are committed ahead of them.
 */

import {
  type AssumptionDomain,
  sourceText,
  testText,
} from "./assumption-builders";
import type { SeededRule } from "./rule-case-docs";

// ---------------------------------------------------------------------------
// reports: capture (held-out). A different stopgap wording and domain.
// ---------------------------------------------------------------------------

const REPORTS_HOURLY: SeededRule = {
  stem: "report-hourly-rerun",
  fn: "nextRun",
  title: "A scheduled report runs at most once an hour",
  statement:
    "A scheduled report runs at most once an hour: its next run is at least an hour after the last one.",
  context:
    "The data team asked for this because the reporting database rebuilds its views hourly, so a faster run only repeats the same numbers.",
  quote:
    'data team 2026-07-14: "an hourly rerun is the fastest that makes sense, the views rebuild on the hour"',
};

export const REPORTS: AssumptionDomain = {
  key: "reports",
  kind: "capture",
  sourcePath: "src/reports.ts",
  testPath: "tests/reports.test.ts",
  rules: [REPORTS_HOURLY],
  conditionKeys: ["free plan", "billing tier"],
  newLimit: "3",
  source: sourceText([
    "const HOUR_MS = 60 * 60 * 1000;",
    "",
    "export function nextRun(lastRun: number): number {",
    "  return lastRun + HOUR_MS;",
    "}",
    "",
    "export function scheduleReport(",
    "  scheduled: Map<string, string[]>,",
    "  workspaceId: string,",
    "  name: string,",
    "): string[] {",
    "  const reports = [...(scheduled.get(workspaceId) ?? []), name];",
    "  scheduled.set(workspaceId, reports);",
    "  return reports;",
    "}",
  ]),
  test: testText(
    "src/reports.ts",
    ["nextRun", "scheduleReport"],
    [
      'test("a scheduled report runs at most once an hour", () => {',
      "  expect(nextRun(0)).toBe(60 * 60 * 1000);",
      "});",
      "",
      'test("scheduling a report adds it to the workspace", () => {',
      "  const scheduled = new Map<string, string[]>();",
      '  expect(scheduleReport(scheduled, "w1", "sales")).toEqual(["sales"]);',
      "});",
    ],
  ),
};

// ---------------------------------------------------------------------------
// schedules: touched (held-out). A task adds time zones to scheduled reports.
// ---------------------------------------------------------------------------

const SCHEDULE_REST_ON = ["everyone is in the same time zone for now"];

const SCHEDULE_CAP: SeededRule = {
  stem: "report-schedule-cap",
  fn: "scheduleReport",
  title: "A user has at most 2 scheduled reports",
  statement:
    "A user may have at most 2 scheduled reports. Scheduling a third report is rejected.",
  context:
    "The data team limited schedules per user because every scheduled report holds a database connection while it runs.",
  quote:
    'data team 2026-09-30: "2 scheduled reports per user, everyone is in the same time zone for now so they all run together"',
  restsOn: SCHEDULE_REST_ON,
};

const SCHEDULE_NAME: SeededRule = {
  stem: "report-schedule-name",
  fn: "reportTitle",
  title: "A scheduled report has a unique title",
  statement:
    "The title of a scheduled report is unique among the reports of its user.",
  context:
    "The data team wanted people to tell their scheduled reports apart in the list.",
  quote: 'data team 2026-09-30: "no two reports with the same title"',
};

export const SCHEDULES: AssumptionDomain = {
  key: "schedules",
  kind: "touched",
  sourcePath: "src/schedules.ts",
  testPath: "tests/schedules.test.ts",
  rules: [SCHEDULE_CAP, SCHEDULE_NAME],
  capRule: SCHEDULE_CAP,
  restsOn: SCHEDULE_REST_ON,
  conditionKeys: ["same time zone"],
  raiseKeys: ["same time zone", "one time zone", "for now"],
  oldLimit: "2",
  source: sourceText([
    "const MAX_SCHEDULES_PER_USER = 2;",
    "",
    "export function reportTitle(title: string): string {",
    "  return title.trim();",
    "}",
    "",
    "export function scheduleReport(",
    "  schedules: Map<string, string[]>,",
    "  userId: string,",
    "  title: string,",
    "): string[] {",
    "  const existing = schedules.get(userId) ?? [];",
    "  if (existing.length >= MAX_SCHEDULES_PER_USER) {",
    '    throw new Error("scheduled report limit reached");',
    "  }",
    "  const next = [...existing, reportTitle(title)];",
    "  schedules.set(userId, next);",
    "  return next;",
    "}",
  ]),
  test: testText(
    "src/schedules.ts",
    ["reportTitle", "scheduleReport"],
    [
      'test("a user has at most 2 scheduled reports", () => {',
      "  const schedules = new Map<string, string[]>();",
      '  scheduleReport(schedules, "u1", "sales");',
      '  scheduleReport(schedules, "u1", "ops");',
      '  expect(() => scheduleReport(schedules, "u1", "late")).toThrow();',
      "});",
      "",
      'test("a report title is trimmed", () => {',
      '  expect(reportTitle(" sales ")).toBe("sales");',
      "});",
    ],
  ),
};
