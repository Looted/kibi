import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * Auto-compile runs sync inside a JSON route or an MCP server, whose stdout
 * carries the protocol. Nothing sync can reach may print there on its own, so
 * every line goes through the `log` sink the caller passes in.
 */

const PACKAGES = path.resolve(import.meta.dir, "../../..");
const SYNC = path.join(PACKAGES, "cli/src/commands/sync.ts");
const STDOUT_METHODS = new Set(["log", "info", "debug"]);

function sourceFor(base: string): string | undefined {
  const stem = base.replace(/\.js$/, "");
  return [base, `${stem}.ts`, path.join(stem, "index.ts")].find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
}

/** The source file of a relative or workspace import; undefined if external. */
function resolveImport(from: string, specifier: string): string | undefined {
  if (specifier.startsWith(".")) {
    const found = sourceFor(path.resolve(path.dirname(from), specifier));
    if (found === undefined)
      throw new Error(`Cannot follow ${specifier} from ${from}`);
    return found;
  }
  const workspace = /^(?:@getkibi\/|kibi-)([^/]+)(?:\/(.+))?$/.exec(specifier);
  if (workspace === null) return undefined;
  const [, name, subpath = "index"] = workspace;
  return sourceFor(path.join(PACKAGES, name as string, "src", subpath));
}

/** The default sink: `options.log ?? (…) => console.log(…)` and nothing else. */
function isDefaultSink(node: ts.Node): boolean {
  for (let child = node; child.parent; child = child.parent) {
    const parent = child.parent;
    if (
      ts.isBinaryExpression(parent) &&
      parent.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
      parent.right === child
    )
      return /^\w+\??\.log$/.test(parent.left.getText());
  }
  return false;
}

/** What one module imports at run time, and where it writes to stdout. */
function inspect(file: string, text: string) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const imports: string[] = [];
  const writes: string[] = [];
  const visit = (node: ts.Node): void => {
    const specifier =
      ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly
        ? node.moduleSpecifier
        : ts.isExportDeclaration(node) && !node.isTypeOnly
          ? node.moduleSpecifier
          : ts.isCallExpression(node) &&
              node.expression.kind === ts.SyntaxKind.ImportKeyword
            ? node.arguments[0]
            : undefined;
    if (specifier !== undefined && ts.isStringLiteralLike(specifier))
      imports.push(specifier.text);
    if (
      ts.isPropertyAccessExpression(node) &&
      node.expression.getText() === "console" &&
      STDOUT_METHODS.has(node.name.text) &&
      !isDefaultSink(node)
    ) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      writes.push(`${path.relative(PACKAGES, file)}:${line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { imports, writes };
}

describe("sync stdout guard", () => {
  test("nothing sync.ts reaches calls console.log, console.info or console.debug directly", () => {
    const seen = new Set<string>();
    const queue = [SYNC];
    const writes: string[] = [];
    for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
      if (seen.has(file)) continue;
      seen.add(file);
      const found = inspect(file, readFileSync(file, "utf8"));
      writes.push(...found.writes);
      for (const specifier of found.imports) {
        const next = resolveImport(file, specifier);
        if (next !== undefined) queue.push(next);
      }
    }
    // The walk really covers the tree, the manifest writer included.
    expect(seen).toContain(
      path.join(PACKAGES, "cli/src/commands/sync/manifest.ts"),
    );
    expect(seen.size).toBeGreaterThan(50);
    expect(writes).toEqual([]);
  });

  test("reports a direct write and accepts the default sink", () => {
    const sample = [
      "const out = options.log ?? ((...args) => console.log(...args));",
      'console.info("progress");',
      'console.error("notice");',
    ].join("\n");
    expect(inspect(SYNC, sample).writes).toEqual([
      "cli/src/commands/sync.ts:2",
    ]);
  });
});
