// executable_for TEST-source-analysis-v2-contract
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const extractor = createTreeSitterSymbolExtractor();

async function analyze(path: string, content: string) {
  const input = { path, content };
  const result = await extractor.analyze(input);
  assert.deepEqual(validateSourceAnalysisResultV2(result, input), result);
  return result;
}

async function read(path: string) {
  const content = await readFile(
    new URL(`./fixtures/${path}`, import.meta.url),
    "utf8",
  );
  return analyze(path, content);
}

function declared(result: Awaited<ReturnType<typeof analyze>>) {
  return result.symbols.map((item) => `${item.kind} ${item.qualifiedName}`);
}

function findings(result: Awaited<ReturnType<typeof analyze>>) {
  return result.diagnostics.map(
    (item) =>
      `${item.code.replace("TREESITTER_", "")}@${item.range?.startLine}`,
  );
}

describe("declarations of the languages read by name and position", () => {
  it("reads Kotlin types, members, extensions and overloads", async () => {
    const result = await read("kotlin/Sample.kt");
    assert.deepEqual(declared(result), [
      "type com.acme.app.Name",
      "variable com.acme.app.LIMIT",
      "variable com.acme.app.counter",
      "property com.acme.app.String.shout",
      "interface com.acme.app.Greeter",
      "property com.acme.app.Greeter.greeting",
      "method com.acme.app.Greeter.greet(String)",
      "class com.acme.app.User",
      "property com.acme.app.User.id",
      "property com.acme.app.User.name",
      "property com.acme.app.User.greeting",
      "property com.acme.app.User.cache",
      "property com.acme.app.User.a",
      "property com.acme.app.User.b",
      "method com.acme.app.User.constructor(Int)",
      "method com.acme.app.User.greet(String)",
      "class com.acme.app.User.Companion",
      "property com.acme.app.User.Companion.TAG",
      "method com.acme.app.User.Companion.create()",
      "class com.acme.app.User.Nested",
      "method com.acme.app.User.Nested.go()",
      "class com.acme.app.User.Inner",
      "method com.acme.app.User.Inner.String?.x()",
      "class com.acme.app.Factory",
      "class com.acme.app.Factory.Builder",
      "class com.acme.app.Registry",
      "method com.acme.app.Registry.register(User)",
      "method com.acme.app.Registry.register(User,Boolean)",
      "enum com.acme.app.Color",
      "property com.acme.app.Color.rgb",
      "method com.acme.app.Color.hex()",
      "class com.acme.app.Shape",
      "class com.acme.app.Shape.Empty",
      "class com.acme.app.Shape.Circle",
      "property com.acme.app.Shape.Circle.r",
      "interface com.acme.app.Predicate",
      "method com.acme.app.Predicate.test(Int)",
    ]);
    assert.deepEqual(findings(result), []);
  });

  it("qualifies a Kotlin extension by its receiver", async () => {
    const result = await read("kotlin/Extensions.kt");
    assert.deepEqual(declared(result), ["function T.describe<T:Any>()"]);
    assert.deepEqual(findings(result), []);
  });

  it("reads Swift types, extensions, requirements and labelled overloads", async () => {
    const result = await read("swift/Sample.swift");
    assert.deepEqual(declared(result), [
      "type Name",
      "variable limit",
      "variable counter",
      "variable a",
      "variable b",
      "interface Greeter",
      "type Greeter.requirement Item",
      "property Greeter.requirement greeting",
      "method Greeter.requirement greet(_:String)->String",
      "method Greeter.requirement init(name:String)",
      "method Greeter.requirement subscript(index:Int)->String",
      "class User",
      "property User.id",
      "property User.name",
      "property User.age",
      "property User.full",
      "property User.static shared",
      "method User.init(id:Int,name:String,age:Int)",
      "method User.init(raw:String)",
      "method User.subscript(i:Int)->Int",
      "method User.subscript(s:String)->Int",
      "method User.greet(_:String)->String",
      "method User.rename(to:String)",
      "method User.static ==(lhs:User,rhs:User)->Bool",
      "class User.Nested",
      "method User.Nested.go()",
      "class Box",
      "property Box.value",
      "enum Color",
      "method Color.hex()->Int",
      "class Counter",
      "method Counter.inc()",
      "class extension User:Greeter",
      "property User.short",
      "class extension Array where Element == Int",
      "method Array.total()->Int where Element == Int",
      "class extension Foo.Bar",
      "method Foo.Bar.baz()",
      "function topLevel(a:Int,b:String,rest:Int ...) async",
      "function debugOnly()",
    ]);
    assert.deepEqual(findings(result), [
      "PREPROCESSOR_CONDITION_UNRESOLVED@48",
    ]);
  });

  it("reads Dart types, accessors, constructors and top-level variables", async () => {
    const result = await read("dart/sample.dart");
    assert.deepEqual(declared(result), [
      "type Name",
      "type Callback",
      "variable limit",
      "variable counter",
      "variable other",
      "variable ext",
      "function top",
      "accessor title",
      "accessor title=",
      "function native",
      "class Greeter",
      "method Greeter.greet",
      "accessor Greeter.greeting",
      "class Walks",
      "method Walks.walk",
      "class User",
      "method User.User",
      "method User.User.named",
      "method User.User.constant",
      "method User.User.fromJson",
      "method User.User.redirect",
      "accessor User.greeting",
      "accessor User.greeting=",
      "method User.greet",
      "method User.create",
      "method User.operator+",
      "enum Color",
      "method Color.hex",
      "class StringX",
      "method StringX.shout",
      "accessor List<T>.twice",
      "class Id",
      "method Id.Id.zero",
      "class Alias",
    ]);
    assert.deepEqual(findings(result), []);
  });

  it("reads Lua functions by the table they are stored in and reports computed keys", async () => {
    const result = await read("lua/sample.lua");
    assert.deepEqual(declared(result), [
      "function globalFn",
      "function localFn",
      "function nested",
      "function M.f",
      "method M.g",
      "function M.sub.h",
      "function M.assigned",
      "function M.sub.assigned2",
      "function M.static",
      "function assignedGlobal",
      "function assignedLocal",
      "function T.inline",
      "function T.nested.deep",
      "function T.keyed",
      "function M.opts.on_attach",
      "function M.other",
      "function cond",
      "function exported",
    ]);
    assert.deepEqual(findings(result), [
      "LUA_COMPUTED_FUNCTION_UNAVAILABLE@8",
      "LUA_COMPUTED_FUNCTION_UNAVAILABLE@19",
      "LUA_COMPUTED_FUNCTION_UNAVAILABLE@21",
      "LUA_COMPUTED_FUNCTION_UNAVAILABLE@24",
    ]);
  });

  it("reads Scala definitions, companions, givens and extension methods", async () => {
    const result = await read("scala/Sample.scala");
    assert.deepEqual(declared(result), [
      "class com.acme.app.InPackage",
      "type com.acme.Name",
      "variable com.acme.limit",
      "variable com.acme.counter",
      "variable com.acme.a",
      "variable com.acme.b",
      "variable com.acme.c",
      "variable com.acme.d",
      "variable com.acme.e",
      "variable com.acme.f",
      "variable com.acme.g",
      "variable com.acme.h",
      "function com.acme.top(Int)",
      "variable com.acme.ord",
      "interface com.acme.Greeter",
      "property com.acme.Greeter.greeting",
      "property com.acme.Greeter.mood",
      "method com.acme.Greeter.greet(String)",
      "type com.acme.Greeter.Out",
      "class com.acme.User",
      "property com.acme.User.id",
      "property com.acme.User.name",
      "property com.acme.User.greeting",
      "method com.acme.User.greet(String)",
      "method com.acme.User.greet(Int)",
      "method com.acme.User.+(User)",
      "method com.acme.User.zip(Int)(String)",
      "class com.acme.User.Inner",
      "method com.acme.User.Inner.x",
      "class com.acme.User$",
      "method com.acme.User$.apply()",
      "class com.acme.Plain",
      "property com.acme.Plain.a",
      "property com.acme.Plain.b",
      "method com.acme.Plain.this()",
      "enum com.acme.Color",
      "method com.acme.Color.hex",
      "method com.acme.String.shout",
      "method com.acme.Int.twice",
      "class com.acme.util",
      "method com.acme.util.u",
      "class com.acme.Main",
      "method com.acme.Main.main(Array[String])",
    ]);
    assert.deepEqual(findings(result), []);
  });

  it("reads Elixir modules and functions by name and arity and reports unquoted definitions", async () => {
    const result = await read("elixir/sample.ex");
    assert.deepEqual(declared(result), [
      "class Acme.Accounts",
      "type Acme.Accounts.__struct__",
      "function Acme.Accounts.is_positive/1",
      "function Acme.Accounts.get/1",
      "function Acme.Accounts.list/0",
      "function Acme.Accounts.list/1",
      "function Acme.Accounts.lookup/1",
      "function Acme.Accounts.+/2",
      "function Acme.Accounts.-/1",
      "function Acme.Accounts.helper/0",
      "function Acme.Accounts.size/1",
      "function Acme.Accounts.__using__/1",
      "class Acme.Accounts.Inner",
      "function Acme.Accounts.Inner.x/0",
      "function Acme.Accounts.test_only/0",
      "class String.Chars.Acme.Accounts",
      "function String.Chars.Acme.Accounts.to_string/1",
      "class Jason.Encoder.Acme.Accounts",
      "function Jason.Encoder.Acme.Accounts.encode/2",
      "class Acme.Error",
      "type Acme.Error.__struct__",
      "function Acme.Error.__using__/1",
      "class :legacy",
      "interface Size",
      "function Size.size/1",
      "class Size.Map",
      "function Size.Map.size/1",
      "class Size.List",
      "class Size.Tuple",
      "function Size.List.size/1",
      "function Size.Tuple.size/1",
    ]);
    assert.deepEqual(findings(result), [
      "ELIXIR_INJECTED_DEFINITIONS_UNAVAILABLE@27",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@33",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@34",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@35",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@36",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@40",
    ]);
  });

  it("reads PowerShell functions, classes and enums", async () => {
    const result = await read("powershell/Sample.ps1");
    assert.deepEqual(declared(result), [
      "function Get-User",
      "function Select-Even",
      "function Do-Thing",
      "function Get-Other",
      "class User",
      "property User.Id",
      "property User.Name",
      "method User.User()",
      "method User.User(int)",
      "method User.Greet(string)",
      "method User.Greet(object)",
      "enum Color",
    ]);
    assert.deepEqual(findings(result), []);
  });

  it("reports PowerShell commands that declare at run time and collides names that differ by case", async () => {
    const result = await read("powershell/Dynamic.psm1");
    assert.deepEqual(declared(result), [
      "function Get-Name@8:9",
      "function GET-NAME@9:9",
    ]);
    assert.deepEqual(findings(result), [
      "POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@1",
      "POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@2",
      "POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@3",
      "POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@4",
      "POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@5",
      "POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@6",
      "LOCATOR_COLLISION@8",
    ]);
  });

  it("reads Zig functions, container methods, type constants and tests", async () => {
    const result = await read("zig/sample.zig");
    assert.deepEqual(declared(result), [
      "type Id",
      "class Point",
      "method Point.origin.hidden",
      "method Point.len",
      "type Point.Inner",
      "method Point.Inner.f",
      "function Point.test:len",
      "enum Color",
      "method Color.hex",
      "type Op",
      "method Op.g",
      "enum Err",
      "type Fn",
      "type Arr",
      "type Slice",
      "type Opt",
      "type Result",
      "function main",
      "function List",
      "method List.push",
      "function puts",
      "function test:adds",
      "function test:add",
    ]);
    assert.deepEqual(findings(result), []);
  });
});

