"""Best bets and parlays for the Bets page (docs/bets.json, read in the browser by docs/bets.js).

  * Game bets: a simple team model (every final score this season, adjusted for opponent and home field) vs the
    real spread, total and moneyline in docs/odds.json (from ESPN, written by live_alerts.py).
  * Player bets: our weekly projections (season + recent form, matchup, injuries, QB changes; see fantasy.py)
    vs real player prop lines from SportsGameOdds, when the SGO_API_KEY secret is set. Without it we still
    list anytime-touchdown picks with the odds you'd need for them to be worth it.
  * Parlays: the best legs from different games, multiplied together (assumed independent).

Runs in the game-day job. Props are fetched at most every PROPS_EVERY hours to stay inside the free plan.
    python3 best_bets.py            # build docs/bets.json
    python3 best_bets.py --print    # also print the picks
"""
import csv
import datetime
import json
import math
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fantasy as F  # noqa: E402

DOCS = os.path.join(HERE, "..", "docs")
ODDS = os.path.join(DOCS, "odds.json")
OUT = os.path.join(DOCS, "bets.json")
PROPS = os.path.join(HERE, "props_cache.json")
SCHEDULE = os.path.join(HERE, "fantasy_schedule.csv")
SGO = "https://api.sportsgameodds.com/v2/events?leagueID=NFL&oddsAvailable=true&includeAltLines=false&limit=50"
PROPS_EVERY = 12            # hours between prop fetches (free plan: 2,500 games a month)
HFA = 1.8                   # home field, points
SD_MARGIN, SD_TOTAL = 15.0, 14.0     # wider than the real spread of results: our model is simple, so we stay humble
SHRINK = 3                  # games of "average team" mixed into every team's rating
TRUST = 0.4                 # how much we trust our model vs the betting market (the market is usually right)
STATS = {"passing_yards": "pass_yds", "rushing_yards": "rush_yds", "receiving_yards": "rec_yds", "receiving_receptions": "rec"}
WORD = {"pass_yds": "passing yards", "rush_yds": "rushing yards", "rec_yds": "receiving yards", "rec": "catches"}
TD_PRIOR = {"RB": 0.42, "WR": 0.32, "TE": 0.26, "QB": 0.12}
MIN_LINE = {"pass_yds": 180, "rush_yds": 30, "rec_yds": 30, "rec": 2.5}   # only players with a real role
NEAR = (0.75, 1.3)          # our projection / the line: further apart than this, the market knows something we don't


