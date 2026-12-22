import path from "node:path";
import { classifyPath } from "@getkibi/agent-core/path-policy";
import { isOwnedByWorkspace } from "@getkibi/agent-core/workspace-optin";

export type PathKind =
  | "code"
  | "requirement"
  | "scenario"
  | "test"
  | "adr"
  | "fact"
  | "flag"
  | "event"
  | "symbol"
  | "kb"
  | "unknown";

export interface PathAnalysis {
  kind: PathKind;
  isUnderKb: boolean;
  isKibiDocRelevant: boolean;
}

const KB_PREFIX = ".kb";

const KIBI_LANE_KINDS: Array<{ prefix: string; kind: PathKind }> = [
  { prefix: "requirements/", kind: "requirement" },
  { prefix: "scenarios/", kind: "scenario" },
  { prefix: "tests/", kind: "test" },
  { prefix: "adr/", kind: "adr" },
  { prefix: "flags/", kind: "flag" },
  { prefix: "events/", kind: "event" },
  { prefix: "facts/", kind: "fact" },
  { prefix: "symbols.yaml", kind: "symbol" },
  { prefix: "symbol-coordinates.yaml", kind: "symbol" },
];

export function analyzePath(
  filePath: string,
  cwd = process.cwd(),
): PathAnalysis {
  const absolute = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(cwd, filePath);
  if (!isOwnedByWorkspace(cwd, absolute)) {
    return { kind: "unknown", isUnderKb: false, isKibiDocRelevant: false };
  }
  const rel = path.relative(cwd, absolute).split(path.sep).join("/");

  let kind: PathKind = "unknown";
  let isUnderKb = false;
  let isKibiDocRelevant = false;

  const normalized = rel.toLowerCase();

  if (normalized.startsWith(`${KB_PREFIX}/`)) {
    isUnderKb = true;
    const rest = normalized.slice(KB_PREFIX.length + 1);
    for (const lane of KIBI_LANE_KINDS) {
      if (rest.startsWith(lane.prefix)) {
        kind = lane.kind;
        isKibiDocRelevant = true;
        break;
      }
    }
    if (kind === "unknown") {
      kind = "kb";
    }
  }

  if (kind === "unknown") {
    const isTestPath =
      normalized.includes("/__tests__/") ||
      normalized.startsWith("tests/") ||
      /(?:^|\/)[^/]+\.(test|spec)\.[^.]+$/i.test(normalized);
    if (isTestPath) {
      kind = "test";
    }
  }

  if (kind === "unknown") {
    const sharedKind = classifyPath(rel);
    if (sharedKind === "test") {
      kind = "test";
    } else if (sharedKind === "source") {
      kind = "code";
    }
  }

  return { kind, isUnderKb, isKibiDocRelevant };
}
