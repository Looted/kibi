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

import path from "node:path";
import { requirementSemanticText } from "../../extractors/markdown.js";
import {
  deriveTitle,
  isCutTitle,
  isKeyShapedFactTitle,
} from "../../utils/derive-title.js";
import { parseYaml as loadYaml } from "../../utils/yaml-frontmatter.js";
import {
  listLaneMarkdownSources,
  sliceFrontmatter,
  withTopLevelField,
  writeFileAtomically,
} from "./kb-sources.js";

/**
 * The schema 25 retitle: a requirement title cut with an ellipsis is derived
 * again from its unchanged statement, and a fact title that names a key or a
 * clause number is written from the claim text. Only the title line changes.
 */

export type RetitlePlan = Readonly<{
  targets: readonly Readonly<{
    id: string;
    type: "req" | "fact";
    path: string;
    title: string;
    content: string;
  }>[];
  /** Entities that need a title the migration cannot write. */
  skipped: readonly Readonly<{ path: string; reason: string }>[];
}>;

function words(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function planShortTitles(workspaceRoot: string): RetitlePlan {
  const targets: RetitlePlan["targets"][number][] = [];
  const skipped: RetitlePlan["skipped"][number][] = [];
  for (const [lane, type] of [
    ["requirements", "req"],
    ["facts", "fact"],
  ] as const) {
    for (const file of listLaneMarkdownSources(workspaceRoot, [lane])) {
      const slice = sliceFrontmatter(file.content);
      if (!slice) continue;
      let data: Record<string, unknown>;
      try {
        data = Object(loadYaml(slice.text));
      } catch {
        // A file that does not parse is reported by kibi sync and check.
        continue;
      }
      const title = words(data.title);
      const needed =
        type === "req" ? isCutTitle(title) : isKeyShapedFactTitle(title);
      if (!needed) continue;
      const skip = (reason: string) =>
        skipped.push({ path: file.relativePath, reason });
      const statement =
        type === "req"
          ? words(data.semantic_text) ||
            requirementSemanticText(slice.suffix.replace(/^---.*\n?/, ""))
          : words(data.claim_text);
      const next = deriveTitle(statement).title;
      if (next === "") {
        skip("it holds no text to take a title from");
        continue;
      }
      if (type === "fact" && isKeyShapedFactTitle(next)) {
        skip("its claim text also reads as a key and a value");
        continue;
      }
      const content = withTopLevelField(file.content, "title", next);
      if (content === null) {
        skip("its title line cannot be rewritten in place");
        continue;
      }
      targets.push({
        id: words(data.id) || path.basename(file.relativePath, ".md"),
        type,
        path: file.relativePath,
        title: next,
        content,
      });
    }
  }
  return { targets, skipped };
}

export function applyShortTitles(workspaceRoot: string): RetitlePlan {
  const plan = planShortTitles(workspaceRoot);
  for (const target of plan.targets)
    writeFileAtomically(path.join(workspaceRoot, target.path), target.content);
  return plan;
}
