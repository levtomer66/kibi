#!/bin/sh
# Starts what the UI tests talk to: the mock of the data services, the web app's API and the proxy. Ctrl-C stops all three.
# Needs `npm install` and `npm run build` first. Nothing is sent to the real services.
cd "$(dirname "$0")/../.."
MOCK=${MOCK_PORT:-4111} APP=${APP_PORT:-3211} PROXY=${PROXY_PORT:-3311}
trap 'kill 0' INT TERM EXIT
MOCK_PORT=$MOCK node tests/mock-server.mjs > /dev/null &
TRANSITOUS_URL=http://localhost:$MOCK OPENBUS_URL=http://localhost:$MOCK npx next start -p "$APP" &
API_URL=http://localhost:$APP PORT=$PROXY node ios/scripts/proxy.mjs &
wait
