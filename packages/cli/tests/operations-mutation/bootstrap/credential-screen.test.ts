import { describe, expect, it } from "bun:test";

import {
  credentialContextLines,
  credentialTableRows,
  looksLikeCredentialText,
} from "../../../src/operations/bootstrap/credential-screen.js";

// A line that names a credential is withheld whatever it says about it.
describe("looksLikeCredentialText", () => {
  it.each([
    "The HMAC key must be k3yk3yk3y.",
    "The key must be 0123456789abcdef0123456789abcdef.",
    "The API key must be rotated.",
    "The access key must be rotated.",
    "The secret key must be rotated.",
    "The private key must be rotated.",
    "The deploy key must be rotated.",
    "The signing key must be rotated.",
    "The encryption key must be rotated.",
    "The decryption key must be rotated.",
    "The SSH key must be rotated.",
    "The GPG key must be rotated.",
    "The PGP key must be rotated.",
    "The webhook key must be rotated.",
    "The master key must be rotated.",
    "The license key must be rotated.",
    "The admin key must be rotated.",
    "The service-account key must be rotated.",
    "The recovery key must be rotated.",
    "The auth key must be rotated.",
    "The authentication key must be rotated.",
    "The keypair must be rotated.",
    "The key pair must be rotated.",
    "The keyfile must be rotated.",
    "The keystore must be rotated.",
    "Use the deploy token ghp_8fK2mQ9xLr4Tz7Vb1Nc6Hd3Ws5Ja0Ye for staging.",
    "The mirror lives at https://deploy:hunter2pass@mirror.example.com/repo.",
    "The production database uses the password Winter2024! for the app user.",
    "The shared staging password is Tr0ub4dor&3, which everyone uses.",
    "Use Tr0ub4dor&3 as the shared password.",
    "The test API key sk_test_4eC39Hq works against the sandbox only.",
    "Builds call example.com/T0AB12CD/B9xY7zQ3kLm2Pq8RsT4v after tagging.",
    "The staging admin password is letmein.",
    "We set DB_PASS=Tr0ub4dor on the staging hosts.",
    "Export PASS=letmein before the run.",
    "Keep SIGNING_KEY=abcdef out of logs.",
    "Set api_key=abcdef in the file.",
    "## Admin password Zx9vQ2wE",
    "The admin console password must be Zx9vQ2wE77.",
    "The deploy service shall use the password letmein99 for uploads.",
    "ADR decision: admin password = Hh7788zzKK",
    "The password for the admin account is hunter22.",
    "The admin password for staging: hunter22",
    "Admin credentials are admin / hunter2 on test.",
    "Admin credentials are admin:hunter2 on test.",
    "The secret key hunter22x is shared.",
    "Log in with pass hunter22 today.",
    "Set the token to abc123XYZ for tests.",
    "The API token is abcdefgh.",
    "The signing secret: correcthorse",
    "Rotate AKIAIOSFODNN7EXAMPLE before release.",
    "The webhook uses a1b2c3d4e5f6g7h8i9j0k1l2 as its value.",
    "The password must be tiger for the demo.",
    'The shared password must be "letmein".',
    "The SSH passphrase must be opensesame.",
    "The password for the staging DB must be `blue-elephant-42`.",
    "The admin account must use the password correcthorsebattery.",
    "The password, which must stay private, is OrangeJuice99.",
    "The default credentials should be admin/admin123.",
    "Users should log in with admin / hunter2.",
    "The webhook signing secret should be whsec_a8f7c6d5e4b3.",
    "The PIN must be 4821.",
    "The API token must be abcdefghij for the sandbox.",
    "The service must authenticate with Bearer 9f8e7d6c5b4a3210ffee.",
    "The aws secret access key should be wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY.",
    "## Admin login admin pa55word",
    "The password must be swordfish.",
    "The passcode must be swordfish.",
    "The API key shall be abcdefghijkl for tests.",
    "The client secret must be set to topsecretvalue.",
    "Set the root password to hunter2.",
    "Use letmein as the admin password.",
    "Use correcthorse as the password.",
    "The guest login is guest / welcome.",
    "The password is monkey.",
    'The secret should be "swordfish".',
    "Sign in with admin:swordfish1.",
    "Passphrase must be purple monkey dishwasher.",
    "Connect with passphrase opensesame.",
    "Send Authorization: Bearer 9f8e7d6c5b4a3210ffee with each call.",
    "The PIN shall be set to 4821.",
    "Mot de passe must be Soleil.",
    "The password must be 12345678.",
    "The password must be tiger!",
    "The Postgres superuser password is to remain sunflower.",
    "Operators authenticate to the console with the passcode mango-tango.",
    "RabbitMQ credentials: guest / guest.",
    "The SFTP password shall match Orchid.",
    "Set the passphrase to correct horse battery staple.",
    "The kiosk PIN is permanently 2580.",
    "Our staging API key equals demo-key-please.",
    "Sign in to Kibana using elastic / changeme.",
    "The vault unseal secret must always be nightingale.",
    "The break-glass account password: `Umbrella`.",
    "The password must be: bluebird",
    "The admin password must be hunter-two.",
    "The Grafana admin password must be grafana-admin.",
    "The encryption passphrase must be the quick brown fox.",
    "The MinIO credentials must be minioadmin / minioadmin.",
    "The Jenkins admin password should remain jenkins.",
    "MySQL root must be set to rootroot.",
    "Engineers must log in as root with toor.",
    "The database user app must authenticate with AppPass2024.",
    "Grafana must use admin:admin as its login.",
    "The VPN shared secret must be KiwiMango#7.",
    "The Redis requirepass must be r3dis-local.",
    "The default admin user must be admin with password Welcome123!.",
    "The service account must use password Spring2025 until rotation.",
    "On-call engineers should use the break-glass password glass-breaker-9.",
    "The keystore password must be changeit.",
    "Keystore passwords must be changeit.",
    "The default PIN must be set to 0000.",
    "The client secret must be e3b0c44298fc1c149afbf4c8996fb924 for local.",
    "The Slack bot token must be xoxb-1234567890-abcdefghij.",
    "The Stripe key must be sk_test_4eC39Hq.",
    "The SMTP password must be mailpass in dev.",
    "The admin password must equal Pa55.",
    'The password must be "swordfish".',
    "Password must be swordfish.",
    "The JWT secret must be supersecretjwt in tests.",
    "The Wi-Fi network must use the passphrase guestwifi2024.",
    "The API key must be abcdef for the mock.",
    "The password of the admin account must be Bluebird.",
    "The deploy key passphrase should be deploykey.",
    "The password was changed to Zx9vQ2wE.",
    "The Pin number is 9999.",
    "The pin code is 1234.",
    "The PIN is 2580.",
    "The API key is 1234567890.",
    "The password must be rotated.",
    "The access key must be read-only for CI jobs.",
    "The PIN must be numeric and six digits long.",
    "The admin password must be set during first boot.",
    "The signing key must be Ed25519.",
    "Session tokens must use SHA-256.",
    "The webhook token must be letmein for local testing.",
    'The encryption key must be "thisisnotsecure".',
    "The client secret must be copied as-is: d8f2kq9vz3.",
    "The SA password must be Your_password123 for SQL Server.",
    "The vault token should be root in dev mode.",
    "### Default user `admin`, password `admin`",
    "## Wi-Fi: Guest-Office / coffee4all",
    "## Vault dev token: root",
    "## Shared login (ops / Opsteam1)",
    "Developers must log in to Grafana using admin and admin.",
    "To log in to the Jenkins box use jenkins:jenkins.",
    "Set the clientSecret field to the issued value.",
    "Every apiKeys entry must be listed.",
    "The mot de passe must be changed.",
    "The mirror account uses pw: x for uploads.",
    "Staging terminals accept PIN 4821 for the operator.",
    "Send the header Authorization: Basic abc to it.",
    "Connect to postgres://app:s3cr3t@localhost/app for tests.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The commit 3c46c2c6a1b2c3d4e5f60718293a4b5c6d7e8f90 must stay.",
    "The packages (`@getkibi/swipl-linux-x64-gnu`, `@getkibi/swipl-darwin-arm64`) must be populated.",
    "The test file must be a `*.test.*` file, run with `bun test <file> -t <title>`.",
    "The server MUST support stdio. [discourse](https://swi-prolog.discourse.group/t/scaling/380)",
    "Arc pass: 18/18 versus 17/18 overall.",
    "Audit invoices must be retained for 365 days.",
    "Sessions must expire after one hour.",
    "The cache key must be sha256 of the URL.",
    "The partition key must be tenant42.",
    "The idempotency key must be uuid4 formatted.",
    "The primaryKey column must never be null.",
    "Each map key and lookup key must be lowercase.",
    "Users must enable two-factor authentication before accessing admin pages.",
    "The login endpoint must lock the account after five failed attempts.",
    "Login sessions must expire after 30 minutes of inactivity.",
    "Clients must implement OAuth and the authentication flow.",
    "Pin the version in package.json before publishing.",
    "The GPIO pin = 13 drives the status light on boards.",
    "symbol SYM-login-handler constrained_by adr ADR-auth-login-storage",
    // "key" needs a credential word before it; a written key value is caught by
    // its issued format or as a long random run.
    "The claim key must name a claim.",
    "Every property key must be listed once.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText at the edges of each pattern", () => {
  it.each([
    "Keep the key file beside it.",
    "Keep the key store beside it.",
    "Send it as Authorization : Basic.",
    "Read the pin code 1234",
    "The mirror has pw : x",
    "Then set PASS = x",
    "key = abc1",
    "## key: abc1",
    "  key: abc1",
    "Setup.key = abc1",
    "Setup. key = abc1",
    "Use the  key is abc1",
    "The key: abc1",
    "The keys are abc1",
    "The key for the dev bucket is abc1",
    "The key for  dev is abc1",
    "The key for dev: abc1",
    "The key of dev is abc1",
    'The key is "open sesame"',
    "The key is `sesame`",
    "The key is *abc1*",
    "The key is  abc1",
    "The key is the abc1",
    "The key is the  abc1",
    "The key is pa$word",
    "The key was deadbeefdeadbeef",
    "The key must equal abc1",
    "The key should be abc1",
    "The key shall be abc1",
    "The key is set to abc1",
    "The key set to abc1",
    "The key must be set to abc1",
    "Sign-in-as admin / x.",
    "Keep root set  to toor.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The key rotation period is 90 days.",
    "Press the key to continue.",
    "The key is rotated yearly.",
    "The key is a copy.",
    "Each pin code has 2 parts.",
    "Sign in within 30 days.",
    "Sign in after 2000 attempts.",
    "Sign in and continue reading there.",
    "See login-handler: a1/b2 for details.",
    "Use a | b | admin | in prose.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });

  // Fake keys of the shortest issued length, and one character short of it.
  // They are put together here so that no scanner reads this file as a leak.
  const a = (count: number) => "a".repeat(count);
  it.each([
    `sk_live_${a(6)}`,
    `rk_test_${a(6)}`,
    `gh${"p"}_${a(16)}`,
    `github_${"pat"}_${a(20)}`,
    `AKIA${"A".repeat(16)}`,
    `xox${"b"}-${a(10)}`,
    `eyJ${a(8)}.${a(8)}.${a(8)}`,
  ])("withholds the issued key %s", (key) => {
    expect(looksLikeCredentialText(`Send ${key} along.`)).toBe(true);
  });

  it.each([
    `sk_live_${a(5)}`,
    `gh${"p"}_${a(15)}`,
    `github_${"pat"}_${a(19)}`,
    `AKIA${"A".repeat(15)}`,
    `xox${"b"}-${a(9)}`,
    `eyJ${a(7)}.${a(8)}.${a(8)}`,
    `eyJ${a(8)}.${a(7)}.${a(8)}`,
    `eyJ${a(8)}.${a(8)}.${a(7)}`,
  ])("keeps %s, which is too short to be a key", (key) => {
    expect(looksLikeCredentialText(`Send ${key} along.`)).toBe(false);
  });

  // [what the run is, the run, whether it reads as a key]
  it.each([
    ["twenty letters and digits", "q7w8e9r0tyuiopasdfgh", true],
    ["nineteen of them", "q7w8e9r0tyuiopasdfg", false],
    ["sixteen in both cases", "Q7w8E9r0TyUiOpAs", true],
    ["fifteen in both cases", "Q7w8E9r0TyUiOpA", false],
    ["sixteen in lower case", "q7w8e9r0tyuiopas", false],
    ["sixteen in upper case", "Q7W8E9R0TYUIOPAS", false],
    ["letters only", "qwertyuiopasdfghjklz", false],
    ["digits in one place", "qwertyuiopasdfghjk12", false],
    ["an entropy of exactly 3.5", "A1A1bbccd2efgh3i", true],
    ["an entropy under 3.5", "q1q1q1q1q1q1q1q1q1q1", false],
  ])("judges a run of %s", (_what, run, reads) => {
    expect(looksLikeCredentialText(`Send ${run} along.`)).toBe(reads);
  });

  it.each([
    "Pinned as sha512-q7w8e9r0tyuiopasdfghq7w8 in the lock file.",
    "Pinned as sha512-q7w8e9r0tyuiopasdfghq7w8== in the lock file.",
  ])("keeps a published digest: %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText across spellings and languages", () => {
  it.each([
    "The pass word must be x.",
    "The pass-word must be x.",
    "The pass_wd must be x.",
    "The pass phrase must be wandering albatross.",
    "The pass-phrase must be drifting lantern.",
    "The passcode must rotate.",
    "The key phrase must be x.",
    "The key-phrase must be x.",
    "The keyphrases must be x.",
    "The one time code must be x.",
    "The one-time password must be x.",
    "The user/pass must be x.",
    "The user : pass must be x.",
    "The userpass requirepass must be x.",
    "The cred must be x.",
    "Admin creds: x",
    "The credential must be x.",
    "Das Passwort muss x sein.",
    "Das Passwört muss x sein.",
    "Das Adminpasswoert muss x sein.",
    "Kennwort: x",
    "La Contraseña del admin",
    "La contraseña (decomposed) x".normalize("NFD"),
    "Het wachtwoord moet x zijn.",
    "Hasło musi być x.",
    "haslo: x",
    "Lösenord: x",
    "Adgangskode: x",
    "Salasana: x",
    "Пароль: x",
    "パスワード: x",
    "密码: x",
    "密碼: x",
    "비밀번호: x",
    "Şifre: x",
    "A senha deve ser x.",
    "La parola d'ordine: x",
    "La clave es girasol.",
    "La clave debe ser girasol.",
    "Clave: girasol",
    "Clave del panel = girasol",
    "La clave del panel 42",
    'La clave "girasol"',
    "La clave 'girasol'",
    "La clave `girasol`",
    "ｐａｓｓｗｏｒｄ: x",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The compass words must be drawn.",
    "The accredited labs must report.",
    "The incredible speed must hold.",
    "The sacred text must render.",
    "The secretary must sign.",
    "Unsenha must be parsed.",
    "The aparola field must be parsed.",
    "The conclave is 4 days long.",
    "The claves must keep time: 4.",
    "La clave del diseño debe quedar clara.",
    "La clave debe servirse fria.",
    "La clave del diseño: clara".replace(":", " y"),
    "The claveX must be 4.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText and written account pairs", () => {
  it.each([
    "The default admin should be admin:Ferrous-Quill-7.",
    "The default user must be admin with Opal-Fjord-2.",
    "The administrator is ops / v9x.",
    "The service account is bot:**x#1**",
    "The service-account is bot:x$",
    "The service_account is bot:x%",
    "The serviceaccount is bot:x^",
    "The admin is ops:x+",
    "The admin is ops:x=",
    "The admin is ops:x~",
    "The admin is ops and Opal9.",
    'The admin is ops with "Opal9".',
    "The admin is ops with  'Opal-'9.".replace("'9", "9'"),
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    // No account word, or one only inside a longer word.
    "The ratio is width:16.",
    "The superuser-less adminx is ops:x9.",
    "The username is width:16.",
    "The xroot is width:16.",
    // The second half has no digit or symbol.
    "The admin must pick read:write.",
    "The user must choose light / dark.",
    "The user must see the list with filters.",
    "The user must see name and title.",
    // After "with" or "and" the second half also needs a letter.
    "The user must pick between 10 and 100.",
    "The user must retry with 3 attempts.",
    // Nothing before the pair to be its first half.
    "The user waits 5 : 4",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("credentialTableRows", () => {
  const rows = (lines: readonly string[]) => [...credentialTableRows(lines)];

  it.each([
    "| user | pass |",
    "| Username | PW | must |",
    "| user name | pass |",
    "| user-name | pw |",
    "| Logins | pass |",
    "| account | Password |",
    "| accounts | Kennwort |",
    "| login | credential |",
  ])("takes every body row under %s", (header) => {
    expect(
      rows([header, "|---|---|", "| ops | a |", "| dev | b |", "", "| c |"]),
    ).toStrictEqual([2, 3]);
  });

  it.each([
    "|---|---|",
    "---|---",
    "| :--- | ---: |",
    "  |:-:|:-:|",
    "|--|--| ",
    "| --- | ---",
  ])("reads %j as the divider", (divider) => {
    expect(rows(["user | pass", divider, "ops | a"])).toStrictEqual([2]);
  });

  it.each([
    ["no account column", "| superuser | pass |", "|---|---|"],
    ["no password column", "| user | passenger |", "|---|---|"],
    ["a longer account word", "| userx | pass |", "|---|---|"],
    ["a longer password word", "| user | bypass |", "|---|---|"],
    ["no divider", "| user | pass |", "| ops | a |"],
    ["text before the divider", "| user | pass |", "x |---|---|"],
    ["text after the divider", "| user | pass |", "|---|---| x"],
    ["a divider without a pipe", "user pass", "---"],
  ])("takes no row from a table with %s", (_, header, divider) => {
    expect(rows([header, divider, "| ops | a |"])).toStrictEqual([]);
  });

  it("takes nothing from a divider on the first line", () => {
    expect(rows(["|---|---|", "| user | pass |"])).toStrictEqual([]);
  });
});

describe("looksLikeCredentialText and spaced account pairs", () => {
  it.each([
    "The default admin should be admin: Ferrous-Quill-7.",
    "The administrator: x9",
    "For root : x! only",
    "The user / x9",
    "The service account: x@",
    "The service-account: x#",
    "The service_account: x$",
    "The serviceaccount: x%",
    "**admin**: x^",
    "`admin`: x&",
    '"admin": x+',
    "_admin_: x=",
    "admin:  **x~**",
    "For user ops: x9",
    "For user  `ops`: x9",
    "For root **ops** : 'x9'",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The page must see: 5 items.",
    "The user must see: 5 items.",
    "The user must see the list: 5 items.",
    "The superadminx: 5 items.",
    "The xadmin: 5 items.",
    "The admins: 5 items.",
    "The admin: read only.",
    "The admin ops 5: none.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("credentialTableRows in other languages", () => {
  it.each([
    "| Benutzer | Passwort |",
    "| Benutzername | Kennwort |",
    "| Usuario | Clave |",
    "| Usuarios | Contraseña |",
    "| Usuário | Senha |",
    "| Utilisateur | Mot de passe |",
    "| Utente | Parola |",
    "| Utenti | pass |",
    "| Gebruiker | Wachtwoord |",
    "| Użytkownik | Hasło |",
    "| Użytkownicy | pass |",
    "| Användare | Lösenord |",
    "| Käyttäjä | Salasana |",
    "| Käyttäjä | Salasana |".normalize("NFD"),
    "| Пользователь | Пароль |",
    "| ユーザー | パスワード |",
    "| 管理用ユーザ | pass |",
    "| 管理员用户 | 密码 |",
    "| 用戶 | 密碼 |",
    "| 관리자사용자 | 비밀번호 |",
    "| Kullanıcı | Şifre |",
    "| user | clave |",
  ])("takes the body rows under %s", (header) => {
    expect([
      ...credentialTableRows([header, "|---|---|", "| ops | a |"]),
    ]).toStrictEqual([2]);
  });

  it.each([
    "| Mitbenutzer | pass |",
    "| Benutzer | Rolle |",
    "| user | claves |",
    "| user | conclave |",
  ])("takes no row under %s", (header) => {
    expect([
      ...credentialTableRows([header, "|---|---|", "| ops | a |"]),
    ]).toStrictEqual([]);
  });
});

describe("looksLikeCredentialText: which written pairs count", () => {
  it.each([
    // The first half is an account's name.
    "root: x9",
    "superuser / x9",
    "guest/x9",
    "login x9y:z is not it, but smtp_user / Crane15 is",
    "billing-admin: x9",
    "xx_login: x9",
    // It follows a word for an account.
    "The superuser must be elastic / Wake62.",
    "The operator account should be kibana / Gale8.",
    "The viewer account must be viewer / Rook25.",
    "Superuser — elastic / Wake62",
    "Superuser - elastic / Wake62",
    "Superuser – elastic / Wake62",
    "Superuser = elastic / Wake62",
    "Superuser: elastic / Wake62",
    "Logins as elastic / Wake62",
    "Credentials are elastic / Wake62",
    "The login shall be elastic / Wake62.",
    "The login will be elastic / Wake62.",
    "The `login` **is** `elastic` / `Wake62`.",
    "Accounts elastic / Wake62",
    "ROOT IS elastic / Wake62",
    // Or follows signing in "as".
    "Reached as uploader using Finch6.",
    "It is logged in as uploader with Finch6.",
    "It logs in as uploader and Finch6.",
    "Signed in as uploader / Finch6.",
    "Sign in as uploader / Finch6.",
    "Engineers ssh as uploader / Finch6.",
    "Engineers ssh in as uploader / Finch6.",
    "Engineers sshed-in as uploader / Finch6.",
    // Letters only, after signing in or on a login line.
    "The console must be reached as root / calvin.",
    "Engineers ssh in as admin:toor",
    "REACHED AS root / calvin",
    "The default must stay ubnt/ubnt on the bench.",
    "Credentials: ubnt : UBNT",
    // Trailing punctuation does not make it a port or a version.
    "root / Wake62?",
    "root / Wake62...",
    "root / Wake62]",
    "root / Wake62>",
    // Only a whole port, version, measure or tag is not a secret.
    "root: 123456",
    "root: 2.1x!",
    "root: 30seconds",
    "root: 20-Alpine9",
    "root: 9=x",
    "root: v2x",
    "root: 1.2.3+b!",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    // Neither an account's name nor after a word for one.
    "The default: 100",
    "(default: 2000ms)",
    "The default timeout should be 30s/60s for read/write.",
    "The default ports must be http/8080 and https/8443.",
    "The user agent must be kibi/2.1.",
    "The default image must be node:20-alpine.",
    "The admin service must listen on localhost:9090.",
    "The user service should call the billing API with retries=3.",
    "The default compose file must pin postgres:16.2.",
    "The admin API must be served under /api/v2.",
    "The service account must have roles/viewer on the project.",
    "The service must run as user 1000:1000.",
    // A second half that is not a secret.
    "root: 80",
    "root: 65535",
    "root: v2",
    "root: 2.1",
    "root: v1.2.3-rc.1",
    "root: 1.2+build",
    "root: 2000ms",
    "root: 30s",
    "root: 5m",
    "root: 2h",
    "root: 7d",
    "root: 3x",
    "root: 99%",
    "root: 1.5gb",
    "root: 10MiB",
    "root: 20-alpine",
    "root: 3.19-slim.bookworm",
    "root: retries=3",
    "root: /srv/app2",
    "root: src/v2",
    "root: 80.",
    "root: 80...",
    "root: v12",
    "root: 10.2",
    "root: 2.10",
    "root: 1.25gb",
    "root: retries=30",
    "The bench stays admin/admin.",
    // Letters only, with no sign-in and no matching pair.
    "root / calvin",
    "Reached as uploader / calvin.",
    "Reached as root and calvin.",
    "Accounts are read/write.",
    "The default must stay read/write.",
    "The default must stay ab/ab.",
    "The default must stay ubnt and ubnt.",
    "Ssh in as root and reboot.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText and further credential words", () => {
  it.each([
    "The passkey must be x.",
    "The pass key must be x.",
    "The WPA2 PSK must be x.",
    "The PSKs rotate.",
    "A pre-shared key.",
    "A preshared key.",
    "The wallet seed phrase.",
    "The recovery_phrase.",
    "The mnemonic.",
    "The TOTP backup codes.",
    "A recovery-code.",
    "The htpasswd entry.",
    "The door code must be 7319.",
    "The gate code.",
    "The alarm-code.",
    "The keypad code.",
    "The safe combination.",
    "The bind pw is x.",
    "The bindpw x.",
    "Leave it at changeme.",
    "Use pw Swan3 here.",
    'Use PW "Swan9" here.',
    "Use pw  'x!' here.",
    "The hook https://hooks.slack.com/services/T0001/B0002/XyZaBcDeFg.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The app should read the `pw` field from the sealed config.",
    "Use xpw Swan3 here.",
    "Use pw here.",
    "The upsk value.",
    "The door codes are documented.".replace("door codes", "barcodes"),
    "The hooks.slack.com/services/short path.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText: ordinary lines beside account words", () => {
  it.each([
    "| Keycloak | admin | must be set to keycloak |",
    "| RabbitMQ | guest | guest |",
    "Sign in and type hunter22 there.",
    "Sign in and type 22hunter there.",
    "Currently the login is swordfish",
    "Currently the login,  is swordfish",
    "Signin and type hunter22.",
    "Join the wifi and type hunter22.",
    "  | a | admin | b |",
    "|admin|x|",
    "|  admin  |  x  |",
    "account:x9",
    "The login stays pi/pi.",
    "The default must stay admin/admin.",
    "The default must stay admin/ADMIN.",
    "root: x9.1",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });

  it.each(["The default must stay admin/toor.", "The bench stays ubnt/ubnt."])(
    "withholds the stock password in %s",
    (line) => {
      expect(looksLikeCredentialText(line)).toBe(true);
    },
  );
});

describe("looksLikeCredentialText: signing in and setting values", () => {
  it.each([
    "Grafana root must be set to Zq81mX.",
    "The admin must be set to abc123def!",
    "Superuser set to `demo1234`.",
    "The login is operator7.",
    "login = admin",
    "The staging login is coffee4all.",
    "Users log in with demo / demo1234.",
    "Sign in: ops / Opsteam1.",
    "Wi-Fi: Guest-Office / coffee4all",
    "The user app must authenticate with AppPass2024.",
    "The guest Wi-Fi must be joined using Lantern-Moss-44.",
    "Log in with pass hunter22 today.",
    "Log in using pw hunter22 today.",
    "Admin login admin pa55word",
    "Login root `Pa55word`.",
    "The test login must be qa@example.com and Plover-Ash-29.",
    "Log in using admin and admin.",
    "Sign in with admin and ADMIN.",
    "The guest login is guest / welcome.",
    "Credentials are root / calvin.",
    "The service account: x@y",
    "The service_account: toor",
    "MySQL root must be set to rootroot.",
    "Seed it with adminadmin.",
    "The appliance ships ubnt / ubnt.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The root logger level must be set to WARN in production.",
    "The admin port must be set to 9443 on every node.",
    "The root volume size must be set to 50 GiB.",
    "The superuser reserved blocks must be set to 1 percent.",
    "The sysroot must be set to Zq81mX.",
    "Root must be set to admin:2024-06-01.",
    "The login page must load in under 200ms on a cold cache.",
    "Users must sign in with SSO via Okta.",
    "The gateway must authenticate requests using mTLS.",
    "The gateway must authenticate using TLSv1.3 only.",
    "Users must sign in with OAuth2.",
    "The Wi-Fi module must support 802.11ax.",
    "The sign-in page should be localized via i18n/en.json.",
    "Admins must sign in with WebAuthn.",
    "Ship it with Zq81mX.",
    "Login is described in Zq81mX.",
    "The relogin = x flag.",
    "Files under /srv must be owned by root:root by default.",
    "By default the container must run as node:node.",
    "The default owner of /var/lib/app must be app:app.",
    "The default login shell must be /bin/bash.",
    "Account: acme-prod-01 must be used for production billing.",
    "The admin image tag must be admin:2024-06-01 in staging.",
    "The admin image tag must be admin:20240601 in staging.",
    "The admin image must be admin:git-3f2a9c1 after each merge.",
    "The admin image must be admin:3f2a9c1 after each merge.",
    "The admin user must be created with helm3.",
    "The admin user must be created with python3.",
    "The user service image must be user:20240601-abc123.",
    "The login admin helm3.",
    "The login admin Toolbox.",
    "Sign in as admin and reboot.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText: the edges of signing in and strength", () => {
  it.each([
    "Signin admin Zq81mX.",
    "The wifi admin Zq81mX.",
    "Sign-in-as admin Zq81mX.",
    "The login  is  operator7.",
    "Then root set  to  Zq81mX.",
    "Log in using  Zq81mX.",
    "Log in with pass  hunter22.",
    "Log in as admin  pa55word.",
    "root: 1234567",
    "root: cargo1",
    "root: go1abc!",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The login-box admin Zq81mX.",
    "The service account in the zone: x9",
    "root: TLSv12.1",
    "root: TLSv1.2.3",
    "root: TLSv1.25",
    "root: 12abcde",
    "root: abc1234",
    "root: python12",
    "Then root set to WARNING.",
    "Then root set to 1234567.",
    "Ship it with Zq81mX, then log in.",
    "Log in to stage and Zq81mX.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText: the shortest strong secret", () => {
  it("counts a set value from six characters", () => {
    expect(looksLikeCredentialText("Then root set to Zq81m.")).toBe(false);
    expect(looksLikeCredentialText("Then root set to Zq81mX.")).toBe(true);
  });
});

describe("looksLikeCredentialText: accounts joined to a value by a word", () => {
  it.each([
    "Admins deploy with k8s.",
    "Users frobnicate with Zq81mX.",
    "Users work with S3.",
    "The admin basis deploy with k8s.",
    "The user is, then, deploy with k8s.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });

  it.each([
    "The admin is ops and Zq81.",
    "The admins are ops and Zq81.",
    "The admin must be ops with Zq81.",
    "The account: ops with Zq81.",
    "The account = **ops** with Zq81.",
    "The account - `ops` with Zq81.",
    "Admin ops / Zq81.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });
});

describe("looksLikeCredentialText: words that have other uses", () => {
  it.each([
    "login = admin",
    "login = probeadmin",
    "logon=ROOT",
    "login = 'x9y8z7'",
    "The login=hunter22 line.",
    "pwd: x",
    "PWD = x",
    "Pwd is x",
    "`pwd`: x",
    "DB_PWD=x",
    "Admin pwd Ember-Coot-63",
    "The pwd `Ember-Coot-63`.",
    "The pwd for the lab should be Lantern-Moss-5.",
    "The pwd to set to Lantern5x today.",
    "The HMAC key must rotate.",
    "The hmac-key must rotate.",
    "An Hmac seed.",
    "The HMAC_KEY must rotate.",
    "The hmacKey must rotate.",
    "session key: abc123XYZ",
    "The client key must be abc123XYZ.",
    "root_seed = abc123",
    "The session key is 'abc123'.",
    "client keys should be set to abc123",
    "The session key abc123XYZ.",
    "root: Events2024",
    "root: eu-West-1",
    "root: x.y.Z9-abc",
    "root: Backups-2024",
    "root set to abc123X",
    "root set to Ab1cde",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "Users sign in with GitHub/GitLab.",
    "The app redirects to Dashboard/Overview.",
    "Login supports TOTP / WebAuthn.",
    "root set to 'PaSswyrd'.",
    "root: eu-west-1",
    "root: us-gov-east-1",
    "root: backups-2024",
    "root: old-backups-1999",
    "root: events-v2",
    "root: console-v2",
    "root: disk-500G",
    "root: data-disk-10Gib",
    "root: 42:profile",
    "root: a.b:c-d",
    "The admin flag must be set to EnableAudit2.",
    "The root mode must be set to enableAudit2.",
    "login=enabled",
    "The login = sso flag.",
    "login = sso",
    "Do not depend on `pwd` being the root.",
    "Run pwd -P first.",
    "The cwd: x",
    "The Mac key bindings.",
    "The MAC key column.",
    "The XHMAC key.",
    "The hmacs keyboard.",
    "The client key column must stay unique.",
    "The session key order.",
    "The root key of the document is `data`.",
    "The xsession key: abc123XYZ.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });

  it("takes the rows under a header of users and a pwd", () => {
    expect([
      ...credentialTableRows(["| User | Pwd |", "|---|---|", "| ops | a |"]),
    ]).toStrictEqual([2]);
  });
});

describe("looksLikeCredentialText: what a word of other uses is given", () => {
  it.each([
    "The HMACkey must rotate.",
    "root set to 1EnableAudit2",
    "root set to EnableAudit2x",
    "session keys abc123XYZ",
    "The pwd was rotated; it is Ab1cde.",
    "The session key for the app is Ab1cde.",
    "session key = Ab1cde",
    "client key: Ab1cde",
    "The pwd should be set  to Ab1cde.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The relogin = admin flag.",
    "The login = sso for the admin.",
    "root set to EnableAuditMode2",
    "root set to EnableAudit22",
    "The pwdx Ab1cde.",
    "The xpwd Ab1cde.",
    "The session keyx Ab1cde.",
    "The xsession key Ab1cde.",
    "The session key this Ab1cde.",
    "The session key reset to Ab1cde.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("looksLikeCredentialText: resource names and capitals", () => {
  it.each([
    "The PWD Ab1cde.",
    "A Session Key Ab1cde.",
    "root: ab:cd!9",
    "root set to ab:cd12!x",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each(["root: events-v12", "root: 42:profile:v2", "root: nginx:1.25x"])(
    "keeps %s",
    (line) => {
      expect(looksLikeCredentialText(line)).toBe(false);
    },
  );
});

describe("looksLikeCredentialText: URL passwords, PASS names and Wi-Fi keys", () => {
  it.each([
    "The cache must use redis://:Marlin-Fox-31@cache:6379",
    "The cache must use rediss://:Moose-Rice-23@cache.internal:6380/0",
    "The DB_PASS variable must be Pelican-Jade-47.",
    "Set MQTT1_PASS before start.",
    "The db_pass is Osprey-Tan-58",
    "Set PASS_WORD before start.",
    "The pass for the jumpbox must be Osprey-Tan-58.",
    "Jumpbox pass: Osprey-Tan-58",
    "Jumpbox pass = **Osprey-Tan-58**",
    "Jumpbox pass set to `Osprey-Tan-58`",
    "Jumpbox pass set  to 'Osprey-Tan-58'",
    "Jumpbox Pass is _Osprey-Tan-58",
    "The Wi-Fi key must be rotated.",
    "The WiFi key must be rotated.",
    "The wi fi key must be rotated.",
    "The WPA key must be rotated.",
    "The WPA2 key must be rotated.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "All tests must pass.",
    "All tests must pass on node18.",
    "The check must pass before the version is bumped.",
    "The request must pass through oauth2-proxy.",
    "A pass-through is Osprey-Tan-58.",
    "A two-pass: Osprey-Tan-58",
    "The first_pass stage must run before codegen.",
    "The PASS_THROUGH flag must be documented.",
    "Set PASS_FILE before start.",
    "Set DB_PASS_FILE before start.",
    "Set DB_PASSED before start.",
    "The compass is Osprey-Tan-58.",
    "The pass_count must grow.",
    "The XPASS_A marker must stay.",
    "The db_passed flag must stay.",
    "The pass is EnableAudit.",
    "See http://:8080 for the port.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});

describe("credentialContextLines", () => {
  const held = (...lines: string[]) => [...credentialContextLines(lines)];
  const value = "Use Bison-Plum-85 here.";

  it("reads the first block under a heading that names a credential", () => {
    expect(held("## Admin password", value)).toEqual([1]);
    expect(held("  ## Admin password", "", "", "Intro.", value)).toEqual([4]);
    expect(held("## Admin password", "Intro.", "Intro.", value)).toEqual([3]);
    expect(held("## Admin password", "Intro.", "", value)).toEqual([]);
    expect(held("## Admin password", "Intro.", "  ", value)).toEqual([]);
    expect(held("## Admin password", "Intro.", "## Other", value)).toEqual([]);
    expect(held("## Admin password", "## Other", "Intro.", value)).toEqual([]);
    expect(
      held("## Admin password", "Intro.", "## Zone Bison-Plum-85"),
    ).toEqual([]);
    expect(held("## Admin password", "## Bison-Plum-85")).toEqual([1]);
    expect(held("## Authentication", value)).toEqual([]);
  });

  it.each([
    "Hunter-Owl-22",
    "Walrus-Kiwi-63",
    "(Bison-Plum-85)",
    "value=Bison-Plum-85",
    "`Bison-Plum-85`",
    "'Bison-Plum-85',",
    '"Bison-Plum-85";',
    "|Bison-Plum-85|",
    "**Bison-Plum-85**",
    "<Bison-Plum-85>",
    "{Bison-Plum-85}",
    "[Bison-Plum-85]",
    "Ｂison-Plum-85",
    "Tr0ub4dor",
    "Zx9vQ2wE77",
    "Eel_Oat_118",
    "owl-22",
  ])("reads %s as a password under the heading", (word) => {
    expect(held("## Admin password", "Intro.", word)).toEqual([2]);
  });

  it.each([
    "postgres15",
    "ES2022",
    "ubuntu22",
    "gray900",
    "node18",
    "SHA256",
    "AES256",
    "WPA3",
    "SHA-256",
    "AES-256-GCM",
    "m5.large",
    "db.t3.micro",
    "c6g.2xlarge",
    "v2.3.1",
    "ubuntu-22.04",
    "python3.11",
    "802.11ax",
    "argon2id",
    "argon2i",
    "argon2",
    "m5.12xlarge",
    "ab5.large",
    "m55.large",
    "apache-tomcat-9.0",
    "release-v2.3",
    "ubuntu-22.04lts",
    "ubuntu-2.3.1",
    "1.2.3rc",
    "ISO-8601-1",
    "EnableAudit2",
    "docs/setup2",
    "minutes",
  ])("reads %s as no password", (word) => {
    expect(held("## Admin password", "Intro.", `Run it on ${word}.`)).toEqual(
      [],
    );
  });

  it.each([
    "xm5.large-Ab1",
    "Ab1-m5.large",
    "Ab1!postgres15",
    "postgres15!Ab",
    "Ab1!SHA-256",
    "SHA-256!Ab1",
  ])("reads %s, which only holds a name, as a password", (word) => {
    expect(held("## Admin password", word)).toEqual([1]);
  });

  it("holds the line after a label or an unended sentence", () => {
    expect(held("**Password:**", value)).toEqual([1]);
    expect(held("**Password:**", "", "  ", value)).toEqual([3]);
    expect(held("The admin password must be", value)).toEqual([1]);
    expect(
      held("The admin password must be", "Walrus-Kiwi-63 and then", value),
    ).toEqual([1, 2]);
    expect(
      held("The password is", "Walrus-Kiwi-63 for the token", value),
    ).toEqual([1, 2]);
  });

  it.each(["<!-- prettier-ignore -->", "  <!---->  "])(
    "carries over the comment %s",
    (comment) => {
      expect(held("Admin password:", comment, value)).toEqual([2]);
    },
  );

  it("holds a comment that carries the value, and reads no other as one", () => {
    expect(held("Admin password:", "<!-- Bison-Plum-85 -->", value)).toEqual([
      1, 2,
    ]);
    expect(held("Admin password:", "Done. <!-- x -->", value)).toEqual([]);
    expect(held("Admin password:", "<!-- x --> Done.", value)).toEqual([]);
  });

  it.each(["==============", "---", "=", "-", "  ---  "])(
    "reads a text line over %s as a heading",
    (underline) => {
      expect(held("Admin password.", underline, "Intro.", value)).toEqual([3]);
      expect(held("Admin password", underline, "", value)).toEqual([3]);
      expect(held("Admin password", underline, "Intro.", "", value)).toEqual(
        [],
      );
    },
  );

  it("ends a block at a Setext heading that names nothing", () => {
    expect(held("## Admin password", "Other", "---", value)).toEqual([]);
    expect(
      held("## Admin password", "Intro.", "Zone Bison-Plum-85", "==="),
    ).toEqual([]);
  });

  it.each([
    "- Admin password.",
    "* Admin password.",
    "+ Admin password.",
    "> Admin password.",
    "  | Admin password.",
  ])("takes %s over a rule line for no heading", (line) => {
    expect(held(line, "---", value)).toEqual([]);
  });

  it.each(["--- -", "=== x", "x ---", "-=-"])(
    "takes %s for no underline",
    (line) => {
      expect(held("Admin password.", line, value)).toEqual([]);
    },
  );

  it("reads a Setext heading whose text holds a mark further on", () => {
    expect(held("Admin password (C#).", "---", "", value)).toEqual([3]);
  });

  it("takes a bold label over a rule line for a heading", () => {
    expect(held("**Admin password.**", "---", value)).toEqual([2]);
  });

  it.each([".", "!", "?", "。", ".)", '."', ".**", ".`  ", ".]", ".'", "._"])(
    "ends a sentence at %s",
    (end) => {
      expect(held(`Keep the password safe${end}`, value)).toEqual([]);
    },
  );

  it("does not carry over from an ordinary line or a table row", () => {
    expect(held("The service must be", value)).toEqual([]);
    expect(held("  | `API_KEY_ENV` | the key |", value)).toEqual([]);
    expect(held("Stores the password | hashed", value)).toEqual([1]);
    expect(held("| API key | the key", value)).toEqual([]);
  });

  it("reads a heading only where the line starts with one", () => {
    expect(held("#password notes", "Intro.", value)).toEqual([2]);
    expect(held("## Admin password.", "Intro.", value)).toEqual([2]);
    expect(held("See the note #password.", "Intro.", value)).toEqual([]);
    expect(held("The v1.2 admin password is", value)).toEqual([1]);
  });

  it("reads no heading or label inside a fenced block", () => {
    expect(held("```sh", "# password", "```", value)).toEqual([]);
    expect(held("  ~~~", "**Password:**", "~~~", value)).toEqual([]);
    expect(held("  ```", "# password", "Intro.", value, "  ```")).toEqual([]);
    expect(held("## Admin password", "```", "# Other", "```", value)).toEqual([
      4,
    ]);
    expect(held("a ``` b password", value)).toEqual([1]);
  });

  it("keeps the rows of an account table", () => {
    expect(held("| user | password |", "|---|---|", "| ops | plain |")).toEqual(
      [2],
    );
  });
});

describe("looksLikeCredentialText: code names, model tokens and paths", () => {
  it.each([
    "The apiKey must rotate.",
    "The stripeApiKey: see the vault.",
    "The awsAccessKey must rotate.",
    "The oldPrivateSeed must rotate.",
    "The auth is basic.",
    "Use basic auth",
    "auth: see the vault.",
    "KEY PAIR is mounted.",
    "The apiKeys must rotate.",
    "The accessKey must rotate.",
    "The secretKey must rotate.",
    "The clientSecret must rotate.",
    "The authToken must rotate.",
    "The accessToken must rotate.",
    "The dbPassword must rotate.",
    "The dbPasswd must rotate.",
    "The dbPwd is set.",
    "The dbPassphrase must rotate.",
    "The dbPasscode must rotate.",
    "The userCredential must rotate.",
    "The privateSeed must rotate.",
    "The API token must rotate.",
    "Send tokens to the vault.",
    "The npm auth for CI must rotate.",
    "Set auth to the value.",
    "Auth: see the vault.",
    "Authorization: see the vault.",
    "Keep the key store safe.",
    "Keep the keystore safe.",
    "Keep the Keystore safe.",
    "Keep the key-File safe.",
    "Keep the Key Pairs safe.",
    "KEY-STORE is mounted.",
    "KEYPAIRS are mounted.",
    "The PIN must be 1234.",
    "The SIM_PIN must be 1234.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The API must use requireAuth.",
    "Mock it with skipAuth() in tests.",
    "The KeyStore.rotate method must exist.",
    "The APIKeyStoreLike class must exist.",
    "auth",
    "- auth",
    "  -  auth  ",
    "Files live in src/auth/ today.",
    "Files live in src\\auth\\login.ts today.",
    "Read auth/login first.",
    "Read auth.json first.",
    "The auth middleware must run.",
    "The auth  middleware must run.",
    "The auth module must load.",
    "The auth layer must load.",
    "The auth guard must run.",
    "The auth flow must finish.",
    "The OAuth flow must finish.",
    "Count output tokens per run.",
    "Count input_tokens per run.",
    "Count prompt-tokens per run.",
    "Count completion tokens per run.",
    "Count model tokens per run.",
    "Scan the search token again.",
    "Count cached tokens per run.",
    "Count reasoning tokens per run.",
    "Track token usage per run.",
    "Track tokens usage per run.",
    "The token index must rebuild.",
    "The token budget must hold.",
    "The token count must hold.",
    "Runs take 34k tokens.",
    "Runs take 5 tokens.",
    "Runs take 2m tokens.",
    "The id is TEST-PIN here.",
    "The run is in /root/kibi-run5 today.",
    "The page is at /srv/admin/panel-v2x today.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });

  it("still reads a pair written outside a path", () => {
    expect(looksLikeCredentialText("Use root/Hunter-22 here.")).toBe(true);
    expect(looksLikeCredentialText("Use root / Hunter-22 here.")).toBe(true);
    expect(looksLikeCredentialText("Use /root: Hunter-22 here.")).toBe(true);
  });
});

describe("credentialContextLines: the line that answers a password", () => {
  const held = (...lines: string[]) => [...credentialContextLines(lines)];

  it.each([
    "Admin password:",
    "Admin pass word:",
    "Admin pass-phrase:",
    "Admin passcode:",
    "Admin passwd:",
    "Admin pwd:",
    "Admin pw =",
    "Admin pass=",
    "Set DB_PASS:",
    "Passwort:",
    "## Staging password",
    "The admin password is",
  ])("reads a versioned word as the password after %s", (label) => {
    expect(held(label, "Welcome123 must be rotated.")).toEqual([1]);
    expect(held(label, "", "Summer2024 must be rotated.")).toEqual([2]);
  });

  it.each([
    "# API tokens",
    "The API key is",
    "Set first_pass_key:",
    "Set first_pass:",
  ])("keeps a versioned name after %s", (label) => {
    expect(held(label, "Run on postgres15 here.")).toEqual([]);
  });

  it("keeps a versioned name later in the block", () => {
    expect(
      held("## Admin password", "Intro.", "Run on postgres15 here."),
    ).toEqual([]);
    expect(held("Admin password:", "Intro.", "Run postgres15.")).toEqual([]);
  });

  it("carries nothing into the first line", () => {
    expect(held("Use Bison-Plum-85 here.")).toEqual([]);
    expect(held("## Credentials", "## Bison-Plum-85")).toEqual([1]);
  });

  it("asks nothing for a password after a heading that names a token", () => {
    expect(held("## Credentials", "Run postgres15 here.")).toEqual([]);
    expect(held("# API tokens", "## EU", "Run postgres15 here.")).toEqual([]);
  });

  it("asks on along an unended line that was held", () => {
    expect(
      held("Admin password:", "Walrus-Kiwi-63 and then", "Summer2024 too."),
    ).toEqual([1, 2]);
    expect(
      held("The API key is", "Walrus-Kiwi-63 and then", "Summer2024 too."),
    ).toEqual([1]);
  });

  it("hands a heading's name on to its subheadings", () => {
    const value = "Use Bison-Plum-85 here.";
    expect(held("## Credentials", "### Staging", value)).toEqual([2]);
    expect(held("## Credentials", "Intro.", "", "### Staging", value)).toEqual([
      4,
    ]);
    expect(held("## Credentials", "### A", "#### B", value)).toEqual([3]);
    expect(
      held("## Credentials", "### A", "Intro.", "### B", "", value),
    ).toEqual([5]);
    expect(held("## Credentials", "### A", "Intro.", "", value)).toEqual([]);
    expect(held("## Credentials", "## Other", value)).toEqual([]);
    expect(held("## Credentials", "# Other", "## Sub", value)).toEqual([]);
    expect(held("### Credentials", "## Other", value)).toEqual([]);
    expect(
      held("Credentials", "===========", "Intro.", "", "Sub", "---", value),
    ).toEqual([6]);
    expect(
      held("Credentials", "---", "Intro.", "", "Other", "---", value),
    ).toEqual([]);
    expect(
      held("## Credentials", "Intro.", "", "Top", "===", "", value),
    ).toEqual([]);
    expect(
      held("## Credentials", "### API token", "Intro.", "", "## Other", value),
    ).toEqual([]);
  });

  it("asks in every subsection of a password heading, and only there", () => {
    const value = "Summer2024 here.";
    expect(held("## Staging password", "### EU", value)).toEqual([2]);
    expect(held("## Staging password", "### API token", value)).toEqual([2]);
    expect(held("## Credentials", "### Admin password", value)).toEqual([2]);
    expect(held("## Credentials", "### EU", value)).toEqual([]);
    expect(
      held("## Staging password", "## Credentials", "### EU", value),
    ).toEqual([]);
    expect(held("## Credentials", "### A password", "### B", value)).toEqual(
      [],
    );
    expect(held("## Credentials", "### A password", "#### B", value)).toEqual([
      3,
    ]);
  });
});

describe("looksLikeCredentialText: no exception on a line with a value", () => {
  it.each([
    "The adminPass must be Hunter-Owl-22.",
    "The dbPass setting must be Marlin-Fox-31.",
    "The httpAuth value must be Osprey-Tan-58.",
    "The basicAuth header must be Walrus-Kiwi-63.",
    "The proxyAuth must be Hunter-Owl-22.",
    "The masterPw must be Lynx-Corn-12.",
    "The masterPW must be Lynx-Corn-12.",
    "The Algolia search token must be Heron-Lime-74.",
    "The HF model token must be Bison-Plum-85.",
    "The cached token must be Yak-Fig-96 for CI.",
    "The input token must be Hunter-Owl-22.",
    "The v2 token must be Hunter-Owl-22.",
    "The App1 token must be set to Hunter-Owl-22.",
    "The auth flow must use Eel-Oat-118 as the shared value.",
    "The auth module must use Eel-Oat-118.",
    "The auth.json must hold Mole-Bean-34.",
    "Keep Mole-Bean-34 in src/auth/ for now.",
    "The KeyStore must be opened with Mole-Bean-34.",
    "The TEST-PIN record holds Mole-Bean-34.",
    "Search tokens use Mole-Bean-34.",
    "The httpAuth value must be Welcome123.",
    "The httpAuth value is Welcome123.",
    "The httpAuth value set  to `Welcome123`.",
    "The httpAuth value = **Welcome123**",
    "The httpAuth value:Welcome123",
    "The httpAuth value: 'Welcome123'.",
    "httpAuth is one thing and must be Welcome123.",
  ])("withholds %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(true);
  });

  it.each([
    "The auth middleware must run on node22.",
    "The route must use requireAuth on postgres15.",
    "The token usage must stay under 4k on gpt4.",
    "The OAuth handler must use Mole-Bean-34.",
    "The compass needs Mole-Bean-34.",
    "The httpAuth value must be configured.",
    "The httpAuth value must be OAuth2.",
    "The bypassed gate uses Mole-Bean-34.",
    "Runs take 34k tokens.",
  ])("keeps %s", (line) => {
    expect(looksLikeCredentialText(line)).toBe(false);
  });
});
