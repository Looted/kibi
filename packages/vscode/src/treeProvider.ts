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
import * as fs from "node:fs";
import * as path from "node:path";
import { load as loadYaml } from "js-yaml";
import * as vscode from "vscode";
import { resolveSymbolsManifestPaths } from "./shared/manifestResolver";
import {
  type SymbolEntry,
  type SymbolIndex,
  buildIndex,
  symbolRelationships,
} from "./symbolIndex";

export interface KibiTreeItem {
  label: string;
  description?: string | undefined;
  iconPath?: string | undefined;
  contextValue?: string | undefined;
  collapsibleState: vscode.TreeItemCollapsibleState;
  children?: KibiTreeItem[] | undefined;
  tooltip?: string | undefined;
  /** Local filesystem path (when source is a local path, not a URL). */
  localPath?: string | undefined;
  /** 1-based line number used when opening a symbol source file. */
  sourceLine?: number | undefined;
  /** For relationship nodes: the target entity ID to navigate to. */
  targetId?: string | undefined;
}

interface KbEntity {
  id: string;
  type: string;
  title: string;
  status: string;
  tags: string;
  source: string;
  /** Resolved local path when source is a file path rather than a URL. */
  localPath?: string | undefined;
  /** 1-based line number for symbol source navigation. */
  sourceLine?: number | undefined;
}

interface KbRelationship {
  relType: string;
  fromId: string;
  toId: string;
}

type SupportedEntityType =
  | "req"
  | "scenario"
  | "test"
  | "adr"
  | "flag"
  | "event"
  | "fact"
  | "symbol";

type DocumentationEntityType = Exclude<SupportedEntityType, "symbol">;

interface FrontmatterLinkRecord {
  type?: unknown;
  target?: unknown;
  to?: unknown;
}

export const CANONICAL_ENTITY_PATHS: Record<DocumentationEntityType, string> = {
  req: ".kb/requirements",
  scenario: ".kb/scenarios",
  test: ".kb/tests",
  adr: ".kb/adr",
  flag: ".kb/flags",
  event: ".kb/events",
  fact: ".kb/facts",
};

export const RELATIONSHIPS_DIR = ".kb/relationships";

const ENTITY_TYPE_PREFIXES: Record<SupportedEntityType, string[]> = {
  req: ["REQ-"],
  scenario: ["SCEN-"],
  test: ["TEST-"],
  adr: ["ADR-"],
  flag: ["FLAG-"],
  event: ["EVT-", "EVENT-"],
  fact: ["FACT-"],
  symbol: ["SYM-"],
};

const ENTITY_TYPE_META: Record<string, { name: string; icon: string }> = {
  req: { name: "Requirements", icon: "list-ordered" },
  scenario: { name: "Scenarios", icon: "file-text" },
  test: { name: "Tests", icon: "check" },
  adr: { name: "ADRs", icon: "book" },
  flag: { name: "Flags", icon: "flag" },
  event: { name: "Events", icon: "calendar" },
  fact: { name: "Facts", icon: "database" },
  symbol: { name: "Symbols", icon: "symbol-class" },
};

/** Relationship type → readable label; other types read as they are. */
const REL_LABELS: Record<string, string> = {
  depends_on: "depends on",
  specified_by: "specified by",
  verified_by: "verified by",
  covered_by: "covered by",
  executable_for: "executable for",
  constrained_by: "constrained by",
  relates_to: "relates to",
};

