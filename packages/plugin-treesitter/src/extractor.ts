import { availableParallelism } from "node:os";
import { basename, extname } from "node:path";
import { Worker } from "node:worker_threads";
import type {
  ReferenceExtractionResultV1,
  ReferenceExtractorV1,
  ReferenceExtractorV1Input,
  ReferenceExtractorV1SupportsInput,
  SourceAnalysisResultV2,
  SourceAnalysisUncoveredRangeV2,
  SymbolExtractorV2,
  SymbolExtractorV2AnalyzeInput,
  SymbolExtractorV2SupportsInput,
} from "@getkibi/plugin-sdk";
import {
  type TreeSitterLanguage,
  normalizeTreeSitterLanguage,
  treeSitterLanguageForPath,
} from "./catalog.js";
import { languagePackProblem } from "./language-packs.js";
import { createBoundedSourceAnalysisTimingEmitter } from "./performance-timing.js";
import {
  REFERENCE_LANGUAGE_NAMES,
  type ReferenceRead,
  type ReferenceRequest,
  isReferenceLanguage,
} from "./references.js";

const EXTRACTOR_ID = "kibi-plugin-treesitter.tree-sitter.v2";
const REFERENCE_EXTRACTOR_ID = "kibi-plugin-treesitter.references.v1";
const MAX_INPUT_CODE_UNITS = 1_048_576;
const MAX_INPUT_BYTES = 2_097_152;
const MAX_POOL_SIZE = 4;
const MAX_ANALYSES_PER_WORKER = 256;
/** Provider ceiling; the host-granted budget (input.timeoutMs) is used when smaller. */
const ANALYSIS_TIMEOUT_MS = 10_000;
const emitPerformanceTiming = createBoundedSourceAnalysisTimingEmitter(
  (line) => {
    process.stderr.write(line);
  },
);
const MAX_SHEBANG_LENGTH = 2_048;
const MAX_SHEBANG_TOKENS = 16;
const MAX_SHEBANG_TOKEN_LENGTH = 256;

interface WorkerSuccess {
  readonly ok: true;
  readonly status: "ok" | "partial";
  readonly symbols: SourceAnalysisResultV2["symbols"];
  readonly diagnostics: SourceAnalysisResultV2["diagnostics"];
  readonly uncoveredRanges: SourceAnalysisResultV2["uncoveredRanges"];
  readonly performanceTimings?: {
    readonly parserInitializationWallMs: number;
    readonly parseWallMs: number;
    readonly analysisWallMs: number;
    readonly totalAnalysisWallMs: number;
  };
}

interface WorkerFailure {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
}

type WorkerResult = WorkerSuccess | WorkerFailure;

function moduleTitle(filePath: string): string {
  const name = basename(filePath);
  const extension = extname(name);
  return extension.length > 0 ? name.slice(0, -extension.length) : name;
}

function detectedUnsupportedShellDialect(content: string): string | undefined {
  if (!content.startsWith("#!")) return undefined;
  const prefix = content.slice(2, 2 + MAX_SHEBANG_LENGTH + 1);
  const lineEnd = prefix.search(/[\r\n]/);
  if (lineEnd < 0 && content.length > 2 + MAX_SHEBANG_LENGTH)
    return "unrecognized interpreter";
  // At most MAX_SHEBANG_LENGTH characters: a longer line returned above.
  const line = (lineEnd < 0 ? prefix : prefix.slice(0, lineEnd)).trim();
  const words = tokenizeShebangWords(line);
  if (words === undefined || words.length === 0)
    return "unrecognized interpreter";
  const [interpreterPath, ...arguments_] = words;
  const interpreter = interpreterPath?.split(/[\\/]/).at(-1);
  const command =
    interpreter === "env" ? commandFromEnvArguments(arguments_) : interpreter;
  return command === "bash" ? undefined : (command ?? "unknown interpreter");
}

