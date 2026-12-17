import { describe, expect, test } from "bun:test";
import { compareChecks } from "../../src/operations/proof/replay-base-checks.js";

const js = (base: string, head: string) =>
  compareChecks([{ path: "a.test.ts", base, head }]);
const py = (base: string, head: string) =>
  compareChecks([{ path: "test_a.py", base, head }]);
const generic = (base: string, head: string) =>
  compareChecks([{ path: "a_test.go", base, head }]);

describe("compareChecks for JavaScript and TypeScript", () => {
  const base = `
import { expect, test } from "bun:test";
test("adds", () => {
  expect(add(1, 2)).toBe(3);
  expect(add(2, 2)).toBe(4);
});
test("subtracts", () => {
  assert.equal(sub(3, 1), 2);
  expectValid(sub(1, 1));
});
`;

  test("an unchanged or only rewritten test is not weakened", () => {
    const same = js(base, base);
    expect(same).toMatchObject({
      languages: ["javascript"],
      baseChecks: 4,
      headChecks: 4,
      baseCases: 2,
      headCases: 2,
      weakened: false,
      evidence: [],
    });
    const rewritten = js(
      base,
      base.replace("toBe(3)", "toEqual(3)").replace("add(2, 2)", "add(5, 5)"),
    );
    expect(rewritten.weakened).toBe(false);
  });

  test("more checks than before is not weakened", () => {
    expect(
      js(base, `${base}\ntest("x", () => { expect(1).toBe(1); });`),
    ).toMatchObject({ weakened: false, headChecks: 5, headCases: 3 });
  });

  test("removed assertions and cases are evidence", () => {
    const head = base.replace("  expect(add(2, 2)).toBe(4);\n", "");
    expect(js(base, head)).toMatchObject({
      weakened: true,
      baseChecks: 4,
      headChecks: 3,
    });
    expect(js(base, head).evidence).toContain("assertions 4 -> 3");
    expect(js(base, head).evidence).toContain(
      'a.test.ts: case "adds" has 1 assertion(s), was 2',
    );
    const dropped = js(base, base.slice(0, base.indexOf('test("subtracts"')));
    expect(dropped.evidence).toContain("test cases 2 -> 1");
    expect(dropped.removedCases).toStrictEqual(["a.test.ts: subtracts"]);
  });

  test("an assertion moved between cases is lost from one of them", () => {
    const head = `
test("adds", () => {
  expect(add(1, 2)).toBe(3);
});
test("subtracts", () => {
  assert.equal(sub(3, 1), 2);
  expectValid(sub(1, 1));
  expect(add(2, 2)).toBe(4);
});
`;
    const found = js(base, head);
    expect(found.weakened).toBe(true);
    expect(found.evidence).toStrictEqual([
      'a.test.ts: case "adds" has 1 assertion(s), was 2',
    ]);
  });

  test("skip, only and todo markers are evidence", () => {
    for (const marker of [
      'test.skip("adds"',
      'it.only("adds"',
      'test.todo("adds"',
      'xit("adds"',
      'describe.skip("adds"',
      'fit("adds"',
    ])
      expect(
        js(base, base.replace('test("adds"', marker)).evidence.join("\n"),
      ).toMatch(/skip\/only\/todo markers 0 -> 1/);
  });

  test("a strict assertion replaced by a trivially true one is evidence", () => {
    for (const weak of [
      "expect(add(1, 2)).toBeDefined();",
      "expect(add(1, 2)).toBeTruthy();",
      "expect(add(1, 2)).not.toBeNull();",
      "expect(add(1, 2)).not.toBeUndefined();",
    ])
      expect(
        js(base, base.replace("expect(add(1, 2)).toBe(3);", weak)).evidence,
      ).toContain("trivially true assertions 0 -> 1");
  });

  test("an asymmetric matcher inside a negated match is not a weak assertion", () => {
    const negated =
      "test('a', () => { expect(r).not.toMatchObject({ x: expect.anything() }); });";
    expect(
      js("test('a', () => { expect(r).toBe(1); });", negated).weakened,
    ).toBe(false);
  });

  test("a widened upper bound or a lowered lower bound is evidence", () => {
    const bounded = `
test("size", () => {
  expect(body.length).toBeLessThan(4500);
  expect(rows).toBeGreaterThanOrEqual(10);
  expect(ms < 100).toBe(true);
  expect(n >= 3).toBe(true);
});
`;
    const widened = js(
      bounded,
      bounded
        .replace("4500", "5_500")
        .replace("toBeGreaterThanOrEqual(10)", "toBeGreaterThanOrEqual(2)")
        .replace("< 100", "<= 1000")
        .replace(">= 3", "> 0"),
    );
    expect(widened.evidence).toStrictEqual([
      "a.test.ts: upper bound widened 100 -> 1000",
      "a.test.ts: upper bound widened 4500 -> 5500",
      "a.test.ts: lower bound lowered 3 -> 0",
      "a.test.ts: lower bound lowered 10 -> 2",
    ]);
    // A tightened bound, or bounds that cannot be paired, are not evidence.
    expect(js(bounded, bounded.replace("4500", "4000")).weakened).toBe(false);
    expect(js(bounded, bounded.replace("ms < 100", "ms")).weakened).toBe(false);
    expect(
      js(
        bounded,
        bounded.replace("4500", "5500").replace("toBeLessThan", "toBe"),
      ).weakened,
    ).toBe(false);
  });

  test("arrows and generics are not bounds", () => {
    const arrows =
      "test('a', () => { expect(xs.map((x) => x > 2 ? 1 : 0)).toBe(1); });";
    expect(js(arrows, arrows.replace("> 2", "> 9")).weakened).toBe(false);
  });

  test("text in comments, strings, templates and regular expressions is not code", () => {
    const noisy = `
// expect(a).toBe(1); test("c", () => {});
/* expect(b).toBe(2);
   test.skip("d", () => {}); */
const fixture = 'expect(c).toBe(3)';
const other = "test.skip('e') \\" expect(d)";
const template = \`
  test.skip("f", () => { expect(e).toBeDefined(); });
\`;
const re = /["'\`] expect(x)/;
const classy = /[/]expect\\(/.test(x);
const divided = a / b;
test("real", () => { expect(re.test("a'b")).toBe(true); });
`;
    expect(js(noisy, noisy)).toMatchObject({
      baseChecks: 1,
      baseCases: 1,
      weakened: false,
    });
  });

  test("an unterminated comment, string or regular expression ends at the end of the text", () => {
    expect(js("/* expect(a)", "").baseChecks).toBe(0);
    expect(js("// expect(a)", "").baseChecks).toBe(0);
    expect(js('const s = "expect(a)', "").baseChecks).toBe(0);
    // Without a closing slash it is a division, not a regular expression.
    expect(js("const r = /expect(a)", "").baseChecks).toBe(1);
    expect(js("x = `expect(a)", "").baseChecks).toBe(0);
  });

  test("a case title is read from any quote, and calls without one are not cases", () => {
    const titled = `
test('single', () => { expect(1).toBe(1); });
test(\`tick\`, () => { expect(1).toBe(1); });
test.each([1, 2])("each", () => { expect(1).toBe(1); });
test(name, () => { expect(1).toBe(1); });
test("open
`;
    const head = titled.replace(
      "test('single', () => { expect(1).toBe(1); });",
      "test('single', () => {});",
    );
    expect(js(titled, head).evidence).toContain(
      'a.test.ts: case "single" has 0 assertion(s), was 1',
    );
  });

  test("the same title twice adds up", () => {
    const twice = `
test("same", () => { expect(1).toBe(1); });
test("same", () => { expect(2).toBe(2); });
`;
    expect(js(twice, twice).weakened).toBe(false);
  });

  test("an unbalanced case reads to the end of the file", () => {
    const open = 'test("a", () => { expect(1).toBe(1);';
    expect(js(open, open).weakened).toBe(false);
  });

  test("sums several files and names the file of each case", () => {
    const found = compareChecks([
      { path: "a.test.ts", base: base, head: base },
      {
        path: "b.test.mjs",
        base: 'test("x", () => { expect(1).toBe(1); });',
        head: 'test("x", () => {});',
      },
    ]);
    expect(found.evidence).toContain("assertions 5 -> 4");
    expect(found.evidence).toContain(
      'b.test.mjs: case "x" has 0 assertion(s), was 1',
    );
  });
});

