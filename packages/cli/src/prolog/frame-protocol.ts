/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * The framed protocol between `PrologProcess` and the Prolog query server
 * (`packages/core/src/query_server.pl`), carried over the child's stdin and
 * stdout so it works the same on Linux, macOS and Windows. Every length counts
 * bytes and both ends use binary streams, so a carriage return is never
 * rewritten or mistaken for a line end.
 *
 *   request   `Q <connection> <id> <bytes>\n` + the goal text (`<bytes>`
 *             bytes of UTF-8)
 *   response  `R <id> <status> <segments>\n`, then per segment
 *             `<bytes>\n` + that many bytes of UTF-8 text
 *
 * `<connection>` names the Prolog thread that runs the goal. A response
 * has status `T` (the goal succeeded) or `F` (it failed or raised); its first
 * segment is what the goal wrote to stderr, and a success adds one name and
 * one value segment per bound variable. Id 0 is the server's ready frame.
 */

/** The server module file, beside kb.pl in the core package. */
export const QUERY_SERVER_FILE = "query_server.pl";

/** Goal that starts the server on the child's standard streams. */
export const QUERY_SERVER_GOAL = "kibi_query_server:kibi_serve";

/** A line of a frame header is never longer than this. */
const MAX_HEADER_LINE_BYTES = 64;

export type ResponseFrame = {
  readonly id: number;
  readonly status: "T" | "F";
  readonly segments: readonly string[];
};

/** Raised when the child writes something that is not a frame. */
export class FrameProtocolError extends Error {
  constructor(message: string) {
    super(`Prolog frame protocol violation: ${message}`);
    this.name = "FrameProtocolError";
  }
}

/** One request frame: the goal runs on the Prolog thread of `connection`. */
export function encodeQueryFrame(
  connection: number,
  id: number,
  goal: string,
  kind: "Q" | "C" = "Q",
): Buffer {
  return Buffer.from(
    `${kind} ${connection} ${id} ${Buffer.byteLength(goal, "utf8")}\n${goal}`,
    "utf8",
  );
}

/**
 * One typed JSON-RPC request frame (`J <connection> <id> <bytes>\n<json>`).
 * Dispatched strictly against `kibi_rpc_server:registered_rpc_method/1`;
 * arbitrary Prolog goals are never evaluated on `J` frames.
 */
export function encodeJsonRpcFrame(
  connection: number,
  id: number,
  method: string,
  params: Readonly<Record<string, unknown>>,
): Buffer {
  const payload = JSON.stringify({ method, params });
  return Buffer.from(
    `J ${connection} ${id} ${Buffer.byteLength(payload, "utf8")}\n${payload}`,
    "utf8",
  );
}

/**
 * Extract and parse the JSON payload segment from a `J` response frame.
 * Returns `null` when the frame does not carry a `json` segment pair.
 */
export function decodeJsonRpcSegment(segments: readonly string[]): unknown {
  if (segments.length < 3 || segments[1] !== "json") {
    return null;
  }
  return JSON.parse(segments[2] as string) as unknown;
}

type ReaderState =
  | { kind: "header" }
  | { kind: "length"; frame: PartialFrame }
  | { kind: "body"; frame: PartialFrame; chunks: Buffer[]; remaining: number };

type PartialFrame = {
  readonly id: number;
  readonly status: "T" | "F";
  readonly count: number;
  readonly segments: string[];
};

/**
 * Incremental parser of the server's response stream. `push` takes the next
 * chunk the child wrote to stdout and returns every frame it completed.
 * `overflowed` turns true once a single frame (header lines and segments
 * together) passes `maxFrameBytes`; the reader then ignores further input.
 */
export class FrameReader {
  overflowed = false;
  private state: ReaderState = { kind: "header" };
  private line: Buffer[] = [];
  private lineBytes = 0;
  private frameBytes = 0;
  private seenFrame = false;

  constructor(private readonly maxFrameBytes: number) {}

