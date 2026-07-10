#!/bin/sh
set -eu

VERSION="${1:-dev}"
ARCH="${2:-amd64}"
APPDIR="release/GPX-Motion.AppDir"

rm -rf "$APPDIR"
mkdir -p "$APPDIR/usr/bin" "$APPDIR/usr/share/applications" "$APPDIR/usr/share/icons/hicolor/scalable/apps"
GOOS=linux GOARCH="$ARCH" go build -trimpath -ldflags="-s -w -X main.version=$VERSION" -o "$APPDIR/usr/bin/gpx-motion" .
cp packaging/linux/AppRun "$APPDIR/AppRun"
cp packaging/linux/gpx-motion.desktop "$APPDIR/gpx-motion.desktop"
cp packaging/linux/gpx-motion.desktop "$APPDIR/usr/share/applications/gpx-motion.desktop"
cp assets/app-icon.svg "$APPDIR/gpx-motion.svg"
cp assets/app-icon.svg "$APPDIR/usr/share/icons/hicolor/scalable/apps/gpx-motion.svg"
chmod +x "$APPDIR/AppRun" "$APPDIR/usr/bin/gpx-motion"
