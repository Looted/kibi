import { describe, expect, test } from "bun:test";
import {
  BASELINE_PACKAGES,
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
  const LATEST: Record<string, string> = {
    "@getkibi/cli": "2.48.0",
    "@getkibi/mcp": "3.32.0",
    "@getkibi/codex": "2.16.3",
  };
  const npmLatest = async (name: string) => `${LATEST[name]}\n`;
  const HISTORY = JSON.stringify([
    "not a manifest",
    { release: "2026.12.4", packages: { ...LATEST, "@getkibi/cli": "2.49.0" } },
    JSON.parse(MANIFEST),
  ]);

  test("prefers an explicit file", async () => {
    const result = await resolveBaseline(
      {
        env: { KIBI_DIFFERENTIAL_RELEASE_JSON: "/tmp/r.json" },
        readFile: (path) => (path === "/tmp/r.json" ? MANIFEST : unused()),
        npmLatest: unused,
      },
      "history.json",
    );
    expect(result.release).toBe("2026.12.3");
    expect(result.all["@getkibi/core"]).toBe("0.37.1");
  });

  test("is what npm serves as latest, not what master's release.json names", async () => {
    // History lists 2026.12.4 (cli 2.49.0) as released on master but npm still
    // serves 2.48.0: the baseline is 2026.12.3.
    const asked: string[] = [];
    const result = await resolveBaseline(
      {
        env: { KIBI_DIFFERENTIAL_RELEASE_JSON: "" },
        readFile: (path) => (path === "history.json" ? HISTORY : unused()),
        npmLatest: async (name) => {
          asked.push(name);
          return npmLatest(name);
        },
      },
      "history.json",
    );
    expect(asked).toEqual([...BASELINE_PACKAGES]);
    expect(result.release).toBe("2026.12.3");
    expect(result.versions["@getkibi/cli"]).toBe("2.48.0");
    expect(result.all["@getkibi/core"]).toBe("0.37.1");
  });

  test("names the published versions when the history does not list them", async () => {
    for (const history of [
      HISTORY.replace("2.48.0", "2.47.0"),
      "not json",
      "{}",
      undefined,
    ]) {
      const result = await resolveBaseline(
        {
          env: {},
          readFile: () => history ?? unused(),
          npmLatest,
        },
        "history.json",
      );
      expect(result.release).toBe("npm-latest");
      expect(Object.keys(result.all).sort()).toEqual(
        [...BASELINE_PACKAGES].sort(),
      );
    }
  });

  test("fails, naming the package, when npm cannot say what is published", async () => {
    await expect(
      resolveBaseline(
        {
          env: {},
          readFile: unused,
          npmLatest: async () => {
            throw new Error("offline");
          },
        },
        "history.json",
      ),
    ).rejects.toThrow("last published @getkibi/cli from npm: offline");
  });
});
