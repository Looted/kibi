/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

// The decision retriever (packages/agent-core/src/retrieval.ts) as a replay
// retriever, with and without the embedding ranking fused in.

import { existsSync } from "node:fs";
import path from "node:path";
import {
  type DecisionCard,
  type RetrievalIndex,
  buildRetrievalIndex,
  formatCardLine,
  retrieve,
} from "../../packages/agent-core/src/retrieval.js";
import type { Retriever } from "./baseline.js";
import type { ReplayCase } from "./cases.js";
import type { Store } from "./store.js";

/**
 * Approximate serialized kb_search summary payload for the returned cards so
 * replay `chars` tracks real payload size rather than card lines alone.
 */
function serializedPayloadChars(
  result: ReturnType<typeof retrieve>,
  decisionCount: number,
  fused: boolean,
): number {
  const governing = result.weak
    ? []
    : result.cards
        .filter((card) => card.type === "req")
        .map((card: DecisionCard) => ({
          id: card.id,
          title: card.title,
          ...(card.status && card.status !== "open"
            ? { status: card.status }
            : {}),
          ...(card.firm ? { firmness: "firm" } : {}),
          score: Math.round(card.score * 10_000) / 10_000,
          via: "matched",
          ...(card.statement
            ? { statement: card.statement.slice(0, 300) }
            : {}),
          why: { recorded: false },
        }));
  const quoted = new Set(
    governing.filter((req) => req.statement !== undefined).map((req) => req.id),
  );
  const results = result.cards.map((card: DecisionCard) =>
    quoted.has(card.id)
      ? {
          entity: { id: card.id, type: card.type, title: card.title },
          score: Math.round(card.score * 10_000) / 10_000,
          reasons: card.evidence,
        }
      : {
          entity: {
            id: card.id,
            type: card.type,
            title: card.title,
            status: card.status,
            ...(card.firm ? { firmness: "firm" } : {}),
          },
          score: Math.round(card.score * 10_000) / 10_000,
          reasons: card.evidence,
          line: formatCardLine(card),
          scope: card.scope,
          ...(card.folded.length > 0 ? { folded: card.folded } : {}),
        },
  );
  const truncated = result.cards.length < result.ranking.length;
  const payload = {
    results,
    count: result.ranking.length,
    returned: results.length,
    ...(truncated ? { truncated: true } : {}),
    queryAnalysis: {
      rankingMode: "intent-v1",
      unit: "decision",
      decisionCount,
      fused,
      ...(result.weak ? { weak: true } : {}),
      coverage: Math.round(result.coverage * 1000) / 1000,
      ...(result.uncoveredTerms.length > 0
        ? { uncoveredTerms: result.uncoveredTerms }
        : {}),
      ...(result.otherScopes.count > 0
        ? { otherScopes: result.otherScopes }
        : {}),
    },
    ...(governing.length > 0
      ? {
          answer: {
            version: "kibi.search-answer.v1",
            governing,
            scope: {
              branch: "main",
              snapshotId: "generation-1:1",
              syncedAt: "2026-01-01T00:00:00.000Z",
              syncState: "fresh",
            },
          },
        }
      : {}),
  };
  return JSON.stringify(payload).length;
}

type Encoder = { encode(text: string): Float32Array };

let encoder: Encoder | undefined;
async function loadEncoder(): Promise<Encoder> {
  if (!encoder) {
    const { loadStaticModel } = await import(
      "../../packages/plugin-search-hints/src/model.js"
    );
    encoder = loadStaticModel();
  }
  return encoder;
}

export type CardsOptions = Readonly<{
  /** The workspace whose files decide scope; every file exists when unset. */
  workspace?: string;
  vectors: boolean;
  /** Turn scope off (every decision unscoped), for the ablation rows. */
  noScope?: boolean;
}>;

function caseText(replayCase: ReplayCase): string {
  return replayCase.query ?? "";
}

export function cardsRetriever(name: string, options: CardsOptions): Retriever {
  return {
    name,
    async prepare(store: Store) {
      const workspace = options.workspace;
      const fileExists = workspace
        ? (file: string) => existsSync(path.join(workspace, file))
        : undefined;
      const built = buildRetrievalIndex(store.entities, store.edges, {
        ...(fileExists ? { fileExists } : {}),
      });
      const index: RetrievalIndex = options.noScope
        ? {
            ...built,
            cards: built.cards.map((card) => ({
              ...card,
              scope: "unscoped" as const,
            })),
          }
        : built;
      let rankByVector: ((text: string) => number[]) | undefined;
      if (options.vectors) {
        const model = await loadEncoder();
        const vectors = index.cards.map((card) =>
          model.encode(`${card.title}\n${card.statement}`),
        );
        rankByVector = (text: string) => {
          const query = model.encode(text);
          return vectors.map((vector) => {
            let sum = 0;
            for (let i = 0; i < vector.length; i += 1)
              sum += (vector[i] as number) * (query[i] as number);
            return sum;
          });
        };
      }
      return async (replayCase: ReplayCase) => {
        const text = caseText(replayCase);
        const vectorText =
          text ||
          replayCase.edits.map((edit) => `${edit.old}\n${edit.new}`).join("\n");
        const result = retrieve(index, {
          text,
          ...(replayCase.request ? { request: replayCase.request } : {}),
          paths: replayCase.context,
          edits: replayCase.edits,
          limit: 5,
          ...(rankByVector && vectorText.trim()
            ? { vectorScores: rankByVector(vectorText) }
            : {}),
        });
        return {
          rows: result.ranking,
          chars: serializedPayloadChars(
            result,
            index.cards.length,
            Boolean(rankByVector && vectorText.trim()),
          ),
        };
      };
    },
  };
}
