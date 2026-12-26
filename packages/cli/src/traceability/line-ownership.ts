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
  /** The lines holder `index` owns. */
  linesOf(index: number): number[];
};

// Positions are doubled: line n is 2n, and the point between n and n + 1,
// where removed lines stood, is 2n + 1.
type Positions = readonly [start: number, end: number];

function positions(range: LineRange): Positions {
  return [2 * range.startLine, 2 * range.endLine];
}

/** The first of sorted, disjoint `ranges` that ends at or after `at`. */
function firstEndingFrom(ranges: readonly Positions[], at: number): number {
  let low = 0;
  let high = ranges.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((ranges[middle] as Positions)[1] < at) low = middle + 1;
    else high = middle;
  }
  return low;
}

function holds(ranges: readonly Positions[], at: number): boolean {
  const found = ranges[firstEndingFrom(ranges, at)];
  return found !== undefined && found[0] <= at;
}

/** The parts of sorted, disjoint `ranges` inside `from`..`to`. */
function within(
  ranges: readonly Positions[],
  from: number,
  to: number,
): Positions[] {
  const parts: Positions[] = [];
  for (let at = firstEndingFrom(ranges, from); at < ranges.length; at += 1) {
    const [start, end] = ranges[at] as Positions;
    if (start > to) break;
    parts.push([Math.max(start, from), Math.min(end, to)]);
  }
  return parts;
}

/** `ranges` sorted, with those that overlap or touch joined. */
function union(ranges: readonly Positions[]): Positions[] {
  const joined: [number, number][] = [];
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = joined.at(-1);
    if (last !== undefined && start <= last[1] + 1)
      last[1] = Math.max(last[1], end);
    else joined.push([start, end]);
  }
  return joined;
}

/** The whole lines inside sorted `ranges` of positions, touching ones joined. */
function wholeLines(ranges: readonly Positions[]): Positions[] {
  return union(
    ranges
      .map(([start, end]): Positions => [Math.ceil(start / 2), end >> 1])
      .filter(([start, end]) => start <= end),
  );
}

/** `ranges` less `taken`, both sorted and disjoint. */
function without(
  ranges: readonly Positions[],
  taken: readonly Positions[],
): Positions[] {
  const left: Positions[] = [];
  for (const [start, end] of ranges) {
    let from = start;
    for (const [first, last] of within(taken, start, end)) {
      if (first > from) left.push([from, first - 1]);
      from = last + 1;
    }
    if (from <= end) left.push([from, end]);
  }
  return left;
}

/**
 * For each of `ranges`, the parts that no other of them strictly inside it
 * holds: a position there belongs to it, and one outside them to a range
 * nested in it. Ranges are taken by falling start, then rising end, so those
 * taken before and ending by its end are the ones inside; a segment tree over
 * their bounds keeps the lowest end covering each stretch.
 */
