/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import os from "node:os";
import path from "node:path";

import {
  type ShellRead,
  shellToolReadViews,
} from "@getkibi/agent-core/bash-command";
import { globFilter, searchToolRead } from "@getkibi/agent-core/read-context";

/** Pi's built-in tools that write one file named by `path`. */
export const FILE_TOOLS: ReadonlySet<string> = new Set(["edit", "write"]);

/** Pi's read tool returns at most this many lines from its offset. */
const READ_TOOL_LINES = 2000;

export type ToolFields = Readonly<Record<string, unknown>>;

export function fieldsOf(input: unknown): ToolFields {
  return input !== null && typeof input === "object"
    ? (input as ToolFields)
    : {};
}

/** The shell tool name the shared command parsers know for Pi's shells. */
export function shellName(toolName: string): string {
  return toolName === "powershell" ? "shell" : toolName;
}

/** A path as Pi's file tools resolve it: a leading `@` dropped, `~` expanded. */
export function piPath(value: string): string {
  const bare = value.startsWith("@") ? value.slice(1) : value;
  return bare === "~" || bare.startsWith("~/")
    ? path.join(os.homedir(), bare.slice(1))
    : bare;
}

/**
 * The tool input in the shape the shared helpers read: `path` resolved the way
 * Pi resolves it, and Pi's `edits[].oldText/newText` under the names every
 * other host uses.
 */
export function sharedInput(toolName: string, input: unknown): ToolFields {
  const fields = fieldsOf(input);
  if (!FILE_TOOLS.has(toolName) || typeof fields.path !== "string")
    return fields;
  const edits = Array.isArray(fields.edits)
    ? fields.edits.map((edit) => {
        const entry = fieldsOf(edit);
        return { old_string: entry.oldText, new_string: entry.newText };
      })
    : undefined;
  return {
    path: piPath(fields.path),
    ...(edits ? { edits } : {}),
    ...(typeof fields.content === "string" ? { content: fields.content } : {}),
  };
}

/**
 * What a read, grep or shell call puts in view. `find` and `ls` list names
 * only and show no code.
 */
export function toolReads(
  toolName: string,
  input: unknown,
  cwd: string,
): { reads: ShellRead[]; admits?: (relativePath: string) => boolean } {
  const fields = fieldsOf(input);
  if (toolName === "read") {
    if (typeof fields.path !== "string") return { reads: [] };
    const offset =
      typeof fields.offset === "number" ? fields.offset : undefined;
    const limit = typeof fields.limit === "number" ? fields.limit : undefined;
    const start = Math.max(1, offset ?? 1);
    const focus =
      offset === undefined && limit === undefined
        ? undefined
        : [{ start, end: start + (limit ?? READ_TOOL_LINES) - 1 }];
    return {
      reads: [
        {
          absolute: path.resolve(cwd, piPath(fields.path)),
          directory: false,
          ...(focus ? { focus } : {}),
        },
      ],
    };
  }
  if (toolName === "grep") {
    const read = searchToolRead({
      pattern: fields.pattern,
      path: typeof fields.path === "string" ? piPath(fields.path) : fields.path,
      cwd,
      ignoreCase: fields.ignoreCase === true,
      fixed: fields.literal === true,
    });
    return {
      reads: read ? [read] : [],
      ...(typeof fields.glob === "string"
        ? { admits: globFilter(fields.glob) }
        : {}),
    };
  }
  return { reads: shellToolReadViews(shellName(toolName), fields, cwd) };
}
