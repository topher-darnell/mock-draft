"""
College Football Playoff 2026-27: bracket, scores, team stats and player stats for every game
(docs/cfp.html and docs/data/cfp.json).

    python3 cfp.py          downloads the latest ESPN box scores (free sportsdataverse data on GitHub) and writes the page

The game-day workflow runs it every 15 minutes in the afternoon and evening, so scores fill in on their own.
The bracket (seeds, bowls, dates) is set by hand below; it was checked against NCAA.com, NBC Sports and
the CFP's own announcement (Dec 19, 2026). Winners move on by themselves once a game is final.
"""
import csv
import html
import json
import os
import re
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, "..", "docs")
CACHE = "/tmp/bhg-cfb"
BASE = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/"
FILES = {"sched": "espn_cfb_schedules/cfb_schedule_2026.csv", "team": "espn_cfb_team_box/team_box_2026.csv",
         "player": "espn_cfb_player_box/player_box_2026.csv"}

# seed: (ESPN name, short name, record going in, main color, trim color)
SEEDS = {
    1: ("Georgia Bulldogs", "Georgia", "12-1", "#BA0C2F", "#000000"),
    2: ("Utah Utes", "Utah", "13-0", "#CC0000", "#FFFFFF"),
    3: ("Notre Dame Fighting Irish", "Notre Dame", "11-1", "#0C2340", "#C99700"),
    4: ("Wake Forest Demon Deacons", "Wake Forest", "12-1", "#000000", "#9E7E38"),
    5: ("Texas Longhorns", "Texas", "10-3", "#BF5700", "#FFFFFF"),
    6: ("Tennessee Volunteers", "Tennessee", "10-2", "#FF8200", "#FFFFFF"),
    7: ("Miami Hurricanes", "Miami", "11-2", "#005030", "#F47321"),
    8: ("BYU Cougars", "BYU", "10-2", "#002E5D", "#FFFFFF"),
    9: ("Indiana Hoosiers", "Indiana", "11-2", "#990000", "#FFFFFF"),
    10: ("Texas Tech Red Raiders", "Texas Tech", "11-2", "#CC0000", "#000000"),
    11: ("Iowa Hawkeyes", "Iowa", "10-2", "#000000", "#FFCD00"),
    12: ("Boise State Broncos", "Boise State", "11-2", "#0033A0", "#D64309"),
}
ABBR = {1: "UGA", 2: "UTAH", 3: "ND", 4: "WAKE", 5: "TEX", 6: "TENN", 7: "MIA", 8: "BYU", 9: "IU", 10: "TTU", 11: "IOWA", 12: "BSU"}

# each game: id, round, label, when (ET), TV, and its two sides: a seed number, or the id of the game whose winner plays here
GAMES = [
    ("r1a", 1, "First round · at BYU", "Fri, Dec 18", "", 8, 9),
    ("r1b", 1, "First round · at Texas", "Sat, Dec 19 · 3:30 PM", "TNT / truTV / HBO Max", 5, 12),
    ("r1c", 1, "First round · at Tennessee", "Sat, Dec 19 · 12 PM", "ABC / ESPN", 6, 11),
    ("r1d", 1, "First round · at Miami", "Sat, Dec 19 · 7:30 PM", "TNT / truTV / HBO Max", 7, 10),
    ("qf1", 2, "Peach Bowl", "Fri, Jan 1 · 4 PM", "ABC / ESPN", 1, "r1a"),
    ("qf4", 2, "Rose Bowl", "Fri, Jan 1 · 8 PM", "ESPN", 4, "r1b"),
    ("qf3", 2, "Cotton Bowl", "Fri, Jan 1 · 12 PM", "TNT / truTV / HBO Max", 3, "r1c"),
    ("qf2", 2, "Fiesta Bowl", "Wed, Dec 30 · 7:30 PM", "TNT / truTV / HBO Max", 2, "r1d"),
    ("sf1", 3, "Semifinal · Orange or Sugar Bowl", "Jan 14 or 15 · 7:30 PM", "", "qf1", "qf4"),
    ("sf2", 3, "Semifinal · Orange or Sugar Bowl", "Jan 14 or 15 · 7:30 PM", "", "qf2", "qf3"),
    ("ncg", 4, "National Championship · Allegiant Stadium, Las Vegas", "Mon, Jan 25 · 7:30 PM", "ABC", "sf1", "sf2"),
]
ROUNDS = {1: "First round", 2: "Quarterfinals", 3: "Semifinals", 4: "Championship"}


