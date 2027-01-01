import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { runJsonInvocation } from "../../src/cli-json-command.js";
import { engineStopCommand } from "../../src/commands/engine.js";
import { initCommand } from "../../src/commands/init.js";
import * as syncModule from "../../src/commands/sync.js";
import { syncCommand } from "../../src/commands/sync.js";
import {
  captureIo,
  createGitWorkspace,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../helpers/in-process-workspace.js";

/**
 * kb_supersede run in this process against a real KB store: the plan it
 * refuses, previews and applies, through the same JSON route the CLI uses.
 */

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(async () => {
  for (const restore of restores.splice(0).reverse()) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) {
    try {
      await withCwd(root, () => engineStopCommand());
    } catch {
      // No engine was started.
    }
    removeTempDir(root);
  }
});

type Json = Record<string, unknown>;

async function operation(
  cwd: string,
  name: string,
  cliName: string,
  input: Json,
): Promise<{ status: string; data: Json; message: string }> {
  const file = path.join(
    mkdtempSync(path.join(os.tmpdir(), "kibi-supersede-input-")),
    "input.json",
  );
  writeFileSync(file, JSON.stringify(input));
  const io = captureIo({ stdio: true });
  try {
    const command = new Command();
    command.exitOverride();
    command.option("--diagnostic-mode");
    const sub = command.command(cliName).option("--input <path>");
    command.parse([cliName, "--input", file], { from: "user" });
    await withCwd(cwd, () =>
      runJsonInvocation({
        operationName: name as never,
        inputPath: file,
        command: sub,
      }),
    );
    const out = io.stdout.join("") || io.logs.join("\n");
    const parsed = JSON.parse(out) as {
      status: string;
      data: Json;
      error?: { message?: string };
    };
    return {
      status: parsed.status,
      data: parsed.data,
      message: parsed.error?.message ?? "",
    };
  } finally {
    io.restore();
  }
}

const OLD_WORDS = "cap the daily invites at 25 per inviting user";
const NEW_WORDS =
  "raise it to 50, the new mail provider does not ban anyone, the hourly limit worry is gone";

type Fixture = { cwd: string; oldId: string };

/** A workspace whose KB holds one firm requirement implemented by a symbol. */
async function fixture(
  statement = "The invitation daily cap must be 25 per inviting user.",
  said: "user" | "agent" = "user",
): Promise<Fixture> {
  const restoreEnv = isolateKibiEnv();
  restores.push(restoreEnv);
  const cwd = createGitWorkspace();
  roots.push(cwd);
  await withCwd(cwd, () => initCommand({}));
  mkdirSync(path.join(cwd, "src"), { recursive: true });
  writeFileSync(
    path.join(cwd, "src/invite.ts"),
    "export function inviteCap(): number {\n  return 25;\n}\n",
  );
  git(cwd, "add -A");
  git(cwd, "commit -q --no-verify -m fixture");
  await syncCommand({ workspaceRoot: cwd, quiet: true });
  const recorded = await operation(cwd, "kb_record", "record", {
    statement,
    why: "The mail provider bans senders that go over a hundred messages an hour.",
    saidBy: said,
    ...(said === "user" ? { quote: OLD_WORDS } : {}),
    code: [{ file: "src/invite.ts", symbol: "inviteCap" }],
  });
  expect(recorded.status, recorded.message).toBe("success");
  return { cwd, oldId: String(recorded.data.id) };
}

function replacement(oldId: string, extra: Json = {}): Json {
  return {
    from: oldId,
    to: "REQ-invite-cap-50",
    statement: "The invitation daily cap must be 50 per inviting user.",
    why: "The new mail provider has no hourly limit, so organizers can send more invitations.",
    origin: { kind: "human", ref: NEW_WORDS },
    ...extra,
  };
}

function stepOf(result: { data: Json }, id: string): Json {
  const plan = result.data.plan as { steps: Json[] };
  return plan.steps.find((step) => step.id === id) as Json;
}

