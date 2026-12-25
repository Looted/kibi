import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  captureReminder,
  rulePromptNote,
  signoffReminder,
} from "../../packages/agent-core/src/decision-guard";
import {
  KB_WRITING_OPERATIONS,
  REQUIREMENT_WRITING_CLI_ROUTES,
  REQUIREMENT_WRITING_OPERATIONS,
} from "../../packages/agent-core/src/kb-mcp-tools";
import {
  HOST_CAPABILITIES,
  HOST_EVENTS,
  type HostEvent,
  type HostName,
  SHARED_WITH_ENTRY,
} from "./capabilities";
import { BUNDLE_HOSTS, type HostSession, openBundleSession } from "./drivers";
import { openDshSession } from "./dsh-driver";
import { openOpenCodeSession } from "./opencode-driver";
import { openPiSession } from "./pi-driver";
import { openVibeSession } from "./vibe-driver";
import { cleanupAll } from "./workspace";

/**
 * One event script, run against every host's built hook runner (and Pi's extension, and both
 * OpenCode entries), asserting the same outcomes: what the agent is told
 * after a rule prompt, a read, an edit of firm code, each way of writing a
 * requirement, and at the end of the turn. A host that lacks an event says so
 * in `capabilities.ts`; nothing is skipped silently.
 */

const repoRoot = path.resolve(import.meta.dir, "../..");

