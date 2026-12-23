#!/usr/bin/env bash
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
H="$(cygpath -w "$AQUI/herramientas")"

export GOROOT="$H\\go" GOPATH="$H\\gopath" GOCACHE="$H\\gocache" GOMODCACHE="$H\\gopath\\pkg\\mod"
export GOTOOLCHAIN=local CGO_ENABLED=0
export PATH="$AQUI/herramientas/go/bin:$PATH"

VERSION_BASE="3.9.0"
mkdir -p "$AQUI/dist"
cd "$AQUI/motor"
go build -trimpath -buildvcs=false \
  -ldflags "-s -w -X main.version=$VERSION_BASE -X main.productName=memoriam -X main.basedOn=Engram-$VERSION_BASE -X github.com/Gentleman-Programming/engram/v3/internal/version.buildDisabled=1" \
  -o "$AQUI/dist/memoriam.exe" ./cmd/engram

"$AQUI/dist/memoriam.exe" version

HUELLA="$(sha256sum "$AQUI/dist/memoriam.exe" | cut -d' ' -f1)"
ESPERADA="$(sed -n 's/.*"sha256": *"\([0-9a-f]*\)".*/\1/p' "$AQUI/huella-del-motor.json")"
if [ "$HUELLA" = "$ESPERADA" ]; then
  echo "Huella: $HUELLA (coincide con huella-del-motor.json)"
else
  echo "Huella: $HUELLA (NO coincide con huella-del-motor.json: $ESPERADA; si el motor cambió, actualízala antes de publicar)"
fi
