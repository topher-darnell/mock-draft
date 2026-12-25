"""
Who each team really ends up with early in the 1,000 simulated drafts, trades included.

sims.json "slots" counts every player taken at a pick, even when another team traded up for it (the Steelers
taking Arch Manning at Washington's #15). Posts about a TEAM must use this instead, so a traded pick is never
credited to the team that gave it up.
"""

import csv
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(HERE, "..", "docs", "data"))
EARLY = 45                                   # average pick: leaves out a team's favourite day 3 picks


def _json(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


def early_targets():
    """{team: [[name, position, % of sims], ...]}, most often first, for every team with a round 1 pick"""
    sims = _json("sims.json")
    avg = {p["name"]: (p.get("adp") or {}).get("avg") for p in _json("players.json")}
    out = {}
    with open(os.path.join(HERE, "sim_teams.csv"), newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if avg.get(r["name"]) is not None and avg[r["name"]] <= EARLY:
                out.setdefault(r["team"], {})[r["name"]] = [r["name"], r["position"], float(r["pct"])]
    with open(os.path.join(HERE, "sim_trades.csv"), newline="", encoding="utf-8") as f:
        bought = {(int(r["pick"]), r["player"]) for r in csv.DictReader(f) if r.get("pick")}
    seen = set()
    for s in sims["slots"]:                  # fill in players just outside a team's top ten, unless a trade brought them there
        if s["round"] != 1 or s["team"] in seen:
            continue
        seen.add(s["team"])
        mine = out.setdefault(s["team"], {})
        for n, pos, pct in s["top"]:
            if n and n not in mine and (s["pick"], n) not in bought:
                mine[n] = [n, pos, pct]
    return {t: sorted(out[t].values(), key=lambda x: -x[2]) for t in seen}


if __name__ == "__main__":
    for t, v in early_targets().items():
        print(t, v[:3])