export class KibiTreeDataProvider
  implements vscode.TreeDataProvider<KibiTreeItem>
{
  private _onDidChangeTreeData: vscode.EventEmitter<
    KibiTreeItem | undefined | null
  > = new vscode.EventEmitter<KibiTreeItem | undefined | null>();
  readonly onDidChangeTreeData: vscode.Event<KibiTreeItem | undefined | null> =
    this._onDidChangeTreeData.event;

  private entities: KbEntity[] = [];
  private relationships: KbRelationship[] = [];
  private symbolIndex: SymbolIndex | null = null;
  private documentationEntityDirs: Partial<
    Record<DocumentationEntityType, string>
  > | null = null;
  private loaded = false;
  /** The load in flight, shared by every caller that waits for it. */
  private loading: Promise<void> | null = null;
  /** Counts refreshes, so a load that started before one is discarded. */
  private generation = 0;
  private relationshipIndex?: {
    source: KbRelationship[];
    byEntity: Map<string, KbRelationship[]>;
  };

  constructor(
    private workspaceRoot: string,
    private output?: vscode.OutputChannel,
  ) {}

  refresh(): void {
    // rationale: a load only tests the count for inequality with the one it read
    // Stryker disable next-line AssignmentOperator
    this.generation += 1;
    this.loading = null;
    this.loaded = false;
    this.entities = [];
    this.relationships = [];
    this.symbolIndex = null;
    this.documentationEntityDirs = null;
    this._onDidChangeTreeData.fire(undefined);
  }

  getTreeItem(element: KibiTreeItem): vscode.TreeItem {
    const treeItem = new vscode.TreeItem(
      element.label,
      element.collapsibleState,
    );

    if (element.description) treeItem.description = element.description;
    if (element.iconPath) {
      treeItem.iconPath = new vscode.ThemeIcon(element.iconPath);
    }
    // Both default to undefined on a TreeItem.
    treeItem.contextValue = element.contextValue as string;
    treeItem.tooltip = element.tooltip;

    // Attach open-file command for entity nodes with a known local path
    if (element.localPath) {
      treeItem.command = {
        command: "kibi.openEntity",
        title: "Open Entity File",
        arguments: [element.localPath, element.sourceLine],
      };
      treeItem.resourceUri = vscode.Uri.file(element.localPath);
    } else if (element.targetId) {
      // Relationship node — navigate to the target entity by ID
      treeItem.command = {
        command: "kibi.openEntityById",
        title: "Open Related Entity",
        arguments: [element.targetId],
      };
    }

    return treeItem;
  }

  async getChildren(element?: KibiTreeItem): Promise<KibiTreeItem[]> {
    if (!this.workspaceRoot) {
      vscode.window.showInformationMessage("No workspace folder open");
      return [];
    }

    // A refresh during a load makes it stale: wait for the newer one.
    while (!this.loaded) {
      await this.loadShared();
    }

    if (element) {
      return element.children || [];
    }

    return this.getRootItems();
  }

  private loadShared(): Promise<void> {
    if (!this.loading) {
      const load: Promise<void> = this.loadEntities().finally(() => {
        if (this.loading === load) this.loading = null;
      });
      this.loading = load;
    }
    return this.loading;
  }

  private async loadEntities(): Promise<void> {
    const generation = this.generation;
    const { symbolsPath, coordinatesPath } = resolveSymbolsManifestPaths(
      this.workspaceRoot,
    );
    const symbolIndex = buildIndex(
      symbolsPath,
      this.workspaceRoot,
      coordinatesPath,
    );
    // Set before the wait, so navigation resolves symbols during a load.
    this.symbolIndex = symbolIndex;

    const data = await this.loadKbData(symbolIndex);
    if (generation !== this.generation) return;
    this.loaded = true;
    this.entities = data.entities;
    this.relationships = data.relationships;
  }

  private resolveConfiguredPath(configuredPath: string): string {
    return path.isAbsolute(configuredPath)
      ? configuredPath
      : path.resolve(this.workspaceRoot, configuredPath);
  }

  /** Existing documentation directories, by entity type. */
  private getDocumentationEntityDirs(): Partial<
    Record<DocumentationEntityType, string>
  > {
    if (this.documentationEntityDirs) {
      return this.documentationEntityDirs;
    }

    const dirs: Partial<Record<DocumentationEntityType, string>> = {};
    for (const [type, relativeDir] of Object.entries(CANONICAL_ENTITY_PATHS)) {
      const dir = this.resolveConfiguredPath(relativeDir);
      if (fs.existsSync(dir)) dirs[type as DocumentationEntityType] = dir;
    }

    this.documentationEntityDirs = dirs;
    return dirs;
  }

  private inferEntityTypeFromId(id: string): SupportedEntityType | undefined {
    for (const [type, prefixes] of Object.entries(
      ENTITY_TYPE_PREFIXES,
    ) as Array<[SupportedEntityType, string[]]>) {
      if (prefixes.some((prefix) => id.startsWith(prefix))) {
        return type;
      }
    }

    return undefined;
  }

  private getDocumentationPathForEntity(id: string): string | undefined {
    // Only documentation types have a directory; symbols and unknown
    // types have none.
    const dir =
      this.getDocumentationEntityDirs()[
        this.inferEntityTypeFromId(id) as DocumentationEntityType
      ];
    if (!dir) {
      return undefined;
    }

    const candidate = path.join(dir, `${id}.md`);
    return fs.existsSync(candidate) ? candidate : undefined;
  }

  private async loadKbData(symbolIndex: SymbolIndex): Promise<{
    entities: KbEntity[];
    relationships: KbRelationship[];
  }> {
    const symbols = this.buildSymbolData(symbolIndex);
    const documents = await this.loadDocumentationData();

    return {
      entities: this.mergeEntities(documents.entities, symbols.entities),
      relationships: this.mergeRelationships(
        documents.relationships,
        await this.loadRelationshipShards(),
        symbols.relationships,
      ),
    };
  }

  /** The relationship records under `.kb/relationships/`. */
  private async loadRelationshipShards(): Promise<KbRelationship[]> {
    const dir = this.resolveConfiguredPath(RELATIONSHIPS_DIR);
    if (!fs.existsSync(dir)) return [];
    const names = (await fs.promises.readdir(dir)).filter((name) =>
      name.endsWith(".yaml"),
    );
    const shards = await Promise.all(
      names.map((name) => this.parseRelationshipShard(path.join(dir, name))),
    );
    return shards.flat();
  }

  private async parseRelationshipShard(
    filePath: string,
  ): Promise<KbRelationship[]> {
    let parsed: unknown;
    try {
      parsed = loadYaml(String(await fs.promises.readFile(filePath)));
    } catch (error) {
      this.output?.appendLine(
        `Kibi: skipped ${this.toWorkspaceRelativePath(filePath)}: ${String(error)}`,
      );
      return [];
    }
    const records = (parsed as { relationships?: unknown } | null | undefined)
      ?.relationships;
    if (!Array.isArray(records)) return [];
    return records.flatMap((record: unknown) => {
      const { type, from, to } = (record ?? {}) as Record<string, unknown>;
      return typeof type === "string" &&
        typeof from === "string" &&
        typeof to === "string"
        ? [{ relType: type, fromId: from, toId: to }]
        : [];
    });
  }

  private buildSymbolData(symbolIndex: SymbolIndex): {
    entities: KbEntity[];
    relationships: KbRelationship[];
  } {
    const symbols = [...symbolIndex.byId.values()];
    return {
      entities: symbols.map((symbol) => {
        const localPath =
          symbol.sourceFile && fs.existsSync(symbol.sourceFile)
            ? symbol.sourceFile
            : undefined;
        return {
          id: symbol.id,
          type: "symbol",
          title: symbol.title,
          status: "active",
          tags: "",
          source: localPath
            ? this.toWorkspaceRelativePath(localPath)
            : path.relative(
                this.workspaceRoot,
                resolveSymbolsManifestPaths(this.workspaceRoot).symbolsPath,
              ),
          localPath,
          sourceLine: symbol.sourceLine,
        };
      }),
      relationships: symbols.flatMap((symbol) =>
        symbolRelationships(symbol).map(({ type, from, to }) => ({
          relType: type,
          fromId: from,
          toId: to,
        })),
      ),
    };
  }

  private async loadDocumentationData(): Promise<{
    entities: KbEntity[];
    relationships: KbRelationship[];
  }> {
    const perType = await Promise.all(
      Object.entries(this.getDocumentationEntityDirs()).map(
        async ([type, dir]) => {
          const entries = await fs.promises.readdir(dir, {
            withFileTypes: true,
          });
          return Promise.all(
            entries
              .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
              .map((entry) =>
                this.parseDocumentationEntity(
                  path.join(dir, entry.name),
                  type as DocumentationEntityType,
                ),
              ),
          );
        },
      ),
    );
    const parsed = perType.flat().filter((item) => item !== null);
    return {
      entities: parsed.map((item) => item.entity),
      relationships: parsed.flatMap((item) => item.relationships),
    };
  }

  private async parseDocumentationEntity(
    filePath: string,
    type: DocumentationEntityType,
  ): Promise<{ entity: KbEntity; relationships: KbRelationship[] } | null> {
    let content: string;
    try {
      content = await fs.promises.readFile(filePath, "utf8");
    } catch {
      // A file removed or unreadable since it was listed is skipped.
      return null;
    }
    const frontmatter = this.parseFrontmatter(content);
    const id = String(frontmatter.id ?? path.basename(filePath, ".md"));
    const title = String(frontmatter.title ?? id);
    const status = String(frontmatter.status ?? "active");
    const source = String(
      frontmatter.source ?? this.toWorkspaceRelativePath(filePath),
    );

    return {
      entity: {
        id,
        type,
        title,
        status,
        tags: this.normalizeTags(frontmatter.tags),
        source,
        localPath: filePath,
      },
      relationships: this.parseFrontmatterLinks(id, frontmatter.links),
    };
  }

  private parseFrontmatter(content: string): Record<string, unknown> {
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    let parsed: unknown;
    try {
      // Without frontmatter there is no match and indexing it throws, as
      // malformed YAML does; both leave nothing parsed.
      parsed = loadYaml((match as RegExpMatchArray)[1] as string);
    } catch {
      // parsed stays undefined
    }
    // Scalars have none of the fields read from it; only null/undefined
    // need replacing.
    return (parsed ?? {}) as Record<string, unknown>;
  }

  private normalizeTags(tags: unknown): string {
    if (Array.isArray(tags)) {
      return `[${tags.map((tag) => String(tag)).join(", ")}]`;
    }

    if (typeof tags === "string") {
      return tags;
    }

    return "";
  }

  private parseFrontmatterLinks(
    fromId: string,
    links: unknown,
  ): KbRelationship[] {
    if (!Array.isArray(links)) {
      return [];
    }

    const relationships: KbRelationship[] = [];
    for (const link of links) {
      if (typeof link === "string") {
        relationships.push({
          relType: "relates_to",
          fromId,
          toId: link,
        });
        continue;
      }

      // Other non-objects have no target and are dropped below.
      if (!link) {
        continue;
      }

      const linkRecord = link as FrontmatterLinkRecord;
      const toId = String(linkRecord.target ?? linkRecord.to ?? "");
      if (!toId) {
        continue;
      }

      relationships.push({
        relType: String(linkRecord.type ?? "relates_to"),
        fromId,
        toId,
      });
    }

    return relationships;
  }

  private mergeEntities(...collections: KbEntity[][]): KbEntity[] {
    const byId = new Map<string, KbEntity>();

    for (const collection of collections) {
      for (const entity of collection) {
        const existing = byId.get(entity.id);
        if (!existing) {
          byId.set(entity.id, entity);
          continue;
        }

        byId.set(entity.id, {
          id: entity.id,
          type: entity.type || existing.type,
          title: entity.title || existing.title,
          status: entity.status || existing.status,
          tags: entity.tags || existing.tags,
          source: entity.source || existing.source,
          localPath: entity.localPath ?? existing.localPath,
          sourceLine: entity.sourceLine ?? existing.sourceLine,
        });
      }
    }

    return [...byId.values()];
  }

  private mergeRelationships(
    ...collections: KbRelationship[][]
  ): KbRelationship[] {
    const relationships: KbRelationship[] = [];
    const seen = new Set<string>();

    for (const collection of collections) {
      for (const relationship of collection) {
        const key = `${relationship.relType}|${relationship.fromId}|${relationship.toId}`;
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        relationships.push(relationship);
      }
    }

    return relationships;
  }

  /** Build the entity index (id → entity) for quick lookups in relationship nodes. */
  private buildEntityIndex(): Map<string, KbEntity> {
    return new Map(this.entities.map((e) => [e.id, e]));
  }

  /**
   * The relationships that start or end at an entity, in load order. One index
   * is built per loaded relationship list.
   */
  private relationshipsOf(entityId: string): readonly KbRelationship[] {
    if (this.relationshipIndex?.source !== this.relationships) {
      const byEntity = new Map<string, KbRelationship[]>();
      const add = (id: string, rel: KbRelationship) => {
        const list = byEntity.get(id);
        if (list) list.push(rel);
        else byEntity.set(id, [rel]);
      };
      for (const rel of this.relationships) {
        add(rel.fromId, rel);
        if (rel.toId !== rel.fromId) add(rel.toId, rel);
      }
      this.relationshipIndex = { source: this.relationships, byEntity };
    }
    return this.relationshipIndex.byEntity.get(entityId) ?? [];
  }

  private getRootItems(): KibiTreeItem[] {
    const entityIndex = this.buildEntityIndex();

    return Object.entries(ENTITY_TYPE_META).map(([typeKey, meta]) => {
      const children = this.entities
        .filter((e) => e.type === typeKey)
        .map((e) => this.entityToTreeItem(e, entityIndex));

      return {
        label: `${meta.name} (${children.length})`,
        iconPath: meta.icon,
        contextValue: `kibi-${typeKey}`,
        collapsibleState:
          children.length > 0
            ? vscode.TreeItemCollapsibleState.Collapsed
            : vscode.TreeItemCollapsibleState.None,
        children,
      };
    });
  }

  private entityToTreeItem(
    e: KbEntity,
    entityIndex: Map<string, KbEntity>,
  ): KibiTreeItem {
    const tagsClean = e.tags.replace(/^\[|\]$/g, "");

    const tooltipLines = [
      `ID: ${e.id}`,
      e.source ? `Source: ${e.source}` : "",
      e.status ? `Status: ${e.status}` : "",
      tagsClean ? `Tags: ${tagsClean}` : "",
    ].filter(Boolean);

    if (!e.localPath && e.source) {
      tooltipLines.push("(Source is a URL — cannot open directly)");
    }

    const description =
      e.type === "symbol" && e.localPath
        ? this.formatLocationDescription(e.localPath, e.sourceLine)
        : undefined;

    if (description) {
      tooltipLines.push(`Code: ${description}`);
      tooltipLines.push(
        "Click to open source code. Expand to browse linked entities.",
      );
    }

    // Build relationship children for this entity
    const relChildren = this.buildRelationshipChildren(e.id, entityIndex);

    return {
      label: `${e.id}: ${e.title}`,
      description,
      iconPath: ENTITY_TYPE_META[e.type]?.icon ?? "circle-outline",
      contextValue:
        e.type === "symbol" ? "kibi-symbol" : `kibi-entity-${e.type}`,
      collapsibleState:
        relChildren.length > 0
          ? vscode.TreeItemCollapsibleState.Collapsed
          : vscode.TreeItemCollapsibleState.None,
      tooltip: tooltipLines.join("\n"),
      localPath: e.localPath,
      sourceLine: e.sourceLine,
      children: relChildren,
    };
  }

  private buildRelationshipChildren(
    entityId: string,
    entityIndex: Map<string, KbEntity>,
  ): KibiTreeItem[] {
    const children: KibiTreeItem[] = [];

    for (const rel of this.relationshipsOf(entityId)) {
      const outgoing = rel.fromId === entityId;
      const otherId = outgoing ? rel.toId : rel.fromId;

      const other = entityIndex.get(otherId);
      const otherLabel = other ? `${otherId}: ${other.title}` : otherId;
      const relLabel = REL_LABELS[rel.relType] ?? rel.relType;

      const label = outgoing
        ? `→ ${relLabel}: ${otherLabel}`
        : `← ${relLabel}: ${otherLabel}`;

      children.push({
        label,
        iconPath: "arrow-right",
        contextValue: "kibi-relationship",
        collapsibleState: vscode.TreeItemCollapsibleState.None,
        tooltip: `${rel.fromId} -[${rel.relType}]-> ${rel.toId}`,
        localPath: other?.localPath,
        sourceLine: other?.sourceLine,
        targetId: otherId,
      });
    }

    return children;
  }

  private formatLocationDescription(filePath: string, line?: number): string {
    const relativePath = this.toWorkspaceRelativePath(filePath);
    return line ? `${relativePath}:${line}` : relativePath;
  }

  private toWorkspaceRelativePath(filePath: string): string {
    return path.relative(this.workspaceRoot, filePath).replace(/\\/g, "/");
  }

  getNavigationTargetForEntity(
    id: string,
  ): { localPath: string; line?: number | undefined } | undefined {
    const entity = this.entities.find((e) => e.id === id);
    if (entity?.localPath) {
      if (!fs.existsSync(entity.localPath)) {
        this.output?.appendLine(
          `getNavigationTargetForEntity: Entity ${id} has localPath ${entity.localPath} but file does not exist.`,
        );
        return undefined;
      }

      return {
        localPath: entity.localPath,
        line: entity.sourceLine,
      };
    }

    const symbolEntry = this.symbolIndex?.byId.get(id);
    if (symbolEntry?.sourceFile && fs.existsSync(symbolEntry.sourceFile)) {
      return {
        localPath: symbolEntry.sourceFile,
        line: symbolEntry.sourceLine,
      };
    }

    const documentationPath = this.getDocumentationPathForEntity(id);
    if (documentationPath) {
      return {
        localPath: documentationPath,
      };
    }

    return undefined;
  }

  getEntityCount(type: string): number {
    return this.entities.filter((entity) => entity.type === type).length;
  }

  getEntityById(id: string): KbEntity | undefined {
    return this.entities.find((entity) => entity.id === id);
  }

  getFallbackSymbolEntity(symbol: SymbolEntry): KbEntity {
    return {
      id: symbol.id,
      type: "symbol",
      title: symbol.title,
      status: "active",
      tags: "",
      source: symbol.sourceFile
        ? this.toWorkspaceRelativePath(symbol.sourceFile)
        : path.relative(
            this.workspaceRoot,
            resolveSymbolsManifestPaths(this.workspaceRoot).symbolsPath,
          ),
      localPath:
        symbol.sourceFile && fs.existsSync(symbol.sourceFile)
          ? symbol.sourceFile
          : undefined,
      sourceLine: symbol.sourceLine,
    };
  }

  /**
   * Find and return the local path for a given entity ID.
   * Used by the `kibi.openEntityById` command.
   *
   * Now checks if the local path actually exists before returning it.
   * Returns undefined if the path doesn't exist on the filesystem.
   */
  getLocalPathForEntity(id: string): string | undefined {
    return this.getNavigationTargetForEntity(id)?.localPath;
  }
}
