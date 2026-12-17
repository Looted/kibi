import { afterEach, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * A teammate renames a linked function everywhere with sed and commits. Plain
 * `kibi sync` moves the symbol record to the new name before it looks for
 * declarations, so the requirement stays linked and no second record appears.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

test("a sed rename of a linked function keeps its one symbol record and its links through sync, check and commit", () => {
  const ws = createConsumerWorkspace("kibi-sync-rename-links-");
  workspace = ws;
  ws.write("package.json", '{"name":"orders","version":"1.0.0"}\n');
  ws.write(
    "src/quota.ts",
    "export function checkQuota(count: number): boolean {\n  return count < 10;\n}\n",
  );
  ws.write(
    "src/handler.ts",
    'import { checkQuota } from "./quota";\n\nconsole.log(checkQuota(2));\n',
  );
  ws.write(
    "src/quota.test.ts",
    'import { checkQuota } from "../src/quota";\n\nconsole.log(checkQuota(1));\n',
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "init");
  ws.json(["upsert"], {
    type: "test",
    id: "TEST-quota",
    properties: { title: "Quota check test", status: "passing" },
    document: {
      body: "Checks that the quota check allows fewer than ten requests, by calling it with one request and reading the answer.\n",
    },
  });
  ws.json(["record"], {
    statement: "The quota check must allow fewer than 10 requests.",
    why: "Reason not stated",
    saidBy: "agent",
    code: [{ file: "src/quota.ts", symbol: "checkQuota" }],
    test: "TEST-quota",
  });
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");

  for (const file of ["src/quota.ts", "src/handler.ts", "src/quota.test.ts"])
    ws.write(file, ws.read(file).replaceAll("checkQuota", "assertWithinQuota"));
  const sync = ws.kibi(["sync"]);
  expect(sync.status).toBe(0);
  expect(sync.stdout).toContain(
    "checkQuota renamed to assertWithinQuota (links kept: ",
  );

  const manifest = ws.read(".kb/symbols.yaml");
  expect(manifest.match(/^ {4}title: /gm)).toHaveLength(1);
  expect(manifest).toContain("title: assertWithinQuota");
  expect(manifest).not.toContain("checkQuota");
  expect(manifest).toContain("target: REQ-quota-check-allow-fewer-than-10");

  ws.git("add", "-A");
  const check = ws.kibi(["check", "--staged"]);
  expect(check.status).toBe(0);
  expect(check.stdout).not.toContain("BLOCKS COMMIT");
  ws.git("commit", "-q", "-m", "refactor: rename the quota check");

  const rows = (
    ws.json(["query"], { sourceFile: "src/quota.ts" }).data as {
      entities: Array<{ id: string; type: string; title: string }>;
    }
  ).entities;
  expect(rows.map((row) => row.id).sort()).toEqual([
    "REQ-quota-check-allow-fewer-than-10",
    "SYM-quota-check-quota",
  ]);
  expect(rows.find((row) => row.type === "symbol")?.title).toBe(
    "assertWithinQuota",
  );
  expect(ws.text(["search", "quota"])).toContain(
    "REQ-quota-check-allow-fewer-than-10",
  );
}, 120_000);

const REFUNDS = `export function checkRefundsToday(count: number): boolean {
  return countRefundsToday(count) < 5 || createRefundError("limit") === null;
}

export function countRefundsToday(count: number): number {
  return count + 1;
}

export function createRefundError(reason: string): Error | null {
  return reason === "" ? null : new Error(reason);
}
`;

for (const flags of [[], ["--refresh-symbol-coordinates"]]) {
  test(`a sed rename of three exported names at once moves the links of the one whose body only calls the others (kibi sync ${flags.join(" ")})`, () => {
    const ws = createConsumerWorkspace("kibi-sync-rename-calls-");
    workspace = ws;
    ws.write("package.json", '{"name":"refunds","version":"1.0.0"}\n');
    ws.write("src/refunds.ts", REFUNDS);
    ws.write(
      "src/use.ts",
      'import { checkRefundsToday } from "./refunds";\n\nconsole.log(checkRefundsToday(2));\n',
    );
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "init");
    ws.json(["upsert"], {
      type: "test",
      id: "TEST-refunds",
      properties: { title: "Refund limit test", status: "passing" },
      document: {
        body: "Checks that the refund limit allows fewer than five refunds a day, by calling it with a small count and reading the answer.\n",
      },
    });
    ws.json(["record"], {
      statement: "Refunds per account are limited each day.",
      why: "The limit bounds how much money one account can move out in a day.",
      saidBy: "agent",
      code: [{ file: "src/refunds.ts", symbol: "checkRefundsToday" }],
      test: "TEST-refunds",
    });
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "base");

    for (const file of ["src/refunds.ts", "src/use.ts"])
      ws.write(
        file,
        ws
          .read(file)
          .replaceAll("checkRefundsToday", "assertWithinRefundQuota")
          .replaceAll("countRefundsToday", "countRefundsSent")
          .replaceAll("createRefundError", "createQuotaError"),
      );
    const sync = ws.kibi(["sync", ...flags]);
    expect(sync.status).toBe(0);
    expect(sync.stdout).toContain(
      "checkRefundsToday renamed to assertWithinRefundQuota (links kept: ",
    );
    expect(`${sync.stdout}${sync.stderr}`).not.toContain(
      "no unique declaration",
    );
    const manifest = ws.read(".kb/symbols.yaml");
    expect(manifest.match(/^ {4}title: /gm)).toHaveLength(1);
    expect(manifest).toContain("title: assertWithinRefundQuota");
    expect(manifest).not.toContain("checkRefundsToday");
  }, 120_000);
}

