// implements REQ-bootstrap-planning-list-credential-lines-by-location
// The screen that keeps documentation lines holding credentials out of a plan.

export const CREDENTIAL_URL_RE = /:\/\/[^/\s:@]*:(?![.…<${*])[^/\s@]+@/;
// A package integrity string is published, not secret.
const PUBLISHED_DIGEST_RE = /\bsha(?:1|256|384|512)-[A-Za-z0-9+/]{20,}={0,2}/gi;
// Issued key formats that are credentials wherever they appear.
const ISSUED_KEY_RE =
  /\b(?:(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{6,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}|hooks\.slack\.com\/services\/[\w/]{20,})/;

// A line that names a credential is withheld whatever it says about it: telling
// a secret from a description in free prose does not hold up. A withheld line
// is listed for the person, who can author it by hand.
const NAMES = [
  // Compounds are also written apart or hyphenated: "pass phrase".
  "pass[\\s_-]?(?:word|wd|phrase|code|key)",
  "key[\\s_-]?phrase",
  "one[\\s_-]time[\\s_-](?:code|password)",
  "user[\\s_-]?[/:]\\s*pass",
  "requirepass",
  "htpasswd",
  "psk",
  "pre[\\s_-]?shared[\\s_-]?key",
  "(?:seed|recovery)[\\s_-]?phrase",
  "mnemonic",
  "(?:backup|recovery)[\\s_-]?code",
  "(?:door|gate|alarm|keypad)[\\s_-]code",
  "safe[\\s_-]combination",
  "bind[\\s_-]?pw",
  // Stock passwords of many an install.
  "changeme",
  "toor",
  "rootroot",
  "adminadmin",
  "secret",
  "cred(?:ential)?",
  // Not the tokens a model reads or a search index holds.
  "(?<!(?:output|input|prompt|completion|model|search|cached|reasoning)[\\s_-])(?<!\\d[km]?\\s(?=tokens))token(?!s?[\\s_-](?:usage|index|budget|count))",
  "bearer",
  "mot[\\s-]de[\\s-]passe",
];
// "bind pw Nickel-3": "pw" followed by something that reads as a value.
const PW_VALUE_RE = /(?<![A-Za-z])pw\s+["'`]?(?=[^\s"'`]*[\d!@#$%^&+=~])/i;
// The word for a password in other languages. These are matched inside longer
// words too ("Adminpasswort"), except where English holds the same letters.
const FOREIGN_NAMES_RE =
  /passw(?:o|ö|oe)rt|kennw(?:o|ö|oe)rt|contraseña|wachtwoord|has[łl][oa]|lösenord|adgangskode|salasana|парол|パスワード|密码|密碼|비밀번호|şifre|(?<!\p{L})(?:senha|parola)/iu;
// Spanish "clave" is any key, so it counts only beside something written.
const CLAVE_RE = /(?<!\p{L})clave(?!\p{L})/iu;
const CLAVE_VALUE_RE = /[:=\d"'`]|(?<!\p{L})(?:es|ser)(?!\p{L})/iu;
// "key" and "seed" are credentials only after one of these: data has keys too.
const KEY_KINDS = [
  "api",
  "access",
  "secret",
  "private",
  "deploy",
  "signing",
  "encryption",
  "decryption",
  "ssh",
  "gpg",
  "pgp",
  "webhook",
  "master",
  "licen[cs]e",
  "admin",
  "service[\\s_-]?account",
  "recovery",
  "unseal",
  "auth",
  "authentication",
  "cipher",
  "aes",
  "rsa",
  "ec",
  "ecdsa",
  "ed25519",
  "jwt",
  "oauth",
  "t?otp",
  "2fa",
  "mfa",
  "wi[\\s_-]?fi",
  "wpa[23]?",
];
const NAMED_IN_PROSE_RES = [
  new RegExp(`(?<!\\p{L})(?:${NAMES.join("|")})s?(?!\\p{L})`, "iu"),
  new RegExp(
    `(?<![A-Za-z])(?:${KEY_KINDS.join("|")})[\\s_-]?(?:key|seed)s?(?![a-z])`,
    "i",
  ),
  // Only spelled as the algorithm: "Mac key bindings" are keyboard shortcuts.
  /(?<![A-Za-z])(?:HMAC|Hmac|hmac)[\s_-]?(?:[Kk]ey|KEY|[Ss]eed)s?(?![a-z])/,
  // "pwd" alone is a shell command, so it counts only where it is assigned.
  /(?<![A-Za-z])[Pp](?:wd|WD)["'`*]*\s*(?:[:=]|is\b)/,
  // A class such as "KeyStore" is no key store.
  /(?<![A-Za-z])(?:[Kk]ey(?:[\s-]?(?:pair|file|store)|[\s-](?:Pair|File|Store))|KEY[\s-]?(?:PAIR|FILE|STORE))[sS]?(?![a-z])/,
  // "PIN" in capitals or as a "pin code"; "pin" alone is ordinarily a verb.
  /(?<![A-Za-z])(?:(?<![A-Z]-)PINs?(?![A-Za-z])|Pin (?:code|number))/,
  /\bpin (?:code|number)\b(?=.*\d{3})/i,
  /(?<![A-Za-z])(?:pw\s*(?:[:=]|is\b)|PASS\s*=|pass=)/,
  // An identifier that ends in "PASS" holds a password: "DB_PASS". In lower
  // case "first_pass" is a stage, so it needs a strong value beside it.
  /[A-Z0-9]_PASS(?![A-Za-z0-9_])/,
];
// "_auth=", "auth: …" and "Authorization: …"; not "OAuth", "authentication", a
// path such as "src/auth/" or the code named "auth middleware".
const AUTH_RE =
  /(?<![A-Za-z/\\-])(?:auth(?![a-z/\\-]|\.[a-z]|\s+(?:middleware|module|layer|guard|flow)\b)|authorization\s*:)/i;
// The exceptions above, for the words "key store", "PIN", "auth" and "token",
// and names that end in "Auth", "Pass" or "Pw". On a line that holds a value,
// each of them names a credential.
const NAMES_BESIDE_A_VALUE_RES = [
  /(?<![A-Za-z])key(?:pair|file|store)s?(?![a-z])/i,
  /(?<![A-Za-z])PINs?(?![A-Za-z])/,
  /(?<![A-Za-z-])auth(?![a-z-])/i,
  /(?<!\p{L})tokens?(?!\p{L})/iu,
  /[a-z](?:Auth|Pass|Pw|PW)(?![a-z])/,
];
// What a line says something is: what follows "=", ":", "is", "be" or "set to".
const VALUE_GIVEN_RE =
  /(?:[:=]|\b(?:be|is|set\s+to)\b)\s*["'`*_]*([^\s"'`*,;|]+)/gi;
// A tag in a list, "- auth".
const AUTH_TAG_RE = /^\s*(?:-\s+)?auth\s*$/;
// The camelCase spellings of a credential's name: "apiKey", "clientSecret".
// Other names, such as "requireAuth", are not split.
const CAMEL_SECRET_RE =
  /([a-z])(?=(?:Password|Passwd|Pwd|Passphrase|Passcode|Secret|Credential|Token|(?:Api|Access|Private|Deploy|Signing|Encryption|Ssh|Master|Admin|Auth|Client|Session|Root|Webhook|Jwt)(?:Key|Seed)))/g;
// A bare "key" counts when the line gives it a written value: quoted text, a
// word with a digit or a symbol, or a long hex run. "cache key" is not bare.
const BARE_KEY_VALUE_RE =
  /(?:^[\s>#|*_`-]*|[.;:,(]\s*|\b(?:the|a|an|this|that|its|our|your|their|each|every)\s+)[*_"'`]*keys?[*_"'`]*\s*(?:(?:for|of)(?:\s+[\w-]+){1,4}?\s*)?(?:=|:|\b(?:(?:(?:is|was|are) )?set to|is|was|are|(?:must|shall|should) (?:be(?: set to)?|equal)))[\s*_]*(?:(?:the|a|an)\s+)?(?:["'`]|[^\s"'`,;]*[\d!@#$%^&*+=~\\|<>{}[\]_/]|[a-f]{16})/i;
// Signing in or joining a network withholds only a pair written after it whose
// second half is a strong secret; a credential word is matched by itself.
const SIGN_IN_RE =
  /(?<![A-Za-z-])(?:log(?:s|ged|ging)?[\s-]?[io]n|sign(?:s|ed|ing)?[\s-]?(?:in|on)|authenticat(?:e|es|ed|ing)|wi-?fi)(?![a-z]|-[a-z]{3})/i;
// "login = …", "login is …", "pwd …" and a client, session or root key give a
// secret only when what follows is a strong one: these words have other uses.
const LOGIN_ASSIGNED_RE = /(?<![A-Za-z])log[io]n\s*=\s*["'`*]*([^\s"'`*,;|]+)/i;
// An account's name assigned as the login is one too, "login = probeadmin".
const LOGIN_AS_ACCOUNT_RE =
  /(?<![A-Za-z])log[io]n\s*=\s*["'`*]*[\w.-]*(?:admin|root)/i;
// What such a word is given: what follows it, or follows a later "=", ":",
// "is", "be" or "set to".
const GIVEN =
  "(?![a-z])(?:.*?(?:[:=]|\\b(?:(?:be\\s+)?set\\s+to|is|be)\\b))?[\"'`*_\\s]*([^\\s\"'`*,;|]+)";
const PWD_THEN_RE = new RegExp(`(?<![A-Za-z])pwd${GIVEN}`, "i");
const OTHER_KEY_RE = new RegExp(
  `(?<![A-Za-z])(?:client|session|root)[\\s_-]?(?:key|seed)s?${GIVEN}`,
  "i",
);
const LOGIN_IS_RE = /(?<![A-Za-z])log[io]n\s+is\s+["'`*]*([^\s"'`*,;|]+)/i;
// "pass" is mostly the verb of "tests pass", so it counts only where a strong
// secret is what it is, or is set to.
const PASS_IS_RE =
  /(?<![A-Za-z-])pass(?![a-z_-]).*?(?:[:=]|\b(?:set\s+to|is|be)\b)["'`*_\s]*([^\s"'`*,;|]+)/i;
// "root must be set to …": withheld when the value is a strong secret.
const ACCOUNT_SET_TO_RE =
  /(?<![A-Za-z])(?:root|admin|administrator|superuser)\b.*\bset\s+to\s+["'`*]*([^\s"'`*,;|]+)/i;
// A written pair, "x:y", "x / y", "x with y". Only the first half is consumed,
// so that the second half can open the next pair.
const PAIR_RE =
  /(\p{L}[^\s:/|"'`*,;()]*)(?=["'`*_]*(\s*[:/]\s*|\s+(?:with|and|using)\s+)["'`*_]*([^\s"'`*,;|()]+))/giu;
// A pair counts when its first half is an account's name …
const ACCOUNT_NAME_RE =
  /^_*(?:\p{L}+[_-])?(?:admin|administrator|root|user|superuser|guest|serviceaccount|[\p{L}]+[_-](?:account|login))_*$/iu;
// "service account" is one name written as two words.
const SERVICE_ACCOUNT_RE = /service[\s_]account$/i;
// … or stands right after a word for an account, or after signing in "as".
const SIGNED_IN_AS =
  "(?:reached|log(?:s|ged)?[\\s-]?in|sign(?:s|ed)?[\\s-]?in|ssh(?:es|ed)?(?:[\\s-]in)?)\\s+as";
const ACCOUNT_BEFORE_RE = new RegExp(
  `(?<!\\p{L})(?:(?:admin|administrator|root|user|superuser|(?:service[\\s_-]?)?account|login|credential)s?["'\`*_]*(?:\\s*[:=—–-]|\\s+(?:(?:must|should|shall|will)\\s+)?(?:is|are|be|as))?|${SIGNED_IN_AS})\\s*["'\`*_]*$`,
  "iu",
);
const SIGNED_IN_AS_RE = new RegExp(
  `(?<!\\p{L})${SIGNED_IN_AS}\\s+["'\`*_]*$`,
  "iu",
);
// "the admin is …": what ties a name to the word for an account before it.
const LINK_RE = /(?:[:=—–-]|(?<!\p{L})(?:is|are|be|as))\s*["'`*_]*$/iu;
// "guest/guest" is a login on a line that says it is one; "app:app" and
// "root:root" elsewhere name an owner.
const LOGIN_LINE_RE =
  /(?<!\p{L})(?:log(?:s|ged)?[\s-]?[io]n|sign(?:s|ed)?[\s-]?(?:in|on)|credential|password)s?(?!\p{L})/iu;
// The login many a network appliance ships with.
const STOCK_LOGIN_RE = /(?<!\p{L})ubnt\s*\/\s*ubnt(?!\p{L})/iu;
// A second half with a digit or a symbol reads as a secret, unless it is a
// port or a count, a version, a date, a commit, a measure, an image tag, a
// path or "key=value".
const SECRET_SHAPE_RE = /[\d!@#$%^&+=~]/;
const NOT_A_SECRET_RE =
  /^(?:\d{1,5}|v\d+|v?\d+(?:\.\d+)+(?:[-+][\w.]+)?|\d+(?:\.\d+)?(?:ms|s|m|h|d|x|%|[kmgt]i?b)|\d+-[a-z][a-z.]*|[a-z]+\d+(?:\.\d+)+|\d{4}-?\d\d-?\d\d(?:[-_.t][\w.:+-]*)?|git-[\da-f]{6,40}|(?=\d*[a-f])[\da-f]{7,40}|[a-z_][\w.-]*=.+)$|\//i;
// Names of resources: a region, or words ending in a year, a version or a size;
// and a key path, "42:profile".
const RESOURCE_NAME_RE =
  /^(?:[a-z]{2}(?:-gov)?-[a-z]+-\d|[a-z]+(?:-[a-z]+)*-(?:(?:19|20)\d\d|v\d+|\d+[KMGTkmgt]i?[Bb]?)|[\w.-]+(?::[\w.-]+)+)$/;
// A setting's name in CamelCase, "EnableAudit2".
const SETTING_NAME_RE = /^[A-Z]?[a-z]+(?:[A-Z][a-z]+)+\d*$/;
// A tool or protocol and its major version, "helm3".
const TOOL_VERSION_RE =
  /^(?:helm|python|pip|node|java|jdk|php|ruby|perl|go|vue|gcc|clang|yarn|npm|sha|md|ipv|oauth|http|utf|base|web|es|py)\d{1,2}$/i;
// Signing in "with" or "using" a value, and "login admin <value>".
const SIGNED_IN_WITH_RE =
  /(?:with|using)\s+(?:(?:pass|pw)\s+)?["'`*]*([^\s"'`*,;|]+)/gi;
const ACCOUNT_THEN_RE =
  /(?<![A-Za-z])(?:admin|administrator|root|superuser)\s+["'`*]*([^\s"'`*,;|]+)/gi;

/** True when a value reads as something other than a secret. */
function isPlainValue(value: string): boolean {
  return [NOT_A_SECRET_RE, RESOURCE_NAME_RE, TOOL_VERSION_RE].some((pattern) =>
    pattern.test(value),
  );
}

/** Letters and digits in six characters or more; capitals alone say nothing. */
function isStrongSecret(value: string): boolean {
  return (
    value.length >= 6 &&
    !isPlainValue(value) &&
    /[a-z]/i.test(value) &&
    /\d/.test(value)
  );
}

/** The value a pattern captures on the line; "undefined" is no secret. */
function captured(pattern: RegExp, line: string): string {
  return trimmed(String(pattern.exec(line)?.[1]));
}

/** A value without the sentence's closing punctuation. */
function trimmed(value: string): string {
  return value.replace(/[.?:\]>)]+$/, "");
}

/**
 * True when signing in is followed by a strong secret that is written after
 * "with" or "using", or after an account's name.
 */
function holdsSignInSecret(line: string): boolean {
  const signIn = SIGN_IN_RE.exec(line);
  if (!signIn) return false;
  const rest = line.slice(signIn.index + signIn[0].length);
  return [SIGNED_IN_WITH_RE, ACCOUNT_THEN_RE].some((pattern) =>
    [...rest.matchAll(pattern)].some((match) => {
      return isStrongSecret(trimmed(match[1] as string));
    }),
  );
}

/** True when the line writes a login as a pair. */
function holdsAccountPair(line: string): boolean {
  return [...line.matchAll(PAIR_RE)].some((match) => {
    // Every group of the pattern takes part in a match.
    const [, first, joint, after] = match as unknown as [
      string,
      string,
      string,
      string,
    ];
    const second = trimmed(after);
    const before = line.slice(0, match.index);
    // "/root/kibi-run" is a path, not a login.
    if (joint === "/" && before.endsWith("/")) return false;
    const written = /[:/]/.test(joint);
    // An address is a login name too: "a@b.org and Plover-29".
    if (
      (written || first.includes("@")) &&
      SIGN_IN_RE.test(before) &&
      isStrongSecret(second)
    )
      return true;
    const isAccount =
      ACCOUNT_NAME_RE.test(first) ||
      SERVICE_ACCOUNT_RE.test(line.slice(0, match.index + first.length));
    if (!isAccount && !ACCOUNT_BEFORE_RE.test(before)) {
      // "guest/guest" names no account and needs none on a login line.
      return (
        written &&
        first.length > 2 &&
        first.toLowerCase() === second.toLowerCase() &&
        LOGIN_LINE_RE.test(line)
      );
    }
    // Words join more than logins ("users deploy with k8s"): the first half
    // must be an account's name or be said to be one.
    if (!written && !isAccount && !LINK_RE.test(before)) return false;
    if (SECRET_SHAPE_RE.test(second)) return !isPlainValue(second);
    const same = first.toLowerCase() === second.toLowerCase();
    // "using admin and admin".
    if (same && isAccount && SIGN_IN_RE.test(before)) return true;
    // Letters only, "root / calvin": after signing in, or on a login line.
    return (
      written &&
      ((isAccount &&
        (SIGNED_IN_AS_RE.test(before) || LOGIN_LINE_RE.test(before))) ||
        (same && LOGIN_LINE_RE.test(line)))
    );
  });
}
// The header row of a table that pairs accounts with passwords, and the row of
// dashes under it.
const ACCOUNT_COLUMN_RE =
  /(?<!\p{L})(?:user(?:[\s_-]?name)?|login|account)s?(?!\p{L})/iu;
// The same column in other languages, matched by how the word begins; Chinese,
// Japanese and Korean put no space before it.
const FOREIGN_ACCOUNT_COLUMN_RE =
  /(?<!\p{L})(?:benutzer|usu[aá]rio|utilisateur|utent[ei]|gebruiker|użytkowni[kc]|användar|käyttäjä|пользовател|kullanıcı)|ユーザ|用户|用戶|사용자/iu;
// "clave" alone is no credential in prose, but it is one over a column.
const PASSWORD_COLUMN_RE = /(?<!\p{L})(?:pass|pw|pwd|clave)(?!\p{L})/iu;
const DIVIDER_ROW_RE = /^\s*\|?(?:\s*:?-+:?\s*\|)+(?:\s*:?-+:?)?\s*$/;

/**
 * The lines, by index, that are rows of a table whose header names both an
 * account and a password: the rows name neither, so each needs its header.
 */
export function credentialTableRows(
  lines: readonly string[],
): ReadonlySet<number> {
  const rows = new Set<number>();
  let inTable = false;
  for (const [index, line] of lines.entries()) {
    if (inTable && line.includes("|")) {
      rows.add(index);
      continue;
    }
    // The first line has none above it, and no divider reads as a header.
    const header = String(lines[index - 1]).normalize("NFKC");
    inTable =
      DIVIDER_ROW_RE.test(line) &&
      (ACCOUNT_COLUMN_RE.test(header) ||
        FOREIGN_ACCOUNT_COLUMN_RE.test(header)) &&
      (PASSWORD_COLUMN_RE.test(header) || looksLikeCredentialText(header));
  }
  return rows;
}

export function shannonEntropy(value: string): number {
  const counts = new Map<string, number>();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/**
 * True when a word holds an unbroken run that reads as a key rather than a
 * name: twenty or more letters and digits that are not a hex digest, or
 * sixteen or more mixing both cases with digits, with high entropy and digits in
 * more than one place. Paths,
 * package names and ids break at their separators.
 */
function holdsRandomRun(text: string): boolean {
  // rationale: a digest starts and ends at a separator, so dropping it without
  // the space splits the same runs.
  // Stryker disable next-line StringLiteral
  const written = text.replace(PUBLISHED_DIGEST_RE, " ");
  return written.split(/[^A-Za-z0-9]/).some(
    (run) =>
      // A key scatters its digits; a name such as ExtractorV2Input does not.
      // Digits alone never reach the entropy asked for below.
      /\d\D+\d/.test(run) &&
      ((run.length >= 20 && !/^[0-9a-f]+$/i.test(run)) ||
        (run.length >= 16 && /[a-z]/.test(run) && /[A-Z]/.test(run))) &&
      shannonEntropy(run) >= 3.5,
  );
}

/** A strong secret, and not the name of a setting. */
function isSecretSetTo(value: string): boolean {
  return isStrongSecret(value) && !SETTING_NAME_RE.test(value);
}

/**
 * True when the line holds a word shaped as a password, or says that something
 * is a strong value.
 */
function holdsValue(line: string): boolean {
  return (
    holdsPasswordShaped(line, false) ||
    [...line.matchAll(VALUE_GIVEN_RE)].some((match) =>
      isSecretSetTo(trimmed(match[1] as string)),
    )
  );
}

/**
 * True when a documentation heading or line may write out a credential: it
 * names one, signs in with something that reads as a value, or holds an issued
 * key, a URL password, a long random run or a value given to a bare "key".
 * Such lines never become facts.
 */
export function looksLikeCredentialText(text: string): boolean {
  // Composed and full-width spellings read as the plain ones.
  const plain = text.normalize("NFKC");
  // "apiKey" and "clientSecret" name what "api key" and "client secret" do.
  const words = plain.replace(CAMEL_SECRET_RE, "$1 ");
  return (
    CREDENTIAL_URL_RE.test(text) ||
    ISSUED_KEY_RE.test(text) ||
    NAMED_IN_PROSE_RES.some((name) => name.test(words)) ||
    (NAMES_BESIDE_A_VALUE_RES.some((name) => name.test(plain)) &&
      holdsValue(plain)) ||
    (AUTH_RE.test(words) && !AUTH_TAG_RE.test(words)) ||
    FOREIGN_NAMES_RE.test(plain) ||
    (CLAVE_RE.test(plain) && CLAVE_VALUE_RE.test(plain)) ||
    holdsAccountPair(plain) ||
    holdsSignInSecret(plain) ||
    PW_VALUE_RE.test(plain) ||
    BARE_KEY_VALUE_RE.test(text) ||
    STOCK_LOGIN_RE.test(plain) ||
    LOGIN_AS_ACCOUNT_RE.test(plain) ||
    [
      LOGIN_ASSIGNED_RE,
      LOGIN_IS_RE,
      PWD_THEN_RE,
      PASS_IS_RE,
      OTHER_KEY_RE,
    ].some((pattern) => isStrongSecret(captured(pattern, plain))) ||
    isSecretSetTo(captured(ACCOUNT_SET_TO_RE, plain)) ||
    holdsRandomRun(text)
  );
}

const HEADING_RE = /^\s*(#+)\s*(.+)/;
// A line that names a password rather than a token or a key: the line it says
// something about holds the password itself, whatever that looks like.
const PASSWORD_NAME_RE =
  /pass[\s_-]?(?:word|wd|phrase|code)|(?<![A-Za-z])(?:pwd|pw|pass)\s*[:=]|_PASS(?![A-Za-z0-9_])/i;
const FENCE_RE = /^\s*(```|~~~)/;
// The line under a Setext heading's text.
const UNDERLINE_RE = /^\s*(?:=+|-+)\s*$/;
// A list item, quote, table row or ATX heading is no Setext heading's text.
const NOT_SETEXT_RE = /^\s*(?:[-*+]\s|[>|#])/;
// An HTML comment that opens and closes on its line.
const COMMENT_RE = /^\s*<!--.*-->\s*$/;
// A sentence's end, with any closing quote, bracket or emphasis after it.
const SENTENCE_END_RE = /[.!?。]["'`*_)\]]*$/;
// Names that carry a number or a version and are no password: "postgres15",
// "m5.large", "ubuntu-22.04", "802.11ax".
const VERSIONED_NAME_RE =
  /^(?:[a-z]+\d+|argon2(?:id|i|d)|(?:[a-z]+\.)?[a-z]+\d+[a-z]*\.\d*[a-z]+|(?:[a-z]+-)+v?\d+(?:\.\d+)+[a-z]*|\d+(?:\.\d+)+[a-z]+)$/i;
// A standard's number, "SHA-256" or "AES-256-GCM".
const STANDARD_NAME_RE = /^[A-Z]+(?:-\d+)+(?:-[A-Z]+)?$/;

/** True when the line names a password. */
function namesPassword(text: string): boolean {
  return PASSWORD_NAME_RE.test(text) || FOREIGN_NAMES_RE.test(text);
}

/**
 * True when a word of the line is shaped as a password. Versioned names are
 * passed over unless the line before asks for a password.
 */
function holdsPasswordShaped(text: string, asked: boolean): boolean {
  return text
    .normalize("NFKC")
    .split(/[\s"'`*,;=|()<>{}[\]]/)
    .map(trimmed)
    .some(
      (word) =>
        isSecretSetTo(word) &&
        (asked || !VERSIONED_NAME_RE.test(word)) &&
        !STANDARD_NAME_RE.test(word),
    );
}

/**
 * The lines, by index, that may hold a credential named elsewhere: rows of an
 * account and password table, and lines with a password-shaped word right after
 * a heading, label or unended sentence that names a credential, or in the first
 * block of text under such a heading or one of its subheadings.
 */
export function credentialContextLines(
  lines: readonly string[],
): ReadonlySet<number> {
  const held = new Set(credentialTableRows(lines));
  // What the line before says about the next one: nothing, that it may hold a
  // credential, or that it holds the password.
  let carry: boolean | "password" = false;
  // The first block under a heading that names a credential: still to come,
  // or being read.
  let block: "none" | "due" | "open" = "none";
  // The levels of the outermost open headings that name a credential and that
  // name a password, infinite when none is open.
  let section = Number.POSITIVE_INFINITY;
  let passwords = Number.POSITIVE_INFINITY;
  let underline: number | undefined;
  let fenced = false;
  for (const [index, line] of lines.entries()) {
    if (FENCE_RE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced || index === underline) continue;
    if (!line.trim()) {
      if (block === "open") block = "none";
      continue;
    }
    const atx = HEADING_RE.exec(line);
    const next = String(lines[index + 1]);
    const setext = !NOT_SETEXT_RE.test(line) && UNDERLINE_RE.test(next);
    if (setext) underline = index + 1;
    const heading = atx !== null || setext;
    // Both groups of a heading take part in a match.
    const text = (atx ? (atx[2] as string) : line).trim();
    const inContext = carry !== false || (block !== "none" && !heading);
    if (inContext && holdsPasswordShaped(text, carry === "password"))
      held.add(index);
    // A comment between a label and its value changes nothing.
    if (COMMENT_RE.test(line)) continue;
    // A table row is complete in itself, whatever it ends with.
    const open =
      heading || !(text.startsWith("|") || SENTENCE_END_RE.test(text));
    const names = open && (held.has(index) || looksLikeCredentialText(text));
    if (!heading) {
      // A line held for its value hands on what was asked of it.
      const asks: boolean =
        namesPassword(text) || (held.has(index) && carry === "password");
      carry = names && (asks ? "password" : true);
      if (block === "due") block = "open";
      continue;
    }
    // "=" underlines a first-level heading, "-" a second-level one.
    const level = atx ? (atx[1] as string).length : next.includes("=") ? 1 : 2;
    if (level <= section) section = Number.POSITIVE_INFINITY;
    if (level <= passwords) passwords = Number.POSITIVE_INFINITY;
    // A subheading takes over what its parent says.
    const carries = names || Number.isFinite(section);
    const asks = namesPassword(text) || Number.isFinite(passwords);
    carry = carries && (asks ? "password" : true);
    block = carries ? "due" : "none";
    if (names) {
      section = Math.min(section, level);
      if (namesPassword(text)) passwords = Math.min(passwords, level);
    }
  }
  return held;
}
