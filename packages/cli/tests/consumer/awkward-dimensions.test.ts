import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  LOCALE_MODES,
  type LocaleMode,
  STEM_STYLES,
  type StemStyle,
  createConsumerWorkspace,
  localeEnv,
  stemPath,
  writeKbDocument,
} from "./workspace.js";

/**
 * The same flows over awkward points of the dimensions the code quantifies
 * over: how a document's file name relates to its id, how a path is spelled,
 * the process locale, and the state of the files on disk. Each test runs one
 * KB at the conventional point and at the awkward ones, and asserts that
 * sync, check, `check --staged`, query and search give the same verdicts
 * (rule ids, entity ids, exit status) at every point.
 */

const workspaces: ConsumerWorkspace[] = [];

function workspace(prefix: string): ConsumerWorkspace {
  const ws = createConsumerWorkspace(prefix);
  workspaces.push(ws);
  return ws;
}

afterEach(() => {
  for (const ws of workspaces.splice(0)) ws.cleanup();
});

const OLD = "2026-01-01T00:00:00.000Z";
const LATER = "2026-01-02T00:00:00.000Z";
const GATE_RULES = "evidence-floor,agent-requirement-unapproved-implemented";

const origin = (recordedAt: string, approvedBy?: string) =>
  `  kind: agent\n  recorded_at: '${recordedAt}'\n${
    approvedBy === undefined ? "" : `  approved_by: ${approvedBy}\n`
  }`;

/** A must requirement an agent wrote; `originYaml` carries its approval. */
function requirementDoc(id: string, title: string, originYaml: string) {
  return `---\nid: ${id}\ntype: req\ntitle: ${title}\nstatus: open\npriority: must\norigin:\n${originYaml}---\n\n${title} for its owner.\n\n## Context\n\nA fixture requirement; the reason is not stated.\n`;
}

const OPEN = "REQ-canvas-open";
const SAVE = "REQ-canvas-save";
const SYMBOL = "SYM-open-canvas";

/** The two requirements, as they read before and after the staged change. */
const openDoc = (recordedAt: string) =>
  requirementDoc(OPEN, "The review canvas opens", origin(recordedAt));
const saveDoc = (recordedAt: string) =>
  requirementDoc(SAVE, "The review canvas saves", origin(recordedAt, "Owner"));

/** The symbols manifest: one declaration implementing both requirements. */
function symbolsManifest(sourceFile: string): string {
  return `symbols:\n  - id: SYM-open-canvas\n    title: openCanvas\n    sourceFile: ${sourceFile}\n    status: active\n    relationships:\n      - type: implements\n        target: ${OPEN}\n      - type: implements\n        target: ${SAVE}\n`;
}

/**
 * Commit and sync a KB with two must requirements implemented by code at
 * `sourceFile`: OPEN an agent wrote and nobody approved, SAVE one a person
 * approved (so it owes tested evidence it does not have). Both are judged by
 * the commit gate only when a field that sets their floor changes.
 */
function seedCanvas(
  ws: ConsumerWorkspace,
  options: Readonly<{ style?: StemStyle; sourceFile?: string }> = {},
): void {
  const { style = "id", sourceFile = "src/canvas.ts" } = options;
  ws.write("src/other.ts", "export const other = 1;\n");
  writeKbDocument(ws, "requirements", OPEN, openDoc(OLD), style);
  writeKbDocument(ws, "requirements", SAVE, saveDoc(OLD), style);
  ws.write(sourceFile, "export function openCanvas() { return 1; }\n");
  ws.write(".kb/symbols.yaml", symbolsManifest(sourceFile));
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "canvas");
  expect(ws.kibi(["sync"]).status).toBe(0);
}

/** Stage a re-dated origin on both requirements: their floors are judged. */
function stageFloorChange(ws: ConsumerWorkspace, style: StemStyle = "id") {
  ws.write(stemPath("requirements", OPEN, style), openDoc(LATER));
  ws.write(stemPath("requirements", SAVE, style), saveDoc(LATER));
  ws.git("add", "-A");
}

type Finding = { rule: string; entityId: string };

const byRuleAndEntity = (a: Finding, b: Finding) =>
  `${a.rule}:${a.entityId}`.localeCompare(`${b.rule}:${b.entityId}`);

