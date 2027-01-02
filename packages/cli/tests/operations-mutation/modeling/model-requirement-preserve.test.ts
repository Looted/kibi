/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as markdown from "../../../src/extractors/markdown.js";
import * as logicModeling from "../../../src/operations/modeling/logic-modeling.js";
import {
  extractRequirementClaim,
  handleKbModelRequirement,
} from "../../../src/operations/modeling/model-requirement.js";
import * as vocabulary from "../../../src/operations/modeling/vocabulary-alignment.js";
import { RECORD_DEPS } from "../../../src/operations/mutation/record-execute.js";
import { buildStableRequirementIds } from "../../../src/public/check-types.js";
import * as manifest from "../../../src/utils/kb-manifest.js";

type Row = Record<string, unknown>;

const TEXT = "Orders must be kept at most 7 days.";
// The derived title: the statement without its full stop.
const TITLE = "Orders must be kept at most 7 days";
const PROVIDED = {
  subjectKey: "order.retention",
  propertyKey: "max_days",
  operator: "lte",
  value: 7,
};

let dir: string;
const restores: Array<() => void> = [];

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "kibi-model-preserve-"));
  mkdirSync(path.join(dir, ".kb", "requirements"), { recursive: true });
  const status = spyOn(manifest, "readKbManifestStatus").mockImplementation(
    (() => ({
      state: "ok",
    })) as never,
  );
  restores.push(() => status.mockRestore());
});

afterEach(() => {
  for (const restore of restores.splice(0).reverse()) restore();
  rmSync(dir, { recursive: true, force: true });
});

function document(rel: string, body: string) {
  const file = path.join(dir, ".kb", "requirements", rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, body);
}

const frontMatter = (lines: string[]) =>
  ["---", ...lines, "---", "Body.", ""].join("\n");

async function plan(requirementId: unknown): Promise<Row[]> {
  const result = await handleKbModelRequirement(
    undefined,
    {
      text: TEXT,
      source: "docs/r.md",
      ...PROVIDED,
      ...(requirementId === undefined ? {} : { requirementId }),
    } as never,
    dir,
  );
  return result.applyPlan as unknown as Row[];
}

const reqStep = (steps: Row[]) =>
  steps.find((step) => step.type === "req") as {
    id: string;
    properties: Row;
  };

