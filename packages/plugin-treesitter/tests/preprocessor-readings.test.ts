// executable_for TEST-cfamily-conditional-passes
import assert from "node:assert/strict";
import { describe, it } from "node:test";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const { passTexts } = await import("../dist/preprocessor-passes.js");
const extractor = createTreeSitterSymbolExtractor();

/** What a name is in one build; absent means not defined. */
type Build = Readonly<Record<string, "0" | "1">>;

/** Whether a generated condition holds: a name, `!`, `defined()`, `ifdef`. */
function holds(directive: string, build: Build): boolean {
  const found =
    /^#(if|elif|ifdef|ifndef)\s+(!?)(?:defined\((\w+)\)|(\w+))$/.exec(
      directive,
    ) as RegExpExecArray;
  const [, kind, not, asked, bare] = found;
  const name = (asked ?? bare) as string;
  const truth =
    kind === "ifdef" || asked !== undefined
      ? name in build
      : kind === "ifndef"
        ? !(name in build)
        : build[name] === "1";
  return truth !== (not === "!");
}

/** The file one build compiles. */
function compiled(lines: readonly string[], build: Build): string {
  const open: { on: boolean; done: boolean }[] = [];
  const live = () => open.every(({ on }) => on);
  const defined: Record<string, "0" | "1"> = { ...build };
  return lines
    .map((line) => {
      const made = /^#define (\w+)/.exec(line);
      if (made !== null && live()) defined[made[1] as string] = "1";
      else if (/^#if/.test(line)) {
        const on = holds(line, defined);
        open.push({ on, done: on });
      } else if (/^#el/.test(line)) {
        const top = open.at(-1) as (typeof open)[number];
        top.on = !top.done && (line === "#else" || holds(line, defined));
        top.done ||= top.on;
      } else if (line === "#endif") open.pop();
      else if (live()) return line;
      return "";
    })
    .join("\n");
}

/** Every build of these names: undefined, 0 or 1 each (C# has no 0). */
function builds(names: readonly string[], values: readonly string[]): Build[] {
  return names.reduce<Build[]>(
    (found, name) =>
      found.flatMap((build) => [
        build,
        ...values.map((value) => ({ ...build, [name]: value }) as Build),
      ]),
    [{}],
  );
}

/** A generator of the same numbers on every run. */
function numbers(seed: number) {
  let state = seed;
  return <T>(choices: readonly T[]): T => {
    state = (state * 48_271) % 2_147_483_647;
    return choices[state % choices.length] as T;
  };
}

/**
 * A file that is complete in every build: namespaces (not in C) and classes or
 * functions opened by conditionals and closed by the same ones, with whole
 * conditionals between them.
 */