function tokenizeShebangWords(value: string): string[] | undefined {
  const words: string[] = [];
  let current = "";
  let quote: "'" | '"' | undefined;
  let escaped = false;
  let started = false;
  for (const character of value) {
    if (escaped) {
      current += character;
      escaped = false;
      started = true;
      continue;
    }
    if (character === "\\" && quote !== "'") {
      escaped = true;
      started = true;
      continue;
    }
    if (quote !== undefined) {
      if (character === quote) quote = undefined;
      else current += character;
      started = true;
    } else if (character === "'" || character === '"') {
      quote = character;
      started = true;
    } else if (/\s/.test(character)) {
      if (started) {
        words.push(current);
        if (words.length >= MAX_SHEBANG_TOKENS) return undefined;
        current = "";
        started = false;
      }
    } else {
      current += character;
      started = true;
    }
    if (current.length > MAX_SHEBANG_TOKEN_LENGTH) return undefined;
  }
  if (escaped || quote !== undefined) return undefined;
  if (started) words.push(current);
  // The loop stops at MAX_SHEBANG_TOKENS words, so the last one still fits.
  return words;
}

function commandFromEnvArguments(
  commandArguments: readonly string[],
  allowSplitString = true,
): string | undefined {
  for (let index = 0; index < commandArguments.length; index += 1) {
    const argument = commandArguments[index];
    /* node:coverage disable */
    if (argument === undefined) return undefined;
    /* node:coverage enable */
    if (
      allowSplitString &&
      (argument === "-S" || argument === "--split-string")
    ) {
      const split = tokenizeShebangWords(
        commandArguments.slice(index + 1).join(" "),
      );
      return split === undefined
        ? undefined
        : commandFromEnvArguments(split, false);
    }
    if (allowSplitString && argument.startsWith("--split-string=")) {
      const split = tokenizeShebangWords(
        argument.slice("--split-string=".length),
      );
      return split === undefined
        ? undefined
        : commandFromEnvArguments(split, false);
    }
    if (allowSplitString && argument.startsWith("-S") && argument.length > 2) {
      const split = tokenizeShebangWords(argument.slice(2));
      return split === undefined
        ? undefined
        : commandFromEnvArguments(split, false);
    }
    if (argument === "--") {
      return commandArguments[index + 1]?.split(/[\\/]/).at(-1);
    }
    if (argument === "-i" || argument === "--ignore-environment") continue;
    if (argument === "-u" || argument === "--unset") {
      const name = commandArguments[index + 1];
      if (name === undefined || name === "") return undefined;
      index += 1;
      continue;
    }
    if (
      argument === "-C" ||
      argument === "--chdir" ||
      argument === "-a" ||
      argument === "--argv0"
    ) {
      const value = commandArguments[index + 1];
      if (value === undefined || value === "") return undefined;
      index += 1;
      continue;
    }
    if (argument.startsWith("--unset=")) {
      if (argument.length === "--unset=".length) return undefined;
      continue;
    }
    if (argument.startsWith("--chdir=") || argument.startsWith("--argv0=")) {
      if (argument.endsWith("=")) return undefined;
      continue;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(argument)) continue;
    if (argument.startsWith("-")) return undefined;
    return argument.split(/[\\/]/).at(-1);
  }
  return undefined;
}

function fullSourceRange(content: string): SourceAnalysisUncoveredRangeV2 {
  const lines = content.split(/\r\n|\n|\r/);
  return {
    startLine: 1,
    startColumn: 0,
    endLine: lines.length,
    /* node:coverage ignore next */
    endColumn: lines.at(-1)?.length ?? 0,
    reason: "no-symbolic-coverage",
  };
}

