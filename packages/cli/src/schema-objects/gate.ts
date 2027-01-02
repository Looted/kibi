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

/*
 * The commit gate for linked schema objects: a definition the staged
 * migrations change or remove is edited code of the requirements it implements.
 */
import { execFileSync } from "node:child_process";
import { FIRM_EDIT_REMOVED_CODE_HASH } from "@getkibi/agent-core/firm-edit-review";
import type {
  ProjectKibiConfig,
  ProjectSchemaConfig,
  SchemaObjectV1,
} from "@getkibi/plugin-sdk";
import type { ExtractionResult } from "../extractors/markdown.js";
import { servesKbDependency } from "../plugins/project-config.js";
import {
  entryMigrations,
  reachesInto,
  takesPath,
} from "../plugins/schema-sources.js";
import type {
  FirmEditGateOptions,
  RemovedFirmSymbol,
} from "../public/impact/firm-edit-gate.js";
import { siblingIndex } from "../public/impact/sibling-rules.js";
import { matchWorkspaceFiles } from "../public/proof-sources.js";
import type {
  GitChangeSnapshot,
  MergeSides,
} from "../traceability/git-change-snapshot.js";
import type { KibiImpactDiagnostic } from "../traceability/staged-diagnostics.js";
import { namesSchemaObject } from "./object-code.js";
import {
  type Config,
  type Failure,
  type Side,
  type Snapshot,
  definitionHash,
  definitionsOf,
  pluginsOf,
  running,
  treeConfig,
  treeReader,
} from "./read.js";
import { type TreeReader, linkedNames, withTreeCopy } from "./tree.js";

const DOCS = ["docs/plugin-development.md"];

/** A symbol record that names a schema object. */
type ObjectRecord = Readonly<{
  id: string;
  file: string;
  name: string;
  requirementIds: readonly string[];
}>;

const sourceFileOf = (result: ExtractionResult): string =>
  result.sourceFile ?? result.entity.source;

/** The records of schema objects that current requirements are linked to. */
function linkedRecords(knowledge: readonly ExtractionResult[]): ObjectRecord[] {
  const { current } = siblingIndex(knowledge);
  return knowledge.flatMap((result) => {
    const { entity } = result;
    if (entity.type !== "symbol" || !namesSchemaObject(entity.title)) return [];
    const requirementIds = [
      ...new Set(
        result.relationships
          .filter(
            (relationship) =>
              relationship.type === "implements" &&
              current.has(relationship.to),
          )
          .map((relationship) => relationship.to),
      ),
    ];
    return requirementIds.length === 0
      ? []
      : [
          {
            id: entity.id,
            file: sourceFileOf(result),
            name: entity.title,
            requirementIds,
          },
        ];
  });
}

const SHOWN = 160;

/** Both definitions around where they first differ, on one line. */
export function definitionChange(before: string, after: string): string {
  const flat = (text: string) => text.replace(/\s+/g, " ").trim();
  const [left, right] = [flat(before), flat(after)];
  let start = 0;
  while (start < left.length && left[start] === right[start]) start += 1;
  const from = Math.max(0, start - 40);
  const cut = (text: string) =>
    `${from > 0 ? "..." : ""}${text.slice(from, from + SHOWN)}${text.length > from + SHOWN ? "..." : ""}`;
  return `before "${cut(left)}", after "${cut(right)}"`;
}

/** The paths of a list Git ends each name of with a zero byte. */
const named = (listed: Buffer): string[] =>
  // An empty name is no path, and matching one against `**` takes very long.
  listed
    .toString("utf8")
    .split("\0")
    .filter(Boolean);

/** `files`, with every name a link of one of the trees gives each of them. */
function reaching(git: TreeReader, trees: readonly string[]) {
  const names = trees.map((tree) => linkedNames(git, tree));
  return (files: readonly string[]): string[] => [
    ...new Set(files.flatMap((file) => names.flatMap((name) => name(file)))),
  ];
}

