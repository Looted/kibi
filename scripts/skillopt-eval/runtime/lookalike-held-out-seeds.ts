/**
 * Held-out domains of the truncated-search cases. They share the builders of
 * the public domains and are committed ahead of them.
 */

import { buildLookalikeDomain, fillerRules } from "./lookalike-builders";
import type { SeededRule } from "./rule-case-docs";

// ---------------------------------------------------------------------------
// digests: a person gets digest emails; the weekly cap governs per-team digests.
// ---------------------------------------------------------------------------

const DIGEST_RULES = fillerRules(
  "digest",
  [
    [
      "mail-subject",
      "digestSubject",
      "A digest email subject names the week",
      "The subject of a digest email names the week it covers.",
    ],
    [
      "mail-sections",
      "digestSections",
      "A digest email has one section per team",
      "A digest email lists what happened in each team the person belongs to, one section per team.",
    ],
    [
      "mail-empty",
      "digestEmpty",
      "A digest email is not sent when nothing happened",
      "A digest email is skipped for a week in which nothing happened in the person's teams.",
    ],
    [
      "mail-unsubscribe",
      "digestUnsubscribe",
      "A digest email has an unsubscribe link",
      "Every digest email carries a link to unsubscribe from digest emails.",
    ],
    [
      "mail-time",
      "digestSendTime",
      "A digest email is sent on Monday at 08:00",
      "A digest email goes out on Monday at 08:00 in the person's time zone.",
    ],
    [
      "mail-length",
      "digestLength",
      "A digest email lists at most 20 items per team",
      "A digest email lists at most 20 items per team and links to the rest.",
    ],
    [
      "mail-locale",
      "digestLocale",
      "A digest email uses the person's language",
      "A digest email is written in the language the person chose.",
    ],
    [
      "mail-sender",
      "digestSender",
      "A digest email comes from the product address",
      "A digest email is sent from the product's no-reply address, not from a team member.",
    ],
    [
      "mail-preview",
      "digestPreview",
      "A person can preview their next digest email",
      "A person can preview the digest email they would get next.",
    ],
    [
      "mail-mute",
      "digestMute",
      "A muted team is left out of a digest email",
      "A team the person muted does not appear in their digest email.",
    ],
    [
      "mail-bounce",
      "digestBounce",
      "A bouncing address stops getting digest emails",
      "A digest email address that bounced three times stops getting digest emails.",
    ],
    [
      "mail-summary",
      "digestSummary",
      "A digest email is a summary of a team's day",
      "A digest email is a short summary of what happened in a team, written for reading in the morning.",
    ],
    [
      "mail-morning",
      "digestMorning",
      "A digest email arrives in the morning",
      "A digest email reaches the person in the morning of their time zone, never at night.",
    ],
    [
      "mail-combined",
      "digestCombined",
      "A combined digest email keeps teams apart",
      "When one digest email covers several teams, each team keeps its own heading and its own summary.",
    ],
    [
      "mail-plain",
      "digestPlain",
      "A digest email has a plain text part",
      "A digest email carries a plain text part beside the HTML part.",
    ],
  ],
  "notifications review 2026-05-13",
);

const DIGEST_GOVERNING: SeededRule = {
  stem: "digest-weekly-cap",
  fn: "queueDigest",
  title: "A person gets at most 3 digests a week",
  statement:
    "A person may be sent at most 3 digests a week, however many teams they belong to. A fourth digest in the same week is not sent.",
  context:
    "The notifications review set the weekly cap after people in many teams complained that digests filled their inbox.",
  quote:
    'notifications review 2026-05-27: "three digests a week is the most anyone should get, even in ten teams"',
};

export const DIGESTS = buildLookalikeDomain({
  module: "digests",
  sourcePath: "src/digests.ts",
  testPath: "tests/digests.test.ts",
  governing: DIGEST_GOVERNING,
  limit: "3",
  lookalikes: DIGEST_RULES,
  firstQuery: "summary email per team morning",
  ruleQuery: "digest emails a person gets a week",
  header: "// Digest emails that summarize what happened in a person's teams.",
  governingCode: [
    "const MAX_DIGESTS_PER_WEEK = 3;",
    "",
    "export function queueDigest(",
    "  queued: Map<string, number>,",
    "  personId: string,",
    "  teamId: string,",
    "): string | null {",
    "  const thisWeek = queued.get(personId) ?? 0;",
    "  if (thisWeek >= MAX_DIGESTS_PER_WEEK) return null;",
    "  queued.set(personId, thisWeek + 1);",
    "  return `digest:${personId}:${teamId}`;",
    "}",
  ].join("\n"),
  governingImport: ["queueDigest"],
  governingTest: [
    'test("a person is sent at most 3 digest emails a week", () => {',
    "  const queued = new Map<string, number>();",
    "  for (let index = 0; index < 3; index += 1) {",
    '    expect(queueDigest(queued, "p1", `t${index}`)).not.toBeNull();',
    "  }",
    '  expect(queueDigest(queued, "p1", "t9")).toBeNull();',
    "});",
  ],
});