/** What a `check` run decided: exit status, finding ids, operational error. */
function verdict(run: {
  status: number | null;
  stdout: string;
  stderr: string;
}) {
  if (!run.stdout.startsWith("{"))
    throw new Error(
      `check printed no JSON (exit ${run.status}): ${run.stderr || run.stdout}`,
    );
  const structured = (JSON.parse(run.stdout) as Json).structuredContent as {
    violations: Finding[];
    operationalError?: string;
  };
  return {
    status: run.status,
    findings: structured.violations
      .map(({ rule, entityId }) => ({ rule, entityId }))
      .sort(byRuleAndEntity),
    operationalError: structured.operationalError ?? null,
  };
}

/** The finding ids the gate must report for the two canvas requirements. */
const CANVAS_FINDINGS: Finding[] = [
  { rule: "agent-requirement-unapproved-implemented", entityId: OPEN },
  { rule: "evidence-floor", entityId: SAVE },
];

function checkRules(ws: ConsumerWorkspace, env?: NodeJS.ProcessEnv) {
  return verdict(
    ws.kibi(["check", "--rules", GATE_RULES, "--format", "json"], { env }),
  );
}

function checkStaged(ws: ConsumerWorkspace, env?: NodeJS.ProcessEnv) {
  return verdict(ws.kibi(["check", "--staged", "--format", "json"], { env }));
}

/** The ids a search returned and the files its question anchored on. */
function searchObservation(
  ws: ConsumerWorkspace,
  query: string,
  env?: NodeJS.ProcessEnv,
) {
  const data = ws.json(["search"], { query }, env).data as {
    results: Array<{ entity: { id: string }; reasons: string[] }>;
    queryAnalysis: { inferredSourceLocations?: unknown };
    meta?: { syncState?: string };
  };
  return {
    results: data.results.map((row) => [row.entity.id, row.reasons]),
    anchors: data.queryAnalysis.inferredSourceLocations ?? [],
  };
}

function queryIds(
  ws: ConsumerWorkspace,
  filter: Json,
  env?: NodeJS.ProcessEnv,
): string[] {
  const data = ws.json(["query"], filter, env).data as {
    entities: Array<{ id: string }>;
  };
  return data.entities.map((entity) => entity.id).sort();
}

/** `Imported N entities, M relationships` and the totals of a sync. */
function syncShape(run: { status: number | null; stdout: string }) {
  return {
    status: run.status,
    totals: run.stdout.match(/KB Totals: .*|KB Relationships: .*/g) ?? [],
  };
}

describe("document file name is not the id", () => {
  function observe(style: StemStyle) {
    const ws = workspace(`kibi-dim-stem-${style}-`);
    seedCanvas(ws, { style });
    stageFloorChange(ws, style);
    const staged = checkStaged(ws);
    ws.git("commit", "-q", "-m", "tighten");
    const sync = syncShape(ws.kibi(["sync", "--rebuild"]));
    const full = checkRules(ws);
    const byId = ws.json(["query"], { id: OPEN }).data as {
      entities: Array<{ id: string; source: string }>;
    };
    return {
      staged,
      sync,
      full,
      // The compiled `source` is the document's own path, whatever its name.
      source: byId.entities.map((entity) => entity.source),
      byId: byId.entities.map((entity) => entity.id),
      bySource: queryIds(ws, { sourceFile: "src/canvas.ts" }),
      search: searchObservation(
        ws,
        "Does src/canvas.ts keep the review canvas open?",
      ),
      syncState: (
        ws.json(["status", "--format", "json"]) as { syncState?: string }
      ).syncState,
    };
  }

  // One workspace per point, shared by the tests below.
  const points = new Map<StemStyle, ReturnType<typeof observe>>();
  const at = (style: StemStyle) => {
    let point = points.get(style);
    if (point === undefined) {
      point = observe(style);
      points.set(style, point);
    }
    return point;
  };

  test("the conventional name reports what the gate must report", () => {
    const base = at("id");
    // The conventional point must report something, or equality is vacuous.
    expect(base.staged.findings).toEqual(CANVAS_FINDINGS);
    expect(base.staged.status).toBe(1);
    expect(base.full.findings).toEqual(CANVAS_FINDINGS);
    expect(base.bySource).toEqual([OPEN, SAVE, SYMBOL]);
    expect(base.search.results.map(([id]) => id)).toEqual([OPEN, SAVE]);
    expect(base.syncState).toBe("fresh");
  }, 300_000);

  for (const style of STEM_STYLES.filter((style) => style !== "id")) {
    test(`${style} name: commit gate, check, sync and query give the conventional verdicts`, () => {
      const base = at("id");
      const point = at(style);
      expect(point.staged).toEqual(base.staged);
      expect(point.full).toEqual(base.full);
      expect(point.sync).toEqual(base.sync);
      expect(point.byId).toEqual(base.byId);
      expect(point.bySource).toEqual(base.bySource);
      expect(point.syncState).toBe(base.syncState);
      expect(point.source).toEqual([stemPath("requirements", OPEN, style)]);
    }, 300_000);

    // kb_search lists only the files directly under a lane directory, so a
    // document in a sub-folder is in sync, check and query but not in search.
    (style === "nested" ? test.failing : test)(
      `${style} name: search answers as for the conventional name`,
      () => {
        expect(at(style).search).toEqual(at("id").search);
      },
      300_000,
    );
  }
});