function fallbackResult(
  input: SymbolExtractorV2AnalyzeInput,
  language: string,
  status: "failed" | "unsupported",
  code: string,
  message: string,
  includeUncoveredRange = true,
): SourceAnalysisResultV2 {
  return {
    contractVersion: "kibi.symbol-extractor.v2",
    status,
    sourceFile: input.path,
    language,
    module: {
      title: moduleTitle(input.path),
      language,
      analysisMode: "fallback",
      fallbackReason: message,
    },
    symbols: [],
    diagnostics: [{ code, message }],
    uncoveredRanges: includeUncoveredRange
      ? [fullSourceRange(input.content)]
      : [],
  };
}

function resolveLanguage(
  input: SymbolExtractorV2SupportsInput,
): TreeSitterLanguage | undefined {
  if (input.language !== undefined && input.language.trim().length > 0) {
    return normalizeTreeSitterLanguage(input.language);
  }
  return treeSitterLanguageForPath(input.path);
}

interface PooledWorker {
  readonly worker: Worker;
  uses: number;
}

type WorkerReply = Readonly<{
  id: number;
  result: WorkerResult | ReferenceRead;
}>;

function workerPoolSize(): number {
  return Math.max(1, Math.min(MAX_POOL_SIZE, availableParallelism() - 1));
}

/**
 * Persistent, bounded Tree-sitter workers. Each worker keeps its WASM runtime
 * and compiled grammars between files and serves one request at a time. A
 * worker that times out, errors or exits is discarded and replaced on demand;
 * workers are also recycled after a fixed number of analyses so WASM memory
 * cannot accumulate in a long-running host. Idle workers are unreferenced and
 * never keep the host process alive.
 */
export class TreeSitterWorkerPool {
  private readonly idle: PooledWorker[] = [];
  private readonly busy = new Set<PooledWorker>();
  private readonly activeCancels = new Set<() => void>();
  private readonly waiters: Array<(worker: PooledWorker | undefined) => void> =
    [];
  private live = 0;
  private nextId = 1;
  private disposed = false;

  constructor(private readonly size: number) {}

  async dispose(): Promise<void> {
    this.disposed = true;
    while (this.waiters.length > 0) this.waiters.shift()?.(undefined);
    for (const cancel of [...this.activeCancels]) cancel();
    const workers = [...this.idle.splice(0), ...this.busy];
    this.busy.clear();
    this.live = 0;
    await Promise.allSettled(
      workers.map((pooled) => pooled.worker.terminate()),
    );
  }

  analyze(
    language: TreeSitterLanguage,
    content: string,
    deadline: number,
    path = "",
  ): Promise<WorkerResult> {
    return this.send(
      {
        language,
        content,
        path,
        performanceTimingEnabled: process.env.KIBI_PERF_TIMINGS === "1",
      },
      deadline,
    ) as Promise<WorkerResult>;
  }

  /** Read one reference extract; the worker parses and never runs the file. */
  references(
    language: TreeSitterLanguage,
    content: string,
    request: ReferenceRequest,
    deadline: number,
  ): Promise<ReferenceRead> {
    return this.send(
      { language, content, references: request },
      deadline,
    ) as Promise<ReferenceRead>;
  }

