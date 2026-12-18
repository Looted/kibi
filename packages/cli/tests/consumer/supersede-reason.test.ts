import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The reason of a requirement outlives the requirement that first stated it.
 * A write that supersedes one carries its reason or drops it on the person's
 * words (kb_upsert and kb_record refuse one that does neither, with the call
 * that carries it), and a search answer and a query show the earlier reasons
 * beside the requirement that replaced them, saying so when one records none.
 */

let workspace: ConsumerWorkspace;

const OWNERS = "Owners forget to add themselves to the allowed senders.";
const FORGED = "A forged mail got into the archive.";

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-supersede-reason-");
  workspace.write(
    "src/intake.ts",
    "export function acceptMail(sender: string): boolean {\n  return sender.endsWith('@example.org');\n}\n",
  );
  workspace.git("add", "src");
  workspace.sync();
}, 300_000);

afterAll(() => workspace?.cleanup());

type Result = {
  status: string;
  data: Json;
  error?: { message?: string };
  nextActions?: Array<{ operation: string; input: Json }>;
};

function call(operation: string, input: Json): Result {
  return workspace.json([operation], input) as Result;
}

function succeed(operation: string, input: Json): Result {
  const result = call(operation, input);
  expect(result.status, JSON.stringify(result)).toBe("success");
  return result;
}

function stored(id: string): Json | undefined {
  const result = workspace.json(["query"], { type: "req", id });
  return ((result.data as Json).entities as Json[])[0];
}

// A requirement whose document says nothing about why (no "Why this changed"
// section either) records no reason: "Reason not stated" without the person's
// words is a placeholder, and the body's section would answer instead.
function requirement(
  id: string,
  statement: string,
  why: string | undefined,
  extra: Json = {},
  supersedes?: string,
  origin: Json = { kind: "agent", ref: "Team chat" },
): Json {
  return {
    type: "req",
    id,
    properties: {
      title: statement.replace(/\.$/, ""),
      status: "open",
      origin,
    },
    document: {
      body: `${statement}\n\n## Why this changed\n\nThe rule was narrowed.\n`,
    },
    ...(why === undefined ? {} : { why }),
    ...(supersedes === undefined
      ? {}
      : { relationships: [{ type: "supersedes", from: id, to: supersedes }] }),
    ...extra,
  };
}

