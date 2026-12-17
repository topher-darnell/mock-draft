#!/bin/bash
# Big Head GM 1.5: the new BIG HEAD GM icon and launch screen.
# Builds and uploads to App Store Connect in one go, no clicking in Xcode.
# Run:   cd ~/mock-draft/ios-app && bash ship-1.5.sh
set -e
cd "$(dirname "$0")"

say() { printf "\n\033[1;33m▶ %s\033[0m\n" "$1"; }
ok() { printf "\n\033[1;32m✔ %s\033[0m\n" "$1"; }
fail() { printf "\n\033[1;31m✖ %s\033[0m\n" "$1"; exit 1; }
for B in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$B" ] && eval "$("$B" shellenv)"; done

[ -f ios/App/Podfile ] || fail "Run setup-mac.sh first (the Xcode project isn't made yet)."

say "1/5 Getting the newest files"
git pull --ff-only

say "2/5 Making this version 1.5 (build 14)"
PBX="ios/App/App.xcodeproj/project.pbxproj"
sed -i '' -E 's/MARKETING_VERSION = [0-9.]+;/MARKETING_VERSION = 1.5;/g; s/CURRENT_PROJECT_VERSION = [0-9]+;/CURRENT_PROJECT_VERSION = 14;/g' "$PBX"

say "3/5 Putting in the new icon and launch screen, and syncing"
npm install
npm run assets
npx cap sync ios

ARCHIVE="$HOME/Desktop/BigHeadGM-1.5.xcarchive"
rm -rf "$ARCHIVE" /tmp/bhg-export
say "4/5 Building the app (takes a few minutes)"
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" -allowProvisioningUpdates \
  archive -quiet || fail "The build failed. Open Xcode (npx cap open ios) and try Product → Archive to see why."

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
  ok "Uploaded! In 10-30 minutes build 1.5 (14) shows up in App Store Connect."
  echo "   Next: App Store Connect → + next to iOS App → 1.5 → pick build 14"
  echo "   and paste the text from ios-app/STORE.md (Version 1.5)."
else
  printf "\n\033[1;33m! The upload didn't go through from Terminal. Opening the build in Xcode:\033[0m\n"
  echo "   click 'Distribute App' → App Store Connect → Upload."
  open "$ARCHIVE"
fi
