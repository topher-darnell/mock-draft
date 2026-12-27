"""What each voiced video says. Every fact comes from the site's data files; the games are clearly made up ("You're the GM").

    gm(team)       "You're the GM": three choices, and the early ones decide whether the last one works
    quiz(theme)    the noon data post as a 3-question quiz (positions, draft_order, trades, team_targets, simvsexperts, fantasy_weekend, startsit)
    sunday()       Sunday's fantasy cheat sheet, counted down
    guess(player)  guess the NFL player from 5 clues
    take(kind)     5-to-1 countdown from the sims
    news(story)    a breaking story, read straight
Each returns (lines, team code or None, nickname).
"""
import csv
import datetime
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
import x_daily as X  # noqa: E402
from talk.engine import L, host, ordinal  # noqa: E402

CODE = {"Arizona Cardinals": "ARI", "Atlanta Falcons": "ATL", "Baltimore Ravens": "BAL", "Buffalo Bills": "BUF", "Carolina Panthers": "CAR", "Chicago Bears": "CHI", "Cincinnati Bengals": "CIN",
        "Cleveland Browns": "CLE", "Dallas Cowboys": "DAL", "Denver Broncos": "DEN", "Detroit Lions": "DET", "Green Bay Packers": "GB", "Houston Texans": "HOU", "Indianapolis Colts": "IND",
        "Jacksonville Jaguars": "JAX", "Kansas City Chiefs": "KC", "Los Angeles Chargers": "LAC", "Los Angeles Rams": "LAR", "Las Vegas Raiders": "LV", "Miami Dolphins": "MIA",
        "Minnesota Vikings": "MIN", "New England Patriots": "NE", "New Orleans Saints": "NO", "New York Giants": "NYG", "New York Jets": "NYJ", "Philadelphia Eagles": "PHI",
        "Pittsburgh Steelers": "PIT", "San Francisco 49ers": "SF", "Seattle Seahawks": "SEA", "Tampa Bay Buccaneers": "TB", "Tennessee Titans": "TEN", "Washington Commanders": "WAS"}
# Super Bowls through February 2026. AFTER the February 14, 2027 game: put the winner in WON and check BEEN.
NEVER_BEEN = {"CLE", "DET", "HOU", "JAX"}
NEVER_WON = {"BUF", "MIN", "CIN", "ATL", "CAR", "LAC", "ARI", "TEN"}
WON = {"NYJ": 1969, "MIA": 1974, "LV": 1984, "CHI": 1986, "WAS": 1992, "SF": 1995, "DAL": 1996, "IND": 2007, "PIT": 2009, "NO": 2010, "GB": 2011, "NYG": 2012, "BAL": 2013, "DEN": 2016,
       "NE": 2019, "TB": 2021, "LAR": 2022, "KC": 2024, "PHI": 2025, "SEA": 2026}
POS = {"QB": "quarterback", "RB": "running back", "WR": "receiver", "TE": "tight end", "OT": "offensive tackle", "IOL": "interior lineman", "OL": "lineman", "EDGE": "edge rusher", "IDL": "defensive tackle",
       "DL": "defensive lineman", "LB": "linebacker", "CB": "cornerback", "S": "safety"}
PLURAL = {"QB": "Quarterbacks", "RB": "Running backs", "WR": "Receivers", "TE": "Tight ends", "OT": "Tackles", "IOL": "Guards and centers", "EDGE": "Edge rushers", "IDL": "Defensive tackles", "DL": "Defensive linemen",
          "LB": "Linebackers", "CB": "Cornerbacks", "S": "Safeties"}
nick = lambda team: team.split()[-1]
last = lambda name: re.sub(r"\s+(Jr\.?|Sr\.?|II|III|IV)$", "", name).split()[-1]
an = lambda w: "an" if w[0].lower() in "aeiou" else "a"
COUNT = lambda chip, **p: L("lock", "Lock it in.", dict(p, chip=chip), gap=2.75)