describe("kb_supersede in process", () => {
  test("refuses to replace a firm requirement without the person's cited words, whatever firmness the call sends", async () => {
    const { cwd, oldId } = await fixture();
    for (const origin of [
      { kind: "agent", approved_by: "maintainer" },
      { kind: "human" },
    ]) {
      const refused = await operation(
        cwd,
        "kb_supersede",
        "supersede",
        replacement(oldId, { origin, firmness: "default" }),
      );
      expect(refused.status).toBe("error");
      expect(refused.message).toContain(
        `${oldId} is firm, a rule the person set, so replacing it needs the person's words`,
      );
    }
  }, 120_000);

  test("refuses a firm replacement the agent chose without the person's words", async () => {
    const { cwd, oldId } = await fixture(
      "The digest email must be sent at 08:00 UTC.",
      "agent",
    );
    const refused = await operation(
      cwd,
      "kb_supersede",
      "supersede",
      replacement(oldId, { origin: { kind: "agent" }, firmness: "firm" }),
    );
    expect(refused.status).toBe("error");
    expect(refused.message).toContain(
      "REQ-invite-cap-50 is firm, a rule the person set, so it needs the person's words",
    );
  }, 120_000);

  test("previews a plan that carries planned facts with their documents and leaves out a reason the person's words end", async () => {
    const { cwd, oldId } = await fixture();
    const preview = await operation(
      cwd,
      "kb_supersede",
      "supersede",
      replacement(oldId, {
        dropsReason: "the hourly limit worry is gone",
        plannedFacts: [
          {
            type: "fact",
            id: "FACT-invite-cap-50",
            properties: {
              title: "The invitation cap is 50",
              status: "active",
              fact_kind: "property_value",
              subject_key: "invite.cap",
              property_key: "daily_per_user",
              operator: "eq",
              value_type: "int",
              value_int: 50,
            },
            document: {
              body: "The daily invitation cap per inviting user is fifty, as the owner asked on the day the new mail provider was chosen.\n",
            },
          },
        ],
      }),
    );
    expect(preview.status, preview.message).toBe("success");
    expect(preview.data.outcome).toBe("plan_returned");
    expect(preview.data.written).toBe(false);
    const fact = stepOf(preview, "FACT-invite-cap-50");
    expect(JSON.stringify(fact.document)).toContain("daily invitation cap");
    const reason = String(
      (stepOf(preview, "REQ-invite-cap-50").properties as Json).rationale,
    );
    expect(reason).not.toContain("The mail provider bans senders");
    expect(JSON.stringify(preview.data.plan)).toContain(
      "on the words it cites",
    );
  }, 120_000);

  test("plans one document path in any spelling as one plan, and refuses one outside the workspace", async () => {
    const { cwd, oldId } = await fixture();
    const relative = ".kb/facts/FACT-invite-seen.md";
    const planFor = (documentPath: string, extra: Json = {}) =>
      operation(
        cwd,
        "kb_supersede",
        "supersede",
        replacement(oldId, {
          dropsReason: "the hourly limit worry is gone",
          plannedFacts: [
            {
              type: "fact",
              id: "FACT-invite-seen",
              properties: {
                title: "Invitations were seen",
                status: "active",
                fact_kind: "observation",
              },
              document: {
                path: documentPath,
                body: "Owners saw the invitations.\n",
              },
            },
            {
              type: "fact",
              id: "FACT-invite-counted",
              properties: {
                title: "Invitations were counted",
                status: "active",
                fact_kind: "observation",
                links: ["https://tickets.example/9"],
              },
            },
          ],
          ...extra,
        }),
      );
    const plain = await planFor(relative);
    expect(plain.status, plain.message).not.toBe("error");
    for (const spelling of [
      `./${relative}`,
      relative.replaceAll("/", "\\"),
      path.join(cwd, relative),
    ]) {
      const spelled = await planFor(spelling);
      expect(spelled.data.planHash).toBe(plain.data.planHash);
      expect(stepOf(spelled, "FACT-invite-seen").document).toMatchObject({
        path: relative,
      });
    }
    const outside = await planFor(path.join(path.dirname(cwd), "FACT.md"));
    expect(outside.status).toBe("error");
    expect(outside.message).toContain("document.path must be");
    // Applying lists what a planned fact sent and no file keeps.
    const applied = await planFor(relative, {
      approvedPlanHash: plain.data.planHash,
    });
    expect(applied.status, applied.message).not.toBe("error");
    expect(applied.data.aliasesApplied).toContain(
      "plannedFacts[1].properties.links ignored: the authored file does not keep it",
    );
    expect(plain.data.aliasesApplied).toBeUndefined();
  }, 120_000);

  test("previews as a dry run, and refuses a dry run that names a plan hash", async () => {
    const { cwd, oldId } = await fixture();
    const dry = await operation(
      cwd,
      "kb_supersede",
      "supersede",
      replacement(oldId, { dryRun: true }),
    );
    expect(dry.data.outcome).toBe("dry_run");
    expect(dry.data.written).toBe(false);
    const both = await operation(
      cwd,
      "kb_supersede",
      "supersede",
      replacement(oldId, { dryRun: true, approvedPlanHash: "a".repeat(64) }),
    );
    expect(both.status).toBe("error");
    expect(both.message).toContain(
      "dryRun and approvedPlanHash cannot be combined",
    );
    const stale = await operation(
      cwd,
      "kb_supersede",
      "supersede",
      replacement(oldId, { approvedPlanHash: "a".repeat(64) }),
    );
    expect(stale.status).toBe("error");
    expect(stale.message).toContain("does not match the current plan");
  }, 120_000);

  test("compiles the store after applying a plan that re-points a symbol, and says so when that fails", async () => {
    for (const failure of [
      "ok",
      "unsuccessful",
      "throws an error",
      "throws text",
    ] as const) {
      const { cwd, oldId } = await fixture();
      const preview = await operation(
        cwd,
        "kb_supersede",
        "supersede",
        replacement(oldId),
      );
      const hash = String(preview.data.planHash);
      const spy =
        failure === "ok"
          ? undefined
          : spyOn(syncModule, "syncCommand").mockImplementation(async () => {
              if (failure === "throws an error") throw new Error("sync broke");
              if (failure === "throws text") throw "sync text";
              return { success: false } as never;
            });
      let applied: Awaited<ReturnType<typeof operation>>;
      try {
        applied = await operation(
          cwd,
          "kb_supersede",
          "supersede",
          replacement(oldId, { approvedPlanHash: hash }),
        );
      } finally {
        spy?.mockRestore();
      }
      expect(applied.status, applied.message).toBe("success");
      expect(applied.data.outcome).toBe("plan_applied");
      const actions = (applied.data.nextActions as Json[]).map((action) =>
        String(action.reason),
      );
      const placement = actions.find((reason) =>
        reason.includes("have no coordinates until the store is compiled"),
      );
      if (failure === "ok") expect(placement).toBeUndefined();
      else
        expect(placement).toContain(
          {
            unsuccessful: "kibi sync did not complete successfully",
            "throws an error": "sync broke",
            "throws text": "sync text",
          }[failure],
        );
    }
  }, 300_000);

  test("applies a plan that re-points no symbol without compiling the store again", async () => {
    const { cwd } = await fixture();
    const created = await operation(cwd, "kb_upsert", "upsert", {
      type: "req",
      id: "REQ-digest-at-eight",
      properties: {
        title: "The digest email is sent at 08:00 UTC",
        status: "open",
        semantic_text: "The digest email must be sent at 08:00 UTC.",
      },
      document: {
        body: "The digest email must be sent at 08:00 UTC.\n\n## Context\n\nOrganizers read their mail at the start of the day, so the digest goes out then.\n",
      },
    });
    expect(created.status, created.message).toBe("success");
    const input = {
      from: "REQ-digest-at-eight",
      to: "REQ-digest-at-nine",
      statement: "The digest email must be sent at 09:00 UTC.",
      why: "Organizers read their mail a little later than the agent assumed.",
      origin: { kind: "agent" },
    };
    const preview = await operation(cwd, "kb_supersede", "supersede", input);
    expect(preview.status, preview.message).toBe("success");
    const sync = spyOn(syncModule, "syncCommand");
    try {
      const applied = await operation(cwd, "kb_supersede", "supersede", {
        ...input,
        approvedPlanHash: String(preview.data.planHash),
      });
      expect(applied.data.outcome).toBe("plan_applied");
      expect(sync).not.toHaveBeenCalled();
    } finally {
      sync.mockRestore();
    }
  }, 120_000);

  test("titles a long replacement with a whole phrase, or with the title sent", async () => {
    const { cwd, oldId } = await fixture();
    const statement =
      "The invitation daily cap must be 50 per inviting user, which is counted over the calendar day of the workspace and reset when that day ends.";
    const preview = async (extra: Json = {}) => {
      const result = await operation(
        cwd,
        "kb_supersede",
        "supersede",
        replacement(oldId, { statement, ...extra }),
      );
      expect(result.status, result.message).toBe("success");
      const step = stepOf(result, "REQ-invite-cap-50");
      return {
        title: String((step.properties as Json).title),
        notes: JSON.stringify(result.data),
      };
    };
    const derived = await preview();
    expect(derived.title).toBe(
      "The invitation daily cap must be 50 per inviting user",
    );
    expect(derived.title).not.toMatch(/…|\.\.\./);
    expect(derived.notes).toContain("send title with this call");
    const named = await preview({ title: "  Daily invitation cap is 50 " });
    expect(named.title).toBe("Daily invitation cap is 50");
    expect(named.notes).not.toContain("send title with this call");
    expect(named.notes).not.toContain("title-long");
    const long = await preview({
      title: `Daily cap ${"of fifty ".repeat(11)}`,
    });
    expect(long.notes).toContain("title-long: the title of REQ-invite-cap-50");
    expect(long.notes).not.toContain("send title with this call");
  }, 120_000);
});
