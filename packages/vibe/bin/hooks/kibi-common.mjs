// kibi-common.mjs — shared plumbing for the Kibi hooks.
//
// Each hook reads its JSON payload from stdin, calls the kibi CLI through
// ../kibi.mjs (which detects WSL vs direct runtime automatically), and prints
// a Vibe structured-response JSON on stdout. Every failure path exits 0 with
// no output, so a broken hook never blocks the session (fail-open).
import { spawn } from "node:child_process";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { isKibiWorkspace, resolveWorkspace } from "../kibi-runtime.mjs";
import { ensureGitOnPath } from "./kibi-guard.mjs";

// Every hook reads Git, which may not be on the host's PATH.
ensureGitOnPath();

const HERE = dirname(fileURLToPath(import.meta.url));
const KIBI_RUNNER = join(HERE, "..", "kibi.mjs");

/** @returns {Promise<Record<string, any> | null>} */
export function readStdinJson() {
  return new Promise((resolvePromise) => {
    let raw = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      raw += chunk;
    });
    process.stdin.on("end", () => {
      try {
        resolvePromise(JSON.parse(raw));
      } catch {
        resolvePromise(null);
      }
    });
    process.stdin.on("error", () => resolvePromise(null));
  });
}

/**
 * Resolve the Kibi workspace for a hook payload: the payload's `cwd` walked up
 * to the repo root (bounded by .git), or the env/pointer fallbacks in
 * resolveWorkspace. Hooks must anchor at the workspace root, not the raw
 * payload cwd, so sessions started in a subdirectory still match files.
 * @param {Record<string, any> | null | undefined} payload
 * @returns {string}
 */
export function resolveHookWorkspace(payload) {
  return resolveWorkspace(payload?.cwd || process.cwd(), process.env).root;
}

/**
 * Make `filePath` relative to the workspace root (forward slashes). A
 * relative `filePath` is resolved against `baseDir` (the payload's `cwd`, the
 * folder the tool ran in), not against this hook process's own cwd, which is
 * the plugin directory. Returns null when the file lives outside the
 * workspace.
 * @param {unknown} filePath
 * @param {string} workspaceRoot
 * @param {string | null | undefined} [baseDir]
 * @returns {string | null}
 */
export function toRepoRelative(filePath, workspaceRoot, baseDir) {
  /** @param {unknown} p */
  const norm = (p) => String(p ?? "").replace(/\\/g, "/");
  const root = norm(workspaceRoot).replace(/\/+$/, "");
  let file = norm(filePath);
  if (!file) return null;
  const isAbsolute = file.startsWith("/") || /^[a-zA-Z]:\//.test(file);
  if (!isAbsolute) {
    const base = norm(baseDir || workspaceRoot).replace(/\/+$/, "");
    file = posix.normalize(`${base}/${file}`);
  }
  if (/^[a-zA-Z]:\//.test(file) || file.startsWith("//")) {
    // Windows path: relativize only when it sits inside the root.
    if (root && file.toLowerCase().startsWith(`${root.toLowerCase()}/`)) {
      return file.slice(root.length + 1);
    }
    return null;
  }
  if (root && file.startsWith(`${root}/`)) return file.slice(root.length + 1);
  const rel = relative(root, file);
  return rel && !rel.startsWith("..") ? rel : null;
}

/**
 * Run a kibi CLI route in `workspace` and resolve with { code, stdout }.
 * Exit code 3 means the workspace has no .kb (hooks treat it as "skip").
 * The child's stderr is dropped, so a failing kibi (no SWI-Prolog, a broken
 * install) never prints into the session; set KIBI_VIBE_LAUNCHER_DEBUG=1 to
 * pass it through.
 * @param {string} workspace
 * @param {readonly string[]} routeArgs
 * @param {Record<string, unknown>} [payload]
 * @returns {Promise<{ code: number, stdout: string }>}
 */
