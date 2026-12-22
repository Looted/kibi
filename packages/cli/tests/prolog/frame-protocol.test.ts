import { describe, expect, test } from "bun:test";
import {
  FrameProtocolError,
  FrameReader,
  type ResponseFrame,
  bindingsOf,
  encodeQueryFrame,
} from "../../src/prolog/frame-protocol.js";

function frame(
  id: number,
  status: "T" | "F",
  segments: readonly string[],
): Buffer {
  return Buffer.from(
    `R ${id} ${status} ${segments.length}\n${segments
      .map((segment) => `${Buffer.byteLength(segment)}\n${segment}`)
      .join("")}`,
  );
}

describe("encodeQueryFrame", () => {
  test("counts the goal in bytes, not characters", () => {
    expect(encodeQueryFrame(2, 7, "X = 'é😀'").toString("utf8")).toBe(
      "Q 2 7 12\nX = 'é😀'",
    );
    // A carriage return is one byte of the goal like any other.
    expect(encodeQueryFrame(0, 4, "a,\r\nb").toString("utf8")).toBe(
      "Q 0 4 5\na,\r\nb",
    );
    expect(encodeQueryFrame(0, 1, "").toString("utf8")).toBe("Q 0 1 0\n");
  });
});

describe("FrameReader", () => {
  test("keeps carriage returns in segments and in the header's neighbourhood", () => {
    const segments = ["warn\r\nline two\r\n", "X", "'a\r\nb\r'"];
    const whole = frame(5, "T", segments);
    const expected: ResponseFrame[] = [{ id: 5, status: "T", segments }];
    expect(new FrameReader(1000).push(whole)).toStrictEqual(expected);
    // Cut between the CR and the LF of every segment, and after each byte.
    const reader = new FrameReader(1000);
    const frames = [];
    for (const byte of whole) frames.push(...reader.push(Buffer.from([byte])));
    expect(frames).toStrictEqual(expected);
    // A segment of nothing but CR and LF bytes keeps its exact length.
    expect(
      new FrameReader(1000).push(frame(6, "F", ["\r\n\r\n", "\r"])),
    ).toStrictEqual([{ id: 6, status: "F", segments: ["\r\n\r\n", "\r"] }]);
  });

  test("reads whole frames, several per chunk", () => {
    const reader = new FrameReader(1000);
    const frames = reader.push(
      Buffer.concat([
        frame(0, "T", [""]),
        frame(3, "F", ["ERROR: x\n"]),
        frame(4, "T", ["", "X", "é😀"]),
      ]),
    );
    expect(frames).toStrictEqual([
      { id: 0, status: "T", segments: [""] },
      { id: 3, status: "F", segments: ["ERROR: x\n"] },
      { id: 4, status: "T", segments: ["", "X", "é😀"] },
    ]);
    expect(reader.overflowed).toBe(false);
  });

  test("reads a frame split at every byte", () => {
    const whole = frame(9, "T", ["d", "Name", "va\nlue é"]);
    const reader = new FrameReader(1000);
    const frames = [];
    for (const byte of whole) frames.push(...reader.push(Buffer.from([byte])));
    expect(frames).toStrictEqual([
      { id: 9, status: "T", segments: ["d", "Name", "va\nlue é"] },
    ]);
  });

  test("keeps a multi-byte character split across chunks whole", () => {
    const whole = frame(1, "T", ["😀"]);
    const cut = whole.indexOf(0xf0) + 2;
    const reader = new FrameReader(1000);
    expect(reader.push(whole.subarray(0, cut))).toStrictEqual([]);
    expect(reader.push(whole.subarray(cut))).toStrictEqual([
      { id: 1, status: "T", segments: ["😀"] },
    ]);
  });

  test("reads empty segments and frames without segments", () => {
    const reader = new FrameReader(1000);
    expect(
      reader.push(
        Buffer.concat([frame(1, "T", ["", ""]), Buffer.from("R 2 F 0\n")]),
      ),
    ).toStrictEqual([
      { id: 1, status: "T", segments: ["", ""] },
      { id: 2, status: "F", segments: [] },
    ]);
  });

  test("ignores output before the first frame", () => {
    const reader = new FrameReader(1000);
    expect(reader.push(Buffer.from("banner\n"))).toStrictEqual([]);
    expect(reader.push(Buffer.from("x".repeat(200)))).toStrictEqual([]);
    expect(reader.push(Buffer.from(`${"y".repeat(100)}\n`))).toStrictEqual([]);
    expect(reader.push(frame(0, "T", [""]))).toHaveLength(1);
  });

  test("refuses output that is no frame once frames began", () => {
    const reader = new FrameReader(1000);
    reader.push(frame(0, "T", [""]));
    expect(() => reader.push(Buffer.from("stray\n"))).toThrow(
      new FrameProtocolError('unexpected output "stray"'),
    );
    const long = new FrameReader(1000);
    long.push(frame(0, "T", [""]));
    expect(() => long.push(Buffer.from("x".repeat(100)))).toThrow(
      "a header line is too long",
    );
    const bad = new FrameReader(1000);
    bad.push(frame(0, "T", [""]));
    expect(() => bad.push(Buffer.from("R 1 T 1\nabc\n"))).toThrow(
      'bad segment length "abc"',
    );
  });

  test("flags a frame that passes the bound, and then stops reading", () => {
    // Header "R 1 T 1\n" is 8 bytes, the length line 2 more.
    const within = new FrameReader(8 + 2 + 5);
    expect(within.push(frame(1, "T", ["12345"]))).toHaveLength(1);
    expect(within.overflowed).toBe(false);

    const byLength = new FrameReader(8 + 2 + 4);
    expect(byLength.push(frame(1, "T", ["12345"]))).toStrictEqual([]);
    expect(byLength.overflowed).toBe(true);
    expect(byLength.push(frame(2, "T", ["a"]))).toStrictEqual([]);

    // The bound is per frame: the bytes of earlier frames do not count.
    const perFrame = new FrameReader(8 + 2 + 5);
    expect(perFrame.push(frame(1, "T", ["12345"]))).toHaveLength(1);
    expect(perFrame.push(frame(2, "T", ["12345"]))).toHaveLength(1);

    // Bytes that arrive past the bound before the length is checked.
    const byBytes = new FrameReader(12);
    byBytes.push(Buffer.from("R 1 T 1\n"));
    expect(byBytes.overflowed).toBe(false);
    byBytes.push(Buffer.from("3\nabcdefg"));
    expect(byBytes.overflowed).toBe(true);
  });

  test("counts full line bytes when a header or length line is split across chunks", () => {
    // Header "R 1 T 1\n" is 8 bytes, length "3\n" is 2 bytes, body "abc" is 3 bytes (total 13).
    const splitHeader = new FrameReader(12);
    expect(splitHeader.push(Buffer.from("R 1 "))).toStrictEqual([]);
    expect(splitHeader.push(Buffer.from("T 1\n"))).toStrictEqual([]);
    expect(splitHeader.overflowed).toBe(false);
    expect(splitHeader.push(Buffer.from("3\nabc"))).toStrictEqual([]);
    expect(splitHeader.overflowed).toBe(true);

    // Split length line: "R 1 T 1\n" (8) + "1" + "0\n" (3) + 10 body bytes = 21 > 19.
    const splitLength = new FrameReader(19);
    expect(splitLength.push(Buffer.from("R 1 T 1\n"))).toStrictEqual([]);
    expect(splitLength.push(Buffer.from("1"))).toStrictEqual([]);
    expect(splitLength.push(Buffer.from("0\n0123456789"))).toStrictEqual([]);
    expect(splitLength.overflowed).toBe(true);
  });

  test("does not emit an overflowed 0-segment frame", () => {
    // "R 1 F 0\n" is 8 bytes, exceeding a 7-byte bound.
    const single = new FrameReader(7);
    expect(single.push(Buffer.from("R 1 F 0\n"))).toStrictEqual([]);
    expect(single.overflowed).toBe(true);

    const split = new FrameReader(7);
    expect(split.push(Buffer.from("R 1 "))).toStrictEqual([]);
    expect(split.push(Buffer.from("F 0\n"))).toStrictEqual([]);
    expect(split.overflowed).toBe(true);
  });

  test("does not overflow on long banner noise before the first frame", () => {
    const reader = new FrameReader(16);
    expect(
      reader.push(Buffer.from("SWI-Prolog startup banner noise line\n")),
    ).toStrictEqual([]);
    expect(reader.overflowed).toBe(false);
    expect(reader.push(frame(0, "T", [""]))).toStrictEqual([
      { id: 0, status: "T", segments: [""] },
    ]);
    expect(reader.overflowed).toBe(false);
  });
});

describe("bindingsOf", () => {
  test("pairs the name and value segments after the diagnostics", () => {
    expect(bindingsOf(["diag", "X", "1", "Y", "'a b'"])).toStrictEqual({
      X: "1",
      Y: "'a b'",
    });
    expect(bindingsOf([""])).toStrictEqual({});
    expect(bindingsOf(["", "Dangling"])).toStrictEqual({});
  });
});
