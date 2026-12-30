import { afterEach, describe, expect, test } from "bun:test";
import { KbRejection } from "../../../src/cli-errors.js";
import { assertFirmDecisionUnchanged } from "../../../src/operations/mutation/firm-decision-guard.js";
import type { StoredEntity } from "../../../src/operations/mutation/stored-entity.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";
import { supersedeSpec } from "../../../src/public/operations/specs/supersede.js";
import { cleanupWorkspaces, workspace, writeIn } from "../workspace.js";

afterEach(cleanupWorkspaces);

const lookupOf = (stored: StoredEntity) => ({
  exists: async () => stored !== undefined,
  entity: async () => stored,
});

const REQ_GUIDANCE =
  'With the words of the person who stated it, either write the change with origin.ref or approval_ref pointing at them, or supersede it with a new firmness: firm decision that cites them. That origin.ref or approval_ref must quote the person\'s new words agreeing to this change, not the words already recorded. Without their words, do not stop to wait: leave it as it is and, if you recommend a change, record the statement you would put there with kibi signoff --assume - (kind "supersede"), so the person settles it before the pull request';
const ADR_GUIDANCE =
  "With the words of the person who stated it, either write the change with origin.ref pointing at them, or supersede it with a new firmness: firm decision that cites them. That origin.ref must quote the person's new words agreeing to this change, not the words already recorded. Without their words, leave it and propose the change at the end of your work";

async function rejection(promise: Promise<void>): Promise<KbRejection> {
  try {
    await promise;
  } catch (error) {
    return error as KbRejection;
  }
  throw new Error("expected a rejection");
}

const input = (
  type: string,
  properties: Record<string, unknown>,
  body?: string,
): UpsertInput => ({
  type,
  id: `${type.toUpperCase()}-1`,
  properties,
  ...(body === undefined ? {} : { document: { body } }),
});