  private async send(
    payload: Readonly<Record<string, unknown>>,
    deadline: number,
  ): Promise<WorkerResult | ReferenceRead> {
    let pooled: PooledWorker | "timeout" | undefined;
    try {
      pooled = await this.acquire(deadline);
    } catch (error) {
      // A refused acquire stays a structured analysis failure for callers.
      return workerErrorResult((error as Error).message);
    }
    if (pooled === "timeout") return timeoutResult();
    if (pooled === undefined) {
      // Disposal also wakes queued requests without a worker.
      return workerErrorResult(
        this.disposed
          ? DISPOSED_MESSAGE
          : "Could not start Tree-sitter worker.",
      );
    }
    if (this.disposed) {
      this.release(pooled, false);
      return workerErrorResult(DISPOSED_MESSAGE);
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      this.release(pooled, true);
      return timeoutResult();
    }
    this.busy.add(pooled);
    return new Promise((resolve) => {
      const { worker } = pooled;
      const id = this.nextId++;
      let settled = false;
      const cancel = (): void =>
        finish(workerErrorResult(DISPOSED_MESSAGE), false);
      const finish = (
        result: WorkerResult | ReferenceRead,
        healthy: boolean,
      ): void => {
        /* node:coverage disable */
        if (settled) return;
        /* node:coverage enable */
        settled = true;
        clearTimeout(timer);
        this.activeCancels.delete(cancel);
        this.busy.delete(pooled);
        worker.off("message", onMessage);
        worker.off("error", onError);
        worker.off("exit", onExit);
        this.release(pooled, healthy);
        resolve(result);
      };
      const onMessage = (reply: WorkerReply): void => {
        if (reply?.id === id) finish(reply.result, true);
      };
      const onError = (error: Error): void =>
        finish(
          {
            ok: false,
            code: "TREESITTER_WORKER_ERROR",
            message: error.message,
          },
          false,
        );
      const onExit = (code: number): void =>
        finish(
          {
            ok: false,
            code: "TREESITTER_WORKER_EXIT",
            message: `Tree-sitter worker exited before returning a result (code ${code}).`,
          },
          false,
        );
      const timer = setTimeout(() => finish(timeoutResult(), false), remaining);
      this.activeCancels.add(cancel);
      worker.on("message", onMessage);
      worker.on("error", onError);
      worker.on("exit", onExit);
      worker.ref();
      worker.postMessage({ ...payload, id });
    });
  }

  private async acquire(
    deadline: number,
  ): Promise<PooledWorker | "timeout" | undefined> {
    if (this.disposed) throw new Error(DISPOSED_MESSAGE);
    const idle = this.idle.pop();
    if (idle !== undefined) return idle;
    if (this.live < this.size) return this.spawn();
    const waitMs = deadline - Date.now();
    if (waitMs <= 0) return "timeout";
    return new Promise((resolve) => {
      const onAcquire = (worker: PooledWorker | undefined): void => {
        clearTimeout(timer);
        resolve(worker);
      };
      const timer = setTimeout(() => {
        const index = this.waiters.indexOf(onAcquire);
        if (index >= 0) this.waiters.splice(index, 1);
        resolve("timeout");
      }, waitMs);
      timer.unref?.();
      this.waiters.push(onAcquire);
    });
  }

  private spawn(): PooledWorker | undefined {
    try {
      const worker = new Worker(
        new URL("./analysis-worker.js", import.meta.url),
        {
          execArgv: [],
          resourceLimits: {
            maxOldGenerationSizeMb: 64,
            maxYoungGenerationSizeMb: 16,
            stackSizeMb: 4,
          },
        },
      );
      const pooled: PooledWorker = { worker, uses: 0 };
      // Swallow late errors from a worker that is being discarded.
      worker.on("error", () => {});
      // A worker that dies while idle must not be handed out again. Busy
      // workers are discarded by the request that observes their exit.
      worker.once("exit", () => {
        const index = this.idle.indexOf(pooled);
        if (index < 0) return;
        this.idle.splice(index, 1);
        this.live -= 1;
      });
      this.live += 1;
      return pooled;
    } catch {
      return undefined;
    }
  }

  private release(pooled: PooledWorker, healthy: boolean): void {
    pooled.uses += 1;
    if (this.disposed || !healthy || pooled.uses >= MAX_ANALYSES_PER_WORKER) {
      if (this.live > 0) this.live -= 1;
      void pooled.worker.terminate().catch(() => {});
      if (this.disposed) {
        while (this.waiters.length > 0) this.waiters.shift()?.(undefined);
        return;
      }
      const waiter = this.waiters.shift();
      if (waiter !== undefined) {
        const replacement = this.spawn();
        waiter(replacement);
        if (replacement === undefined && this.live === 0) {
          while (this.waiters.length > 0) this.waiters.shift()?.(undefined);
        }
      }
      return;
    }
    const waiter = this.waiters.shift();
    if (waiter !== undefined) {
      waiter(pooled);
      return;
    }
    pooled.worker.unref();
    this.idle.push(pooled);
  }
}

