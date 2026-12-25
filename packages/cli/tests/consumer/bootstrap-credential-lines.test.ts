// executable_for TEST-bootstrap-credential-lines
import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

/** The `plan-bootstrap` answer for a repository that holds one document. */
function planFor(lines: readonly string[]): Json {
  ws = createConsumerWorkspace("kibi-bootstrap-credential-");
  ws.write("docs/operations.md", lines.join("\n"));
  ws.git("add", ".");
  ws.git("commit", "-m", "Add the operations notes");
  ws.sync();
  const result = ws.json(["plan-bootstrap"], {});
  expect(result.status).toBe("success");
  return result.data as Json;
}

const writes = (data: Json): string =>
  JSON.stringify((data.plan as Json).actions ?? data.candidates);

describe("kibi plan-bootstrap and documentation that holds credentials", () => {
  test("plans no fact from a line that writes out a credential", () => {
    const data = planFor([
      "# Operations",
      "",
      "The admin console password must be Zx9vQ2wE77.",
      "The staging login must be login = probeadmin.",
      "",
      "## Notes about password Qq12345678x",
      "",
      "## ADR decision: admin password = Hh7788zzKK",
      "",
    ]);

    const answer = JSON.stringify(data);
    for (const secret of [
      "Zx9vQ2wE77",
      "probeadmin",
      "Qq12345678x",
      "Hh7788zzKK",
    ])
      expect(answer).not.toContain(secret);
    expect(data.suppressedCandidates).toEqual(
      [3, 4, 6, 8].map((line) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${line}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("still plans facts from a line that writes no credential", () => {
    const data = planFor([
      "# Operations",
      "",
      "Audit invoices must be retained for 365 days.",
      "",
    ]);

    expect(writes(data)).toContain("Audit invoices must be retained");
    expect(data.suppressedCandidates).toEqual([]);
  });

  test("withholds any rule or heading that names a credential", () => {
    // Each pair is a line and the text of it that must appear nowhere.
    const withheld = [
      ["The webhook token must be letmein for local testing.", "letmein"],
      ["The session token must be opensesame in the fixtures.", "opensesame"],
      ['The encryption key must be "thisisnotsecure".', "thisisnotsecure"],
      ["The client secret must be copied as-is: d8f2kq9vz3.", "d8f2kq9vz3"],
      ["The SA password must be Your_password123 here.", "Your_password123"],
      ["The vault token should be root in dev mode.", "root in dev mode"],
      ["The PIN must be 4821.", "4821"],
      ["The HMAC key must be k3yk3yk3y.", "k3yk3yk3y"],
      ["The key must be 0123456789abcdef0123456789abcdef.", "0123456789abcdef"],
      ["The password must be: bluebird", "bluebird"],
      ["MySQL root must be set to rootroot.", "rootroot"],
      ["Engineers must log in as root with toor.", "toor"],
      ["Grafana must use admin:admin as its login.", "admin:admin"],
      ["Users should log in with postgres / postgres.", "postgres / postgres"],
      // Harmless, and withheld all the same: a person authors them by hand.
      ["The access key must be read-only for CI jobs.", "read-only for CI"],
      ["The PIN must be numeric and six digits long.", "six digits long"],
      ["The admin password must be set during first boot.", "first boot"],
    ] as const;
    const data = planFor([
      "# Operations",
      "",
      ...withheld.map(([line]) => line),
    ]);

    const answer = JSON.stringify(data);
    for (const [, text] of withheld) expect(answer).not.toContain(text);
    expect(data.suppressedCandidates).toEqual(
      withheld.map((_, index) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${index + 3}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("never carries a withheld heading into the rules under it", () => {
    const headings = [
      ["### Default user `admin`, password `admin`", "Default user"],
      ["## Wi-Fi: Guest-Office / coffee4all", "coffee4all"],
      ["## Vault dev token: root", "Vault dev"],
      ["## Shared login (ops / Opsteam1)", "Opsteam1"],
      ["## Root password: toor", "toor"],
    ] as const;
    const data = planFor([
      "# Operations",
      "",
      ...headings.flatMap(([heading], index) => [
        heading,
        `Audit log batch ${index} must be retained for 365 days.`,
      ]),
    ]);

    const answer = JSON.stringify(data);
    for (const [, text] of headings) expect(answer).not.toContain(text);
    expect(answer).not.toContain("under the heading");
    expect(writes(data)).toContain("Audit log batch 4 must be retained");
    expect(data.suppressedCandidates).toHaveLength(headings.length);
  });

  test("withholds issued keys, URL passwords and long random strings", () => {
    // Built from parts so that no scanner reads this file as holding a key.
    const issued = `ghp_${"Ab1".repeat(8)}`;
    const random = ["q7Lm2Xc9", "Vt4Rb8Kp1Zs"].join("");
    const data = planFor([
      "# Operations",
      "",
      `The deploy job must send ${issued} to the registry.`,
      "The job must connect to postgres://ci:marmalade@db.internal/app.",
      `The sync job must present ${random} on each call.`,
    ]);

    const answer = JSON.stringify(data);
    for (const secret of [issued, "marmalade", random])
      expect(answer).not.toContain(secret);
    expect(data.suppressedCandidates).toEqual(
      [3, 4, 5].map((line) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${line}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("withholds other spellings, other languages and written pairs", () => {
    // Each pair is a line and the text of it that must appear nowhere.
    const withheld = [
      ["The pass word must be Heather-Gull-6.", "Heather-Gull-6"],
      ["The pass-phrase must be drifting lantern.", "drifting lantern"],
      ["The keyphrase must be silver harbor dawn.", "silver harbor"],
      ["The creds must be ops/Gargoyle-12 for the jumpbox.", "Gargoyle-12"],
      ["The user/pass for staging must be ops/Quartz-Ivy-21.", "Quartz-Ivy"],
      ["## Passwort: Tulpe-Nebel-4", "Tulpe-Nebel"],
      ["## Contraseña del admin: Cardo-Rio-5", "Cardo-Rio"],
      ["The default admin should be admin:Ferrous-Quill-7.", "Ferrous-Quill"],
      ["The default user must be admin with Opal-Fjord-2.", "Opal-Fjord"],
      ["The fallback must be admin: Saffron-Reef-4.", "Saffron-Reef"],
    ] as const;
    const data = planFor([
      "# Operations",
      "",
      ...withheld.map(([line]) => line),
      "",
      "| user | pass | note |",
      "|---|---|---|",
      "| ops | Ember-Lynx-3 | must be rotated |",
      "",
      "| Benutzer | Passwort | Hinweis |",
      "|---|---|---|",
      "| ops | Alder-Moth-6 | must be rotated |",
    ]);

    const answer = JSON.stringify(data);
    for (const [, text] of withheld) expect(answer).not.toContain(text);
    expect(answer).not.toContain("Ember-Lynx-3");
    expect(answer).not.toContain("Alder-Moth-6");
    expect(data.suppressedCandidates).toEqual(
      [
        ...withheld.map((_, index) => index + 3),
        withheld.length + 6,
        withheld.length + 10,
      ].map((line) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${line}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("withholds further credential words and pairs after signing in", () => {
    // Each pair is a line and the text of it that must appear nowhere.
    const withheld = [
      ["The lab passkey must be Harbor-Lily-80.", "Harbor-Lily"],
      ["The wallet seed phrase must be orbit lemon canyon.", "orbit lemon"],
      ["The LDAP client must use bind pw Nickel-Swan-3.", "Nickel-Swan"],
      ["The console must be reached as root / calvin.", "calvin"],
      ["The viewer account must be viewer / Cobalt-Rook-25.", "Cobalt-Rook"],
      ["The controller default must stay ubnt/ubnt here.", "ubnt"],
    ] as const;
    const data = planFor([
      "# Appliances",
      "",
      ...withheld.map(([line]) => line),
    ]);

    const answer = JSON.stringify(data);
    for (const [, text] of withheld) expect(answer).not.toContain(text);
    expect(data.suppressedCandidates).toEqual(
      withheld.map((_, index) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${index + 3}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("withholds each further name of a credential", () => {
    // Each pair is a line and the text of it that must appear nowhere.
    const withheld = [
      ["The PSK for the office must be Crimson-Elk-27.", "Crimson-Elk"],
      ["The recovery phrase must be orbit mango velvet.", "orbit mango"],
      ["The backup codes must include 4821-9930.", "4821-9930"],
      ["The server room door code must be 4417.", "4417"],
      ["The NAS htpasswd entry must be Cobalt-Newt-19.", "Cobalt-Newt"],
      ["The MQTT broker must keep changeme in dev.", "keep changeme"],
      ["The test tenant cred must be Saffron-Vole-12.", "Saffron-Vole"],
      ["Пароль администратора must be Sosna-Volk-6.", "Sosna-Volk"],
      ["The clave must be Roble-Nube-9.", "Roble-Nube"],
      ["The パスワード must be Sakura-Kumo-3.", "Sakura-Kumo"],
    ] as const;
    const data = planFor([
      "# Lab appliances",
      "",
      ...withheld.map(([line]) => line),
    ]);

    const answer = JSON.stringify(data);
    for (const [, text] of withheld) expect(answer).not.toContain(text);
    expect(data.suppressedCandidates).toEqual(
      withheld.map((_, index) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${index + 3}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("plans rules that only mention logins, owners and settings", () => {
    const rules = [
      "The root logger level must be set to WARN in production.",
      "The login page must load in under 200ms on a cold cache.",
      "Users must sign in with SSO via Okta.",
      "Files under /srv must be owned by root:root by default.",
      "The admin image must be admin:git-3f2a9c1 after each merge.",
    ];
    const data = planFor(["# Services", "", ...rules]);

    const answer = JSON.stringify(data);
    // A rule is planned, or named by its line in a diagnostic for authoring.
    for (const index of rules.keys())
      expect(answer).toContain(`docs/operations.md#L${index + 3}`);
    expect(data.suppressedCandidates).toEqual([]);
  });

  test("plans rules that use a credential's other meanings", () => {
    const rules = [
      "Users must sign in with GitHub/GitLab through the broker.",
      "The Wi-Fi settings page must link to Network/Advanced options.",
      "The deploy account must be team-ops/eu-west-1 for all stacks.",
      "The user topic must be user/events-v2 in Kafka.",
      "The admin flag must be set to EnableAudit2 on every cluster.",
      "The feature flag login=enabled must be removed after launch.",
      "The deploy script must not depend on `pwd` being the repo root.",
      "The Mac key bindings must mirror the Windows ones.",
      "The session key order must be stable across restarts.",
    ];
    const data = planFor(["# Platform", "", ...rules]);

    const answer = JSON.stringify(data);
    // A rule is planned, or named by its line in a diagnostic for authoring.
    for (const index of rules.keys())
      expect(answer).toContain(`docs/operations.md#L${index + 3}`);
    expect(data.suppressedCandidates).toEqual([]);
  });

  test("plans rules that write ports, versions, tags and paths", () => {
    const rules = [
      "The default ports must be http/8080 and https/8443.",
      "The default image must be node:20-alpine.",
      "The admin service must listen on localhost:9090.",
      "The admin API must be served under /api/v2.",
    ];
    const data = planFor(["# Services", "", ...rules]);

    const answer = JSON.stringify(data);
    for (const rule of rules) expect(answer).toContain(rule.slice(0, -1));
    expect(data.suppressedCandidates).toEqual([]);
  });

  test("hands each withheld line to the agent by location, with no text", () => {
    const data = planFor([
      "# Operations",
      "",
      "## Admin password Zx9vQ2wE",
      "",
      "The staging password must be Quill-Mink-44.",
      "Audit invoices must be retained for 365 days.",
    ]);

    const answer = JSON.stringify(data);
    for (const text of ["Zx9vQ2wE", "Quill-Mink-44", "staging password"])
      expect(answer).not.toContain(text);
    for (const line of [3, 5])
      expect(data.diagnostics).toContain(
        `Requirement needs authoring at docs/operations.md#L${line}: withheld (credential_like). Read the line there and record the rule without writing the credential value.`,
      );
    expect(data.tldr).toContain("2 source-only authoring follow-up(s)");
    expect(data.promptBlock).toContain("docs/operations.md#L3");
    expect(JSON.stringify(data.recommendedActions)).toContain(
      "Author REQ entities manually",
    );
    // The rows stay listed beside the follow-ups.
    expect(data.suppressedCandidates).toHaveLength(2);
    // An ordinary line is planned as before.
    expect(writes(data)).toContain("Audit invoices must be retained");
  });

  test("withholds URL passwords, PASS names and Wi-Fi keys", () => {
    // Each pair is a line and the text of it that must appear nowhere.
    const withheld = [
      ["The cache must use redis://:Marlin-Fox-31@cache:6379", "Marlin-Fox"],
      [
        "The queue must use rediss://:Moose-Rice-23@cache.internal:6380/0",
        "Moose-Rice",
      ],
      ["The DB_PASS variable must be Pelican-Jade-47.", "Pelican-Jade"],
      ["The MQTT_PASS must be Mole-Bean-34.", "Mole-Bean"],
      ["The mailer SMTP_PASS should be Finch-Nut-56.", "Finch-Nut"],
      ["The pass for the jumpbox must be Osprey-Tan-58.", "Osprey-Tan"],
      ["The office Wi-Fi key must be Heron-Elm-9.", "Heron-Elm"],
      ["The WPA2 key must be Plover-Ash-7.", "Plover-Ash"],
    ] as const;
    const data = planFor([
      "# Operations",
      "",
      ...withheld.map(([line]) => line),
      "All tests must pass on node18.",
    ]);

    const answer = JSON.stringify(data);
    for (const [, text] of withheld) expect(answer).not.toContain(text);
    expect(answer).toContain("All tests must pass on node18");
    expect(data.suppressedCandidates).toEqual(
      withheld.map((_, index) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${index + 3}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("withholds a value written after or under the line that names it", () => {
    const data = planFor([
      "# Operations",
      "",
      "## Admin password",
      "Hunter-Owl-22 must be rotated every 90 days.",
      "",
      "## Staging",
      "The staging admin password must be",
      "Walrus-Kiwi-63 and it must be rotated quarterly.",
      "",
      "**Password:**",
      "",
      "Bison-Plum-85 must stay in the vault.",
      "",
      "## API tokens",
      "Tokens must be rotated monthly.",
      "The fallback must stay Teal-Crane-41 until May.",
      "",
      "## Authentication",
      "Sessions must expire after 30 minutes.",
    ]);

    const answer = JSON.stringify(data);
    for (const text of [
      "Hunter-Owl",
      "Walrus-Kiwi",
      "Bison-Plum",
      "Teal-Crane",
    ])
      expect(answer).not.toContain(text);
    for (const line of [4, 7, 8, 12, 16])
      expect(data.diagnostics).toContain(
        `Requirement needs authoring at docs/operations.md#L${line}: withheld (credential_like). Read the line there and record the rule without writing the credential value.`,
      );
    expect(
      (data.suppressedCandidates as Json[]).map((row) => row.sourcePath),
    ).toEqual(
      [3, 4, 7, 8, 12, 14, 15, 16].map((line) => `docs/operations.md#L${line}`),
    );
    // The rules that hold no value are planned or named for authoring.
    expect(answer).toContain("Sessions must expire after 30 minutes");
  });

  test("withholds a value under a Setext heading or past a comment", () => {
    const data = planFor([
      "# Ops",
      "",
      "Admin password",
      "==============",
      "Hunter-Owl-22 must be rotated every 90 days.",
      "",
      "Root password",
      "-------------",
      "",
      "Walrus-Kiwi-63 must be rotated weekly.",
      "",
      "Admin password:",
      "<!-- prettier-ignore -->",
      "Marlin-Fox-31 must be rotated every 90 days.",
    ]);

    const answer = JSON.stringify(data);
    for (const text of ["Hunter-Owl", "Walrus-Kiwi", "Marlin-Fox"])
      expect(answer).not.toContain(text);
    expect(
      (data.suppressedCandidates as Json[]).map((row) => row.sourcePath),
    ).toEqual([5, 10, 14].map((line) => `docs/operations.md#L${line}`));
  });

  test.each(["Design tokens", "Auth gateway"])(
    "plans ordinary rules under the heading %s",
    (heading) => {
      const rules = [
        "The service must run on postgres15 in every region.",
        "Builds must target ES2022 for the browser bundle.",
        "CI runners must use ubuntu22 images.",
        "Workers must run on m5.large instances.",
        "Hashes must be computed with SHA256 everywhere.",
        "Release notes must be published for v2.3.1.",
        "The first_pass stage must run before codegen.",
        "The PASS_THROUGH flag must be documented.",
      ];
      const data = planFor([`# ${heading}`, "", ...rules]);

      const answer = JSON.stringify(data);
      // A rule is planned, or named by its line in a diagnostic for authoring.
      for (const index of rules.keys())
        expect(answer).toContain(`docs/operations.md#L${index + 3}`);
      // The heading itself names a credential and is the one line withheld.
      expect(
        (data.suppressedCandidates as Json[]).map((row) => row.sourcePath),
      ).toEqual(["docs/operations.md#L1"]);
    },
  );

  test("withholds a versioned-looking password right after it is asked for", () => {
    const data = planFor([
      "# Ops",
      "",
      "Admin password:",
      "Welcome123 must be rotated monthly.",
      "",
      "## Staging password",
      "",
      "Summer2024 must be rotated monthly.",
      "",
      "The admin password is",
      "Letmein99 and it must be rotated.",
      "",
      "## Credentials",
      "### Staging",
      "Marlin-Fox-31 must be used for the staging admin.",
      "",
      "# Design tokens",
      "Builds must target ES2022 for the browser bundle.",
    ]);

    const answer = JSON.stringify(data);
    for (const text of ["Welcome123", "Summer2024", "Letmein99", "Marlin-Fox"])
      expect(answer).not.toContain(text);
    expect(
      (data.suppressedCandidates as Json[]).map((row) => row.sourcePath),
    ).toEqual(
      [4, 6, 8, 11, 13, 15, 17].map((line) => `docs/operations.md#L${line}`),
    );
    expect(answer).toContain("docs/operations.md#L18");
  });

  test("plans rules that name code, paths and model tokens", () => {
    const rules = [
      "The route must use requireAuth before the handler.",
      "Files under src/auth/ must have an owner.",
      "The auth middleware must run on every request.",
      "Runs must report output tokens and token usage.",
      "The token index must be rebuilt after each write.",
      "The KeyStore.rotate method must be covered.",
      "The record TEST-PIN must stay linked.",
      "The checkout must live in /root/kibi-run5 on runners.",
    ];
    const data = planFor(["# Platform", "", ...rules]);

    const answer = JSON.stringify(data);
    for (const index of rules.keys())
      expect(answer).toContain(`docs/operations.md#L${index + 3}`);
    expect(data.suppressedCandidates).toEqual([]);
  });

  test("makes no exception for a line that holds a value", () => {
    // Each pair is a line and the text of it that must appear nowhere.
    const withheld = [
      ["The adminPass must be Hunter-Owl-22 in staging.", "Hunter-Owl"],
      ["The dbPass setting must be Marlin-Fox-31.", "Marlin-Fox"],
      ["The smtpPass value should be Pelican-Jade-47.", "Pelican-Jade"],
      ["The httpAuth value must be Osprey-Tan-58.", "Osprey-Tan"],
      ["The basicAuth header must be Walrus-Kiwi-63.", "Walrus-Kiwi"],
      ["The Algolia search token must be Heron-Lime-74.", "Heron-Lime"],
      ["The HF model token must be Bison-Plum-85.", "Bison-Plum"],
      ["The cached token must be Yak-Fig-96 for CI.", "Yak-Fig"],
      ["The auth module secret must be Gnu-Rye-107.", "Gnu-Rye"],
      ["The auth flow must use Eel-Oat-118 as the shared value.", "Eel-Oat"],
      ["The masterPw must be Lynx-Corn-12.", "Lynx-Corn"],
      ["The jdbcPassword must be Moose-Rice-23.", "Moose-Rice"],
      ["The auth.json must hold Mole-Bean-34.", "Mole-Bean"],
      ["The v2 token must be Finch-Nut-56.", "Finch-Nut"],
      ["The App1 token must be set to Alder-Moth-6.", "Alder-Moth"],
      ["The proxyAuth must be Ember-Lynx-3.", "Ember-Lynx"],
      ["The input token must be Cardo-Rio-5.", "Cardo-Rio"],
    ] as const;
    const data = planFor(["# Config", "", ...withheld.map(([line]) => line)]);

    const answer = JSON.stringify(data);
    for (const [, text] of withheld) expect(answer).not.toContain(text);
    expect(data.suppressedCandidates).toEqual(
      withheld.map((_, index) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${index + 3}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("plans rules that name no credential", () => {
    const rules = [
      "Sessions must expire after one hour.",
      "The cache key must be sha256 of the URL.",
      "The partition key must be tenant42.",
      "The login endpoint must lock after five failed attempts.",
    ];
    const data = planFor(["# Security", "", ...rules]);

    // A rule with no strict reading is named in a diagnostic for authoring.
    const answer = JSON.stringify(data);
    for (const rule of rules) expect(answer).toContain(rule.slice(0, -1));
    expect(data.suppressedCandidates).toEqual([]);
  });
});
