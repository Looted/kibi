import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  executeApplyPlan,
  preflightApplyPlan,
} from "../../../../src/operations/planning/apply-plan.js";
import {
  COMPILE_PLAN_TTL_MS,
  loadStoredCompilePlan,
  storeCompilePlan,
} from "../../../../src/operations/planning/plan-store.js";
import {
  NOW,
  cleanUpAfterEach,
  compilePlan,
  harness,
  stubStatus,
} from "./harness.js";

cleanUpAfterEach();

const STORE = ".kb/recovery/compile-plans";

describe("a compiled plan applied by its hash", () => {
  test("a stored plan applies from approvedPlanHash alone", async () => {
    const plan = compilePlan();
    stubStatus({ snapshotId: "missing" });
    const h = harness();
    expect(storeCompilePlan(h.context, plan)).toBe(true);
    expect(h.exists(`${STORE}/${plan.planHash}.json`)).toBe(true);
    const result = await executeApplyPlan(
      { approvedPlanHash: plan.planHash },
      h.context,
    );
    expect(result.structuredContent).toMatchObject({
      outcome: "applied",
      planHash: plan.planHash,
      changedEntities: 1,
    });
    expect(h.read(".kb/requirements/REQ-apply.md")).toContain("REQ-apply");
  });

  test("an upper-case hash names the same plan", async () => {
    const plan = compilePlan();
    stubStatus({ snapshotId: "missing" });
    const h = harness();
    storeCompilePlan(h.context, plan);
    const result = await executeApplyPlan(
      { approvedPlanHash: plan.planHash.toUpperCase() },
      h.context,
    );
    expect(result.structuredContent).toMatchObject({ outcome: "applied" });
  });

  test("an unknown hash names the fix and writes nothing", async () => {
    stubStatus({ snapshotId: "missing" });
    const h = harness();
    const hash = "c".repeat(64);
    await expect(
      executeApplyPlan({ approvedPlanHash: hash }, h.context),
    ).rejects.toThrow(
      /no compiled plan with hash cccccccccccc is stored.*Run kb_compile_intent again/,
    );
    expect(h.exists(".kb/requirements/REQ-apply.md")).toBe(false);
  });

  test("an expired plan names the fix", async () => {
    const plan = compilePlan();
    stubStatus({ snapshotId: "missing" });
    const h = harness();
    storeCompilePlan(h.context, plan);
    const later = {
      ...h.context,
      clock: () => new Date(NOW.getTime() + COMPILE_PLAN_TTL_MS + 1000),
    };
    await expect(
      executeApplyPlan({ approvedPlanHash: plan.planHash }, later),
    ).rejects.toThrow(/has expired.*Run kb_compile_intent again/);
  });

  test("a stored record without a readable time is expired", () => {
    const plan = compilePlan();
    const h = harness();
    const directory = path.join(h.root, STORE);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      path.join(directory, `${plan.planHash}.json`),
      JSON.stringify({ plan }),
    );
    expect(() => loadStoredCompilePlan(h.context, plan.planHash)).toThrow(
      /has expired/,
    );
  });

  test("a stored file holding another plan is not that plan", () => {
    const plan = compilePlan();
    const other = compilePlan({ diagnostics: ["other"] });
    const h = harness();
    const directory = path.join(h.root, STORE);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      path.join(directory, `${plan.planHash}.json`),
      JSON.stringify({ storedAt: NOW.toISOString(), plan: other }),
    );
    expect(() => loadStoredCompilePlan(h.context, plan.planHash)).toThrow(
      /no compiled plan with hash/,
    );
  });

  test("a call with neither plan, hash nor journal is refused", async () => {
    const h = harness();
    await expect(executeApplyPlan({} as never, h.context)).rejects.toThrow(
      /pass approvedPlanHash/,
    );
  });

  test("a malformed hash is refused before the store is read", async () => {
    const h = harness();
    await expect(
      executeApplyPlan({ approvedPlanHash: "abc" }, h.context),
    ).rejects.toThrow("approvedPlanHash must be a SHA-256 hash");
  });

  test("a tampered plan body still fails its hash", async () => {
    const plan = compilePlan();
    stubStatus({ snapshotId: "missing" });
    const h = harness();
    storeCompilePlan(h.context, plan);
    const tampered = { ...plan, diagnostics: ["edited"] };
    await expect(
      executeApplyPlan(
        { plan: tampered, approvedPlanHash: plan.planHash },
        h.context,
      ),
    ).rejects.toThrow(
      "Apply plan failed: planHash does not match the canonical plan body",
    );
    expect(h.exists(".kb/requirements/REQ-apply.md")).toBe(false);
  });

  test("a hash that differs from the plan's is still refused", async () => {
    const plan = compilePlan();
    const h = harness();
    storeCompilePlan(h.context, plan);
    await expect(
      executeApplyPlan({ plan, approvedPlanHash: "d".repeat(64) }, h.context),
    ).rejects.toThrow("approvedPlanHash does not match plan.planHash");
  });

  test("the full plan form still applies", async () => {
    const plan = compilePlan();
    stubStatus({ snapshotId: "missing" });
    const h = harness();
    const result = await executeApplyPlan(
      { plan, approvedPlanHash: plan.planHash },
      h.context,
    );
    expect(result.structuredContent).toMatchObject({ outcome: "applied" });
  });

  test("a stored plan whose snapshot moved is refused as stale", async () => {
    const plan = compilePlan();
    stubStatus({ snapshotId: "moved-on" });
    const h = harness();
    storeCompilePlan(h.context, plan);
    await expect(
      executeApplyPlan({ approvedPlanHash: plan.planHash }, h.context),
    ).rejects.toThrow(/snapshot|changed/i);
    expect(h.exists(".kb/requirements/REQ-apply.md")).toBe(false);
  });

  test("a stored plan that is not ready names its status", async () => {
    const plan = compilePlan({ status: "needs_review" });
    const h = harness();
    storeCompilePlan(h.context, plan);
    await expect(
      executeApplyPlan({ approvedPlanHash: plan.planHash }, h.context),
    ).rejects.toThrow(/status is 'needs_review'.*firm requirement/);
  });

  test("the async preflight loads the stored plan too", async () => {
    const plan = compilePlan();
    const h = harness();
    storeCompilePlan(h.context, plan);
    await preflightApplyPlan({ approvedPlanHash: plan.planHash }, h.context);
    await expect(
      preflightApplyPlan({ approvedPlanHash: "e".repeat(64) }, h.context),
    ).rejects.toThrow(/no compiled plan/);
  });
});

describe("the compiled plan store", () => {
  test("drops plans older than the retention while storing", () => {
    const stale = compilePlan({ diagnostics: ["stale"] });
    const fresh = compilePlan();
    const h = harness();
    expect(storeCompilePlan(h.context, stale)).toBe(true);
    const staleFile = path.join(h.root, STORE, `${stale.planHash}.json`);
    const old = new Date(Date.now() - COMPILE_PLAN_TTL_MS - 60_000);
    utimesSync(staleFile, old, old);
    expect(storeCompilePlan(h.context, fresh)).toBe(true);
    expect(existsSync(staleFile)).toBe(false);
    expect(h.exists(`${STORE}/${fresh.planHash}.json`)).toBe(true);
  });

  test("a plan without a valid hash is not stored", () => {
    const h = harness();
    expect(
      storeCompilePlan(h.context, { ...compilePlan(), planHash: "short" }),
    ).toBe(false);
  });

  test("reports false when the workspace cannot hold the store", () => {
    const h = harness();
    // A file where the store directory belongs makes it unwritable.
    writeFileSync(path.join(h.root, ".kb", "recovery"), "not a directory");
    expect(storeCompilePlan(h.context, compilePlan())).toBe(false);
  });
});
