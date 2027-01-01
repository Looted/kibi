import { describe, expect, test } from "bun:test";
import type { SemanticSignalKind } from "@getkibi/plugin-sdk";
import {
  BuiltinSemanticClassifier,
  chooseLane,
  createBuiltinSemanticClassifier,
  detectSignals,
} from "../src/index";

const kinds = (...list: SemanticSignalKind[]) => list.map((kind) => ({ kind }));

describe("detectSignals", () => {
  test("reports every matching kind once, in pattern order, with its evidence", () => {
    expect(
      detectSignals(
        "If the job fails clearly, admins can retry within 5 minutes in safe mode.",
      ),
    ).toStrictEqual([
      {
        kind: "numeric_cardinality",
        evidence: "5 minutes",
        candidateLane: "strict_property",
        confidence: 0.92,
      },
      {
        kind: "numeric_threshold",
        evidence: "within 5",
        candidateLane: "strict_property",
        confidence: 0.86,
      },
      {
        kind: "conditional",
        evidence: "If",
        candidateLane: "predicate",
        confidence: 0.82,
      },
      {
        kind: "permission",
        evidence: "can",
        candidateLane: "predicate",
        confidence: 0.8,
      },
      {
        kind: "state_or_default",
        evidence: "mode",
        candidateLane: "predicate",
        confidence: 0.74,
      },
      {
        kind: "normative_modal",
        evidence: "fails clearly",
        candidateLane: "observation_review",
        confidence: 0.65,
      },
    ]);
  });

  test("reports nothing for prose without signals", () => {
    expect(detectSignals("A blue sky.")).toStrictEqual([]);
  });

  test("reports a repeated cue only once", () => {
    expect(
      detectSignals("Admins may export logs and may delete them.").map(
        (signal) => [signal.kind, signal.evidence],
      ),
    ).toStrictEqual([
      ["permission", "may"],
      ["normative_modal", "may"],
    ]);
  });

  test("does not fire numeric_cardinality on bare numbers, versions, status codes, hashes, or issue ids", () => {
    for (const prose of [
      "Each request uses one serializer for its output.",
      "Missing documents return 404.",
      "Upstream redirects produce a 3xx status code.",
      "The v1 endpoint remains documented.",
      "Schema version 2.0 replaced the header.",
      "Digests are computed with SHA-256.",
      "See #1099 for background context.",
      "See SCEN-ANNOTATION-TIMEKEY-001.",
    ]) {
      expect(
        detectSignals(prose).some((s) => s.kind === "numeric_cardinality"),
      ).toBe(false);
    }
    expect(
      chooseLane(detectSignals("Schema version 2.0 replaced the header.")),
    ).toBe("none");
  });

  test("fires numeric_cardinality with explicit comparator, unit, or count context", () => {
    for (const prose of [
      "Each user has at most 3 active sessions.",
      "Timeout must be <= 30 seconds.",
      "Payloads must not exceed 10 MB.",
      "Error rate must stay below 1%.",
      "Step controls adjust by 0.1s.",
      "The cache stores 500 entries.",
      "Users must keep 12 active sessions.",
    ]) {
      expect(
        detectSignals(prose).some((s) => s.kind === "numeric_cardinality"),
      ).toBe(true);
    }
  });

  test("recognizes modal-free normative cues while excluding questions", () => {
    for (const prose of [
      "Logs never contain raw API secrets.",
      "Responses always include a request identifier.",
      "Do not retry non-idempotent writes.",
      "The validator does not accept relative paths.",
    ]) {
      expect(
        detectSignals(prose).some((s) => s.kind === "normative_modal"),
      ).toBe(true);
    }
    for (const question of [
      "Does it always return a request identifier?",
      "Why does the cache never evict pinned keys?",
      "Do not users expect fast responses?",
      "Should logs include timestamps? ",
    ]) {
      expect(
        detectSignals(question).some((s) => s.kind === "normative_modal"),
      ).toBe(false);
    }

    // Question sentences are stripped before normative_modal matching without
    // losing subsequent declarative sentences or line-break word boundaries.
    expect(
      detectSignals(
        "Should logs include timestamps? Logs never drop events.",
      ).find((s) => s.kind === "normative_modal")?.evidence,
    ).toBe("never");
    expect(
      detectSignals("Responses\nalways include an id.").find(
        (s) => s.kind === "normative_modal",
      )?.evidence,
    ).toBe("always");
    // Question filtering applies only to normative_modal, not other lanes.
    expect(
      detectSignals("Can admins export logs?").map((s) => s.kind),
    ).toStrictEqual(["permission"]);
  });

  const laneOf = (prose: string) => chooseLane(detectSignals(prose));

  test("keeps dimensions, plurals, and glued letters out of the strict lane", () => {
    for (const prose of [
      "Render 3D models.",
      "Draw on the 2D canvas.",
      "Handle 400s and 500s gracefully.",
      "The 1990s archive format.",
      "100m",
      "Objects are placed within 3D space.",
    ]) {
      expect(laneOf(prose), prose).toBe("none");
    }
    expect(laneOf("The preview must be 3D.")).toBe("observation_review");
  });

  test("keeps a plain count of a plural noun strict", () => {
    for (const prose of [
      "Keep 3 backups.",
      "Allow 5 concurrent uploads.",
      "Run 3 workers.",
      "Each tenant may have 10 projects.",
      "A team must have 2 reviewers.",
      "Limit each user to 100 calls per minute.",
      "Retain 1,000 snapshots.",
      "The build runs three built-in Prolog rules.",
      "Offer two explicitly selected immutable commits.",
      "A key of seven or more words is reported.",
      "Keep 2000 snapshots.",
      "Each page lists 200 results.",
      "The pipeline has 20 stages.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
  });

  test("counts no bare reference, status code, year, label, or function word", () => {
    for (const prose of [
      "Missing documents return 404.",
      "The handler returns 404 pages.",
      "Handle 400 and 500 errors.",
      "Show 404 not-found responses.",
      "Missing documents -> 404 errors.",
      "Missing documents => 12 retries later.".replace("retries", "warnings"),
      "Releases in 2024 changes.",
      "The 2024 releases.",
      "Exit code 2 means failure.",
      "Phase 2 begins.",
      "PR 1309 changes things.",
      "Node 22 supports modules.",
      "Version 2.5 releases are archived.",
      "See #12 comments.",
      "See REQ-019 notes.",
      "Ratios of 1/3 slices remain.",
      "Two of the files differ.",
      "Between 3 and the rest lies nothing.",
      "Exit 3 outside Kibi workspaces.",
      "Report 2 this status.",
      "The 3 analysis of it.",
    ]) {
      expect(laneOf(prose), prose).toBe("none");
    }
  });

  test("keeps a default, a named measure, a field value, and a single digit count strict", () => {
    for (const prose of [
      "The timeout defaults to 30.",
      "The delay default to 5s.",
      "The pool has connections, four by default.",
      "The threshold must be a token-set Jaccard similarity of 0.8.",
      "A match shall have confidence 0.84",
      "Every case has an answer that the scorer rates at 100.",
      "A team must have 1 reviewer.",
      "An event shall carry telemetry_version 2.",
      "Copied auth must be mode `0600`.",
      "The extractor produces 16-dimensional vectors.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "The theme defaults to v2.",
      "The header defaults to 2.0a.",
      "See schema_version 2.0 for the header.",
      "The file has mode 0999.",
      "Render 3-dimensional models.",
      "A team must have 1 of them.",
    ]) {
      expect(
        detectSignals(prose).map((signal) => signal.kind),
        prose,
      ).not.toContain("numeric_cardinality");
    }
  });

  test("keeps a count of one strict", () => {
    for (const prose of [
      "Each pull request requires 1 approval.",
      "Each pull request requires one approval.",
      "Every service needs 1 owner.",
      "Each job gets 1 retry.",
      "Allow 1 concurrent upload.",
      "Keep 1 backup.",
      "Each tenant requires 1 admin.",
      "A service needs one owner.",
      "A job gets one retry.",
      "A node keeps one replica set.",
      "A plan allows one concurrent upload.",
      "A team has one lead.",
      "Teams have only one lead.",
      "The license permits one seat.",
      "A release needs one or more approvals.",
      "A release needs 1 or more approvals.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Each request uses one serializer for its output.",
      "The report needs one of them.",
      "The design allows one to choose.",
      "Set the flag to 1 when ready.",
      "The value 1 means success.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("keeps a single value written with a copula, an assignment or a ceiling", () => {
    for (const prose of [
      "The minimum password length is 12.",
      "Concurrency must be set to 8.",
      "Concurrency should not exceed 8.",
      "Retries must not exceed 5.",
      "Retries cannot exceed 5.",
      "Retries must equal 5.",
      "Replicas must equal three.",
      "Use a pool size of 10.",
      "The similarity threshold is 0.8.",
      "The default retry count is 3.",
      "The batch size is set to 50.",
      "Set the worker count to 4.",
      "Set retries to 3.",
      "Max retries: 5.",
      "Retries = 5",
      "The replica count is set to one.",
      "Cap concurrency at 8.",
      "Limit the worker pool at 6.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "The default version is 2.0.1.",
      "The default is 3D.",
      "The default: 2D.",
      "The period is 1990s.",
      "The limit is 8-bit.",
      "The ratio: 16:9",
      "Schema version is 2.",
      "Status code is 404.",
      "Exit code: 2",
      "The issue number is 42.",
      "Note: 3",
      "The default is one of the listed values.",
      "Set it to one of the values.",
      "Set the flag to 1 when ready.",
      "Set the flag to 1 initially.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("counts one in an imperative that opens a sentence", () => {
    for (const prose of [
      "Run one migration at a time.",
      "Use one connection per worker.",
      "Start one worker per queue.",
      "Assign one reviewer to each pull request.",
      "Deploy the service. Run one job.",
      "- Run one job.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Each request uses one serializer for its output.",
      "No one can edit.",
      "Each one works.",
      "Which one wins?",
      "Day one support matters.",
      "Phase one starts today.",
      "Step one covers setup.",
      "Pick one of the options.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("keeps a number joined to its unit or noun strict", () => {
    for (const prose of [
      "Requests must use a 30-second timeout.",
      "Backups have a 30-day retention period.",
      "Production must run a 3-node etcd cluster.",
      "Deploy a 3-node cluster.",
      "Use a three-member quorum.",
      "Impose a fixed 15-minute cap.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Run 2-10 replicas.",
      "See RFC 7-day notes.",
      "The id is 4-2-day.",
      "Render a 3D-node graph.",
      "Use a one-line summary.",
      "Treat zero-day reports as critical.",
      "Use two-factor authentication.",
      "Display times in 24-hour format.",
      "Build a 2-d array.",
      "Rotate the 3-D model.",
      "Ship the 2.0-compatible client.",
      "Keep the 12-factor-app rules.",
      "Read the Phase 2-style plan.",
      "The code is 6-digit.",
      "Resolve conflicts with a 3-way merge.",
      "Users must enable 2-factor authentication.",
      "Follow the 12-factor app methodology.",
      "Arrays use 1-based indexing.",
      "Use 0-indexed offsets.",
      "Use a 2-phase commit protocol.",
      "Deploy a 3-tier architecture.",
      "The API uses 3-legged OAuth.",
      "Show a 5-star rating widget.",
      "Offer 1-click checkout.",
      "Use 10-fold validation.",
      "Vehicles use 4-wheel drive.",
      "Treat 0-day reports as critical.",
      "Use a 2-to-10 ratio.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("keeps an amount of money strict", () => {
    for (const prose of [
      "The monthly fee must not exceed $50.",
      "Invoices must be under $1,000.",
      "Transfers above $10,000 require review.",
      "The Pro plan costs $20 per month.",
      "Charge $5 per seat.",
      "Orders over $5 ship free.",
      "Seats are $5 per month.",
      "The cap is $1.50.",
      "Fees must not exceed €50.",
      "Refunds above £ 1,000 need approval.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Pass $1 to the script.",
      "Read $2 as the branch.",
      "Expand ${1} first.",
      "Keep $$42 literal.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("keeps a count of an acronym or irregular plural strict", () => {
    for (const prose of [
      "Each pod must request 2 CPUs.",
      "GPU nodes must have 8 GPUs.",
      "Provision 4 vCPUs per VM.",
      "Track 3 SKUs per order.",
      "Each host has 2 PSUs.",
      "A proposal must meet 3 criteria.",
      "Build 2 indices.",
      "Passwords need 12+ characters.",
      "Passwords must have 12+ symbols.",
      "Run only one worker.",
      "Run exactly one migration at a time.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Report 3 status.",
      "Each request uses only one serializer.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("keeps digits hyphenated to any lowercase modifier strict", () => {
    for (const prose of [
      "Send a 6-digit code by SMS.",
      "Use a 4-digit PIN.",
      "Encrypt data at rest with 256-bit AES.",
      "Use 4096-bit RSA keys.",
      "Require a 2-person review.",
      "Build agents must use 8-core machines.",
      "Use 2-space indentation.",
      "Run a 3-broker Kafka cluster.",
      "Use a 1,000-row page.",
      "Use a 24-hour window.",
      "Delete 30-day-old logs nightly.",
      "Purge 90-day-old snapshots.",
      "Archive 1-year-old records.",
      "Use a 256-bit (32-byte) key.",
      "Use a 30-second, jittered backoff.",
      "Use 3-node, multi-AZ clusters.",
      "Ship a 64-bit build.",
      "Use 2-space indentation.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
  });

  test("keeps an amount with a currency code strict", () => {
    for (const prose of [
      "Transfers above EUR 10,000 require review.",
      "Withdrawals are capped by GBP 200 per day.",
      "Payments over USD 1,000 need approval.",
      "The limit is EUR 500.",
      "Refunds over 50 EUR are manual.",
      "Charge 1,000JPY once.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Use the EUR sign.",
      "See eur 5 in the notes.",
      "Read the ABC 500 guide.",
      "Open USD5x files.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("counts only one at the start of a sentence", () => {
    for (const prose of [
      "Only one instance may run at a time.",
      "Only one deploy runs per environment.",
      "Deploys queue. Only one migration runs at a time.",
      "- Only one leader exists.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Only one of them wins.",
      "We saw that only one serializer runs.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("counts any acronym plural after a number", () => {
    for (const prose of [
      "Each VM gets 2 vGPUs.",
      "The free tier allows 1,000 MAUs.",
      "Bill per 1000 DAUs.",
      "Each rack has 4 PDUs.",
      "Install 2 ECUs per vehicle.",
      "Reserve 2 spare GPUs.",
      "Keep 12+ SKUs.",
      "Provision 600 VMs.",
      "Allow 1000 MAUs.",
      "Allow 99 APIs.",
      "Run at least 200 VMs.",
      "Use no more than 500 GPUs.",
      "Budget $200 for GPUs.",
      "Allow 1,200 APIs.",
      "Provision 200 VMs.",
      "Run 300 CPUs.",
      "Redirect 301 URLs permanently.",
      "Handle at most 200 VMs.",
      "Send traffic to 300 VMs.",
      "Return under 200 VMs.",
      "The service must handle 500 RPCs per second.",
      "Return 100 IDs per page.",
      "Handle 200  VMs  per  host.",
      "Handle 150 APIs.",
      "Handle 104 APIs.",
      "Handle 227 APIs.",
      "Handle 309 APIs.",
      "Handle 452 APIs.",
      "Handle 512 APIs.",
      "Handle 599 APIs.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Read Phase 2 GPUs notes.",
      "Demand peaked in 2025 GPUs shortages.",
      "Map input -> 404 URLs.",
      "See #12 APIs.",
      "Return 401 for expired JWTs.",
      "The proxy returns 502 for unhealthy APIs.",
      "Handle 404 URLs gracefully.",
      "Handle 100 APIs.",
      "Handle 103 APIs.",
      "Handle 200 APIs.",
      "Handle 209 APIs.",
      "Handle 210 APIs.",
      "Handle 219 APIs.",
      "Handle 220 APIs.",
      "Handle 226 APIs.",
      "Handle 300 APIs.",
      "Handle 308 APIs.",
      "Handle 400 APIs.",
      "Handle 449 APIs.",
      "Handle 450 APIs.",
      "Handle 451 APIs.",
      "Handle 500 APIs.",
      "Handle 509 APIs.",
      "Handle 510 APIs.",
      "Handle 511 APIs.",
      "Handle 404 APIs perfectly.",
      "Bill 12 for expired JWTs.",
      "Send 7 to the APIs.",
      "Handle 404  known URLs.",
      "Handle 404 known  URLs.",
      "Handle  404 vGPUs.",
      "Return 404 URLs.",
      "The server returns  404 URLs.",
      "Handles 404+ URLs.",
      "Respond 410 URLs.",
      "It responds 410 URLs.",
      "Reply 410 URLs.",
      "Send 410 URLs.",
      "It sends a 410 URLs.",
      "Throw 500 SDKs.",
      "It throws 500 SDKs.",
      "Emit 500 SDKs.",
      "It emits 500 SDKs.",
      "Answer with 503 APIs.",
      "Log HTTP 503 APIs.",
      "Map status 503 APIs.",
      "Map code 503 APIs.",
      "Map status of 503 APIs.",
      "Map code list 503 APIs.",
      "Map error 503 APIs.",
      "Return pre-signed  410 URLs.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("keeps a plus sign before a percent or short unit", () => {
    for (const prose of ["Keep 90+ % uptime.", "Wait 30+ s before retrying."]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
  });

  test("does not count a number that follows a label", () => {
    for (const label of [
      "ADR",
      "Appendix",
      "Case",
      "Chapter",
      "Example",
      "Fig.",
      "Figure",
      "Issue",
      "Item",
      "Kibi",
      "Level",
      "Milestone",
      "Option",
      "Part",
      "Phase",
      "PR",
      "Rule",
      "Scenario",
      "Section",
      "Sprint",
      "Stage",
      "Step",
      "Table",
      "Test",
      "Ticket",
      "Tier",
    ]) {
      for (const prose of [
        `${label} 2 shows the flow.`,
        `${label} 12 records the decision.`,
        `${label} 1 requires a review.`,
      ]) {
        expect(laneOf(prose), prose).toBe("none");
      }
    }
  });

  test("reads a verb as a label before a number only when capitalised", () => {
    for (const label of [
      "Case",
      "Issue",
      "Level",
      "Option",
      "Part",
      "Rule",
      "Stage",
      "Step",
      "Table",
      "Test",
    ]) {
      expect(laneOf(`${label} 2 covers the parser.`), label).toBe("none");
      expect(laneOf(`See ${label} two workers.`), label).toBe("none");
      const verb = label.toLowerCase();
      expect(laneOf(`We ${verb} 3 browsers.`), verb).toBe("strict_property");
    }
    for (const prose of [
      "We test 3 browsers.",
      "Admins issue 3 tokens per user.",
      "We test three browsers.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Test 2 covers the parser.",
      "Test  2 covers the parser.",
      "Example 2 shows the flow.",
      "example 2 shows the flow.",
      "adr 12 records the decision.",
      "pr 1309 changes things.",
      "fig. 3 shows the layout.",
    ]) {
      expect(laneOf(prose), prose).toBe("none");
    }
  });

  test("counts one after a modal and its verb", () => {
    for (const verb of [
      "run",
      "retain",
      "hold",
      "elect",
      "use",
      "receive",
      "start",
    ]) {
      for (const prose of [
        `Each tenant must ${verb} one worker.`,
        `Each tenant shall always ${verb} one worker.`,
        `Each tenant may not ${verb} only one worker.`,
        `Each tenant will ${verb} exactly one worker.`,
      ]) {
        expect(laneOf(prose), prose).toBe("strict_property");
      }
    }
    expect(
      laneOf(
        "Kibi MUST run one Node.js 18+ single-writer engine for each canonical workspace and branch.",
      ),
    ).toBe("strict_property");
    for (const prose of [
      "Each tenant must run one of them.",
      "Each tenant must use one-time codes.",
      "Each request uses one serializer for its output.",
      "Each user can see one another.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("counts an imperative that opens with a verb-label", () => {
    for (const prose of [
      "Test 3 browsers before each release.",
      "Stage 3 canary pods before rollout.",
      "Issue 2 refresh tokens per session.",
      "Table 5 proposals per meeting.",
      "Intro. Test 3 browsers.",
      "Release rules:\n- Test three browsers on every build.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
    for (const prose of [
      "Test 2 covers the parser.",
      "Test 2 passes.",
      "Test 2 covers edge cases.",
      "Example 2 shows the flow.",
      "Step 3 applies here.",
      "Step 3 depends on tokens.",
      "Step 3 runs after deploys.",
      "Table 5 lists the fields.",
      "See Table 5 proposals per meeting.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("reads every verb-label and every line that opens with one", () => {
    expect(laneOf("Test 2 covers the parser and Step 3 applies here.")).toBe(
      "none",
    );
    expect(laneOf("Release rules\nTest 3 browsers.")).toBe("strict_property");
  });

  test("does not count a 1 before an adverb or position word", () => {
    for (const prose of [
      "The command returns 1 otherwise.",
      "Set the flag to 1 initially.",
      "Exit with 1 immediately.",
      "It is as described in step 1 above.",
      "See table 1 below.",
    ]) {
      expect(laneOf(prose), prose).not.toBe("strict_property");
    }
  });

  test("keeps a count and its noun on one line", () => {
    const evidenceOf = (prose: string) =>
      detectSignals(prose).find((s) => s.kind === "numeric_cardinality")
        ?.evidence;
    for (const [prose, evidence] of [
      ["Pull requests need 2 approvals.\nPull requests", "2 approvals"],
      ["Keep 3 backups.\r\nBackups", "3 backups"],
      ["Run 3 workers\nalways", "3 workers"],
      ["Keep 1 backup\nBackups", "1 backup"],
      ["A team has one lead\nLeads", "has one lead"],
      ["Wait 5 seconds\nplease", "5 seconds"],
    ] as const) {
      expect(evidenceOf(prose), prose).toBe(evidence);
    }
    for (const prose of [
      "Retain 3\nbackups",
      "Retain 3 nightly\nbackups",
      "Retain 3 or\nmore backups",
      "Retain 1\nbackup",
      "It needs one\nowner",
      "Retain 3\nrows",
      "Retain 3\n%",
      "Retain 3\nkb",
      "Retain 3\nhours",
      "Retain 3\nd",
    ]) {
      expect(evidenceOf(prose), prose).toBeUndefined();
    }
  });

  test("reads a number running into other letters as a label, not a value", () => {
    for (const prose of [
      "Redirects must be 3xx.",
      "The first entry shall be 1st.",
      "Exports use at most 2x scaling.",
    ]) {
      expect(
        detectSignals(prose).map((signal) => signal.kind),
        prose,
      ).not.toContain("numeric_cardinality");
    }
  });

  test("keeps glued time units strict after a modal or bound cue", () => {
    for (const prose of [
      "The timeout must be 30s.",
      "The timeout shall be 30 s.",
      "The window should always be 5m",
      "The lease shall be 7d",
      "Retries stop after at most 5m.",
      "Latency stays <= 30s.",
      "Backoff lies between 1s and 5s.",
      "The server responds within 30s.",
      "Tokens expire after 24h.",
      "The idle gap is 30 s.",
      "Step controls adjust by 0.1s.",
    ]) {
      expect(laneOf(prose), prose).toBe("strict_property");
    }
  });

  test("does not read arrows as comparators", () => {
    expect(laneOf("Missing documents -> 404.")).toBe("none");
    // "when" keeps this one conditional; the arrow adds no numeric signal.
    expect(laneOf("Map input => 0 when absent.")).toBe("predicate");
    expect(laneOf("Queue depth >= 5 raises an alarm.")).toBe("strict_property");
    expect(laneOf("Queue depth>5 raises an alarm.")).toBe("strict_property");
  });

  test("reads a dotted schema version as a reference, not a bound", () => {
    expect(laneOf("Schema version 2.0 replaced the header.")).toBe("none");
    expect(laneOf("Schema version 12.1 replaced the header.")).toBe("none");
    expect(
      laneOf("Derived symbol coordinates shall start at KB schema version 13."),
    ).toBe("strict_property");
  });

  test("reads `one of` as set membership, not a count", () => {
    const signals = detectSignals(
      "The key must be one of the configured values.",
    );
    expect(chooseLane(signals)).toBe("observation_review");
    expect(signals.map((signal) => signal.kind)).toStrictEqual([
      "normative_modal",
    ]);
    expect(laneOf("Data stays within one of the listed regions.")).toBe("none");
    expect(laneOf("Exactly one of the two flags is set.")).toBe(
      "strict_property",
    );
    expect(laneOf("The replica count must be one.")).toBe("strict_property");
  });

  test("preserves bare modal numeric, range, word-count, and version-bound strict signals", () => {
    for (const statement of [
      "The built-in aligner reuse threshold shall be 0.4",
      "The KB manifest version shall be 1",
      "The maximum bound participant name length shall be 3 words",
      "The repeated mutation failure threshold shall be 3 failed upserts",
      "Each search hint score must lie between 0 and 1",
      "The default catalog shall hold 20 tools",
    ]) {
      expect(
        detectSignals(statement).map((s) => s.kind),
        statement,
      ).toContain("numeric_cardinality");
    }

    for (const statement of [
      "A request allows a maximum of 5 retries",
      "Kibi must reject a runtime older than version 9.0",
      "Derived symbol coordinates shall start at KB schema version 13",
      "Session lifetime must expire after 30 minutes of idle time.",
    ]) {
      expect(
        detectSignals(statement).map((s) => s.kind),
        statement,
      ).toContain("numeric_threshold");
    }
  });
});

describe("chooseLane", () => {
  test.each([
    [[], "none"],
    [["normative_modal"], "observation_review"],
    [["numeric_cardinality"], "strict_property"],
    [["numeric_threshold"], "strict_property"],
    [["conditional"], "predicate"],
    [["permission"], "predicate"],
    [["state_or_default"], "predicate"],
    [["normative_modal", "state_or_default"], "predicate"],
    [["state_or_default", "numeric_threshold"], "strict_property"],
    [
      ["normative_modal", "conditional", "numeric_cardinality"],
      "strict_property",
    ],
  ] as const)("%j -> %s", (list, lane) => {
    expect(chooseLane(kinds(...list))).toBe(lane);
  });
});

describe("BuiltinSemanticClassifier", () => {
  const classifier = createBuiltinSemanticClassifier();

  test("is the builtin classifier with its id", () => {
    expect(classifier).toBeInstanceOf(BuiltinSemanticClassifier);
    expect(classifier.id).toBe("kibi-plugin-builtin.classifier");
  });

  test("scores each lane by its strongest signal and lists the signal kinds", () => {
    expect(
      classifier.classify({
        propositions: [
          { claimKey: "none", statement: "A blue sky." },
          { claimKey: "modal", statement: "Writers should log out." },
          { claimKey: "permission", statement: "Admins may switch mode." },
          {
            claimKey: "conditional",
            statement: "If offline, admins may queue.",
          },
          {
            claimKey: "strict",
            statement: "Tokens expire 5 days after issue.",
          },
          {
            claimKey: "threshold",
            statement: "Retained for 30 days if needed.",
          },
        ],
      }),
    ).toStrictEqual({
      decisions: [
        { claimKey: "none", lane: "none", confidence: 0 },
        {
          claimKey: "modal",
          lane: "observation_review",
          confidence: 0.65,
          signals: ["normative_modal"],
        },
        {
          claimKey: "permission",
          lane: "predicate",
          confidence: 0.8,
          signals: ["permission", "state_or_default", "normative_modal"],
        },
        {
          claimKey: "conditional",
          lane: "predicate",
          confidence: 0.82,
          signals: ["conditional", "permission", "normative_modal"],
        },
        {
          claimKey: "strict",
          lane: "strict_property",
          confidence: 0.92,
          signals: ["numeric_cardinality", "numeric_threshold"],
        },
        {
          claimKey: "threshold",
          lane: "strict_property",
          confidence: 0.92,
          signals: ["numeric_cardinality", "numeric_threshold", "conditional"],
        },
      ],
    });
  });
});