describe("a replacement carries the reason of what it replaces", () => {
  test("a write that records only its own reason is refused with the call that carries both", () => {
    succeed(
      "upsert",
      requirement(
        "REQ-intake-owner",
        "Intake mail is accepted from allowed senders and owners.",
        OWNERS,
      ),
    );
    const input = requirement(
      "REQ-intake-forwarded",
      "Intake mail is accepted from allowed senders and owners, not forwarded.",
      FORGED,
      {},
      "REQ-intake-owner",
    );
    const refused = call("upsert", input);
    expect(refused.status).toBe("error");
    const message = refused.error?.message ?? "";
    expect(message).toContain(
      "REQ-intake-forwarded rejected: it supersedes REQ-intake-owner",
    );
    expect(message).toContain(`REQ-intake-owner: "${OWNERS}"`);
    expect(message).toContain("dropsReason");
    expect(stored("REQ-intake-forwarded")).toBeUndefined();

    // One retry: the call the refusal carries is the write that passes.
    const [retry] = refused.nextActions ?? [];
    expect(retry?.operation).toBe("kb_upsert");
    expect(retry?.input.why).toBe(`${FORGED} ${OWNERS}`);
    succeed("upsert", retry?.input as Json);
    expect(stored("REQ-intake-forwarded")?.rationale).toContain(OWNERS);
    expect(stored("REQ-intake-forwarded")?.rationale).toContain(FORGED);
  }, 300_000);

  test("a reason that already holds the earlier one is not asked again", () => {
    succeed(
      "upsert",
      requirement(
        "REQ-intake-spam",
        "Intake mail with a spam score over 5 is dropped.",
        "Junk lands in the archive. Support reads it twice.",
      ),
    );
    const data = succeed(
      "upsert",
      requirement(
        "REQ-intake-spam-4",
        "Intake mail with a spam score over 4 is dropped.",
        "More junk got through at 5; junk lands in the archive. Support reads it twice",
        {},
        "REQ-intake-spam",
      ),
    ).data;
    expect(data.warnings).not.toContain("rejected");
  }, 300_000);

  test("the person's words in origin.ref and dropsReason drop it, and the write says so", () => {
    succeed(
      "upsert",
      requirement(
        "REQ-intake-fax",
        "Intake accepts faxes.",
        "The branch office only has a fax line.",
      ),
    );
    const words = "the branch office closed, forget the fax line";
    const dropped = (dropsReason: string) =>
      requirement(
        "REQ-intake-no-fax",
        "Intake does not accept faxes.",
        "Nobody sends them any more.",
        { dropsReason },
        "REQ-intake-fax",
        { kind: "human", ref: `Maintainer: "${words}."` },
      );
    // Words that origin.ref does not cite are no one's words.
    const refused = call("upsert", dropped("the fax line is not needed"));
    expect(refused.status).toBe("error");
    expect(stored("REQ-intake-no-fax")).toBeUndefined();
    // One word is not a sentence of anyone's.
    expect(call("upsert", dropped("forget")).status).toBe("error");
    const result = succeed("upsert", dropped("forget the fax line"));
    const notes = (result.data.warnings ?? []) as string[];
    expect(
      notes.filter((note) =>
        note.includes(
          'REQ-intake-no-fax leaves out the reason of REQ-intake-fax on the words it cites: "forget the fax line"',
        ),
      ),
    ).toHaveLength(1);
    expect(stored("REQ-intake-no-fax")?.rationale).toBe(
      "Nobody sends them any more.",
    );
  }, 300_000);

  test("a replaced requirement with no recorded reason has none to carry", () => {
    succeed(
      "upsert",
      requirement(
        "REQ-intake-bare",
        "Intake mail is stored.",
        "Reason not stated",
        { document: { body: "Intake mail is stored.\n" } },
      ),
    );
    succeed(
      "upsert",
      requirement(
        "REQ-intake-bare-2",
        "Intake mail is stored for a year.",
        "Retention is a year.",
        {},
        "REQ-intake-bare",
      ),
    );
  }, 300_000);

  test("a dry run refuses as the write does, and a later write of the replacement is not asked again", () => {
    succeed(
      "upsert",
      requirement("REQ-intake-quota", "Intake takes 100 mails a day.", OWNERS),
    );
    const input = requirement(
      "REQ-intake-quota-2",
      "Intake takes 200 mails a day.",
      FORGED,
      {},
      "REQ-intake-quota",
    );
    const preview = call("upsert", { ...input, dryRun: true });
    expect(JSON.stringify(preview)).toContain("neither carries nor drops");
    expect(stored("REQ-intake-quota-2")).toBeUndefined();
    succeed("upsert", { ...input, why: `${FORGED} ${OWNERS}` });
    // The link is stored now; an update that repeats it records a new reason.
    succeed("upsert", { ...input, why: FORGED });
  }, 300_000);

  test("a link added to a requirement later is judged against the reason it already records", () => {
    succeed(
      "upsert",
      requirement("REQ-intake-late", "Intake takes 300 mails a day.", FORGED),
    );
    const link = {
      type: "req",
      id: "REQ-intake-late",
      properties: { title: "Intake takes 300 mails a day", status: "open" },
      relationships: [
        {
          type: "supersedes",
          from: "REQ-intake-late",
          to: "REQ-intake-owner",
        },
      ],
    };
    const refused = call("upsert", link);
    expect(refused.status).toBe("error");
    expect(refused.nextActions?.[0]?.input.why).toBe(`${FORGED} ${OWNERS}`);
  }, 300_000);

  test("kb_record refuses the same replacement and returns the kb_record call that carries the reason", () => {
    const record = (extra: Json) => ({
      statement: "Intake mail must not be forwarded mail.",
      why: FORGED,
      saidBy: "user",
      quote: "Forwarded mail must not get in.",
      code: [{ file: "src/intake.ts", symbol: "acceptMail" }],
      supersedes: ["REQ-intake-owner"],
      ...extra,
    });
    const refused = call("record", record({}));
    expect(refused.status).toBe("error");
    expect(refused.error?.message ?? "").toContain(`"${OWNERS}"`);
    const [retry] = refused.nextActions ?? [];
    expect(retry?.operation).toBe("kb_record");
    expect(retry?.input.why).toBe(`${FORGED} ${OWNERS}`);
    expect(retry?.input.supersedes).toEqual(["REQ-intake-owner"]);
    const recorded = succeed("record", retry?.input as Json);
    const id = recorded.data.id as string;
    expect(stored(id)?.rationale).toBe(`${FORGED} ${OWNERS}`);

    // Dropped on the person's words, it records only the new reason, which
    // must be long enough to be the replacement's "Why this changed".
    const longWhy = `${FORGED} Bounced mail repeats the same forged sender, so the archive keeps filling up.`;
    const dropped = succeed(
      "record",
      record({
        why: longWhy,
        statement: "Intake mail must not be bounced mail.",
        quote: "Bounced mail must not get in, and forget the owners.",
        dropsReason: "forget the owners",
      }),
    );
    expect(stored(dropped.data.id as string)?.rationale).toBe(longWhy);
  }, 300_000);

  test("a reason sent inside properties is refused as misplaced, not as a missing reason", () => {
    const placed = requirement(
      "REQ-intake-misplaced",
      "Intake mail is not accepted from relays.",
      undefined,
      {},
      "REQ-intake-owner",
    );
    const misplaced = {
      ...placed,
      properties: {
        ...(placed.properties as Json),
        why: `${FORGED} ${OWNERS}`,
      },
    };
    const refused = call("upsert", misplaced);
    expect(refused.status).toBe("error");
    const message = refused.error?.message ?? "";
    expect(message).toContain("'why' sent inside properties");
    expect(message).toContain("top level of the input");
    expect(message).not.toContain("neither carries");
    expect(message).toContain(`"why":"${FORGED} ${OWNERS}"`);
    expect(stored("REQ-intake-misplaced")).toBeUndefined();

    const dropsReason = call("upsert", {
      ...placed,
      properties: {
        ...(placed.properties as Json),
        dropsReason: "forget the owners",
      },
    });
    expect(dropsReason.error?.message ?? "").toContain(
      "'dropsReason' sent inside properties",
    );
  }, 300_000);
});

