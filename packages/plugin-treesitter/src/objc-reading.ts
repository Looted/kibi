/**
 * Objective-C: the macros of the Apple headers that Kibi knows the meaning of,
 * blanked before the file is parsed. Every newline and column is kept.
 */
import type { Node } from "web-tree-sitter";
import { EXPORTS, isMacro, pastArguments, skeleton } from "./macro-reading.js";

const wordSet = (list: string) => new Set(list.split(" "));
// What the platform headers define as an annotation, a storage class or a
// nullability region: none of them names or declares anything.
const ADDS_NOTHING = wordSet(
  "API_AVAILABLE API_UNAVAILABLE API_DEPRECATED API_DEPRECATED_WITH_REPLACEMENT NS_AVAILABLE NS_AVAILABLE_IOS NS_DEPRECATED NS_DEPRECATED_IOS NS_CLASS_AVAILABLE_IOS NS_ENUM_AVAILABLE_IOS NS_ENUM_DEPRECATED_IOS __IOS_AVAILABLE __OSX_AVAILABLE_STARTING NS_SWIFT_NAME NS_SWIFT_UNAVAILABLE NS_SWIFT_UI_ACTOR NS_SWIFT_SENDABLE NS_SWIFT_NONSENDABLE NS_SWIFT_NONISOLATED NS_REFINED_FOR_SWIFT NS_DESIGNATED_INITIALIZER NS_UNAVAILABLE NS_REQUIRES_SUPER NS_RETURNS_RETAINED NS_RETURNS_NOT_RETAINED NS_RETURNS_INNER_POINTER NS_NOESCAPE NS_ROOT_CLASS NS_REQUIRES_NIL_TERMINATION NS_FORMAT_FUNCTION NS_FORMAT_ARGUMENT NS_AUTOMATED_REFCOUNT_UNAVAILABLE NS_EXTENSION_UNAVAILABLE NS_EXTENSION_UNAVAILABLE_IOS NS_TYPED_ENUM NS_TYPED_EXTENSIBLE_ENUM NS_STRING_ENUM NS_EXTENSIBLE_STRING_ENUM CF_SWIFT_NAME CF_RETURNS_RETAINED CF_RETURNS_NOT_RETAINED CF_FORMAT_FUNCTION DEPRECATED_ATTRIBUTE DEPRECATED_MSG_ATTRIBUTE UNAVAILABLE_ATTRIBUTE UI_APPEARANCE_SELECTOR IB_DESIGNABLE IBInspectable IB_INSPECTABLE OBJC_EXPORT OBJC_SWIFT_UNAVAILABLE FOUNDATION_EXPORT FOUNDATION_EXTERN UIKIT_EXTERN NS_INLINE CF_INLINE NS_ASSUME_NONNULL_BEGIN NS_ASSUME_NONNULL_END CF_ASSUME_NONNULL_BEGIN CF_ASSUME_NONNULL_END NS_HEADER_AUDIT_BEGIN NS_HEADER_AUDIT_END __deprecated __deprecated_msg __deprecated_enum_msg __unavailable __unused __printflike CF_IMPLICIT_BRIDGING_ENABLED CF_IMPLICIT_BRIDGING_DISABLED",
);
const WORD = /\b[A-Za-z_]\w*/g;
// `NS_ENUM(NSInteger, Kind)` and its kin declare `enum Kind`, and with no name,
// `NS_ENUM(NSInteger) {`, an enum without one.
const ENUM =
  /(?:\btypedef\s+)?\b(?:(?:NS|CF)(?:_CLOSED)?_ENUM|(?:NS|CF)_OPTIONS|NS_ERROR_ENUM)\s*\(\s*[A-Za-z_][\w \t]*(?:,\s*(?=[A-Za-z_]\w*\s*\))|\)(?=\s*\{))/g;

type Range = readonly [number, number];

interface Word {
  readonly text: string;
  readonly start: number;
  /** After its arguments, where it has some. */
  readonly end: number;
}