/** A merge's parents, and whether two changed files an entry takes. */
function merging(git: TreeReader, merge: MergeSides) {
  const changed = (from: string | undefined, to: string) =>
    named(
      git.readGit(
        from === undefined
          ? ["ls-tree", "-r", "--name-only", "-z", "--full-tree", to]
          : ["diff", "--name-only", "--no-renames", "-z", from, to],
      ),
    );
  const trees = [merge.headTree, ...merge.incoming.map((side) => side.tree)];
  const reach = reaching(git, trees);
  const sides = [
    merge.incoming.flatMap((side) => changed(side.baseTree, merge.headTree)),
    ...merge.incoming.map((side) => changed(side.baseTree, side.tree)),
  ].map(reach);
  const both = (entry: ProjectSchemaConfig) =>
    sides.filter((files) =>
      files.some((file) => file === "package.json" || takesPath(entry, file)),
    ).length > 1;
  return { trees, both };
}

/** Whether a pending merge joins two changes of a schema. */
export function mergesSchemas(
  snapshot: Pick<
    GitChangeSnapshot,
    "readGit" | "readBlobs" | "headTree" | "mergeSides"
  >,
): boolean {
  if (snapshot.mergeSides === undefined) return false;
  const { kibi } = treeConfig(snapshot, snapshot.headTree);
  return (
    kibi.schemas?.some(merging(snapshot, snapshot.mergeSides).both) === true
  );
}

/** Migrations the entries take in that only the disk has, as Git ignores them. */
function ignoredMigrations(workspaceRoot: string, config: Config): string[] {
  const listed = execFileSync(
    "git",
    [
      "ls-files",
      "--others",
      "--ignored",
      "--exclude-standard",
      "-z",
      "--",
      ":(glob,icase)**/*.sql",
    ],
    {
      cwd: workspaceRoot,
      maxBuffer: Number.POSITIVE_INFINITY,
    },
  );
  return named(listed).filter((file) => running(config, file).length > 0);
}

type Refusal =
  | "schema_plugin_missing"
  | "schema_snapshot_failed"
  | "schema_entry_missing";

const SUGGESTIONS: Record<Refusal, string> = {
  schema_plugin_missing:
    "Install and activate the plugin where this check runs (in CI, install the project's dependencies, with the plugin among them, before the check), then run it again.",
  schema_snapshot_failed:
    "Fix the migration or the kibi.schemas entry the message names, stage it, then run the check again.",
  schema_entry_missing:
    "Restore the entry, or link the object again with a migration an entry runs (kb_upsert), or remove the link; stage that and run the check again.",
};

const listed = (records: readonly ObjectRecord[]): string =>
  records
    .map((record) => `${record.name} (${record.requirementIds.join(", ")})`)
    .join("; ");

function refusalDiagnostics(
  refusals: ReadonlyMap<string, { id: Refusal; records: ObjectRecord[] }>,
): KibiImpactDiagnostic[] {
  return [...refusals].map(([message, { id, records }]) => ({
    id,
    severity: "error",
    blocking: true,
    category: "requirement",
    files: [...new Set(records.map((record) => record.file))].sort(),
    docs: DOCS,
    message: `${message} Linked objects: ${listed(records)}.`,
    suggestion: SUGGESTIONS[id],
  }));
}

export type SchemaGate = Readonly<{
  /** Linked objects the change altered or removed, for the firm-edit gate. */
  changed: readonly RemovedFirmSymbol[];
  /** Blocking refusals, and a review warning for each changed object. */
  diagnostics: () => KibiImpactDiagnostic[];
  notes: readonly string[];
  /** Whether the change altered a record's object; undefined for other code. */
  edited: (result: ExtractionResult) => boolean | undefined;
  /** The definition hash of a staged object; undefined for other code. */
  hashOf: (file: string, name: string) => Promise<string | undefined>;
  /** Records' files whose schema also has edits the commit leaves out. */
  unstaged: ReadonlySet<string>;
}>;

/** The firm-edit gate's options with the changed objects as edited code. */
export function withSchemaChanges(
  gate: SchemaGate,
  options: FirmEditGateOptions,
): FirmEditGateOptions {
  return {
    ...options,
    removedSymbols: [...(options.removedSymbols ?? []), ...gate.changed],
    // A review reads the working tree unless it is told the index.
    hasUnstagedChanges: (file) =>
      gate.unstaged.has(file) || options.hasUnstagedChanges?.(file) === true,
  };
}

