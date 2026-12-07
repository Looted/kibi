#!/bin/sh

set -u

workspaceRoot=$(git rev-parse --show-toplevel 2>/dev/null) || {
  printf '%s\n' "kibi-mcp resolver: workspace rejected: not inside a git checkout" >&2
  exit 1
}
commonDir=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || {
  printf '%s\n' "kibi-mcp resolver: workspace rejected: git common directory is unavailable" >&2
  exit 1
}
primaryRoot=${commonDir%/*}

if command -v bun >/dev/null 2>&1; then
  runtimeExecutable=bun
elif command -v node >/dev/null 2>&1; then
  runtimeExecutable=node
else
  runtimeExecutable=
fi

if command -v swipl >/dev/null 2>&1; then
  prologAvailable=true
else
  prologAvailable=false
fi

rejectionReason=

# Kibi resolves SWI-Prolog as KIBI_SWIPL, then a bundled platform package, then
# swipl on PATH. This launcher only needs to know that one of them can exist;
# the runtime verifies the bundle's manifest and checksum itself. POSIX
# packages ship bin/swipl; the Windows x64 package ships lib/swipl/bin/swipl.exe.
has_bundled_swipl() {
  for bundled in \
    "$1"/node_modules/kibi-swipl-*/bin/swipl \
    "$1"/node_modules/.pnpm/kibi-swipl-*/node_modules/kibi-swipl-*/bin/swipl \
    "$1"/node_modules/@getkibi/swipl-*/bin/swipl \
    "$1"/node_modules/.pnpm/@getkibi+swipl-*/node_modules/@getkibi/swipl-*/bin/swipl \
    "$1"/packages/swipl-*/bin/swipl \
    "$1"/node_modules/kibi-swipl-*/lib/swipl/bin/swipl.exe \
    "$1"/node_modules/.pnpm/kibi-swipl-*/node_modules/kibi-swipl-*/lib/swipl/bin/swipl.exe \
    "$1"/node_modules/@getkibi/swipl-*/lib/swipl/bin/swipl.exe \
    "$1"/node_modules/.pnpm/@getkibi+swipl-*/node_modules/@getkibi/swipl-*/lib/swipl/bin/swipl.exe \
    "$1"/packages/swipl-*/lib/swipl/bin/swipl.exe; do
    if [ -x "$bundled" ] && [ ! -d "$bundled" ]; then
      return 0
    fi
  done
  return 1
}

prolog_available_for() {
  case "${KIBI_SWIPL:-}" in
    "") ;;
    system)
      [ "$prologAvailable" = true ]
      return
      ;;
    *)
      [ -x "$KIBI_SWIPL" ] && [ ! -d "$KIBI_SWIPL" ]
      return
      ;;
  esac
  if has_bundled_swipl "$1" || has_bundled_swipl "$workspaceRoot"; then
    return 0
  fi
  [ "$prologAvailable" = true ]
}

package_version() {
  sed -n 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$1"
}