describe("modeling an existing requirement keeps what its document authored", () => {
  test("takes the title, status, text_ref and tags of the document, and nothing else of the plan's own", async () => {
    document(
      "REQ-own.md",
      frontMatter([
        "id: REQ-own",
        "type: req",
        "title: Own title",
        "status: active",
        "text_ref: docs/own.md#rule",
        "tags:",
        "  - math",
      ]),
    );
    const own = reqStep(await plan("REQ-own")).properties;
    const fresh = reqStep(await plan("REQ-fresh")).properties;
    expect(own).toMatchObject({
      id: "REQ-own",
      title: "Own title",
      status: "active",
      text_ref: "docs/own.md#rule",
      tags: ["math"],
      semantic_text: TEXT,
    });
    // Everything else is the plan's: the same keys, apart from the id-bound ones.
    expect(Object.keys(own).sort()).toEqual(Object.keys(fresh).sort());
    expect(own.semantic_source_hash).toBe(fresh.semantic_source_hash);
    expect(fresh.status).toBe("open");
    expect(fresh.text_ref).toBe("docs/r.md");
  });

  test("drops the plan's text_ref and tags when the document has none", async () => {
    document(
      "REQ-bare.md",
      frontMatter(["id: REQ-bare", "type: req", "title: Bare title"]),
    );
    const props = reqStep(await plan("REQ-bare")).properties;
    expect(props.title).toBe("Bare title");
    expect(props.status).toBe("open");
    expect("text_ref" in props).toBe(false);
    expect("tags" in props).toBe(false);
  });

  test("keeps the plan's title and drops a blank text_ref of the document", async () => {
    document(
      "REQ-blank.md",
      frontMatter([
        "id: REQ-blank",
        "type: req",
        'title: "  "',
        "status: active",
        'text_ref: "  "',
        "tags: []",
      ]),
    );
    const props = reqStep(await plan("REQ-blank")).properties;
    expect(props.title).toBe(TITLE);
    expect(props.status).toBe("active");
    expect("text_ref" in props).toBe(false);
    expect(props.tags).toEqual([]);
  });

  test("keeps the plan as it is when the document is missing, malformed or a directory", async () => {
    document("REQ-bad.md", "no front matter at all\n");
    mkdirSync(path.join(dir, ".kb", "requirements", "REQ-dir.md"));
    for (const id of ["REQ-absent", "REQ-bad", "REQ-dir"]) {
      const steps = await plan(id);
      expect(steps.length).toBeGreaterThan(0);
      const props = reqStep(steps).properties;
      expect(props.title).toBe(TITLE);
      expect(props.status).toBe("open");
      expect(props.text_ref).toBe("docs/r.md");
      expect(props.tags).toContain("lane:strict");
    }
  });

  test("never reads a document through an id that has a path separator or dots", async () => {
    for (const [id, rel] of [
      ["sub/REQ-x", "sub/REQ-x.md"],
      ["sub\\REQ-x", "sub\\REQ-x.md"],
      ["REQ..x", "REQ..x.md"],
    ] as const) {
      document(
        rel,
        frontMatter([
          `id: ${id.replace(/\\/g, "-")}`,
          "type: req",
          "title: Should not be read",
          "status: active",
        ]),
      );
      const props = reqStep(await plan(id)).properties;
      expect([id, props.title, props.status]).toEqual([id, TITLE, "open"]);
    }
  });

  test("a call without a requirement id plans a new requirement", async () => {
    document(
      "REQ-own.md",
      frontMatter(["id: REQ-own", "type: req", "title: Own title"]),
    );
    for (const id of [undefined, "", null]) {
      const step = reqStep(await plan(id));
      expect(step.id).toBe("REQ-orders-kept-most-7-days");
      expect(step.properties.title).toBe(TITLE);
    }
  });

  test("a derived id is numbered past another rule's and keeps the same rule's", async () => {
    const id = "REQ-orders-kept-most-7-days";
    const stated = (title: string) =>
      frontMatter([`id: ${id}`, "type: req", `title: ${title}`]);
    // Another statement holds the readable id.
    document(`${id}.md`, stated("Orders are kept for a month."));
    expect(reqStep(await plan(undefined)).id).toBe(`${id}-2`);
    // The same statement holds it, so modeling it again updates it.
    document(
      `${id}.md`,
      frontMatter([
        `id: ${id}`,
        "type: req",
        "title: Retention",
        `semantic_text: ${TEXT}`,
      ]),
    );
    expect(reqStep(await plan(undefined)).id).toBe(id);
  });

  test("a document that does not parse still holds its id", async () => {
    const id = "REQ-orders-kept-most-7-days";
    document(`${id}.md`, "---\n: [\n---\n");
    expect(reqStep(await plan(undefined)).id).toBe(`${id}-2`);
  });

  test("a rule already recorded under its hashed id keeps it", async () => {
    const hashed = buildStableRequirementIds(
      extractRequirementClaim({
        text: TEXT,
        source: "docs/r.md",
        ...PROVIDED,
      } as never).claim,
    ).reqId;
    expect(hashed).toStartWith("REQ-AUTO-");
    document(
      `${hashed}.md`,
      frontMatter([`id: ${hashed}`, "type: req", `title: ${TEXT}`]),
    );
    expect(reqStep(await plan(undefined)).id).toBe(hashed);
  });

  test("a derived id the store holds is numbered", async () => {
    const held = spyOn(RECORD_DEPS, "exists").mockImplementation(
      () => async (id) => id === "REQ-orders-kept-most-7-days",
    );
    const aligned = spyOn(
      vocabulary,
      "alignRequirementVocabulary",
    ).mockImplementation((async () => null) as never);
    restores.push(
      () => held.mockRestore(),
      () => aligned.mockRestore(),
    );
    const result = await handleKbModelRequirement(
      undefined,
      { text: TEXT, source: "docs/r.md", ...PROVIDED } as never,
      dir,
      { prolog: {} } as never,
    );
    expect(reqStep(result.applyPlan as unknown as Row[]).id).toBe(
      "REQ-orders-kept-most-7-days-2",
    );
    expect(held.mock.calls[0]?.[0]).toMatchObject({ workspaceRoot: dir });
  });

  test("only the named requirement's step is rewritten", async () => {
    document(
      "REQ-own.md",
      frontMatter([
        "id: REQ-own",
        "type: req",
        "title: Own title",
        "status: active",
      ]),
    );
    const steps: Row[] = [
      {
        type: "req",
        id: "REQ-other",
        properties: {
          title: "Other",
          status: "open",
          text_ref: "x",
          tags: ["t"],
        },
      },
      {
        type: "fact",
        id: "REQ-own",
        properties: { title: "A fact that shares the id", status: "active" },
      },
      {
        type: "req",
        id: "REQ-own",
        properties: { title: "Plan title", status: "open", text_ref: "x" },
      },
    ];
    const planner = spyOn(
      logicModeling,
      "buildLogicApplyPlan",
    ).mockImplementation((() => ({
      claimKey: "CLAIM-L",
      semanticKey: "SEM-L",
      claimText: "claim text",
      renderedProlog: "p :- q.",
      normalized: {},
      applyPlan: steps,
    })) as never);
    restores.push(() => planner.mockRestore());
    const result = await handleKbModelRequirement(
      undefined,
      {
        text: TEXT,
        source: "docs/r.md",
        requirementId: "REQ-own",
        logic: { kind: "rule" },
      } as never,
      dir,
    );
    const out = result.applyPlan as unknown as Row[];
    const props = (index: number) => out[index]?.properties as Row | undefined;
    expect(props(0)).toEqual({
      title: "Other",
      status: "open",
      text_ref: "x",
      tags: ["t"],
    });
    expect(props(1)).toEqual({
      title: "A fact that shares the id",
      status: "active",
    });
    expect(props(2)).toEqual({ title: "Own title", status: "active" });
  });
});

