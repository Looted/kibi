import path from "node:path";

import { OperationError } from "../../cli-errors.js";
import { classifySource } from "../../plugins/source-classification.js";
import type {
  FilesystemPort,
  GitPort,
  OperationContext,
} from "../../public/operations/runtime-types.js";
import type {
  BootstrapEvidence,
  EvidenceKind,
  EvidenceProviderName,
} from "./types.js";

const SCAN_PATTERNS = [
  "**/*.md",
  "**/symbols.{yml,yaml}",
  "**/package.json",
  "**/tsconfig*.json",
  "**/pyproject.toml",
  "**/Cargo.toml",
  "**/go.mod",
  "**/opencode.json",
  "**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,py,pyi,rb,go,rs,java,kt,swift,php,c,cc,cpp,cxx,h,hh,hpp,hxx,cs,sh,bash,tf,hcl,pl,plt,gd,kts,dart,lua,scala,sc,ex,exs,ps1,psm1,zig,m,mm}",
] as const;
const CODE_EXTENSION =
  /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|pyi|rb|go|rs|java|kt|swift|php|c|cc|cpp|cxx|h|hh|hpp|hxx|cs|sh|bash|tf|hcl|pl|plt|gd|kts|dart|lua|scala|sc|ex|exs|ps1|psm1|zig|m|mm)$/i;
const METADATA_LANGUAGE: Readonly<Record<string, string>> = {
  "Cargo.toml": "rust",
  "go.mod": "go",
  "pyproject.toml": "python",
};
const LAYOUT_ROOTS = new Set([
  "src",
  "app",
  "apps",
  "packages",
  "tests",
  "test",
  "docs",
  "scripts",
]);

export type EvidenceScan = {
  readonly files: readonly string[];
  readonly ignoredSources: readonly string[];
  readonly evidence: readonly BootstrapEvidence[];
  readonly warnings: readonly string[];
};

type ScanFilesystem = FilesystemPort & {
  readonly glob: (
    patterns: readonly string[],
    options: { readonly cwd: string; readonly includeIgnored?: boolean },
  ) => Promise<readonly string[]>;
};
type ScanGit = GitPort & {
  readonly ignoredPaths: (
    workspaceRoot: string,
    paths: readonly string[],
  ) => Promise<readonly string[]>;
};

function isScanFilesystem(
  value: FilesystemPort | undefined,
): value is ScanFilesystem {
  return Boolean(value && "glob" in value && typeof value.glob === "function");
}

function isScanGit(value: GitPort | undefined): value is ScanGit {
  return Boolean(
    value &&
      "ignoredPaths" in value &&
      typeof value.ignoredPaths === "function",
  );
}

const TYPED_KIBI_LANE =
  /(^|\/)(\.kb|documentation)\/(requirements|scenarios|tests|adr|flags|events|facts)\//;
const EXECUTABLE_TEST_HARNESS =
  /(^|\/)(\.kb|documentation)\/tests\/(e2e|benchmarks)\//;

function isTypedKibiMarkdownPath(relativePath: string): boolean {
  const posix = relativePath.replaceAll("\\", "/");
  if (EXECUTABLE_TEST_HARNESS.test(posix)) return false;
  return TYPED_KIBI_LANE.test(posix);
}

