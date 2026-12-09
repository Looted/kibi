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

  test("a superseding write that sets its own assumptions is told what it left out", () => {
    const data = upsert(
      requirement(
        "REQ-invite-cap-30",
        "A user must send at most 30 invitations a day per organization.",
        { rests_on: ["Invitations are sent by people, not scripts"] },
        [
          {
            type: "supersedes",
            from: "REQ-invite-cap-30",
            to: "REQ-invite-cap-25",
          },
        ],
      ),
    );
    expect(stored("REQ-invite-cap-30")?.rests_on).toEqual([
      "Invitations are sent by people, not scripts",
    ]);
    expect(notes(data, "leaves out what")).toEqual([
      `REQ-invite-cap-30 leaves out what REQ-invite-cap-25 rested on: "${STOPGAP}". Keep each in REQ-invite-cap-30's rests_on unless the person said it no longer holds; if they did, cite their words in origin.ref.`,
    ]);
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

  test("an empty rests_on on a superseding write drops the assumptions and is told what it left out", () => {
    upsert(
      requirement(
        "REQ-seat-cap",
        "An organization must have at most 40 seats.",
        { rests_on: [STOPGAP] },
      ),
    );
    const data = upsert(
      requirement(
        "REQ-seat-cap-60",
        "An organization must have at most 60 seats.",
        { rests_on: [] },
        [{ type: "supersedes", from: "REQ-seat-cap-60", to: "REQ-seat-cap" }],
      ),
    );
    expect(stored("REQ-seat-cap-60")?.rests_on ?? []).toEqual([]);
    expect(workspace.read(".kb/requirements/REQ-seat-cap-60.md")).not.toContain(
      "rests_on",
    );
    expect(notes(data, "keeps what")).toEqual([]);
    expect(notes(data, "leaves out what")).toEqual([
      `REQ-seat-cap-60 leaves out what REQ-seat-cap rested on: "${STOPGAP}". Keep each in REQ-seat-cap-60's rests_on unless the person said it no longer holds; if they did, cite their words in origin.ref.`,
    ]);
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