validate_candidate() {
  candidateLabel=$1
  candidateRoot=$2
  candidateBin="$candidateRoot/packages/mcp/bin/kibi-mcp"
  candidateDist="$candidateRoot/packages/mcp/dist"

  if [ ! -f "$candidateBin" ]; then
    rejectionReason="$candidateLabel rejected: missing MCP bin at $candidateBin"
    return 1
  fi
  if [ ! -d "$candidateDist" ]; then
    rejectionReason="$candidateLabel rejected: missing MCP dist at $candidateDist"
    return 1
  fi
  if [ -z "$runtimeExecutable" ]; then
    rejectionReason="$candidateLabel rejected: neither bun nor node is available"
    return 1
  fi
  if ! prolog_available_for "$candidateRoot"; then
    rejectionReason="$candidateLabel rejected: SWI-Prolog executable swipl is unavailable (no KIBI_SWIPL, bundled @getkibi/swipl package, or swipl on PATH)"
    return 1
  fi

  for packageName in core cli mcp; do
    workspacePackage="$workspaceRoot/packages/$packageName/package.json"
    runtimePackage="$candidateRoot/packages/$packageName/package.json"
    if [ ! -f "$workspacePackage" ]; then
      rejectionReason="$candidateLabel rejected: missing workspace package metadata for $packageName"
      return 1
    fi
    if [ ! -f "$runtimePackage" ]; then
      rejectionReason="$candidateLabel rejected: missing runtime package metadata for $packageName"
      return 1
    fi
    workspaceVersion=$(package_version "$workspacePackage")
    runtimeVersion=$(package_version "$runtimePackage")
    if [ -z "$workspaceVersion" ] || [ -z "$runtimeVersion" ]; then
      rejectionReason="$candidateLabel rejected: unreadable package version for $packageName"
      return 1
    fi
    if [ "$workspaceVersion" != "$runtimeVersion" ]; then
      rejectionReason="$candidateLabel rejected: package version mismatch for $packageName (workspace $workspaceVersion, runtime $runtimeVersion)"
      return 1
    fi
  done

  runtimeRoot=$candidateRoot
  mcpBin=$candidateBin
  return 0
}

try_build_local() {
  if [ "$runtimeExecutable" != bun ]; then
    return 1
  fi
  if [ ! -f "$workspaceRoot/packages/mcp/bin/kibi-mcp" ]; then
    return 1
  fi
  if [ -d "$workspaceRoot/packages/mcp/dist" ]; then
    return 1
  fi

  printf '%s\n' "kibi-mcp resolver: no trusted built MCP runtime yet; building local MCP dist" >&2
  (
    cd "$workspaceRoot" || exit 1
    bun run build:cli-stack >&2 || exit 1
    bun run build:runtime >&2 || exit 1
    bun run build:mcp >&2 || exit 1
  ) || {
    printf '%s\n' "kibi-mcp resolver: local MCP build failed" >&2
    return 1
  }
  return 0
}

if validate_candidate local "$workspaceRoot"; then
  :
else
  localRejection=$rejectionReason
  if [ "$primaryRoot" = "$workspaceRoot" ]; then
    primaryRejection="primary rejected: same checkout as workspace"
    runtimeRoot=
  elif validate_candidate primary "$primaryRoot"; then
    localRejection=
  else
    primaryRejection=$rejectionReason
    runtimeRoot=
  fi
fi

if [ -z "${runtimeRoot:-}" ]; then
  if try_build_local; then
    if validate_candidate local "$workspaceRoot"; then
      localRejection=
    else
      localRejection=$rejectionReason
    fi
  fi
fi

if [ -z "${runtimeRoot:-}" ]; then
  printf 'kibi-mcp resolver: %s\n' "${localRejection:-}" >&2
  printf 'kibi-mcp resolver: %s\n' "${primaryRejection:-}" >&2
  printf '%s\n' "kibi-mcp resolver: no trusted built MCP runtime is available" >&2
  exit 1
fi

cd "$runtimeRoot" || {
  printf 'kibi-mcp resolver: selected runtime root is inaccessible: %s\n' "$runtimeRoot" >&2
  exit 1
}
# Attach without pinning: KIBI_WORKSPACE would disable per-call workspace
# routing. kibi-mcp moves to this root at startup, after resolving its runtime
# from the current directory. An operator-set KIBI_WORKSPACE still applies.
KIBI_MCP_ATTACH_ROOT=$workspaceRoot
export KIBI_MCP_ATTACH_ROOT
# Identify the host on usage rows without enabling telemetry. Usage logging
# stays off unless the operator opts in with KIBI_DIAGNOSTIC_MODE=1, which the
# server reads directly from the environment.
KIBI_MCP_HOST=${KIBI_MCP_HOST:-cursor}
export KIBI_MCP_HOST

if [ "$runtimeExecutable" = bun ]; then
  exec bun run "$mcpBin"
fi
exec node "$mcpBin"