const DISPOSED_MESSAGE = "Tree-sitter worker pool was disposed.";

function workerErrorResult(message: string) {
  return { ok: false, code: "TREESITTER_WORKER_ERROR", message } as const;
}

function timeoutResult(): WorkerFailure {
  return {
    ok: false,
    code: "TREESITTER_ANALYSIS_TIMEOUT",
    message: "Tree-sitter analysis exceeded its analysis budget.",
  };
}

/** Clamp a host-granted budget to the provider's own ceiling. */
function analysisBudgetMs(requested: number | undefined): number {
  return requested !== undefined && Number.isFinite(requested) && requested > 0
    ? Math.min(requested, ANALYSIS_TIMEOUT_MS)
    : ANALYSIS_TIMEOUT_MS;
}

/**
 * Create the bounded, offline `kibi.symbol-extractor.v2` implementation.
 * Source bytes are only parsed by Tree-sitter; this provider never executes them.
 */
export function createTreeSitterSymbolExtractor(
  pool: TreeSitterWorkerPool = createTreeSitterWorkerPool(),
): SymbolExtractorV2 {
  return {
    id: EXTRACTOR_ID,
    supports(input: SymbolExtractorV2SupportsInput): boolean {
      return resolveLanguage(input) !== undefined;
    },
    async analyze(
      input: SymbolExtractorV2AnalyzeInput,
    ): Promise<SourceAnalysisResultV2> {
      // The budget starts when the host calls, so time spent waiting for a
      // pooled worker counts against it.
      const deadline = Date.now() + analysisBudgetMs(input.timeoutMs);
      const explicitLanguage = input.language?.trim();
      const language = resolveLanguage(input);
      if (language === undefined) {
        const requestedLanguage =
          explicitLanguage || extname(input.path) || "unknown";
        return fallbackResult(
          input,
          requestedLanguage.toLowerCase(),
          "unsupported",
          "TREESITTER_UNSUPPORTED_LANGUAGE",
          `No qualified Tree-sitter grammar is installed for '${requestedLanguage}'.`,
        );
      }

      const unsupportedDialect =
        language === "bash"
          ? detectedUnsupportedShellDialect(input.content)
          : undefined;
      if (unsupportedDialect !== undefined) {
        return fallbackResult(
          input,
          language,
          "unsupported",
          "TREESITTER_SHELL_DIALECT_UNSUPPORTED",
          `The installed shell catalog covers Bash syntax, not ${unsupportedDialect}.`,
        );
      }

      const module = {
        title: moduleTitle(input.path),
        language,
        analysisMode: "parser" as const,
      };
      if (
        input.content.length > MAX_INPUT_CODE_UNITS ||
        Buffer.byteLength(input.content, "utf8") > MAX_INPUT_BYTES
      ) {
        return fallbackResult(
          input,
          language,
          "failed",
          "TREESITTER_INPUT_LIMIT",
          `Tree-sitter input exceeds ${MAX_INPUT_CODE_UNITS} UTF-16 code units or ${MAX_INPUT_BYTES} UTF-8 bytes.`,
          false,
        );
      }

      const packProblem = languagePackProblem(language);
      if (packProblem !== undefined)
        return fallbackResult(
          input,
          language,
          "unsupported",
          packProblem.code,
          packProblem.message,
        );

      const result = await pool.analyze(
        language,
        input.content,
        deadline,
        input.path,
      );
      if (!result.ok) {
        return fallbackResult(
          input,
          language,
          "failed",
          result.code,
          result.message,
        );
      }

      if (result.performanceTimings !== undefined) {
        const timingValues = [
          result.performanceTimings.parserInitializationWallMs,
          result.performanceTimings.parseWallMs,
          result.performanceTimings.analysisWallMs,
          result.performanceTimings.totalAnalysisWallMs,
        ];
        if (
          timingValues.every((value) => Number.isFinite(value) && value >= 0)
        ) {
          emitPerformanceTiming({
            kind: "source-analysis",
            language,
            ...result.performanceTimings,
          });
        }
      }

      return {
        contractVersion: "kibi.symbol-extractor.v2",
        status: result.status,
        sourceFile: input.path,
        language,
        module,
        symbols: result.symbols,
        diagnostics: result.diagnostics,
        uncoveredRanges: result.uncoveredRanges,
      };
    },
  };
}