describe("a path spelled in every form", () => {
  const FORMS = {
    relative: (root: string, file: string) => file,
    dot: (root: string, file: string) => `./${file}`,
    absolute: (root: string, file: string) => `${root}/${file}`,
    backslash: (root: string, file: string) => file.replaceAll("/", "\\"),
    "dot-backslash": (root: string, file: string) =>
      `.\\${file.replaceAll("/", "\\")}`,
  } as const;
  type Form = keyof typeof FORMS;

  /** Forms a route does not anchor yet; the tests flip when they do. */
  const GAPS: Record<"search" | "query" | "check", ReadonlySet<Form>> = {
    search: new Set(),
    // kb_query sourceFile is documented as a substring filter over the
    // stored workspace-relative path, so no other spelling matches.
    query: new Set<Form>(["dot", "absolute", "backslash", "dot-backslash"]),
    // kb_check sourceFiles takes repo-relative paths; an absolute path is
    // made relative, `./` and backslashes are not.
    check: new Set<Form>(["dot", "backslash", "dot-backslash"]),
  };

  // One workspace for every spelling: the KB is the same, only the question
  // changes.
  let shared: ConsumerWorkspace | undefined;
  beforeAll(() => {
    shared = createConsumerWorkspace("kibi-dim-path-");
    seedCanvas(shared);
    // An edit of the file, so a scoped check has a change to answer for.
    shared.write(
      "src/canvas.ts",
      "export function openCanvas() { return 2; }\n",
    );
  }, 300_000);
  afterAll(() => {
    shared?.cleanup();
  });
  const seeded = (): ConsumerWorkspace => {
    if (shared === undefined) throw new Error("workspace not built");
    return shared;
  };

  const spell = (ws: ConsumerWorkspace, form: Form) =>
    FORMS[form](ws.root, "src/canvas.ts");

  const forms = Object.keys(FORMS) as Form[];
  const run = (route: keyof typeof GAPS, form: Form) =>
    GAPS[route].has(form) ? test.failing : test;

  function searchAnchored(ws: ConsumerWorkspace, form: Form) {
    return searchObservation(
      ws,
      `Does ${spell(ws, form)} keep the review canvas open?`,
    );
  }
  function queryAnchored(ws: ConsumerWorkspace, form: Form) {
    return queryIds(ws, { sourceFile: spell(ws, form) });
  }
  function checkAnchored(ws: ConsumerWorkspace, form: Form) {
    const data = ws.json(["check"], { sourceFiles: [spell(ws, form)] })
      .data as {
      violations: Finding[];
    };
    return data.violations
      .map(({ rule, entityId }) => ({ rule, entityId }))
      .sort(byRuleAndEntity);
  }

  test("the relative spelling anchors every route (the conventional point)", () => {
    const ws = seeded();
    const search = searchAnchored(ws, "relative");
    expect(search.anchors).toEqual([{ path: "src/canvas.ts", via: "path" }]);
    expect(search.results.map(([id]) => id)).toEqual([OPEN, SAVE]);
    expect(queryAnchored(ws, "relative")).toEqual([OPEN, SAVE, SYMBOL]);
    expect(checkAnchored(ws, "relative")).toContainEqual({
      rule: "agent-requirement-unapproved-implemented",
      entityId: OPEN,
    });
  }, 300_000);

  for (const form of forms.filter((form) => form !== "relative")) {
    run("search", form)(
      `kb_search anchors a question naming the ${form} path as the relative one`,
      () => {
        const ws = seeded();
        expect(searchAnchored(ws, form)).toEqual(
          searchAnchored(ws, "relative"),
        );
      },
      300_000,
    );
    run("query", form)(
      `kb_query sourceFile with the ${form} path finds what the relative one finds`,
      () => {
        const ws = seeded();
        expect(queryAnchored(ws, form)).toEqual(queryAnchored(ws, "relative"));
      },
      300_000,
    );
    run("check", form)(
      `kb_check sourceFiles with the ${form} path scopes to the same findings`,
      () => {
        const ws = seeded();
        expect(checkAnchored(ws, form)).toEqual(checkAnchored(ws, "relative"));
      },
      300_000,
    );
  }
});