function classifyFile(
  relativePath: string,
  content: string,
): readonly [EvidenceProviderName, EvidenceKind] | null {
  if (/^\.kb\/symbols\.ya?ml$/i.test(relativePath))
    return ["typed_kibi_docs", "symbol_manifest"];
  // Kibi's own generated schema (.kb/schema/*.pl) is not project source.
  if (/^\.kb\//.test(relativePath) && CODE_EXTENSION.test(relativePath))
    return null;
  if (/\.md$/i.test(relativePath)) {
    return /^---\s*[\r\n]/.test(content) &&
      isTypedKibiMarkdownPath(relativePath)
      ? ["typed_kibi_docs", "typed_markdown"]
      : ["generic_repo_docs", "generic_markdown"];
  }
  if (
    /(^|\/)(package\.json|tsconfig[^/]*\.json|pyproject\.toml|Cargo\.toml|go\.mod)$/.test(
      relativePath,
    )
  )
    return ["repo_metadata", "repo_metadata"];
  if (
    /\.(test|spec)\.[^.]+$/i.test(relativePath) ||
    /\.plt$/i.test(relativePath) ||
    /(^|\/)__tests__\//.test(relativePath)
  )
    return ["test_topology", "test_topology"];
  // `.pl` is shared by Perl and Prolog; only Prolog source is scanned.
  if (
    /\.pl$/i.test(relativePath) &&
    classifySource(relativePath, content).language !== "prolog"
  )
    return null;
  if (CODE_EXTENSION.test(relativePath))
    return ["source_symbols", "source_symbols"];
  return null;
}

/**
 * A Prolog file's `:- module(Name, Exports)` declaration. The export list is
 * a claim the source makes about its public predicates.
 */
function prologModuleEvidence(
  relativePath: string,
  content: string,
): Readonly<Record<string, unknown>> {
  const declaration = content.match(
    /^:-\s*module\(\s*([a-z][A-Za-z0-9_]*|'(?:[^'\\]|'')*')\s*,\s*\[([^\]]*)\]/m,
  );
  const moduleName =
    declaration === null
      ? undefined
      : (declaration[1] as string).replace(/^'|'$/g, "");
  const exports =
    declaration === null
      ? []
      : [
          ...(declaration[2] as string)
            .replace(/%[^\n]*/g, "")
            .matchAll(
              /([a-z][A-Za-z0-9_]*|'(?:[^'\\]|'')*')\s*(\/\/?)\s*(\d+)/g,
            ),
        ].map(([, name, slash, arity]) => `${name}${slash}${arity}`);
  const title = `Source module: ${moduleName ?? path.basename(relativePath, ".pl")}`;
  return {
    title,
    factKind: "observation",
    confidence: 0.82,
    evidence: [`source_symbols:${relativePath}`],
    analysisMode: "parser",
    symbolCount: exports.length,
    ...(moduleName === undefined ? {} : { module: moduleName }),
    exports,
    // Exports come only from a declaration, which names the module.
    ...(exports.length > 0
      ? {
          claim: `Prolog module ${moduleName} (${relativePath}) exports ${exports.join(", ")}.`,
        }
      : {}),
  };
}

