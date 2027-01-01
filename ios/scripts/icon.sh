#!/bin/sh
# Draws the app icon from the same code as Kibi in the app.
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d)
# Only the drawing itself: the buttons below it need the whole app.
sed '/^\/\/\/ Tapping Kibi/,$d' Kibi/Views/Kibi.swift > "$out/Kibi.swift"
swiftc -parse-as-library -o "$out/icon" scripts/icon.swift "$out/Kibi.swift"
"$out/icon" Kibi/Assets.xcassets/AppIcon.appiconset