describe("a non-ASCII source file under every locale", () => {
  const SOURCE = "src/zażółć.ts";

  async function observe(ws: ConsumerWorkspace, mode: LocaleMode) {
    const env = localeEnv(mode);
    // The engine keeps the environment it started with: start it afresh.
    expect(ws.kibi(["engine", "stop"]).status).toBe(0);
    return {
      sync: syncShape(ws.kibi(["sync", "--rebuild"], { env })),
      full: verdict(
        ws.kibi(["check", "--rules", GATE_RULES, "--format", "json"], { env }),
      ),
      staged: checkStaged(ws, env),
      bySource: queryIds(ws, { sourceFile: SOURCE }, env),
      search: searchObservation(
        ws,
        `Does ${SOURCE} keep the review canvas open?`,
        env,
      ),
      syncState: (
        ws.json(["status", "--format", "json"], undefined, env) as {
          syncState?: string;
        }
      ).syncState,
    };
  }

  test("sync, check, the commit gate, query and search equal the UTF-8 run with LANG and LC_ALL unset or C", async () => {
    const ws = workspace("kibi-dim-locale-");
    seedCanvas(ws, { sourceFile: SOURCE });
    stageFloorChange(ws);
    const utf8 = await observe(ws, "utf8");
    expect(utf8.staged.findings).toEqual(CANVAS_FINDINGS);
    expect(utf8.full.findings).toEqual(CANVAS_FINDINGS);
    expect(utf8.bySource).toEqual([OPEN, SAVE, SYMBOL]);
    expect(utf8.syncState).toBe("fresh");
    for (const mode of LOCALE_MODES.filter((mode) => mode !== "utf8")) {
      expect({ mode, ...(await observe(ws, mode)) }).toEqual({
        mode,
        ...utf8,
      });
    }
  }, 600_000);

  // The path pattern a question is read with matches ASCII word characters
  // only, so a file name with other letters is never anchored.
  test.failing(
    "search anchors a question naming the file as it does for an ASCII name",
    () => {
      const ws = workspace("kibi-dim-locale-anchor-");
      seedCanvas(ws, { sourceFile: SOURCE });
      expect(
        searchObservation(ws, `Does ${SOURCE} keep the review canvas open?`)
          .anchors,
      ).toEqual([{ path: SOURCE, via: "path" }]);
    },
    300_000,
  );
});

