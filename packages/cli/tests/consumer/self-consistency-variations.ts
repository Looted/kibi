import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { type ConsumerWorkspace, type Json, stemPath } from "./workspace.js";

/**
 * What the self-consistency harness varies, beyond the one conventional
 * workspace: where an authored document lives, how a path in a write's input
 * is spelled, and the files a write leaves behind (to compare two spellings).
 */

/** A spelling of a workspace-relative path other than the plain one. */
export type PathForm = "dot" | "backslash" | "absolute";

export const PATH_FORMS: readonly PathForm[] = ["dot", "backslash", "absolute"];

/** The spelling of `relative` (a plain `a/b.ts`) in `form` under `root`. */
export function spell(relative: string, form: PathForm, root: string): string {
  switch (form) {
    case "dot":
      return `./${relative}`;
    case "backslash":
      return relative.replaceAll("/", "\\");
    case "absolute":
      return path.join(root, relative);
  }
}

/** A path that leaves the workspace: its parent's `kibi-outside` folder. */
export function outsideOf(relative: string, root: string): string {
  return path.join(path.dirname(root), "kibi-outside", relative);
}

/**
 * Names a property that holds a file path: `file`, `path`, `sourceFile`,
 * `source_file`, `oldPath`, `sourceFiles` and the like.
 */
const PATH_PROPERTY = /(?:file|path)s?$/i;

type Schema = Readonly<{
  type?: string;
  properties?: Readonly<Record<string, Schema>>;
  items?: Schema;
  oneOf?: readonly Schema[];
  anyOf?: readonly Schema[];
  allOf?: readonly Schema[];
}>;

/** Whether a schema is a string, or an array of strings. */
function holdsStrings(schema: Schema): boolean {
  return (
    schema.type === "string" ||
    (schema.type === "array" && schema.items?.type === "string")
  );
}

/**
 * The paths (`implementedBy[].sourceFile`, `properties.sourceFile`) of the
 * properties a business input schema declares as file paths, as a string or
 * a list of strings.
 */
export function pathPropertiesOf(schema: unknown): string[] {
  const found = new Set<string>();
  const walk = (node: Schema | undefined, trail: string): void => {
    if (node === undefined || typeof node !== "object") return;
    for (const [name, child] of Object.entries(node.properties ?? {})) {
      const here = trail === "" ? name : `${trail}.${name}`;
      if (PATH_PROPERTY.test(name) && holdsStrings(child)) found.add(here);
      walk(child, here);
    }
    walk(node.items, `${trail}[]`);
    for (const branch of [
      ...(node.oneOf ?? []),
      ...(node.anyOf ?? []),
      ...(node.allOf ?? []),
    ])
      walk(branch, trail);
  };
  walk(schema as Schema, "");
  return [...found].sort();
}

/**
 * A copy of `input` with every value at one of the `properties` (trails as
 * `pathPropertiesOf` names them: a string, or each string of a list)
 * replaced by `map(value)`; the trails it rewrote are added to `rewritten`.
 */
export function rewritePaths(
  input: unknown,
  properties: ReadonlySet<string>,
  map: (value: string) => string,
  rewritten: Set<string> = new Set(),
  trail = "",
): unknown {
  if (Array.isArray(input))
    return input.map((entry) =>
      rewritePaths(entry, properties, map, rewritten, `${trail}[]`),
    );
  if (input === null || typeof input !== "object") return input;
  const copy: Json = {};
  for (const [key, value] of Object.entries(input)) {
    const here = trail === "" ? key : `${trail}.${key}`;
    if (properties.has(here) && typeof value === "string") {
      copy[key] = map(value);
      rewritten.add(here);
    } else if (
      properties.has(here) &&
      Array.isArray(value) &&
      value.every((entry) => typeof entry === "string")
    ) {
      copy[key] = value.map((entry) => map(entry as string));
      rewritten.add(here);
    } else copy[key] = rewritePaths(value, properties, map, rewritten, here);
  }
  return copy;
}

/** Lanes whose `.md` files are authored KB documents. */
const KB_LANE = /^\.kb\/([^/]+)\/([^/]+)\.md$/;

/** The file name styles documents are moved to, in turn. */
const ODD_STYLES = ["lowercase", "slug", "nested"] as const;

/**
 * Move every authored document that is named after its id to a name that is
 * not (lower-cased, a slug, or inside nested lane sub-folders), the next
 * style in turn, and sync. Returns how many moved. Documents already moved
 * are left where they are.
 */
export function moveToOddStems(
  ws: ConsumerWorkspace,
  turn: { next: number },
): number {
  ws.git("add", "-A");
  const listed = ws.git("ls-files", "-z", "--", ".kb");
  let moved = 0;
  for (const file of listed.split("\0")) {
    const match = KB_LANE.exec(file);
    if (!match) continue;
    const [, lane = "", stem = ""] = match;
    const id = /^id:\s*(\S+)\s*$/m.exec(ws.read(file))?.[1];
    if (id !== stem) continue;
    const style = ODD_STYLES[turn.next++ % ODD_STYLES.length] ?? "slug";
    const target = stemPath(lane, id, style);
    mkdirSync(path.dirname(path.join(ws.root, target)), { recursive: true });
    ws.git("mv", file, target);
    moved++;
  }
  if (moved > 0) ws.sync();
  return moved;
}

const TIMESTAMP = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g;

/**
 * Every file under `.kb` and `.kibi` that Git tracks or would track (the
 * records; the ignored local caches and stores are left out), by
 * workspace-relative path, with timestamps masked, so two workspaces that
 * took the same write compare equal.
 */
export function recordsOf(ws: ConsumerWorkspace): Map<string, string> {
  const records = new Map<string, string>();
  const listed = ws.git(
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    ".kb",
    ".kibi",
  );
  for (const file of listed.split("\0").sort()) {
    if (file === "" || !existsSync(path.join(ws.root, file))) continue;
    records.set(file, ws.read(file).replace(TIMESTAMP, "<time>"));
  }
  return records;
}

/** What differs between two record sets, one line each (empty when equal). */
export function recordDifferences(
  expected: ReadonlyMap<string, string>,
  actual: ReadonlyMap<string, string>,
): string[] {
  const lines: string[] = [];
  for (const [file, text] of expected) {
    const other = actual.get(file);
    if (other === undefined) lines.push(`${file} is missing`);
    else if (other !== text) lines.push(`${file} differs`);
  }
  for (const file of actual.keys())
    if (!expected.has(file)) lines.push(`${file} is extra`);
  return lines;
}
