#!/usr/bin/env bash
# Usage: sourced by verify-<id>.sh — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
set -uo pipefail

BCM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${BCM_PORT:-4331}"
WT=""
JSON_OUT=""
ITEMS=()
SERVER_PID=""
REF_INSTALLED=()

bcm_args() {
  WT="${1:-}"
  shift || true
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --json) JSON_OUT="$2"; shift 2 ;;
      --json=*) JSON_OUT="${1#--json=}"; shift ;;
      *) echo "Unknown argument: $1" >&2; exit 2 ;;
    esac
  done
  if [[ -z "$WT" || ! -f "$WT/package.json" ]]; then
    echo "Usage: verify-<id>.sh <worktree> [--json out]" >&2
    exit 2
  fi
  WT="$(cd "$WT" && pwd)"
  BCM_TMP="$(mktemp -d "${TMPDIR:-/tmp}/bench-cm-verify.XXXXXX")"
  trap bcm_cleanup EXIT
}

bcm_port_free() {
  if ss -ltnH "sport = :$PORT" | grep -q .; then
    echo "PORT $PORT is busy — refusing to start (strict port)" >&2
    exit 3
  fi
}

# bcm_install_ref <id> <file...>: copies the pinned verifier next to the worktree's own scripts (same relative imports), removed on exit
bcm_install_ref() {
  local id="$1"; shift
  local f
  for f in "$@"; do
    cp "$BCM_DIR/ref/$id/$(basename "$f")" "$WT/$(dirname "$f")/__benchref_$(basename "$f")"
    REF_INSTALLED+=("$WT/$(dirname "$f")/__benchref_$(basename "$f")")
  done
}

bcm_ref() { echo "$WT/$(dirname "$1")/__benchref_$(basename "$1")"; }

bcm_build() {
  (cd "$WT" && npm run build) >"$BCM_TMP/build.log" 2>&1
}

bcm_start_preview() {
  bcm_port_free
  (cd "$WT" && exec setsid npx astro preview --port "$PORT" --host 127.0.0.1) >"$BCM_TMP/preview.log" 2>&1 &
  SERVER_PID=$!
  local i
  for i in $(seq 1 60); do
    if curl -sf -o /dev/null "http://127.0.0.1:$PORT/"; then return 0; fi
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then break; fi
    sleep 0.5
  done
  echo "preview did not come up on $PORT" >&2
  cat "$BCM_TMP/preview.log" >&2
  return 1
}

bcm_stop_preview() {
  if [[ -n "$SERVER_PID" ]]; then
    kill -- -"$SERVER_PID" 2>/dev/null || kill "$SERVER_PID" 2>/dev/null
    wait "$SERVER_PID" 2>/dev/null
    SERVER_PID=""
  fi
}

bcm_cleanup() {
  bcm_stop_preview
  local f
  for f in "${REF_INSTALLED[@]}"; do rm -f "$f"; done
  rm -rf "$BCM_TMP"
}

# bcm_item <id> <0|1>
bcm_item() {
  ITEMS+=("$1=$2")
  printf '%-28s %s\n' "$1" "$([[ $2 == 1 ]] && echo PASS || echo FAIL)"
}

# bcm_finish <prag_pass|-> [obligatorii...]: with obligatorii, PASS = all of them pass and prag is ignored
bcm_finish() {
  local prag="$1" n=0 m=0 it ob pass=1
  shift
  local oblig=("$@")
  for it in "${ITEMS[@]}"; do
    m=$((m + 1))
    [[ "${it##*=}" == 1 ]] && n=$((n + 1))
  done
  if [[ ${#oblig[@]} -gt 0 ]]; then
    for ob in "${oblig[@]}"; do
      [[ " ${ITEMS[*]} " == *" $ob=1 "* ]] || pass=0
    done
  else
    [[ $n -ge $prag ]] || pass=0
  fi
  echo "TOTAL $n/$m"
  [[ ${#oblig[@]} -gt 0 ]] && echo "OBLIGATORII ${oblig[*]}: $([[ $pass == 1 ]] && echo PASS || echo FAIL)"
  if [[ -n "$JSON_OUT" ]]; then
    printf '%s\n' "${ITEMS[@]}" | python3 -c '
import json, sys
n, m, prag, out, ok, ob = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5] == "1", sys.argv[6].split()
itemi = [{"id": l.rsplit("=", 1)[0], "pass": l.rstrip().endswith("=1")} for l in sys.stdin if l.strip()]
d = {"total": n, "max": m, "prag_pass": None if ob else int(prag), "itemi": itemi, "pass": ok}
if ob:
    d["obligatorii"] = ob
json.dump(d, open(out, "w"), indent=1)
' "$n" "$m" "$prag" "$JSON_OUT" "$pass" "${oblig[*]}"
  fi
  [[ $pass == 1 ]] && exit 0 || exit 1
}