function generate(language: "c" | "cpp" | "cs", seed: number): string[] {
  const pick = numbers(seed);
  const spellings = "#ifdef |#ifndef |#if |#if !|#if defined(|#if !defined(";
  const test = () => {
    const name = pick(["A", "B", "C"]);
    const all = spellings.split("|");
    const spelled = pick(language === "cs" ? all.slice(2, 4) : all);
    return `${spelled}${name}${spelled.endsWith("(") ? ")" : ""}`;
  };
  const next = () => `#elif ${pick(["A", "B", "C"])}`;
  let made = 0;
  const id = () => {
    made += 1;
    return `n${made}`;
  };
  // A C# member holds `??=`, which is no trigraph there.
  const body = language === "cs" ? " object s = null; s ??= s; " : "";
  const member = () =>
    language === "c" ? `void ${id()}(void) {}` : `void ${id()}() {${body}}`;
  // Words no locator holds, one conditional of them inside another.
  const word = () =>
    pick(["static", language === "cs" ? "unsafe" : "extern", "static"]);
  const lines = (text: string) => text.split(" / ");
  const words = () =>
    lines(
      `${test()} / ${test()} / ${word()} / #else / ${word()} / #endif / #else / ${word()} / #endif / ${member()}`,
    );
  // A word after a parameter list, inside template arguments or an operator's
  // name, a name a conditional chooses, and a condition asked again inside.
  const cut = (): string[] =>
    pick([
      () => {
        const [name, open] = [id(), test()];
        const word = pick(["const", "volatile", "&", "noexcept"]);
        return lines(
          `struct ${name} { int m() / ${open} / ${word} / #endif / { return 0; } };`,
        );
      },
      () => {
        const name = id();
        return lines(
          `template<class T> struct ${name}; / template<> struct ${name}<unsigned / ${test()} / long / #endif / > {};`,
        );
      },
      () =>
        lines(
          `struct ${id()} { operator unsigned / ${test()} / long / #endif / () const; };`,
        ),
    ])();
  const named = (): string[] =>
    pick([
      () =>
        lines(`void / ${test()} / ${id()} / #else / ${id()} / #endif / () {}`),
      () =>
        lines(
          `void / ${test()} / N_${id()} / #else / M_${id()} / #endif / () {}`,
        ),
    ])();
  const nested = (): string[] => {
    const open = test();
    return lines(
      `${open} / ${member()} / ${open} / ${member()} / #else / ${member()} / #endif / #endif`,
    );
  };
  const plain = (): string[] =>
    pick([
      named,
      nested,
      words,
      ...(language === "cpp" ? [cut, cut] : []),
      () => [member()],
      () => [test(), member(), "#endif"],
      () => [test(), member(), "#else", member(), "#endif"],
      () => [test(), member(), next(), member(), "#endif"],
      () => [test(), "static", "#endif", member()],
    ])();
  /** A head that conditionals choose, around a body, and its closing. */
  const around = (head: () => string, close: string, body: () => string[]) =>
    pick([
      () => [
        ...lines(`${test()} / ${head()} / #else / ${head()} / #endif`),
        ...[...body(), close],
      ],
      () => [
        ...[test(), head(), next(), head(), "#else", head(), "#endif"],
        ...[...body(), close],
      ],
      () => {
        const open = test();
        return [open, head(), "#endif", ...body(), open, close, "#endif"];
      },
    ])();
  const inside = () => [...plain(), ...plain()];
  // In C and C++ a comment with a trigraph changes no directive.
  const comment = "// what??!";
  const called = () =>
    around(
      () => `void ${id()}(void) {`,
      "}",
      () => ["g();"],
    );
  if (language === "c") return [comment, ...called(), ...plain(), ...called()];
  const type = () => around(() => `class ${id()} {`, "};", inside);
  const spaced = () => around(() => `namespace ${id()} {`, "}", type);
  const top = language === "cs" ? () => [] : plain;
  const defines = pick([[], [], [], [], [], [], [], ["#define A"]]);
  const written = [
    ...defines,
    ...spaced(),
    ...top(),
    ...pick([type, spaced])(),
  ];
  return language === "cs"
    ? written.map((line) => (line === "};" ? "}" : line))
    : [comment, ...written];
}

const PARTIAL_AT_A_PLACE =
  /SYNTAX_ERROR|CONDITIONAL_PASS_LIMIT|CONDITIONAL_UNTIED/;

async function names(path: string, content: string) {
  const result = await extractor.analyze({ path, content });
  return {
    names: new Set(
      result.symbols.map((item) =>
        (item.qualifiedName as string).replace(/@\d+:\d+$/, ""),
      ),
    ),
    codes: result.diagnostics.map((item) => item.code),
  };
}

describe("every build of a generated file", () => {
  for (const language of ["c", "cpp", "cs"] as const)
    it(`is what the ${language} report lists, no more and no less`, async () => {
      let exact = 0;
      for (let seed = 1; seed <= 40; seed += 1) {
        const lines = generate(language, seed);
        const source = `${lines.join("\n")}\n`;
        const used = ["A", "B", "C"].filter((name) =>
          lines.some((line) => new RegExp(`^#.*\\b${name}\\b`).test(line)),
        );
        const expected = new Set<string>();
        const live = new Set<number>();
        for (const build of builds(
          used,
          language === "cs" ? ["1"] : ["0", "1"],
        )) {
          const text = compiled(lines, build);
          for (const [at, line] of text.split("\n").entries())
            if (line !== "") live.add(at);
          const single = await names(`a.${language}`, `${text}\n`);
          assert.ok(
            !single.codes.some((code) => code.includes("SYNTAX_ERROR")),
            `seed ${seed} is no program:\n${source}`,
          );
          for (const name of single.names) expected.add(name);
        }
        // Every line that some build compiles is in some reading.
        const passes = passTexts(source, 1, new Set(), language === "cs");
        if (passes?.stopped === undefined) {
          const texts = passes?.branches.map((text) => text.split("\n"));
          for (const at of live)
            assert.ok(
              texts?.some((text) => text[at] === lines[at]) ?? true,
              `seed ${seed}, line ${at + 1}:\n${source}`,
            );
        }
        const report = await names(`a.${language}`, source);
        if (report.codes.some((code) => PARTIAL_AT_A_PLACE.test(code)))
          continue;
        assert.deepEqual(
          [...report.names].sort(),
          [...expected].sort(),
          `seed ${seed}:\n${source}`,
        );
        exact += 1;
      }
      // Saying partial is the exception, not the way to pass.
      assert.ok(exact >= 33, `${exact} of 40 exact`);
    });
});
