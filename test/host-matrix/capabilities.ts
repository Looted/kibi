/**
 * What each agent host's hooks can do, in one table the matrix test reads.
 * A host that lacks an event says so here with the reason; the test asserts
 * the same outcome on every host that has the event and fails when a host
 * is missing from the table, so nothing is skipped by omission.
 *
 * Events: `sessionStart`, `prompt` (a stated rule is noted), `read` (a read
 * of linked code gets its requirement rows), `firmEdit` (an edit of code that
 * implements a firm requirement raises the ask-first notice), `kbWrite`
 * (each requirement-writing route is counted as a write), `stop` (the
 * end-of-turn capture and signoff reminders).
 */
export const HOST_EVENTS = [
  "sessionStart",
  "prompt",
  "read",
  "firmEdit",
  "kbWrite",
  "stop",
] as const;
export type HostEvent = (typeof HOST_EVENTS)[number];

export type HostName =
  | "agent-plugin"
  | "claude"
  | "codex"
  | "cursor"
  | "zcode"
  | "antigravity"
  | "opencode-v1"
  | "opencode-v2"
  | "vibe"
  | "pi"
  | "dsh";

export type EventSupport =
  | { readonly supported: true }
  | {
      readonly supported: false;
      readonly reason: string;
    };

const yes: EventSupport = { supported: true };
const no = (reason: string): EventSupport => ({ supported: false, reason });

export const HOST_CAPABILITIES: Readonly<
  Record<HostName, Readonly<Record<HostEvent, EventSupport>>>
> = {
  // The portable Agent Plugin: its hooks add context only at session start,
  // on a prompt and after a tool call, so what another host says before an
  // edit, it says once the edit ran.
  "agent-plugin": {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  claude: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  codex: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  cursor: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  zcode: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  antigravity: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  "opencode-v1": {
    sessionStart: no(
      "OpenCode has no session-start hook; the plugin prompt text carries the brief",
    ),
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  "opencode-v2": {
    sessionStart: no("OpenCode v2 has no session-start hook"),
    prompt: no("OpenCode v2 (2.0.32) does not bridge the prompt hook"),
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: no("OpenCode v2 (2.0.32) does not bridge the idle hook"),
  },
  vibe: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: no(
      "Vibe has no stop hook; the matcher that selects its post-tool guard is asserted against the catalog in this test file",
    ),
    stop: no("Vibe has no stop hook"),
  },
  pi: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
  dsh: {
    sessionStart: yes,
    prompt: yes,
    read: yes,
    firmEdit: yes,
    kbWrite: yes,
    stop: yes,
  },
};

/**
 * Events a host's session sends to another entry of the same plugin that is
 * loaded beside it: OpenCode loads the v1 and v2 entries in one process, and
 * the v2 bridge carries tool events only, so the v2 session's prompt and idle
 * events reach the v1 hooks.
 */
export const SHARED_WITH_ENTRY: Partial<
  Record<
    HostName,
    { readonly entry: HostName; readonly events: readonly HostEvent[] }
  >
> = {
  "opencode-v2": { entry: "opencode-v1", events: ["prompt", "stop"] },
};
