import { describe, expect, test } from "bun:test";
import { strictSuggestion } from "../../../src/operations/semantic-advisor/shared.js";
import {
  DATA_SIZE_TOKEN,
  INT_PATTERN,
  NEGATED_SUBJECT,
  detectCountStrictSuggestion,
  namesDataSize,
  numberToken,
  whenParsedNumber,
} from "../../../src/operations/semantic-advisor/strict-count-rules.js";

const payload = { id: "REQ-a", properties: { title: "Count", text_ref: "x" } };

const claimOf = (statement: string) => {
  const suggestion = detectCountStrictSuggestion(payload, statement);
  return suggestion && "claim" in suggestion
    ? { evidence: suggestion.evidence, ...suggestion.claim }
    : suggestion;
};

describe("numberToken", () => {
  test.each([
    ["0", 0],
    ["42", 42],
    ["007", 7],
    ["zero", 0],
    ["one", 1],
    ["two", 2],
    ["three", 3],
    ["four", 4],
    ["five", 5],
    ["six", 6],
    ["seven", 7],
    ["eight", 8],
    ["nine", 9],
    ["ten", 10],
    ["TEN", 10],
    ["eleven", null],
    ["4a", null],
    ["a4", null],
    ["", null],
  ])("%p -> %p", (value, expected) => {
    expect(numberToken(value)).toBe(expected);
  });
});

describe("whenParsedNumber", () => {
  test("maps a number and passes null through", () => {
    expect(whenParsedNumber(3, (value) => value * 2)).toBe(6);
    expect(whenParsedNumber(0, (value) => `n${value}`)).toBe("n0");
    expect(whenParsedNumber(null, () => "never")).toBeNull();
  });
});

describe("detectCountStrictSuggestion", () => {
  test("builds the whole strict suggestion for a bounded count", () => {
    expect(
      detectCountStrictSuggestion(
        payload,
        "Each user has at most 3 active sessions.",
      ),
    ).toStrictEqual(
      strictSuggestion(
        payload,
        "at most 3",
        {
          subject_key: "user.session",
          property_key: "active_count",
          operator: "lte",
          value_type: "int",
          value_int: 3,
        },
        "Bounded cardinality is a strict numeric property and should be modeled explicitly.",
        0.9,
      ),
    );
  });

  test("builds the whole strict suggestion for a cap", () => {
    expect(
      detectCountStrictSuggestion(payload, "Retries cap at 3"),
    ).toStrictEqual(
      strictSuggestion(
        payload,
        "cap at 3",
        {
          subject_key: "retry",
          property_key: "count",
          operator: "lte",
          value_type: "int",
          value_int: 3,
        },
        "Cap-at prose is an upper-bound strict property and should be modeled explicitly.",
        0.9,
      ),
    );
  });

  test.each([
    [
      "A user may hold at least two sessions",
      {
        evidence: "at least two",
        subject_key: "user.session",
        property_key: "count",
        operator: "gte",
        value_type: "int",
        value_int: 2,
      },
    ],
    [
      "Teams have AT  LEAST 5 seats.",
      {
        evidence: "AT  LEAST 5",
        subject_key: "seats",
        property_key: "count",
        operator: "gte",
        value_type: "int",
        value_int: 5,
      },
    ],
    [
      "Orders have exactly ten line_items",
      {
        evidence: "exactly ten",
        subject_key: "line.items",
        property_key: "count",
        operator: "eq",
        value_type: "int",
        value_int: 10,
      },
    ],
    [
      "Orders have EXACTLY 1 owner",
      {
        evidence: "EXACTLY 1",
        subject_key: "owner",
        property_key: "count",
        operator: "eq",
        value_type: "int",
        value_int: 1,
      },
    ],
    [
      "Uploads allow no more than 4 files",
      {
        evidence: "no more than 4",
        subject_key: "files",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 4,
      },
    ],
    [
      "Uploads allow up to 4 user-files.",
      {
        evidence: "up to 4",
        subject_key: "user.files",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 4,
      },
    ],
    [
      "The API has at least 30 routes under /api/orgs",
      {
        evidence: "at least 30",
        subject_key: "route.api.org",
        property_key: "count",
        operator: "gte",
        value_type: "int",
        value_int: 30,
      },
    ],
    [
      "The API has at most 2 routes in `/admin`.",
      {
        evidence: "at most 2",
        subject_key: "route.admin",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 2,
      },
    ],
    [
      "The API has at most 2 routes below /x/y",
      {
        evidence: "at most 2",
        subject_key: "route.x.y",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 2,
      },
    ],
    [
      "A browser keeps at most 2 user sessions",
      {
        evidence: "at most 2",
        subject_key: "user.session",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 2,
      },
    ],
    [
      "The API has at most 2 routes under api",
      {
        evidence: "at most 2",
        subject_key: "routes.under.api",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 2,
      },
    ],
    [
      "Retries cap at 3",
      {
        evidence: "cap at 3",
        subject_key: "retry",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 3,
      },
    ],
    [
      "Upload size caps at five.",
      {
        evidence: "cap at five",
        subject_key: "upload.size",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 5,
      },
    ],
    [
      "The queue capped at retry depth 9",
      {
        evidence: "cap at 9",
        subject_key: "the.queue",
        property_key: "retry_depth_cap",
        operator: "lte",
        value_type: "int",
        value_int: 9,
      },
    ],
    [
      "The queue CAPPED  AT  9",
      {
        evidence: "cap at 9",
        subject_key: "the.queue",
        property_key: "count",
        operator: "lte",
        value_type: "int",
        value_int: 9,
      },
    ],
  ])("%p", (statement, expected) => {
    expect(claimOf(statement) as unknown).toStrictEqual(expected);
  });

  test.each([
    "Plain prose",
    "at most eleven sessions",
    "at most 3 sessions please now!",
    "at most3 sessions",
    "at most 3sessions",
    "almost at most 3 9sessions",
    "Retries capat 3",
    "Retries cap at eleven",
    "Retries cap at 3 now",
    " cap at 3",
    "Retries cap at 3x",
  ])("%p is not a count", (statement) => {
    expect(detectCountStrictSuggestion(payload, statement)).toBeNull();
  });
});

