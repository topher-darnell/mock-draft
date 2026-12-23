#!/bin/bash
# Big Head GM 1.6: buy coins with in-app purchase, and breaking-news alerts back in.
# Builds and uploads to App Store Connect in one go, no clicking in Xcode.
# Run:   cd ~/mock-draft/ios-app && bash ship-1.6.sh
set -e
cd "$(dirname "$0")"

say() { printf "\n\033[1;33m▶ %s\033[0m\n" "$1"; }
ok() { printf "\n\033[1;32m✔ %s\033[0m\n" "$1"; }
fail() { printf "\n\033[1;31m✖ %s\033[0m\n" "$1"; exit 1; }
for B in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$B" ] && eval "$("$B" shellenv)"; done

[ -f ios/App/Podfile ] || fail "Run setup-mac.sh first (the Xcode project isn't made yet)."

say "1/5 Getting the newest files"
git pull --ff-only

say "2/5 Making this version 1.6 (build 16)"
PBX="ios/App/App.xcodeproj/project.pbxproj"
sed -i '' -E 's/MARKETING_VERSION = [0-9.]+;/MARKETING_VERSION = 1.6;/g; s/CURRENT_PROJECT_VERSION = [0-9]+;/CURRENT_PROJECT_VERSION = 16;/g' "$PBX"

say "3/5 Adding purchases and alerts, and syncing"
npm install
[ -f ios/App/App/GoogleService-Info.plist ] || fail "GoogleService-Info.plist is missing from ios/App/App. Send Claude a screenshot of this."
# Xcode 27 needs RevenueCat 5.78 or newer; move an older copy up first
if grep -q "RevenueCat (5\.[0-7][0-9]*\." ios/App/Podfile.lock 2>/dev/null; then
  (cd ios/App && LANG=en_US.UTF-8 pod update PurchasesHybridCommon RevenueCat)
fi
npx cap sync ios
grep -q "UIApplicationSceneManifest" ios/App/App/Info.plist || fail "The iOS 27 startup setting is missing. Send Claude a screenshot of this."
for POD in RevenuecatPurchasesCapacitor CapacitorFirebaseMessaging; do
  grep -q "$POD" ios/App/Podfile || fail "$POD didn't get added to the app. Send Claude a screenshot of this."
done

LOG="$HOME/Desktop/build-log.txt"
ARCHIVE="$HOME/Desktop/BigHeadGM-1.6.xcarchive"
rm -rf "$ARCHIVE" /tmp/bhg-export
say "4/5 Building the app (takes a few minutes)"
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" -allowProvisioningUpdates \
  archive > "$LOG" 2>&1 || { grep -E "(^|[^a-z])error: " "$LOG" | cut -c1-300 | sort -u | head -15; fail "The build failed. Send Claude a screenshot of the lines above."; }

say "5/5 Uploading to App Store Connect"
cat > /tmp/bhg-export.plist <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
if xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist /tmp/bhg-export.plist \
     -exportPath /tmp/bhg-export -allowProvisioningUpdates -quiet; then
  ok "Uploaded! In 10-30 minutes build 1.6 (16) shows up in App Store Connect."
  echo "   Next: App Store Connect → + next to iOS App → 1.6 → pick build 16"
  echo "   and paste the text from ios-app/STORE.md (Version 1.6)."
else
  printf "\n\033[1;33m! The upload didn't go through from Terminal. Opening the build in Xcode:\033[0m\n"
  echo "   click 'Distribute App' → App Store Connect → Upload."
  open "$ARCHIVE"
fi
