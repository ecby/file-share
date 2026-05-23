#!/usr/bin/env sh
set -eu

ROOT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
OUTPUT_DIR="${OUTPUT_DIR:-"$ROOT_DIR/build"}"
OUTPUT_NAME="${OUTPUT_NAME:-file-share}"
GO_LDFLAGS="${GO_LDFLAGS:--s -w}"
TARGETS="${TARGETS:-}"

mkdir -p "$OUTPUT_DIR"

cd "$ROOT_DIR/web"
npm run build

cd "$ROOT_DIR"

if [ -z "$TARGETS" ]; then
	go build -ldflags="$GO_LDFLAGS" -o "$OUTPUT_DIR/$OUTPUT_NAME" .
	printf 'Built %s\n' "$OUTPUT_DIR/$OUTPUT_NAME"
	exit 0
fi

OLD_IFS="$IFS"
IFS=","
for target in $TARGETS; do
	IFS="$OLD_IFS"
	target_os="${target%/*}"
	target_arch="${target#*/}"
	if [ "$target_os" = "$target" ] || [ -z "$target_os" ] || [ -z "$target_arch" ]; then
		printf 'Invalid target %s. Expected os/arch, for example linux/amd64.\n' "$target" >&2
		exit 1
	fi

	target_dir="$OUTPUT_DIR/$target_os-$target_arch"
	mkdir -p "$target_dir"
	GOOS="$target_os" GOARCH="$target_arch" go build -ldflags="$GO_LDFLAGS" -o "$target_dir/$OUTPUT_NAME" .
	printf 'Built %s\n' "$target_dir/$OUTPUT_NAME"
	IFS=","
done
IFS="$OLD_IFS"
