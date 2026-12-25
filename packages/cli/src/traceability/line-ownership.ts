/**
 * Which declarations of a file own each of its lines: the judgement every
 * staged check of a changed, added or removed line shares.
 *
 * A declaration made of several clauses (a Prolog predicate, an Elixir
 * function) carries their lines, so a line is owned by the declarations whose
 * clauses hold it, not by one whose clauses only stand around it. A line
 * between clauses is owned by whoever's span holds it. Either way a
 * declaration nested inside another owns its lines alone.
 */

export type LineRange = {
  readonly startLine: number;
  readonly endLine: number;
};

/** What one declaration covers. */
export type LineHolder = {
  /** Its lines: one span, or one for each part of a value and type pair. */
  readonly spans: readonly LineRange[];
  /** The lines of each clause, sorted and apart, when it has several. */
  readonly clauses?: readonly LineRange[];
};

export type LineOwnership = {
  /** Whether holder `index` owns a line from `from` through `to`. */
  owns(index: number, from: number, to: number): boolean;
  /** Whether lines removed just after line `after` were inside its lines. */
  ownsGapAfter(index: number, after: number): boolean;
};

// Positions are doubled: line n is 2n, and the point between n and n + 1,
// where removed lines stood, is 2n + 1.
type Positions = readonly [start: number, end: number];

function positions(range: LineRange): Positions {
  return [2 * range.startLine, 2 * range.endLine];
}

/** The range of sorted `ranges` that holds `at`. */
function rangeAt(
  ranges: readonly Positions[],
  at: number,
): Positions | undefined {
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const range = ranges[middle] as Positions;
    if (at < range[0]) high = middle - 1;
    else if (at > range[1]) low = middle + 1;
    else return range;
  }
  return undefined;
}

/**
 * The holders that keep a position: each whose range has no other holder's
 * range strictly inside it.
 */
function innermost(holding: [number, Positions][]): number[] {
  holding.sort(([, a], [, b]) => b[0] - a[0] || a[1] - b[1]);
  const kept: number[] = [];
  let smallestEnd = Number.POSITIVE_INFINITY;
  for (let first = 0; first < holding.length; ) {
    const [start, end] = (holding[first] as [number, Positions])[1];
    let next = first;
    while (holding[next]?.[1][0] === start && holding[next]?.[1][1] === end)
      next += 1;
    if (end < smallestEnd) {
      for (const [index] of holding.slice(first, next)) kept.push(index);
      smallestEnd = end;
    }
    first = next;
  }
  return kept;
}

/** The ownership of the lines of one file among its declarations. */
export function lineOwnership(holders: readonly LineHolder[]): LineOwnership {
  const spans = holders.map((holder) =>
    holder.spans.map(positions).sort((a, b) => a[0] - b[0]),
  );
  const clauses = holders.map((holder) => holder.clauses?.map(positions));
  const opening = new Map<number, number[]>();
  const closing = new Map<number, number[]>();
  const bounds = new Set<number>();
  const note = (map: Map<number, number[]>, at: number, index: number) => {
    const list = map.get(at);
    if (list === undefined) map.set(at, [index]);
    else list.push(index);
    bounds.add(at);
  };
  for (const [index, ranges] of spans.entries()) {
    for (const [start, end] of ranges) {
      note(opening, start, index);
      note(closing, end + 1, index);
    }
    for (const [start, end] of clauses[index] ?? []) {
      bounds.add(start);
      bounds.add(end + 1);
    }
  }
  // Between two bounds every position has the same owners.
  const owned: Positions[][] = holders.map(() => []);
  const open = new Set<number>();
  const sorted = [...bounds].sort((a, b) => a - b);
  for (const [place, at] of sorted.entries()) {
    for (const index of closing.get(at) ?? []) open.delete(index);
    for (const index of opening.get(at) ?? []) open.add(index);
    if (open.size === 0) continue;
    const inClauses: [number, Positions][] = [];
    const inSpans: [number, Positions][] = [];
    let held = false;
    let between = false;
    for (const index of open) {
      const span = rangeAt(spans[index] as Positions[], at) as Positions;
      inSpans.push([index, span]);
      const own = clauses[index];
      if (own === undefined) {
        inClauses.push([index, span]);
        continue;
      }
      const clause = rangeAt(own, at);
      if (clause === undefined) between = true;
      else {
        held = true;
        inClauses.push([index, clause]);
      }
    }
    // Only a position no clause holds is judged by the spans around it.
    const end = (sorted[place + 1] as number) - 1;
    for (const index of innermost(between && !held ? inSpans : inClauses))
      (owned[index] as Positions[]).push([at, end]);
  }
  return {
    owns(index, from, to) {
      return (owned[index] as Positions[]).some(
        ([start, end]) =>
          Math.max(Math.ceil(start / 2), from) <=
          Math.min(Math.floor(end / 2), to),
      );
    },
    ownsGapAfter(index, after) {
      return rangeAt(owned[index] as Positions[], 2 * after + 1) !== undefined;
    },
  };
}
