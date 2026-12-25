/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * DeepSeek Harness tool calls in the shape the shared Kibi helpers read. dsh's
 * `read`, `write` and `edit` take Claude-style `file_path`, `old_string` and
 * `new_string`; `str_replace_editor` and `apply_patch` are translated.
 */
export type NormalizedCall =
  | {
      readonly kind: "read";
      readonly filePath: string;
      readonly focus?: { start: number; end: number }[];
    }
  | {
      readonly kind: "search";
      readonly pattern: unknown;
      readonly path: unknown;
      readonly glob?: string;
    }
  | {
      readonly kind: "edit";
      /** The Claude-style tool name the shared guards read. */
      readonly toolName: "Edit" | "Write";
      readonly filePath: string;
      readonly toolInput: Record<string, unknown>;
    }
  | { readonly kind: "patch"; readonly patch: string }
  | { readonly kind: "shell"; readonly command: string; readonly cwd?: string }
  | { readonly kind: "other" };

const OTHER: NormalizedCall = { kind: "other" };

function fieldsOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** The lines a `read` call opens; undefined when it reads the whole file. */
function window(
  offset: unknown,
  limit: unknown,
): { start: number; end: number }[] | undefined {
  const from = typeof offset === "number" ? offset : undefined;
  const count = typeof limit === "number" ? limit : undefined;
  if (from === undefined && count === undefined) return undefined;
  const start = Math.max(1, from ?? 1);
  return [
    {
      start,
      end: count === undefined ? Number.MAX_SAFE_INTEGER : start + count - 1,
    },
  ];
}

function editCall(
  toolName: "Edit" | "Write",
  filePath: string,
  toolInput: Record<string, unknown>,
): NormalizedCall {
  return { kind: "edit", toolName, filePath, toolInput };
}

function strReplaceEditor(args: Record<string, unknown>): NormalizedCall {
  const filePath = text(args.path);
  if (filePath === undefined) return OTHER;
  if (args.command === "view") {
    const range = Array.isArray(args.view_range) ? args.view_range : [];
    const [start, end] = range;
    return {
      kind: "read",
      filePath,
      ...(typeof start === "number" && typeof end === "number"
        ? {
            focus: [
              { start, end: end < start ? Number.MAX_SAFE_INTEGER : end },
            ],
          }
        : {}),
    };
  }
  if (args.command === "create") {
    return editCall("Write", filePath, {
      file_path: filePath,
      content: args.file_text,
    });
  }
  return editCall("Edit", filePath, {
    file_path: filePath,
    old_string: args.old_str,
    new_string: args.new_str ?? "",
  });
}

export function normalizeToolCall(
  name: string,
  rawArgs: unknown,
): NormalizedCall {
  const args = fieldsOf(rawArgs);
  const filePath = text(args.file_path);
  switch (name) {
    case "read": {
      if (filePath === undefined) return OTHER;
      const focus = window(args.offset, args.limit);
      return { kind: "read", filePath, ...(focus ? { focus } : {}) };
    }
    case "grep":
      return {
        kind: "search",
        pattern: args.pattern,
        path: args.path,
        ...(typeof args.include === "string" ? { glob: args.include } : {}),
      };
    case "write":
      return filePath === undefined ? OTHER : editCall("Write", filePath, args);
    case "edit":
      return filePath === undefined ? OTHER : editCall("Edit", filePath, args);
    case "str_replace_editor":
      return strReplaceEditor(args);
    case "apply_patch": {
      const patch = text(args.input);
      return patch === undefined ? OTHER : { kind: "patch", patch };
    }
    case "bash":
    case "pwsh": {
      const command = text(args.command);
      const cwd = text(args.workdir);
      return command === undefined
        ? OTHER
        : { kind: "shell", command, ...(cwd ? { cwd } : {}) };
    }
    default:
      return OTHER;
  }
}
