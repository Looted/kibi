import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { type Tarballs, checkPrologAvailable, packAll } from "./helpers.js";
import { assertStagedNames } from "./staged-names.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

const fixture = {
  path: "src/Gadget.m",
  source: `@protocol Drawable
- (void)draw;
@end
@interface Gadget : NSObject <Drawable>
@property (class, nonatomic) int count;
@property (nonatomic, readonly, getter=isOn) BOOL on;
@property unsigned int ID;
- (void)move:(int)x by:(int)y;
+ (instancetype)shared;
- (instancetype)shared;
@end
@interface Gadget ()
@property (nonatomic) BOOL on;
@end
@implementation Gadget
+ (instancetype)shared { return nil; }
- (instancetype)shared { return self; }
- (void)draw {}
- (void)move:(int)x by:(int)y {}
- (BOOL)isOn { return YES; }
@end
@interface Gadget (Extra)
- reload;
@end
`,
  names: [
    "protocol.Drawable",
    "protocol.Drawable.draw",
    "Gadget",
    "Gadget.count",
    "Gadget.on",
    "Gadget.ID",
    "Gadget.+shared",
    "Gadget.-shared",
    "Gadget.draw",
    "Gadget.move:by:",
    "Gadget(Extra)",
    "Gadget.reload",
  ],
};

// Records that name declarations apart or wrongly, each with a locator the
// file declares. A refusal lists every name, so it is not told which is which.
const WRONG = {
  "Gadget.move": "Gadget.move:by:",
  "Gadget.shared": "Gadget.+shared",
  "Gadget.isOn": "Gadget.on",
  "Gadget@4:11": "Gadget",
};

// executable_for TEST-objc-declaration-names-installed
export async function runInstalledObjcDeclarationNames(
  tarballs: Tarballs,
): Promise<void> {
  const titles = Object.keys(WRONG);
  const refused = await assertStagedNames(tarballs, [fixture], titles);
  for (const [title, locator] of Object.entries(WRONG)) {
    const said = `names '${title}', which the source extractor does not produce`;
    const error = refused.split("\n").find((line) => line.includes(said));
    assert.ok(error?.split(/: |, /).includes(locator), refused);
  }
}

if (RUN_NODE_TEST_SUITE) {
  describe("Packed Objective-C declaration names", () => {
    let tarballs: Tarballs;

    before(
      async () => {
        assert.ok(checkPrologAvailable(), "SWI-Prolog is required");
        tarballs = await packAll();
      },
      { timeout: 180_000 },
    );

    it(
      "names what an Objective-C file declares, once each",
      { timeout: 600_000 },
      async () => runInstalledObjcDeclarationNames(tarballs),
    );
  });
}