# ------------------------------------------------------------------ 1. You're the GM
# the second choice: (what A is, its label), (what B is, its label), and what goes wrong if you took B
SIDES = [
    dict(a=("A LINEMAN", "Protect your QB", "a lineman to protect your quarterback", "LINEMAN", "OL"), b=("A PASS RUSHER", "Go get their QB", "a pass rusher", "PASS RUSHER", "DE"),
         why="NOBODY'S BLOCKING", say="nobody's blocking. Your quarterback gets sacked nine times.", label="SACKS", num=9),
    dict(a=("A KICKER", "Good from anywhere", "a kicker who never misses", "KICKER", "P"), b=("A STAR RECEIVER", "Score more points", "a star receiver", "RECEIVER", "WR"),
         why="YOU HAVE NO KICKER", say="you have no kicker. You miss four field goals and lose by one.", label="MISSED KICKS", num=4),
    dict(a=("A RUNNING BACK", "Control the clock", "a running back", "RUNNING BACK", "RB"), b=("A SAFETY", "No more deep balls", "a safety", "SAFETY", "S"),
         why="YOU CAN'T RUN IT", say="you can't run the ball. You turn it over six times.", label="TURNOVERS", num=6),
]


def gm(team):
    import sim_targets
    code, nk = CODE[team], nick(team)
    sims = X.data("sims.json")
    slots = [s for s in sims["slots"] if s["team"] == team]
    if not slots:
        raise SystemExit(f"{team} has no pick in the sims")
    s0 = slots[0]
    top = (sim_targets.early_targets().get(team) if s0["round"] == 1 else s0["top"]) or s0["top"]
    top = [t for t in top if t[0]][:3]
    if len(top) < 3:
        have = {t[0] for t in top}
        top += [t for s in slots for t in s["top"] if t[0] and t[0] not in have][:3 - len(top)]
    if len(top) < 2:
        raise SystemExit(f"not enough choices for {team}")
    teams = sorted(CODE)
    v = teams.index(team)
    side, field = SIDES[v % 3], [(v // 3) % 2, 0, 1][v % 3]                # which second and third choice this team gets
    A, B = side["a"], side["b"]
    names = [(chr(65 + i), t[0].upper(), f"{POS.get(t[1], t[1]).capitalize()}", last(t[0])[:1].upper()) for i, t in enumerate(top)]
    bad, hero = top[1][0], top[0][0]                        # B at pick one is the risky one here; the favourite saves you at the end
    others = [last(t[0]) for t in top if t[0] != bad]
    either = " or ".join(others)
    if code in NEVER_BEEN:
        hook, big, pm = f"The {team} have never been to a Super Bowl.", [f"THE {nk.upper()} HAVE", "NEVER BEEN", "TO A SUPER BOWL"], "sad"
    elif code in NEVER_WON:
        hook, big, pm = f"The {team} have never won a Super Bowl.", [f"THE {nk.upper()} HAVE", "NEVER WON", "A SUPER BOWL"], "sad"
    elif datetime.date.today().year - WON[code] <= 1:
        hook, big, pm = f"The {team} won the Super Bowl in {WON[code]}. Now do it again.", [f"THE {nk.upper()} WON IN", str(WON[code]), "NOW DO IT AGAIN"], "happy"
    else:
        hook, big, pm = f"The last time the {team} won a Super Bowl was {WON[code]}.", ["LAST SUPER BOWL", f"WIN: {WON[code]}", "CAN YOU FIX THAT?"], "sad"
    d1, d2, d3 = "DECISION 1 OF 3", "DECISION 2 OF 3", "DECISION 3 OF 3"
    pick = f"pick {s0['pick']}"
    t1 = f"WHO'S YOUR PICK AT {s0['pick']}?"
    q2 = [("A", A[0], A[1], A[4]), ("B", B[0], B[1], B[4])]
    out = [
        L("hook", hook, dict(lines=big, pm=pm, mood="happy" if pm == "happy" else "disappointed", mode="game" if pm == "happy" else "bad")),
        L("say", "You just got hired to run the team.", dict(lines=["YOU'RE THE", "NEW GM"], mood="shocked")),
        L("say", "Three decisions. One bad one, and you're fired.", dict(lines=["3 DECISIONS"], nums=1, mood="angry", stamp="1 BAD ONE = FIRED", at=1.15), gap=.1),
        L("say", "Remember your answers.", dict(lines=["REMEMBER", "YOUR ANSWERS"], mood="angry"), gap=.25),
        L("opts", f"Decision one. Who do you draft at {pick}?", dict(chip=d1, title=t1, opts=names, n=-1), gap=.1),
    ]
    for i, t in enumerate(top):
        out.append(L("opts", f"{chr(65 + i)}, {t[0]}, the {POS.get(t[1], t[1])}.", dict(chip=d1, title=t1, opts=names, n=i), gap=.05))
    out.append(COUNT(d1, title=t1, opts=names))
    t2 = "WHO DO YOU SIGN?"
    out += [
        L("opts", "Decision two. You can sign one free agent.", dict(chip=d2, title=t2, opts=q2, n=-1), gap=.1),
        L("opts", f"A, {A[2]}.", dict(chip=d2, title=t2, opts=q2, n=0), gap=.05),
        L("opts", f"B, {B[2]}.", dict(chip=d2, title=t2, opts=q2, n=1), gap=.1),
        COUNT(d2, title=t2, opts=q2),
        L("say", "It's the playoffs. Let's see if you survive.", dict(lines=["IT'S THE", "PLAYOFFS"], mode="game", players="mad"), gap=.15),
        L("bust", f"If you picked {last(bad)} and {B[2]}, {side['say']}", dict(tag=f"{last(bad).upper()}  +  {B[3]}", why=side["why"], label=side["label"], num=side["num"]), gap=.05),
        L("stamp", "You're fired!", dict(text="YOU'RE FIRED"), gap=.4),
        L("say", "Everybody else, welcome to the Super Bowl.", dict(lines=["WELCOME TO THE", "SUPER BOWL"], mode="win", mood="happy", players="happy", conf=1), gap=.2),
    ]
    if field == 0:                                          # a long field goal, or a Hail Mary
        bd = {}
        q3 = [("A", "KICK IT", "55-yard field goal", "K"), ("B", "THROW IT", "Hail Mary to the end zone", "QB")]
        out += [
            L("board", "Last decision. Down two, five seconds left.", dict(chip=d3, board=bd), gap=.1),
            L("opts", "A, kick the 55 yard field goal.", dict(chip=d3, board=bd, opts=q3, n=0, title=""), gap=.05),
            L("opts", "B, throw a Hail Mary.", dict(chip=d3, board=bd, opts=q3, n=1, title=""), gap=.1),
            COUNT(d3, board=bd, opts=q3, title=""),
            L("kickgood", f"You kicked it? If you signed the {A[3].lower()}, it's good! You win!", dict(tag=f"KICKED IT  +  {A[3]}", n=A[4]), gap=.35),
            L("kickbad", f"No {A[3].lower()}? It's blocked. You're fired!", dict(tag=f"KICKED IT  +  NO {A[3]}"), gap=.35),
        ]
    else:                                                   # one yard to go: run or throw
        bd = dict(a="20", b="24", c="0:04")
        q3 = [("A", "RUN IT", "Straight up the middle", "RB"), ("B", "THROW IT", "Trust your guys", "QB")]
        out += [
            L("board", "Last decision. Down four. One yard to go, one play left.", dict(chip=d3, board=bd), gap=.1),
            L("opts", "A, run it up the middle.", dict(chip=d3, board=bd, opts=q3, n=0, title=""), gap=.05),
            L("opts", "B, throw it.", dict(chip=d3, board=bd, opts=q3, n=1, title=""), gap=.1),
            COUNT(d3, board=bd, opts=q3, title=""),
            L("rungood", f"You ran it? If you signed the {A[3].lower()}, touchdown! You win!", dict(tag=f"RAN IT  +  {A[3]}"), gap=.45),
            L("runbad", f"No {A[3].lower()}? You get stuffed. You're fired!", dict(tag=f"RAN IT  +  NO {A[3]}"), gap=.35),
        ]
    out += [
        L("throwgood", f"You threw it? If you drafted {either}, touchdown! You win!", dict(tag=f"THREW IT  +  {' / '.join(o.upper() for o in others)}"), gap=.35),
        L("throwbad", f"But if it's {last(bad)}, it's picked off. You're fired!", dict(tag=f"THREW IT  +  {last(bad).upper()}"), gap=.35),
        L("say", f"So, did you win the {nk} a Super Bowl?", dict(lines=["DID YOU WIN", "THE SUPER BOWL?"], mode="game"), gap=.1),
        L("end", f"Comment your three answers, and send this to {an(nk)} {nk} fan.", dict(lines=["COMMENT YOUR", "3 ANSWERS"], boxes=1, pill=f"SEND THIS TO A {nk.upper()} FAN".replace(" A ", f" {an(nk).upper()} ", 1), at=1.5), gap=.9),
    ]
    return out, code, nk


# ------------------------------------------------------------------ 2. the daily quiz
def pct(x):
    return f"{x:.0f} percent of the time"


def questions(theme, rnd):
    """3 or 4 of {title, say, opts [(big, small)], ok, note, tell}. The right answer is always first here; quiz() shuffles."""
    if theme == "positions":
        d = X.data("sims.json"); pos = [p for p in d["positions"] if p["pos"] in PLURAL]
        r1 = sorted(pos, key=lambda p: -p["rounds"][0]); n = lambda p: f"{p['rounds'][0]:.1f}"
        first = sorted([p for p in pos if p["pos"] != "QB"], key=lambda p: p["off"][1])
        qb = next(p for p in pos if p["pos"] == "QB"); q = round(qb["rounds"][0])
        return ("We ran the 2027 draft one thousand times.", ["WE RAN THE", "2027 DRAFT", "1,000 TIMES"], [
            dict(title="WHO OWNS ROUND 1?", say="Which position goes the most in round one?", opts=[(PLURAL[p["pos"]], "") for p in r1[:3]], note=f"{n(r1[0])} EVERY DRAFT", tell=f"{PLURAL[r1[0]['pos']]}! {n(r1[0])} of them a draft."),
            dict(title="QBS IN ROUND 1?", say="How many quarterbacks go in round one?", opts=[(f"About {x}", "") for x in (q, q + 2, max(1, q - 2) if q > 2 else q + 4)], note=f"{n(qb)} PER DRAFT", tell=f"About {q}. The average is {n(qb)}."),
            dict(title="FIRST NON-QB OFF?", say="After quarterback, which position comes off the board first?", opts=[(PLURAL[p["pos"]], "") for p in first[:3]], note=f"PICK {first[0]['off'][1]} ON AVERAGE", tell=f"{PLURAL[first[0]['pos']]}. The first one goes around pick {first[0]['off'][1]:.0f}."),
        ])
    if theme == "trades":
        d = X.data("sims.json"); T = d["trades"]
        with open(os.path.join(HERE, "..", "sim_trades.csv"), newline="", encoding="utf-8") as f:
            rows = [t for t in csv.DictReader(f) if t.get("pick")]
        def agg(k):
            o = {}
            for t in rows:
                o[t[k]] = o.get(t[k], 0) + float(t["pct"])
            return sorted(o, key=lambda x: -o[x])
        up, dn, pl = agg("to"), agg("from"), agg("player"); per = round(T["per_draft"]); posn = {t["player"]: t["position"] for t in rows}
        return ("We ran the 2027 draft one thousand times, with trades.", ["1,000 DRAFTS", "TRADES ON", "WHO MAKES A MOVE?"], [
            dict(title="WHO TRADES UP MOST?", say="Which team trades up the most?", opts=[(nick(t), "") for t in up[:3]], note="THEY WANT THEIR GUY", tell=f"The {nick(up[0])}! Nobody moves up more."),
            dict(title="WHO DO THEY WANT?", say="Which player do teams trade up for the most?", opts=[(p, POS.get(posn[p], posn[p]).capitalize()) for p in pl[:3]], note="THE #1 TARGET", tell=f"{pl[0]}!"),
            dict(title="WHO TRADES DOWN MOST?", say="Which team trades down the most?", opts=[(nick(t), "") for t in dn[:3]], note="MORE PICKS, PLEASE", tell=f"The {nick(dn[0])}. They love extra picks."),
        ])
    if theme == "team_targets":
        import sim_targets
        tg = [(t, v) for t, v in sim_targets.early_targets().items() if len(v) >= 3 and v[0][2] - v[1][2] >= 4]
        order = {s["team"]: s["pick"] for s in reversed(X.data("sims.json")["slots"]) if s["round"] == 1}
        ch = sorted(rnd.sample(tg, 3), key=lambda x: -order.get(x[0], 0))
        return ("We ran the 2027 draft one thousand times.", ["1,000 DRAFTS", "WHO DO THEY", "TAKE?"], [
            dict(title=f"{nick(t).upper()}: WHO'S THE PICK?", say=f"Who do the {nick(t)} take the most?", opts=[(n, POS.get(p, p).capitalize()) for n, p, _ in v[:3]], note=f"{v[0][2]:.0f}% OF DRAFTS", tell=f"{v[0][0]}, {pct(v[0][2])}.") for t, v in ch])
    if theme == "simvsexperts":
        allp = [p for p in X.data("players.json") if (p.get("adp") or {}).get("avg") is not None]
        both = [p for p in allp if (p.get("expert") or {}).get("avg") and p["expert"].get("n", 0) >= 3 and p["adp"]["avg"] <= 40]
        us = sorted(both, key=lambda p: p["adp"]["avg"] - p["expert"]["avg"]); lock = sorted([p for p in allp if p["adp"].get("teamPct") and p["adp"]["avg"] <= 40], key=lambda p: -p["adp"]["teamPct"])
        wild = sorted([p for p in allp if p["adp"]["avg"] <= 32], key=lambda p: -(p["adp"]["max"] - p["adp"]["min"]))
        nm = lambda p: (p["name"], f"{POS.get(p['position'], p['position']).capitalize()}, {p['college']}")
        lk = next(p for p in lock if p["name"] != us[0]["name"]); w = wild[0]; ot = [t for t in CODE if t != lk["adp"]["team"]]; rnd.shuffle(ot)
        return ("One thousand simulated drafts, against the experts.", ["1,000 DRAFTS", "VS EXPERTS", "WHO'S RIGHT?"], [
            dict(title="WHO ARE WE HIGHER ON?", say="Who do our drafts love way more than the experts do?", opts=[nm(us[0]), nm(us[-1]), nm(us[-2])], note=f"SIMS {us[0]['adp']['avg']:.0f}, EXPERTS {us[0]['expert']['avg']:.0f}", tell=f"{us[0]['name']}. We say pick {us[0]['adp']['avg']:.0f}. They say {us[0]['expert']['avg']:.0f}."),
            dict(title="THE SURE THING", say=f"Which team takes {lk['name']} the most?", opts=[(nick(t), "") for t in [lk["adp"]["team"]] + ot[:2]], note=f"{lk['adp']['teamPct']:.0f}% OF DRAFTS", tell=f"The {nick(lk['adp']['team'])}, {pct(lk['adp']['teamPct'])}."),
            dict(title="THE WILD CARD", say="Who could go almost anywhere?", opts=[nm(w), nm(allp[0]), nm(allp[1])] if w["name"] not in (allp[0]["name"], allp[1]["name"]) else [nm(w), nm(us[0]), nm(lk)], note=f"PICK {w['adp']['min']} TO PICK {w['adp']['max']}", tell=f"{w['name']}. Anywhere from pick {w['adp']['min']} to pick {w['adp']['max']}."),
        ])
    if theme == "draft_order":
        with open(os.path.join(HERE, "..", "draft_order.csv"), newline="", encoding="utf-8") as f:
            cur = [r for r in csv.DictReader(f) if r["round"] == "1"]
        import consensus
        mock = {s["pick"]: (s.get("team"), p) for s, p in consensus.build() if s["round"] == 1}
        t1, p1 = cur[0]["team"], mock.get(1, (None, None))[1]
        cnt = {}
        for r in cur:
            cnt[r["team"]] = cnt.get(r["team"], 0) + 1
        two = sorted(cnt, key=lambda t: -cnt[t]); one = [t for t in cnt if cnt[t] == 1]; rnd.shuffle(one)
        qs = [dict(title="WHO PICKS FIRST?", say="If the draft was today, who picks first?", opts=[(nick(r["team"]), "") for r in [cur[0]] + [r for r in cur[1:6] if r["team"] != t1][:2]], note="ON THE CLOCK", tell=f"The {nick(t1)} are on the clock.")]
        if p1:
            al = [p for p in X.data("players.json") if p["name"] != p1["name"]][:2]
            qs.append(dict(title="WHO GOES #1?", say="Who does our mock draft have going first?", opts=[(p["name"], f"{POS.get(p['position'], p['position']).capitalize()}, {p['college']}") for p in [p1] + al], note="OUR #1 PICK", tell=f"{p1['name']}!"))
        if cnt[two[0]] > 1:
            qs.append(dict(title="WHO HAS EXTRA PICKS?", say=f"Which team has {cnt[two[0]]} first round picks?", opts=[(nick(t), "") for t in [two[0]] + one[:2]], note=f"{cnt[two[0]]} IN ROUND 1", tell=f"The {nick(two[0])}!"))
        return ("Here's how the 2027 draft order looks right now.", ["THE 2027", "DRAFT ORDER", "RIGHT NOW"], qs)
    if theme in ("fantasy_weekend", "startsit"):
        import fantasy
        if theme == "fantasy_weekend":
            sc = fantasy.scores(); ps = [dict(r, t=g[s]) for g in sc["games"] if g["final"] for s in ("away", "home") for r in g.get(s + "_all", [])]
            qs = []
            for p, w in (("QB", "quarterback"), ("RB", "running back"), ("WR", "receiver")):
                b = sorted([r for r in ps if r["p"] == p], key=lambda r: -r["pts"])
                b = [b[0]] + [r for r in b[1:] if b[0]["pts"] - r["pts"] >= 1][:2]
                qs.append(dict(title=f"BEST {w.upper()}?", say=f"Which {w} scored the most fantasy points?", opts=[(r["n"], X.FF.get(r["t"], r["t"])) for r in b], note=f"{b[0]['pts']:.1f} POINTS", tell=f"{b[0]['n']}, with {b[0]['pts']:.1f} points."))
            return (f"Did you watch week {sc['week']}? Let's find out.", [f"WEEK {sc['week']}", "FANTASY QUIZ"], qs)
        p = fantasy.weekly_picks(per_pos=5, fill=5); d = lambda r: r["proj"] - r["avg"]
        st = sorted([r for v in p["start"].values() for r in v if r["proj"] >= 11 and d(r) > 0], key=lambda r: -d(r))[:2]; si = sorted([r for v in p["sit"].values() for r in v if r["avg"] >= 9 and d(r) < 0], key=d)[:2]
        qs = []
        for r, go in ((si[0], 0), (st[0], 1), (si[1], 0), (st[1], 1)) if len(st) > 1 and len(si) > 1 else []:
            o, t = X.FF.get(r["opp"], r["opp"]), X.FF.get(r["t"], r["t"])
            qs.append(dict(title=f"{r['n'].upper()} VS {o.upper()}", say=f"{r['n']} against the {o}. Start him or sit him?", opts=[("START HIM", ""), ("SIT HIM", "")] if go else [("SIT HIM", ""), ("START HIM", "")], fixed=1, chips=None,
                           note=f"{r['proj']:.1f} PROJECTED", tell=f"{'Start' if go else 'Sit'} him. We project {r['proj']:.1f}. He usually gets {r['avg']:.1f}."))
        return (f"Week {p['week']}. Start them, or sit them?", [f"WEEK {p['week']}", "START OR SIT?"], qs)
    raise SystemExit(f"no quiz for {theme}")


def quiz(theme, date=None):
    rnd = random.Random(f"{date or datetime.date.today()}{theme}")
    hook, big, qs = questions(theme, rnd)
    qs = [q for q in qs if len({o[0] for o in q["opts"]}) == len(q["opts"]) >= 2]
    if len(qs) < 2:
        raise RuntimeError(f"not enough questions for {theme}")
    N = len(qs); word = {2: "Two", 3: "Three", 4: "Four"}[N]
    out = [L("hook", hook, dict(lines=big, pm="ok", mood="neutral")),
           L("say", f"{word} questions. Keep score. No cheating.", dict(lines=[f"{N} QUESTIONS", "KEEP SCORE"], mood="angry", stamp="NO CHEATING", at=1.5), gap=.2)]
    for i, q in enumerate(qs, 1):
        o = list(q["opts"])
        if q.get("fixed"):
            o = sorted(o, reverse=True)                      # START first, SIT second, every time
        else:
            rnd.shuffle(o)
        ok = o.index(q["opts"][0]); chip = f"QUESTION {i} OF {N}"
        op = [(chr(65 + k), a.upper(), b, chr(65 + k)) for k, (a, b) in enumerate(o)]
        out.append(L("opts", q["say"], dict(chip=chip, title=q["title"], opts=op, n=9 if q.get("fixed") else -1), gap=.1))
        if q.get("fixed"):
            out.append(L("lock", "", dict(chip=chip, title=q["title"], opts=op, hold=3.3, keep=1), gap=0))
        else:
            for k, (a, b) in enumerate(o):
                out.append(L("opts", f"{chr(65 + k)}, {a}{'' if a.endswith('.') else '.'}", dict(chip=chip, title=q["title"], opts=op, n=k), gap=.05))
            out.append(COUNT(chip, title=q["title"], opts=op))
        out.append(L("ans", q["tell"], dict(chip=chip, opts=op, ok=ok, note=q["note"]), gap=.45))
    out.append(L("end", f"How many did you get? Comment your score, and send this to a friend who thinks they know ball.", dict(lines=["COMMENT", "YOUR SCORE"], pill="SEND IT TO A FRIEND", at=1.9), gap=.8))
    return out, None, ""


# ------------------------------------------------------------------ 3. Sunday's fantasy cheat sheet
def sunday(rows, wk):
    """rows: the players in today's games from x_daily.sunday_rows()"""
    top = sorted(rows, key=lambda r: -r["proj"])[:3]
    st = [r for r in rows if r["rank"] <= {"QB": 14, "RB": 30, "WR": 36, "TE": 12}[r["p"]]]
    smash = [r for r in sorted(st, key=lambda r: -r["m"]) if r not in top][:3]
    sl = sorted([r for r in rows if r not in st and r["m"] >= 1], key=lambda r: -r["proj"])[:3]
    f = lambda t: X.FF.get(t, t)
    out = [L("hook", f"Week {wk}. Don't set your lineup until you watch this.", dict(lines=[f"WEEK {wk}", "WAIT!", "CHECK YOUR LINEUP"], pm="shock", mood="shocked")),
           ]
    for title, chip, lst, intro, tell in (
            ("SMASH SPOTS", "SOFTEST MATCHUPS", smash, "First, smash spots. These guys have the softest matchups today.", lambda r: f"{r['n']} against the {f(r['opp'])}."),
            ("SLEEPERS", "DEEP LEAGUES", sl, "Need a sleeper? Try these.", lambda r: f"{r['n']}, against the {f(r['opp'])}. We project {r['proj']:.0f}."),
            ("TOP 3 TODAY", "PPR PROJECTIONS", top[::-1], "And the top three projections of the day.", lambda r: f"{r['n']}, {r['proj']:.1f} points.")):
        rw = [[(str(3 - i) if lst[0] in top else r["p"]), r["n"].upper(), f"{r['p']} vs {f(r['opp'])} · {r['proj']:.1f} projected"] for i, r in enumerate(lst)]
        out.append(L("list", intro, dict(chip=chip, title=title, rows=rw, n=-1), gap=.1))
        out += [L("list", tell(r), dict(chip=chip, title=title, rows=rw, n=i), gap=.2) for i, r in enumerate(lst)]
    out.append(L("end", "Check who's inactive before kickoff. Who are you stuck on? Comment and we'll help.", dict(lines=["WHO ARE YOU", "STUCK ON?"], pill="COMMENT YOUR START/SIT", at=2), gap=.8))
    return out, None, ""


# ------------------------------------------------------------------ 4. guess the player
def guess(p):
    leg = p.get("kind") == "legend"; col = p["college"].split(";")[0].strip(); pos = POS.get(p["pos"], p["pos"]); nk = p["team"]
    m = re.match(r"Round (\d+), pick (\d+) in (\d+)", p["draft"]); ln = p["lines"][0]
    cl = [f"{pos.capitalize()} · {p['rookie']}-{p['last']}" if leg else f"{pos.capitalize()} · NFL since {p['rookie']}", f"College: {col}", f"Drafted: {p['draft']}", ln, f"Most of his career: {nk}" if leg else f"Wears #{p['num']} for the {nk}"]
    y, rest = ln.split(":", 1) if ":" in ln else ("", ln)
    sp = [f"Clue one. He {'was' if leg else 'is'} {an(pos)} {pos}. {'His first year was' if leg else 'In the league since'} {p['rookie']}.", f"He went to {col}.",
          f"He was the {ordinal(m[2])} pick in the {m[3]} draft." if m else f"{'He was undrafted' if 'ndraft' in p['draft'] else 'Drafted, ' + p['draft']}.",
          f"In {y}, he had {rest.strip()}." if y else f"His numbers: {rest}.", f"Last clue. He played most of his career for the {nk}." if leg else f"Last clue. He wears number {p['num']} for the {nk}."]
    base = dict(title="GUESS THE PLAYER", clues=cl)
    out = [L("clues", "Guess the NFL player in five clues." if not leg else "Guess the NFL legend in five clues.", dict(base, n=-1, title="GUESS THE LEGEND" if leg else "GUESS THE PLAYER"), gap=.1)]
    for i, s in enumerate(sp):
        out.append(L("clues", s, dict(base, n=i, hold=4.0, title="GUESS THE LEGEND" if leg else "GUESS THE PLAYER"), gap=1.0))
    out += [L("reveal", f"It's {p['name']}!", dict(name=p["name"], sub=f"{pos.capitalize()} · {nk}"), gap=1.0),
            L("end", "Which clue got you? Comment one through five. New one every day.", dict(lines=["WHICH CLUE", "GOT YOU?"], pill="COMMENT 1 TO 5", at=1), gap=.8)]
    return out, host(next((c for t, c in CODE.items() if nick(t) == nk), "")), ""      # never his own team's GM: that would be a hint


# ------------------------------------------------------------------ 5. the countdown
def take(title, rows, sub):
    t = title.title().replace("Qbs", "QBs")
    out = [L("hook", re.sub(r"^5 ", "Five ", t[0] + t[1:].lower().replace("qbs", "QBs")).replace("The 5", "The five") + ".", dict(lines=[" ".join(title.split()[:len(title.split()) // 2]), " ".join(title.split()[len(title.split()) // 2:])], pm="shock", mood="shocked"), gap=.15),
           L("say", sub, dict(lines=["COUNTING", "DOWN"], mood="neutral"), gap=.15)]
    rw = [[str(5 - i), p["name"].upper(), p.get("_info") or f"{p['college']} · around pick {p['adp']['avg']:.0f}"] for i, p in enumerate(rows[::-1])]
    for i, p in enumerate(rows[::-1]):
        n = 5 - i; e = (p.get("expert") or {}).get("avg")
        if "sleeping" in title.lower():
            more = f"We have him going at pick {p['adp']['avg']:.0f}."
        elif "too high" in title.lower():
            more = f"Experts say pick {e:.0f}. Our drafts say {p['adp']['avg']:.0f}."
        else:
            more = f"He goes around pick {p['adp']['avg']:.0f}."
        out.append(L("list", f"Number {n}. {p['name']}, the {POS.get(p['position'], p['position'])} from {p['college']}. {more}", dict(chip="1,000 SIMULATED DRAFTS", title="2027 NFL DRAFT", rows=rw, n=i, up=1, mood=["neutral", "neutral", "shocked", "shocked", "happy"][i]), gap=.2))
    out.append(L("end", "Agree, or nah? Tell me who we got wrong.", dict(lines=["AGREE", "OR NAH?"], pill="TELL ME IN THE COMMENTS", at=1), gap=.8))
    return out, None, ""


# ------------------------------------------------------------------ 6. breaking news: no game and no jokes, just the story
def news(story, cards=None):
    head = re.sub(r"</?em>", "", story["headline"]).strip(); kind = story.get("kind"); sad = kind == "injury"
    srcs = [s for s in story["sources"] if s][:2]
    out = [L("news", f"Breaking news. {head}.", dict(head=head, mood="disappointed" if sad else "shocked"), gap=.2)]
    if story.get("summary"):
        out.append(L("news", story["summary"].strip(), dict(head=head, mood="disappointed" if sad else "neutral"), gap=.25))
    means = [m.strip() for m in story.get("means", []) if m][:3]
    for i, m in enumerate(means, 1):
        out.append(L("point", ("Here's what it means. " if i == 1 else "") + m + ("" if m[-1] in ".!?" else "."), dict(chip="WHAT IT MEANS", i=i, text=m, mood="neutral"), gap=.25))
    if cards:
        out.append(L("cards", "Here are his numbers.", dict(title="BY THE NUMBERS", cards=cards, hold=3.6)))
    out.append(L("end", f"Confirmed by {' and '.join(srcs)}. What do you think? Tell us in the comments.", dict(calm=1, lines=["WHAT DO", "YOU THINK?"], pill="TELL US IN THE COMMENTS", at=2), gap=.8))
    return out, None, ""