describe("how the document is read", () => {
  test("the extractor gets the workspace-relative path, so a document without a type line is read as a requirement", async () => {
    document(
      "REQ-typeless.md",
      frontMatter([
        "id: REQ-typeless",
        "title: Typeless title",
        "status: active",
      ]),
    );
    const seen: string[] = [];
    const original = markdown.extractFromMarkdownString;
    const extractor = spyOn(
      markdown,
      "extractFromMarkdownString",
    ).mockImplementation(((content: string, file: string) => {
      seen.push(file);
      return original(content, file);
    }) as never);
    restores.push(() => extractor.mockRestore());
    const props = reqStep(await plan("REQ-typeless")).properties;
    expect(seen).toEqual([".kb/requirements/REQ-typeless.md"]);
    expect(props.title).toBe("Typeless title");
  });

  test("a document that the id resolves to outside the requirements directory is not read", async () => {
    const outside = mkdtempSync(path.join(tmpdir(), "kibi-model-outside-"));
    restores.push(() => rmSync(outside, { recursive: true, force: true }));
    writeFileSync(
      path.join(outside, "REQ-esc.md"),
      frontMatter([
        "id: REQ-esc",
        "type: req",
        "title: Outside title",
        "status: active",
      ]),
    );
    // On Windows an id such as `D:foo` resolves like this; simulate it.
    const real = path.resolve;
    const resolve = spyOn(path, "resolve").mockImplementation(((
      ...parts: string[]
    ) =>
      parts.at(-1) === "REQ-esc.md"
        ? path.join(outside, "REQ-esc.md")
        : real(...parts)) as never);
    restores.push(() => resolve.mockRestore());
    const props = reqStep(await plan("REQ-esc")).properties;
    expect(props.title).toBe(TITLE);
    expect(props.status).toBe("open");
  });
});

describe("modeling a claim again", () => {
  const remodel = async () =>
    (
      await handleKbModelRequirement(
        undefined,
        {
          text: "The endpoint must answer application/json.",
          source: "docs/r.md",
          subjectKey: "api.endpoint",
          propertyKey: "content_type",
          operator: "eq",
          value: "application/json",
        } as never,
        dir,
      )
    ).applyPlan as Row[];
  const propertyId = (steps: Row[]) =>
    steps.find(
      (step) => (step.properties as Row).fact_kind === "property_value",
    )?.id as string;

  test("keeps the ids of the fact an earlier formula wrote", async () => {
    const key = "docs-r-md:api.endpoint:content_type:eq:application_json";
    const earlier = `FACT-PROP-${createHash("sha256")
      .update(`property:${key}`)
      .digest("hex")
      .substring(0, 16)
      .toUpperCase()}`;
    const fresh = propertyId(await remodel());
    expect(fresh).not.toBe(earlier);
    mkdirSync(path.join(dir, ".kb", "facts"), { recursive: true });
    writeFileSync(
      path.join(dir, ".kb", "facts", `${earlier}.md`),
      frontMatter([
        `id: ${earlier}`,
        "fact_kind: property_value",
        "subject_key: api.endpoint",
        "property_key: content_type",
        "operator: eq",
        "value_type: string",
        "value_string: application/json",
      ]),
    );
    expect(propertyId(await remodel())).toBe(earlier);
  });
});
