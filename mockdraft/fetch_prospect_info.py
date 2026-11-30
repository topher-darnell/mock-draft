"""School colors and jersey numbers for the 2027 prospects (players.csv), from ESPN's public college football API.

Used by Prospectle: the mystery player's uniform turns into his school's colors and his number shows up.
    python3 fetch_prospect_info.py      -> college_colors.csv (college, color, alt) and prospect_jerseys.csv (name, college, number)
Runs in GitHub Actions with the daily full refresh (.github/workflows/game-day.yml). Missing schools or players are skipped.
"""
import csv
import json
import os
import re
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
TEAMS = "https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams?limit=1000&groups={}"
ROSTER = "https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams/{}/roster"
ALIAS = {"Miami (FL)": "Miami", "Pitt": "Pittsburgh", "Miami (OH)": "Miami (OH)", "UConn": "UConn", "Southern Miss": "Southern Mississippi",
         "Ole Miss": "Ole Miss", "NC State": "NC State", "Hawaii": "Hawai'i", "San Jose State": "San José State"}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (BigHeadGM prospect info)"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read().decode("utf-8"))


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower().replace("&", "and").replace("st.", "state"))


def main():
    players = list(csv.DictReader(open(os.path.join(HERE, "players.csv"), encoding="utf-8")))
    colleges = sorted({p["college"] for p in players})
    teams = {}
    for group in (80, 81):                       # FBS, then FCS
        try:
            data = get(TEAMS.format(group))
        except Exception as e:
            print("team list failed:", group, e)
            continue
        for lg in data.get("sports", [{}])[0].get("leagues", []):
            for t in lg.get("teams", []):
                t = t["team"]
                for key in (t.get("location"), t.get("shortDisplayName"), t.get("displayName"), t.get("nickname")):
                    if key:
                        teams.setdefault(norm(key), t)
    found = {}
    for c in colleges:
        t = teams.get(norm(ALIAS.get(c, c))) or teams.get(norm(c))
        if t:
            found[c] = t
    print(f"matched {len(found)} of {len(colleges)} schools; missing: {[c for c in colleges if c not in found]}")
    with open(os.path.join(HERE, "college_colors.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["college", "color", "alt"])
        for c, t in sorted(found.items()):
            w.writerow([c, "#" + (t.get("color") or "333333"), "#" + (t.get("alternateColor") or "ffffff")])
    rows = []
    want = {}
    for p in players:
        want.setdefault(p["college"], set()).add(p["name"])
    for c, names in sorted(want.items()):
        t = found.get(c)
        if not t:
            continue
        try:
            r = get(ROSTER.format(t["id"]))
        except Exception as e:
            print("roster failed:", c, e)
            continue
        by = {}
        for grp in r.get("athletes", []):
            for a in grp.get("items", []) if isinstance(grp, dict) and "items" in grp else [grp]:
                if a.get("jersey"):
                    by[norm(a.get("displayName", ""))] = a["jersey"]
                    by.setdefault(norm(a.get("firstName", "") + a.get("lastName", "")), a["jersey"])
        for n in names:
            num = by.get(norm(n)) or by.get(norm(re.sub(r"\s+(Jr\.?|Sr\.?|II|III|IV)$", "", n)))
            if num:
                rows.append([n, c, num])
    with open(os.path.join(HERE, "prospect_jerseys.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["name", "college", "number"]); w.writerows(sorted(rows))
    print(f"jersey numbers for {len(rows)} of {len(players)} prospects")


if __name__ == "__main__":
    main()