test("a rename whose helper is a nested, unexported function of a factory in another file keeps the links of the caller (kibi sync --refresh-symbol-coordinates)", () => {
  const ws = createConsumerWorkspace("kibi-sync-rename-factory-");
  workspace = ws;
  ws.write("package.json", '{"name":"refunds","version":"1.0.0"}\n');
  ws.write(
    "src/repo.ts",
    [
      "export function createRepo() {",
      "  async function countRefundsToday(account: string): Promise<number> {",
      "    return account.length;",
      "  }",
      "  return { countRefundsToday };",
      "}",
      "",
    ].join("\n"),
  );
  ws.write(
    "src/refund-cases.ts",
    [
      'import { createRepo } from "./repo";',
      "",
      "const repo = createRepo();",
      "",
      "export async function checkRefundsToday(account: string): Promise<boolean> {",
      "  return (await repo.countRefundsToday(account)) < 5;",
      "}",
      "",
    ].join("\n"),
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "init");
  ws.json(["upsert"], {
    type: "test",
    id: "TEST-refund-cases",
    properties: { title: "Refund cases test", status: "passing" },
    document: {
      body: "Checks that the refund limit allows fewer than five refunds a day, by calling it with one account and reading the answer.\n",
    },
  });
  ws.json(["record"], {
    statement: "Refunds per account are limited each day.",
    why: "The limit bounds how much money one account can move out in a day.",
    saidBy: "agent",
    code: [{ file: "src/refund-cases.ts", symbol: "checkRefundsToday" }],
    test: "TEST-refund-cases",
  });
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");

  for (const file of ["src/repo.ts", "src/refund-cases.ts"])
    ws.write(
      file,
      ws
        .read(file)
        .replaceAll("checkRefundsToday", "assertWithinRefundQuota")
        .replaceAll("countRefundsToday", "countRefundsSent"),
    );
  const sync = ws.kibi(["sync", "--refresh-symbol-coordinates"]);
  expect(sync.status).toBe(0);
  expect(sync.stdout).toContain(
    "checkRefundsToday renamed to assertWithinRefundQuota (links kept: ",
  );
  expect(`${sync.stdout}${sync.stderr}`).not.toContain("no unique declaration");
  const manifest = ws.read(".kb/symbols.yaml");
  expect(manifest.match(/^ {4}title: /gm)).toHaveLength(1);
  expect(manifest).toContain("title: assertWithinRefundQuota");
}, 120_000);

test("a rename of an exported function whose name is also a wrapper property and many test stubs keeps the links (kibi sync)", () => {
  const ws = createConsumerWorkspace("kibi-sync-rename-wrappers-");
  workspace = ws;
  ws.write("package.json", '{"name":"refunds","version":"1.0.0"}\n');
  ws.write(
    "src/refunds.usecases.ts",
    "export function checkRefundLimit(userId: string): boolean {\n  return repo.countSentToday(userId) < 5;\n}\n",
  );
  ws.write(
    "src/repo.ts",
    "export function createRepo() {\n  async function countSentToday(userId: string) {\n    return userId.length;\n  }\n  return { countSentToday };\n}\n",
  );
  for (const route of ["a", "b"])
    ws.write(
      `src/routes-${route}.ts`,
      "const deps = {\n  checkRefundLimit: async ({ userId, now }) => checkRefundLimit({ userId, now }),\n};\n",
    );
  ws.write(
    "src/refunds.usecases.test.ts",
    Array.from(
      { length: 14 },
      (_, i) =>
        `const stub${i} = {\n  checkRefundLimit: async () => ${i < 10 ? "{}" : i},\n};\n`,
    ).join(""),
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "init");
  ws.json(["upsert"], {
    type: "test",
    id: "TEST-refund-wrappers",
    properties: { title: "Refund limit wrapper test", status: "passing" },
    document: {
      body: "Checks that the refund limit allows fewer than five refunds a day, by calling it with one user and reading the answer.\n",
    },
  });
  ws.json(["record"], {
    statement: "Refunds per account are limited each day.",
    why: "The limit bounds how much money one account can move out in a day.",
    saidBy: "agent",
    code: [{ file: "src/refunds.usecases.ts", symbol: "checkRefundLimit" }],
    test: "TEST-refund-wrappers",
  });
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");

  for (const file of [
    "src/refunds.usecases.ts",
    "src/repo.ts",
    "src/routes-a.ts",
    "src/routes-b.ts",
    "src/refunds.usecases.test.ts",
  ])
    ws.write(
      file,
      ws
        .read(file)
        .replaceAll("checkRefundLimit", "assertRefundLimit")
        .replaceAll("countSentToday", "countSent"),
    );
  const sync = ws.kibi(["sync"]);
  expect(sync.status).toBe(0);
  expect(sync.stdout).toContain(
    "checkRefundLimit renamed to assertRefundLimit (links kept: ",
  );
  const manifest = ws.read(".kb/symbols.yaml");
  expect(manifest.match(/^ {4}title: /gm)).toHaveLength(1);
  expect(manifest).toContain("title: assertRefundLimit");
  expect(manifest).not.toContain("checkRefundLimit");
}, 120_000);