def get(name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, os.path.basename(FILES[name]))
    try:
        urllib.request.urlretrieve(BASE + FILES[name], path)
    except Exception as e:  # keep the last copy if GitHub hiccups
        print("download failed:", name, e)
    return list(csv.DictReader(open(path, encoding="utf-8"))) if os.path.exists(path) else []


ESPN_SB = "https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?seasontype=3&groups=80&limit=100&dates=20261217-20270126"
ESPN_SUM = "https://site.api.espn.com/apis/site/v2/sports/football/college-football/summary?event={}"


def espn(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 bigheadgm.com"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def espn_live(names):
    try:
        return _espn_live(names)
    except Exception as e:  # never let ESPN's format stop the page: fall back to the files
        print("ESPN live failed, using the sportsdataverse files:", str(e)[:120])
        return None


def _espn_live(names):
    """Live scores and box scores straight from ESPN (works on GitHub; the sandbox can't reach it).
    Returns schedule-style rows plus team/player rows in the same shape as the sportsdataverse files, or None."""
    board = espn(ESPN_SB)
    sched, tbox, pbox = [], [], []
    for ev in board.get("events") or []:
        comp = ev["competitions"][0]
        t = {c["homeAway"]: c for c in comp["competitors"]}
        home, away = t["home"]["team"]["displayName"], t["away"]["team"]["displayName"]
        if home not in names or away not in names:
            continue
        st = ev["status"]["type"]
        status = {"post": "STATUS_FINAL", "in": "STATUS_IN_PROGRESS"}.get(st.get("state"), "STATUS_SCHEDULED")
        sched.append({"game_id": ev["id"], "season_type": "3", "game_date": ev["date"], "home_team": home, "away_team": away,
                      "home_score": t["home"].get("score", "0"), "away_score": t["away"].get("score", "0"), "status": status,
                      "detail": st.get("shortDetail", "")})
        if status == "STATUS_SCHEDULED":
            continue
        try:
            sm = espn(ESPN_SUM.format(ev["id"]))
        except Exception as e:
            print("summary failed", ev["id"], str(e)[:80])
            continue
        for side in (sm.get("boxscore") or {}).get("teams") or []:
            row = {"game_id": ev["id"], "team_id": side["team"]["id"], "team_name": side["team"]["displayName"]}
            row.update({x["name"]: x.get("displayValue", "") for x in side.get("statistics") or []})
            tbox.append(row)
        for side in (sm.get("boxscore") or {}).get("players") or []:
            for cat in side.get("statistics") or []:
                for a in cat.get("athletes") or []:
                    row = {"game_id": ev["id"], "team_id": side["team"]["id"], "category": cat["name"], "athlete_name": a["athlete"]["displayName"]}
                    row.update(dict(zip(cat.get("keys") or [], a.get("stats") or [])))
                    pbox.append(row)
    return (sched, tbox, pbox) if sched else None


def num(v):
    try:
        return float(str(v).replace(",", ""))
    except ValueError:
        return 0.0


def key(name):
    return re.sub(r"[^a-z]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", "", (name or "").lower()))


def tbd_label(src, winner):
    """'Texas / Boise State' for a first-round game, 'Peach Bowl winner' for later ones"""
    if isinstance(src, int):
        return "TBD"
    g = next(x for x in GAMES if x[0] == src)
    if g[1] == 1:
        return f"{SEEDS[g[5]][1]} / {SEEDS[g[6]][1]}"
    names = [winner.get(x) if not isinstance(x, int) else x for x in g[5:7]]
    if all(names):
        return " / ".join(SEEDS[n][1] for n in names)
    return g[2].split(" · ")[0] + " winner"


