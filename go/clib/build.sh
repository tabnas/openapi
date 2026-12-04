#!/bin/sh
# Build libtabnasopenapi, the C-ABI shared library, for one or more targets.
#
# tabnas-clib-template: v7 (stamped by admin tasks/adopt-clib.sh;
# edit the template and re-stamp, not this file).
#
#   ./build.sh                 # host only, into ./dist
#   ./build.sh all             # every target this host can reach
#   ./build.sh linux/arm64 …   # named targets
#
# CROSS-COMPILING USES ZIG. The library needs cgo, and cgo needs a C
# toolchain per target. `zig cc` is a cross compiler for all of them, so
# one Linux box can produce Linux and Windows artifacts:
#
#   ZIG=/path/to/zig ./build.sh all
#
# macOS is the exception and cannot be cross-compiled this way: linking
# needs Apple's SDK, which zig cannot redistribute. Build darwin
# artifacts on a macOS host; releases do not block on them (ADR-12
# clause 5 — the darwin lane is best-effort and additive).
#
# STATUS GOES TO STDERR, AT LEAST EVERY 20 SECONDS (ADR-23). A build
# prints `clib: building <target> …` as it starts and a line with the
# elapsed seconds while `go build` runs; CLIB_HEARTBEAT sets the interval.
# Stdout carries the `built <file>` lines alone, as it always has.
set -eu

ZIG="${ZIG:-zig}"
OUT="${OUT:-dist}"
PKG="."
LIB="libtabnasopenapi"

# GOHOSTOS/GOHOSTARCH, not GOOS/GOARCH: the latter name the TARGET when
# a caller exports them for cross-compilation, and mistaking a target
# for the physical host selects the wrong toolchain branch.
host_os=$(go env GOHOSTOS)
host_arch=$(go env GOHOSTARCH)

# A target NAMED on the command line is a requirement, not a wish: if it
# cannot be built the script fails, so release automation cannot mistake
# an incomplete artifact set for a successful build. `all` stays
# best-effort, because its whole point is "whatever this host can reach".
targets=""
explicit=0
case "${1:-host}" in
  host) targets="$host_os/$host_arch" ;;
  all)  targets="linux/amd64 linux/arm64 windows/amd64 windows/arm64"
        [ "$host_os" = "darwin" ] && targets="$targets darwin/amd64 darwin/arm64" ;;
  *)    targets="$*"; explicit=1 ;;
esac

skip_or_fail() {
  echo "$1" >&2
  [ "$explicit" = "1" ] && exit 1
  return 0
}

zig_target() {
  case "$1/$2" in
    linux/amd64)   echo "x86_64-linux-gnu" ;;
    linux/arm64)   echo "aarch64-linux-gnu" ;;
    windows/amd64) echo "x86_64-windows-gnu" ;;
    windows/arm64) echo "aarch64-windows-gnu" ;;
    *)             echo "" ;;
  esac
}

lib_ext() {
  case "$1" in
    windows) echo ".dll" ;;
    darwin)  echo ".dylib" ;;
    *)       echo ".so" ;;
  esac
}

# The heartbeat is a subshell that outlives no one: the EXIT trap stops it
# when the script ends, and it stops by itself at its next tick, about a
# second away at most, when the script is killed. Neither the script nor the heartbeat traps a signal for
# it, so the script dies of ^C or of TERM as it did without a heartbeat,
# and a caller's loop that stops when its child dies of a signal still
# stops.
BEAT="${CLIB_HEARTBEAT:-20}"
# A whole number of seconds with no leading zero, which arithmetic would
# read as octal; anything else is the default.
case "$BEAT" in ''|*[!0-9]*|0*) BEAT=20 ;; esac
beat_pid=""
beat_start() { # what, progress
  main=$$
  (
    start=$(date +%s); next=$((start + BEAT))
    while :; do
      # The sleep is given none of the script's streams. One that is still
      # running when the heartbeat is stopped ends within its second, and
      # holds no pipe open meanwhile.
      sleep 1 </dev/null >/dev/null 2>&1
      kill -0 "$main" 2>/dev/null || exit 0
      now=$(date +%s)
      if [ "$now" -ge "$next" ]; then
        echo "clib: still building $1, $((now - start))s elapsed, $2" >&2
        next=$((now + BEAT))
      fi
    done
  ) &
  beat_pid=$!
}
beat_stop() {
  [ -n "$beat_pid" ] || return 0
  kill "$beat_pid" 2>/dev/null || :
  wait "$beat_pid" 2>/dev/null || :
  beat_pid=""
}
trap beat_stop EXIT

total=0
for t in $targets; do total=$((total + 1)); done
built=0

mkdir -p "$OUT"

for t in $targets; do
  os=${t%%/*}
  arch=${t##*/}
  if [ "$total" -gt 1 ]; then
    progress="target $((built + 1)) of $total, $((built * 100 / total))% done"
  else
    progress="percentage unknown"
  fi
  built=$((built + 1))
  ext=$(lib_ext "$os")
  out="$OUT/$LIB-$os-$arch$ext"
  # A skipped target must leave no stale artifact from an earlier run —
  # packaging would otherwise publish an old binary as current.
  rm -f "$out"

  if [ "$os" = "$host_os" ] && [ "$arch" = "$host_arch" ]; then
    echo "clib: building $t ($progress)" >&2
    beat_start "$t" "$progress"
    CGO_ENABLED=1 GOOS="$os" GOARCH="$arch" \
      go build -buildmode=c-shared -o "$out" "$PKG"
    beat_stop
    # Canonical basename for the host: release artifacts carry the
    # target suffix, but the linker (and the pkg-config Libs line)
    # wants lib$LIB$ext — installers copy or link this name into libdir.
    ln -sf "$(basename "$out")" "$OUT/$LIB$ext"
  else
    if [ "$os" = "darwin" ]; then
      skip_or_fail "skip $t: darwin cannot be cross-compiled (needs Apple's SDK); build on a macOS host"
      continue
    fi
    zt=$(zig_target "$os" "$arch")
    if [ -z "$zt" ]; then
      skip_or_fail "skip $t: no zig target mapping"
      continue
    fi
    if ! command -v "$ZIG" >/dev/null 2>&1 && [ ! -x "$ZIG" ]; then
      skip_or_fail "skip $t: zig not found (set ZIG=/path/to/zig)"
      continue
    fi
    cc="$OUT/.zigcc-$os-$arch"
    printf '#!/bin/sh\nexec "%s" cc -target %s "$@"\n' "$ZIG" "$zt" > "$cc"
    chmod +x "$cc"
    echo "clib: building $t ($progress)" >&2
    beat_start "$t" "$progress"
    CGO_ENABLED=1 GOOS="$os" GOARCH="$arch" CC="$(cd "$(dirname "$cc")" && pwd)/$(basename "$cc")" \
      go build -buildmode=c-shared -o "$out" "$PKG"
    beat_stop
    rm -f "$cc"
  fi

  echo "built $out"
done