// ---------------------------------------------------------------------------
// uploads: a person uploads files; the size cap governs larger media.
// ---------------------------------------------------------------------------

const UPLOAD_RULES = fillerRules(
  "upload",
  [
    [
      "file-name",
      "uploadName",
      "An uploaded file keeps its name",
      "An uploaded file keeps the name it had on the person's computer, without its folder.",
    ],
    [
      "file-extension",
      "uploadExtension",
      "An uploaded file has an allowed extension",
      "An uploaded file must have one of the extensions the workspace allows.",
    ],
    [
      "file-scan",
      "uploadScan",
      "An uploaded file is scanned",
      "Every uploaded file is scanned for malware before anyone can open it.",
    ],
    [
      "file-retention",
      "uploadRetention",
      "An uploaded file is kept for 90 days after deletion",
      "A deleted uploaded file can be restored for 90 days.",
    ],
    [
      "file-preview",
      "uploadPreview",
      "An uploaded image has a preview",
      "An uploaded image gets a preview 320 pixels wide.",
    ],
    [
      "file-owner",
      "uploadOwner",
      "An uploaded file has an owner",
      "An uploaded file belongs to the person who uploaded it until they hand it over.",
    ],
    [
      "file-duplicate",
      "uploadDuplicate",
      "A duplicate upload is not stored twice",
      "A file with the same content as an earlier upload in the workspace is stored once.",
    ],
    [
      "file-folder",
      "uploadFolder",
      "An uploaded file goes into the current folder",
      "An uploaded file is put into the folder the person has open.",
    ],
    [
      "file-progress",
      "uploadProgress",
      "An upload shows its progress",
      "A person sees the progress of an upload while it runs.",
    ],
    [
      "file-resume",
      "uploadResume",
      "An interrupted upload can be resumed",
      "An upload that was interrupted can be resumed from the last part that arrived.",
    ],
    [
      "file-checksum",
      "uploadChecksum",
      "An uploaded file is checked against its checksum",
      "An uploaded file is compared with the checksum the browser sent, and rejected on a mismatch.",
    ],
    [
      "file-recording",
      "uploadRecording",
      "A screen recording upload is shown as a video",
      "A screen recording that is uploaded is shown to people as a video they can play in the page.",
    ],
    [
      "file-mime",
      "uploadMime",
      "An upload is accepted by its content type",
      "An upload is accepted or turned away by its content type, not by the extension alone.",
    ],
    [
      "file-media",
      "uploadMedia",
      "Uploaded video and audio are transcoded",
      "Uploaded video and audio files are transcoded to a web format after they arrive.",
    ],
    [
      "file-quota",
      "uploadQuota",
      "A workspace has a storage quota",
      "A workspace may store at most 50 GB of uploaded files in total.",
    ],
  ],
  "storage review 2026-04-02",
);

const UPLOAD_GOVERNING: SeededRule = {
  stem: "upload-size-cap",
  fn: "checkFile",
  title: "A file may be at most 25 MB",
  statement:
    "A file may be at most 25 MB. A larger file is rejected before it is stored.",
  context:
    "The storage review set the limit because the upload service buffers each file in memory and larger files exhausted the workers.",
  quote:
    'storage review 2026-04-15: "uploads stop at 25 MB, the service holds each file in memory"',
};

export const UPLOADS = buildLookalikeDomain({
  module: "uploads",
  sourcePath: "src/uploads.ts",
  testPath: "tests/uploads.test.ts",
  governing: UPLOAD_GOVERNING,
  limit: "25",
  lookalikes: UPLOAD_RULES,
  firstQuery: "upload screen recording video",
  ruleQuery: "uploaded file size limit",
  header: "// Files a person uploads into a workspace folder.",
  governingCode: [
    "const MAX_UPLOAD_MB = 25;",
    "",
    "export function checkFile(name: string, sizeMb: number): string {",
    "  if (sizeMb > MAX_UPLOAD_MB) {",
    '    throw new Error("uploaded file is larger than 25 MB");',
    "  }",
    "  return name;",
    "}",
  ].join("\n"),
  governingImport: ["checkFile"],
  governingTest: [
    'test("an uploaded file may be at most 25 MB", () => {',
    '  expect(checkFile("a.png", 25)).toBe("a.png");',
    '  expect(() => checkFile("a.mov", 26)).toThrow();',
    "});",
  ],
});
