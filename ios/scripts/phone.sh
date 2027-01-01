#!/bin/sh
# Puts Kibi on the connected iPhone with a free Apple account. Run it again when the 7 days are over: saved stops stay.
# The app has its own id, so that im.hatom.kibi stays free for the paid program.
cd "$(dirname "$0")/.." || exit 1
team=$(security find-certificate -a -c "Apple Development" -p | openssl x509 -noout -subject -nameopt multiline | awk -F'= ' '/organizationalUnitName/{print $2; exit}')
[ -n "$team" ] || { echo "No Apple Development certificate. Make one in Xcode: Settings > Accounts > Manage Certificates."; exit 1; }
list=$(mktemp); xcrun devicectl list devices --json-output "$list" > /dev/null 2>&1
set -- $(python3 -c '
import json,sys
for d in json.load(open(sys.argv[1]))["result"]["devices"]:
    h = d["hardwareProperties"]
    if h.get("reality") != "simulated" and h.get("platform") == "iOS" and d["connectionProperties"].get("pairingState") == "paired": print(d["identifier"], h["udid"]); break' "$list")
rm -f "$list"
[ -n "$2" ] || { echo "No iPhone found. Connect it, unlock it and tap Trust."; exit 1; }
mkdir -p build
xcodebuild build -project Kibi.xcodeproj -scheme Kibi -configuration Release -destination "id=$2" -derivedDataPath build/device \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$team" PRODUCT_BUNDLE_IDENTIFIER=im.hatom.kibi.home > build/device.log 2>&1 || { grep "error:" build/device.log | sort -u; exit 1; }
app=build/device/Build/Products/Release-iphoneos/Kibi.app
xcrun devicectl device install app --device "$1" "$app" > build/install.log 2>&1 || { cat build/install.log; exit 1; }
echo "Installed. It works until $(security cms -D -i "$app/embedded.mobileprovision" 2>/dev/null | plutil -extract ExpirationDate raw -)"
