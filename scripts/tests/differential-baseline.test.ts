import { describe, expect, test } from "bun:test";
import {
  BASELINE_PACKAGES,
  RELEASE_MANIFEST_URL,
  baselineCacheKey,
  parseReleaseManifest,
  resolveBaseline,
} from "../differential/baseline";

const MANIFEST = JSON.stringify({
  release: "2026.12.3",
  packages: {
    "@getkibi/cli": "2.48.0",
    "@getkibi/mcp": "3.32.0",
    "@getkibi/codex": "2.16.3",
    "@getkibi/core": "0.37.1",
  },
});

describe("parseReleaseManifest", () => {
  test("reads the release and the packages the corpus drives", () => {
    const parsed = parseReleaseManifest(MANIFEST);
    expect(parsed.release).toBe("2026.12.3");
    expect(BASELINE_PACKAGES.map((name) => parsed.versions[name])).toEqual([
      "2.48.0",
      "3.32.0",
      "2.16.3",
    ]);
    expect(baselineCacheKey(parsed)).toBe(
      "kibi-differential-2026.12.3-2.48.0-3.32.0-2.16.3",
    );
  });

  test("refuses text that is not a release manifest", () => {
    expect(() => parseReleaseManifest("nope")).toThrow("not valid JSON");
    expect(() => parseReleaseManifest("{}")).toThrow("no release or packages");
    expect(() => parseReleaseManifest('{"release":"1"}')).toThrow(
      "no release or packages",
    );
    expect(() =>
      parseReleaseManifest('{"release":"1","packages":null}'),
    ).toThrow("no release or packages");
    expect(() => parseReleaseManifest('{"release":"1","packages":{}}')).toThrow(
      "no version for @getkibi/cli",
    );
  });
});

describe("resolveBaseline", () => {
  const unused = (): never => {
    throw new Error("unused");
  };

  test("prefers an explicit file", async () => {
    const result = await resolveBaseline({
      env: { KIBI_DIFFERENTIAL_RELEASE_JSON: "/tmp/r.json" },
      readFile: (path) => (path === "/tmp/r.json" ? MANIFEST : unused()),
      fetchText: unused,
      gitShow: unused,
    });
    expect(result.release).toBe("2026.12.3");
  });

  test("then reads release.json on master", async () => {
    const urls: string[] = [];
    const result = await resolveBaseline({
      env: { KIBI_DIFFERENTIAL_RELEASE_JSON: "" },
      readFile: unused,
      fetchText: async (url) => {
        urls.push(url);
        return MANIFEST;
      },
      gitShow: unused,
    });
    expect(urls).toEqual([RELEASE_MANIFEST_URL]);
    expect(result.versions["@getkibi/cli"]).toBe("2.48.0");
  });

  test("falls back to the local origin/master ref", async () => {
    const result = await resolveBaseline({
      env: {},
      readFile: unused,
      fetchText: async () => {
        throw new Error("offline");
      },
      gitShow: (ref, path) => {
        expect([ref, path]).toEqual([
          "origin/master",
          "packages/core/release.json",
        ]);
        return MANIFEST;
      },
    });
    expect(result.release).toBe("2026.12.3");
  });

  test("names every source it tried when none works", async () => {
    await expect(
      resolveBaseline({
        env: {},
        readFile: unused,
        fetchText: async () => {
          throw new Error("offline");
        },
        gitShow: () => {
          throw new Error("no ref");
        },
      }),
    ).rejects.toThrow(/offline[\s\S]*origin\/master: no ref/);
  });
});