describe("the files on disk are in an awkward state", () => {
  /** Stage the removal of src/canvas.ts, with a directory taking its place. */
  function replaceFileBy(
    ws: ConsumerWorkspace,
    after: "directory" | "nothing",
  ) {
    ws.git("rm", "-q", "src/canvas.ts");
    ws.write(
      after === "directory"
        ? "src/canvas.ts/notes.txt"
        : "src/canvas-dir/notes.txt",
      "not code\n",
    );
    ws.git("add", "-A");
  }

  function stagedFile(ws: ConsumerWorkspace, file: string) {
    const run = ws.kibi(["check", "--staged", "--format", "json"]);
    const structured = (JSON.parse(run.stdout) as Json).structuredContent as {
      staged: {
        files: Array<{ path: string; status: string; sourceAnalysis?: Json }>;
      };
    };
    return {
      verdict: verdict(run),
      file: structured.staged.files.find((entry) => entry.path === file),
    };
  }

  // The removal of the file is judged from the base tree, whatever now
  // stands at its path in the working tree.
  test.failing(
    "a source file replaced by a directory is judged as a removed file, not as an operational failure",
    () => {
      const removed = workspace("kibi-dim-fs-removed-");
      seedCanvas(removed);
      replaceFileBy(removed, "nothing");
      const replaced = workspace("kibi-dim-fs-replaced-");
      seedCanvas(replaced);
      replaceFileBy(replaced, "directory");

      const expected = stagedFile(removed, "src/canvas.ts");
      expect(expected.verdict.operationalError).toBeNull();
      expect(expected.file).toMatchObject({
        status: "D",
        sourceAnalysis: { before: { status: "ok" }, after: null },
      });
      const actual = stagedFile(replaced, "src/canvas.ts");
      expect(actual.verdict).toEqual(expected.verdict);
      expect(actual.file).toMatchObject({
        status: "D",
        sourceAnalysis: { before: { status: "ok" }, after: null },
      });
    },
    600_000,
  );

  describe("an authored document Git does not track", () => {
    // Kibi reads only Git-tracked sources. An untracked document is ignored,
    // and a staged one that cannot be ingested is quarantined; in neither
    // state may sync, status or search say the KB is whole.
    const FACT_ID = "FACT-canvas-note";
    const factDoc = `---\nid: ${FACT_ID}\ntitle: The canvas note\ntype: fact\nstatus: active\nfact_kind: observation\n---\n\nThe review canvas was reported to flicker on slow machines during one release; the report is not reproduced.\n`;
    // A requirement with no semantic inventory cannot be ingested once the
    // first sync has passed.
    const reqDoc = requirementDoc(
      "REQ-canvas-rewind",
      "The review canvas rewinds",
      origin(OLD),
    );

    type Status = {
      syncState: string;
      staleReasons: Array<{ code: string; path: string }>;
    };
    const statusOf = (ws: ConsumerWorkspace) =>
      ws.json(["status", "--format", "json"]) as unknown as Status;
    const searchMeta = (ws: ConsumerWorkspace, query: string) => {
      const result = ws.json(["search"], { query });
      return {
        syncState: (result.data as { meta: { syncState: string } }).meta
          .syncState,
        text: JSON.stringify(result),
      };
    };

    for (const style of ["id", "lowercase", "nested"] as const) {
      test(`${style} name, untracked then staged valid: each route names it until sync takes it`, () => {
        const ws = workspace(`kibi-dim-untracked-${style}-`);
        seedCanvas(ws, { style });
        const file = writeKbDocument(ws, "facts", FACT_ID, factDoc, style);

        const sync = ws.kibi(["sync"]);
        expect(sync.status).toBe(0);
        const said = `${sync.stdout}${sync.stderr}`;
        expect(said).toContain(file);
        expect(said).toContain("not tracked by Git");
        expect(statusOf(ws).syncState).not.toBe("fresh");
        expect(statusOf(ws).staleReasons).toContainEqual(
          expect.objectContaining({
            code: "untracked_authored_source",
            path: file,
          }),
        );
        const search = searchMeta(
          ws,
          "The canvas note flicker on slow machines",
        );
        expect(search.syncState).not.toBe("fresh");
        expect(search.text).toContain("untracked_authored_source");

        // Staging is enough: the next sync takes it, and every route agrees.
        ws.git("add", file);
        expect(ws.kibi(["sync"]).status).toBe(0);
        expect(statusOf(ws).syncState).toBe("fresh");
        expect(queryIds(ws, { id: FACT_ID })).toEqual([FACT_ID]);
      }, 300_000);

      test(`${style} name, staged but not ingestible: each route names the quarantine`, () => {
        const ws = workspace(`kibi-dim-quarantine-${style}-`);
        seedCanvas(ws, { style });
        const file = writeKbDocument(
          ws,
          "requirements",
          "REQ-canvas-rewind",
          reqDoc,
          style,
        );
        ws.git("add", file);

        const sync = ws.kibi(["sync"]);
        const said = `${sync.stdout}${sync.stderr}`;
        // "no changes" alone would hide the quarantined document.
        expect(said).toContain(file);
        expect(said).toMatch(/quarantine/i);
        const status = statusOf(ws);
        expect(status.syncState).not.toBe("fresh");
        expect(status.staleReasons).toContainEqual(
          expect.objectContaining({ code: "source_quarantined", path: file }),
        );
        const search = searchMeta(ws, "The review canvas rewinds");
        expect(search.syncState).not.toBe("fresh");
        expect(search.text).toContain("source_quarantined");
      }, 300_000);
    }
  });
});