const CAPTURE = captureReminder(undefined).split("\n")[0] as string;
const SIGNOFF = "run `kibi signoff`";
const RULE_NOTE = (rulePromptNote("should never").split("\n")[0] as string)
  .replace(/\(it says.*$/, "")
  .trim();
const HASH = "c".repeat(64);

/** The MCP input and the shell command of each way to write a requirement. */
const ROUTES: Readonly<
  Record<
    string,
    {
      readonly payload: Record<string, unknown>;
      readonly cli: string;
      /** Whether the write is visibly a requirement, so a signoff is asked for. */
      readonly signoff: boolean;
    }
  >
> = {
  kb_upsert: {
    payload: { type: "req", id: "REQ-matrix", properties: {} },
    cli: `printf '{"type":"req","id":"REQ-matrix"}' | npx --no-install kibi upsert --input -`,
    signoff: true,
  },
  kb_record: {
    payload: { statement: "Guards never throw.", saidBy: "user" },
    cli: "npx --no-install kibi record --input rule.json",
    signoff: true,
  },
  kb_supersede: {
    payload: {
      from: "REQ-a",
      to: "REQ-b",
      statement: "Guards never throw.",
      why: "The person changed the rule after the review.",
      approvedPlanHash: HASH,
    },
    cli: "npx --no-install kibi supersede --input sup.json",
    signoff: true,
  },
  kb_apply_plan: {
    payload: { plan: { entities: [] }, approvedPlanHash: HASH },
    cli: "npx --no-install kibi apply-plan --input plan.json",
    signoff: false,
  },
};

/** Calls that look like a write and write nothing: the turn stays unrecorded. */
const NON_WRITES: ReadonlyArray<{
  readonly label: string;
  readonly operation: string;
  readonly payload: Record<string, unknown>;
  readonly cli?: string;
}> = [
  {
    label: "a dry-run kb_upsert",
    operation: "kb_upsert",
    payload: { type: "req", id: "REQ-matrix", dryRun: true },
  },
  {
    label: "a dry-run kb_record",
    operation: "kb_record",
    payload: { statement: "x", saidBy: "user", dryRun: true },
  },
  {
    label: "a kb_supersede that only returns its plan",
    operation: "kb_supersede",
    payload: { from: "REQ-a", to: "REQ-b", statement: "x", why: "y" },
    cli: `npx --no-install kibi supersede '{"from":"REQ-a","to":"REQ-b"}'`,
  },
  {
    label: "a kb_check",
    operation: "kb_check",
    payload: { changed: true },
    cli: "npx --no-install kibi check --staged",
  },
];

type Opener = () => Promise<HostSession>;

const OPENERS: Readonly<Record<HostName, Opener | undefined>> = {
  "agent-plugin": async () => openBundleSession("agent-plugin"),
  claude: async () => openBundleSession("claude"),
  codex: async () => openBundleSession("codex"),
  cursor: async () => openBundleSession("cursor"),
  zcode: async () => openBundleSession("zcode"),
  antigravity: async () => openBundleSession("antigravity"),
  "opencode-v1": async () => openOpenCodeSession("v1"),
  "opencode-v2": async () => openOpenCodeSession("v2"),
  vibe: async () => openVibeSession(),
  pi: async () => openPiSession(),
  dsh: async () => openDshSession(),
};

const HOSTS = Object.keys(HOST_CAPABILITIES) as HostName[];

function supports(host: HostName, event: HostEvent): boolean {
  return HOST_CAPABILITIES[host][event].supported;
}

/** Whether the matrix sends this event to the host, itself or via its shared entry. */
function drives(host: HostName, event: HostEvent): boolean {
  return (
    supports(host, event) ||
    (SHARED_WITH_ENTRY[host]?.events.includes(event) ?? false)
  );
}

/** Hosts that can show the outcome of a requirement write at the end of the turn. */
const STOP_HOSTS = HOSTS.filter(
  (host) => drives(host, "kbWrite") && drives(host, "stop"),
);

async function turnWith(
  host: HostName,
  during: (session: HostSession) => Promise<void>,
): Promise<{ session: HostSession; stop: string }> {
  const session = await (OPENERS[host] as Opener)();
  await session.sessionStart();
  await session.prompt("Add a helper for the checkout page.");
  await session.editSource();
  await during(session);
  return { session, stop: await session.stop() };
}

afterAll(cleanupAll);

describe("the capability table", () => {
  test("names every host bundle and OpenCode entry, with every event", () => {
    expect(new Set(HOSTS)).toEqual(
      new Set([
        ...BUNDLE_HOSTS,
        "opencode-v1",
        "opencode-v2",
        "vibe",
        "pi",
        "dsh",
      ]),
    );
    for (const host of HOSTS) {
      expect(Object.keys(HOST_CAPABILITIES[host]).sort()).toEqual(
        [...HOST_EVENTS].sort(),
      );
      for (const event of HOST_EVENTS) {
        const support = HOST_CAPABILITIES[host][event];
        if (!support.supported)
          expect(support.reason.length).toBeGreaterThan(0);
      }
    }
  });

  test("a host with a stop event can also see a requirement write", () => {
    for (const host of HOSTS) {
      if (drives(host, "stop")) expect(drives(host, "kbWrite")).toBe(true);
    }
  });

  test("every event a host lacks is named with its reason", () => {
    const lacking = HOSTS.flatMap((host) =>
      HOST_EVENTS.flatMap((event) => {
        const support = HOST_CAPABILITIES[host][event];
        return support.supported ? [] : [`${host} ${event}: ${support.reason}`];
      }),
    );
    expect(lacking).toEqual([
      "opencode-v1 sessionStart: OpenCode has no session-start hook; the plugin prompt text carries the brief",
      "opencode-v2 sessionStart: OpenCode v2 has no session-start hook",
      "opencode-v2 prompt: OpenCode v2 (2.0.32) does not bridge the prompt hook",
      "opencode-v2 stop: OpenCode v2 (2.0.32) does not bridge the idle hook",
      expect.stringContaining("vibe kbWrite: Vibe has no stop hook"),
      "vibe stop: Vibe has no stop hook",
    ]);
  });

  test("a shared entry carries the events the host lacks, and only those", () => {
    for (const [host, shared] of Object.entries(SHARED_WITH_ENTRY)) {
      for (const event of shared.events) {
        expect(supports(host as HostName, event)).toBe(false);
        expect(supports(shared.entry, event)).toBe(true);
      }
    }
  });

  test("every requirement-writing operation of the catalog has a route here", () => {
    expect(Object.keys(ROUTES).sort()).toEqual(
      [...REQUIREMENT_WRITING_OPERATIONS].sort(),
    );
    expect(
      Object.values(ROUTES)
        .map((route) => /kibi (\S+)/.exec(route.cli)?.[1])
        .sort(),
    ).toEqual([...REQUIREMENT_WRITING_CLI_ROUTES].sort());
    for (const { operation } of NON_WRITES) {
      expect(
        REQUIREMENT_WRITING_OPERATIONS.includes(operation) ||
          !KB_WRITING_OPERATIONS.includes(operation),
      ).toBe(true);
    }
  });
});

describe("Vibe's hooks run the built CLI", () => {
  test("an edit of firm code lists what the compiled knowledge base links to the file", async () => {
    const session = await openVibeSession();
    // `formatTotal` owns no notice of its own: only `kibi query` over the
    // synced store names its symbol.
    expect(await session.editedFirm()).toContain("SYM-formatTotal");
    session.close();
  }, 120000);
});

/** The post-tool matcher of Vibe's guard, read from its shipped hooks.toml. */
function vibeMatcher(): RegExp {
  const toml = readFileSync(
    path.join(repoRoot, "packages/vibe/ai.mistral.vibe/hooks.toml"),
    "utf8",
  );
  const section = toml
    .split("[[hooks]]")
    .find((block) => block.includes('name = "kibi-file-context"'));
  const pattern = /^match = "re:(.*)"$/m.exec(section ?? "")?.[1] as string;
  // The TOML string escapes backslashes; a matcher must hold on a full match.
  return new RegExp(`^(?:${pattern.replace(/\\\\/g, "\\")})$`);
}

describe("every host counts each KB write route", () => {
  test("every host in HOST_CAPABILITIES counts every KB-writing operation of the catalog through its hook runner, or selects it with its matcher", async () => {
    expect(KB_WRITING_OPERATIONS.length).toBeGreaterThan(
      REQUIREMENT_WRITING_OPERATIONS.length,
    );
    for (const host of Object.keys(HOST_CAPABILITIES) as HostName[]) {
      if (!(drives(host, "kbWrite") && drives(host, "stop"))) {
        // A host without a stop hook: its matcher must select the operation.
        for (const operation of KB_WRITING_OPERATIONS) {
          expect(
            vibeMatcher().test(`mcp_kibi.${operation}`),
            `${host} does not select ${operation}`,
          ).toBe(true);
        }
        continue;
      }
      for (const operation of KB_WRITING_OPERATIONS) {
        const route = ROUTES[operation];
        const { session, stop } = await turnWith(host, async (open) => {
          await open.mcp(operation, route?.payload ?? { id: "REQ-matrix" });
        });
        session.close();
        // A requirement write is a record; any other KB write is not one.
        if (REQUIREMENT_WRITING_OPERATIONS.includes(operation)) {
          expect(stop, `${host} ${operation}`).not.toContain(CAPTURE);
        } else {
          expect(stop, `${host} ${operation}`).toContain(CAPTURE);
        }
        // The shell form of a requirement write counts the same way.
        if (route !== undefined) {
          const viaShell = await turnWith(host, async (open) => {
            await open.shell(route.cli);
          });
          viaShell.session.close();
          expect(viaShell.stop, `${host} ${operation} (CLI)`).not.toContain(
            CAPTURE,
          );
        }
      }
    }
  }, 900000);
});

describe("a change of the Kibi level", () => {
  test("warns the agent and asks nobody on every host the matrix drives", async () => {
    const driven: string[] = [];
    for (const host of Object.keys(HOST_CAPABILITIES) as HostName[]) {
      const open = OPENERS[host];
      if (open === undefined || !supports(host, "firmEdit")) continue;
      driven.push(host);
      const session = await open();
      await session.sessionStart();
      const text = await session.changeLevel();
      expect(text, host).toContain("changes the Kibi level");
      expect(text, host).toContain("nobody is asked now");
      expect(text, host).not.toMatch(/^(ask|deny)$/m);
      session.close();
    }
    expect(driven.sort()).toEqual(
      [
        ...BUNDLE_HOSTS,
        "opencode-v1",
        "opencode-v2",
        "vibe",
        "pi",
        "dsh",
      ].sort(),
    );
  }, 300000);
});

describe("the same events give the same outcomes on every host", () => {
  for (const host of HOSTS.filter((candidate) => OPENERS[candidate])) {
    describe(host, () => {
      test.if(supports(host, "sessionStart"))(
        "session start brings the Kibi brief",
        async () => {
          const session = await (OPENERS[host] as Opener)();
          expect(await session.sessionStart()).toContain("kb_search");
          session.close();
        },
      );

      test.if(drives(host, "prompt"))(
        "a prompt that states a rule is noted by the time the agent has read and edited",
        async () => {
          const session = await (OPENERS[host] as Opener)();
          await session.sessionStart();
          const text = [
            await session.prompt("Totals should never be negative."),
            await session.read(),
            await session.editSource(),
          ].join("\n");
          expect(text).toContain(RULE_NOTE);
          session.close();
        },
      );

      test.if(supports(host, "read"))(
        "a read of linked code brings its requirement",
        async () => {
          const session = await (OPENERS[host] as Opener)();
          await session.sessionStart();
          expect(await session.read()).toContain("REQ-checkout-rounding");
          session.close();
        },
      );

      test.if(supports(host, "firmEdit"))(
        "an edit of firm code names the requirement",
        async () => {
          const session = await (OPENERS[host] as Opener)();
          await session.sessionStart();
          const text = await session.editFirm();
          expect(text).toContain("REQ-checkout-rounding");
          expect(text).toMatch(/firm|ask/i);
          session.close();
        },
      );

      test.if(drives(host, "stop"))(
        "a turn that changed source and recorded nothing is asked to record",
        async () => {
          const { session, stop } = await turnWith(host, async () => {});
          expect(stop).toContain(CAPTURE);
          expect(stop).not.toContain(SIGNOFF);
          session.close();
        },
      );

      for (const operation of REQUIREMENT_WRITING_OPERATIONS) {
        const route = ROUTES[operation];
        if (route === undefined) continue;
        for (const via of ["mcp", "cli"] as const) {
          test.if(drives(host, "kbWrite") && drives(host, "stop"))(
            `${operation} through ${via === "mcp" ? "its MCP tool" : "the CLI"} counts as a record${route.signoff ? " and asks for a signoff" : ""}`,
            async () => {
              const { session, stop } = await turnWith(host, async (open) => {
                await (via === "mcp"
                  ? open.mcp(operation, route.payload)
                  : open.shell(route.cli));
              });
              expect(stop).not.toContain(CAPTURE);
              if (route.signoff) expect(stop).toContain(SIGNOFF);
              else expect(stop).not.toContain(SIGNOFF);
              session.close();
            },
          );
        }
      }

      for (const nonWrite of NON_WRITES) {
        for (const via of ["mcp", "cli"] as const) {
          if (via === "cli" && nonWrite.cli === undefined) continue;
          test.if(drives(host, "kbWrite") && drives(host, "stop"))(
            `${nonWrite.label} through ${via === "mcp" ? "its MCP tool" : "the CLI"} is no record`,
            async () => {
              const { session, stop } = await turnWith(host, async (open) => {
                await (via === "mcp"
                  ? open.mcp(nonWrite.operation, nonWrite.payload)
                  : open.shell(nonWrite.cli as string));
              });
              expect(stop).toContain(CAPTURE);
              expect(stop).not.toContain(SIGNOFF);
              session.close();
            },
          );
        }
      }
    });
  }

  test("the six bundled hosts, Pi, DeepSeek Harness and both OpenCode entries show every outcome", () => {
    expect(STOP_HOSTS.sort()).toEqual(
      [...BUNDLE_HOSTS, "opencode-v1", "opencode-v2", "pi", "dsh"].sort(),
    );
  });
});

describe("vibe", () => {
  const matcher = vibeMatcher();

  test("the post-tool matcher selects every KB-writing operation under each server prefix", () => {
    for (const operation of KB_WRITING_OPERATIONS) {
      for (const name of [
        operation,
        `kibi_${operation}`,
        `mcp_kibi.${operation}`,
        `mcp_kibi.kibi_${operation}`,
      ]) {
        expect(matcher.test(name), `${name} is not matched`).toBe(true);
      }
    }
  });

  test("it selects no read operation", () => {
    for (const operation of [
      "kb_search",
      "kb_query",
      "kb_check",
      "kb_status",
    ]) {
      expect(matcher.test(`kibi_${operation}`)).toBe(false);
    }
  });
});
