# Weekly update (every Tuesday)

The owner (Topher) has approved this whole routine: update the site, push it to GitHub, and
put the weekly email in Kit as a **draft**. Don't wait for approval for these steps. Never
send or schedule the email: that click is his.

Work in a clone of `topher-darnell/mock-draft` (branch `main`). Run every script from the
`mockdraft` folder.

## 1. Standings and draft order

1. Find the current 2027 draft order with strength of schedule, after Monday night's game
   (profootballmania.com/nfl-draft/order/ has records and SOS). Check its records against
   the NFL standings for this week.
2. Use the same convention the site uses: non-playoff teams first by record (ties: lower SOS
   picks first), then the teams currently in playoff position (division leaders and wild
   cards), as that page lists them.
3. Write `standings.txt`: one line per group of teams with the same record, in order, using
   the abbreviations in `update_order.py` (LAR for the Rams, JAX for the Jaguars, WAS for the
   Commanders). Example: `IND PHI NYJ`.

## 2. Trades

Search the news for any NFL trade since the last update that moved a 2027 draft pick
(check team sites, NFL.com, ESPN). Confirm each with two sources. For each one, edit that
pick's row in `draft_order.csv` (set `team` to the new owner and `from` to the original team).
List what you changed in the commit message.

## 2b. Fantasy stats

1. With WebFetch, open the four FFToday season pages (PosID 10 = QB, 20 = RB, 30 = WR, 40 = TE):
   `https://www.fftoday.com/stats/playerstats.php?Season=2026&GameWeek=&PosID=10&LeagueID=`
   Ask for the table "verbatim, each row on its own line, cells separated by |" (asking for CSV
   scrambles rows).
   Each page shows 50 players; add `&LeagueID=0&order_by=FFPts&sort_order=DESC&cur_page=1` (then 2)
   for the next pages. Get every page needed for about 50 QBs, 100 RBs, 150 WRs and 85 TEs.
2. Rewrite `fantasy_stats.csv` (keep the columns; `fftoday_half` = FFToday's FPts). Keep all of
   those players: Fantasle and the Fantasy page's search use the whole list. Use JAX for Jacksonville and WAS for Washington, and give
   traded players their new team.
3. Change `STATS_AS_OF` in `fantasy.py` to the new week: the last week whose Monday game is done
   (on Tuesday Nov 17 that's Week 10). `fetch_weekly.py` prints the last week played; they must agree.
   Then refresh the game-by-game stats and schedule: `python3 fetch_weekly.py` (this also re-rates every
   active NFL player for the Franchise game: `docs/games/franchise-data.json`; bump FRANCHISE_V in build_pages.py) (downloads from
   nflverse on GitHub; used by Trending and the rest-of-season rankings; nflverse can lag a day).
   Also save a backup copy of the season totals: `cp fantasy_stats.csv fantasy_history/2026-wNN.csv`, where NN is
   the last week the stats count (two digits, e.g. `2026-w11.csv`). Never edit or delete old copies:
   they're a week-by-week record of the season totals.
4. Run `python3 fantasy.py`: it must say "0 to check".
5. **Injuries** (`fantasy_injuries.csv`): `fetch_weekly.py` already saves the official roster
   (injured reserve) and injury report in `fantasy_status.csv`. On top of that, search the news for
   this week's fantasy injury report (e.g. Yahoo's "NFL Injury Report, Week N" and team news) and
   update `fantasy_injuries.csv`: status `out`, `ir`, `season`, `doubtful` or `questionable`,
   `back_week` = the first week he's expected to play (leave blank if no date; IR with no date counts
   as 4 weeks out), the injury, the source and the date. Remove players who are playing again.
   Check every injured player who's in the top 60 of the rest-of-season rankings with two sources.
   Never guess a return week.
6. **Teams:** every player's current team comes from the official roster in `fantasy_status.csv`
   (refreshed by `fetch_weekly.py`). For moves newer than that feed (trades or signings in the last few
   days), add a row to `fantasy_teams.csv` (name, team, date, source), confirmed with two sources.
   Delete rows once the roster feed shows the new team.