  push(chunk: Buffer): ResponseFrame[] {
    const frames: ResponseFrame[] = [];
    let rest = chunk;
    while (rest.byteLength > 0 && !this.overflowed) {
      const state = this.state;
      if (state.kind === "body") {
        const take = Math.min(state.remaining, rest.byteLength);
        state.chunks.push(rest.subarray(0, take));
        state.remaining -= take;
        this.countBytes(take);
        rest = rest.subarray(take);
        if (this.overflowed) break;
        if (state.remaining === 0) {
          this.finishSegment(state, frames);
        }
        continue;
      }
      const newline = rest.indexOf(0x0a);
      if (newline < 0) {
        this.appendLine(rest);
        break;
      }
      this.appendLine(rest.subarray(0, newline));
      const lineLength = this.lineBytes + 1;
      rest = rest.subarray(newline + 1);
      this.finishLine(lineLength, frames);
    }
    return frames;
  }

  private countBytes(bytes: number): void {
    this.frameBytes += bytes;
    if (this.frameBytes > this.maxFrameBytes) this.overflowed = true;
  }

  private appendLine(part: Buffer): void {
    this.lineBytes += part.byteLength;
    if (this.lineBytes > MAX_HEADER_LINE_BYTES) {
      // Output before the first frame is the child's own noise; its long
      // lines are dropped, not kept. Afterwards a long line is no header.
      if (this.seenFrame) {
        throw new FrameProtocolError("a header line is too long");
      }
      this.line = [];
      this.lineBytes = 0;
      return;
    }
    this.line.push(part);
  }

  private takeLine(): string {
    const text = Buffer.concat(this.line).toString("utf8");
    this.line = [];
    this.lineBytes = 0;
    return text;
  }

  private finishLine(lineLength: number, frames: ResponseFrame[]): void {
    const text = this.takeLine();
    const state = this.state;
    if (state.kind === "header") {
      const match = /^R (\d+) ([TF]) (\d+)$/.exec(text);
      if (match === null) {
        // Output before the first frame is the child's own noise.
        if (this.seenFrame) {
          throw new FrameProtocolError(`unexpected output "${text}"`);
        }
        this.frameBytes = 0;
        return;
      }
      this.seenFrame = true;
      this.countBytes(lineLength);
      if (this.overflowed) return;
      const frame: PartialFrame = {
        id: Number(match[1]),
        status: match[2] as "T" | "F",
        count: Number(match[3]),
        segments: [],
      };
      this.nextSegment(frame, frames);
      return;
    }
    // A length line.
    this.countBytes(lineLength);
    if (this.overflowed) return;
    const bytes = /^\d+$/.test(text) ? Number(text) : Number.NaN;
    if (Number.isNaN(bytes)) {
      throw new FrameProtocolError(`bad segment length "${text}"`);
    }
    const lengthState = state as Extract<ReaderState, { kind: "length" }>;
    if (this.frameBytes + bytes > this.maxFrameBytes) {
      this.overflowed = true;
      return;
    }
    this.state = {
      kind: "body",
      frame: lengthState.frame,
      chunks: [],
      remaining: bytes,
    };
    if (bytes === 0) this.finishSegment(this.state, frames);
  }

  private finishSegment(
    state: Extract<ReaderState, { kind: "body" }>,
    frames: ResponseFrame[],
  ): void {
    state.frame.segments.push(Buffer.concat(state.chunks).toString("utf8"));
    this.nextSegment(state.frame, frames);
  }

  private nextSegment(frame: PartialFrame, frames: ResponseFrame[]): void {
    if (frame.segments.length < frame.count) {
      this.state = { kind: "length", frame };
      return;
    }
    this.state = { kind: "header" };
    this.frameBytes = 0;
    frames.push({
      id: frame.id,
      status: frame.status,
      segments: frame.segments,
    });
  }
}

/**
 * Read the name and value segments of a successful answer as bindings.
 * `segments[0]` is the diagnostics text and carries no binding.
 */
export function bindingsOf(
  segments: readonly string[],
): Record<string, string> {
  const bindings: Record<string, string> = {};
  for (let index = 1; index + 1 < segments.length; index += 2) {
    bindings[segments[index] as string] = segments[index + 1] as string;
  }
  return bindings;
}
