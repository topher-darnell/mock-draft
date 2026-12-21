# App Store listing: copy and paste

Everything App Store Connect asks for, in the order it asks. Character limits are in brackets.

## App Information

| Field | What to enter |
|---|---|
| Name [30] | `Big Head GM` |
| Subtitle [30] | `Fantasy Football + Mock Draft` |
| Bundle ID | `com.bigheadgm.app` |
| SKU | `bigheadgm-ios-1` |
| Primary language | English (U.S.) |
| Primary category | Sports |
| Secondary category | Entertainment |
| Content rights | "Does your app contain, show, or access third-party content?" → **Yes**, and tick that you have the rights. (Scores and stats are public facts; news and odds link to their sources.) |

## Pricing and Availability

- Price: **Free**
- Availability: United States to start (you can add countries later)

## Version 1.0 page

**Promotional text [170]** (you can change this any time without a new review)

```
Week 11 is here: start/sit calls, waiver pickups, live fantasy points and today's Fantasle. Free, no sign-up.
```

**Description [4000]**

```
Big Head GM is the free fantasy football app nobody in your league knows about yet.

DAILY GAMES
• Fantasle: guess the mystery fantasy football player in 8 tries. Green means a match, yellow means close.
• Prospectle: guess the mystery 2027 draft prospect.
• New puzzles every day, plus Unlimited mode. Turn on the daily reminder so you never lose your streak.

FANTASY TOOLS
• Start or sit: add the players you're stuck on and get a clear call, based on scoring, recent form and the matchup.
• Trade analyzer: see who wins the deal in PPR, half PPR, standard, TE premium, superflex, redraft or dynasty, and what it takes to even it out.
• Waiver wire: the best pickups each week at every position, and why.
• Rankings, rest-of-season schedules and a fantasy mock draft to practice for next year.

LIVE EVERY WEEK
• Scores and fantasy points for every player, every game.
• Quick-hit news: injuries, returns and new starters, each with its source.
• Award odds: MVP, Offensive and Defensive Player of the Year, the rookie awards and Coach of the Year.

2027 MOCK DRAFT
• Take over any team and run the draft. The computer picks for everyone else, and they'll call you with trade offers.
• A big board of the top 2027 prospects and team-by-team mock drafts.

No account. No ads. No sign-up.

Big Head GM is not affiliated with the NFL or any NFL team. Odds are shown for information only; Big Head GM is not a sportsbook and does not take bets.
```

**Keywords [100]** (commas, no spaces after them)

```
fantasy,football,mock draft,start sit,trade analyzer,waiver wire,ppr,dynasty,rookie,lineup,daily
```

| Field | What to enter |
|---|---|
| Support URL | `https://bigheadgm.com/support.html` |
| Marketing URL | `https://bigheadgm.com` |
| Privacy Policy URL | `https://bigheadgm.com/privacy.html` |
| Copyright | `2026 Big Head GM` |
| Version | `1.0` |

**Screenshots:** upload the 7 files in `screenshots-6.3/` (1206 × 2622) to the **iPhone with Dynamic Island (medium display)** slot, in order (1 home, 2 Fantasle, 3 trade, 4 start/sit, 5 mock draft, 6 scores, 7 award odds). They're 1320 × 2868, the size Apple asks for. The app is iPhone-only, so no iPad screenshots are needed.

## App Review Information

- Sign-in required: **No**
- Contact: your name, phone and `bigheadgm.support@gmail.com`
- **Notes** (paste this):

```
Big Head GM needs no account. Everything is free and works without signing in.

Native features to try:
• Games tab → "Daily reminder" switch schedules a local notification each morning for the new daily puzzles (Fantasle and Prospectle). Tapping it opens the game.
• Share any game result or mock draft: it uses the iOS share sheet.
• Buttons give light haptic feedback.
• With no connection, the app shows its own offline screen with a retry button.

Odds on the award odds and #1 pick odds pages are shown for information only, with their source. The app does not take bets, has no real-money features and does not link to place wagers.
```

## Age rating questionnaire

Answer **None / No** to everything, including Gambling and Simulated Gambling: the app shows sportsbook odds as news, but nobody can bet, spend or win anything in it. Let Apple's questionnaire pick the rating from there.

## App Privacy ("nutrition label")

Click **Get Started** and answer:

1. Do you or your third-party partners collect data from this app? **Yes**
2. Data types collected:
   - **Contact Info → Email Address**
     - Purpose: **Developer's Advertising or Marketing** (the weekly newsletter)
     - Linked to the user's identity: **Yes**
     - Used for tracking: **No**
   - **Usage Data → Product Interaction**
     - Purpose: **Analytics** (GoatCounter page counts)
     - Linked to the user's identity: **No**
     - Used for tracking: **No**
3. Nothing else. No location, contacts, identifiers, purchases or diagnostics.

## Export compliance

The setup script already answers it in the app (`ITSAppUsesNonExemptEncryption = NO`), so App Store Connect won't ask. The app only uses standard HTTPS.

## Version 1.1 (breaking-news alerts)

**What's New in This Version [4000]**

```
• Breaking news on your players: turn it on in My Team and get an alert when one of your players is hurt, traded or back. Only your players, nothing else.
• My Team tab: your best lineup every week, injury warnings and waiver pickups that beat the players you have.
• Game-day alerts: a Sunday lineup check before kickoff and a Tuesday waiver reminder.
• Pull down to refresh, faster pages and smoother taps.
```

**App Privacy: add one data type** (App Privacy → Edit → Data types)

- **Identifiers → Device ID**
  - Purpose: **App Functionality** (sending the alerts you turned on)
  - Linked to the user's identity: **No**
  - Used for tracking: **No**

Keep the two from version 1.0 (email, product interaction). Then **Publish**.

**Review notes [4000]**

```
Version 1.1 adds optional push notifications. They are off by default. To see them: open the My Team tab, add any players (tap "Add your players" and search, e.g. "Mahomes"), then turn on "Breaking news on your players" and allow notifications. Alerts are sent only when there is news about a player on the user's team, through Firebase Cloud Messaging. No account or sign-in is needed.
```

## Version 1.2 (new look: big-head GMs)

**Build it:** in Terminal, in the `ios-app` folder: `bash update-1.2.sh`. It pulls the new icon and splash,
sets version 1.2 (build 11) and opens Xcode. Then **Product → Archive → Distribute App → App Store Connect → Upload**.

**App Store Connect:** + next to iOS App → **1.2**, pick build **1.2 (11)** once it finishes processing.

**Screenshots:** delete the old ones and drag in the new ones, in order:
- 6.9" display: `ios-app/screenshots/` (1320 x 2868)
- 6.3" display: `ios-app/screenshots-6.3/` (1206 x 2622)

**What's New in This Version [4000]**

```
• Meet the GMs: every team now has its own big-head GM, and he reacts to every pick. Steals, reaches, and when another team takes your guy.
• Your draft grade comes with a face. Get an A and he's thrilled. Get an F and he's furious. Share the card and let your friends see it.
• New app icon and a fresh look across the app.
• Faster pages and bug fixes.
```

**Promotional text [170]**

```
Be any NFL GM. 32 big-head GMs react to every pick, trade and grade. Plus start/sit, trade analyzer and daily games. Free.
```

**Review notes:** none needed (no new permissions or data).

## Version 1.3 (Franchise mode)

Franchise is already in the app: the app shows the live website, so it showed up the moment it went live.
This version only updates the listing, because Apple needs a new version to change screenshots and the description.

**Right now, no review needed:** App Store Connect → your app → the live version → **Promotional text** → paste, then **Save**:

```
New: Franchise mode. Draft any NFL players, then run your team for years: contracts, salary cap, rookie drafts, free agency and trades. Free.
```

**Build it** (after 1.2 is approved): in Terminal, in the `ios-app` folder: `bash update-1.3.sh`. Then in Xcode
**Product → Archive → Distribute App → App Store Connect → Upload**.

**App Store Connect:** + next to iOS App → **1.3**, pick build **1.3 (12)** once it finishes processing.

**Screenshots:** keep the 6 you have and add the 3 new ones at the end (or drag them to the front to lead with Franchise):
- 6.9" display: `ios-app/screenshots/appstore-7-franchise.png`, `appstore-8-team.png`, `appstore-9-trades.png` (1320 x 2868)
- 6.3" display: the same 3 names in `ios-app/screenshots-6.3/` (1206 x 2622)

**What's New in This Version [4000]**

```
• Franchise mode: draft your team from every NFL player, then run it year after year.
• Contracts and a salary cap, rookie deals that go up each year, and a rookie draft every offseason.
• Free agency bidding against the other 31 teams, and trades for players and draft picks. GMs even call you with offers.
• Players age, grow toward their potential and retire, so every season is different.
• Settings for the salary cap and trade difficulty, and your franchise saves on its own.
```