function evidenceData(
  provider: EvidenceProviderName,
  relativePath: string,
  content: string,
): Readonly<Record<string, unknown>> {
  if (provider === "repo_metadata") {
    const languages = new Set<string>();
    const name = path.basename(relativePath);
    if (name === "package.json") {
      try {
        const parsed = JSON.parse(content) as {
          bin?: unknown;
          scripts?: Record<string, unknown>;
        };
        const text = JSON.stringify(parsed);
        if (/\.(?:ts|tsx|mts|cts)\b/.test(text)) languages.add("typescript");
        if (/\.(?:js|jsx|mjs|cjs)\b|node\b/.test(text))
          languages.add("javascript");
      } catch {
        // The scanner records a parse warning separately below.
      }
    }
    const language = METADATA_LANGUAGE[name];
    if (language) languages.add(language);
    return {
      title: `Repository metadata: ${name}`,
      factKind: "meta",
      confidence: relativePath.includes("tsconfig") ? 0.9 : 0.86,
      evidence: [`repo_metadata:${relativePath}`],
      languages: [...languages],
    };
  }
  if (provider === "test_topology") {
    const frameworks = [
      content.includes("bun:test") ? "bun:test" : "",
      content.includes("vitest") ? "vitest" : "",
      content.includes("node:test") ? "node:test" : "",
      /^:-\s*begin_tests\(/m.test(content) ? "plunit" : "",
    ].filter(Boolean);
    // A recognized framework is a claim about the file (it is a test that
    // runs under that framework); without one the provider only found the
    // file, and the candidate becomes a provenance stub.
    return {
      title: `Test topology: ${frameworks.join(", ") || relativePath}`,
      factKind: "observation",
      confidence: frameworks.length > 0 ? 0.92 : 0.85,
      evidence: [
        `test_topology:${relativePath}`,
        ...frameworks.map((item) => `framework:${item}`),
      ],
      frameworks,
      ...(frameworks.length > 0
        ? {
            claim: `${relativePath} is a test file that runs under ${frameworks.join(", ")}.`,
          }
        : {}),
    };
  }
  if (provider !== "source_symbols") return {};
  if (/\.pl$/i.test(relativePath))
    return prologModuleEvidence(relativePath, content);
  const symbolCount = Array.from(
    content.matchAll(
      /\b(?:function|class|const|let|var|interface|type)\s+[A-Za-z_$]/g,
    ),
  ).length;
  return {
    title: `Source module: ${path.basename(relativePath, path.extname(relativePath))}`,
    factKind: "observation",
    confidence: 0.82,
    evidence: [`source_symbols:${relativePath}`],
    analysisMode: "parser",
    symbolCount,
  };
}

function layoutEvidence(
  workspaceRoot: string,
  files: readonly string[],
  ignored: ReadonlySet<string>,
): BootstrapEvidence[] {
  const roots = [
    ...new Set(
      files
        .filter((file) => !ignored.has(file))
        .map((file) => file.split("/", 1)[0] as string)
        .filter((root) => LAYOUT_ROOTS.has(root)),
    ),
  ];
  return roots.map((root) => ({
    provider: "repo_layout",
    kind: "repo_layout",
    label: root,
    relativePath: root,
    absolutePath: path.join(workspaceRoot, root),
    data: {
      title: `Repository layout: ${root} directory`,
      factKind: "observation",
      confidence: 0.84,
      evidence: [`repo_layout:${root}`],
    },
  }));
}

export async function scanEvidence(
  context: OperationContext,
): Promise<EvidenceScan> {
  const fs = context.fs;
  const git = context.git;
  if (!isScanFilesystem(fs) || !isScanGit(git))
    throw new OperationError(
      "OPERATION_FAILED",
      "Bootstrap requires filesystem glob and git ignore ports.",
    );
  const files = [
    ...(await fs.glob(SCAN_PATTERNS, {
      cwd: context.workspaceRoot,
      includeIgnored: true,
    })),
  ].sort();
  const ignoredSources = [
    ...(await git.ignoredPaths(context.workspaceRoot, files)),
  ].sort();
  const ignored = new Set(ignoredSources);
  const evidence: BootstrapEvidence[] = [];
  const warnings: string[] = [];
  for (const relativePath of files) {
    if (ignored.has(relativePath)) continue;
    const absolutePath = path.resolve(context.workspaceRoot, relativePath);
    try {
      const content = await fs.readFile(absolutePath);
      const classification = classifyFile(relativePath, content);
      if (!classification) continue;
      const [provider, kind] = classification;
      // Only repository metadata is named package.json.
      if (path.basename(relativePath) === "package.json") {
        try {
          JSON.parse(content);
        } catch {
          warnings.push(`repo_metadata:failed_to_parse:${relativePath}`);
        }
      }
      evidence.push({
        provider,
        kind,
        label: relativePath,
        relativePath,
        absolutePath,
        content,
        data: evidenceData(provider, relativePath, content),
      });
    } catch {
      const warningProvider = /\.(?:test|spec)\.[^.]+$/i.test(relativePath)
        ? "test_topology"
        : CODE_EXTENSION.test(relativePath)
          ? "source_symbols"
          : "generic_repo_docs";
      warnings.push(
        `${warningProvider}:failed_to_${warningProvider === "test_topology" ? "read" : "analyze"}:${relativePath}`,
      );
    }
  }
  evidence.push(...layoutEvidence(context.workspaceRoot, files, ignored));
  return { files, ignoredSources, evidence, warnings };
}
