import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { type Tarballs, checkPrologAvailable, packAll } from "./helpers.js";
import { assertStagedNames } from "./staged-names.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/** Declarations an installed analyzer has to report, one file per language. */
const fixtures = [
  {
    path: "src/sample.c",
    source: "union Value { int i; float f; };\ntypedef unsigned long word_t;\n",
    names: ["union.Value", "typedef.word_t"],
  },
  {
    path: "src/sample.cpp",
    // A member declared and defined is one declaration, a specialization is
    // named with its arguments, an extern template declares nothing, and a
    // local built with arguments is a variable.
    source:
      "using Items = int;\nstruct Outer::Inner { int size; };\nvoid Outer::Store::open() { Lock guard(mutex_); }\nstruct Box { void shut(); };\nvoid Box::shut() {}\ntemplate <> struct Slot<int> {};\ntemplate <class T> concept Small = sizeof(T) < 8;\nFlag::operator int() const { return 0; }\nextern template void* make<long>(void*);\n",
    names: [
      "typedef.Items",
      "struct.Outer.Inner",
      "Outer.Store.open()",
      "struct.Box",
      "Box.shut()",
      "struct.Slot<int>",
      "Small",
      "Flag.operator int() const",
    ],
  },
  {
    path: "src/sample.cs",
    source:
      "enum Colour { Red }\nclass Money {\n  public static Money operator +(Money a, Money b) => a;\n  public event System.Action Changed;\n  public int this[int i] => i;\n}\ndelegate void Handler();\n",
    names: [
      "Colour",
      "Money",
      "Money.operator+(Money,Money)",
      "Money.Changed",
      "Money.this[int]",
      "Handler",
    ],
  },
  {
    // Neither branch parses together with the other; each is read on its own.
    path: "src/branches.c",
    source:
      "#ifdef WIDE\nint widen(void) {\n#else\nint narrow(void) {\n#endif\n  return 0;\n}\n",
    names: ["narrow", "widen"],
  },
  {
    // An explicit instantiation declares nothing of its own, so nothing here
    // is named; read as a declaration it would be a conversion of `Box`.
    path: "src/instantiate.cpp",
    source: "extern template Box<int>::operator const char*() const;\n",
    names: [],
  },
  {
    path: "src/sample.m",
    source:
      "typedef NS_ENUM(NSInteger, Kind) { KindA };\n@implementation Module\n- (void)add:(int)x to:(id)y {}\n@end\n",
    names: ["enum.Kind", "Module", "Module.add:to:"],
  },
  {
    // A header that declares a class is read as Objective-C by its content.
    path: "src/Widget.h",
    source:
      "@interface Widget : NSObject\n#ifdef W\n- (void)draw;\n#endif\n@end\n",
    names: ["Widget", "Widget.draw"],
  },
  {
    path: "src/bridge.mm",
    source:
      "namespace app { struct State {}; }\n@implementation Bridge\n- (void)run { Lock guard(mutex_); }\n@end\n",
    names: ["struct.app.State", "Bridge", "Bridge.run"],
  },
] as const;

// executable_for TEST-cfamily-declarations-installed
export async function runInstalledCFamilyDeclarations(
  tarballs: Tarballs,
): Promise<void> {
  await assertStagedNames(tarballs, fixtures);
}

if (RUN_NODE_TEST_SUITE) {
  describe("Packed C family declaration analysis", () => {
    let tarballs: Tarballs;

    before(
      async () => {
        assert.ok(checkPrologAvailable(), "SWI-Prolog is required");
        tarballs = await packAll();
      },
      { timeout: 180_000 },
    );

    it(
      "names the C, C++, C#, Objective-C and Objective-C++ declarations that have no symbol record",
      { timeout: 600_000 },
      async () => runInstalledCFamilyDeclarations(tarballs),
    );
  });
}