export const NO_SCHEMA_GATE: SchemaGate = {
  changed: [],
  diagnostics: () => [],
  notes: [],
  edited: () => undefined,
  hashOf: async () => undefined,
  unstaged: new Set(),
};

type Migration = Readonly<{ path: string; content: string }>;

/**
 * The migrations the change appends to an entry's run, when the base's are
 * still its first files, unchanged; undefined when only a read of the base
 * tells what it held.
 */
async function appendedTo(
  input: { git: TreeReader; workspaceRoot: string },
  base: Side,
  staged: Side,
  entry: ProjectSchemaConfig,
): Promise<ReadonlySet<string> | undefined> {
  const runOf = async (side: Side): Promise<Migration[] | undefined> => {
    // The entry is one of this list, so there is a list.
    const schemas = side.config.kibi.schemas as ProjectSchemaConfig[];
    return withTreeCopy(
      { ...input, tree: side.tree, schemas },
      async (root, submodules) =>
        // A submodule's migrations are not in the tree, so the run is untold.
        submodules.some((folder) => reachesInto(entry, folder))
          ? undefined
          : entryMigrations(root, schemas, entry, (patterns, exclude) =>
              matchWorkspaceFiles(root, patterns, exclude),
            ),
    );
  };
  const before = await runOf(base);
  // The staged side was read, so its run can be told.
  const after = (await runOf(staged)) as Migration[];
  const kept =
    JSON.stringify(after.slice(0, before?.length)) === JSON.stringify(before);
  return kept
    ? new Set(after.slice((before as Migration[]).length).map((f) => f.path))
    : undefined;
}

/**
 * Judge the linked schema objects a staged change can alter: run their
 * migrations as the base and as the commit hold them, and compare each linked
 * object's definition. Nothing is read of a repository that links none, and no
 * migration runs for a change that cannot alter a linked schema. Where the
 * change only appends migrations, an object they did not make or change is the
 * base's too, so the base's migrations are not run for it.
 */