**Description:** add this block right after the DAILY GAMES section:

```
FRANCHISE MODE
• Draft a 22-man team from every NFL player, then play the real schedule, the playoffs and the Super Bowl.
• Keep going for as many seasons as you want: re-sign or let players walk, run the rookie draft, bid in free agency and make trades.
• Every player has an age, rating and potential. Young players grow, veterans slow down and retire.
• A $225M salary cap (or turn it off), rookie contracts, and GMs who call you with trade offers.
```

**Keywords [100]** (swap in franchise; still under 100):

```
fantasy,football,mock draft,franchise,start sit,trade analyzer,waiver wire,ppr,dynasty,rookie,gm
```

**Review notes:** none needed (no new permissions or data).

## Version 1.4 (sideways game modes)

Story Mode, Career, College Career, The Process and Franchise turn sideways when you turn the phone. Everything else stays upright.

**Build and upload:** in Terminal, in the `ios-app` folder: `bash ship-1.4.sh`. It adds the screen-rotation plugin, builds and uploads.

**App Store Connect:** + next to iOS App → **1.4**, pick build **1.4 (13)** once it finishes processing. Keep the same screenshots.

**What's New in This Version [4000]**

```
• Play sideways: turn your phone in Story Mode, Career, The Process and Franchise.
• Story Mode: swipe or tap the left side to go back a picture, and a fix for pictures getting stuck.
• New: Story Mode. Play as Tyrese Omah and Thomas Robinson, freshmen at Pohama High.
```

**Review notes:** none needed (no new permissions or data).

## Version 1.5 (new icon, sideways, new screenshots)

The new BIG HEAD GM icon (the words stacked on navy, GM in orange), a matching launch screen, and the game modes turn sideways. The new homepage is already live in the app, because the app shows the website.

**Build:** use build **1.5 (15)** (build 14 has the icon but not sideways turning).

**Screenshots:** in App Store Connect, delete the old ones and drag in the new ones, in order (1 home, 2 mock, 3 story, 4 franchise, 5 trade, 6 daily games, 7 start/sit, 8 The Process):
- 6.9" display: `ios-app/store-1.5/6.9/` (1320 x 2868)
- 6.3" display: `ios-app/store-1.5/6.3/` (1206 x 2622)

**App preview:** `ios-app/store-1.5/app-preview.mp4` (886 x 1920, 28 seconds, 30 fps, silent stereo track). Drag it into the 6.9" display slot, in front of the screenshots. Poster frame: around 0:01 (the homepage).

**What's New in This Version [4000]**

```
• A new look: the BIG HEAD GM icon and a new home screen with today's games, the mock and every team in one place.
• Play sideways: turn your phone in Story Mode, Career, The Process and Franchise.
• New: Trade Machine. Trade real players and draft picks between any two teams and see who wins.
• Story Mode: Tyrese and Thomas now go through the NFL draft together, in one shared league.
```

**Review notes:** none needed (no new permissions or data).

## Version 1.6 (buy coins)

Build **1.6 (16)**: `cd ~/mock-draft/ios-app && bash ship-1.6.sh`. Adds RevenueCat's purchases plugin and puts the breaking-news alerts plugin back.

**In-app purchases** (App Store Connect → your app → In-App Purchases → +, type **Consumable**). Attach all four to version 1.6 before submitting.

| Reference name / Display name | Product ID | Price | Description |
|---|---|---|---|
| 500 Coins | coins_500 | $0.99 | Unlock looks for your GM |
| 2,000 Coins | coins_2000 | $2.99 | Unlock looks for your GM |
| 4,000 Coins | coins_4000 | $4.99 | Unlock looks for your GM |
| 10,000 Coins | coins_10000 | $9.99 | Unlock looks for your GM |

Review screenshot for each: `ios-app/store-1.6/iap-review.png`

**What's New in This Version**

```
• New: get coins to unlock hair, hats, outfits and shoes for your GM. You can still earn them free by playing.
• In Juke, you now run as your own GM.
• A simpler tab bar: Home, Draft, Play, Fantasy and News.
```

**Review notes**

```
Coins are consumable in-app purchases. To find them: tap the avatar at the top right (My GM), then "+ Get" next to the coin total. No account is needed to buy. Coins only unlock cosmetic items and game extras. They can't be traded, cashed out or bet, and no random item is sold for coins.
```

**App Privacy:** add Purchases → Purchase History, and Identifiers → User ID, for App Functionality. Linked to the user, not used for tracking. (Email Address too, from accounts.)