describe("a result shows the reasons of what a requirement replaced", () => {
  test("kb_query lists each earlier reason, or says none is recorded", () => {
    succeed(
      "upsert",
      requirement(
        "REQ-intake-nowhy",
        "Intake keeps a log.",
        "Reason not stated",
        { document: { body: "Intake keeps a log.\n" } },
      ),
    );
    succeed(
      "upsert",
      requirement(
        "REQ-intake-log",
        "Intake keeps a log for a year.",
        `${FORGED} ${OWNERS}`,
        {},
        "REQ-intake-nowhy",
      ),
    );
    succeed("upsert", {
      type: "req",
      id: "REQ-intake-log",
      properties: { title: "Intake keeps a log for a year", status: "open" },
      relationships: [
        { type: "supersedes", from: "REQ-intake-log", to: "REQ-intake-owner" },
      ],
    });
    const result = workspace.json(["query"], {
      type: "req",
      id: "REQ-intake-log",
    }) as { data: Json };
    const [row] = (result.data as Json).entities as Json[];
    expect(row?.earlierReasons).toEqual([
      { id: "REQ-intake-nowhy" },
      { id: "REQ-intake-owner", reason: OWNERS },
    ]);
  }, 300_000);

  test("kb_search lists them on the requirement and gives the reason of each one that no longer governs", () => {
    const result = workspace.json(["search"], {
      query: "intake keeps a log for a year",
    }) as { data: Json };
    const answer = (result.data as Json).answer as Json;
    const governing = answer.governing as Json[];
    const log = governing.find((req) => req.id === "REQ-intake-log");
    expect(log?.earlierReasons).toEqual([
      { id: "REQ-intake-nowhy" },
      { id: "REQ-intake-owner", reason: OWNERS },
    ]);
    const notGoverning = (answer.notGoverning ?? []) as Json[];
    for (const row of notGoverning) expect(typeof row.reason).toBe("string");
  }, 300_000);
});
