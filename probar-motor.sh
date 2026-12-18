#!/usr/bin/env bash
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
H="$(cygpath -w "$AQUI/herramientas")"

export GOROOT="$H\\go" GOPATH="$H\\gopath" GOCACHE="$H\\gocache" GOMODCACHE="$H\\gopath\\pkg\\mod"
export GOTOOLCHAIN=local CGO_ENABLED=0
export PATH="$AQUI/herramientas/go/bin:$PATH"

PAQUETE=0
for ARG in "$@"; do case "$ARG" in .|./*) PAQUETE=1 ;; esac; done
if [ "$PAQUETE" -eq 0 ]; then set -- "$@" ./...; fi
cd "$AQUI/motor"
go test "$@"