describe("comma-grouped integers", () => {
  const whole = new RegExp(`^${INT_PATTERN}$`);

  test.each([
    ["1,200", 1200],
    ["12,000,000", 12000000],
    ["999", 999],
    ["1200", 1200],
  ])("reads %s", (value, expected) => {
    expect(whole.test(value)).toBe(true);
    expect(numberToken(value)).toBe(expected);
  });

  test.each(["1,20", "1,2000", "1234,000", ",200", "1.200"])(
    "reads no number from %s",
    (value) => {
      expect(whole.test(value)).toBe(false);
      expect(numberToken(value)).toBeNull();
    },
  );

  test("reads no number too large to hold exactly", () => {
    expect(numberToken("9007199254740993")).toBeNull();
  });

  test("counts a grouped number", () => {
    expect(claimOf("The queue must hold at most 1,200 jobs")).toMatchObject({
      property_key: "count",
      value_int: 1200,
    });
  });
});

describe("a negated subject", () => {
  test.each([
    "No queue",
    "NO queue",
    "None of the queues",
    "Neither queue",
    "Nothing",
    "Nobody",
    "Not every queue",
    "Not all queues",
    "no, queue",
  ])("negates: %s", (subject) => {
    const statement = `${subject} shall hold at most 5 jobs`;
    expect(NEGATED_SUBJECT.test(statement)).toBe(true);
    expect(detectCountStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "No more than 5 jobs",
    "No fewer than 5 jobs",
    "No less than 5 jobs",
    "Not more than 5 jobs",
    "Not fewer than 5 jobs",
    "Not less than 5 jobs",
    "No-op queues",
    "Not-found pages",
    "Nodes",
    "Notes",
    "Nonetheless",
    "Neithers",
    "Nothingness",
    "Nobodys",
    "A queue with no",
    "A queue, not",
    "A none",
    "A neither",
    "A nothing",
    "A nobody",
  ])("does not negate: %s", (subject) => {
    expect(NEGATED_SUBJECT.test(subject)).toBe(false);
  });
});

describe("a data size is not a thing to count", () => {
  const prefixes = [
    "",
    "kilo",
    "mega",
    "giga",
    "tera",
    "peta",
    "kibi",
    "mebi",
    "gibi",
    "tebi",
  ];

  test.each([
    ...[
      "b",
      "B",
      "bs",
      "kb",
      "KB",
      "Mb",
      "GB",
      "tb",
      "pb",
      "eb",
      "ib",
      "KiB",
      "MiB",
      "GiB",
      "TiBs",
    ],
    ...prefixes.flatMap((prefix) =>
      ["byte", "bytes", "bit", "bits"].map((unit) => `${prefix}${unit}`),
    ),
  ])("%s", (word) => {
    expect(DATA_SIZE_TOKEN.test(word)).toBe(true);
    expect(namesDataSize(`${word} of memory`)).toBe(true);
    expect(
      detectCountStrictSuggestion(
        payload,
        `The queue must hold at most 5 ${word}`,
      ),
    ).toBeNull();
  });

  test.each([
    "jobs",
    "abyte",
    "bytesx",
    "bitses",
    "mbx",
    "amb",
    "kilo",
    "is",
    "one file of bytes",
    "kbytes of logs",
  ])("leaves %s", (resource) => {
    expect(namesDataSize(resource)).toBe(false);
  });
});
