import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { changedCheckContent } from "../../src/public/operations/changed-check.js";
import {
  type ConsumerWorkspace,
  type Json,
  QUOTA_SUBJECT,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * kb_record is kb_upsert of the payload it builds followed by kb_check
 * changed:true for the same files. Two identical workspaces take the same
 * inputs: one through `kibi record`, the other through `kibi upsert` of the
 * payload the first returned and then the commit gate over the same files.
 * The written result, the verdict, the KB documents (relationships
 * included) and the queried entities must be the same.
 */

const SOURCE: Record<string, string> = {
  "src/quota.ts": `export function capCalls(calls: string[]): string[] {
  return calls.slice(0, 20);
}

export function pageSize(): number {
  return 20;
}
`,
  "src/page.ts": `export function render(rows: string[]): string {
  return rows.join("\\n");
}
`,
};

const TEST_ENTITY = doc(
  "id: TEST-quota-cap\ntitle: Quota page call cap\ntype: test\nstatus: active\nverification_scope: end_to_end",
  "Loads a quota page for a client with sixty calls and counts the rows.",
);

let recorded: ConsumerWorkspace;
let upserted: ConsumerWorkspace;

function seed(prefix: string): ConsumerWorkspace {
  const workspace = createConsumerWorkspace(prefix);
  for (const [file, content] of Object.entries(SOURCE))
    workspace.write(file, content);
  workspace.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
  workspace.write(".kb/tests/TEST-quota-cap.md", TEST_ENTITY);
  workspace.git("add", "src");
  workspace.sync();
  return workspace;
}

beforeAll(() => {
  recorded = seed("kibi-record-equal-a-");
  upserted = seed("kibi-record-equal-b-");
}, 300_000);

afterAll(() => {
  recorded?.cleanup();
  upserted?.cleanup();
});

/**
 * Times (and the file hashes that cover them), durations and workspace
 * paths are the only things that may differ.
 */
function normalized(value: unknown, workspace: ConsumerWorkspace): unknown {
  return JSON.parse(
    JSON.stringify(value)
      .replaceAll(workspace.root, "<root>")
      .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/g, "<time>")
      .replace(/"(durationMs|elapsedMs|ms)":\d+/g, '"$1":0')
      // A file's hash, and the Git tree of the files, cover recorded_at.
      .replace(/"(afterHash|beforeHash)":"[0-9a-f]{64}"/g, '"$1":"<hash>"')
      .replace(/"headTree":"[0-9a-f]{40}"/g, '"headTree":"<tree>"'),
  );
}

/** Every authored KB document, by path, as text. */
function documents(workspace: ConsumerWorkspace): Record<string, string> {
  const kb = path.join(workspace.root, ".kb");
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      const relative = path.relative(kb, full);
      if (statSync(full).isDirectory()) {
        if (!["branches", "recovery", "schema", "cache"].includes(relative))
          walk(full);
      } else if (/\.(md|yaml)$/.test(name)) {
        out[relative] = readFileSync(full, "utf8");
      }
    }
  };
  walk(kb);
  return normalized(out, workspace) as Record<string, string>;
}

function entities(workspace: ConsumerWorkspace): unknown {
  const types = ["req", "test", "scenario", "fact", "symbol"];
  return normalized(
    types.map((type) => workspace.json(["query"], { type }).data),
    workspace,
  );
}

/** The recorded requirement as kb_query returns it, by id. */
function requirement(workspace: ConsumerWorkspace, id: string): unknown {
  return normalized(workspace.json(["query"], { id }).data, workspace);
}

type Case = Readonly<{ name: string; input: Json }>;

