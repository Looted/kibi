import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  droppedStopgapNote,
  stopgapSentences,
} from "../../src/operations/mutation/assumptions.js";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * What a requirement rests on (`rests_on`) outlives the requirement that
 * stated it: a write that supersedes it keeps its assumptions unless it sets
 * its own, a write that sets its own is told what it left out, a reason that
 * reads like a stopgap with no assumption recorded is pointed at `rests_on`,
 * and the stored list reads back through kb_query.
 */

let workspace: ConsumerWorkspace;

const STOPGAP = "Only one warehouse ships orders for now";

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-upsert-assumptions-");
  workspace.sync();
}, 300_000);

afterAll(() => workspace?.cleanup());

function upsert(input: Json): Json {
  const result = workspace.json(["upsert"], input) as {
    status: unknown;
    data: Json;
    error?: unknown;
  };
  expect(result.error).toBeUndefined();
  expect(result.status).toBe("success");
  return result.data;
}

function attempt(input: Json): {
  status: unknown;
  message: string;
  data: Json;
} {
  const result = workspace.json(["upsert"], input) as {
    status: unknown;
    data?: Json;
    error?: { message?: string };
    nextActions?: Json[];
  };
  return {
    status: result.status,
    message: result.error?.message ?? "",
    data: { ...(result.data ?? {}), envelopeNextActions: result.nextActions },
  };
}

function reasons(data: Json): string[] {
  const actions = (data.envelopeNextActions ??
    data.nextActions ??
    []) as Json[];
  return actions.map((action) => String(action.reason));
}

function stored(id: string): Json | undefined {
  const result = workspace.json(["query"], { type: "req", id });
  return ((result.data as Json).entities as Json[])[0];
}

function notes(data: Json, marker: string): string[] {
  return ((data.warnings ?? []) as string[]).filter((warning) =>
    warning.includes(marker),
  );
}

function requirement(
  id: string,
  statement: string,
  extra: Record<string, unknown> = {},
  relationships: Json[] = [],
  why = "The team asked for it.",
): Json {
  return {
    type: "req",
    id,
    properties: {
      title: statement.replace(/\.$/, ""),
      status: "open",
      origin: { kind: "agent", ref: "Team chat" },
      ...extra,
    },
    document: {
      body: `${statement}\n\n## Why this changed\n\nThe team changed the limit after the pilot.\n`,
    },
    why,
    ...(relationships.length > 0 ? { relationships } : {}),
  };
}

