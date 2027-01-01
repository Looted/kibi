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

import {
  firmEditGuidance,
  isKibiRetitle,
  unapprovedFirmEdit,
} from "../firm-decision-edit.js";
import { DECISION_FIRM_EDITED_RULE } from "../public/operations/decision-firmness.js";
import { readAuthoredEntity } from "../public/operations/entity-context.js";
import { isCutTitle, isKeyShapedFactTitle } from "../utils/derive-title.js";

export const TITLE_CUT_RULE = "requirement-title-cut";
export const FACT_TITLE_KEY_SHAPED_RULE = "fact-title-key-shaped";

export type StagedTitleViolation = Readonly<{
  rule: string;
  entityId: string;
  source: string;
  message: string;
}>;

/**
 * The commit gate's rules on titles, for the knowledge a commit adds or
 * retitles: a requirement title is not cut off, and a fact title says what the
 * fact claims. A firm decision's title is part of its claim: changing it needs
 * the person's words, except for Kibi's own retitle of a cut one.
 */
export function stagedTitleViolations(input: {
  stagedFiles: readonly Readonly<{
    path: string;
    content?: string;
    oldPath?: string;
  }>[];
  readBase: (path: string) => string | null;
}): StagedTitleViolation[] {
  const violations: StagedTitleViolation[] = [];
  for (const file of input.stagedFiles) {
    if (file.content === undefined) continue;
    const staged = readAuthoredEntity(file.content, file.path);
    if (staged === null) continue;
    // A renamed file keeps the title it had, so it is read under its old name.
    const committed =
      input.readBase(file.path) ??
      (file.oldPath === undefined ? null : input.readBase(file.oldPath));
    const base =
      committed === null ? null : readAuthoredEntity(committed, file.path);
    const title = String(staged.data.title ?? "").trim();
    if (base !== null && String(base.data.title ?? "").trim() === title)
      continue;
    const add = (rule: string, message: string) =>
      violations.push({
        rule,
        entityId: staged.id,
        source: file.path,
        message,
      });
    if (staged.type === "req" && isCutTitle(title))
      add(
        TITLE_CUT_RULE,
        `${staged.id} (${file.path}): the requirement title is cut off ("${title}"). Write a title that says the whole rule in one short phrase (kb_upsert properties.title, or record it with kb_record, which derives one), or run kibi migrate to derive it from the statement.`,
      );
    if (staged.type === "fact" && isKeyShapedFactTitle(title))
      add(
        FACT_TITLE_KEY_SHAPED_RULE,
        `${staged.id} (${file.path}): the fact title names a key or a clause number ("${title}"), not what the fact claims. Write the claim as the title (kb_upsert properties.title), or run kibi migrate to derive it from claim_text.`,
      );
    if (
      base !== null &&
      base.type === staged.type &&
      (staged.type === "req" || staged.type === "adr") &&
      !isKibiRetitle(base, staged) &&
      unapprovedFirmEdit(base, staged).includes("title")
    )
      add(
        DECISION_FIRM_EDITED_RULE,
        `${staged.id} (${file.path}): a firm decision's title changed without citing new human words. ${firmEditGuidance(staged.type)}. To undo the edit, restore ${file.path} from HEAD.`,
      );
  }
  return violations.sort((left, right) =>
    left.entityId.localeCompare(right.entityId),
  );
}
