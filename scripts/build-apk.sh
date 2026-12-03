#!/bin/sh
#
# Build the gogogo OpenWrt packages against an OpenWrt 25.12.6 SDK.
#
# Usage:
#   scripts/build-apk.sh <target> <sdk-url> [output-dir]
#
# Example:
#   scripts/build-apk.sh x86/64 \
#     https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/openwrt-sdk-25.12.6-x86-64_gcc-14.3.0_musl.Linux-x86_64.tar.zst \
#     dist/x86-64
#
# The SDK is downloaded and unpacked below $RUNNER_TEMP (or $TMPDIR), never
# inside this repository. Keeping it outside the feed checkout prevents the
# OpenWrt feed scanner from walking into the SDK's own feeds directory.
#
# The output directory contains the gogogo, luci-app-gogogo and
# luci-i18n-gogogo-zh-cn APKs plus a packages.adb index, so it can be served
# directly as a small APK feed.

set -eu

target=${1:?usage: $0 <target> <sdk-url> [output-dir]}
sdk_url=${2:?usage: $0 <target> <sdk-url> [output-dir]}
slug=$(printf '%s' "$target" | tr '/' '-')
out_dir=${3:-dist/$slug}

feed_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
work_root=${RUNNER_TEMP:-${TMPDIR:-/tmp}}
sdk_dir=$work_root/gogogo-openwrt-sdk-$slug

# Resolve the output path before changing into the SDK, otherwise a relative
# path such as dist/x86-64 would end up inside the SDK tree.
case $out_dir in
	/*) ;;
	*) out_dir=$PWD/$out_dir ;;
esac

# Canonicalize the path so "." and ".." cannot bypass the safety checks below.
# Creating the directory here is harmless; only our own package files are
# removed later.
mkdir -p "$out_dir"
out_dir=$(CDPATH= cd -- "$out_dir" && pwd -P)

# Never delete a directory that contains the feed checkout, the current working
# directory or the user's home. The output directory may be inside the feed
# (the default dist/<slug>), but must not be an ancestor of it.
is_ancestor_of() {
	case $2 in
		"$1"|"$1"/*) return 0 ;;
	esac
	return 1
}
for protected in / "${HOME:-/nonexistent}" "$(pwd -P)" "$feed_dir"; do
	if is_ancestor_of "$out_dir" "$protected"; then
		echo "refusing output directory $out_dir: it contains $protected" >&2
		exit 1
	fi
done
case $out_dir in
	/?*/*) ;;
	*)
		echo "refusing output directory $out_dir: use a path at least two levels below /" >&2
		exit 1
		;;
esac

sdk_name=${sdk_url##*/}
sdk_sha256=${GOGOGO_SDK_SHA256:-}
if [ -z "$sdk_sha256" ]; then
	sdk_sha256=$(awk -v name="$sdk_name" '
		{
			n = $2
			sub(/^\*/, "", n)
			if (n == name) { print $1; exit }
		}' "$feed_dir/scripts/sdk-sha256sums")
fi
if [ -z "$sdk_sha256" ]; then
	echo "no SHA-256 for SDK $sdk_name" >&2
	echo "add it to scripts/sdk-sha256sums or set GOGOGO_SDK_SHA256" >&2
	exit 1
fi
sdk_sha256=$(printf '%s' "$sdk_sha256" | tr 'A-F' 'a-f')

sha256_file() {
	if command -v sha256sum >/dev/null 2>&1; then
		sha256sum "$1" | awk '{print $1}'
	else
		shasum -a 256 "$1" | awk '{print $1}'
	fi
}

jobs=$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 2)

echo "Building gogogo for $target"
echo "  feed:  $feed_dir"
echo "  SDK:   $sdk_dir"
echo "  out:   $out_dir"
echo "  jobs:  $jobs"

rm -rf "$sdk_dir"
mkdir -p "$sdk_dir" "$out_dir"

echo "Downloading SDK"
curl -fL --retry 3 -o "$sdk_dir/sdk.tar.zst" "$sdk_url"

echo "Verifying SDK checksum"
actual_sha256=$(sha256_file "$sdk_dir/sdk.tar.zst")
if [ "$actual_sha256" != "$sdk_sha256" ]; then
	echo "SDK checksum mismatch for $sdk_name" >&2
	echo "  expected: $sdk_sha256" >&2
	echo "  actual:   $actual_sha256" >&2
	exit 1
fi

tar --zstd -xf "$sdk_dir/sdk.tar.zst" --strip-components=1 -C "$sdk_dir"
rm -f "$sdk_dir/sdk.tar.zst"

echo "src-link gogogo $feed_dir" >> "$sdk_dir/feeds.conf.default"

cd "$sdk_dir"
./scripts/feeds update -a
./scripts/feeds install -a
make defconfig

make package/feeds/gogogo/gogogo/compile V=s -j"$jobs"
make package/feeds/gogogo/luci-app-gogogo/compile V=s -j"$jobs"

# Collect the packages into one flat directory. LuCI packages coming from the
# gogogo feed are written to bin/packages/<arch>/gogogo/ as well, so a single
# directory is both the artifact bundle and a working local feed.
# Only remove our own package files instead of deleting the whole output
# directory: a mistyped path must not erase unrelated data.
mkdir -p "$out_dir"
rm -f "$out_dir"/gogogo-*.apk \
	"$out_dir"/luci-app-gogogo-*.apk \
	"$out_dir"/luci-i18n-gogogo-*.apk \
	"$out_dir"/packages.adb \
	"$out_dir"/sha256sums

find bin/packages -type f \
	\( -name 'gogogo-*.apk' \
	   -o -name 'luci-app-gogogo-*.apk' \
	   -o -name 'luci-i18n-gogogo-*.apk' \) \
	-exec cp -v {} "$out_dir/" \;

echo "Writing per-APK checksums"
if command -v sha256sum >/dev/null 2>&1; then
	( cd "$out_dir" && sha256sum ./*.apk > sha256sums )
else
	( cd "$out_dir" && shasum -a 256 ./*.apk > sha256sums )
fi

# Generate a signed-index-compatible APK index with the SDK's own apk tool.
# Unsigned packages are fine here; the router installs them with
# --allow-untrusted or with its own trusted key configured.
if [ -x staging_dir/host/bin/apk ]; then
	( cd "$out_dir" && "$sdk_dir/staging_dir/host/bin/apk" mkndx \
		--root "$sdk_dir" \
		--keys-dir "$sdk_dir" \
		--allow-untrusted \
		--output packages.adb ./*.apk )
fi

echo "Packages:"
find "$out_dir" -type f | sort
