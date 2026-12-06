"""Game-day alerts and live final scores, from ESPN's public scoreboard.

Runs in GitHub Actions every 15 minutes while games are on (.github/workflows/game-day.yml):
  * someone hits 30 PPR -> alert to everyone with alerts on (topic "all"), once per player per game
  * a game goes final    -> alert to fans with a player from either team on My Team (topics "t-<team>"),
                            and the final score is written into fantasy_schedule.csv for the scores page
State (what's been sent) lives in live_state.json so nothing is sent twice.

    python3 live_alerts.py              # check, send, update
    python3 live_alerts.py --dry-run    # print what it would send, change nothing
The very first run only records what's already happened (no flood of old alerts).
"""
import csv
import datetime
import io
import json
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from send_push import sender, slug  # noqa: E402

SCOREBOARD = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard"
SUMMARY = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event={}"
STATE = os.path.join(HERE, "live_state.json")
ODDS = os.path.join(HERE, "..", "docs", "odds.json")      # betting lines for the Scores page (read in the browser)
ODDS_EVERY = 2 * 3600      # lines move all day: write them at most every 2 hours unless a game is new or kicks off
SCHEDULE = os.path.join(HERE, "fantasy_schedule.csv")
BIG = 30.0                 # PPR points that make a big game
FRESH_HOURS = 8            # don't alert finals from games that ended long ago
TEAM = {"WSH": "WAS", "JAC": "JAX", "LA": "LAR"}
NAME = {"ARI": "Cardinals", "ATL": "Falcons", "BAL": "Ravens", "BUF": "Bills", "CAR": "Panthers", "CHI": "Bears",
        "CIN": "Bengals", "CLE": "Browns", "DAL": "Cowboys", "DEN": "Broncos", "DET": "Lions", "GB": "Packers",
        "HOU": "Texans", "IND": "Colts", "JAX": "Jaguars", "KC": "Chiefs", "LV": "Raiders", "LAC": "Chargers",
        "LAR": "Rams", "MIA": "Dolphins", "MIN": "Vikings", "NE": "Patriots", "NO": "Saints", "NYG": "Giants",
        "NYJ": "Jets", "PHI": "Eagles", "PIT": "Steelers", "SF": "49ers", "SEA": "Seahawks", "TB": "Buccaneers",
        "TEN": "Titans", "WAS": "Commanders"}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (BigHeadGM game-day alerts)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def num(x):
    try:
        return float(str(x).replace(",", ""))
    except ValueError:
        return 0.0


def player_points(summary):
    """{(name, team): {"pts": PPR, "line": "..."}} from an ESPN box score."""
    out = {}
    for side in (summary.get("boxscore") or {}).get("players") or []:
        team = TEAM.get(side["team"]["abbreviation"], side["team"]["abbreviation"])
        for cat in side.get("statistics") or []:
            keys = cat.get("keys") or []
            for a in cat.get("athletes") or []:
                name = a["athlete"]["displayName"]
                v = dict(zip(keys, a.get("stats") or []))
                p = out.setdefault((name, team), {"pass_yds": 0, "pass_td": 0, "int": 0, "rush_yds": 0, "rush_td": 0,
                                                  "car": 0, "rec": 0, "rec_yds": 0, "rec_td": 0, "fum": 0})
                if cat["name"] == "passing":
                    p["pass_yds"] = num(v.get("passingYards")); p["pass_td"] = num(v.get("passingTouchdowns")); p["int"] = num(v.get("interceptions"))
                elif cat["name"] == "rushing":
                    p["car"] = num(v.get("rushingAttempts")); p["rush_yds"] = num(v.get("rushingYards")); p["rush_td"] = num(v.get("rushingTouchdowns"))
                elif cat["name"] == "receiving":
                    p["rec"] = num(v.get("receptions")); p["rec_yds"] = num(v.get("receivingYards")); p["rec_td"] = num(v.get("receivingTouchdowns"))
    res = {}
    for k, p in out.items():
        pts = (p["rec"] + 0.1 * (p["rush_yds"] + p["rec_yds"]) + 6 * (p["rush_td"] + p["rec_td"])
               + 0.04 * p["pass_yds"] + 4 * p["pass_td"] - 2 * p["int"])
        bits = []
        if p["pass_yds"]:
            bits.append(f"{int(p['pass_yds'])} pass yds, {int(p['pass_td'])} TD" + (f", {int(p['int'])} INT" if p["int"] else ""))
        if p["rush_yds"] or p["rush_td"]:
            bits.append(f"{int(p['rush_yds'])} rush yds" + (f", {int(p['rush_td'])} TD" if p["rush_td"] else ""))
        if p["rec"]:
            bits.append(f"{int(p['rec'])} catches, {int(p['rec_yds'])} yds" + (f", {int(p['rec_td'])} TD" if p["rec_td"] else ""))
        res[k] = {"pts": round(pts, 1), "line": " · ".join(bits)}
    return res


