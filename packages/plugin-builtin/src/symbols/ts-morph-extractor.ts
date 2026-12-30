/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import * as path from "node:path";
import type {
  SourceAnalysisProvider,
  SourceAnalysisResult,
  SourceAnalysisResultV2,
  SymbolExtractorV1,
  SymbolExtractorV2,
} from "@getkibi/plugin-sdk";
import { toSourceAnalysisProvider } from "@getkibi/plugin-sdk";
import type { Project, ScriptKind, SourceFile } from "ts-morph";
import { collectTsMorphIndex, sourceRangeAtOffsets } from "./ts-morph-index.js";
import { createTextProject, tsMorph } from "./ts-morph-runtime.js";
import {
  SUPPORTED_SOURCE_EXTENSIONS,
  chooseScriptKind,
} from "./ts-morph-shared.js";

const EXTRACTOR_ID = "kibi-plugin-builtin.ts-morph";

const V2_LANGUAGE_ALIASES = new Map<
  string | undefined,
  "javascript" | "typescript"
>([
  ["javascript", "javascript"],
  ["js", "javascript"],
  ["node", "javascript"],
  ["nodejs", "javascript"],
  ["typescript", "typescript"],
  ["ts", "typescript"],
]);

function normalizeV2ScriptLanguage(
  language: string | undefined,
): "javascript" | "typescript" | undefined {
  return V2_LANGUAGE_ALIASES.get(language?.trim().toLowerCase());
}

function v2ScriptKind(
  filePath: string,
  languageHint: string | undefined,
): ScriptKind | undefined {
  const extension = path.extname(filePath).toLowerCase();
  const language = normalizeV2ScriptLanguage(languageHint);
  if (SUPPORTED_SOURCE_EXTENSIONS.has(extension)) {
    if (languageHint !== undefined && language === undefined) return undefined;
    if (language !== undefined && language !== inferSourceLanguage(filePath)) {
      return undefined;
    }
    return chooseScriptKind(filePath);
  }
  if (extension === "" && language !== undefined) {
    return language === "typescript"
      ? tsMorph().ScriptKind.TS
      : tsMorph().ScriptKind.JS;
  }
  return undefined;
}

/**
 * Built-in ts-morph symbol extractor. Behavior matches the historical CLI
 * `createTsMorphSourceAnalysisProvider` analysis path.
 */
export function createBuiltinTsMorphSymbolExtractor(): SymbolExtractorV1 {
  // Plugin registration creates the extractor on every CLI start; the project
  // (and the TypeScript compiler behind it) is built on the first analysis.
  let project: Project | undefined;
  const getProject = (): Project => {
    // Without a tsconfig path the project reads no tsconfig files.
    project ??= createTextProject();
    return project;
  };

  return {
    id: EXTRACTOR_ID,
    supports(input): boolean {
      return SUPPORTED_SOURCE_EXTENSIONS.has(
        path.extname(input.path).toLowerCase(),
      );
    },
    analyze(input): SourceAnalysisResult {
      const sourceFile = getProject().createSourceFile(
        input.path,
        input.content,
        {
          overwrite: true,
          scriptKind: chooseScriptKind(input.path),
        },
      );

      try {
        return {
          sourceFile: input.path,
          language: inferSourceLanguage(input.path),
          module: {
            title: inferModuleTitle(input.path),
            language: inferSourceLanguage(input.path),
            analysisMode: "parser",
          },
          symbols: collectTsMorphIndex(sourceFile, {
            exportedOnly: true,
            includeV2Fields: false,
            strict: false,
          }).map((entry) => entry.symbol),
        };
      } finally {
        // Analysis is per file and purely syntactic; keeping files would grow
        // the project without bound in a long-running daemon.
        getProject().removeSourceFile(sourceFile);
      }
    },
  };
}

