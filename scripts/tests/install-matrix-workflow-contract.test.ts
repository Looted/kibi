/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LAYOUTS, PACKAGE_MANAGERS } from "../install-layouts";

const workflow = readFileSync(
  join(import.meta.dir, "..", "..", ".github", "workflows", "ci.yml"),
  "utf8",
);

/** The text of one job of the workflow, up to the next job. */
function job(name: string): string {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  expect(start, `job ${name}`).toBeGreaterThan(-1);
  const next = /\n {2}[a-z][a-z0-9-]*:\n/g;
  next.lastIndex = start + name.length + 4;
  const end = next.exec(workflow)?.index ?? workflow.length;
  return workflow.slice(start, end);
}

describe("ci-install-matrix", () => {
  const block = job("ci-install-matrix");

  test("covers every package manager and layout the install helpers know", () => {
    expect(block).toContain(`manager: [${PACKAGE_MANAGERS.join(", ")}]`);
    for (const layout of LAYOUTS) {
      expect(block).toContain(`KIBI_MATRIX_LAYOUT: ${layout}`);
    }
    expect(block).toContain("fail-fast: false");
  });

  test("runs the upgrade corpus against the packed tarballs of this run", () => {
    expect(block).toContain("needs: [reuse, ci-package-contract]");
    expect(block).toContain("name: kibi-tarballs");
    expect(block).toContain("KIBI_MATRIX_MANAGER: ${{ matrix.manager }}");
    for (const layout of LAYOUTS) {
      expect(block).toContain(`KIBI_MATRIX_LAYOUT: ${layout}`);
    }
    expect(block).toContain("KIBI_TEST_TARBALLS:");
    expect(block).toContain("tests/consumer/upgrade-corpus.test.ts");
  });

  test("restores the package manager caches and sets pnpm up", () => {
    expect(block).toContain("actions/cache@");
    expect(block).toContain("key: install-matrix-${{ matrix.manager }}-");
    expect(block).toContain("if: ${{ matrix.manager == 'pnpm' }}");
  });

  test("is bounded in time", () => {
    expect(block).toMatch(/timeout-minutes: \d+/);
  });
});

describe("ci-release-dry-run", () => {
  const block = job("ci-release-dry-run");

  test("clones the pull request head in full and runs the dry run from there", () => {
    expect(block).toContain(
      "ref: ${{ github.event.pull_request.head.sha || github.sha }}",
    );
    expect(block).toContain("fetch-depth: 0");
    expect(block).toContain("bun scripts/release-dry-run.ts");
    expect(block).toContain(`--managers ${PACKAGE_MANAGERS.join(",")}`);
  });

  test("has the bundled SWI-Prolog that the refresh step needs", () => {
    expect(block).toContain("needs: [reuse, swipl-bundle]");
    expect(block).toContain("./.github/actions/use-bundled-swipl");
  });

  test("restores the install caches", () => {
    expect(block).toContain("actions/cache@");
  });

  test("sets pnpm up and shows every manager it installs with", () => {
    expect(block).toContain("corepack prepare pnpm@");
    for (const manager of PACKAGE_MANAGERS) {
      expect(block).toContain(`${manager} --version`);
    }
  });
});

describe("ci-required", () => {
  test("waits for both jobs", () => {
    const needs =
      /ci-required:[\s\S]*?needs: \[([^\]]*)\]/.exec(workflow)?.[1] ?? "";
    const names = needs.split(",").map((name) => name.trim());
    expect(names).toContain("ci-install-matrix");
    expect(names).toContain("ci-release-dry-run");
  });
});
