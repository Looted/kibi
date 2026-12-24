import { mock } from "bun:test";
/*
 * VS Code command e2e driver.
 *
 * Loaded by vscode-extension-lifecycle.e2e.ts as a bun child process. It
 * activates the BUILT extension against a real sandbox workspace, then runs
 * the Code Lens and the hover of every symbol in the given file. The `kibi` on
 * PATH records its arguments and runs the real CLI. With `win32` as the last
 * argument the extension is told it runs on Windows, so the `kibi.cmd` found
 * on PATH is the candidate that goes through a shell. Prints what the reader
 * would see as JSON.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import {
  getVscodeMockModule,
  resetVscodeMock,
} from "../../../packages/vscode/tests/shared/vscode-mock";

const require = createRequire(import.meta.url);

type Token = { isCancellationRequested: boolean };
type Lens = { command?: { title: string } };
type CodeLensProvider = {
  provideCodeLenses: (document: unknown, token: Token) => Lens[] | null;
  resolveCodeLens: (lens: Lens, token: Token) => Promise<Lens | null>;
};
type HoverProvider = {
  provideHover: (
    document: unknown,
    position: { line: number; character: number },
    token: Token,
  ) => Promise<{
    contents: { value: string; isTrusted: unknown };
  } | null>;
};

resetVscodeMock();
mock.module("vscode", () => getVscodeMockModule());
const languages = getVscodeMockModule().languages as unknown as Record<
  string,
  (selector: unknown, provider: unknown) => unknown
>;
const providers: Record<string, unknown> = {};
for (const name of ["registerCodeLensProvider", "registerHoverProvider"]) {
  const register = languages[name];
  languages[name] = (selector, provider) => {
    providers[name] = provider;
    return register?.(selector, provider);
  };
}

const [workspaceRoot = "", distPath = "", file = "", platform = ""] =
  process.argv.slice(2);
Object.assign(getVscodeMockModule().workspace as Record<string, unknown>, {
  workspaceFolders: [
    { uri: { fsPath: workspaceRoot, path: workspaceRoot, scheme: "file" } },
  ],
});
(require(distPath) as { activate: (context: unknown) => void }).activate({
  subscriptions: [],
});
if (platform) {
  Object.defineProperty(process, "platform", { value: platform });
}

const codeLens = providers.registerCodeLensProvider as CodeLensProvider;
const hover = providers.registerHoverProvider as HoverProvider;
const document = { uri: { fsPath: join(workspaceRoot, file) } };
const token = { isCancellationRequested: false };

const lensTitles: Array<string | undefined> = [];
for (const lens of codeLens.provideCodeLenses(document, token) ?? []) {
  const resolved = await codeLens.resolveCodeLens(lens, token);
  lensTitles.push(resolved?.command?.title);
}
const shown = await hover.provideHover(
  document,
  { line: 0, character: 0 },
  token,
);

console.log(
  JSON.stringify({
    lensTitles,
    hover: shown?.contents.value ?? null,
    isTrusted: shown?.contents.isTrusted ?? null,
  }),
);
process.exit(0);