const CASES: readonly Case[] = [
  {
    name: "a maintainer's rule with a quote",
    input: {
      statement: "The quota page must list at most twenty client calls.",
      why: "Slow links time out on long call lists.",
      saidBy: "maintainer",
      quote: "keep the quota page to twenty calls",
      code: [{ file: "src/quota.ts", symbol: "capCalls" }],
    },
  },
  {
    name: "an agent's rule over two files",
    input: {
      statement: "A quota page must render its rows twenty at a time.",
      why: "Reason not stated",
      saidBy: "agent",
      code: [
        { file: "src/quota.ts", symbol: "pageSize" },
        { file: "src/page.ts", symbol: "render" },
      ],
    },
  },
  {
    name: "a user's rule with a test",
    input: {
      statement: "Quota pages must show the newest client calls first.",
      why: "Support reads the latest calls when a client complains.",
      saidBy: "user",
      quote: "newest calls on top please",
      code: [{ file: "src/quota.ts", symbol: "capCalls" }],
      test: "TEST-quota-cap",
    },
  },
  {
    name: "another rule that starts with the same words, as a new requirement",
    input: {
      statement: "The quota page must list at most twenty client calls a day.",
      why: "Restated by the gateway team.",
      saidBy: "agent",
      code: [{ file: "src/page.ts", symbol: "render" }],
    },
  },
  {
    name: "a rule written in other shapes: one code string, origin, rationale, extra fields",
    input: {
      statement: "Quota page rows must be joined one to a line.",
      rationale: "Support copies the rows into tickets.",
      type: "req",
      title: "Rows",
      tags: ["quota"],
      origin: { kind: "human", ref: "one row per line, please" },
      code: "src/page.ts#render",
    },
  },
  {
    name: "a rule with a short title the caller passes",
    input: {
      statement:
        "A quota page that a client opens over a slow link must show the newest calls before it loads any older ones.",
      title: "  Newest calls load first ",
      why: "Slow links time out on long call lists.",
      saidBy: "agent",
      code: [{ file: "src/page.ts", symbol: "render" }],
    },
  },
  {
    name: "a rule whose code is one file#symbol string",
    input: {
      statement: "A quota page must never hold more than twenty rows.",
      why: "Reason not stated",
      saidBy: "agent",
      code: "src/quota.ts#capCalls",
    },
  },
];

