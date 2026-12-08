import { afterAll, beforeAll, describe, expect, test } from "bun:test";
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

const STOPGAP = "Nobody is in more than one organization for now";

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
