#!/usr/bin/env bash
# Install SWI-Prolog on a Windows runner and add it to the job's PATH. The
# Chocolatey feed answers 503 often enough to fail unrelated pull requests, so
# the download is retried with a doubling pause.
set -u

attempts="${CHOCO_ATTEMPTS:-4}"
delay="${CHOCO_RETRY_DELAY_SECONDS:-30}"
program_files="${CHOCO_PROGRAM_FILES:-/c/Program Files}"
force=""

for ((attempt = 1; attempt <= attempts; attempt += 1)); do
  # shellcheck disable=SC2086 # an empty $force must add no argument
  if choco install swi-prolog --yes --no-progress $force; then
    for dir in "$program_files/swipl/bin" "$program_files/SWI-Prolog/bin"; do
      if [ -x "$dir/swipl.exe" ]; then
        cygpath -w "$dir" >>"$GITHUB_PATH"
        exit 0
      fi
    done
    echo "swipl.exe not found after install"
  fi
  # A half-installed package otherwise counts as already installed.
  force="--force"
  if ((attempt < attempts)); then
    echo "SWI-Prolog install attempt $attempt/$attempts failed; retrying in ${delay}s"
    sleep "$delay"
    delay=$((delay * 2))
  fi
done
echo "SWI-Prolog install failed after $attempts attempts"
exit 1
