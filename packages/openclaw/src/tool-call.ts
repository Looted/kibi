/**
 * What an OpenClaw tool call is about: its Kibi tool name, the files it names
 * and the Kibi project that owns each of them. One Gateway agent works across
 * many repositories, so a project is found per call and never assumed.
 */
import fs from "node:fs";
import path from "node:path";

import {
  commandCreatedPaths,
  commandEditPaths,
} from "@getkibi/agent-core/bash-command";
import { isKibiMcpToolName } from "@getkibi/agent-core/kb-mcp-tools";
import { extractPatchFilePaths } from "@getkibi/agent-core/path-policy";
import {
  realPathOf,
  resolveKibiWorkspace,
} from "@getkibi/agent-core/workspace-optin";

export type ToolParams = Readonly<Record<string, unknown>>;

/** OpenClaw's file-writing tools. */
export const EDIT_TOOLS: ReadonlySet<string> = new Set([
  "write",
  "edit",
  "apply_patch",
]);

/** Tools whose call without a named file still acts in its working directory. */
const DIRECTORY_TOOLS: ReadonlySet<string> = new Set([
  ...EDIT_TOOLS,
  "read",
  "exec",
]);

const PATH_KEYS = ["path", "file_path", "filePath"] as const;

export function stringField(
  params: ToolParams,
  key: string,
): string | undefined {
  const value = params[key];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/**
 * The Kibi MCP tool behind an OpenClaw tool name (`<server>__kb_*` from a
 * server whose name mentions kibi), written the way agent-core knows it
 * (`mcp__<server>__kb_*`), or undefined for any other tool.
 */
export function kibiToolName(toolName: string): string | undefined {
  const name = toolName.startsWith("mcp__") ? toolName : `mcp__${toolName}`;
  return isKibiMcpToolName(name) ? name : undefined;
}

/** The shell command of an `exec` call. */
export function execCommand(
  toolName: string,
  params: ToolParams,
): string | undefined {
  return toolName === "exec" ? stringField(params, "command") : undefined;
}

/** The directory a call's relative names are read from, when known. */
export function baseDirectory(
  params: ToolParams,
  cwd: string | undefined,
): string | undefined {
  const workdir = stringField(params, "workdir");
  if (workdir === undefined) return cwd;
  if (path.isAbsolute(workdir)) return workdir;
  return cwd === undefined ? undefined : path.resolve(cwd, workdir);
}

/** The files an edit tool call writes, as named. */
export function editedNames(params: ToolParams): string[] {
  const names = PATH_KEYS.map((key) => stringField(params, key));
  const patch = stringField(params, "input") ?? stringField(params, "patch");
  return [
    ...names.filter((name): name is string => name !== undefined),
    ...extractPatchFilePaths(patch ?? ""),
  ];
}

/**
 * The absolute paths a call names. A relative name is read from `base` and
 * dropped when the call has none: guessing a directory would guess a project.
 */
export function namedPaths(input: {
  readonly toolName: string;
  readonly params: ToolParams;
  readonly base: string | undefined;
  readonly derivedPaths?: readonly string[] | undefined;
}): string[] {
  const { toolName, params, base } = input;
  const command = execCommand(toolName, params);
  const names = [
    ...(input.derivedPaths ?? []),
    ...editedNames(params),
    ...(command === undefined || base === undefined
      ? []
      : [
          ...commandEditPaths(command, base),
          ...commandCreatedPaths(command, base),
        ]),
  ];
  const absolute = names.flatMap((name) => {
    if (path.isAbsolute(name)) return [path.resolve(name)];
    return base === undefined ? [] : [path.resolve(base, name)];
  });
  return [...new Set(absolute)];
}

function isDirectory(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

/** The Kibi project that owns `target` (a file or directory), if any. */
export function projectOf(target: string): string | undefined {
  const directory = isDirectory(target) ? target : path.dirname(target);
  // An empty environment: a KIBI_WORKSPACE of the Gateway process must not
  // pin every session to one project.
  const resolved = resolveKibiWorkspace(directory, {});
  return resolved.optedIn ? realPathOf(resolved.root) : undefined;
}

/**
 * The Kibi projects a call touches, the one it is most about first: those
 * that own a named path, then the directory a command runs in, and for a file
 * call that names nothing the session's working directory.
 */
export function touchedProjects(input: {
  readonly toolName: string;
  readonly params: ToolParams;
  readonly cwd: string | undefined;
  readonly derivedPaths?: readonly string[] | undefined;
}): string[] {
  const { toolName, params, cwd } = input;
  const base = baseDirectory(params, cwd);
  const paths = namedPaths({
    toolName,
    params,
    base,
    derivedPaths: input.derivedPaths,
  });
  const directories: string[] = [];
  if (
    base !== undefined &&
    (toolName === "exec" ||
      (paths.length === 0 && DIRECTORY_TOOLS.has(toolName)))
  ) {
    directories.push(base);
  }
  const roots = [...paths, ...directories].map(projectOf);
  return [
    ...new Set(roots.filter((root): root is string => root !== undefined)),
  ];
}

/**
 * An OpenClaw edit's parameters in the shape agent-core reads: OpenClaw names
 * a replacement `oldText`/`newText`.
 */
export function replacementInput(params: ToolParams): ToolParams {
  const edits = [params, ...(Array.isArray(params.edits) ? params.edits : [])]
    .map((entry) => (entry ?? {}) as ToolParams)
    .filter(
      (entry) =>
        typeof entry.oldText === "string" && typeof entry.newText === "string",
    )
    .map((entry) => ({
      old_string: entry.oldText,
      new_string: entry.newText,
      replace_all: entry.replaceAll === true,
    }));
  return edits.length === 0 ? params : { ...params, edits };
}