# ---------- box scores for the scores page, before nflverse posts the official stats ----------
LIVE = os.path.join(HERE, "fantasy_live.csv")
WEEKLY = os.path.join(HERE, "fantasy_weekly.csv")
FIELDS = ["name", "pos", "team", "opp", "week", "cmp", "att", "pass_yds", "pass_td", "int", "car", "rush_yds", "rush_td",
          "tgt", "rec", "rec_yds", "rec_td", "tgt_share"]


def box_rows(summary, week, away, home):
    """ESPN box score -> rows shaped like fantasy_live.csv (QB/RB/WR/TE only)."""
    pos_of = {}
    try:
        for r in csv.DictReader(open(WEEKLY, encoding="utf-8")):
            pos_of[r["name"]] = r["pos"]
    except OSError:
        pass
    out = {}
    for side in (summary.get("boxscore") or {}).get("players") or []:
        team = TEAM.get(side["team"]["abbreviation"], side["team"]["abbreviation"])
        opp = home if team == away else away
        for cat in side.get("statistics") or []:
            keys = cat.get("keys") or []
            for a in cat.get("athletes") or []:
                name = a["athlete"]["displayName"]
                v = dict(zip(keys, a.get("stats") or []))
                p = out.setdefault((name, team), {"name": name, "team": team, "opp": opp, "week": week, "cmp": 0, "att": 0, "pass_yds": 0, "pass_td": 0,
                                                  "int": 0, "car": 0, "rush_yds": 0, "rush_td": 0, "tgt": 0, "rec": 0, "rec_yds": 0, "rec_td": 0,
                                                  "espn_pos": (a["athlete"].get("position") or {}).get("abbreviation", ""), "cats": set()})
                p["cats"].add(cat["name"])
                if cat["name"] == "passing":
                    ca = str(v.get("completions/passingAttempts", "0/0")).split("/")
                    p["cmp"], p["att"] = int(num(ca[0])), int(num(ca[-1]))
                    p["pass_yds"] = int(num(v.get("passingYards"))); p["pass_td"] = int(num(v.get("passingTouchdowns"))); p["int"] = int(num(v.get("interceptions")))
                elif cat["name"] == "rushing":
                    p["car"] = int(num(v.get("rushingAttempts"))); p["rush_yds"] = int(num(v.get("rushingYards"))); p["rush_td"] = int(num(v.get("rushingTouchdowns")))
                elif cat["name"] == "receiving":
                    p["rec"] = int(num(v.get("receptions"))); p["rec_yds"] = int(num(v.get("receivingYards"))); p["rec_td"] = int(num(v.get("receivingTouchdowns")))
                    p["tgt"] = int(num(v.get("receivingTargets", v.get("receptions"))))
    rows, tgt_tot = [], {}
    for p in out.values():
        pos = pos_of.get(p["name"]) or p["espn_pos"]
        if pos not in ("QB", "RB", "WR", "TE"):
            pos = "QB" if "passing" in p["cats"] and p["att"] >= 5 else "RB" if p["car"] > p["rec"] else "WR" if p["rec"] else ""
        if pos not in ("QB", "RB", "WR", "TE"):
            continue
        p["pos"] = pos
        tgt_tot[p["team"]] = tgt_tot.get(p["team"], 0) + p["tgt"]
        rows.append(p)
    for p in rows:
        p["tgt_share"] = round(p["tgt"] / tgt_tot[p["team"]], 4) if tgt_tot.get(p["team"]) else 0
    return [{k: p[k] for k in FIELDS} for p in rows]


def fill_live(state, boxes):
    """Put ESPN box scores into fantasy_live.csv for games nflverse hasn't posted yet. Returns True if the file changed."""
    import hashlib
    try:
        text = open(LIVE, encoding="utf-8").read()
    except OSError:
        text = ",".join(FIELDS) + "\n"
    h = hashlib.md5(text.encode()).hexdigest()
    mine = state.get("espn_live", {}) if state.get("live_hash") == h else {}     # file rewritten by nflverse -> nothing is ours
    rows = list(csv.DictReader(io.StringIO(text)))
    official = {(r["week"], r["team"]) for r in rows if f'{r["week"]}:{r["team"]}' not in mine}
    changed = False
    for week, away, home, summary in boxes:
        if (str(week), away) in official or (str(week), home) in official:
            continue                                                             # nflverse has this game
        new = box_rows(summary, str(week), away, home)
        if not new:
            continue
        rows = [r for r in rows if not (r["week"] == str(week) and r["team"] in (away, home))] + new
        mine[f"{week}:{away}"] = mine[f"{week}:{home}"] = 1
        changed = True
    if changed:
        rows.sort(key=lambda r: (int(r["week"]), r["name"]))
        buf = io.StringIO(); w = csv.DictWriter(buf, fieldnames=FIELDS, lineterminator="\n", extrasaction="ignore"); w.writeheader(); w.writerows(rows)
        text2 = buf.getvalue()
        changed = text2 != text
        open(LIVE, "w", encoding="utf-8", newline="").write(text2)
        h = hashlib.md5(text2.encode()).hexdigest()
    state["espn_live"], state["live_hash"] = mine, h
    return changed