def build():
    name_seed = {v[0]: s for s, v in SEEDS.items()}
    live = espn_live(set(name_seed))
    sched, tbox, pbox = live if live else (get("sched"), get("team"), get("player"))
    post = [r for r in sched if r["season_type"] in ("3", "post") and r["game_date"] >= "2026-12-17"
            and r["home_team"] in name_seed and r["away_team"] in name_seed]
    board = {}
    try:
        for p in json.load(open(os.path.join(DOCS, "data", "players.json"), encoding="utf-8")):
            board[key(p["name"])] = p
    except FileNotFoundError:
        pass
    from build_pages import slug
    out, winner = [], {}
    for gid, rnd, label, when, tv, a, b in GAMES:
        sides = []
        for s in (a, b):
            seed = s if isinstance(s, int) else winner.get(s)
            sides.append(seed)
        g = {"id": gid, "round": rnd, "label": label, "when": when, "tv": tv, "teams": [], "status": "Scheduled", "espn": None}
        row = None
        if all(sides):
            names = {SEEDS[sides[0]][0], SEEDS[sides[1]][0]}
            row = next((r for r in post if {r["home_team"], r["away_team"]} == names), None)
        for s, src in zip(sides, (a, b)):
            if s:
                t = SEEDS[s]
                g["teams"].append({"seed": s, "name": t[1], "abbr": ABBR[s], "record": t[2], "c1": t[3], "c2": t[4], "score": None})
            else:
                g["teams"].append({"tbd": tbd_label(src, winner)})
        if row:
            g["espn"] = row["game_id"]
            st = row["status"]
            g["status"] = "Final" if st == "STATUS_FINAL" else ("Live" if st in ("STATUS_IN_PROGRESS", "STATUS_HALFTIME", "STATUS_END_PERIOD") else "Scheduled")
            g["detail"] = row.get("detail", "")
            for t in g["teams"]:
                side = "home" if SEEDS[t["seed"]][0] == row["home_team"] else "away"
                if g["status"] != "Scheduled":
                    t["score"] = int(num(row[f"{side}_score"]))
                t["side"] = side
            if g["status"] == "Final":
                w = max(g["teams"], key=lambda t: t["score"])
                w["won"] = True
                winner[gid] = w["seed"]
            # team stats
            stats = {r["team_name"]: r for r in tbox if r["game_id"] == row["game_id"]}
            for t in g["teams"]:
                r = stats.get(SEEDS[t["seed"]][0])
                if r:
                    t["stats"] = {k: (r.get(k) or "").strip() for k in ("totalYards", "netPassingYards", "rushingYards", "firstDowns", "thirdDownEff",
                                                                     "fourthDownEff", "turnovers", "totalPenaltiesYards", "possessionTime", "completionAttempts", "rushingAttempts")}
                    t["team_id"] = r["team_id"]
            # player stats
            ps = [r for r in pbox if r["game_id"] == row["game_id"]]
            for t in g["teams"]:
                tid = t.get("team_id")
                mine = [r for r in ps if r["team_id"] == tid] if tid else []

                def tag(nm):
                    p = board.get(key(nm))
                    return {"rank": p["rank"], "pos": p["position"], "slug": slug(p["name"])} if p else None
                lead = {"pass": [], "rush": [], "rec": [], "def": []}
                for r in sorted((r for r in mine if r["category"] == "passing"), key=lambda r: -num(r["passingYards"]))[:2]:
                    lead["pass"].append({"n": r["athlete_name"], "line": f'{r["completions/passingAttempts"]}, {int(num(r["passingYards"]))} yds, {int(num(r["passingTouchdowns"]))} TD, {int(num(r["interceptions"]))} INT', "p": tag(r["athlete_name"])})
                for r in sorted((r for r in mine if r["category"] == "rushing"), key=lambda r: -num(r["rushingYards"]))[:3]:
                    lead["rush"].append({"n": r["athlete_name"], "line": f'{int(num(r["rushingAttempts"]))} car, {int(num(r["rushingYards"]))} yds, {int(num(r["rushingTouchdowns"]))} TD', "p": tag(r["athlete_name"])})
                for r in sorted((r for r in mine if r["category"] == "receiving"), key=lambda r: -num(r["receivingYards"]))[:3]:
                    lead["rec"].append({"n": r["athlete_name"], "line": f'{int(num(r["receptions"]))} rec, {int(num(r["receivingYards"]))} yds, {int(num(r["receivingTouchdowns"]))} TD', "p": tag(r["athlete_name"])})
                ints = {r["athlete_name"]: int(num(r["interceptions"])) for r in mine if r["category"] == "interceptions"}
                for r in sorted((r for r in mine if r["category"] == "defensive"), key=lambda r: (-num(r["sacks"]) * 3 - num(r["tacklesForLoss"]) - num(r["totalTackles"]) / 3 - ints.get(r["athlete_name"], 0) * 3))[:3]:
                    bits = [f'{int(num(r["totalTackles"]))} tkl']
                    if num(r["tacklesForLoss"]):
                        bits.append(f'{r["tacklesForLoss"]} TFL')
                    if num(r["sacks"]):
                        bits.append(f'{r["sacks"]} sacks')
                    if ints.get(r["athlete_name"]):
                        bits.append(f'{ints[r["athlete_name"]]} INT')
                    lead["def"].append({"n": r["athlete_name"], "line": ", ".join(bits), "p": tag(r["athlete_name"])})
                t["leaders"] = lead
                t["prospects"] = sorted({(v["rank"], r["athlete_name"], v["pos"], v["slug"]) for r in mine for v in [tag(r["athlete_name"])] if v})
        if g["status"] == "Live" and not live:
            # the GitHub files only catch a game partway through: show it as in progress, not a stale score
            g["detail"] = "In progress"
            for t in g["teams"]:
                for k in ("score", "stats", "leaders", "prospects"):
                    t.pop(k, None)
        out.append(g)
    champ = winner.get("ncg")
    data = {"games": out, "champion": SEEDS[champ][1] if champ else None, "updated": max((r["game_date"] for r in post), default="")}
    os.makedirs(os.path.join(DOCS, "data"), exist_ok=True)
    with open(os.path.join(DOCS, "data", "cfp.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    return data


def esc(s):
    return html.escape(str(s), quote=True)


def team_row(t):
    if "tbd" in t:
        return f'<div class="cf-t cf-tbd"><span class="cf-dot"></span><span class="cf-nm">{esc(t["tbd"])}</span><b></b></div>'
    sc = "" if t.get("score") is None else t["score"]
    return (f'<div class="cf-t{" cf-won" if t.get("won") else ""}"><span class="cf-dot" style="background:{t["c1"]};box-shadow:inset 0 0 0 2px {t["c2"]}">{esc(t["abbr"])}</span>'
            f'<span class="cf-nm"><i>{t["seed"]}</i> {esc(t["name"])}</span><b>{sc}</b></div>')


def card(g):
    st = g["status"]
    top = {"Final": "Final", "Live": f'<span class="cf-live">● {esc(g.get("detail") or "Live")}</span>'}.get(st, esc(g["when"]))
    sub = esc(g["label"].replace("First round · ", ""))
    inner = (f'<div class="cf-meta"><span>{sub}</span><span>{top}</span></div>' + "".join(team_row(t) for t in g["teams"])
             + (f'<div class="cf-tv">{esc(g["tv"])}</div>' if st == "Scheduled" and g["tv"] else ""))
    if st != "Scheduled":
        if "stats" not in g["teams"][0]:
            return f'<div class="cf-g">{inner}</div>'
        return f'<a class="cf-g" href="#g-{g["id"]}" onclick="var d=document.getElementById(\'g-{g["id"]}\');if(d)d.open=true">{inner}<span class="cf-more">Box score ›</span></a>'
    return f'<div class="cf-g">{inner}</div>'


def plist(rows):
    if not rows:
        return '<li class="cf-none">–</li>'
    out = ""
    for r in rows:
        p = r["p"]
        nm = (f'<a href="players/{p["slug"]}.html">{esc(r["n"])}</a> <span class="cf-pr">#{p["rank"]} {esc(p["pos"])}</span>' if p else esc(r["n"]))
        out += f'<li><span>{nm}</span><small>{esc(r["line"])}</small></li>'
    return out


def detail(g):
    a, b = g["teams"]
    if "stats" not in a or "stats" not in b:
        return ""
    rows = [("Total yards", "totalYards"), ("Passing", "netPassingYards"), ("Comp/Att", "completionAttempts"), ("Rushing", "rushingYards"),
            ("Carries", "rushingAttempts"), ("First downs", "firstDowns"), ("3rd down", "thirdDownEff"), ("4th down", "fourthDownEff"),
            ("Turnovers", "turnovers"), ("Penalties", "totalPenaltiesYards"), ("Time of possession", "possessionTime")]
    stat = "".join(f'<tr><td>{esc(a["stats"].get(k, ""))}</td><th>{lab}</th><td>{esc(b["stats"].get(k, ""))}</td></tr>' for lab, k in rows)
    lead = ""
    for t in (a, b):
        L = t["leaders"]
        lead += (f'<div class="cf-lead"><h4><span class="cf-dot" style="background:{t["c1"]};box-shadow:inset 0 0 0 2px {t["c2"]}">{esc(t["abbr"])}</span>{esc(t["name"])}</h4>'
                 f'<h5>Passing</h5><ul>{plist(L["pass"])}</ul><h5>Rushing</h5><ul>{plist(L["rush"])}</ul>'
                 f'<h5>Receiving</h5><ul>{plist(L["rec"])}</ul><h5>Defense</h5><ul>{plist(L["def"])}</ul></div>')
    pros = [p for t in (a, b) for p in t.get("prospects", [])]
    pros_html = ""
    if pros:
        pros_html = ('<p class="cf-pros"><b>2027 draft prospects in this game:</b> '
                     + ", ".join(f'<a href="players/{s}.html">{esc(n)}</a> (#{r} {esc(pos)})' for r, n, pos, s in sorted(pros)) + "</p>")
    st = "Final" if g["status"] == "Final" else "Live"
    head = f'{esc(a["name"])} {a.get("score", "")}, {esc(b["name"])} {b.get("score", "")}'
    return (f'<details class="cf-box" id="g-{g["id"]}"{{open}}><summary><p class="cf-eye">{esc(g["label"])} · {st}</p><h3>{head}</h3></summary>'
            f'<table class="cf-ts"><thead><tr><th>{esc(a["abbr"])}</th><th>Team stats</th><th>{esc(b["abbr"])}</th></tr></thead><tbody>{stat}</tbody></table>'
            f'<div class="cf-leads">{lead}</div>{pros_html}</details>')


def page_html(data):
    from build_pages import page
    cols = ""
    for rnd in (1, 2, 3, 4):
        gs = [g for g in data["games"] if g["round"] == rnd]
        champ = (f'<div class="cf-champ">🏆 {esc(data["champion"])}</div>' if rnd == 4 and data["champion"] else "")
        cols += f'<div class="cf-col cf-r{rnd}"><h2>{ROUNDS[rnd]}</h2><div class="cf-stack">{"".join(card(g) for g in gs)}{champ}</div></div>'
    byes = '<p class="cf-byes">Byes: 1 Georgia, 2 Utah, 3 Notre Dame, 4 Wake Forest. First-round winners play them in the quarterfinals.</p>'
    shown = [detail(g) for g in sorted(data["games"], key=lambda g: (g["status"] != "Live", -g["round"], g["id"])) if g["status"] != "Scheduled"]
    details = "".join(d.replace("{open}", " open" if i == 0 else "") for i, d in enumerate(x for x in shown if x))
    body = f"""
    <div class="cf">
      <p class="eyebrow">COLLEGE FOOTBALL PLAYOFF · 2026-27</p>
      <h1 class="in-title">College Football Playoff bracket</h1>
      <p class="in-sub">All 12 teams, every score, and the team and player stats from each game. 2027 NFL draft prospects are marked with their spot on our big board. Scores update through game days.</p>
      {byes}
      <div class="cf-bracket" tabindex="0" aria-label="Playoff bracket, scroll sideways on phones">{cols}</div>
      <h2 class="home-h2">Box scores</h2>
      {details or '<p class="in-note">Box scores show up here once games start.</p>'}
      <p class="in-note">Stats from ESPN box scores. Semifinal bowls (Orange Bowl Jan 14, Sugar Bowl Jan 15) are set after the quarterfinals. The championship is Jan 25 in Las Vegas.</p>
      <p class="pg-more"><a href="players/">2027 big board →</a> · <a href="./">2027 mock draft →</a></p>
    </div>"""
    desc = "2026-27 College Football Playoff bracket with every score plus team and player stats from each game, and the 2027 NFL draft prospects in them."
    return page("cfp.html", "College Football Playoff Bracket 2026-27 · Scores and Stats · Big Head GM", desc, body,
                crumbs=[("Scores & News", "scores.html"), ("College Football Playoff", "cfp.html")], nav="cfp.html")


def main():
    data = build()
    from build_pages import write
    write("cfp.html", page_html(data))
    played = [g for g in data["games"] if g["status"] != "Scheduled"]
    print(f"cfp.html: {len(played)} games with scores", ", ".join(f'{g["teams"][0].get("name")} {g["teams"][0].get("score")}-{g["teams"][1].get("score")} {g["teams"][1].get("name")} ({g["status"]})' for g in played))


if __name__ == "__main__":
    main()
