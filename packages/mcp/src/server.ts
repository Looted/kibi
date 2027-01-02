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

import { readFileSync } from "node:fs";
import { ensureGitOnPath } from "@getkibi/agent-core/git-executable";
import { readKibiLevel } from "@getkibi/agent-core/kibi-level";
import {
  PLUGIN_OFFER_HOOK_ENV,
  pluginOfferSessionNote,
} from "@getkibi/agent-core/plugin-offers";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";
import { operationInputShapeLines } from "@getkibi/runtime";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { initializeDiagnosticMode } from "./diagnostics.js";
import { loadDefaultEnvFile } from "./env.js";
import { kibiReleaseForMcp, mcpServerTitle } from "./kibi-release.js";
import { setupDocsAndPrompts } from "./server/docs.js";
import { KIBI_ICONS } from "./server/icons.js";
import { registerAllTools } from "./server/tools.js";
import {
  connectTransport,
  keepStdoutForProtocol,
  setupTransportHandlers,
} from "./server/transport.js";
import {
  NO_WORKSPACE_ENV,
  WorkspaceRouter,
  setWorkspaceRouter,
} from "./server/workspace-router.js";
import {
  OPTIONAL_TOOL_NAMES,
  REMEMBER_UNLISTED_TOOLS,
  TOOLS,
  hasImpactPolicy,
  knowledgeBaseIsEmpty,
  profileToolNames,
  resolveToolProfile,
} from "./tools-config.js";
import { startMcpTelemetry } from "./usage-telemetry.js";
import { resolveWorkspaceRoot } from "./workspace.js";

// Read version from package.json to prevent drift
const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };
const VERSION = packageJson.version;

/**
 * The initialize instructions: the shared session brief every host adapter
 * opens with, then the MCP specifics. A host with no Kibi plugin (Gemini CLI,
 * any MCP client) gets the same policy from here. A session that lists only
 * part of the catalog is told where the rest is: the CLI peer of every
 * operation, or the `full` profile.
 */
export function serverInstructions(
  listed?: ReadonlySet<string>,
  tools: readonly { name: string }[] = TOOLS,
  // Tools the Kibi level leaves out: not named as reachable through the CLI.
  unlisted: ReadonlySet<string> = new Set(),
  level?: "test" | "remember",
  // The server has no workspace of its own: every call names one.
  unattached = false,
  // The plugin offer for this workspace, when it has not been shown yet.
  pluginOffer: string | null = null,
): string {
  return sessionBriefWith(
    [
      // First after the brief: some clients cut server instructions at about
      // 2 KB, and an offer counts as shown once it is here.
      ...(pluginOffer === null ? [] : [pluginOffer]),
      ...(unattached
        ? [
            "This server is not attached to a project: pass workspaceRoot (the absolute path of the Kibi project) on every call; a call without it is refused.",
          ]
        : []),
      "kb_search answers a question with the governing requirements, facts, ADRs and tests; kb_query looks up an exact id or sourceFile; kb_record records a stated rule; kb_upsert writes and models; kb_check validates; kb_status reports freshness.",
      // The first write an agent makes needs its fields before any skill is
      // loaded: a host may list tools by name only. A tool this session does
      // not list takes the same input through its CLI route.
      ...operationInputShapeLines(),
      "Workflow guidance: kb_skills with action load and id kibi-usage. For first-time repository setup, use the kibi-bootstrap prompt.",
      ...(listed === undefined
        ? []
        : [
            `This server lists ${[...listed].join(", ")}. The other Kibi operations (${tools
              .map((tool) => tool.name)
              .filter(
                (name) =>
                  !listed.has(name) &&
                  !unlisted.has(name) &&
                  !(OPTIONAL_TOOL_NAMES as readonly string[]).includes(name),
              )
              .join(
                ", ",
              )}) run through the project CLI with the same input: npx --no-install kibi <command> (kibi --help lists them; JSON routes read --input -).`,
          ]),
    ],
    level,
  );
}

export async function startServer(): Promise<void> {
  keepStdoutForProtocol();

  // Load environment configuration
  loadDefaultEnvFile();
  // After the env file, which may set PATH.
  ensureGitOnPath();

  // Initialize diagnostic mode if --diagnostic-mode flag is present
  initializeDiagnosticMode();
  startMcpTelemetry();

  // The tool profile decides what the session lists; the knowledge base
  // being empty adds the bootstrap tools to the core profile.
  const workspaceRoot = resolveWorkspaceRoot();
  const level = readKibiLevel(workspaceRoot).level;
  const unattached = process.env[NO_WORKSPACE_ENV]?.trim() === "1";
  const listed = profileToolNames(
    resolveToolProfile(workspaceRoot),
    knowledgeBaseIsEmpty(workspaceRoot),
    level,
    hasImpactPolicy(workspaceRoot),
  );

  // This server's own release, which a workspace without Kibi cannot say.
  const release = kibiReleaseForMcp(VERSION);

  // Create MCP server
  const server = new McpServer(
    {
      name: "kibi-mcp",
      title: mcpServerTitle(release),
      description:
        "Requirements framework for AI coding agents: branch-local knowledge base for requirements, scenarios, tests, facts, and code-symbol traceability.",
      websiteUrl: "https://github.com/Looted/kibi",
      version: VERSION,
      icons: KIBI_ICONS,
    },
    {
      instructions: serverInstructions(
        listed,
        TOOLS,
        level === "remember" ? REMEMBER_UNLISTED_TOOLS : new Set(),
        level,
        unattached,
        // A Kibi plugin's launcher says its session-start hook carries the offer.
        unattached || process.env[PLUGIN_OFFER_HOOK_ENV] === "1"
          ? null
          : pluginOfferSessionNote(workspaceRoot, release),
      ),
    },
  );

  // Answer each call from the caller's workspace (worktrees, parallel agents).
  setWorkspaceRouter(
    new WorkspaceRouter({ server, workspaceRoot, unattached }),
  );

  // Setup documentation resources and prompts
  setupDocsAndPrompts(server);

  // Register all KB tools
  registerAllTools(server, undefined, listed);

  // Setup transport and connect
  const transport = new StdioServerTransport();
  setupTransportHandlers(server, transport);
  await connectTransport(server, transport);
}