7. **New quarterbacks** (`fantasy_qbs.csv`): list every team whose starting QB changed from the one
   who started most of its games (trade, injury, benching): team, qb, from_week, status (`named` once
   the team says so, `expected` if reported but not announced), source, date. Remove a row once that
   QB has started 4+ games for the team (his numbers are then in the team's season). Two sources.
8. Past seasons (`fantasy_seasons.csv`, used for dynasty values and 2027 projections) only change once
   a year: after the 2026 season ends, run `python3 fetch_seasons.py 2025 2026` and update `RECENCY` in
   `build_pages.py` (most recent season 1.0, then 0.6, then 0.35).
9. **Start 'em, sit 'em** (home page + `fantasy-start-em-sit-em.html`) rebuilds itself from the steps
   above. Read the picks once: if one looks wrong (e.g. breaking news), or Topher sends his own takes, add
   rows to `fantasy_picks.csv` (week, name, call = start/sit, reason in one plain sentence). Those go first.
   Put 2 starts and 2 sits in the newsletter, linked to the page.
9-K. **Kickers and defenses** come from the same `fetch_weekly.py` run (`fantasy_k_weekly.csv`,
   `fantasy_dst_weekly.csv`, plus `_live` files for the week in progress). Nothing to enter by hand. If a
   team changes kickers, the new one shows up after he kicks; until then his team's old kicker stays listed.
9a. **Scores** (`scores.html` + the home page's Scores block) come from the same `fetch_weekly.py` run: final
   scores land in `fantasy_schedule.csv`, and stats from a week that isn't finished go to `fantasy_live.csv`
   (only the scores page reads it, so projections never shift mid-week). To post scores after Thursday,
   Sunday or Monday games, just run `fetch_weekly.py` and rebuild.
9b. **Waiver wire** (`fantasy-waiver-wire.html`, linked from the home page and Fantasy page) also rebuilds
   itself: players probably still on waivers, ranked by projected points over the next 3 weeks. It only
   knows about injuries in the steps above, so do those first (a backup's "More work" comes from them).
   Skim it: if a name is obviously rostered everywhere, or a big pickup is missing, say so in the chat.
   Put the top 3 adds in the newsletter and a Tuesday video, linked to the page.
9c. **Who ya got?** (home page voting, `votes.csv`): add 4 rows for the new week (week, id like `w12-name-name`,
   pos, a, b, pick = a/b, why in one plain sentence with both projections). Pick well-known players at the same
   position whose projections are close, or a spicy one (a star projected below a lesser name). Sunday games only. Keep
   last week's rows (the page shows the newest week). Results live in Firestore (`votes/<id>`); they make good posts.
10. **Quick hits** (`news.csv`, shown on the home page, `news.html` and player profiles): add one row for
   each fantasy-relevant item from this week's injury, trade and QB updates (date, kind = injury / return /
   trade / qb / news, player, team, one plain sentence that names the player, source, url). Two sources for
   anything big. Keep it short: no rumors, no opinions. Topher may also send items in chat.
   **Each new row sends a phone alert** (GitHub Actions, `send_push.py`) to app users who have that player on
   My Team, so the `player` column must be the player's exact name, the text must be confirmed, and big rows
   only (at most 8 alerts go out per push). Final scores (`result`) never alert.
11. Ages for Fantasle live in `nfl_ages.csv`. Add any new player (ESPN team roster pages list ages:
   espn.com/nfl/team/roster/_/name/buf). About once a month, refresh everyone's age so birthdays count. The TE table has no rushing columns, so a
   TE that is off by a few points ran the ball: put the missing rushing yards/TDs on his row.

## 3. Rebuild

    python3 update_order.py standings.txt
    python3 auto_mocks.py 1000 --save
    python3 college_espn.py
    python3 export_json.py
    python3 build_pages.py
    python3 weekly_summary.py

If the #1 pick odds have moved (search "2027 NFL Draft #1 pick odds" for FanDuel and Kalshi),
update `market_odds.csv` with the new numbers, source and date, and run `build_pages.py`
again. Never guess odds: if you can't find a dated source, leave the file as it is.

Check before pushing: `docs/data/draft_order.json` has 257 picks, round 1 has 32, and
`sims.json` slot 1 belongs to the team with the worst record.

## 4. Push

Commit everything (including `history/`) to `main` with a message that lists the new top 5
picks and any trades, and push. GitHub Pages updates bigheadgm.com in a minute or two.

## 5. The weekly email (Kit)

Create a draft broadcast with the Kit connector (`create_broadcast`, template id `5683115`,
"Text only"), using `content_tree` blocks like the first one (broadcast 26935295, Nov 10):

- **Subject:** the biggest story of the week in a few words (a trade, a new #1, a riser).
- **Preview text:** "Your weekly 2027 mock: the new top 10 from 1,000 simulated drafts."
- The week's big news (trades, big moves in the order), 2–3 sentences.
- **The top 10:** a numbered list, "Team: Player, POS, School (xx%)". It's the most likely
  pick at each slot, so say so; if a player leads two slots, add "if he's still there".
- **Risers** and **Fallers**: 3 each from `weekly_summary.py`, each linked to
  `https://bigheadgm.com/players/<slug>.html` (slug: lowercase, apostrophes and dots removed,
  everything else non-alphanumeric becomes "-").
- **Fantasy: heating up / cooling off**: run
  `python3 -c "import fantasy, json; print(json.dumps(fantasy.trends()))"` and pick 3 players
  heating up and 2 cooling off in PPR (biggest change in points per game, at least 8 PPG lately for
  risers). One line each with the numbers ("18.4 PPG the last 3 weeks, was 9.1; 23 carries a game"), linked to
  `https://bigheadgm.com/fantasy/<slug>.html`, then a link to https://bigheadgm.com/fantasy.html#trending
  and one to the trade analyzer https://bigheadgm.com/fantasy-trade.html
- **Who goes #1?**: our sims plus the market odds with their dates, linked to
  https://bigheadgm.com/odds.html
- An orange button (`#F2A93B`, text `#1B1206`): "Run your own mock draft" →
  https://bigheadgm.com/?start=1
- A line about Draft Day Blitz → https://bigheadgm.com/games/blitz.html
- "Hit reply and tell me your team. I read every one." and "— Big Head GM"
- If odds are mentioned, end with, in italics: "Odds as of <dates>, for information only.
  Big Head GM doesn't take bets. 21+, 1-800-GAMBLER."

Description: "Weekly mock (after Week N, <date>)". Leave it as a draft.

## 6. Report

Finish with a short message for Topher: the new top 5, any trades, anything you couldn't
verify, and the Kit link (`confirm_url`) so he can review and send.

## Franchise QBs

`FRANCHISE_QB` in `config.py` (and the same list in `docs/app.js`) lists teams with an established
starting QB; they don't draft a QB in rounds 1-3. If a team benches, cuts or trades its starter, or
signs/trades for one, update both lists before running the simulations.

## Rules that always apply

- No NFL or team logos, no real player photos, never identify people from faces.
- Keep the site orange (#F2A93B).
- Write in plain English.

## College stats (2026 season)

`python3 college_espn.py` adds up every prospect's 2026 stats from ESPN game box scores (the free
sportsdataverse data on GitHub, downloads on its own) and rewrites `prospect_stats_2026.csv`. Then run
`export_json.py` and `build_pages.py`. It runs in every weekly rebuild. Offensive linemen have no
box-score stats, so they stay blank. Games = games he recorded a stat in. If Topher sends Sports
Reference exports (`mockdraft/sr/2026-*.csv`), `college_2026.py` still reads them, and anyone ESPN
doesn't have keeps that row.

## Locked picks (mock_locks.csv)

`mockdraft/mock_locks.csv` holds picks Topher sets by hand (pick,player,why). Every simulated draft makes
those picks and the rest of the draft follows from them; our mock on the site shows them too. The #1 pick
odds on odds.html still come from unlocked simulations. Delete a row to let the simulations decide again.
The `pct` column is the % of simulated drafts (and simulator drafts on the site) that make the call; blank = every draft. Several rows can share a pick (one roll per pick). The rest of the time the team picks on its own, and the #1 pick can be traded (CPU_TRADE_NO1_ODDS). Our mock shows the row with the biggest pct.
Currently: pick 1, Jeremiah Smith 55% / Drew Mestemaker 35% (Dec 18, Topher: "basically between Smith and Mestemaker").

## Lock-your-mock contest (contest.html)
- Entries live in Firestore `contest/<id>`; the leaderboard `board/all` is rebuilt every 3 hours by the "Mock contest" workflow.
- The pre-draft board scores everyone against the experts' consensus (`contest_target.json`, rebuilt from expert_mocks.csv on every build).
- Draft night (Thu Apr 29, 2027): add each real pick to `mockdraft/draft_results_2027.csv` (`pick,team,player`, names exactly as on the big board; `team` is the full team name that actually made the pick, so trades get scored) and push. Each push re-scores everyone; the page refreshes every 30 seconds.
