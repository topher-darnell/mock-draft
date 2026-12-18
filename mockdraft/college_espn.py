"""
2026 college stats for every prospect, added up from ESPN game box scores
(the free sportsdataverse data on GitHub, updated through the season).

    python3 college_espn.py        rewrites prospect_stats_2026.csv, then run export_json.py and build_pages.py

Players are matched by name, and by school when two players share a name. Offensive linemen have no
box-score stats, so they stay blank. Anyone ESPN doesn't have keeps his Sports Reference row
(college_2026.py) if there is one.
"""
import collections
import csv
import os
import re
import urllib.request

import college_2026 as sr

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join("/tmp", "bhg-cfb")
BASE = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/"
FILES = {"box": "espn_cfb_player_box/player_box_2026.csv", "teams": "espn_cfb_team_box/team_box_2026.csv"}
ALIAS = {"miami (fl)": "miami", "ole miss": "ole miss", "pitt": "pittsburgh", "usc": "usc", "lsu": "lsu", "ucf": "ucf",
         "byu": "byu", "smu": "smu", "tcu": "tcu", "nc state": "nc state", "utsa": "utsa", "uab": "uab"}


def get(name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, os.path.basename(FILES[name]))
    urllib.request.urlretrieve(BASE + FILES[name], path)
    return list(csv.DictReader(open(path, encoding="utf-8")))


def n(v):
    try:
        return float((v or "").replace(",", ""))
    except ValueError:
        return 0.0


def school_key(s):
    s = (s or "").strip().lower().replace("&", "&")
    return ALIAS.get(s, s)


def main():
    box, teams = get("box"), get("teams")
    team_name = {r["team_id"]: r["team_name"].lower() for r in teams}
    tot = collections.defaultdict(lambda: collections.defaultdict(float))
    games = collections.defaultdict(set)
    who = {}
    for r in box:
        a = r["athlete_id"]
        if not a:
            continue
        who[a] = (r["athlete_name"], r["team_id"])
        games[a].add(r["game_id"])
        t, c = tot[a], r["category"]
        if c == "passing":
            cmp_, _, att = (r["completions/passingAttempts"] or "0/0").partition("/")
            t["pass_cmp"] += n(cmp_); t["pass_att"] += n(att); t["pass_yds"] += n(r["passingYards"])
            t["pass_td"] += n(r["passingTouchdowns"]); t["pass_int"] += n(r["interceptions"])
        elif c == "rushing":
            t["rush_att"] += n(r["rushingAttempts"]); t["rush_yds"] += n(r["rushingYards"]); t["rush_td"] += n(r["rushingTouchdowns"])
        elif c == "receiving":
            t["rec"] += n(r["receptions"]); t["rec_yds"] += n(r["receivingYards"]); t["rec_td"] += n(r["receivingTouchdowns"])
        elif c == "defensive":
            t["tackles"] += n(r["totalTackles"]); t["tfl"] += n(r["tacklesForLoss"]); t["sacks"] += n(r["sacks"])
            t["pass_breakups"] += n(r["passesDefended"])
        elif c == "interceptions":
            t["def_int"] += n(r["interceptions"])
    by_name = collections.defaultdict(list)
    for a, (nm, tid) in who.items():
        by_name[sr.key(nm)].append(a)

    def fmt(x):
        return str(int(x)) if float(x).is_integer() else f"{x:.1f}"

    old = {r["name"]: r for r in csv.DictReader(open(sr.OUT, encoding="utf-8"))} if os.path.exists(sr.OUT) else {}
    players = list(csv.DictReader(open(os.path.join(HERE, "players.csv"), encoding="utf-8")))
    rows, kept, none = [], 0, []
    for p in players:
        cands = by_name.get(sr.key(p["name"]), [])
        sk = school_key(p["college"])
        hit = [a for a in cands if team_name.get(who[a][1], "").startswith(sk + " ") or team_name.get(who[a][1], "") == sk]
        if not hit and len(cands) == 1:
            hit = cands
        if hit:
            a = max(hit, key=lambda x: len(games[x]))
            t = tot[a]
            row = {"rank": p["rank"], "name": p["name"], "position": p["position"], "college": p["college"], "season": "2026",
                   "games": str(len(games[a])), "source": "ESPN box scores", "note": ""}
            passing = t.get("pass_att", 0) > 0
            for k in ("pass_cmp", "pass_att", "pass_yds", "pass_td", "pass_int"):
                row[k] = fmt(t.get(k, 0)) if passing else ""
            for grp in (("rush_att", "rush_yds", "rush_td"), ("rec", "rec_yds", "rec_td"),
                        ("tackles", "tfl", "sacks", "def_int", "pass_breakups")):
                on = any(t.get(k, 0) for k in grp)
                for k in grp:
                    row[k] = fmt(t.get(k, 0)) if on else ""
            rows.append(row)
        elif p["name"] in old:
            rows.append(old[p["name"]]); kept += 1
        else:
            none.append(p)
    with open(sr.OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, sr.COLS, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} of {len(players)} prospects have 2026 stats ({kept} kept from Sports Reference), {len(none)} without")
    by = collections.defaultdict(list)
    for p in none:
        by[p["position"]].append(p["name"])
    for pos, ns in by.items():
        print(f"  no 2026 stats: {pos} ({len(ns)}): {', '.join(ns[:10])}{' …' if len(ns) > 10 else ''}")


if __name__ == "__main__":
    main()