export async function judgeStagedSchemas(input: {
  workspaceRoot: string;
  snapshot: Pick<
    GitChangeSnapshot,
    | "readGit"
    | "readBlobs"
    | "baseTree"
    | "headTree"
    | "inventory"
    | "mergeSides"
  >;
  knowledge: readonly ExtractionResult[];
  readBaseKnowledge: () => readonly ExtractionResult[];
  /** Run the base's migrations always, to compare the two ways in tests. */
  readBothSides?: boolean;
}): Promise<SchemaGate> {
  const candidates = linkedRecords(input.knowledge);
  if (candidates.length === 0 || servesKbDependency()) return NO_SCHEMA_GATE;
  const { inventory, mergeSides, ...git } = input.snapshot;
  const paths = { git, workspaceRoot: input.workspaceRoot };
  const side = (tree: string): Side => ({
    tree,
    config: treeConfig(git, tree),
  });
  const base = side(git.baseTree);
  const staged = side(git.headTree);
  const before = new Map(
    input
      .readBaseKnowledge()
      .map((result) => [result.entity.id, sourceFileOf(result)]),
  );
  // With a configuration that cannot be read, no record is known to be other
  // code, so each is kept for the refusal.
  const unknown =
    base.config.problem !== undefined || staged.config.problem !== undefined;
  const records = candidates.flatMap((record) => {
    const was = before.get(record.id) ?? record.file;
    const baseEntries = running(base.config, was);
    const stagedEntries = running(staged.config, record.file);
    return !unknown && baseEntries.length + stagedEntries.length === 0
      ? []
      : [{ ...record, was, baseEntries, stagedEntries }];
  });
  if (records.length === 0) return NO_SCHEMA_GATE;

  const configured = ({ kibi, problem }: Config) =>
    JSON.stringify([kibi.schemas, kibi.plugins, problem]);
  const reconfigured = configured(base.config) !== configured(staged.config);
  // Every path added, edited, removed or renamed from, under each name a link
  // gives it. An entry may run files of any name, whatever the ending.
  const reach = reaching(git, [base.tree, staged.tree]);
  const changedFiles = reach(
    inventory.flatMap((file) => [file.path, file.oldPath ?? file.path]),
  );
  // With no configuration to ask, a .sql file is taken to be a migration.
  const migrationFiles = changedFiles.filter((file) => /\.sql$/i.test(file));
  const added = inventory
    .filter((file) => ["A", "C", "R"].includes(file.status))
    .map((file) => file.path);
  const schemas = staged.config.kibi.schemas ?? [];
  // A migration added that no entry runs or leaves out may be one the database
  // gets and Kibi does not, so the read is left to refuse it.
  const unlisted = added.some(
    (file) =>
      /\.sql$/i.test(file) &&
      !schemas.some(
        (entry) =>
          takesPath(entry, file) ||
          (entry.exclude !== undefined &&
            takesPath({ dialect: entry.dialect, files: entry.exclude }, file)),
      ),
  );
  const merge = mergeSides === undefined ? undefined : merging(git, mergeSides);
  /** Whether the merge makes the record's schema of both sides' changes. */
  const merged = (record: (typeof records)[number]) =>
    merge !== undefined && record.stagedEntries.some(merge.both);
  const touched = records.filter(
    (record) =>
      merged(record) ||
      reconfigured ||
      unlisted ||
      (unknown && migrationFiles.length > 0) ||
      JSON.stringify(record.baseEntries) !==
        JSON.stringify(record.stagedEntries) ||
      changedFiles.some((file) =>
        [...record.baseEntries, ...record.stagedEntries].some((entry) =>
          takesPath(entry, file),
        ),
      ),
  );

  const plugins = pluginsOf(base.config, staged.config);
  const reader = (of: Side) =>
    treeReader({
      git,
      side: of,
      workspaceRoot: input.workspaceRoot,
      plugins,
    });
  const readStaged = reader(staged);
  const readBase = reader(base);
  const parents = merge?.trees.map((tree) => {
    const parent = side(tree);
    return { config: parent.config, read: reader(parent) };
  });
  const refusals = new Map<string, { id: Refusal; records: ObjectRecord[] }>();
  const refuse = (id: Refusal, message: string, record: ObjectRecord) => {
    const known = refusals.get(message) ?? { id, records: [] };
    if (!known.records.includes(record)) known.records.push(record);
    refusals.set(message, known);
  };
  /** The staged definitions of a record's object, or the refusal it earns. */
  const stagedObject = async (record: (typeof records)[number]) => {
    if (staged.config.problem !== undefined) {
      refuse(
        "schema_snapshot_failed",
        `The staged migrations cannot be read: ${staged.config.problem}.`,
        record,
      );
      return undefined;
    }
    if (record.stagedEntries.length === 0) {
      refuse(
        "schema_entry_missing",
        `No kibi.schemas entry runs ${record.file}, the migration of ${record.name}.`,
        record,
      );
      return undefined;
    }
    const read = await readStaged(record.stagedEntries);
    if (Array.isArray(read)) return definitionsOf(read, record.name);
    if (read.plugin) {
      refuse(
        "schema_plugin_missing",
        `Kibi cannot read the schema: ${read.reason}.`,
        record,
      );
      return undefined;
    }
    const ignored = ignoredMigrations(input.workspaceRoot, staged.config);
    const named = ignored
      .map(
        (file) =>
          ` ${file} is ignored by Git, so a commit can't be judged with it.`,
      )
      .join("");
    refuse(
      "schema_snapshot_failed",
      `The staged migrations cannot be read or run: ${read.reason}.${named}`,
      record,
    );
    return undefined;
  };

  const appended = new Map<string, Promise<ReadonlySet<string> | undefined>>();
  /** Whether appended migrations leave the record's object as it was. */
  const keptByAppend = async (
    record: (typeof records)[number],
    after: readonly (SchemaObjectV1 | null)[],
  ): Promise<boolean> => {
    if (
      input.readBothSides === true ||
      merged(record) ||
      JSON.stringify(record.baseEntries) !==
        JSON.stringify(record.stagedEntries)
    )
      return false;
    for (const [at, entry] of record.stagedEntries.entries()) {
      const object = after[at];
      if (!object) return false;
      const key = JSON.stringify(entry);
      const known = appended.get(key) ?? appendedTo(paths, base, staged, entry);
      appended.set(key, known);
      if ((await known)?.has(object.file) !== false) return false;
    }
    return true;
  };

  const changed: RemovedFirmSymbol[] = [];
  const edited = new Set<string>();
  const warnings: KibiImpactDiagnostic[] = [];
  const notes = new Set<string>();
  for (const record of touched) {
    const after = await stagedObject(record);
    if (after === undefined || (await keptByAppend(record, after))) continue;
    // A merge is compared with each parent: what one has was judged there.
    const priors = merged(record)
      ? (parents as NonNullable<typeof parents>).map((parent) => ({
          ...parent,
          entries: running(parent.config, record.file),
        }))
      : [{ config: base.config, read: readBase, entries: record.baseEntries }];
    const definitions = (found: readonly (SchemaObjectV1 | null)[]) =>
      JSON.stringify(found.map((object) => object?.definition ?? null));
    const readable: (SchemaObjectV1 | null)[][] = [];
    const untold: string[] = [];
    for (const prior of priors) {
      const old = prior.config.problem ?? (await prior.read(prior.entries));
      if (Array.isArray(old)) readable.push(definitionsOf(old, record.name));
      else untold.push(typeof old === "string" ? old : old.reason);
    }
    if (readable.some((found) => definitions(found) === definitions(after)))
      continue;
    for (const why of untold)
      notes.add(
        `The migrations before this change cannot be read (${why}), so each linked object of their schema is reviewed as changed.`,
      );
    const [earlier] = readable;
    edited.add(record.id);
    const hash = definitionHash(after);
    // Told by the first entry whose definition differs.
    const at = after.findIndex(
      (object, index) => object?.definition !== earlier?.[index]?.definition,
    );
    const [was, now] = [earlier?.[at], after[at]];
    const change = after.every((object) => object === null)
      ? "no staged migration leaves it in the schema"
      : at < 0
        ? "other kibi.schemas entries run it now"
        : !now
          ? "one entry's migrations no longer leave it in the schema"
          : !was
            ? `made by ${now.file}`
            : `changed by ${now.file}: ${definitionChange(was.definition, now.definition)}`;
    changed.push({
      sourceFile: record.file,
      symbol: record.name,
      requirementIds: record.requirementIds,
      ...(hash === undefined ? {} : { codeHash: hash }),
      change,
    });
    warnings.push({
      id: "symbol_semantic_review_needed",
      severity: "warning",
      blocking: false,
      category: "symbol",
      files: [record.file],
      docs: DOCS,
      message: `The definition of ${record.name} changed, so review it against ${record.requirementIds.join(", ")}: ${change}`,
      suggestion:
        "Read the new definition against each requirement it implements.",
      evidence: { symbol: record.name },
    });
  }

  // A review reads the working tree unless it is told the index.
  const unstaged = new Set<string>();
  const leftOut = reach(named(git.readGit(["diff", "--name-only", "-z"])));
  for (const record of records)
    if (
      record.stagedEntries.some((entry) =>
        leftOut.some((file) => takesPath(entry, file)),
      )
    )
      unstaged.add(record.file);

  const owned = new Set(records.map((record) => record.id));
  return {
    changed,
    diagnostics: () => [...refusalDiagnostics(refusals), ...warnings],
    notes: [...notes],
    edited: ({ entity }) =>
      owned.has(entity.id) ? edited.has(entity.id) : undefined,
    hashOf: async (file, name) => {
      const record = records.find(
        (each) => each.file === file && each.name === name,
      );
      if (record === undefined) return undefined;
      const found = await stagedObject(record);
      // A refusal is listed; no verdict matches what could not be read.
      return found === undefined
        ? "unread"
        : (definitionHash(found) ?? FIRM_EDIT_REMOVED_CODE_HASH);
    },
    unstaged,
  };
}