describe("what the declaration languages leave out", () => {
  it("reports no declaration local to a function body", async () => {
    const sources = {
      "a.dart": "void outer() { void inner() {} var v = 1; }\n",
      "a.scala": "def outer() = { class Local; def inner = 1; val v = 1 }\n",
      "a.lua":
        "function outer(p)\n  local t, u = {}\n  local x = function() end\n  t.a = function() end\n  u.b = function() end\n  p.c = function() end\n  self.d = function() end\n  function t.e() end\n  for k, v in pairs(p) do v.f = function() end; k[x] = function() end end\n  for i = 1, 2 do i.g = function() end end\n  local r = { h = function() end, [p] = function() end }\n  rawset(t, p, function() end)\n  return { z = function() end }\nend\n",
      "a.ps1": "function outer {\n  function inner { 1 }\n  $v = 1\n}\n",
      "a.zig":
        "fn outer() void {\n    const Local = struct {\n        fn inner() void {}\n    };\n    const v = 1;\n}\n",
    };
    for (const [path, content] of Object.entries(sources)) {
      const result = await analyze(path, content);
      assert.deepEqual(
        result.symbols.map((item) => item.name),
        ["outer"],
        path,
      );
    }
  });

  it("reports no declaration local to an Elixir function body", async () => {
    const result = await analyze(
      "a.ex",
      "defmodule M do\n  def outer(x) do\n    inner = fn y -> y end\n    inner.(x)\n  end\nend\n",
    );
    assert.deepEqual(declared(result), ["class M", "function M.outer/1"]);
  });

  it("reports what a Lua function declares for the whole file", async () => {
    const lua = await analyze(
      "a.lua",
      "function setup()\n  function M.f() end\n  M.g = function() end\n  G = function() end\n  local x = function() hidden = {} end\n  function hidden.h() end\n  rawset(M, name, function() end)\nend\n",
    );
    assert.deepEqual(declared(lua), [
      "function setup",
      "function M.f",
      "function M.g",
      "function G",
      "function hidden.h",
    ]);
    assert.deepEqual(findings(lua), ["LUA_COMPUTED_FUNCTION_UNAVAILABLE@7"]);
  });

  it("reports what a PowerShell function declares for the whole file", async () => {
    const shell = await analyze(
      "a.ps1",
      "function outer {\n  function global:made { 1 }\n  function script:other { 1 }\n}\n${function:late} = { 1 }\n",
    );
    assert.deepEqual(declared(shell), [
      "function outer",
      "function made",
      "function other",
    ]);
    assert.deepEqual(findings(shell), [
      "POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@5",
    ]);
  });

  it("gives an Elixir function of several clauses the lines of each", async () => {
    const result = await analyze(
      "a.ex",
      [
        "defmodule M do",
        '  @doc "a"',
        "  def a(0), do: 0",
        "  def b(0), do: 0",
        "  def a(n) do",
        "    n",
        "  end",
        "  def b(n), do: n",
        "end",
        "",
      ].join("\n"),
    );
    assert.deepEqual(
      result.symbols.map((item) => [
        item.qualifiedName,
        (item as { clauses?: object }).clauses,
      ]),
      [
        ["M", undefined],
        [
          "M.a/1",
          [
            { startLine: 2, endLine: 3 },
            { startLine: 5, endLine: 7 },
          ],
        ],
        [
          "M.b/1",
          [
            { startLine: 4, endLine: 4 },
            { startLine: 8, endLine: 8 },
          ],
        ],
      ],
    );
  });

  it("reads Elixir types and callbacks by name and arity", async () => {
    const result = await analyze(
      "a.ex",
      [
        "defmodule M do",
        '  @typedoc "t"',
        "  @type t :: any",
        "  @type t(a) :: [a]",
        "  @typep p :: t",
        "  @opaque o :: t",
        "  @callback run(t) :: :ok when t: term",
        "  @callback run(t, t) :: :ok",
        "  @macrocallback m(t) :: Macro.t()",
        "  @optional_callbacks run: 1",
        "  @type",
        "end",
        "",
      ].join("\n"),
    );
    assert.deepEqual(declared(result), [
      "class M",
      "type M.type:t/0",
      "type M.type:t/1",
      "type M.type:p/0",
      "type M.type:o/0",
      "function M.callback:run/1",
      "function M.callback:run/2",
      "function M.callback:m/1",
    ]);
    assert.equal(result.symbols[1]?.startLine, 2);
    assert.deepEqual(findings(result), []);
  });

  it("names the place of every Elixir name that is only known at run time", async () => {
    const result = await analyze(
      "a.ex",
      [
        "defmodule M do",
        "  @type unquote(n)() :: any",
        "  @callback unquote(n)(x) :: any",
        "  defimpl unquote(p), for: Map do",
        "  end",
        "  defimpl P, for: unquote(t) do",
        "  end",
        "  defimpl P, for: [Map, @types] do",
        "  end",
        "  Module.create(name, quoted, env)",
        "end",
        "",
      ].join("\n"),
    );
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), ["class M"]);
    assert.deepEqual(findings(result), [
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@2",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@3",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@4",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@6",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@8",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@10",
    ]);
  });

  it("names nothing whose container error recovery lost", async () => {
    const result = await analyze(
      "Broken.dart",
      "class {\n  void lost() {}\n  return a;\n",
    );
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), []);
  });

  it("keeps a clean Kotlin or Swift declaration inside a syntax error", async () => {
    for (const [path, content, expected] of [
      ["a.kt", "class D\n=>\n", ["class D"]],
      ["a.swift", "(\nclass C {\n=>\nclass C {\nstruct S {}\n", ["class S"]],
    ] as const) {
      const result = await analyze(path, content);
      assert.equal(result.status, "partial", content);
      assert.deepEqual(declared(result), expected, content);
    }
  });

  it("keeps a declaration in column 0 next to a syntax error", async () => {
    const result = await analyze(
      "Broken.dart",
      "class {\nvoid kept() {}\n  return a;\n",
    );
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), ["function kept"]);
  });

  it("spans every clause of an Elixir function from its documentation", async () => {
    const result = await analyze(
      "m.ex",
      'defmodule M do\n  @doc "d"\n  # note\n  @spec f(any) :: any\n  def f(1), do: 1\n\n  def f(x), do: x\nend\n',
    );
    const f = result.symbols.find((item) => item.qualifiedName === "M.f/1");
    assert.deepEqual([f?.startLine, f?.endLine], [2, 7]);
  });

  it("spans a Dart function's body, not only its signature", async () => {
    const result = await analyze("a.dart", "int f() {\n  return 1;\n}\n");
    assert.deepEqual(
      result.symbols.map((item) => [item.startLine, item.endLine]),
      [[1, 3]],
    );
  });

  it("names no Lua table field whose table has no name of its own", async () => {
    const result = await analyze(
      "m.lua",
      [
        "list = { { positional = function() end } }",
        "setup({ nested = { callback = function() end } })",
        "M[key] = { computed = function() end }",
        "for i = 1, 2 do local t = { [i] = function() end } end",
        "factory().made = function() end",
        "for _ in next, { looped = function() end } do end",
        "",
      ].join("\n"),
    );
    assert.deepEqual(declared(result), []);
  });

  it("reads Elixir module names and operator heads as written", async () => {
    const result = await analyze(
      "m.ex",
      [
        'defmodule :"Elixir.Quoted" do',
        "  def (a ++ b), do: a",
        "  defmodule __MODULE__.Inner do",
        "  end",
        "end",
        'defmodule :"built#{1}" do',
        "end",
        "defmodule __MODULE__.Nowhere do",
        "end",
        "",
      ].join("\n"),
    );
    assert.deepEqual(declared(result), [
      "class Quoted",
      "function Quoted.++/2",
      "class Quoted.Inner",
    ]);
    assert.deepEqual(findings(result), [
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@6",
      "ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE@8",
    ]);
  });

  it("asks what each Lua function binds itself, not the functions in it", async () => {
    const result = await analyze(
      "m.lua",
      [
        "function outer()",
        "  local function inner() local Shared = {} end",
        "  Shared.kept = function() end",
        "  do local blocked = {} end",
        "  blocked.dropped = function() end",
        "  inner.dropped = function() end",
        "  for index in pairs(t) do index.dropped = function() end end",
        "end",
        "",
      ].join("\n"),
    );
    assert.deepEqual(declared(result), [
      "function outer",
      "function Shared.kept",
    ]);
  });

  it("reads a long Lua function of many declarations in time", async () => {
    const body = Array.from(
      { length: 2000 },
      (_, i) => `local v${i} = 1\nM.f${i} = function() end\n`,
    ).join("");
    const result = await analyze("m.lua", `function setup()\n${body}end\n`);
    assert.equal(result.status, "ok");
    assert.equal(result.symbols.length, 2001);
  });

  it("keeps whole Lua and Elixir names after a byte-order mark and CRLF", async () => {
    for (const [path, content, expected] of [
      [
        "m.lua",
        "\uFEFFfunction M.ünï:método()\r\nend\r\n",
        ["method M.ünï.método"],
      ],
      [
        "m.ex",
        '\uFEFFdefmodule M do\r\n  @doc "é"\r\n  def naïve?(x), do: x\r\nend\r\n',
        ["class M", "function M.naïve?/1"],
      ],
    ] as const) {
      const result = await analyze(path, content);
      assert.deepEqual(declared(result), expected, path);
      assert.deepEqual(findings(result), [], path);
    }
  });

  it("passes over Elixir definition macros that name nothing readable", async () => {
    const result = await analyze(
      "m.ex",
      [
        "defmodule M do",
        "  defmodule do",
        "  end",
        "  def()",
        '  def "quoted", do: 1',
        "  quote do",
        "    def injected, do: 1",
        "  end",
        "  defimpl unquote(protocol), for: Map do",
        "  end",
        "end",
        "",
      ].join("\n"),
    );
    assert.deepEqual(declared(result), ["class M"]);
  });

  it("reads a PowerShell command without arguments as declaring nothing", async () => {
    const result = await analyze("a.ps1", "Invoke-Expression\nNew-Item\n");
    assert.deepEqual(findings(result), []);
  });
});