describe("kb_record equals kb_upsert of its payload then kb_check changed:true", () => {
  for (const { name, input } of CASES) {
    test(name, () => {
      const record = recorded.json(["record"], input) as {
        status: string;
        data: Json;
        error?: unknown;
      };
      expect(record.status, JSON.stringify(record.error)).toBe("success");
      const data = record.data;
      const id = data.id as string;
      // A title sent is the recorded one, trimmed, and names the id.
      if (typeof input.title === "string") {
        const { title } = (data.upsert as { properties: Json }).properties;
        expect(title).toBe(input.title.trim());
        expect(id).toStartWith(
          `REQ-${String(title).toLowerCase().split(" ")[0]}`,
        );
      }

      const upsert = upserted.json(["upsert"], data.upsert as Json) as {
        status: string;
        data: Json;
      };
      expect(upsert.status).toBe("success");
      const files = [
        ...new Set(
          (
            data.upsert as { implementedBy: Array<{ sourceFile: string }> }
          ).implementedBy.map((c) => c.sourceFile),
        ),
      ];
      const gate = upserted.kibi([
        "check",
        "--changed",
        ...files,
        "--format",
        "json",
      ]);
      const verdict = changedCheckContent({
        exitCode: gate.status ?? 1,
        stdout: gate.stdout,
      });

      // The steps and approvals are the result's own, not repeated in `written`.
      const {
        nextActions: _steps,
        approvalsNeeded: _approvals,
        ...written
      } = upsert.data;
      expect(normalized(data.written, recorded)).toEqual(
        normalized(written, upserted),
      );
      expect(normalized(data.verdict, recorded)).toEqual(
        normalized(verdict, upserted),
      );
      expect(data.commitAllowed).toBe(verdict.commitAllowed);
      expect(normalized(data.nextActions, recorded)).toEqual(
        normalized(
          (upsert.data.nextActions as unknown[] | undefined) ?? [],
          upserted,
        ),
      );
      expect(documents(recorded)).toEqual(documents(upserted));
      expect(requirement(recorded, id)).toEqual(requirement(upserted, id));
      expect(entities(recorded)).toEqual(entities(upserted));
    }, 300_000);
  }

  test("the second write of a statement takes the next free id", () => {
    const ids = (
      (recorded.json(["query"], { type: "req" }).data as Json)
        .entities as Json[]
    ).map((entity) => entity.id);
    expect(ids).toContain("REQ-quota-page-list-most-twenty-client");
    expect(ids).toContain("REQ-quota-page-list-most-twenty-client-2");
  });

  test("a firm rule without a quote is refused by both, and kb_record says what to send", () => {
    const input = {
      statement: "Quota pages must never list archived clients.",
      why: "Archived clients confuse support.",
      saidBy: "user",
      code: [{ file: "src/quota.ts", symbol: "capCalls" }],
    };
    const preview = recorded.json(["record"], {
      ...input,
      quote: "no archived clients",
      dryRun: true,
    });
    const payload = (preview.data as Json).upsert as Json;
    const properties = payload.properties as Json;
    const { ref: _ref, ...origin } = properties.origin as Json;
    const record = recorded.json(["record"], input);
    const upsert = upserted.json(["upsert"], {
      ...payload,
      properties: { ...properties, origin },
    });
    expect(record.status).toBe("error");
    expect(upsert.status).toBe("error");
    expect((record.error as Json).message).toContain(
      "needs their words as quote",
    );
    const [retry] = record.nextActions as Json[];
    expect(retry).toMatchObject({
      operation: "kb_record",
      input: { ...input, quote: "<the person's words>" },
      required: true,
    });
    const [upsertRetry] = upsert.nextActions as Json[];
    expect(upsertRetry).toMatchObject({ operation: "kb_upsert" });
    expect(
      ((upsertRetry?.input as Json).properties as { origin: { ref: string } })
        .origin.ref,
    ).toBe("<the person's words>");
    expect(documents(recorded)).toEqual(documents(upserted));
  }, 300_000);

  test("a statement a current requirement already states is not recorded again", () => {
    const before = documents(recorded);
    const again = recorded.json(["record"], {
      statement: "  the quota page MUST list at most   twenty client calls ",
      why: "Said again.",
      saidBy: "agent",
      code: [{ file: "src/page.ts", symbol: "render" }],
    });
    expect(again.status).toBe("success");
    expect(again.data).toMatchObject({
      id: "REQ-quota-page-list-most-twenty-client",
      status: "already_recorded",
    });
    expect(documents(recorded)).toEqual(before);
  }, 300_000);

  test("a code entry that names only a file is refused with the file's declarations, even for one", () => {
    const before = documents(recorded);
    for (const code of [
      "src/page.ts",
      "src/page.ts:3",
      [{ file: "src/page.ts" }],
    ]) {
      const refused = recorded.json(["record"], {
        statement: "A quota page must be rendered by the page renderer.",
        why: "Reason not stated",
        saidBy: "agent",
        code,
      });
      expect(refused.status).toBe("error");
      expect((refused.error as Json).message).toContain(
        "Declarations kb_upsert accepts as an implementedBy link: render",
      );
      const [retry] = refused.nextActions as Json[];
      expect(((retry?.input as Json).code as Json[])[0]).toEqual({
        file: "src/page.ts",
        symbol: "<one of render>",
      });
    }
    expect(documents(recorded)).toEqual(before);
  }, 300_000);

  test("a duplicate lists what the call carries that the requirement does not record", () => {
    const before = documents(recorded);
    const again = recorded.json(["record"], {
      statement: "The quota page must list at most twenty client calls.",
      why: "A different reason.",
      saidBy: "user",
      quote: "twenty, please",
      code: [{ file: "src/quota.ts", symbol: "pageSize" }],
      test: "TEST-quota-cap",
    });
    expect(again.status).toBe("success");
    const data = again.data as Json;
    expect(data.status).toBe("already_recorded");
    expect(data.notRecorded).toEqual([
      expect.stringContaining("quote:"),
      expect.stringContaining("why:"),
      "code: src/quota.ts#pageSize is not linked to REQ-quota-page-list-most-twenty-client",
      "test: TEST-quota-cap does not verify REQ-quota-page-list-most-twenty-client",
    ]);
    expect((data.nextActions as Json[])[0]).toMatchObject({
      operation: "kb_upsert",
      input: { id: "REQ-quota-page-list-most-twenty-client" },
    });
    // The requirement is already firm, so no firm change is asked for.
    expect(data.approvalsNeeded).toBeUndefined();
    expect(documents(recorded)).toEqual(before);
  }, 300_000);
});
