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

feed_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
work_root=${RUNNER_TEMP:-${TMPDIR:-/tmp}}
sdk_dir=$work_root/gogogo-openwrt-sdk-$slug

# Resolve the output path before changing into the SDK, otherwise a relative
# path such as dist/x86-64 would end up inside the SDK tree.
case $out_dir in
	/*) ;;
	*) out_dir=$PWD/$out_dir ;;
esac

jobs=$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 2)

echo "Building gogogo for $target"
echo "  feed:  $feed_dir"
echo "  SDK:   $sdk_dir"
echo "  out:   $out_dir"
echo "  jobs:  $jobs"

rm -rf "$sdk_dir" "$out_dir"
mkdir -p "$sdk_dir"

echo "Downloading SDK"
curl -fL --retry 3 -o "$sdk_dir/sdk.tar.zst" "$sdk_url"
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
mkdir -p "$out_dir"

find bin/packages -type f \
	\( -name 'gogogo-*.apk' \
	   -o -name 'luci-app-gogogo-*.apk' \
	   -o -name 'luci-i18n-gogogo-*.apk' \) \
	-exec cp -v {} "$out_dir/" \;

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
