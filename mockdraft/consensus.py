"""
One logical 7-round mock draft for the website (home page and team pages).

Each pick goes to the player with the best score among the best-available players:
  score = where he usually goes (his average pick in the 1,000 simulations)
          - a boost if he fills one of the team's needs (the need is crossed off once filled)
          - a small boost if the team takes him often at this exact pick in the simulations
          + a penalty for each player the team already took at his position (a second QB is
            almost never worth it), and for a QB when the team has a franchise QB (config.py)
Lower is better. Everything scales up in later rounds, where the gaps between players are bigger.

    python3 consensus.py      prints the whole mock, team by team
"""

import csv
import json
import os

from config import FRANCHISE_QB, QB_PENALTY, stack_penalty

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, "..", "docs"))
NEED_BONUS = [8, 6, 4, 3, 2]
LOOK = 20                       # only the 20 best-available players are considered


def _read_csv(name):
    with open(os.path.join(HERE, name), newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def _read_json(name):
    with open(os.path.join(DOCS, "data", name), encoding="utf-8") as f:
        return json.load(f)


MAX_MOCK_TRADES = 3             # trade-ups in our mock (round 1)
MIN_TRADE_PCT = 4.0             # ...taken from the most common ones in the 1,000 simulations


def mock_trades(sims):
    """The trades in our mock: our own calls first (mock_trades.csv: pick,to,gave,player,why),
    then the most common round-1 trade-ups from the 1,000 simulated drafts, one per team, player and pick."""
    out, used = [], set()
    path = os.path.join(HERE, "mock_trades.csv")
    if os.path.exists(path):
        owner = {s["pick"]: s["team"] for s in sims["slots"]}
        for r in _read_csv("mock_trades.csv"):
            if not r.get("pick", "").strip():
                continue
            t = {"pick": int(r["pick"]), "to": r["to"].strip(), "gave": [int(x) for x in r["gave"].split()],
                 "player": r.get("player", "").strip(), "why": r.get("why", "").strip()}
            out.append(t)
            used |= {t["to"], owner.get(t["pick"], ""), t["pick"], *t["gave"], "p:" + t["player"]}
    locks = _locks()
    for t in (sims.get("trades") or {}).get("top", []):
        if t["round"] != 1 or t["pct"] < MIN_TRADE_PCT or len(out) >= MAX_MOCK_TRADES:
            continue
        if any(locks.get(p_, t["player"]) != t["player"] for p_ in (t["pick"], *t["gave"])):
            continue                           # a locked pick stays with its team and its locked player
        picks = {t["pick"], *t["gave"]}
        if t["to"] in used or t["from"] in used or picks & used or ("p:" + t["player"]) in used:
            continue
        used |= {t["to"], t["from"], *picks, "p:" + t["player"]}
        out.append({"pick": t["pick"], "to": t["to"], "gave": t["gave"], "player": t["player"],
                    "why": f"This trade happens in {t['pct']:.0f}% of our {sims['sims']:,} simulated drafts."})
    return out


def _locks():
    """our own calls: mock_locks.csv (pick,player,why) puts that player at that pick, whoever holds it"""
    if not os.path.exists(os.path.join(HERE, "mock_locks.csv")):
        return {}
    rows = [r for r in _read_csv("mock_locks.csv") if r.get("pick", "").strip()]
    rows.sort(key=lambda r: float(r.get("pct") or 100))          # the biggest pct is our main call
    return {int(r["pick"]): r["player"].strip() for r in rows}


def build():
    """returns [(slot, player_dict)] for every pick in order. A traded slot carries "trade": {from, to, gave, why}."""
    players = _read_json("players.json")
    sims = _read_json("sims.json")
    sims["slots"] = [dict(s) for s in sims["slots"]]
    by_pick = {s["pick"]: s for s in sims["slots"]}
    forced = {}
    for t in mock_trades(sims):
        s = by_pick.get(t["pick"])
        if not s or s["team"] == t["to"]:
            continue
        old = s["team"]
        s["trade"] = {"from": old, "to": t["to"], "gave": t["gave"], "why": t["why"]}
        s["team"] = t["to"]
        for n in t["gave"]:
            if n in by_pick:
                by_pick[n]["team"] = old
                by_pick[n]["sent"] = {"from": t["to"], "for": t["pick"]}
        if t["player"]:
            forced[t["pick"]] = t["player"]
    needs = {t["name"]: list(t["needs"]) for t in _read_json("teams.json")}
    adp = {r["name"]: float(r["avg_pick"]) for r in _read_csv("adp.csv") if r["avg_pick"] and float(r["drafted_pct"] or 0) > 0}
    where = lambda p: adp.get(p["name"], 260 + p["rank"])
    pool = sorted(players, key=where)
    taken, took = set(), {}
    out = []
    locks = _locks()
    for s in sims["slots"]:
        team, pick = s["team"], s["pick"]
        scale = max(1.0, pick / 32)
        fav = {n: pct for n, _, pct in s["top"]}
        mine = took.setdefault(team, [])
        want = needs.setdefault(team, [])
        cands = [p for p in pool if p["name"] not in taken][:LOOK]

        def score(p):
            pos = p["position"]
            sc = where(p)
            if pos in want:
                i = want.index(pos)
                sc -= (NEED_BONUS[i] if i < len(NEED_BONUS) else 1) * scale
            sc -= fav.get(p["name"], 0) * 0.08 * scale
            sc += stack_penalty(pos, sum(1 for q in mine if q["position"] == pos), pick)
            if pos == "QB" and team in FRANCHISE_QB:
                sc += QB_PENALTY.get(s["round"], 25) * scale
            return sc

        best = min(cands, key=score)
        if pick in forced:                       # the player they traded up for
            best = next((p for p in pool if p["name"] == forced[pick] and p["name"] not in taken), best)
        if pick in locks:
            best = next((p for p in pool if p["name"] == locks[pick] and p["name"] not in taken), best)
        taken.add(best["name"])
        mine.append(best)
        if best["position"] in want:
            want.remove(best["position"])
        out.append((s, best))
    return out


if __name__ == "__main__":
    mock = build()
    by_team = {}
    for s, p in mock:
        by_team.setdefault(s["team"], []).append(f"{s['round']}.{s['pick']} {p['name']} {p['position']}")
    for t in sorted(by_team):
        print(t)
        for line in by_team[t]:
            print("   ", line)