describe("compareChecks for Python", () => {
  const base = `
import pytest

def test_total():
    # assert commented == 1
    assert total([1, 2]) == 3
    assert total([]) == 0
    text = """
    assert inside_a_string
    """

async def test_async():
    with pytest.raises(ValueError):
        parse("")
    self.assertEqual(1, 1)

class TestBox:
    def test_nested(self):
        assert box.size == 2
`;

  test("a rewrite that keeps the assertions is not weakened", () => {
    expect(py(base, base.replace("== 3", "== 4"))).toMatchObject({
      languages: ["python"],
      baseChecks: 5,
      headChecks: 5,
      baseCases: 3,
      weakened: false,
    });
  });

  test("a removed assertion, a skip marker or a bare truthiness check is evidence", () => {
    const fewer = py(base, base.replace("    assert total([]) == 0\n", ""));
    expect(fewer.evidence).toStrictEqual([
      "assertions 5 -> 4",
      'test_a.py: case "test_total" has 1 assertion(s), was 2',
    ]);
    expect(
      py(
        base,
        base.replace("def test_total", "@pytest.mark.skip\ndef test_total"),
      ).evidence,
    ).toContain("skip/only/todo markers 0 -> 1");
    for (const marker of [
      "@pytest.mark.xfail",
      "@unittest.skipIf(True)",
      "pytest.skip('x')",
    ])
      expect(
        py(
          base,
          base.replace(
            "    assert box.size == 2",
            `    ${marker}\n    assert box.size == 2`,
          ),
        ).weakened,
      ).toBe(true);
    for (const weak of [
      "assert box.size is not None",
      "self.assertIsNotNone(box)",
      "self.assertTrue(box)",
      "assert box.size",
    ])
      expect(
        py(base, base.replace("assert box.size == 2", weak)).evidence,
      ).toContain("trivially true assertions 0 -> 1");
  });

  test("a widened bound is evidence", () => {
    const bounded =
      "def test_a():\n    assert elapsed < 5\n    assert count > 3\n";
    expect(
      py(bounded, bounded.replace("< 5", "< 50").replace("> 3", ">= 1"))
        .evidence,
    ).toStrictEqual([
      "test_a.py: upper bound widened 5 -> 50",
      "test_a.py: lower bound lowered 3 -> 1",
    ]);
  });

  test("an unterminated triple-quoted string ends at the end of the text", () => {
    expect(py('x = """\nassert a', "").baseChecks).toBe(0);
    expect(py("x = '''\nassert a", "").baseChecks).toBe(0);
    expect(py('x = "abc\nassert a == 1', "").baseChecks).toBe(1);
  });
});

