// implements REQ-bootstrap-planning-keep-documentation-line-writes
// The screen that keeps documentation lines holding credentials out of a plan.

export const CREDENTIAL_URL_RE = /:\/\/[^/\s:@]+:(?![.…<${*])[^/\s@]+@/;
// A package integrity string is published, not secret.
const PUBLISHED_DIGEST_RE = /\bsha(?:1|256|384|512)-[A-Za-z0-9+/]{20,}={0,2}/gi;
// Issued key formats that are credentials wherever they appear.
const ISSUED_KEY_RE =
  /\b(?:(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{6,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})/;

// A line that names a credential is withheld whatever it says about it: telling
// a secret from a description in free prose does not hold up. A withheld line
// is listed for the person, who can author it by hand.
const NAMES = [
  // Compounds are also written apart or hyphenated: "pass phrase".
  "pass[\\s_-]?(?:word|wd|phrase|code)",
  "key[\\s_-]?phrase",
  "one[\\s_-]time[\\s_-](?:code|password)",
  "user[\\s_-]?[/:]\\s*pass",
  "requirepass",
  "pwd",
  "secret",
  "cred(?:ential)?",
  "token",
  "bearer",
  "mot[\\s-]de[\\s-]passe",
];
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
  "session",
  "client",
  "master",
  "licen[cs]e",
  "root",
  "admin",
  "service[\\s_-]?account",
  "recovery",
  "unseal",
  "auth",
  "authentication",
  "h?mac",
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
];
const NAMED_IN_PROSE_RES = [
  new RegExp(`(?<!\\p{L})(?:${NAMES.join("|")})s?(?!\\p{L})`, "iu"),
  new RegExp(
    `(?<![A-Za-z])(?:${KEY_KINDS.join("|")})[\\s_-]?(?:key|seed)s?(?![a-z])`,
    "i",
  ),
  /(?<![A-Za-z])key(?:[\s-]?pairs?|[\s-]?files?|[\s-]?stores?)(?![a-z])/i,
  // "_auth=", "auth: …" and "Authorization: …"; not "OAuth" or "authentication".
  /(?<![A-Za-z-])(?:auth(?![a-z-])|authorization\s*:)/i,
  // "PIN" in capitals or as a "pin code"; "pin" alone is ordinarily a verb.
  /(?<![A-Za-z])(?:PINs?(?![A-Za-z])|Pin (?:code|number))/,
  /\bpin (?:code|number)\b(?=.*\d{3})/i,
  /(?<![A-Za-z])(?:pw\s*(?:[:=]|is\b)|PASS\s*=|pass=)/,
];
// A bare "key" counts when the line gives it a written value: quoted text, a
// word with a digit or a symbol, or a long hex run. "cache key" is not bare.
const BARE_KEY_VALUE_RE =
  /(?:^[\s>#|*_`-]*|[.;:,(]\s*|\b(?:the|a|an|this|that|its|our|your|their|each|every)\s+)[*_"'`]*keys?[*_"'`]*\s*(?:(?:for|of)(?:\s+[\w-]+){1,4}?\s*)?(?:=|:|\b(?:(?:(?:is|was|are) )?set to|is|was|are|(?:must|shall|should) (?:be(?: set to)?|equal)))[\s*_]*(?:(?:the|a|an)\s+)?(?:["'`]|[^\s"'`,;]*[\d!@#$%^&*+=~\\|<>{}[\]_/]|[a-f]{16})/i;
// Signing in, an account or a network is withheld only beside something that
// reads as a value: a pair, an address, set-apart text or a word with a digit.
const SIGN_IN_RE =
  /(?<![A-Za-z-])(?:log(?:s|ged|ging)?[\s-]?[io]n|sign(?:s|ed|ing)?[\s-]?(?:in|on)|authenticat(?:e|es|ed|ing)|wi-?fi)(?![a-z]|-[a-z]{3})/i;
const VALUE_MARK_RE =
  /\/|:[^\s*]|=|["'`@]|\b(?:with|using|as)\b|\b(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z\d]{4,}\b|\blog[io]n\W+(?:is\b|admin\b|root\b)/i;
// "root must be set to …", and a table row that names a default account.
const ACCOUNT_VALUE_RE =
  /(?<![A-Za-z])(?:root|admin|administrator|superuser)\b.*\bset\s+to\b|^\s*\|(?:.*\|)?\s*(?:root|admin|administrator|superuser|guest)\s*\|/i;
// "the default admin should be admin:x9-y": an account and, on the same line, a
// pair whose second half has a digit or a symbol. After "with" or "and" it
// also needs a letter, so that "between 10 and 100" is not a pair.
const ACCOUNT_PAIR_RE =
  /(?<!\p{L})(?=(?:default|admin|administrator|root|user|service[\s_-]?account)(?!\p{L})).*?\p{L}[^\s:/|]*(?:(?::|\s*\/\s*)["'`*]*(?=[^\s"'`*,;|]*[\d!@#$%^&+=~])|\s+(?:with|and)\s+["'`*]*(?=[^\s"'`*,;|]*\p{L})(?=[^\s"'`*,;|]*[\d!@#$%^&+=~]))/iu;
// "admin: x9-y": a colon or slash may be spaced only when the account word is
// the first half itself or stands right before it, so "see: 5" is not a pair.
const SPACED_ACCOUNT_PAIR_RE =
  /(?<!\p{L})(?:default|admin|administrator|root|user|service[\s_-]?account)(?!\p{L})["'`*_]*(?:\s+["'`*_]*\p{L}[^\s:/|]*)?\s*[:/]\s*["'`*]*(?=[^\s"'`*,;|]*[\d!@#$%^&+=~])/iu;
// The header row of a table that pairs accounts with passwords, and the row of
// dashes under it.
const ACCOUNT_COLUMN_RE =
  /(?<!\p{L})(?:user(?:[\s_-]?name)?|login|account)s?(?!\p{L})/iu;
// The same column in other languages, matched by how the word begins; Chinese,
// Japanese and Korean put no space before it.
const FOREIGN_ACCOUNT_COLUMN_RE =
  /(?<!\p{L})(?:benutzer|usu[aá]rio|utilisateur|utent[ei]|gebruiker|użytkowni[kc]|användar|käyttäjä|пользовател|kullanıcı)|ユーザ|用户|用戶|사용자/iu;
// "clave" alone is no credential in prose, but it is one over a column.
const PASSWORD_COLUMN_RE = /(?<!\p{L})(?:pass|pw|clave)(?!\p{L})/iu;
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
  const words = plain.replace(/([a-z])([A-Z])/g, "$1 $2");
  return (
    CREDENTIAL_URL_RE.test(text) ||
    ISSUED_KEY_RE.test(text) ||
    NAMED_IN_PROSE_RES.some((name) => name.test(words)) ||
    FOREIGN_NAMES_RE.test(plain) ||
    (CLAVE_RE.test(plain) && CLAVE_VALUE_RE.test(plain)) ||
    ACCOUNT_PAIR_RE.test(plain) ||
    SPACED_ACCOUNT_PAIR_RE.test(plain) ||
    BARE_KEY_VALUE_RE.test(text) ||
    (SIGN_IN_RE.test(text) && VALUE_MARK_RE.test(text)) ||
    ACCOUNT_VALUE_RE.test(text) ||
    holdsRandomRun(text)
  );
}