# ---------- odds math ----------
def phi(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def implied(am):
    am = float(am)
    return 100 / (am + 100) if am > 0 else -am / (-am + 100)


def decimal(am):
    am = float(am)
    return 1 + (am / 100 if am > 0 else 100 / -am)


def american(dec):
    if dec <= 1:
        return None
    return round((dec - 1) * 100) if dec >= 2 else round(-100 / (dec - 1))


def fair_line(p):
    """The odds a bet with chance p is worth: bet it only at these odds or better."""
    p = min(max(p, 0.01), 0.99)
    return american(1 / p)


def am(x):
    try:
        return int(round(float(str(x).replace("+", ""))))
    except (TypeError, ValueError):
        return None


# ---------- team model ----------
def finals():
    out = []
    for r in csv.DictReader(open(SCHEDULE, encoding="utf-8")):
        if r["away_score"] != "" and r["home_score"] != "":
            out.append((r["away"], r["home"], int(r["away_score"]), int(r["home_score"])))
    return out


def team_model():
    """Margin rating r (points better than average), offense o and defense d (points scored / allowed vs average)."""
    games = finals()
    teams = sorted({t for g in games for t in g[:2]})
    mu = sum(a + h for _, _, a, h in games) / (2 * len(games))
    r = {t: 0.0 for t in teams}
    o = {t: 0.0 for t in teams}
    d = {t: 0.0 for t in teams}
    for _ in range(60):
        nr, no, nd = {}, {}, {}
        for t in teams:
            sm = so = sd = 0.0
            n = 0
            for aw, hm, sa, sh in games:
                if t not in (aw, hm):
                    continue
                home = t == hm
                opp = aw if home else hm
                us, them = (sh, sa) if home else (sa, sh)
                hf = HFA if home else -HFA
                sm += (us - them) - hf + r[opp]
                so += (us - mu - hf / 2) - d[opp]          # what we scored vs average, against this defense
                sd += (them - mu + hf / 2) - o[opp]        # what we allowed vs average, against this offense
                n += 1
            nr[t], no[t], nd[t] = sm / (n + SHRINK), so / (n + SHRINK), sd / (n + SHRINK)
        r, o, d = nr, no, nd
    return {"mu": mu, "r": r, "o": o, "d": d}


def predict(M, away, home):
    margin = M["r"].get(home, 0) - M["r"].get(away, 0) + HFA                         # home minus away
    total = 2 * M["mu"] + M["o"].get(home, 0) + M["d"].get(away, 0) + M["o"].get(away, 0) + M["d"].get(home, 0)
    return margin, total


# ---------- player projections ----------
def player_week():
    """{name: {...}} this week's projected stats for every active skill player."""
    ros = F.rest_of_season()
    week = ros["from"]
    played = F.week_points(week)[1]
    weekly = F.read("fantasy_weekly.csv")
    by = {}
    for r in weekly:
        by.setdefault(F._key(r["name"]), []).append(r)
    last = max(int(r["week"]) for r in weekly)
    out = {}
    for p in ros["players"]:
        w, opp, m, a, q = p["sched"][0]
        if not opp or a == 0 or p["out"] or p["g"] < 3 or p["t"] in played:
            continue
        gs = by.get(F._key(p["n"]), [])
        if len(gs) < 3:
            continue
        rec = [x for x in gs if int(x["week"]) > last - 3]
        def avg(k):
            s = sum(F.f(x[k]) for x in gs) / len(gs)
            return 0.65 * s + 0.35 * sum(F.f(x[k]) for x in rec) / len(rec) if len(rec) >= 2 else s
        mm = m ** 0.7                              # the matchup factor is for fantasy points: damp it for yards
        stat = {k: avg(k) * mm * q for k in ("pass_yds", "rush_yds", "rec_yds", "rec")}
        tds = sum(F.f(x["rush_td"]) + F.f(x["rec_td"]) for x in gs)
        lam = 0.92 * (tds + 2 * TD_PRIOR[p["p"]]) / (len(gs) + 2) * mm * q
        out[p["n"]] = {"n": p["n"], "t": p["t"], "p": p["p"], "opp": opp, "a": a, "stat": stat,
                       "td": a * (1 - math.exp(-lam)), "inj": (p.get("inj") or {}).get("s")}
    return week, out


def stat_sd(k, proj):
    return {"pass_yds": max(50, 0.27 * proj), "rush_yds": max(18, 0.55 * proj), "rec_yds": max(18, 0.7 * proj), "rec": max(1.4, 1.15 * proj ** 0.5)}[k]


# ---------- props (SportsGameOdds) ----------
def fetch_props(key):
    """[{name, stat, line, over, under}] and [{name, yes}] from SGO, or None on failure."""
    props, tds, cursor, pages = [], [], None, 0
    while pages < 6:
        url = SGO + (f"&cursor={cursor}" if cursor else "")
        req = urllib.request.Request(url, headers={"x-api-key": key, "User-Agent": "BigHeadGM best bets"})
        with urllib.request.urlopen(req, timeout=40) as r:
            body = json.loads(r.read().decode("utf-8"))
        for ev in body.get("data") or []:
            players = ev.get("players") or {}
            def name(pid):
                pl = players.get(pid) or {}
                nm = pl.get("name") or " ".join(x for x in (pl.get("firstName"), pl.get("lastName")) if x)
                if nm:
                    return nm
                parts = pid.split("_")[:-2] if pid.endswith("_NFL") else pid.split("_")
                return " ".join(w.capitalize() for w in parts)
            odds = ev.get("odds") or {}
            for oid, o in odds.items():
                bits = oid.split("-")
                if len(bits) != 5 or bits[2] != "game":
                    continue
                stat, pid, _, bet, side = bits
                if o.get("started") or o.get("ended") or o.get("cancelled"):
                    continue
                if stat in STATS and bet == "ou" and side == "over":
                    opp = odds.get(o.get("opposingOddID") or oid[:-4] + "under") or {}
                    line = o.get("bookOverUnder") or o.get("fairOverUnder")
                    if line is None or am(o.get("bookOdds")) is None:
                        continue
                    props.append({"name": name(pid), "stat": STATS[stat], "line": float(line),
                                  "over": am(o.get("bookOdds")), "under": am(opp.get("bookOdds"))})
                if stat == "touchdowns" and bet == "yn" and side == "yes" and am(o.get("bookOdds")) is not None:
                    tds.append({"name": name(pid), "yes": am(o.get("bookOdds"))})
        cursor = body.get("nextCursor")
        pages += 1
        if not cursor:
            break
    return {"props": props, "tds": tds}


def load_props(now):
    key = os.environ.get("SGO_API_KEY", "").strip()
    try:
        cache = json.load(open(PROPS, encoding="utf-8"))
    except (OSError, ValueError):
        cache = {}
    fresh = cache.get("at") and (now.timestamp() - cache["at"]) < PROPS_EVERY * 3600
    if key and not fresh:
        try:
            got = fetch_props(key)
            if got["props"] or got["tds"]:
                cache = dict(got, at=now.timestamp())
                with open(PROPS, "w", encoding="utf-8") as f:
                    json.dump(cache, f, separators=(",", ":"))
                print(f"props: {len(got['props'])} lines, {len(got['tds'])} touchdown odds")
        except Exception as e:                       # never let props stop the rest
            print("props fetch failed:", e)
    if cache.get("at") and (now.timestamp() - cache["at"]) < 4 * 86400:
        return cache
    return None


# ---------- picks ----------
def kickoffs():
    out = {}
    for r in csv.DictReader(open(SCHEDULE, encoding="utf-8")):
        out[f"{r['away']}@{r['home']}"] = (r["day"], r["time"])
    return out


def game_bets(M, odds):
    legs = []
    for key, o in odds.items():
        if o.get("locked"):
            continue                                  # already kicked off
        away, home = key.split("@")
        pm, pt = predict(M, away, home)
        g = {"g": key, "away": away, "home": home, "model_margin": round(pm, 1), "model_total": round(pt, 1)}
        hl = None
        if o.get("spread") is not None:
            hl = (-o["spread"] if o["fav"] == home else o["spread"]) if o.get("fav") else 0.0   # home's handicap
            pm = TRUST * pm + (1 - TRUST) * -hl       # lean on the market: it knows things our model doesn't
        if o.get("total") is not None:
            pt = TRUST * pt + (1 - TRUST) * o["total"]
        g.update(blend_margin=round(pm, 1), blend_total=round(pt, 1))
        if hl is not None:
            edge = pm + hl                            # >0: home covers
            side = home if edge > 0 else away
            line = hl if side == home else -hl
            p = phi(abs(edge) / SD_MARGIN)
            legs.append(dict(g, kind="spread", team=side, line=line, odds=-110, p=p, edge=abs(edge), value=p - implied(-110)))
        if o.get("total") is not None:
            edge = pt - o["total"]
            p = phi(abs(edge) / SD_TOTAL)
            legs.append(dict(g, kind="total", side="over" if edge > 0 else "under", line=o["total"], odds=-110, p=p, edge=abs(edge), value=p - implied(-110)))
        ml = o.get("ml") or {}
        if ml.get("home") is not None and ml.get("away") is not None:
            ia, ih = implied(ml["away"]), implied(ml["home"])
            fair_h = ih / (ia + ih)
            # start from the market's own win chance and move it only by how far our blended margin moves off the line
            mkt = -hl if hl is not None else 0.0
            ph = min(0.99, max(0.01, fair_h + phi(pm / 13.5) - phi(mkt / 13.5)))
            for team, p, fair, price in ((home, ph, fair_h, ml["home"]), (away, 1 - ph, 1 - fair_h, ml["away"])):
                legs.append(dict(g, kind="ml", team=team, odds=price, p=p, edge=(p - fair) * 100, value=p - implied(price)))
    return legs


def player_bets(proj, props):
    legs = []
    if not props:
        return legs
    byname = {F._key(v["n"]): v for v in proj.values()}
    best = {}
    for pr in props["props"]:
        me = byname.get(F._key(pr["name"]))
        if not me or me["stat"].get(pr["stat"]) is None:
            continue
        k, mean = pr["stat"], me["stat"][pr["stat"]]
        if pr["line"] < MIN_LINE[k] or not NEAR[0] <= mean / pr["line"] <= NEAR[1]:
            continue                                  # a backup, or a role change (injury, new starter) the book knows about
        po = phi((mean - pr["line"]) / stat_sd(k, mean))
        for side, p, price in (("over", po, pr["over"]), ("under", 1 - po, pr["under"])):
            if price is None:
                continue
            other = pr["under"] if side == "over" else pr["over"]
            fair = implied(price) / (implied(price) + implied(other)) if other is not None else implied(price)
            p = TRUST * p + (1 - TRUST) * fair            # lean on the market here too
            leg = {"kind": "prop", "n": me["n"], "t": me["t"], "p_": me["p"], "opp": me["opp"], "stat": k, "side": side,
                   "line": pr["line"], "odds": price, "p": p, "proj": round(mean, 1), "edge": (p - fair) * 100, "value": p - implied(price)}
            if leg["value"] > 0 and (me["n"] not in best or leg["edge"] > best[me["n"]]["edge"]):
                best[me["n"]] = leg
    legs += best.values()
    for td in props["tds"]:
        me = byname.get(F._key(td["name"]))
        if me and td["yes"] <= 300 and me["td"] >= 0.2 and 0.7 <= me["td"] / implied(td["yes"]) <= 1.45:
            p = TRUST * me["td"] + (1 - TRUST) * implied(td["yes"]) * 0.93      # 0.93: rough vig off a one-sided price
            legs.append({"kind": "td", "n": me["n"], "t": me["t"], "p_": me["p"], "opp": me["opp"], "odds": td["yes"], "p": p,
                         "edge": (p - implied(td["yes"])) * 100, "value": p - implied(td["yes"])})
    return legs


def game_of(team, keys):
    for k in keys:
        if team in k.split("@"):
            return k
    return None


def parlay(legs, n):
    dec = 1.0
    p = 1.0
    for l in legs:
        dec *= decimal(l["odds"])
        p *= l["p"]
    return {"legs": legs, "odds": american(dec), "p": p}


def leg_id(l):
    return (l["kind"], l.get("g"), l.get("n"), l.get("team"), l.get("side"), l.get("stat"))


def pick_legs(cands, n, keys, taken):
    out, used = [], set()
    for l in cands:
        if leg_id(dict(l, g=l.get("g"))) in taken:
            continue
        g = l.get("g") or game_of(l["t"], keys)
        if g in used:
            continue
        used.add(g)
        out.append(dict(l, g=g))
        if len(out) == n:
            break
    return out if len(out) == n else None


def build(now):
    try:
        odds = json.load(open(ODDS, encoding="utf-8")).get("games") or {}
    except (OSError, ValueError):
        odds = {}
    M = team_model()
    week, proj = player_week()
    props = load_props(now)
    kick = kickoffs()
    keys = [k for k, o in odds.items() if not o.get("locked")]
    teams_up = {t for k in keys for t in k.split("@")}
    proj = {n: v for n, v in proj.items() if v["t"] in teams_up} if keys else proj

    glegs = game_bets(M, odds)
    plegs = player_bets(proj, props)
    for l in glegs + plegs:
        l["when"] = kick.get(l.get("g") or game_of(l["t"], keys) or "", ("", ""))

    # best bets: spread/total edges of 2.5+ points, moneylines our model says are underpriced, player bets with real value
    gbest = sorted((l for l in glegs if (l["kind"] != "ml" and l["edge"] >= 1.2) or (l["kind"] == "ml" and l["value"] >= 0.03 and -250 <= l["odds"] <= 300)),
                   key=lambda l: -l["value"])
    seen, gb = set(), []
    for l in gbest:                                   # one best bet per game
        if l["g"] not in seen:
            seen.add(l["g"]); gb.append(l)
    gbest = gb[:6]
    pbest = sorted((l for l in plegs if l["kind"] == "prop" and l["value"] >= 0.04), key=lambda l: -l["value"])[:8]
    tdbest = sorted((l for l in plegs if l["kind"] == "td" and l["value"] >= 0.03), key=lambda l: -l["value"])[:6]
    # anytime-TD picks from projections alone (shown when there are no prop odds)
    tdproj = sorted(proj.values(), key=lambda v: -v["td"])[:8]

    # parlays: one leg per game
    pool = [l for l in glegs + plegs if l.get("odds") is not None]
    by_value = sorted((l for l in pool if l["p"] >= 0.5 and (l.get("value", l["p"] - implied(l["odds"])) > 0)),
                      key=lambda l: -(l["p"] - implied(l["odds"])))
    safe = sorted((l for l in pool if l["p"] >= 0.58 and l["odds"] >= -400 and (l["p"] - implied(l["odds"])) > -0.02),
                  key=lambda l: -l["p"])
    longshot = sorted((l for l in pool if 100 <= l["odds"] <= 300 and (l["p"] - implied(l["odds"])) > 0), key=lambda l: -(l["p"] - implied(l["odds"])))
    parlays, taken = [], set()
    for name, cands, n in (("Best bets parlay", by_value, 3), ("Safer parlay", safe, 3), ("Long shot", longshot, 3)):
        legs = pick_legs(cands, n, keys, taken)
        if legs:
            parlays.append(dict(parlay(legs, n), name=name))
            taken |= {leg_id(dict(l, g=l.get("g") if l["kind"] in ("spread", "total", "ml") else None)) for l in legs}

    def slim(l):
        keep = ("kind", "g", "away", "home", "team", "side", "line", "odds", "n", "t", "p_", "opp", "stat", "proj", "model_margin", "model_total", "blend_margin", "blend_total", "when")
        return dict({k: l[k] for k in keep if k in l}, p=round(l["p"], 3), edge=round(l["edge"], 1), fair=fair_line(l["p"]))
    return {
        "week": week, "updated": now.strftime("%Y-%m-%dT%H:%MZ"), "props": bool(props), "lines": bool(keys),
        "names": {tm: F.TEAM_NAME.get(tm, tm) for tm in sorted(F.TEAM_NAME)},
        "games": [slim(l) for l in gbest], "players": [slim(l) for l in pbest], "tds": [slim(l) for l in tdbest],
        "td_model": [{"n": v["n"], "t": v["t"], "p_": v["p"], "opp": v["opp"], "p": round(v["td"], 3), "fair": fair_line(v["td"]),
                      "when": kick.get(game_of(v["t"], keys) or "", ("", ""))} for v in tdproj],
        "parlays": [{"name": p["name"], "odds": p["odds"], "p": round(p["p"], 3), "legs": [slim(l) for l in p["legs"]]} for p in parlays],
    }


def main():
    now = datetime.datetime.now(datetime.timezone.utc)
    out = build(now)
    try:
        old = json.load(open(OUT, encoding="utf-8"))
    except (OSError, ValueError):
        old = {}
    strip = lambda d: {k: v for k, v in d.items() if k != "updated"}
    if strip(old) == strip(out):
        print("bets: no change")
        return
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"bets: {len(out['games'])} game bets, {len(out['players'])} player bets, {len(out['parlays'])} parlays (props: {out['props']})")
    if "--print" in sys.argv:
        print(json.dumps(out, indent=1)[:6000])


if __name__ == "__main__":
    main()