const word = (code: string, text: string, start: number): Word => ({
  text,
  start,
  end: pastArguments(code, start + text.length),
});

// A macro in a head, where a class export macro stands, before the name or the
// keyword; an enum can be exported the same way.
const EXPORT = String.raw`(?:[A-Z][A-Z0-9]*|__[A-Za-z]\w*)_\w*`;
const HEAD_MACROS = [
  new RegExp(
    String.raw`@(?:interface|implementation|protocol)\s+(${EXPORT})\s+(?=[A-Za-z_])`,
    "g",
  ),
  new RegExp(
    String.raw`^[^\S\n]*((?:${EXPORT}(?:\([^()\n]*\))?\s+)+)(?=@(?:interface|implementation|protocol)\b)`,
    "gm",
  ),
  new RegExp(String.raw`\benum\s+(${EXPORT})\s+(?=[A-Za-z_]\w*\s*[:{])`, "g"),
];

const isExport = (name: string) => EXPORTS.test(name);

// The parts of a method header: a word, `:`, a type, punctuation or its end.
const PART = /\s*(?:([A-Za-z_]\w*)|(:)|([;{])|\[\[[^\]]*\]\]|\.\.\.|,)/y;
const METHOD = /[{}]|^[^\S\n]*[-+]\s*(?=[(A-Za-z_])/gm;

// Where method headers start; one with no return type counts outside braces only.
function methodHeads(code: string): number[] {
  let depth = 0;
  const heads: number[] = [];
  for (const { 0: mark, index } of code.matchAll(METHOD))
    if (mark === "{") depth += 1;
    else if (mark === "}") depth -= 1;
    else if (code[index + mark.length] === "(" || depth === 0)
      heads.push(index + mark.length);
  return heads;
}

// A macro that can stand beside a name: `RCT_DEPRECATED`, `MSG("x")`.
const annotates = (code: string, { text, start, end }: Word) =>
  end > start + text.length || (isMacro(text) && text.includes("_"));

/** The words of a method header that are no part of what it declares. */
function besideSelector(code: string, type: number): Word[] {
  const words: Word[] = [];
  const used = new Set<Word | undefined>();
  let parametrised = false;
  let named = false;
  let parameter: Word | undefined;
  // Where the words after the last parameter's name start.
  let since = 0;
  const name = (found: Word) => {
    used.add(found);
    parameter = found;
    since = words.length;
  };
  PART.lastIndex = pastArguments(code, type);
  for (;;) {
    const match = PART.exec(code);
    if (match === null) return [];
    const [, text, colon, stop] = match;
    if (stop !== undefined) break;
    if (text !== undefined) {
      const found = word(code, text, PART.lastIndex - text.length);
      PART.lastIndex = found.end;
      if (text === "__attribute__") continue;
      words.push(found);
      // The first word after a parameter's type names the parameter, unless it
      // is a macro and the name follows it.
      if (named) name(found);
      else if (parameter !== undefined && annotates(code, parameter)) {
        used.delete(parameter);
        name(found);
      }
      named = false;
    } else if (colon !== undefined) {
      const pending = words.slice(since);
      // A macro before the `:` is no label; a parameter after the first can
      // have none.
      const label =
        [...pending].reverse().find((item) => !annotates(code, item)) ??
        (parametrised && pending.length === 1 ? undefined : pending.at(-1));
      used.add(label);
      parametrised = true;
      named = true;
      PART.lastIndex = pastArguments(code, PART.lastIndex);
    }
  }
  if (!parametrised) {
    const own =
      words.find(({ text }) => !isMacro(text)) ??
      words.find((item) => !annotates(code, item)) ??
      words[0];
    return words.filter((item) => item !== own);
  }
  return words.filter((item) => !used.has(item));
}

// What stands in a type beside the type itself.
const QUALIFIERS = wordSet(
  "const volatile struct enum union static __kindof __weak __strong __block __unsafe_unretained __autoreleasing _Nullable _Nonnull _Null_unspecified nullable nonnull __nullable __nonnull",
);
// Words of a type after which an all-capitals word is the name.
const TYPE_WORDS = wordSet(
  "unsigned signed long short int char float double void bool _Bool id",
);
const PROPERTY = /@property\b/g;

/** The declarators of a property statement, each with its words. */
function declarators(code: string, from: number): [number, number][] {
  const out: [number, number][] = [];
  let depth = 0;
  let start = from;
  const marks = /[(<{[)>}\],;]/g;
  marks.lastIndex = from;
  for (let match = marks.exec(code); match; match = marks.exec(code)) {
    const [char] = match;
    if ("(<{[".includes(char)) depth += 1;
    else if (")>}]".includes(char)) depth -= 1;
    else if (depth === 0) {
      out.push([start, match.index]);
      start = match.index;
      if (char === ";") break;
    }
  }
  return out;
}

/** The words outside brackets and type arguments. */
function outerWords(code: string, [from, to]: Range): Word[] {
  const words: Word[] = [];
  const marks = /[A-Za-z_]\w*|[(<{[]|[)>}\]]/g;
  marks.lastIndex = from;
  const part = code.slice(0, to);
  let depth = 0;
  for (let match = marks.exec(part); match; match = marks.exec(part)) {
    const [text] = match;
    if ("(<{[".includes(text)) depth += 1;
    else if (")>}]".includes(text)) depth -= 1;
    else if (depth === 0) {
      const found = word(code, text, match.index);
      marks.lastIndex = found.end;
      if (!QUALIFIERS.has(text) && text !== "__attribute__") words.push(found);
    }
  }
  return words;
}

/** Whether a word after what can be the name is a macro. */
const trails = (before: Word, { text, start, end }: Word) =>
  end > start + text.length || (isMacro(text) && !TYPE_WORDS.has(before.text));

/** The words of one declarator that are neither its type nor its name. */
function besideName(code: string, range: Range, first: boolean): Word[] {
  const pointer = /\(\s*[\^*]/g;
  pointer.lastIndex = range[0];
  const block = pointer.exec(code.slice(0, range[1]));
  // A block or function pointer is named in brackets; what follows its
  // parameters is no part of it.
  if (block !== null) {
    const end = pastArguments(code, pastArguments(code, block.index));
    return outerWords(code, [end, range[1]]);
  }
  const words = outerWords(code, range);
  const extra: Word[] = [];
  // A declarator after the first has its name alone.
  const floor = first ? 2 : 1;
  while (words.length > floor) {
    const last = words.at(-1) as Word;
    const starred = /\*\s*$/.test(code.slice(range[0], last.start));
    if (starred || !trails(words.at(-2) as Word, last)) break;
    extra.push(words.pop() as Word);
  }
  const before = words.slice(0, -1);
  // Between the type and the name, or before the type, where a type remains.
  if (before.some((item) => !annotates(code, item)))
    extra.push(...before.filter((item) => annotates(code, item)));
  return extra;
}

function besideProperty(code: string, from: number): Word[] {
  const start = pastArguments(code, from);
  return declarators(code, start).flatMap((range, at) =>
    besideName(code, range, at === 0),
  );
}

export interface ObjcText {
  /** The file as it is parsed. */
  readonly text: string;
  /** Each macro left out that Kibi does not know: its first row, from 0, its
   * name and its last row. */
  readonly unread: readonly (readonly [number, string, number])[];
}

/**
 * The file with the macros Kibi knows blank, the enum macros written as `enum`,
 * and with them out of the way the macros that stand beside a name.
 */
export function readObjc(text: string): ObjcText {
  let code = skeleton(text);
  const out = text.split("");
  const blank = (from: number, to: number) => {
    for (let at = from; at < to; at += 1)
      if (out[at] !== "\n" && out[at] !== "\r") out[at] = " ";
  };
  for (const { 0: name, index } of code.matchAll(WORD))
    if (ADDS_NOTHING.has(name))
      blank(index, pastArguments(code, index + name.length));
  for (const match of code.matchAll(ENUM)) {
    const name = match.index + match[0].length;
    blank(match.index, name);
    out.splice(match.index, 4, ..."enum");
    if (match[0].endsWith(")")) continue;
    const close = code.indexOf(")", name);
    blank(close, close + 1);
  }
  // What is blank by now is not read again.
  code = code.replace(/\S/g, (char, at: number) =>
    out[at] === " " ? " " : char,
  );
  for (const pattern of HEAD_MACROS)
    for (const match of code.matchAll(pattern)) {
      const macros = match[1] as string;
      // Only export macros: another may open or close something.
      const names = macros.replace(/\([^)]*\)/g, "").trim();
      if (!names.split(/\s+/).every(isExport)) continue;
      const from = match.index + match[0].indexOf(macros);
      blank(from, from + macros.length);
    }
  const found = [
    ...methodHeads(code).flatMap((head) => besideSelector(code, head)),
    ...[...code.matchAll(PROPERTY)].flatMap(({ 0: head, index }) =>
      besideProperty(code, index + head.length),
    ),
  ];
  const rowOf = (at: number) => code.slice(0, at).split("\n").length - 1;
  const unread = found.map(({ text: name, start, end }) => {
    blank(start, end);
    return [rowOf(start), name, rowOf(end)] as const;
  });
  return { text: out.join(""), unread };
}

export interface ObjcClasses {
  /** By where each starts, what the members after it stand in. */
  readonly heads: ReadonlyMap<number, readonly [string, string]>;
  /** Where a class, a member or what follows a class head starts. */
  readonly breaks: ReadonlySet<number>;
}

// A list of generic parameters or of protocols.
const LIST = String.raw`(?:\s*<(?:[^<>;{}]|<[^<>;{}]*>)*>)?`;
// `@interface A<T> (B) : C <D>`, but not `@protocol A;`, which declares nothing.
const HEAD = new RegExp(
  String.raw`^[^\S\n]*@(interface|implementation|protocol|end)\b(?![^\n(<:{]*[;,])(?:[^\S\n]+\w+${LIST}(?:\s*\([^()]*\))?(?:\s*:\s*\w+)?${LIST})?`,
  "gm",
);
const MEMBER =
  /^[^\S\n]*(?=[-+]\s*\(|@(?:interface|implementation|protocol|end|property|synthesize|dynamic|optional|required)\b)/gm;

/** The classes of an Objective-C file, from its code. */
export function objcClasses(code: string): ObjcClasses {
  const heads = new Map<number, readonly [string, string]>();
  const breaks = new Set<number>();
  for (const { index } of code.matchAll(MEMBER)) breaks.add(index);
  for (const { 0: head, 1: word, index } of code.matchAll(HEAD)) {
    heads.set(
      index + head.indexOf("@"),
      word === "end" ? ["", ""] : [`@${word} E_\n`, "\n@end"],
    );
    // What follows the head is a member, unless it is its instance variables.
    if (!/^\s*\{/.test(code.slice(index + head.length)))
      breaks.add(index + head.length);
  }
  return { heads, breaks };
}

/** `MACRO(name) {}` is read as a definition that declares no function. */
export function macroBodies(root: Node): [number, number, string[]][] {
  // A conversion operator of Objective-C++ declares its function with an
  // `abstract_function_declarator`, and has no type.
  return (root.descendantsOfType("function_definition") as Node[])
    .filter(
      (node) =>
        !(node.childForFieldName("declarator") as Node)
          .toString()
          .includes("function_declarator"),
    )
    .map((node) => [
      node.startPosition.row,
      node.endPosition.row,
      [node.childForFieldName("type")?.text ?? ""],
    ]);
}