def week_of(away, home, day):
    try:
        for r in csv.DictReader(open(SCHEDULE, encoding="utf-8")):
            if r["away"] == away and r["home"] == home and abs((datetime.date.fromisoformat(r["day"]) - day).days) <= 1:
                return r["week"]
    except OSError:
        pass
    return None


def load_state():
    try:
        with open(STATE) as f:
            return json.load(f), False
    except (OSError, ValueError):
        return {"finals": [], "big": []}, True


def write_final(away, home, day, sa, sh):
    """Put an ESPN final into fantasy_schedule.csv if it isn't there yet. Returns True if it changed."""
    with open(SCHEDULE, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
        fields = list(rows[0].keys()) if rows else []
    changed = False
    for r in rows:
        if r["away"] == away and r["home"] == home and abs((datetime.date.fromisoformat(r["day"]) - day).days) <= 1 and r["away_score"] == "":
            r["away_score"], r["home_score"] = str(sa), str(sh)
            changed = True
    if changed:
        with open(SCHEDULE, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=fields)
            w.writeheader(); w.writerows(rows)
    return changed


def _f(x):
    try:
        return float(str(x).replace("o", "").replace("u", "").replace("+", "")) if x not in (None, "", "OFF") else None
    except ValueError:
        return None


def _close(o, side, key):
    """ESPN's newer odds layout: o[key][side]["close" or "open"]["odds" or "line"]"""
    d = ((o.get(key) or {}).get(side) or {})
    for when in ("close", "current", "open"):
        v = (d.get(when) or {})
        for k in ("odds", "line"):
            if v.get(k) not in (None, ""):
                return v[k]
    return None


def game_line(comp, away, home):
    """{fav, spread, total, ml:{away, home}, book} from an ESPN scoreboard competition, or None."""
    o = (comp.get("odds") or [None])[0]
    if not o:
        return None
    ao, ho = o.get("awayTeamOdds") or {}, o.get("homeTeamOdds") or {}
    spread = _f(o.get("spread"))                                   # home team's spread: negative = home favored
    if spread is None:
        spread = _f(_close(o, "home", "pointSpread"))
    total = _f(o.get("overUnder")) or _f(_close(o, "over", "total"))
    ml_a = _f(ao.get("moneyLine")) if ao.get("moneyLine") is not None else _f(_close(o, "away", "moneyline"))
    ml_h = _f(ho.get("moneyLine")) if ho.get("moneyLine") is not None else _f(_close(o, "home", "moneyline"))
    if spread is None and total is None and ml_a is None:
        return None
    fav = None
    if spread:
        fav = home if spread < 0 else away
    elif ao.get("favorite") or ho.get("favorite"):
        fav = away if ao.get("favorite") else home
    return {"fav": fav, "spread": abs(spread) if spread is not None else None, "total": total,
            "ml": {"away": int(ml_a) if ml_a is not None else None, "home": int(ml_h) if ml_h is not None else None},
            "book": ((o.get("provider") or {}).get("name") or "").strip()}


def write_odds(lines, state, now, dry):
    """Track the newest pre-kickoff line for every game this week (in live_state.json); write docs/odds.json
    when a game is new, a game kicks off (its line is locked), or it's been 2 hours and lines moved."""
    games = json.loads(json.dumps(state.get("odds_g") or {}))
    urgent = False
    for key, (state_, line) in lines.items():
        if state_ == "pre":
            urgent = urgent or key not in games
            games[key] = dict(line, locked=False)
        elif key in games and not games[key].get("locked"):
            games[key]["locked"] = True                              # kicked off: the last line we saw is the closing line
            urgent = True
    games = {k: v for k, v in sorted(games.items()) if k in lines}  # only this week's games
    state["odds_g"] = games
    if not games:
        return False
    try:
        old = json.load(open(ODDS, encoding="utf-8")).get("games")
    except (OSError, ValueError):
        old = None
    due = (now.timestamp() - state.get("odds_at", 0)) >= ODDS_EVERY
    if old == games or not (urgent or due or old is None):
        return False
    if dry:
        print(f"Would write odds for {len(games)} game(s)")
        return False
    with open(ODDS, "w", encoding="utf-8") as f:
        json.dump({"updated": now.strftime("%Y-%m-%dT%H:%MZ"), "games": games}, f, separators=(",", ":"))
    state["odds_at"] = now.timestamp()
    print(f"  odds written for {len(games)} game(s)")
    return True

def main():
    dry = "--dry-run" in sys.argv
    state, first = load_state()
    board = get(SCOREBOARD)
    now = datetime.datetime.now(datetime.timezone.utc)
    msgs, sched_changed, boxes, lines = [], False, [], {}
    for ev in board.get("events") or []:
        st = ev["status"]["type"]
        state_ = st.get("state")                    # pre / in / post
        comp = ev["competitions"][0]
        teams = {c["homeAway"]: c for c in comp["competitors"]}
        away = TEAM.get(teams["away"]["team"]["abbreviation"], teams["away"]["team"]["abbreviation"])
        home = TEAM.get(teams["home"]["team"]["abbreviation"], teams["home"]["team"]["abbreviation"])
        sa, sh = int(num(teams["away"].get("score", 0))), int(num(teams["home"].get("score", 0)))
        kick = datetime.datetime.fromisoformat(ev["date"].replace("Z", "+00:00"))
        print(f"{ev['id']} {away} {sa} @ {home} {sh} · {state_} · {st.get('shortDetail', '')}")
        try:
            ln = game_line(comp, away, home)
            if ln:
                lines[f"{away}@{home}"] = (state_, ln)
        except Exception as e:                       # odds are a bonus: never let them stop scores or alerts
            print("  odds failed:", e)
        if state_ == "pre":
            continue
        try:
            summ = get(SUMMARY.format(ev["id"]))
            pts = player_points(summ)
            wk = week_of(away, home, kick.date())
            if wk:
                boxes.append((wk, away, home, summ))
        except Exception as e:                       # a box score that won't load: try again next run
            print("  box score failed:", e)
            pts = {}
        when = "final" if state_ == "post" else st.get("shortDetail", "")
        for (name, team), r in sorted(pts.items(), key=lambda kv: -kv[1]["pts"]):
            if r["pts"] < BIG:
                break
            key = f"{ev['id']}:{name}"
            print(f"  big game: {name} {r['pts']} PPR ({r['line']})")
            if key in state["big"]:
                continue
            state["big"].append(key)
            opp = home if team == away else away
            msgs.append({"topic": "all", "title": f"🔥 {name}: {r['pts']:g} PPR",
                         "body": f"{r['line']} · {'vs' if team == home else '@'} {NAME.get(opp, opp)}, {when}",
                         "url": f"fantasy/{slug(name)}.html"})
        if state_ == "post":
            if write_final(away, home, kick.date(), sa, sh):
                sched_changed = True
                print("  final score written to the schedule")
            if ev["id"] in state["finals"]:
                continue
            state["finals"].append(ev["id"])
            if (now - kick).total_seconds() > (3.5 + FRESH_HOURS) * 3600:
                continue                              # ended long ago: no alert, just remember it
            top = sorted(pts.items(), key=lambda kv: -kv[1]["pts"])[:2]
            win, lose = ((away, sa), (home, sh)) if sa > sh else ((home, sh), (away, sa))
            star = " · ".join(f"{n} {r['pts']:g} pts" for (n, _), r in top)
            msgs.append({"condition": f"'t-{away}' in topics || 't-{home}' in topics", "topic": f"t-{away}/t-{home}",
                         "title": f"Final: {NAME.get(win[0], win[0])} {win[1]}, {NAME.get(lose[0], lose[0])} {lose[1]}",
                         "body": (f"Top fantasy: {star}" if star else "Tap for the box score and fantasy points."),
                         "url": "scores.html"})
    state["big"] = state["big"][-400:]
    state["finals"] = state["finals"][-200:]
    if first:
        print(f"First run: recorded {len(state['finals'])} finals and {len(state['big'])} big games without alerting.")
        msgs = []
    try:
        write_odds(lines, state, now, dry)
    except Exception as e:
        print("  odds write failed:", e)
    if dry:
        print(f"Would fill box scores for {len(boxes)} game(s) nflverse may not have yet.")
        for m in msgs:
            print("WOULD SEND", m["topic"], "·", m["title"], "·", m["body"])
        return
    send = sender() if msgs else None
    for m in msgs:
        if send:
            send(m)
        else:
            print("NOT SENT (no FIREBASE_SERVICE_ACCOUNT):", m["title"], "·", m["body"])
    try:
        if fill_live(state, boxes):
            sched_changed = True
            print("  box scores written to fantasy_live.csv")
    except Exception as e:                          # never let this stop alerts or scores
        print("  box score fill failed:", e)
    with open(STATE, "w") as f:
        json.dump(state, f)
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write(f"schedule_changed={'true' if sched_changed else 'false'}\n")


if __name__ == "__main__":
    main()
