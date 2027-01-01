#!/bin/sh
# Builds the app and its tests for a simulator, and prints only errors and warnings. Usage: build.sh <simulator id>
cd "$(dirname "$0")/.."
xcodebuild build-for-testing -project Kibi.xcodeproj -scheme Kibi -derivedDataPath build -destination "id=$1" -quiet 2>&1 | grep -E "^/.*(error|warning):|BUILD|^(ld|error)" | sed "s|$PWD/||" | sort -u | head -40
