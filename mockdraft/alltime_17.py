"""
17-0 All-time mode: every QB, RB, WR and TE season since 1999, by team and year, with real PPR points per game.

    python3 alltime_17.py            downloads nflverse game logs 1999-2025 (free, GitHub) and writes
                                     docs/games/17-0-alltime.json (loaded only when someone picks All-time)

Each "team" in the game is a team-season ("2007 Patriots"). A player traded midseason counts for each team he
played for, with his games and points there. Run once a year after the season, or anytime.
"""
import csv
import io
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "docs", "games", "17-0-alltime.json")
URL = "https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_{}.csv"
FIRST, LAST = 1999, 2025
MIN_GAMES = 4          # enough to count as part of that team's season
MIN_PPG = 3.0          # skip the deep backups nobody would pick

# nflverse team codes over the years -> (city name in that era, nickname, current team for the GM picture)
TEAM = {
    "ARI": ("Arizona", "Cardinals", "Arizona Cardinals"), "ATL": ("Atlanta", "Falcons", "Atlanta Falcons"),
    "BAL": ("Baltimore", "Ravens", "Baltimore Ravens"), "BUF": ("Buffalo", "Bills", "Buffalo Bills"),
    "CAR": ("Carolina", "Panthers", "Carolina Panthers"), "CHI": ("Chicago", "Bears", "Chicago Bears"),
    "CIN": ("Cincinnati", "Bengals", "Cincinnati Bengals"), "CLE": ("Cleveland", "Browns", "Cleveland Browns"),
    "DAL": ("Dallas", "Cowboys", "Dallas Cowboys"), "DEN": ("Denver", "Broncos", "Denver Broncos"),
    "DET": ("Detroit", "Lions", "Detroit Lions"), "GB": ("Green Bay", "Packers", "Green Bay Packers"),
    "HOU": ("Houston", "Texans", "Houston Texans"), "IND": ("Indianapolis", "Colts", "Indianapolis Colts"),
    "JAX": ("Jacksonville", "Jaguars", "Jacksonville Jaguars"), "KC": ("Kansas City", "Chiefs", "Kansas City Chiefs"),
    "LV": ("Las Vegas", "Raiders", "Las Vegas Raiders"), "OAK": ("Oakland", "Raiders", "Las Vegas Raiders"),
    "LAC": ("Los Angeles", "Chargers", "Los Angeles Chargers"), "SD": ("San Diego", "Chargers", "Los Angeles Chargers"),
    "LA": ("Los Angeles", "Rams", "Los Angeles Rams"), "LAR": ("Los Angeles", "Rams", "Los Angeles Rams"),
    "STL": ("St. Louis", "Rams", "Los Angeles Rams"), "MIA": ("Miami", "Dolphins", "Miami Dolphins"),
    "MIN": ("Minnesota", "Vikings", "Minnesota Vikings"), "NE": ("New England", "Patriots", "New England Patriots"),
    "NO": ("New Orleans", "Saints", "New Orleans Saints"), "NYG": ("New York", "Giants", "New York Giants"),
    "NYJ": ("New York", "Jets", "New York Jets"), "PHI": ("Philadelphia", "Eagles", "Philadelphia Eagles"),
    "PIT": ("Pittsburgh", "Steelers", "Pittsburgh Steelers"), "SEA": ("Seattle", "Seahawks", "Seattle Seahawks"),
    "SF": ("San Francisco", "49ers", "San Francisco 49ers"), "TB": ("Tampa Bay", "Buccaneers", "Tampa Bay Buccaneers"),
    "TEN": ("Tennessee", "Titans", "Tennessee Titans"), "WAS": ("Washington", "", "Washington Commanders"),
}


def num(v):
    try:
        return float(v or 0)
    except ValueError:
        return 0.0


def ppr(r):
    return (num(r["passing_yards"]) / 25 + 4 * num(r["passing_tds"]) - 2 * num(r["passing_interceptions"])
            + num(r["rushing_yards"]) / 10 + 6 * num(r["rushing_tds"])
            + num(r["receptions"]) + num(r["receiving_yards"]) / 10 + 6 * num(r["receiving_tds"]))


def team_label(code, season):
    city, nick, _ = TEAM[code]
    # nflverse files use today's codes for old seasons: give those seasons their old city
    if code in ("LAC", "SD") and season <= 2016:
        city = "San Diego"
    if code in ("LA", "LAR", "STL") and season <= 2015:
        city = "St. Louis"
    if code in ("LV", "OAK") and season <= 2019:
        city = "Oakland"
    if code == "WAS":
        nick = "Commanders" if season >= 2022 else ("Football Team" if season >= 2020 else "")
        return f"{season} Washington" + (f" {nick}" if nick else "")
    return f"{season} {city} {nick}"


def main():
    teams, players = {}, []
    for season in range(FIRST, LAST + 1):
        with urllib.request.urlopen(URL.format(season), timeout=240) as r:
            rows = list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))
        tcol = "team" if "team" in rows[0] else "recent_team"
        team_games = {}
        tot = {}
        for r in rows:
            if r.get("season_type") != "REG":
                continue
            code = r[tcol]
            team_games.setdefault(code, set()).add(r["week"])
            if r["position"] not in ("QB", "RB", "WR", "TE"):
                continue
            k = (r["player_display_name"], code)
            t = tot.setdefault(k, {"pos": r["position"], "g": 0, "pts": 0.0})
            t["g"] += 1
            t["pts"] += ppr(r)
        for (name, code), t in tot.items():
            if code not in TEAM or t["g"] < MIN_GAMES:
                continue
            ppg = t["pts"] / t["g"]
            if ppg < MIN_PPG:
                continue
            key = f"{season}-{code}"
            if key not in teams:
                teams[key] = [team_label(code, season), TEAM[code][2]]
            players.append([name, key, t["pos"], round(ppg, 1), t["g"], len(team_games.get(code, ())) or 16])
        print(season, len([p for p in players if p[1].startswith(str(season))]), "player-seasons")
    # a typical opponent across all these seasons: about a 12-team league's starters, a bit easier, like 2026 mode
    by = {}
    for p in players:
        by.setdefault((p[1][:4], p[2]), []).append(p[3])
    opps = []
    for s in range(FIRST, LAST + 1):
        nth = lambda pos, n: sorted(by.get((str(s), pos), [0]), reverse=True)[min(n, len(by.get((str(s), pos), [0]))) - 1]
        opps.append(0.95 * (nth("QB", 12) + nth("RB", 12) + nth("RB", 24) + nth("WR", 12) + nth("WR", 24) + nth("TE", 12) + nth("WR", 30)))
    data = {"from": FIRST, "to": LAST, "opp": round(sum(opps) / len(opps), 1), "teams": teams, "players": players}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print(f"{len(players)} player-seasons on {len(teams)} team-seasons -> {OUT} ({os.path.getsize(OUT) // 1024} KB), typical opponent {data['opp']}")


if __name__ == "__main__":
    main()