function innermost(ranges: readonly Positions[]): Map<string, Positions[]> {
  const bounds = [
    ...new Set(ranges.flatMap(([start, end]) => [start, end + 1])),
  ].sort((a, b) => a - b);
  const places = new Map(bounds.map((bound, place) => [bound, place]));
  const lowest: number[] = [];
  const highest: number[] = [];
  const pending: number[] = [];
  const cover = (node: number, end: number) => {
    lowest[node] = Math.min(lowest[node] ?? Number.POSITIVE_INFINITY, end);
    highest[node] = Math.min(highest[node] ?? Number.POSITIVE_INFINITY, end);
    pending[node] = Math.min(pending[node] ?? Number.POSITIVE_INFINITY, end);
  };
  const open = Number.POSITIVE_INFINITY;
  const visit = (
    node: number,
    left: number,
    right: number,
    from: number,
    to: number,
    end: number,
    free: Positions[],
  ) => {
    if (to < left || right < from) return;
    const inside = from <= left && right <= to;
    // Every stretch below is covered by a range inside this one.
    if (inside && (highest[node] ?? open) <= end) return;
    if (inside && (lowest[node] ?? open) > end) {
      const start = bounds[left] as number;
      const stop = (bounds[right + 1] as number) - 1;
      const last = free.at(-1);
      if (last !== undefined && last[1] + 1 === start)
        free[free.length - 1] = [last[0], stop];
      else free.push([start, stop]);
      cover(node, end);
      return;
    }
    const below = pending[node];
    if (below !== undefined) {
      cover(2 * node, below);
      cover(2 * node + 1, below);
      delete pending[node];
    }
    const middle = (left + right) >> 1;
    visit(2 * node, left, middle, from, to, end, free);
    visit(2 * node + 1, middle + 1, right, from, to, end, free);
    lowest[node] = Math.min(
      lowest[2 * node] ?? open,
      lowest[2 * node + 1] ?? open,
    );
    highest[node] = Math.max(
      highest[2 * node] ?? open,
      highest[2 * node + 1] ?? open,
    );
  };
  const found = new Map<string, Positions[]>();
  for (const [start, end] of [...ranges].sort(
    (a, b) => b[0] - a[0] || a[1] - b[1],
  )) {
    const key = `${start}:${end}`;
    if (found.has(key)) continue;
    const free: Positions[] = [];
    visit(
      1,
      0,
      bounds.length - 2,
      places.get(start) as number,
      (places.get(end + 1) as number) - 1,
      end,
      free,
    );
    found.set(key, free);
  }
  return found;
}

/** The free parts of one holder's `ranges`, sorted. */
function freeParts(
  ranges: readonly Positions[],
  found: ReadonlyMap<string, Positions[]>,
): Positions[] {
  return union(
    ranges.flatMap(
      ([start, end]) => found.get(`${start}:${end}`) as Positions[],
    ),
  );
}

/** The ownership of the lines of one file among its declarations. */
export function lineOwnership(holders: readonly LineHolder[]): LineOwnership {
  const spans = holders.map((holder) => holder.spans.map(positions));
  const clauses = holders.map((holder) => holder.clauses?.map(positions));
  // A position in a clause is judged by the clauses and lone spans around it;
  // one that a declaration's span holds between its clauses, by the spans.
  const held = union(clauses.flatMap((own) => own ?? []));
  const between = without(
    union(spans.filter((_, index) => clauses[index]).flat()),
    held,
  );
  const betweenLines = wholeLines(between);
  const judged = spans.map((own, index) => clauses[index] ?? own);
  const inClauses = innermost(judged.flat());
  const inSpans = innermost(spans.flat());
  // What each holder owns outside `between`, and inside it: kept apart, so
  // that interleaved clauses cost no more than the lines they are on.
  const own = judged.map((ranges) => freeParts(ranges, inClauses));
  const loose = spans.map((ranges) => freeParts(ranges, inSpans));
  const ownLines = own.map(wholeLines);
  const looseLines = loose.map(wholeLines);
  const rangesOf = (list: readonly Positions[][], index: number) =>
    list[index] as Positions[];
  return {
    owns(index, from, to) {
      return (
        within(rangesOf(ownLines, index), from, to).some(([start, end]) => {
          const taken = betweenLines[firstEndingFrom(betweenLines, start)];
          return taken === undefined || taken[0] > start || taken[1] < end;
        }) ||
        within(rangesOf(looseLines, index), from, to).some(([start, end]) => {
          const taken = betweenLines[firstEndingFrom(betweenLines, start)];
          return taken !== undefined && taken[0] <= end;
        })
      );
    },
    ownsGapAfter(index, after) {
      const at = 2 * after + 1;
      return holds(rangesOf(holds(between, at) ? loose : own, index), at);
    },
    linesOf(index) {
      const parts = union([
        ...without(rangesOf(ownLines, index), betweenLines),
        ...rangesOf(looseLines, index).flatMap(([start, end]) =>
          within(betweenLines, start, end),
        ),
      ]);
      const lines: number[] = [];
      for (const [start, end] of parts)
        for (let line = start; line <= end; line += 1) lines.push(line);
      return lines;
    },
  };
}
