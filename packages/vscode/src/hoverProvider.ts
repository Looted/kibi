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
import * as vscode from "vscode";
import { buildHoverMarkdown } from "./helpers";
import { type KibiExec, execKibi, queryKibi } from "./kibiCli";
import type { RelationshipCache } from "./relationshipCache";
import type { SymbolIndex } from "./symbolIndex";

interface EntityDetails {
  id: string;
  type: string;
  title: string;
  status: string;
  tags: string[];
}

/** An entity as the CLI prints it; every field may be missing. */
type CliEntity = Partial<Omit<EntityDetails, "type">>;

/** The most one hover spends on CLI queries, all of them together. */
const HOVER_BUDGET_MS = 10_000;
const ENTITY_QUERY_BATCH = 4;

/** Entity types by the id prefix that names them. */
const ENTITY_TYPES = {
  REQ: "req",
  SCEN: "scenario",
  TEST: "test",
  ADR: "adr",
  FLAG: "flag",
  EVENT: "event",
  SYM: "symbol",
};

interface EntityCacheEntry {
  data: EntityDetails | null;
  timestamp: number;
}

interface HoverProviderDeps {
  execCli: KibiExec;
  buildMarkdown(
    symbol: { id: string; title: string; file: string; line: number },
    entities: EntityDetails[],
  ): string;
  budgetMs: number;
}

const defaultDeps: HoverProviderDeps = {
  execCli: execKibi,
  buildMarkdown: (sym, ents) => buildHoverMarkdown(sym, ents),
  budgetMs: HOVER_BUDGET_MS,
};

export class KibiHoverProvider implements vscode.HoverProvider {
  private entityDetailsCache = new Map<string, EntityCacheEntry>();
  private readonly CACHE_TTL = 30_000; // 30 seconds
  private readonly deps: HoverProviderDeps;

  constructor(
    private workspaceRoot: string,
    private symbolIndex: SymbolIndex | null,
    private sharedCache: RelationshipCache,
    deps?: Partial<HoverProviderDeps>,
  ) {
    this.deps = {
      ...defaultDeps,
      ...(deps || {}),
    };
  }

  async provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken,
  ): Promise<vscode.Hover | null> {
    // Check cancellation early
    if (token.isCancellationRequested) return null;

    // Check if we have a symbol index
    if (!this.symbolIndex) return null;

    // Find symbols in the current file
    const filePath = document.uri.fsPath;
    const symbols = this.symbolIndex.byFile.get(filePath);
    if (!symbols || symbols.length === 0) return null;

    // Find symbol at cursor position (VS Code uses 0-based line numbers, symbols use 1-based)
    const symbolAtPosition = symbols.find(
      (sym) => sym.sourceLine === position.line + 1,
    );
    if (!symbolAtPosition) return null;

    // Check cancellation before expensive operations
    if (token.isCancellationRequested) return null;

    // Cancellation and the time budget both end the running commands.
    const abort = new AbortController();
    const stop = () => abort.abort();
    const timer = setTimeout(stop, this.deps.budgetMs);
    const cancellation = token.onCancellationRequested?.(stop);

    try {
      // Fetch relationships via CLI (with caching)
      const relationships = await this.fetchRelationships(
        symbolAtPosition.id,
        abort.signal,
      );
      if (!relationships || relationships.length === 0) {
        return null;
      }
      if (token.isCancellationRequested) return null;

      // Fetch entity details for each relationship
      const entities = await this.fetchEntityDetails(
        relationships,
        token,
        abort.signal,
      );
      if (token.isCancellationRequested) return null;

      // Build hover markdown using injected dependency
      const markdown = this.deps.buildMarkdown(
        {
          id: symbolAtPosition.id,
          title: symbolAtPosition.title,
          file: symbolAtPosition.sourceFile || "",
          line: symbolAtPosition.sourceLine || 0,
        },
        entities,
      );

      // Only the hover's own command link may run.
      const md = new vscode.MarkdownString(markdown);
      md.isTrusted = { enabledCommands: ["kibi.browseLinkedEntities"] };

      return new vscode.Hover(md);
    } finally {
      clearTimeout(timer);
      cancellation?.dispose();
    }
  }

  private async fetchRelationships(
    symbolId: string,
    signal: AbortSignal,
  ): Promise<Array<{ type: string; from: string; to: string }> | null> {
    const cacheKey = `rel:${symbolId}`;
    const cached = this.sharedCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data;
    }

    try {
      const data = await this.queryRelationshipsViaCli(symbolId, signal);
      if (data) {
        this.sharedCache.set(cacheKey, { data, timestamp: Date.now() });
      }
      return data;
    } catch {
      return null;
    }
  }

  private async queryRelationshipsViaCli(
    symbolId: string,
    signal: AbortSignal,
  ): Promise<Array<{ type: string; from: string; to: string }> | null> {
    const output = await queryKibi<
      Array<{ type: string; from: string; to: string }>
    >(
      ["query", "--relationships", symbolId, "--format", "json"],
      this.workspaceRoot,
      this.deps.execCli,
      signal,
    );
    // An aborted query says nothing about the symbol, so it is not cached.
    return output ?? (signal.aborted ? null : []);
  }

  private async fetchEntityDetails(
    relationships: Array<{ type: string; from: string; to: string }>,
    token: vscode.CancellationToken,
    signal: AbortSignal,
  ): Promise<EntityDetails[]> {
    // Extract unique entity IDs from relationships
    const entityIds = new Set<string>();
    for (const rel of relationships) {
      entityIds.add(rel.from);
      entityIds.add(rel.to);
    }

    // Fetch details a few at a time; past the budget, show what has arrived.
    const ids = [...entityIds];
    const entities: EntityDetails[] = [];
    for (let start = 0; start < ids.length; start += ENTITY_QUERY_BATCH) {
      if (token.isCancellationRequested) return [];
      if (signal.aborted) break;

      const batch = await Promise.all(
        ids
          .slice(start, start + ENTITY_QUERY_BATCH)
          .map((id) => this.fetchEntityById(id, signal)),
      );
      for (const entity of batch) {
        if (entity) entities.push(entity);
      }
    }

    return entities;
  }

  private async fetchEntityById(
    entityId: string,
    signal: AbortSignal,
  ): Promise<EntityDetails | null> {
    const cacheKey = `entity:${entityId}`;
    const cached = this.entityDetailsCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data;
    }

    try {
      const data = await this.queryEntityViaCli(entityId, signal);
      if (data || !signal.aborted) {
        this.entityDetailsCache.set(cacheKey, { data, timestamp: Date.now() });
      }
      return data;
    } catch {
      return null;
    }
  }

  private async queryEntityViaCli(
    entityId: string,
    signal: AbortSignal,
  ): Promise<EntityDetails | null> {
    const entityType = Object.entries(ENTITY_TYPES).find(([prefix]) =>
      entityId.startsWith(`${prefix}-`),
    )?.[1];
    if (!entityType) return null;

    const parsed = await queryKibi<CliEntity | CliEntity[]>(
      ["query", entityType, "--id", entityId, "--format", "json"],
      this.workspaceRoot,
      this.deps.execCli,
      signal,
    );

    // Handle both single object and array responses
    const entity = Array.isArray(parsed) ? parsed[0] : parsed;
    if (!entity) return null;

    return {
      id: entity.id || entityId,
      type: entityType,
      title: entity.title || "",
      status: entity.status || "unknown",
      tags: Array.isArray(entity.tags) ? entity.tags : [],
    };
  }
}
