"""Topher's ratings sheet -> franchise_overrides.csv (overall, potential, position) and franchise_skills.csv (every skill).

    python3 load_ratings.py sheet.xlsx      # an .xlsx copy of the "Player skill ratings checklist" sheet
    python3 franchise.py                    # then rebuild franchise-data.json

The tab a player is on is his position. Stops, and writes nothing, if a number is missing or not 40-99.
"""
import csv, os, sys
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
SPOT = {"DE": "EDGE", "DT": "IDL", "OT": "OT", "G/C": "IOL"}


def main():
    book, seen, bad = openpyxl.load_workbook(sys.argv[1], data_only=True), {}, []
    for w in book:
        if w.title == "Start here":
            continue
        rows = w.iter_rows(values_only=True)
        head = [h for h in next(rows) if h]
        o = head.index("Overall")
        for r in rows:
            if not r[0]:
                continue
            d = dict(zip(head, r))
            nums = {h: d[h] for h in head[o:]}
            if any(not isinstance(v, (int, float)) or v != int(v) or not 40 <= v <= 99 for v in nums.values()) or (r[0], d["Team"]) in seen:
                bad.append((w.title, r[0], nums))
                continue
            nums = {h: int(v) for h, v in nums.items()}
            seen[(r[0].strip(), d["Team"].strip())] = (SPOT[d["Spot"]] if "Spot" in d else w.title, nums)
    if bad:
        sys.exit(f"Nothing saved. Fix these first: {bad}")
    path = os.path.join(HERE, "franchise_overrides.csv")
    with open(path, newline="", encoding="utf-8") as f:
        old = {(r["player"].strip(), r["team"].strip()): r for r in csv.DictReader(f)}
    for (n, t), (slot, v) in seen.items():
        old[(n, t)] = {"player": n, "team": t, "rating": v["Overall"], "potential": max(v["Overall"], v["Potential"]), "slot": slot}
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, ["player", "team", "rating", "potential", "slot"], lineterminator="\n"); w.writeheader(); w.writerows(old.values())
    skills = []
    for _, v in seen.values():
        skills += [k for k in v if k not in skills and k not in ("Overall", "Potential")]
    with open(os.path.join(HERE, "franchise_skills.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n"); w.writerow(["player", "team", "slot"] + skills)
        for (n, t), (slot, v) in seen.items():
            w.writerow([n, t, slot] + [v.get(k, "") for k in skills])
    print(len(seen), "players,", len(skills), "skills")


main()