describe("kb_upsert keeps what a requirement rests on", () => {
  test("a superseding requirement keeps the assumptions it does not restate", () => {
    upsert(
      requirement(
        "REQ-invite-cap",
        "A user must send at most 10 invitations a day per organization.",
        { rests_on: [STOPGAP] },
      ),
    );
    expect(stored("REQ-invite-cap")?.rests_on).toEqual([STOPGAP]);
    expect(workspace.read(".kb/requirements/REQ-invite-cap.md")).toContain(
      `rests_on:\n  - ${STOPGAP}`,
    );

    const data = upsert(
      requirement(
        "REQ-invite-cap-25",
        "A user must send at most 25 invitations a day per organization.",
        {},
        [
          {
            type: "supersedes",
            from: "REQ-invite-cap-25",
            to: "REQ-invite-cap",
          },
        ],
      ),
    );
    expect(stored("REQ-invite-cap-25")?.rests_on).toEqual([STOPGAP]);
    expect(notes(data, "keeps what REQ-invite-cap rested on")).toEqual([
      `REQ-invite-cap-25 keeps what REQ-invite-cap rested on: "${STOPGAP}". A replaced decision does not end its assumptions; remove one from REQ-invite-cap-25's rests_on only when the person says it no longer holds.`,
    ]);
  }, 240_000);

  test("a superseding write that leaves an assumption out of its own rests_on is refused without cited words", () => {
    const write = (origin: Record<string, unknown>) =>
      requirement(
        "REQ-invite-cap-30",
        "A user must send at most 30 invitations a day per organization.",
        {
          rests_on: ["Invitations are sent by people, not scripts"],
          origin,
        },
        [
          {
            type: "supersedes",
            from: "REQ-invite-cap-30",
            to: "REQ-invite-cap-25",
          },
        ],
      );
    const refused = attempt(write({ kind: "agent" }));
    expect(refused.status).not.toBe("success");
    expect(refused.message).toContain(
      `it leaves out what REQ-invite-cap-25 rested on: "${STOPGAP}".`,
    );
    expect(refused.message).toContain(
      "Keep each in REQ-invite-cap-30's rests_on, or cite the person's words saying it no longer holds in origin.ref.",
    );
    expect(stored("REQ-invite-cap-30")).toBeUndefined();

    const data = upsert(
      write({
        kind: "agent",
        ref: 'Maintainer: "the cap now applies per user."',
      }),
    );
    expect(stored("REQ-invite-cap-30")?.rests_on).toEqual([
      "Invitations are sent by people, not scripts",
    ]);
    expect(notes(data, "leaves out what")).toEqual([
      `REQ-invite-cap-30 leaves out what REQ-invite-cap-25 rested on: "${STOPGAP}", on the words cited in origin.ref. Those words are the only record that it no longer holds.`,
    ]);
    expect(reasons(data)).toContain(notes(data, "leaves out what")[0]);
  }, 240_000);

  test("a stopgap sentence of the old reason is carried when the write sets no rests_on", () => {
    const reason =
      "Seats are billed per organization. Fine for now, since nobody on the pilot is in more than one org.";
    upsert(
      requirement(
        "REQ-org-cap",
        "A user must belong to at most 3 organizations.",
        {},
        [],
        reason,
      ),
    );
    const data = upsert(
      requirement(
        "REQ-org-cap-5",
        "A user must belong to at most 5 organizations.",
        {},
        [{ type: "supersedes", from: "REQ-org-cap-5", to: "REQ-org-cap" }],
      ),
    );
    const sentence =
      "Fine for now, since nobody on the pilot is in more than one org.";
    expect(stored("REQ-org-cap-5")?.rests_on).toEqual([sentence]);
    const [note] = notes(data, "keeps what REQ-org-cap rested on");
    expect(note).toContain(`"${sentence}"`);
    expect(note).toContain(
      "comes from the recorded reason of REQ-org-cap, not its rests_on",
    );
    expect(reasons(data)).toContain(note);
  }, 240_000);

  test("a stopgap sentence is carried when a later write adds the supersedes link", () => {
    const sentence =
      "Fine for now, since nobody on the pilot is in more than one org.";
    upsert(
      requirement(
        "REQ-org-cap-7",
        "A user must belong to at most 7 organizations.",
        { rests_on: ["Orgs are created by staff"] },
      ),
    );
    const data = upsert({
      type: "req",
      id: "REQ-org-cap-7",
      properties: {
        title: "A user must belong to at most 7 organizations",
        status: "open",
      },
      relationships: [
        { type: "supersedes", from: "REQ-org-cap-7", to: "REQ-org-cap" },
      ],
    });
    expect(stored("REQ-org-cap-7")?.rests_on).toEqual([
      "Orgs are created by staff",
      sentence,
    ]);
    expect(notes(data, "keeps what REQ-org-cap rested on")).toHaveLength(1);
  }, 240_000);

  test("[] and a partial list are refused when they leave out a stopgap sentence", () => {
    const sentence =
      "Fine for now, since nobody on the pilot is in more than one org.";
    const supersede = (id: string, restsOn: string[], origin: Json) =>
      requirement(
        id,
        "A user must belong to at most 9 organizations.",
        { rests_on: restsOn, origin },
        [{ type: "supersedes", from: id, to: "REQ-org-cap" }],
      );
    const empty = attempt(supersede("REQ-org-cap-9", [], { kind: "agent" }));
    expect(empty.status).not.toBe("success");
    expect(empty.message).toContain(`"${sentence}"`);
    expect(empty.message).toContain(
      "comes from the recorded reason of REQ-org-cap",
    );
    const partial = attempt(
      supersede("REQ-org-cap-9", ["Orgs are created by staff"], {
        kind: "agent",
      }),
    );
    expect(partial.status).not.toBe("success");
    expect(stored("REQ-org-cap-9")).toBeUndefined();
    // Keeping the sentence, even inside a longer entry, needs no citation.
    upsert(
      supersede("REQ-org-cap-9", [`Pilot only. ${sentence}`], {
        kind: "agent",
        ref: "Team chat",
      }),
    );
    expect(stored("REQ-org-cap-9")).toBeDefined();
  }, 240_000);

  test("an unchanged origin.ref is not cited words", () => {
    const again = attempt(
      requirement(
        "REQ-org-cap-9",
        "A user must belong to at most 9 organizations.",
        { rests_on: ["Orgs are created by staff"] },
        [{ type: "supersedes", from: "REQ-org-cap-9", to: "REQ-org-cap" }],
      ),
    );
    // The stored requirement already cites "Team chat": same ref, so refused.
    expect(again.status).not.toBe("success");
    expect(again.message).toContain("cite the person's words");
  }, 240_000);

  test("a dry run reports the refusal as invalid", () => {
    const result = workspace.json(["upsert"], {
      ...requirement(
        "REQ-org-cap-11",
        "A user must belong to at most 11 organizations.",
        { rests_on: [], origin: { kind: "agent" } },
        [{ type: "supersedes", from: "REQ-org-cap-11", to: "REQ-org-cap" }],
      ),
      dryRun: true,
    }) as { status: unknown; data: Json };
    expect(result.status).not.toBe("success");
    expect(result.data.valid).toBe(false);
    expect(stored("REQ-org-cap-11")).toBeUndefined();
  }, 240_000);

  test("the stopgap notes are also in nextActions", () => {
    const data = upsert(
      requirement(
        "REQ-note-actions",
        "A report must list at most 100 rows.",
        {},
        [],
        "Reports are paged. It is fine for now since nobody exports more than that.",
      ),
    );
    const [note] = notes(data, "rests on something that may not last");
    expect(note).toBeDefined();
    expect(reasons(data)).toContain(note);
  }, 240_000);

  test("a reason that reads like a stopgap, with nothing in rests_on, is pointed at rests_on", () => {
    const data = upsert(
      requirement(
        "REQ-member-cap",
        "An organization must have at most 50 members.",
        {},
        [],
        "Billing counts seats per organization. It is fine for now since nobody is on the enterprise plan.",
      ),
    );
    expect(notes(data, "rests on something that may not last")).toEqual([
      `REQ-member-cap's reason rests on something that may not last: "It is fine for now since nobody is on the enterprise plan.". If the person said it, record it in REQ-member-cap's rests_on in their words, so it stays with the decision when the decision is replaced.`,
    ]);
    // Recorded, the note is not repeated.
    const again = upsert({
      type: "req",
      id: "REQ-member-cap",
      properties: {
        title: "An organization must have at most 50 members",
        status: "open",
        rests_on: ["Nobody is on the enterprise plan"],
      },
    });
    expect(notes(again, "rests on something that may not last")).toEqual([]);
  }, 240_000);

  test("the note quotes every stopgap sentence, strongest first, not an unrelated weak match", () => {
    const data = upsert(
      requirement(
        "REQ-account-lock",
        "An account must be locked after 5 failed sign-ins.",
        {},
        [],
        "Accounts are locked until an admin reviews them. Fine for now, since nobody on the pilot is in more than one org.",
      ),
    );
    expect(notes(data, "rests on something that may not last")).toEqual([
      `REQ-account-lock's reason rests on something that may not last: "Fine for now, since nobody on the pilot is in more than one org."; "Accounts are locked until an admin reviews them.". If the person said it, record it in REQ-account-lock's rests_on in their words, so it stays with the decision when the decision is replaced.`,
    ]);
  }, 240_000);

  test("the note quotes at most two stopgap sentences", () => {
    expect(
      stopgapSentences(
        "Fine for now. It is temporary. Only at the moment. Until later.",
      ),
    ).toEqual(["Fine for now.", "It is temporary."]);
    expect(stopgapSentences("Nothing here.")).toEqual([]);
    expect(
      stopgapSentences("Kept as long as it fits. Holds until then."),
    ).toEqual(["Kept as long as it fits.", "Holds until then."]);
  });

  test("droppedStopgapNote needs an earlier reason, no rests_on, and a sentence that is gone", () => {
    const before = { rationale: "Fine for now. Billing is monthly." };
    expect(droppedStopgapNote("REQ-x", undefined, before)).toBeUndefined();
    expect(
      droppedStopgapNote("REQ-x", before, { rationale: "Billing is yearly." }),
    ).toContain('drops what it rested on: "Fine for now."');
    expect(
      droppedStopgapNote("REQ-x", before, {
        rationale: "Billing is yearly.",
        rests_on: ["Only one warehouse ships orders"],
      }),
    ).toBeUndefined();
    expect(
      droppedStopgapNote("REQ-x", { rationale: "" }, { rationale: "New." }),
    ).toBeUndefined();
    expect(
      droppedStopgapNote("REQ-x", { rationale: "Fine for now." }, {}),
    ).toContain("Fine for now.");
  });

  test("a rewritten reason that drops a stopgap sentence is told which", () => {
    upsert(
      requirement(
        "REQ-ship-cap",
        "A shipment must hold at most 20 parcels.",
        {},
        [],
        "Carriers bill per parcel. Fine for now since only one warehouse ships orders.",
      ),
    );
    const data = upsert({
      type: "req",
      id: "REQ-ship-cap",
      properties: {
        title: "A shipment must hold at most 20 parcels",
        status: "open",
      },
      why: "Carriers bill per parcel and cap the weight.",
    });
    expect(notes(data, "drops what it rested on")).toEqual([
      `REQ-ship-cap's new reason drops what it rested on: "Fine for now since only one warehouse ships orders.". If it still holds, record it in REQ-ship-cap's rests_on; if the person said it no longer holds, cite their words in origin.ref.`,
    ]);
    // A reason that keeps the sentence, or a requirement with rests_on, is not told.
    const kept = upsert({
      type: "req",
      id: "REQ-ship-cap",
      properties: {
        title: "A shipment must hold at most 20 parcels",
        status: "open",
      },
      why: "Carriers bill per weight. Fine for now since only one warehouse ships orders.",
    });
    expect(notes(kept, "drops what it rested on")).toEqual([]);
    const recorded = upsert({
      type: "req",
      id: "REQ-ship-cap",
      properties: {
        title: "A shipment must hold at most 20 parcels",
        status: "open",
        rests_on: ["Only one warehouse ships orders"],
      },
      why: "Carriers bill per weight.",
    });
    expect(notes(recorded, "drops what it rested on")).toEqual([]);
  }, 240_000);

  test("a new requirement, or a reason that never had a stopgap, is not told it dropped one", () => {
    const created = upsert(
      requirement(
        "REQ-label-size",
        "A label must be at most 10 cm wide.",
        {},
        [],
        "Printers are 10 cm wide.",
      ),
    );
    expect(notes(created, "drops what it rested on")).toEqual([]);
    const changed = upsert({
      type: "req",
      id: "REQ-label-size",
      properties: {
        title: "A label must be at most 10 cm wide",
        status: "open",
      },
      why: "Printers are 10 cm wide and ink is costly.",
    });
    expect(notes(changed, "drops what it rested on")).toEqual([]);
  }, 240_000);

  test("an empty rests_on on a superseding write is refused unless it cites the person's words", () => {
    upsert(
      requirement(
        "REQ-seat-cap",
        "An organization must have at most 40 seats.",
        { rests_on: [STOPGAP] },
      ),
    );
    const write = (origin: Record<string, unknown>) =>
      requirement(
        "REQ-seat-cap-60",
        "An organization must have at most 60 seats.",
        { rests_on: [], origin },
        [{ type: "supersedes", from: "REQ-seat-cap-60", to: "REQ-seat-cap" }],
      );
    const refused = attempt(write({ kind: "agent" }));
    expect(refused.status).not.toBe("success");
    expect(refused.message).toContain(`"${STOPGAP}"`);
    expect(stored("REQ-seat-cap-60")).toBeUndefined();
    const data = upsert(
      write({
        kind: "agent",
        ref: 'Maintainer: "no limit on warehouses now."',
      }),
    );
    expect(stored("REQ-seat-cap-60")?.rests_on ?? []).toEqual([]);
    expect(workspace.read(".kb/requirements/REQ-seat-cap-60.md")).not.toContain(
      "rests_on",
    );
    expect(notes(data, "keeps what")).toEqual([]);
    expect(notes(data, "leaves out what")).toHaveLength(1);
  }, 240_000);

  test("an empty rests_on on an update replaces the stored list instead of merging with it", () => {
    upsert(
      requirement("REQ-team-cap", "A team must have at most 12 members.", {
        rests_on: [STOPGAP, "Teams are created by staff"],
      }),
    );
    expect(stored("REQ-team-cap")?.rests_on).toEqual([
      STOPGAP,
      "Teams are created by staff",
    ]);
    upsert({
      type: "req",
      id: "REQ-team-cap",
      properties: {
        title: "A team must have at most 12 members",
        status: "open",
        rests_on: [],
      },
    });
    expect(stored("REQ-team-cap")?.rests_on ?? []).toEqual([]);
    const file = workspace.read(".kb/requirements/REQ-team-cap.md");
    expect(file).not.toContain("rests_on");
    expect(file).not.toContain("Teams are created by staff");
    // The file still loads: the KB reads it back after a sync.
    workspace.sync();
    expect(stored("REQ-team-cap")?.rests_on ?? []).toEqual([]);
  }, 240_000);

  test("a blank entry in rests_on is still rejected", () => {
    const result = workspace.json(["upsert"], {
      type: "req",
      id: "REQ-team-cap",
      properties: {
        title: "A team must have at most 12 members",
        status: "open",
        rests_on: ["  "],
      },
    }) as { status: unknown };
    expect(result.status).not.toBe("success");
  }, 240_000);
});

describe("kb_upsert notes a statement that closes a list the person's words left open", () => {
  test("the note is in the warnings and in nextActions, and the write succeeds", () => {
    const data = upsert(
      requirement(
        "REQ-hook-payload",
        "The webhook payload must carry only ids, names and dates.",
        {
          origin: {
            kind: "human",
            ref: "Names, ids and dates are fine to send.",
          },
        },
      ),
    );
    const [note] = notes(data, "the person's words do not");
    expect(note).toStartWith(
      `REQ-hook-payload's statement says "only", and the person's words do not: "Names, ids and dates are fine to send."`,
    );
    expect(reasons(data)).toContain(note);
    expect(stored("REQ-hook-payload")).toBeDefined();
  }, 240_000);
});