describe("declarations that share a name", () => {
  async function declares(
    path: string,
    content: string,
    expected: readonly string[],
  ) {
    const result = await analyze(path, content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("keeps the members of unnamed Scala givens apart by the type each provides", async () => {
    await declares(
      "a.scala",
      "given Ordering[Int] with\n  def compare(x: Int, y: Int) = 0\ngiven Ordering[Long] with\n  def compare(x: Int, y: Int) = 0\n",
      [
        "method given Ordering[Int].compare(Int,Int)",
        "method given Ordering[Long].compare(Int,Int)",
      ],
    );
  });

  it("tells a Scala companion object from the opaque type it accompanies", async () => {
    await declares(
      "a.scala",
      "opaque type Id = Int\nobject Id:\n  def one = 1\n",
      ["type Id", "class Id$", "method Id$.one"],
    );
  });

  it("declares nothing for the members of a Scala structural type", async () => {
    await declares(
      "a.scala",
      "object A {\n  type R = AnyRef { def close(): Unit }\n  def close(): Unit = ()\n}\n",
      ["class A", "type A.R", "method A.close()"],
    );
  });

  it("keeps the members of unnamed Dart extensions apart by the whole type", async () => {
    await declares(
      "a.dart",
      "extension on List<int> { int sum() => 0; }\nextension on List<String> { int sum() => 1; }\n",
      ["method List<int>.sum", "method List<String>.sum"],
    );
  });

  it("declares nothing under a container the parser could not name", async () => {
    for (const [path, content] of [
      ["a.dart", "class {\n    int lost() => 1;\n}\n"],
      ["a.scala", "object {\n    def lost() = 1\n}\n"],
    ] as const) {
      const result = await analyze(path, content);
      assert.deepEqual(declared(result), [], content);
      assert.equal(result.status, "partial", content);
    }
  });

  it("reads a file of many Scala declarations in time", async () => {
    const content = `package p\n${Array.from({ length: 6000 }, (_, i) => `object O${i}\n`).join("")}`;
    const result = await analyze("a.scala", content);
    assert.equal(result.status, "ok");
    assert.equal(result.symbols.length, 6000);
  });
});

describe("Scala declarations in unusual places", () => {
  async function declares(content: string, expected: readonly string[]) {
    const result = await analyze("a.scala", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("reads declarations named with operator characters", async () => {
    await declares(
      "class =!=[A]\nobject =!=\ntrait :: {\n  def size = 0\n}\nenum +++ { case ::(** : Int) }\npackage object ++ {}\n",
      [
        "class =!=",
        "class =!=$",
        "interface ::",
        "method ::.size",
        "enum +++",
        "class +++.::",
        "property +++.::.**",
        "class ++",
      ],
    );
    await declares(
      "object O {\n  val ++ = 1\n  var -- = 2\n  val :: : Int\n  var ** : Int\n  val a, +- = 1\n  val -+, b = 1\n  type & = Int\n  object ~\n  class C(val ^ : Int)\n}\n",
      [
        "class O",
        "property O.++",
        "property O.--",
        "property O.::",
        "property O.**",
        "property O.a",
        "property O.+-",
        "property O.-+",
        "property O.b",
        "type O.&",
        "class O.~",
        "class O.C",
        "property O.C.^",
      ],
    );
  });

  it("reports the names a named tuple pattern binds", async () => {
    await declares("val (a = x, b = (c = y, d = _)) = t\n", [
      "variable x",
      "variable y",
    ]);
  });

  it("keeps a backquoted name with a dot or a dollar in one piece", async () => {
    await declares(
      "object `a.b` {\n  val `c$d` = 1\n}\nobject a {\n  object b\n}\n",
      ["class `a.b`", "property `a.b`.`c$d`", "class a", "class a.b"],
    );
  });

  it("takes the receiver of an extension from the list without using", async () => {
    await declares("extension (using Ord)(x: Int)\n  def f = x\n", [
      "method Int.f",
    ]);
    await declares("extension [A](using Order[A])(x: A)\n  def f = x\n", [
      "method A.f",
    ]);
    await declares("extension (using c: Ctx)(s: String)\n  def f = s\n", [
      "method String.f",
    ]);
  });

  it("keeps extensions that differ only in type-parameter bounds apart", async () => {
    await declares(
      "extension [A <: Int](x: List[A])\n  def f = 1\nextension [A <: String](x: List[A])\n  def f = 2\nextension [B](x: Set[B])\n  def g = 3\n",
      [
        "method [A<:Int]List[A].f",
        "method [A<:String]List[A].f",
        "method Set[B].g",
      ],
    );
  });

  it("declares nothing in an extension without a receiver, and keeps the rest", async () => {
    const result = await analyze(
      "a.scala",
      "extension (using Ord)\n  def f = 1\n\ndef g = 2\n",
    );
    assert.deepEqual(declared(result), ["function g"]);
  });

  it("reports an enum case with parameters as a class, and no plain case", async () => {
    await declares(
      "enum Shape:\n  case Circle(r: Double)\n  case Point extends Shape\n  case A, B\n",
      ["enum Shape", "class Shape.Circle", "property Shape.Circle.r"],
    );
  });

  it("marks a term that shares the name of a type beside it", async () => {
    await declares("type Tag[A] = Int\nlazy val Tag = 1\n", [
      "type Tag",
      "variable Tag$",
    ]);
    await declares("class E\ndef E(a: Int) = a\n", [
      "class E",
      "function E$(Int)",
    ]);
    await declares(
      "object O {\n  trait T\n  var T = 1\n  class C\n  given C: Show with\n    def show = 1\n}\n",
      [
        "class O",
        "interface O.T",
        "property O.T$",
        "class O.C",
        "property O.C$",
        "method O.C$.show",
      ],
    );
  });

  it("reports the members of every declaring body", async () => {
    await declares(
      "package p {\n  package object q { val a = 1 }\n  trait T { def b: Int }\n  class C { var c = 1 }\n  enum E { case X(d: Int); def e = 1 }\n  given Show with\n    def f = 1\n  extension (x: Int) def g = x\n}\n",
      [
        "class p.q",
        "property p.q.a",
        "interface p.T",
        "method p.T.b",
        "class p.C",
        "property p.C.c",
        "enum p.E",
        "class p.E.X",
        "property p.E.X.d",
        "method p.E.e",
        "method p.given Show.f",
        "method p.Int.g",
      ],
    );
  });

  it("declares nothing local to any expression", async () => {
    const bodies = [
      "x match { case 1 => val t = 2 }",
      "given Show[Int] = x match { case 1 => val t = 2; ??? }",
      "if a then\n    val t = 1",
      "for x <- xs do\n    val t = 1",
      "try { val t = 1 } finally { val u = 1 }",
      "while (a) { val t = 1 }",
      "new B { val t = 1 }",
      "xs.map { case x => val t = 1; t }",
      "{ val t = 1 }",
      "(x: Int) => { val t = 1 }",
      "if (a) { val t = 1 } else { val u = 1 }",
      "xs match\n    case Nil =>\n      val t = 1",
    ];
    for (const body of bodies) {
      const result = await analyze("a.scala", `object A {\n  ${body}\n}\n`);
      assert.deepEqual(
        declared(result).filter((item) => /\.[tu]$/.test(item)),
        [],
        body,
      );
    }
  });

  it("keeps a clean definition when the whole file is one syntax error", async () => {
    const result = await analyze("a.scala", "object C:\nelse\n");
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), ["class C"]);
  });

  it("takes only the first parameter list of a case class as members", async () => {
    await declares(
      "case class B(x: Int)(y: Int)\nclass C(val a: Int)(val b: Int, c: Int)\n",
      ["class B", "property B.x", "class C", "property C.a", "property C.b"],
    );
  });

  it("reports the names a val or var pattern binds, and no value it refers to", async () => {
    await declares(
      "val Some(c) = x\nval h :: t = l\nval (a, (b, d)) = y\nvar Foo(e, Bar(f)) = z\nval p @ (q, r) = w\nval (s: Int, u) = v\nval Array(g, rest @ _*) = arr\nval Person(name = n) = m\nval (Red, `Blue`, i) = o\nval Color.Green = 1\n",
      [..."chtabdefpqrsug".split(""), "rest", "n", "i"].map(
        (name) => `variable ${name}`,
      ),
    );
  });
});

describe("Dart constructors, operators and headers", () => {
  async function declares(content: string, expected: readonly string[]) {
    const result = await analyze("a.dart", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("names an extension type without its type parameters or constructor", async () => {
    await declares("extension type Id._(int v) {\n  int get a => v;\n}\n", [
      "class Id",
      "method Id.Id._",
      "accessor Id.a",
    ]);
    await declares("extension type Box<T>(T v) {\n  void open() {}\n}\n", [
      "class Box",
      "method Box.open",
    ]);
    await declares("extension type const P.of(int v) implements int {}\n", [
      "class P",
      "method P.P.of",
    ]);
  });

  it("reports the named primary constructor of a class", async () => {
    await declares("class Q.named(int a);\n", ["class Q", "method Q.Q.named"]);
  });

  it("keeps a factory, a getter, both minus operators and bounded extensions apart", async () => {
    await declares(
      "class B {\n  B();\n  factory B.from() => B();\n  int get from => 1;\n  B operator -() => this;\n  B operator -(B o) => this;\n}\n",
      [
        "class B",
        "method B.B",
        "method B.B.from",
        "accessor B.from",
        "method B.unary-",
        "method B.operator-",
      ],
    );
    await declares(
      "extension<T extends num> on List<T> { int f() => 0; }\nextension<T extends String> on List<T> { int f() => 1; }\nextension<E> on Set<E> { int g() => 1; }\n",
      [
        "method <T extends num>List<T>.f",
        "method <T extends String>List<T>.f",
        "method Set<E>.g",
      ],
    );
  });

  it("declares nothing local to a block", async () => {
    await declares(
      "var f = () {\n  void g() {}\n};\nvoid h() {\n  switch (x) {\n    case 1:\n      void i() {}\n  }\n}\n",
      ["variable f", "function h"],
    );
  });
});

describe("valid code the upstream grammars refuse", () => {
  async function declares(
    path: string,
    content: string,
    expected: readonly string[],
  ) {
    const result = await analyze(path, content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("reads Kotlin with a one-line class body and variables named open and set", async () => {
    await declares("a.kt", "class A { val x = 1 }\n", [
      "class A",
      "property A.x",
    ]);
    await declares("b.kt", "object O { const val A = 1; const val B = 2 }\n", [
      "class O",
      "property O.A",
      "property O.B",
    ]);
    await declares("c.kt", "fun f() {\n  open = isOpen\n  g()\n}\n", [
      "function f()",
    ]);
    await declares(
      "d.kt",
      "fun f() {\n  val bit = 1\n  set = set or bit\n}\n",
      ["function f()"],
    );
  });

  it("reads Swift with an empty value, several parameter attributes, sending results and unsafe locals", async () => {
    for (const content of [
      "func f() {\n  let done: Void = ()\n}\n",
      "func f(@B @C _ body: () -> Int) {}\n",
      "func f(_ make: () -> sending Int) {}\n",
      "func f() {\n  nonisolated(unsafe) let value = 1\n}\n",
    ]) {
      const result = await analyze("a.swift", content);
      assert.equal(result.status, "ok", content);
      assert.equal(result.symbols.length, 1, content);
    }
  });

  it("leaves out a name the grammar cut short", async () => {
    // A combining mark or a middle dot is no letter to the Kotlin grammar, which
    // stops before it and reports no error.
    for (const content of [
      "class e\u0301clair\n",
      "class x\u00B7y { fun whole() {} }\n",
      "val e\u0301clair = 1\n",
    ]) {
      const cut = await analyze("a.kt", content);
      assert.deepEqual(declared(cut), [], content);
      assert.deepEqual(findings(cut), ["DECLARATION_PARSE_ERROR@1"], content);
    }
    await declares("c.kt", "fun gr\u00F8nn() {}\n", ["function gr\u00F8nn()"]);
  });
});

describe("comments between the parts of a declaration", () => {
  async function declares(path: string, content: string, expected: string[]) {
    const result = await analyze(path, content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("keeps Kotlin and Swift names and signatures free of comments", async () => {
    await declares(
      "a.kt",
      "package /* c */ a.b\nfun f(x: Int /* c */, y: /* d */ String // e\n) {}\n",
      ["function a.b.f(Int,String)"],
    );
    await declares(
      "a.swift",
      "func f(a /* c */ : /* d */ Int) -> /* e */ String {}\nextension Array where /* f */ Element == /* g */ Int {}\n",
      [
        "function f(a:Int)->String",
        "class extension Array where Element == Int",
      ],
    );
  });

  it("keeps Dart and Scala locators free of comments", async () => {
    await declares(
      "a.dart",
      "class V { V operator -(/* none */) => this; V operator -(V o) => o; }\nextension on List< /* a */ int> { void sum() {} }\n",
      [
        "class V",
        "method V.unary-",
        "method V.operator-",
        "method List<int>.sum",
      ],
    );
    await declares(
      "a.scala",
      "given Ordering[ /* d */ Int] with\n  def compare(a: Int, b: Int) = 0\nextension (x: List[ /* e */ Int]) def twice = 1\n",
      ["method given Ordering[Int].compare(Int,Int)", "method List[Int].twice"],
    );
  });

  it("keeps words apart where a comment alone divided them", async () => {
    await declares("a.swift", "func f() -> any/* c */P {}\n", [
      "function f()->any P",
    ]);
    await declares("a.kt", "class A(val x: Int = y)\n", [
      "class A",
      "property A.x",
    ]);
  });

  it("leaves no trace of a comment in a locator", async () => {
    for (const [path, code] of [
      [
        "a.kt",
        "class A(val ¤x: Int = y) { fun f(a: (¤Int, String¤) -> Unit, b: a¤.b.C) {} }\nfun (¤suspend () -> Unit).g() {}\n",
      ],
      ["a.swift", "func f<T¤: P>(a: (¤Int, T¤)) -> Set<¤T¤> where¤ T¤: Q {}\n"],
      [
        "a.scala",
        "object O { def f(b: (¤Int, String¤) => Unit)(c: a¤.B) = 1 }\n",
      ],
      ["a.dart", "extension on Map<¤String, int¤> { void f() {} }\n"],
    ] as const) {
      const plain = declared(await analyze(path, code.replaceAll("¤", "")));
      for (const comment of ["/* c */", " /* c */ "])
        assert.deepEqual(
          declared(await analyze(path, code.replaceAll("¤", comment))),
          plain,
          `${comment} ${code}`,
        );
    }
  });

  it("pairs Lua names with values past comments and attributes", async () => {
    await declares(
      "a.lua",
      "local a <const>, b <const> = function() end, function() end\nlocal g <close>, h <const> = 1, function() end\ne, f = 1, --[[z]] function() end\nlocal c, --[[x]] d = 1, function() end\nM --[[m]] . --[[n]] z = function() end\nrawset( --[[1]] M, --[[2]] 'y', --[[3]] function() end)\n",
      [
        "function a",
        "function b",
        "function h",
        "function f",
        "function d",
        "function M.z",
        "function M.y",
      ],
    );
  });

  it("reads Elixir targets and heads past comments", async () => {
    await declares(
      "a.ex",
      'defmodule M do\n  def (\n    # c\n    a ++ b\n  ), do: 1\n  defimpl P, for: [A, # c\n    B] do\n  end\n  # above the documentation\n  @doc "d"\n  def g(x), do: x\nend\n',
      [
        "class M",
        "function M.++/2",
        "class P.A",
        "class P.B",
        "function M.g/1",
      ],
    );
    const result = await analyze(
      "a.ex",
      'defmodule M do\n  # above\n  @doc "d"\n  def g(x), do: x\nend\n',
    );
    assert.equal(result.symbols.at(-1)?.startLine, 3);
  });
});

describe("Lua table paths and Elixir generated code", () => {
  async function reads(
    path: string,
    content: string,
    expected: string[],
    gaps: string[] = [],
  ) {
    const result = await analyze(path, content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), gaps, content);
  }
  const computed = (line: number) =>
    `LUA_COMPUTED_FUNCTION_UNAVAILABLE@${line}`;

  it("invents no Lua name for a key only known at run time", async () => {
    await reads(
      "a.lua",
      "local M = {\n  [k] = { run = function() end },\n  [events.A] = { on = function() end },\n  ['x y'] = { f = function() end },\n  ['z'] = { g = function() end },\n  [1] = { h = function() end },\n}\n",
      ["function M.x y.f", "function M.z.g"],
      [computed(2), computed(3)],
    );
    await reads(
      "a.lua",
      "M[name].a.b = function() end\nreg[kind].handler = function() end\nM[name] = { run = function() end }\nrawset(M[name], 'x', function() end)\n",
      [],
      [computed(1), computed(2), computed(3), computed(4)],
    );
  });

  it("reads Lua tables that reach their name through or and calls", async () => {
    await reads(
      "a.lua",
      "local M = M or { a = function() end }\nN = N or { b = function() end }\nlocal P = setmetatable({ c = function() end }, mt)\nlocal C = class({ d = function(self) end })\nK = Class { e = function() end }\nrawset(M, 'x', function() end)\nrawset(M, 'y', { h = function() end })\nlocal T = ({ i = function() end })\nsetup({ nested = { callback = function() end } })\nlocal q = two({ f = function() end }, 1)\nreturn setmetatable({ g = function() end }, mt)\n",
      [
        "function M.a",
        "function N.b",
        "function P.c",
        "function C.d",
        "function K.e",
        "function M.x",
        "function M.y.h",
        "function T.i",
        "function g",
      ],
    );
  });

  it("reads an only-argument table only for a call that makes a class", async () => {
    for (const call of [
      "class",
      "pl.class",
      "MyClass",
      "oo.defineclass",
      "Base:extend",
      "Base.extends",
      "Base:subclass",
      "oo.derive",
      "Widget",
    ])
      await reads("a.lua", `local C = ${call}({ f = function() end })\n`, [
        "function C.f",
      ]);
    for (const call of ["class", "Base:extend"])
      await reads("a.lua", `return ${call}({ f = function() end })\n`, [
        "function f",
      ]);
    await reads(
      "a.lua",
      "local T = { [k] = { a = { f = function() end } } }\n",
      [],
      [computed(1)],
    );
    const request = "r = http.request{ sink = function() end }\n";
    await reads(
      "a.lua",
      `local q = t:select{ where = function() end }\nlocal ${request}${request}classify.run{ f = function() end }\n`,
      [],
    );
  });

  it("reports Elixir definitions that run-time code adds to a module", async () => {
    for (const body of [
      "Module.eval_quoted(__MODULE__, quoted)",
      "Code.eval_quoted(quoted, [], __ENV__)",
      'Code.eval_string("def a, do: 1", [], __ENV__)',
      "defmacro __before_compile__(_) do\n    quote do\n      def x, do: 1\n    end\n  end",
      "@before_compile {__MODULE__, :gen}\n  defmacro gen(_) do\n    quote do\n      def x, do: 1\n    end\n  end",
    ]) {
      const result = await analyze("a.ex", `defmodule M do\n  ${body}\nend\n`);
      assert.equal(result.status, "partial", body);
    }
    await reads("a.ex", 'defmodule M do\n  Code.eval_string("1")\nend\n', [
      "class M",
    ]);
  });

  it("names Elixir modules written absolutely outside their parent", async () => {
    await reads(
      "a.ex",
      "defmodule A do\n  defmodule Elixir.Top do\n  end\n  defmodule :atom_mod do\n  end\n  defguardp is_x(x) when x > 0\n  defimpl Elixir.P, for: Elixir.Map do\n  end\nend\n",
      [
        "class A",
        "class Top",
        "class :atom_mod",
        "function A.is_x/1",
        "class P.Map",
      ],
    );
  });
});

describe("valid Zig and PowerShell the upstream grammars refuse", () => {
  it("reads Zig and PowerShell that the upstream grammars refuse", async () => {
    for (const [path, content, expected] of [
      [
        "a.zig",
        "const E = struct {};\nfn async(await: u8) void {}\nconst S = struct {\n    e: error{Bad},\n};\n",
        ["class E", "function async", "class S"],
      ],
      [
        "a.ps1",
        "[Flags()]\nenum F { A }\nfunction go {\n  $x -band 1\n  & { }\n  break outer\n}\n",
        ["enum F", "function go"],
      ],
    ] as const) {
      const result = await analyze(path, content);
      assert.deepEqual(declared(result), expected, path);
      assert.deepEqual(findings(result), [], path);
    }
  });
});

describe("Kotlin declarations in unusual places", () => {
  async function declares(content: string, expected: readonly string[]) {
    const result = await analyze("a.kt", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("keeps the members of each enum entry apart", async () => {
    await declares(
      "enum class E { A { fun f() = 1 }, B { fun f() = 2 }; abstract fun f(): Int }\n",
      ["enum E", "method E.A.f()", "method E.B.f()", "method E.f()"],
    );
  });

  it("marks a property that shares the name of a type beside it", async () => {
    await declares(
      "class T\nval T = 1\ntypealias U = Int\nval U = 2\nval T.size get() = 1\nclass size\nval String.size get() = 1\n",
      [
        "class T",
        "variable T$",
        "type U",
        "variable U$",
        "property T.size",
        "class size",
        "property String.size",
      ],
    );
  });

  it("reports the members of every declaring Kotlin body", async () => {
    await declares(
      "package p\nclass C(val x: Int) {\n  constructor() : this(0)\n  companion object { fun of() = 1 }\n}\nenum class E { A; fun g() {} }\nobject O { val y = 1 }\nval (a, b) = q\n",
      [
        "class p.C",
        "property p.C.x",
        "method p.C.constructor()",
        "class p.C.Companion",
        "method p.C.Companion.of()",
        "enum p.E",
        "method p.E.g()",
        "class p.O",
        "property p.O.y",
        "variable p.a",
        "variable p.b",
      ],
    );
  });

  it("declares nothing local to a Kotlin expression", async () => {
    const bodies = [
      "val o = if (x) { val t = 1 } else { val u = 1 }",
      "init { val t = 1 }",
      "constructor() { val t = 1 }",
      "val k: Int get() { val t = 1; return t }",
      "val g = object : X { val t = 1 }",
      "val l = xs.map { val t = 1; t }",
      "fun f() { for (i in l) { val t = 1 } }",
      "val w = when (x) { 1 -> { val t = 1 }; else -> 0 }",
    ];
    for (const body of bodies) {
      const result = await analyze("a.kt", `class A {\n  ${body}\n}\n`);
      assert.deepEqual(
        declared(result).filter((item) => /\.[tu]$/.test(item)),
        [],
        body,
      );
    }
  });

  it("reads named context parameters", async () => {
    await declares(
      "context(logger: Logger)\nfun log() {}\nclass A {\n  context(a: B<C>, _: D)\n  fun f() {}\n}\n",
      ["function log()", "class A", "method A.f()"],
    );
  });

  it("reports a file with context receivers as partly read, and names nothing wrongly", async () => {
    for (const [content, expected] of [
      ["context(Logger, Scope)\nfun log() {}\n", ["function log()"]],
      ["class A\ncontext(Logger) class B {\n  fun lost() {}\n}\n", ["class A"]],
      ["class A {\n  context(Logger)\n  fun f() {}\n}\n", []],
    ] as const) {
      const result = await analyze("a.kt", content);
      assert.equal(result.status, "partial", content);
      assert.deepEqual(declared(result), expected, content);
    }
  });

  it("reads a modifier after an annotation as a modifier", async () => {
    for (const annotation of ["@A ", "@A\n", '@A("x")\n', "@A\n@B\n"]) {
      await declares(
        `${annotation}open class C\n${annotation}annotation class D\n${annotation}const val e = 1\n${annotation}actual class F actual constructor()\n${annotation}expect fun g()\n${annotation}inner class H\n${annotation}enum class I { J }\n${annotation}open fun k() {}\n`,
        [
          "class C",
          "class D",
          "variable e",
          "class F",
          "function g()",
          "class H",
          "enum I",
          "function k()",
        ],
      );
    }
    const after = 'fun a() {}\n// c\n@S("x")\nprivate fun b() {}\n';
    await declares(after, ["function a()", "function b()"]);
  });

  it("reads a modifier that stands on a line of its own", async () => {
    await declares(
      "open\nclass A\nopen\nfun f() {}\ndata\nclass B(val x: Int)\nclass C {\n  open\n  val y = 1\n}\n",
      [
        "class A",
        "function f()",
        "class B",
        "property B.x",
        "class C",
        "property C.y",
      ],
    );
  });

  it("reads the body of a class that delegates as its body", async () => {
    await declares(
      "class A(m: M) : R by m {\n  val e = 1\n  fun k() {}\n}\nobject O : R by make(1) { fun f() {} }\n",
      ["class A", "property A.e", "method A.k()", "class O", "method O.f()"],
    );
  });

  it("never calls a .kt file whole that holds a statement at top level", async () => {
    const content = "fun a() {}\nrun { }\nfun b() {}\n";
    const source = await analyze("a.kt", content);
    assert.equal(source.status, "partial");
    assert.deepEqual(findings(source), ["KOTLIN_STATEMENT_UNREAD@2"]);
    const script = await analyze("a.kts", content);
    assert.equal(script.status, "ok");
  });

  it("reports a declaration word read as a name", async () => {
    for (const path of ["a.kt", "a.kts"]) {
      const result = await analyze(path, "if (x) open class C\n");
      assert.equal(result.status, "partial", path);
      assert.ok(
        findings(result).some((item) =>
          item.startsWith("KOTLIN_STATEMENT_UNREAD"),
        ),
        path,
      );
    }
    const script = await analyze("a.kts", "val t = listOf(String::class)\n");
    assert.equal(script.status, "ok");
  });

  it("reports context receivers only where a declaration would stand", async () => {
    for (const content of [
      "context(Logger) x = 1\n",
      "context(Logger) fun log() {}\n",
    ]) {
      const result = await analyze("a.kts", content);
      assert.ok(
        findings(result).includes("CONTEXT_RECEIVERS_UNREAD@1"),
        content,
      );
    }
    await declares("fun f() {\n  context(x) { }\n}\n", ["function f()"]);
  });

  it("tells overloads apart by type parameters and their bounds", async () => {
    await declares(
      "fun f(vararg x: /* c */ Int) {}\nclass C { constructor(vararg s: String) }\nfun f(x: Int) {}\nfun <T> f(x: Int) {}\nfun <T : Number> f(x: Int) {}\nfun <T> f(x: Int) where T : CharSequence {}\nval <T : Number> List<T>.s get() = 1\nval <T : CharSequence> List<T>.s get() = 1\nval <T> List<T>.head get() = 1\n",
      [
        "function f(vararg Int)",
        "class C",
        "method C.constructor(vararg String)",
        "function f(Int)",
        "function f<T>(Int)",
        "function f<T:Number>(Int)",
        "function f<T>(Int) where T:CharSequence",
        "property <T:Number>List<T>.s",
        "property <T:CharSequence>List<T>.s",
        "property List<T>.head",
      ],
    );
  });

  it("locates an extension under its receiver as a type alone", async () => {
    await declares(
      "val (() -> Unit).done get() = 1\nfun (() -> Unit).twice() {}\nfun @receiver:Ann String.g() {}\nval @receiver:Ann String.p get() = 1\nfun String./*c*/j() {}\nfun String? /*c*/ . k() {}\nfun List</* x */ @B Int>.m() {}\nval String?.n get() = 1\n",
      [
        "property (() ->Unit).done",
        "function (() ->Unit).twice()",
        "function String.g()",
        "property String.p",
        "function String.j()",
        "function String?.k()",
        "function List<Int>.m()",
        "property String?.n",
      ],
    );
  });

  it("reads a file of many Kotlin declarations in time", async () => {
    const content = `package p\n${Array.from({ length: 8000 }, (_, i) => `fun f${i}() = 1\n`).join("")}`;
    const result = await analyze("a.kt", content);
    assert.equal(result.status, "ok");
    assert.equal(result.symbols.length, 8000);
  });
});

describe("Swift declarations in unusual places", () => {
  async function declares(content: string, expected: readonly string[]) {
    const result = await analyze("a.swift", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("keeps the members of differently constrained extensions apart", async () => {
    await declares(
      "extension Array where Element == Int {\n  func sum() -> Int { 0 }\n  var total: Int { 0 }\n  struct N { func n() {} }\n}\nextension Array where Element == String {\n  func sum() -> Int { 0 }\n  var total: Int { 0 }\n}\nextension Array {\n  func plain() {}\n}\nstruct S<T> where T: P { func f() {} }\n",
      [
        "class extension Array where Element == Int",
        "method Array.sum()->Int where Element == Int",
        "property Array.total where Element == Int",
        "class Array.N where Element == Int",
        "method Array.N.n() where Element == Int",
        "class extension Array where Element == String",
        "method Array.sum()->Int where Element == String",
        "property Array.total where Element == String",
        "class extension Array",
        "method Array.plain()",
        "class S",
        "method S.f()",
      ],
    );
  });

  it("marks a protocol requirement and a member of the type itself", async () => {
    await declares(
      "protocol P {\n  static var v: Int { get }\n  func f()\n  init()\n  associatedtype E\n}\nextension P {\n  static var v: Int { 0 }\n  func f() {}\n  typealias E = Int\n}\nstruct S {\n  static func g() {}\n  func g() {}\n  class var c: Int { 0 }\n  var c: Int { 0 }\n  static let (a, b) = (1, 2)\n  static prefix func ++ (x: S) {}\n  static postfix func ++ (x: S) {}\n}\n",
      [
        "interface P",
        "property P.requirement static v",
        "method P.requirement f()",
        "method P.requirement init()",
        "type P.requirement E",
        "class extension P",
        "property P.static v",
        "method P.f()",
        "type P.E",
        "class S",
        "method S.static g()",
        "method S.g()",
        "property S.static c",
        "property S.c",
        "property S.static a",
        "property S.static b",
        "method S.static prefix ++(x:S)",
        "method S.static postfix ++(x:S)",
      ],
    );
  });

  it("tells overloads apart by return type, bounds and async", async () => {
    await declares(
      "func f() -> A? {}\nfunc f() -> B? {}\nfunc f() async -> A? {}\nfunc g() -> Void {}\nfunc h() -> () {}\nfunc e<T>(_ x: T) {}\nfunc e<T: A>(_ x: T) {}\nfunc e<T>(_ x: T) where T: B {}\nstruct S {\n  subscript(i: Int) -> A { a }\n  subscript(i: Int) -> B { b }\n}\n",
      [
        "function f()->A?",
        "function f()->B?",
        "function f() async->A?",
        "function g()",
        "function h()",
        "function e(_:T)",
        "function e<T:A>(_:T)",
        "function e<T>(_:T) where T:B",
        "class S",
        "method S.subscript(i:Int)->A",
        "method S.subscript(i:Int)->B",
      ],
    );
  });

  it("numbers identical extension headers, wherever their lines stand", async () => {
    const blocks = [
      "extension A {\n  func f() {}\n}",
      "extension A {\n  func g() {}\n}",
      "extension A: P {}",
      "extension A where T == Int {}",
      "extension A {}",
    ];
    const names = [
      "class extension A",
      "method A.f()",
      "class extension A#2",
      "method A.g()",
      "class extension A:P",
      "class extension A where T == Int",
      "class extension A#3",
    ];
    const source = `${blocks.join("\n")}\n`;
    const moved = `// note\nstruct B {}\n\n${blocks.join("\n\n// note\n\n")}\n`;
    for (const content of [source, moved]) {
      const result = await analyze("a.swift", content);
      assert.equal(result.status, "ok");
      assert.deepEqual(
        declared(result).filter((item) => item !== "class B"),
        names,
      );
    }
    const branches = "#if X\nextension A {}\n#else\nextension A {}\n#endif\n";
    assert.deepEqual(declared(await analyze("a.swift", branches)), [
      "class extension A",
      "class extension A#2",
    ]);
  });

  it("reports a macro as a function and no deinitializer", async () => {
    await declares(
      'public macro stringify<T>(_ value: T) -> (T, String) = #externalMacro(module: "A", type: "B")\nactor A { deinit {} }\n',
      ["function stringify(_:T)->(T,String)", "class A"],
    );
  });

  it("reports conditional compilation as not evaluated", async () => {
    const result = await analyze(
      "a.swift",
      "#if os(macOS)\nfunc a() {}\n#elseif X\nfunc a() {}\n#else\nfunc c() {}\n#endif\n",
    );
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), [
      "function a()@2:5",
      "function a()@4:5",
      "function c()",
    ]);
    assert.deepEqual(
      findings(result).filter((item) => item.startsWith("PREPROCESSOR")),
      [1, 3, 5].map((line) => `PREPROCESSOR_CONDITION_UNRESOLVED@${line}`),
    );
  });

  it("reports the names a tuple pattern binds, at any depth", async () => {
    await declares("let (a, (b, (c, d))) = x\nstruct S { var (e, f) = y }\n", [
      "variable a",
      "variable b",
      "variable c",
      "variable d",
      "class S",
      "property S.e",
      "property S.f",
    ]);
  });

  it("reports the members of every declaring Swift body", async () => {
    await declares(
      "protocol P { var a: Int { get }\n func b() }\nenum E { case x\n func c() {} }\nfinal class C { static let d = 1\n init() {} }\n",
      [
        "interface P",
        "property P.requirement a",
        "method P.requirement b()",
        "enum E",
        "method E.c()",
        "class C",
        "property C.static d",
        "method C.init()",
      ],
    );
  });

  it("declares nothing local to a Swift statement or closure", async () => {
    const bodies = [
      "if true { let t = 1 }",
      "for i in x { let t = 1 }",
      "guard let s = o else { let t = 1 }",
      "switch v { case 1: let t = 1 }",
      "do { let t = 1 } catch { let u = 1 }",
      "while a { let t = 1 }",
      "repeat { let t = 1 } while a",
      "defer { let t = 1 }",
      "let k = { let t = 1; return t }()",
      "var y: Int { let t = 1; return t }",
      "func g() { func t() {} }",
    ];
    for (const body of bodies) {
      const result = await analyze("a.swift", `${body}\n`);
      assert.deepEqual(
        declared(result).filter((item) => / [tu](\(.*\))?$/.test(item)),
        [],
        body,
      );
    }
  });
});

describe("comments and drive paths in PowerShell and Zig", () => {
  async function declares(path: string, content: string, expected: string[]) {
    const result = await analyze(path, content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("names PowerShell and Zig declarations past comments", async () => {
    await declares(
      "a.ps1",
      "class <# e #> A <# f #> : B { [int] $x <# g #> = 1\n  [void] <# h #> M([<# i #> string] $a) { }\n}\nenum <# j #> E { X }\n",
      ["class A", "property A.x", "method A.M(string)", "enum E"],
    );
    await declares(
      "a.zig",
      "const // a\nA = struct {};\nconst B = enum { x } // b\n;\nconst C = B; // c\n",
      ["class A", "enum B"],
    );
  });

  it("reads merged Zig error sets and containers chosen by a condition", async () => {
    await declares(
      "a.zig",
      'const E = error{A} || Other;\nconst F = A || B;\nconst t = if (on) @import("t") else struct {\n    fn enter() void {}\n};\n',
      ["enum E", "enum F", "class t", "method t.enter"],
    );
  });

  it("reports every PowerShell write to the function drive", async () => {
    for (const command of [
      "Set-Content function:\\foo { 1 }",
      'Set-Content -Path "function:$n" -Value $v',
      'Set-Content -Value "x" -Path function:foo',
      "si function:x { }",
      "microsoft.powershell.management\\Set-Item function:x { }",
      "Set-Item -LiteralPath:function:x -Value { }",
      "Copy-Item function:a function:b",
      "cp -Destination function:b -Path function:a",
      "Rename-Item function:a b",
    ]) {
      const result = await analyze("a.ps1", `${command}\n`);
      assert.equal(result.status, "partial", command);
    }
    await declares(
      "a.ps1",
      "Set-Content file.txt 'function: x'\nCopy-Item function:a out.txt\nGet-Content function:a\nRemove-Item function:a\nSet-Item env:PATH 'x'\n$h = @{ 'function:x' = { } }\n",
      [],
    );
  });
});

describe("a type with thousands of members", () => {
  it("reads a large PowerShell class and Zig container within the deadline", async () => {
    const many = (member: (index: number) => string) =>
      Array.from({ length: 1500 }, (_, index) => member(index)).join("\n");
    for (const [path, content] of [
      [
        "a.ps1",
        `class A {\n${many((i) => `[int] $p${i}\n[void] M${i}([int] $a) { }`)}\n}\n`,
      ],
      [
        "a.zig",
        `const A = struct {\n${many((i) => `pub fn m${i}() void {}\nconst C${i} = struct {};`)}\n};\n`,
      ],
    ] as const) {
      const result = await analyze(path, content);
      assert.equal(result.status, "ok", path);
      assert.equal(result.symbols.length, 3001, path);
    }
  });
});

describe("Zig containers bound through expressions", () => {
  async function declares(content: string, expected: string[]) {
    const result = await analyze("a.zig", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("names the containers of a switch, an orelse, a catch or a labelled block", async () => {
    await declares(
      "const A = switch (os) { .w => struct { pub fn open() void {} }, else => u8 };\n",
      ["class A", "method A.open"],
    );
    await declares(
      "pub fn F(comptime T: type) type {\n    return switch (T) {\n        u8 => struct { pub fn a() void {} },\n        else => blk: { break :blk struct { pub fn b() void {} }; },\n    };\n}\n",
      ["function F", "method F.a", "method F.b"],
    );
    await declares(
      "const O = maybe orelse struct { fn o() void {} };\nconst C = maybe catch |e| struct { fn c() void {} };\nconst M = comptime struct { fn m() void {} };\nconst P = (struct { fn p() void {} });\nconst L = comptime blk: { break :blk enum { x }; };\nconst I = if (x) (struct {}) else void;\nconst n = if (x) 1 else 2;\nconst F = fn (u8) void;\n",
      [
        "class O",
        "method O.o",
        "class C",
        "method C.c",
        "class M",
        "method M.m",
        "class P",
        "method P.p",
        "enum L",
        "class I",
        "type F",
      ],
    );
  });

  it("names the members of anonymous containers after what holds them", async () => {
    await declares(
      "const S = struct {\n    contents: struct { pub fn get() void {} },\n    pub usingnamespace struct { pub fn u() void {} };\n};\nvar v = struct { fn w() void {} }{};\nconst W = std.Wrap(struct { fn q() void {} });\n",
      ["class S", "method S.contents.get", "method S.u", "method v.w"],
    );
  });
});

describe("PowerShell script blocks, classes and drive paths", () => {
  async function reads(
    content: string,
    expected: string[],
    gaps: string[] = [],
  ) {
    const result = await analyze("a.ps1", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), gaps, content);
  }
  const dynamic = (line: number) =>
    `POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@${line}`;

  it("reports the declarations of a script's named blocks", async () => {
    await reads(
      "param($p)\ndynamicparam { function A {} }\nbegin { class B {} }\nprocess { enum C { x } }\nend { function D {} }\nclean { function E {} }\n",
      ["function A", "class B", "enum C", "function D", "function E"],
    );
    await reads("function f { begin { function local {} } end {} }\n", [
      "function f",
    ]);
  });

  it("reads base calls, qualified base types and one-line parameters", async () => {
    await reads(
      "class K : B {\n  K()\n    : base() {\n  }\n  L([int] $a) : base($a, 1) {}\n}\nclass E1 : System.Exception {}\nclass E2 : B, System.IDisposable { [void] Dispose() {} }\nclass E3 : System.Collections.Generic.List[int] {}\nfunction f { param($a) $a }\nenum E : uint32 { A = 1 }\n$sb = { param($x) $x }\nconfiguration Web { param($n) Node $n { File a { DestinationPath = 'x' } } }\n",
      [
        "class K",
        "method K.K()",
        "method K.L(int)",
        "class E1",
        "class E2",
        "method E2.Dispose()",
        "class E3",
        "function f",
        "enum E",
        "function Web",
      ],
    );
  });

  it("keeps commands and keys that share a block keyword's spelling", async () => {
    await reads(
      "process $x\nend\nclean $dir\n& { Clean = $true; Configuration = 1 }\nconfiguration -x\nfunction f { Process-Item $x; End-Thing }\n",
      ["function f"],
    );
  });

  it("reads a quoted function name without its quotes", async () => {
    await reads("function 'q' {}\n", ["function q"]);
  });

  it("says when a UTF-16 script was read as UTF-8", async () => {
    const utf16 = Buffer.from("\uFEFFfunction Get-A { }\r\n", "utf16le");
    const result = await analyze("a.ps1", utf16.toString("utf8"));
    assert.equal(result.status, "partial");
    assert.ok(
      findings(result).some((item) =>
        item.startsWith("POWERSHELL_ENCODING_UNAVAILABLE"),
      ),
    );
    assert.deepEqual(declared(result), []);
  });

  it("reads empty and comment-only files", async () => {
    for (const content of ["", "\n", "# c\n", "<# block #>\n", "param($a)\n"])
      await reads(content, []);
  });

  it("counts only a command's path and declaring text", async () => {
    await reads(
      'New-Item -ItemType File -Path $log -Value "Error in function: $name"\nSet-Content -Path $f -Value "function:foo"\nInvoke-Expression "$tool --class Foo"\nSet-Content -Force out.txt function:x\nInvoke-Expression "echo a function b"\n',
      [],
    );
    for (const command of [
      "Set-Item -Force function:x { }",
      "New-Item -ItemType Function -Path function:x",
      'iex "class A {}"',
      "Invoke-Expression -Command 'x; filter F {}'",
      "rni -Path function:a -NewName b",
      "ren function:a b",
      "ac -Path:function:x v",
      "cp function:a -Destination function:b",
      "Copy-Item x.txt function:b",
      "function ${function:x} {}",
      "Copy-Item -Path x.txt function:b",
      "Set-Content -Path out.txt, function:x v",
    ])
      await reads(`${command}\n`, [], [dynamic(1)]);
  });

  it("keeps what a block value or a method declares local", async () => {
    await reads(
      "$a = { function inner {} }\nclass C { [void] M() { function helper {} } }\nfunction private:p {}\nclass D { [void] N([STRING] $s) {} }\n",
      [
        "class C",
        "method C.M()",
        "function p",
        "class D",
        "method D.N(string)",
      ],
    );
  });
});

describe("PowerShell using lines, strings and switch clauses", () => {
  async function reads(content: string, expected: string[]) {
    const result = await analyze("a.ps1", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("reads a script's param and named blocks after using lines", async () => {
    await reads(
      "using namespace System.IO\nparam([string]$a)\nbegin {\n  function h {}\n}\n",
      ["function h"],
    );
    await reads("using module Foo\nbegin {\n  function h {}\n}\n", [
      "function h",
    ]);
    await reads(
      "using namespace System.IO;\nusing assembly x.dll\n[CmdletBinding()]\nparam()\nfunction f {}\n",
      ["function f"],
    );
    await reads(
      'using module @{\n  ModuleName = "a;b" # }\n  ModuleVersion = "1.0"\n}; using assembly \'x y.dll\' <# c #>\nparam()\nfunction g {}\n',
      ["function g"],
    );
  });

  it("reads no comment inside a string", async () => {
    await reads(
      '$open = "<#"\nfunction hidden {}\n$close = "#>"\nfunction b {}\n',
      ["function hidden", "function b"],
    );
    await reads(
      '$x = "a <# b"\nfunction c {}\n<# doc #>\n$y = @"\n<# not a comment\n"@\nfunction d {}\n$z = "$x <#"\nfunction e {}\n$w = "$("<#") #>"\n',
      ["function c", "function d", "function e"],
    );
    await reads(
      '$v = @"\ntext\n$("<#")\n$x\n"@\nfunction g {}\n$close = "#>"\n',
      ["function g"],
    );
  });

  it("reads a block whose brace follows a comment, and clean in a function", async () => {
    await reads("begin # setup\n{\n  function g {}\n}\n", ["function g"]);
    await reads("process <# each #>\n{\n  class P {}\n}\n", ["class P"]);
    await reads("function f { clean { function local {} } }\n", ["function f"]);
  });

  it("reads quoted switch patterns, one-line clauses and class attributes", async () => {
    await reads(
      'function a {\n  switch -regex ($l) {\n    "^(x)$" { 1 }\n    "a b" { 2 }\n  }\n}\n',
      ["function a"],
    );
    await reads("function b { switch ($x) { 1 { 2 } default { 3 } } }\n", [
      "function b",
    ]);
    await reads("[DscResource()]\nclass Res {}\n", ["class Res"]);
  });

  it("reports every run-time name written to the function drive", async () => {
    for (const command of [
      'New-Item -Name "function:$n" -Value $sb',
      "Set-Item -wi function:$n $sb",
      "Set-Item -cf function:$n $sb",
      'Invoke-Expression $("function $n { }")',
      "New-Item -Path (Join-Path function: $n) -Value $sb",
      'iex "`nfunction $n { }"',
    ]) {
      const result = await analyze("a.ps1", `${command}\n`);
      assert.deepEqual(
        findings(result),
        ["POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE@1"],
        command,
      );
    }
  });
});

describe("Zig values that are not types", () => {
  async function declares(content: string, expected: string[]) {
    const result = await analyze("a.zig", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("keeps the methods of a returned instance local", async () => {
    await declares(
      "pub fn init() Iface {\n    return struct { pub fn run() void {} }{};\n}\npub fn mk() !Foo {\n    return foo() catch struct { fn c() void {} }{};\n}\npub fn T() type {\n    return maybe orelse struct { pub fn t() void {} };\n}\n",
      ["function init", "function mk", "function T", "method T.t"],
    );
  });

  it("names nothing after a tuple field, which has no name", async () => {
    await declares(
      "const S = struct {\n    tuple: struct { struct { fn anon() void {} }, u8 },\n};\n",
      ["class S"],
    );
  });
});

describe("an Elixir attribute named like an inherited key", () => {
  it("declares nothing", async () => {
    const result = await analyze(
      "a.ex",
      "defmodule A do\n  @constructor make(x)\n  @toString render(x)\n  @valueOf raw(x)\n  @hasOwnProperty own(x)\n  @__proto__ parent(x)\n  def f(x), do: x\nend\n",
    );
    assert.deepEqual(declared(result), ["class A", "function A.f/1"]);
  });
});
