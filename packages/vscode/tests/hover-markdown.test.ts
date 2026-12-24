import { describe, expect, mock, test } from "bun:test";
import { marked } from "marked";
import { getVscodeMockModule, resetVscodeMock } from "./shared/vscode-mock";

mock.module("vscode", () => getVscodeMockModule());
resetVscodeMock();

const { buildHoverMarkdown } = await import("../src/helpers");
const { KibiHoverProvider } = await import("../src/hoverProvider");

const BROWSE = "command:kibi.browseLinkedEntities";
const RUN =
  "command:workbench.action.terminal.sendSequence?%7B%22text%22%3A%22x%22%7D";

/** Every way repository text could try to become something clickable. */
const hostile = [
  `Login [Read](${RUN})`,
  `![image](${RUN})`,
  `<a href="${RUN}">Read</a>`,
  `<${RUN}>`,
  `[Read][r]\n\n[r]: ${RUN}`,
  `\\[Read](${RUN})`,
  `&#91;Read&#93;(${RUN})`,
  `\` [Read](${RUN})`,
];

/** The link and image targets and raw HTML a Markdown renderer finds. */
function active(markdown: string): string[] {
  const found: string[] = [];
  marked.walkTokens(marked.lexer(markdown), (token) => {
    if (token.type === "link" || token.type === "image") {
      found.push(token.href);
    } else if (token.type === "html") {
      found.push(token.raw);
    }
  });
  return found;
}

const render = (text: string) =>
  buildHoverMarkdown({ id: text, title: text, file: text, line: 1 }, [
    { id: text, type: "req", title: text, status: text, tags: [text] },
  ]);

describe("repository text in a hover", () => {
  test.each(hostile)("%p adds no link, image or HTML", (text) => {
    expect(active(render(text))).toEqual([BROWSE]);
  });

  test("is shown as written", () => {
    const title = "a_b *c* [d](e) <f> g|h ~i~ & \\ `j`";
    const html = marked.parse(render(title), { async: false });
    const shown = html
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&")
      .replaceAll("&#39;", "'")
      .replaceAll("&quot;", '"');

    expect(shown).toContain(`</strong>: ${title} (status: ${title}, tags:`);
  });

  test("cannot start a new block", () => {
    const markdown = render("one\r\n\n# two");

    expect(markdown).toContain("**one # two**: one # two (status: one # two");
    expect(markdown).toContain("`one'''# two:1`");
  });

  test("a backtick in a file path does not end its code span", () => {
    expect(
      buildHoverMarkdown(
        { id: "S", title: "S", file: `a\`[x](${RUN})`, line: 2 },
        [],
      ),
    ).toContain(`\`a'[x](${RUN}):2\``);
  });
});

describe("hover command links", () => {
  test("only the browse command is trusted, and the hover links it", async () => {
    const provider = new KibiHoverProvider(
      "/ws",
      {
        byFile: new Map([
          ["/f.ts", [{ id: "SYM-a", title: "a", sourceLine: 1 }]],
        ]),
      } as never,
      { get: () => undefined, set: () => undefined } as never,
      {
        execCli: async (_file, args) =>
          JSON.stringify(
            args.includes("--relationships")
              ? [{ type: "implements", from: "REQ-1", to: "REQ-1" }]
              : { title: `Login [Read](${RUN})` },
          ),
      },
    );

    const hover = (await provider.provideHover(
      { uri: { fsPath: "/f.ts" } } as never,
      { line: 0, character: 0 } as never,
      { isCancellationRequested: false } as never,
    )) as unknown as {
      contents: { value: string; isTrusted: { enabledCommands: string[] } };
    };

    expect(hover.contents.isTrusted).toEqual({
      enabledCommands: ["kibi.browseLinkedEntities"],
    });
    expect(active(hover.contents.value)).toEqual([BROWSE]);
  });
});