describe("assertFirmDecisionUnchanged", () => {
  test("ignores types without firmness and missing or unreadable entities", async () => {
    const root = workspace();
    const throwing = {
      exists: async () => true,
      entity: async (): Promise<StoredEntity> => {
        throw new Error("must not load");
      },
    };
    await expect(
      assertFirmDecisionUnchanged(
        input("scenario", { title: "x" }),
        root,
        throwing,
      ),
    ).resolves.toBeUndefined();
    for (const stored of [undefined, null]) {
      await expect(
        assertFirmDecisionUnchanged(
          input("req", { title: "x" }),
          root,
          lookupOf(stored),
        ),
      ).resolves.toBeUndefined();
    }
  });

  test("judges the stored data when there is no authored document", async () => {
    const root = workspace();
    const stored = {
      title: "Old",
      firmness: "firm",
      semantic_text: "Orders ship.",
      source: "mcp://kibi/upsert",
    };
    const error = await rejection(
      assertFirmDecisionUnchanged(
        input("req", { title: "New" }),
        root,
        lookupOf(stored),
      ),
    );
    expect(error).toBeInstanceOf(KbRejection);
    expect(error.code).toBe("FIRM_DECISION_LOCKED");
    expect(error.issues).toStrictEqual([]);
    expect(error.message).toBe(
      `Entity validation failed: REQ-1 is a firm decision, so kb_upsert does not change its title in place. ${REQ_GUIDANCE}.`,
    );
    expect(error.retry).toBeUndefined();
    const withStatement = await rejection(
      assertFirmDecisionUnchanged(
        input("req", { semantic_text: "  Orders ship within 1 day.  " }),
        root,
        lookupOf(stored),
      ),
    );
    expect(withStatement.issues).toStrictEqual([]);
    expect(withStatement.retry).toStrictEqual({
      operation: "kb_supersede",
      input: {
        from: "REQ-1",
        to: "<REQ-new-id>",
        statement: "Orders ship within 1 day.",
        why: "<why the prior rule no longer holds>",
        origin: {
          kind: "human",
          ref: "<quote from the user's request>",
        },
      },
      reason:
        "Not ready to send: only call kb_supersede when the person already gave words for the new rule (replace each <placeholder> with real values; never invent their words). Without their words, do not stop: leave this requirement unchanged and record your proposed change with 'kibi signoff --assume -' (kind \"supersede\").",
    });
    const allowedKeys = Object.keys(
      supersedeSpec.businessInputSchema.properties,
    );
    for (const key of Object.keys(withStatement.retry?.input ?? {})) {
      expect(allowedKeys).toContain(key);
    }
    const blankStatement = await rejection(
      assertFirmDecisionUnchanged(
        input("req", { semantic_text: "   " }),
        root,
        lookupOf(stored),
      ),
    );
    expect(blankStatement.retry?.input.statement).toBe(
      "<new requirement statement>",
    );
    writeIn(
      root,
      ".kb/requirements/REQ-1.md",
      "---\nid: REQ-1\ntype: req\ntitle: Old\nfirmness: firm\n---\nOrders ship.\n",
    );
    const authoredLookup = lookupOf({
      title: "Old",
      source: ".kb/requirements/REQ-1.md",
    });
    const withBodyNoProps = await rejection(
      assertFirmDecisionUnchanged(
        {
          type: "req",
          id: "REQ-1",
          document: { body: "Orders ship within 2 days.\n" },
        } as unknown as UpsertInput,
        root,
        authoredLookup,
      ),
    );
    expect(withBodyNoProps.retry?.input.statement).toBe(
      "Orders ship within 2 days.",
    );
    const blankSemanticWithBody = await rejection(
      assertFirmDecisionUnchanged(
        input("req", { semantic_text: "   " }, "Orders ship within 3 days.\n"),
        root,
        authoredLookup,
      ),
    );
    expect(blankSemanticWithBody.retry?.input.statement).toBe(
      "Orders ship within 3 days.",
    );
    const titleOnlyAuthored = await rejection(
      assertFirmDecisionUnchanged(
        input("req", { title: "Renamed" }),
        root,
        authoredLookup,
      ),
    );
    expect(titleOnlyAuthored.retry).toBeUndefined();
    await expect(
      assertFirmDecisionUnchanged(
        input("req", { title: "Old" }, "Any body.\n"),
        root,
        lookupOf(stored),
      ),
    ).resolves.toBeUndefined();
    for (const source of [".kb/requirements/missing.md", 7]) {
      await expect(
        assertFirmDecisionUnchanged(
          input("req", { title: "New" }),
          root,
          lookupOf({ ...stored, source }),
        ),
      ).rejects.toThrow("change its title in place");
    }
  });

  test("names each value sent that the kb_supersede retry leaves out", async () => {
    const root = workspace();
    const stored = {
      title: "Old",
      firmness: "firm",
      semantic_text: "Orders ship.",
    };
    const leftOut =
      "properties.title, properties.priority, document.body, relationships";
    const error = await rejection(
      assertFirmDecisionUnchanged(
        {
          type: "req",
          id: "REQ-1",
          properties: {
            title: "Orders ship fast",
            priority: "must",
            semantic_text: "Orders ship within 1 day.",
          },
          document: {
            body: "Orders ship within 1 day.\n\n## Context\nCouriers.\n",
          },
          relationships: [{ type: "relates_to", from: "REQ-1", to: "REQ-2" }],
          plannedFacts: [],
          implementedBy: undefined,
          dryRun: false,
        } as unknown as UpsertInput,
        root,
        lookupOf(stored),
      ),
    );
    expect(error.message).toEndWith(
      `${REQ_GUIDANCE}. The kb_supersede retry carries only the new statement; it leaves out ${leftOut}, which you sent: write them to the new requirement after superseding.`,
    );
    expect(error.retry?.input.statement).toBe("Orders ship within 1 day.");
    expect(error.retry?.reason).toEndWith(` It leaves out ${leftOut}.`);
    // A body that is only the statement, or blank, is carried by it.
    for (const body of ["Orders ship within 2 days.\n", "   "]) {
      const carried = await rejection(
        assertFirmDecisionUnchanged(
          input("req", { semantic_text: "Orders ship within 2 days." }, body),
          root,
          lookupOf(stored),
        ),
      );
      expect(carried.message).not.toContain("leaves out");
      expect(carried.retry?.reason).not.toContain("leaves out");
    }
  });

  test("judges the authored document over the stored data", async () => {
    const root = workspace();
    writeIn(
      root,
      ".kb/adr/ADR-1.md",
      "---\nid: ADR-1\ntype: adr\ntitle: Use X\nfirmness: firm\n---\nWe use X.\n",
    );
    const stored = { title: "Use X", source: ".kb/adr/ADR-1.md" };
    await expect(
      assertFirmDecisionUnchanged(input("adr", {}), root, lookupOf(stored)),
    ).resolves.toBeUndefined();
    const error = await rejection(
      assertFirmDecisionUnchanged(
        input("adr", { title: "Use Y" }, "We use Y.\n"),
        root,
        lookupOf(stored),
      ),
    );
    expect(error.message).toBe(
      `Entity validation failed: ADR-1 is a firm decision, so kb_upsert does not change its title, body in place. ${ADR_GUIDANCE}.`,
    );
    expect(error.retry).toBeUndefined();
  });

  test("falls back to the stored data for a document without front matter", async () => {
    const root = workspace();
    writeIn(root, ".kb/adr/ADR-1.md", "No front matter.\n");
    await expect(
      assertFirmDecisionUnchanged(
        input("adr", { title: "Use Y" }),
        root,
        lookupOf({
          title: "Use X",
          firmness: "firm",
          source: ".kb/adr/ADR-1.md",
        }),
      ),
    ).rejects.toThrow("change its title in place");
  });

  test("lets a retired decision and a cited change through", async () => {
    const root = workspace();
    writeIn(
      root,
      ".kb/requirements/REQ-1.md",
      "---\nid: REQ-1\ntype: req\ntitle: Old\nfirmness: firm\nstatus: deprecated\n---\nOrders ship.\n",
    );
    await expect(
      assertFirmDecisionUnchanged(
        input("req", { title: "New" }),
        root,
        lookupOf({ source: ".kb/requirements/REQ-1.md", firmness: "firm" }),
      ),
    ).resolves.toBeUndefined();
    await expect(
      assertFirmDecisionUnchanged(
        input("req", {
          title: "New",
          origin: { kind: "human", ref: "https://example.test/ticket/1" },
        }),
        root,
        lookupOf({ title: "Old", firmness: "firm" }),
      ),
    ).resolves.toBeUndefined();
  });
});

