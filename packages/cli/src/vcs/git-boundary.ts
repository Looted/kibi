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

import { findRepositoryMarker } from "@getkibi/agent-core/version-control";
import { GitRequired, OperationError } from "../cli-errors.js";
import { noteCliErrorCategory } from "../usage-telemetry.js";
import {
  type GitFeature,
  gitRequiredMessage,
  probeWorkspaceVcs,
} from "./workspace-vcs.js";

/**
 * The boundary of a text-mode CLI command that reads Git. Outside any Git
 * repository it prints the GIT_REQUIRED refusal (with the Git-free
 * alternative), notes the category for telemetry and returns exit code 1;
 * otherwise it returns null and the command runs as before. A repository Git
 * cannot read is left to the command, which reports its own cause.
 */
function outsideGit(workspaceRoot: string): boolean {
  // A `.git` entry settles it without spawning Git: a commit or checkout
  // hook pays nothing for this boundary.
  if (findRepositoryMarker(workspaceRoot) !== null) return false;
  return probeWorkspaceVcs(workspaceRoot).kind === "none";
}

/**
 * The boundary of an operation that reads Git: outside any Git repository it
 * throws GIT_REQUIRED (an OperationError, not retryable) naming the Git-free
 * alternative. A repository Git cannot read is left to the operation.
 */
export function assertGitWorkspace(
  workspaceRoot: string,
  feature: GitFeature,
  operation: string,
): void {
  if (outsideGit(workspaceRoot))
    throw new GitRequired(gitRequiredMessage(feature, operation));
}

/**
 * The refusal for an operation that read Git and failed, when the cause is
 * that there is no Git to read: outside any repository (`GIT_REQUIRED`), a
 * repository whose Git cannot run (`GIT_NOT_AVAILABLE`), or one Git refuses to
 * read (`GIT_REPOSITORY_UNREADABLE`). Null for every other
 * failure, which stays the caller's to report with its own cause. Checked
 * after the failure, so a healthy workspace never pays for the probe.
 */
export function gitAbsenceRefusal(
  workspaceRoot: string,
  feature: GitFeature,
  operation: string,
): OperationError | null {
  const vcs = probeWorkspaceVcs(workspaceRoot);
  if (vcs.kind === "none")
    return new GitRequired(gitRequiredMessage(feature, operation));
  if (vcs.kind === "unresolved" && vcs.code === "GIT_NOT_AVAILABLE")
    return new OperationError(
      "GIT_NOT_AVAILABLE",
      `${vcs.reason} Install Git (or put it on PATH), then retry.`,
      false,
    );
  if (vcs.kind === "unresolved" && vcs.code === "GIT_REPOSITORY_UNREADABLE")
    return new OperationError(
      "GIT_REPOSITORY_UNREADABLE",
      `${vcs.reason} Make the repository readable for this user (run 'git status' to see why Git refuses it), then retry.`,
      false,
    );
  return null;
}

export function refuseWithoutGit(
  workspaceRoot: string,
  feature: GitFeature,
  operation: string,
): { readonly exitCode: 1 } | null {
  if (!outsideGit(workspaceRoot)) return null;
  noteCliErrorCategory("GIT_REQUIRED");
  console.error(
    `Error [GIT_REQUIRED]: ${gitRequiredMessage(feature, operation)}`,
  );
  return { exitCode: 1 };
}
