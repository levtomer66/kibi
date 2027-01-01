#!/bin/sh
# Runs the UI tests, two simulators at a time. Start scripts/servers.sh first and build with scripts/build.sh <simulator id>.
# usage: scripts/uitest.sh <simulator id> [-only-testing:KibiUITests/TripTests/testPrices ...]. Pictures go to build/shots.
cd "$(dirname "$0")/.." || exit 1
id="$1"; shift; [ $# = 0 ] && set -- -only-testing:KibiUITests
mkdir -p build/shots
TEST_RUNNER_SHOTS="$PWD/build/shots" xcodebuild test-without-building -project Kibi.xcodeproj -scheme Kibi -derivedDataPath build \
  -destination "id=$id" -parallel-testing-enabled YES -parallel-testing-worker-count "${WORKERS:-2}" "$@" > build/ui.log 2>&1
grep -E "error:|AUDIT|Test case .* (passed|failed)|TEST EXECUTE" build/ui.log | sed "s|$PWD/||" | awk '!seen[$0]++' | cut -c1-500