describe("assertFirmDecisionUnchanged and retirement", () => {
  const FIRM = (status: string) =>
    `---\nid: REQ-1\ntype: req\ntitle: Old\nfirmness: firm\nstatus: ${status}\n---\nOrders ship.\n`;
  const stored = { source: ".kb/requirements/REQ-1.md", firmness: "firm" };

  test("guards retiring a firm decision and bringing a retired one back", async () => {
    const root = workspace();
    writeIn(root, ".kb/requirements/REQ-1.md", FIRM("open"));
    const retired = await rejection(
      assertFirmDecisionUnchanged(
        input("req", { status: "deprecated" }),
        root,
        lookupOf(stored),
      ),
    );
    expect(retired.message).toContain("change its status in place");
    expect(retired.retry).toBeUndefined();
    writeIn(root, ".kb/requirements/REQ-1.md", FIRM("deprecated"));
    const reopened = await rejection(
      assertFirmDecisionUnchanged(
        input("req", { status: "open" }),
        root,
        lookupOf(stored),
      ),
    );
    expect(reopened.message).toContain("change its status in place");
    expect(reopened.retry).toBeUndefined();
  });
});

describe("assertFirmDecisionUnchanged sources", () => {
  test("reads only markdown documents", async () => {
    const root = workspace();
    writeIn(
      root,
      ".kb/adr/ADR-1.txt",
      "---\nid: ADR-1\ntype: adr\ntitle: Use X\nfirmness: firm\n---\nWe use X.\n",
    );
    await expect(
      assertFirmDecisionUnchanged(
        input("adr", { title: "Use Y" }),
        root,
        lookupOf({
          title: "Use X",
          firmness: "default",
          source: ".kb/adr/ADR-1.txt",
        }),
      ),
    ).resolves.toBeUndefined();
  });
});
