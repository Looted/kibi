import { describe, expect, test } from "bun:test";
import {
  ENGINE_DEFAULT_READ_CONNECTIONS,
  engineReadConnections,
  engineRequestKind,
} from "../src/engine.js";

describe("engineReadConnections", () => {
  test("defaults to the cores available, up to four", () => {
    expect(ENGINE_DEFAULT_READ_CONNECTIONS).toBe(4);
    expect(engineReadConnections({}, 16)).toBe(4);
    expect(engineReadConnections({}, 2)).toBe(2);
    expect(engineReadConnections({}, 1)).toBe(1);
    expect(engineReadConnections({}, 0)).toBe(1);
  });

  test("takes a count from the environment, 0 meaning one request at a time", () => {
    expect(
      engineReadConnections({ KIBI_ENGINE_READ_CONNECTIONS: "0" }, 8),
    ).toBe(0);
    expect(
      engineReadConnections({ KIBI_ENGINE_READ_CONNECTIONS: "6" }, 2),
    ).toBe(6);
    expect(
      engineReadConnections({ KIBI_ENGINE_READ_CONNECTIONS: "64" }, 2),
    ).toBe(64);
  });

  test("ignores a count that is not a whole number from 0 to 64", () => {
    for (const junk of ["-1", "65", "many", ""]) {
      expect(
        engineReadConnections({ KIBI_ENGINE_READ_CONNECTIONS: junk }, 8),
      ).toBe(4);
    }
  });
});

describe("engineRequestKind", () => {
  const kind = (request: Parameters<typeof engineRequestKind>[0]) =>
    engineRequestKind(request);

  test("lets typed reads run beside each other", () => {
    for (const method of ["entities", "search", "kbStatus", "status"]) {
      expect(kind({ method } as never)).toBe("read");
    }
    for (const commandKind of ["status", "check", "entities", "search"]) {
      expect(
        kind({
          method: "command",
          command: { version: 1, kind: commandKind },
        } as never),
      ).toBe("read");
    }
  });

  test("runs other commands and lifecycle methods alone", () => {
    for (const commandKind of ["checkpoint", "compact", "mystery"]) {
      expect(
        kind({
          method: "command",
          command: { version: 1, kind: commandKind },
        } as never),
      ).toBe("write");
    }
    expect(kind({ method: "command" } as never)).toBe("write");
    for (const method of ["handshake", "stop", "export", "mystery"]) {
      expect(kind({ method } as never)).toBe("write");
    }
  });

  test("lets only goals of known reads run beside others", () => {
    expect(kind({ method: "query", goal: "kb_entity(X, req, _)" })).toBe(
      "read",
    );
    expect(kind({ method: "query", goal: "kb_assert_entity(req, [])" })).toBe(
      "write",
    );
    expect(kind({ method: "query", goal: "kb_unknown_thing(X)" })).toBe(
      "write",
    );
    expect(kind({ method: "query", goal: "assertz(foo(1))" })).toBe("write");
    expect(kind({ method: "query" })).toBe("write");
    expect(kind({ method: "query", goal: ["kb_entity(X)"] as never })).toBe(
      "write",
    );
  });
});
