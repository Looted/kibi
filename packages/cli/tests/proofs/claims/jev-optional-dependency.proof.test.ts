import { describe, expect, test } from "bun:test";
import {
  type CodeCertificate,
  readProjectSource,
  sourceCertificate,
  writeCodeCertificate,
} from "../../../src/public/proof-certificates.js";

/**
 * Jev is optional: the default packages do not list it as a dependency. Kibi
 * reads each package.json itself at ingest, so the claims stay proved only while
 * the manifests still leave it out.
 */
const WORKSPACE = `${import.meta.dir}/../../../../../`;

/** The @getkibi/cli package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev. */
export function cliExcludesJevCertificate(): CodeCertificate {
  return sourceCertificate({ testId: "TEST-proof-cli-excludes-jev" });
}

/** The @getkibi/mcp package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev. */
export function mcpExcludesJevCertificate(): CodeCertificate {
  return sourceCertificate({ testId: "TEST-proof-mcp-excludes-jev" });
}

/** The @getkibi/runtime package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev. */
export function runtimeExcludesJevCertificate(): CodeCertificate {
  return sourceCertificate({ testId: "TEST-proof-runtime-excludes-jev" });
}

describe("@getkibi/cli, @getkibi/mcp and @getkibi/runtime do not depend on Jev", () => {
  test("@getkibi/cli does not depend on Jev under either name", async () => {
    writeCodeCertificate(cliExcludesJevCertificate());
    const read = await readProjectSource(
      {
        reader: "json",
        file: "packages/cli/package.json",
        path: "/dependencies",
        select: "keys",
      },
      WORKSPACE,
    );
    for (const member of ["@getkibi/plugin-jev", "kibi-plugin-jev"])
      expect(read.members).not.toContain(member);
  });

  test("@getkibi/mcp does not depend on Jev under either name", async () => {
    writeCodeCertificate(mcpExcludesJevCertificate());
    const read = await readProjectSource(
      {
        reader: "json",
        file: "packages/mcp/package.json",
        path: "/dependencies",
        select: "keys",
      },
      WORKSPACE,
    );
    for (const member of ["@getkibi/plugin-jev", "kibi-plugin-jev"])
      expect(read.members).not.toContain(member);
  });

  test("@getkibi/runtime does not depend on Jev under either name", async () => {
    writeCodeCertificate(runtimeExcludesJevCertificate());
    const read = await readProjectSource(
      {
        reader: "json",
        file: "packages/runtime/package.json",
        path: "/dependencies",
        select: "keys",
      },
      WORKSPACE,
    );
    for (const member of ["@getkibi/plugin-jev", "kibi-plugin-jev"])
      expect(read.members).not.toContain(member);
  });
});