export function runKibi(workspace, routeArgs, payload) {
  return new Promise((resolvePromise) => {
    let child;
    try {
      child = spawn(process.execPath, [KIBI_RUNNER, ...routeArgs], {
        env: {
          ...process.env,
          KIBI_AUTO_SYNC: process.env.KIBI_AUTO_SYNC ?? "0",
          KIBI_WORKSPACE: workspace,
        },
        stdio: [
          "pipe",
          "pipe",
          process.env.KIBI_VIBE_LAUNCHER_DEBUG === "1" ? "inherit" : "ignore",
        ],
      });
    } catch {
      resolvePromise({ code: 1, stdout: "" });
      return;
    }
    let stdout = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stdin.on("error", () => {
      // The child may exit before consuming stdin; ignore EPIPE.
    });
    child.once("error", () => resolvePromise({ code: 1, stdout }));
    child.once("close", (code) => resolvePromise({ code: code ?? 1, stdout }));
    const wantsInput =
      routeArgs.includes("--input") &&
      routeArgs[routeArgs.indexOf("--input") + 1] === "-";
    // Always close stdin: a route that does not read it must not hang the hook.
    child.stdin.end(wantsInput ? `${JSON.stringify(payload ?? {})}\n` : "");
  });
}

/**
 * Emit a Vibe structured response adding context for the model.
 * @param {string | null | undefined} text
 */
export function emitAdditionalContext(text) {
  if (!text) return;
  process.stdout.write(
    `${JSON.stringify({ hook_specific_output: { additional_context: text } })}\n`,
  );
}

/**
 * Parse a kibi CLI JSON envelope (or raw JSON) into its data payload.
 * @param {string} stdout
 * @returns {any}
 */
export function parseKibiData(stdout) {
  const parsed = JSON.parse(stdout);
  if (parsed && typeof parsed === "object" && "data" in parsed)
    return parsed.data;
  return parsed;
}

/**
 * @param {unknown} text
 * @param {number} max
 * @returns {string}
 */
export function clip(text, max) {
  const one = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

/**
 * Run one of the kibi-guard.mjs notes for a Kibi workspace. The guard is
 * advisory: outside a KB, or on any error, it adds nothing.
 * @param {(workspace: string, payload: unknown, env: NodeJS.ProcessEnv) => string | null | undefined} note
 * @param {string} workspace
 * @param {unknown} payload
 * @returns {string | undefined}
 */
export function guardNote(note, workspace, payload) {
  try {
    if (!isKibiWorkspace(workspace)) return undefined;
    return note(workspace, payload, process.env) || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Join the context parts that are set; empty when none is.
 * @param {readonly (string | null | undefined)[]} parts
 * @returns {string}
 */
export function joinParts(parts) {
  return parts.filter((part) => typeof part === "string" && part).join("\n\n");
}

/**
 * Whether the workspace's KB was written by a newer Kibi, which this build
 * would misread: the hooks then build nothing from it. `gate` is the bundled
 * kbSchemaGate the hook script imports from kibi-guard.mjs.
 * @param {string} workspace
 * @param {unknown} payload
 * @param {(workspace: string, event: "other", payload: unknown, env: NodeJS.ProcessEnv) => { refused: boolean, notice?: string | null }} gate
 * @returns {boolean}
 */
export function kbRefused(workspace, payload, gate) {
  try {
    return gate(workspace, "other", payload, process.env).refused;
  } catch {
    return false;
  }
}

/**
 * The upgrade notice a refused workspace's session_start or pre_agent hook
 * hands the agent: { refused, notice }, the notice undefined when none is due.
 * @param {"session-start" | "prompt" | "other"} event
 * @param {string} workspace
 * @param {unknown} payload
 * @param {(workspace: string, event: "session-start" | "prompt" | "other", payload: unknown, env: NodeJS.ProcessEnv) => { refused: boolean, notice?: string | null }} gate
 * @returns {{ refused: boolean, notice: string | undefined }}
 */
export function kbSchemaNotice(event, workspace, payload, gate) {
  try {
    const result = gate(workspace, event, payload, process.env);
    return { refused: result.refused, notice: result.notice ?? undefined };
  } catch {
    return { refused: false, notice: undefined };
  }
}