describe("compareChecks for other languages", () => {
  const base = `
func TestTotal(t *testing.T) {
  // assert nothing here
  assert.Equal(t, 3, Total(1, 2))
  if got != want { t.Errorf("got %d", got) }
}
#[test]
fn test_two() { assert_eq!(2, two()); }
grep -q 1 out.txt
test -f out.txt
[ -s out.txt ]
`;

  test("counts assert-like lines and test markers", () => {
    expect(generic(base, base)).toMatchObject({
      languages: ["generic"],
      baseChecks: 6,
      headChecks: 6,
      baseCases: 3,
      weakened: false,
    });
  });

  test("fewer assertions or an added skip marker is evidence", () => {
    expect(
      generic(base, base.replace("  assert.Equal(t, 3, Total(1, 2))\n", ""))
        .evidence,
    ).toStrictEqual(["assertions 6 -> 5"]);
    expect(
      generic(base, base.replace("  if got", '  t.Skip("later")\n  if got'))
        .evidence,
    ).toStrictEqual(["skip/only/todo markers 0 -> 1"]);
    expect(
      generic(base, base.replace("#[test]", "#[test]\n#[ignore]")).weakened,
    ).toBe(true);
  });

  test("a file in an unknown language falls back the same way, and mixed files pool", () => {
    const found = compareChecks([
      { path: "notes.txt", base: "assert(1)", head: "" },
      {
        path: "a.py",
        base: "def test_a():\n    assert 1 == 1\n",
        head: "def test_a():\n    assert 1 == 1\n",
      },
    ]);
    expect(found.languages).toStrictEqual(["generic", "python"]);
    expect(found.evidence).toStrictEqual(
      ["assertions 2 -> 1", "test cases 2 -> 1"].slice(0, 1).concat([]),
    );
  });
});
