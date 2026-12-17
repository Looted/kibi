import { afterAll, describe, expect, mock, test } from "bun:test";

/** What the mocked reading of the superseded reasons answers. */
const STATE: {
  gaps: { id: string; reason: string }[];
  dropped: { id: string; reason: string }[];
} = { gaps: [], dropped: [] };

const modulePath = "../../../src/operations/mutation/supersede-reason.js";
// A copy: the module's own exports are replaced by the mock below.
const actual = { ...(await import(modulePath)) };

mock.module(modulePath, () => ({
  ...actual,
  supersedeReasons: async () => ({
    reason: "New.",
    gaps: STATE.gaps,
    dropped: STATE.dropped,
  }),
}));

// Other files in this process read the real module.
afterAll(() => {
  mock.module(modulePath, () => actual);
});

const { withRequirementCapture } = await import(
  "../../../src/operations/mutation/capture.js"
);

const CONTEXT = {
  workspaceRoot: "/kibi-capture-carry",
  prolog: {},
} as unknown as Parameters<typeof withRequirementCapture>[1];

function replacement(why: string) {
  return {
    type: "req",
    id: "REQ-new",
    properties: { title: "T", status: "open" },
    document: { body: "Short.\n" },
    why,
    relationships: [{ type: "supersedes", from: "REQ-new", to: "REQ-old" }],
  } as Parameters<typeof withRequirementCapture>[0];
}

const reads = {
  entity: async () => undefined,
} as unknown as NonNullable<Parameters<typeof withRequirementCapture>[2]>;

describe("a short reason on a replacement", () => {
  test("is left for the write's carry refusal when the replaced reason is not carried", async () => {
    STATE.gaps = [{ id: "REQ-old", reason: "Owners forget." }];
    const written = await withRequirementCapture(
      replacement("Owners asked."),
      CONTEXT,
      reads,
    );
    expect(written.document?.body).toContain("## Why this changed");
  });

  test("is refused with the same rule as kb_supersede when its reason is dropped", async () => {
    STATE.gaps = [];
    STATE.dropped = [{ id: "REQ-old", reason: "Owners forget." }];
    const refused = await withRequirementCapture(
      {
        ...replacement("Owners asked."),
        dropsReason: "forget the owners",
      } as Parameters<typeof withRequirementCapture>[0],
      CONTEXT,
      reads,
    ).catch((error) => error);
    STATE.dropped = [];
    expect(refused.message).toContain("must be at least 12");
    expect(refused.message).toContain("so none is carried");
    expect(refused.issues).toEqual([{ rule: "why_too_short", field: "why" }]);
  });

  test("is refused when nothing is left to carry", async () => {
    STATE.gaps = [];
    await expect(
      withRequirementCapture(replacement("Owners asked."), CONTEXT, reads),
    ).rejects.toThrow("words and must be at least 12");
  });
});
