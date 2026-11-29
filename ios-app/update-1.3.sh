#!/bin/bash
# Big Head GM for iPhone: version 1.3 (Franchise mode in the listing).
# The app shows the live website, so Franchise is already in it. This build only exists
# because Apple needs a new version to change screenshots and the description.
# Run from this folder:   bash update-1.3.sh
set -e
cd "$(dirname "$0")"

say() { printf "\n\033[1;33m▶ %s\033[0m\n" "$1"; }
fail() { printf "\n\033[1;31m✖ %s\033[0m\n" "$1"; exit 1; }
for B in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$B" ] && eval "$("$B" shellenv)"; done

[ -f ios/App/Podfile ] || fail "Run setup-mac.sh first (the Xcode project isn't made yet)."

say "Getting the newest files"
git pull

say "Making this version 1.3 (build 12)"
PBX="ios/App/App.xcodeproj/project.pbxproj"
sed -i '' -E 's/MARKETING_VERSION = [0-9.]+;/MARKETING_VERSION = 1.3;/g; s/CURRENT_PROJECT_VERSION = [0-9]+;/CURRENT_PROJECT_VERSION = 12;/g' "$PBX"

say "Syncing"
npx cap sync ios

say "Opening Xcode. Next: Product → Archive → Distribute App → App Store Connect → Upload."
npx cap open ios