/** One bounded worker pool, shared by the capabilities of a plugin instance. */
export function createTreeSitterWorkerPool(): TreeSitterWorkerPool {
  return new TreeSitterWorkerPool(workerPoolSize());
}

function referenceRefusal(
  status: "unsupported" | "failed",
  code: string,
  message: string,
  language?: string,
): ReferenceExtractionResultV1 {
  return {
    contractVersion: "kibi.reference-extractor.v1",
    status,
    ...(language === undefined ? {} : { language }),
    code,
    message,
  };
}

/**
 * Create the offline `kibi.reference-extractor.v1` implementation for Go,
 * Java, C# and Rust. Files are parsed by Tree-sitter in the same bounded
 * workers as symbol analysis and are never run or compiled.
 */
export function createTreeSitterReferenceExtractor(
  pool: TreeSitterWorkerPool = createTreeSitterWorkerPool(),
): ReferenceExtractorV1 {
  const languageOf = (path: string) => {
    // A `.h` header is read as C; a C++ header does not parse as C and is refused.
    const language = /\.h$/i.test(path) ? "c" : treeSitterLanguageForPath(path);
    return language !== undefined && isReferenceLanguage(language)
      ? language
      : undefined;
  };
  return {
    id: REFERENCE_EXTRACTOR_ID,
    supports(input: ReferenceExtractorV1SupportsInput): boolean {
      return languageOf(input.path) !== undefined;
    },
    async extract(
      input: ReferenceExtractorV1Input,
    ): Promise<ReferenceExtractionResultV1> {
      const deadline = Date.now() + analysisBudgetMs(input.timeoutMs);
      const language = languageOf(input.path);
      if (language === undefined)
        return referenceRefusal(
          "unsupported",
          "TREESITTER_REFERENCES_UNSUPPORTED",
          `kibi-plugin-treesitter reads references of ${REFERENCE_LANGUAGE_NAMES} files, not ${input.path}`,
        );
      if (
        input.content.length > MAX_INPUT_CODE_UNITS ||
        Buffer.byteLength(input.content, "utf8") > MAX_INPUT_BYTES
      )
        return referenceRefusal(
          "failed",
          "TREESITTER_INPUT_LIMIT",
          `${input.path} exceeds ${MAX_INPUT_BYTES} UTF-8 bytes`,
          language,
        );
      const packProblem = languagePackProblem(language);
      if (packProblem !== undefined)
        return referenceRefusal(
          "unsupported",
          packProblem.code,
          packProblem.message,
          language,
        );
      const read = await pool.references(
        language,
        input.content,
        {
          extract: input.extract,
          ...(input.callee === undefined ? {} : { callee: input.callee }),
          ...(input.key === undefined ? {} : { key: input.key }),
          path: input.path,
        },
        deadline,
      );
      if (!read.ok)
        return referenceRefusal(
          read.code === "TREESITTER_REFERENCES_UNSUPPORTED"
            ? "unsupported"
            : "failed",
          read.code,
          read.message,
          language,
        );
      return {
        contractVersion: "kibi.reference-extractor.v1",
        status: "ok",
        language,
        members: read.members,
        unresolved: read.unresolved,
      };
    },
  };
}

export { TREE_SITTER_LANGUAGES } from "./catalog.js";
