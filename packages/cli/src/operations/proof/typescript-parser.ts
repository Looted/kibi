/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import type * as TS from "typescript";
import { loadTypeScript } from "./source-code-readers.js";

/** TypeScript's parser, found the way the source readers find it. */
export function requireTypeScript(workspaceRoot: string): typeof TS {
  const ts = loadTypeScript(workspaceRoot);
  if (!ts) {
    throw new Error(
      "Kibi reads TypeScript and JavaScript with the TypeScript parser; install typescript in the workspace.",
    );
  }
  return ts;
}
