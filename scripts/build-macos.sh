#!/bin/sh
set -eu

VERSION="${1:-dev}"
ARCH="${2:-$(uname -m)}"
APP="release/GPX Motion.app"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
sed "s/APP_VERSION/$VERSION/g" packaging/macos/Info.plist > "$APP/Contents/Info.plist"
MACOSX_DEPLOYMENT_TARGET=12.0 GOOS=darwin GOARCH="$ARCH" go build -trimpath -ldflags="-s -w -X main.version=$VERSION" -o "$APP/Contents/MacOS/gpx-motion" .
hdiutil create -volname "GPX Motion" -srcfolder "$APP" -ov -format UDZO "release/GPX-Motion-$VERSION-macOS-$ARCH.dmg"