/** Built-in asynchronous ts-morph extractor for the source-bound v2 contract. */
export function createBuiltinTsMorphSymbolExtractorV2(): SymbolExtractorV2 {
  // Like the v1 extractor, build the project (and load the TypeScript
  // compiler) on the first analysis rather than at plugin registration.
  // Only syntactic diagnostics are read, so the program needs neither the
  // default library files nor the file's imports; loading them made every
  // analysis rebuild a program over the whole lib closure.
  let project: Project | undefined;
  const getProject = (): Project => {
    project ??= createTextProject();
    return project;
  };

  return {
    id: `${EXTRACTOR_ID}.v2`,
    supports(input): boolean {
      return v2ScriptKind(input.path, input.language) !== undefined;
    },
    async analyze(input): Promise<SourceAnalysisResultV2> {
      const extension = path.extname(input.path).toLowerCase();
      const language =
        normalizeV2ScriptLanguage(input.language) ??
        (input.language?.trim() ||
          (SUPPORTED_SOURCE_EXTENSIONS.has(extension)
            ? inferSourceLanguage(input.path)
            : "unknown"));
      const module = {
        title: inferModuleTitle(input.path),
        language,
        analysisMode: "parser" as const,
      };
      const scriptKind = v2ScriptKind(input.path, input.language);
      if (scriptKind === undefined) {
        return {
          contractVersion: "kibi.symbol-extractor.v2",
          status: "unsupported",
          sourceFile: input.path,
          language,
          module,
          symbols: [],
          diagnostics: [
            {
              code: "UNSUPPORTED_SOURCE_TYPE",
              message: `The built-in ts-morph extractor does not support '${path.extname(input.path) || "extensionless"}' files`,
            },
          ],
          uncoveredRanges: [],
        };
      }

      let sourceFile: SourceFile | undefined;
      try {
        sourceFile = getProject().createSourceFile(input.path, input.content, {
          overwrite: true,
          scriptKind,
        });
        const analyzed = sourceFile;
        const diagnostics = analyzed
          .getProject()
          .getProgram()
          .getSyntacticDiagnostics(analyzed)
          .map((diagnostic) => {
            // Parser diagnostics always carry a span inside the analyzed text
            // and a plain string message (never a chained message).
            const start = diagnostic.getStart() as number;
            const end = start + (diagnostic.getLength() as number);
            return {
              code: `TS${diagnostic.getCode()}`,
              message: diagnostic.getMessageText() as string,
              range: sourceRangeAtOffsets(analyzed, start, end),
            };
          });
        const result: SourceAnalysisResultV2 = {
          contractVersion: "kibi.symbol-extractor.v2",
          status: diagnostics.length > 0 ? "partial" : "ok",
          sourceFile: input.path,
          language,
          module,
          symbols: collectTsMorphIndex(analyzed, {
            exportedOnly: false,
            includeV2Fields: true,
            strict: true,
          }).map((entry) => entry.symbol),
          diagnostics,
          uncoveredRanges: diagnostics.map(({ range, code }) => ({
            ...range,
            reason: `The TypeScript parser reported ${code} at this source span.`,
          })),
        };
        return result;
      } catch (error) {
        return {
          contractVersion: "kibi.symbol-extractor.v2",
          status: "failed",
          sourceFile: input.path,
          language,
          module,
          symbols: [],
          diagnostics: [
            {
              code: "SOURCE_ANALYSIS_FAILED",
              message:
                error instanceof Error
                  ? error.message
                  : "The built-in ts-morph extractor failed",
            },
          ],
          uncoveredRanges: [],
        };
      } finally {
        if (sourceFile) getProject().removeSourceFile(sourceFile);
      }
    },
  };
}

export function createBuiltinTsMorphSourceAnalysisProvider(): SourceAnalysisProvider {
  return toSourceAnalysisProvider(createBuiltinTsMorphSymbolExtractor());
}

function inferSourceLanguage(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();
  if ([".ts", ".tsx", ".mts", ".cts"].includes(extension)) {
    return "typescript";
  }
  return "javascript";
}

function inferModuleTitle(filePath: string): string {
  // A dotfile such as `.ts` has no extension, so the basename is never empty
  // for a non-empty file name.
  return path.basename(filePath, path.extname(filePath));
}
