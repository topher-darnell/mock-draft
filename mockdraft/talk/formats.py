"""What each voiced video says. Every fact comes from the site's data files. The phone calls and arguments are clearly made up, between Big Head GM's own cartoon GMs.

    call(team)     "Three calls": another GM calls about your first pick with three offers. One's a steal, one's a rip-off. Real 2027 picks, our own trade chart.
    quiz(theme)    the noon data post as an argument: two GMs disagree, you pick a side, then the numbers decide (positions, draft_order, trades,
                   team_targets, simvsexperts, fantasy_weekend, startsit)
    sunday()       Sunday's fantasy cheat sheet
    guess(player)  a secret scouting file: 5 clues, worth 5 points down to 1
    take(kind)     5-to-1 countdown from the sims, with a second GM who doesn't buy it
    news(story)    a breaking story, read straight
Each returns (lines, one team code or two (the GMs on screen), "").
"""
import csv
import datetime
import itertools
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
import x_daily as X  # noqa: E402
from talk.engine import C, L, host, ordinal  # noqa: E402

CODE = {"Arizona Cardinals": "ARI", "Atlanta Falcons": "ATL", "Baltimore Ravens": "BAL", "Buffalo Bills": "BUF", "Carolina Panthers": "CAR", "Chicago Bears": "CHI", "Cincinnati Bengals": "CIN",
        "Cleveland Browns": "CLE", "Dallas Cowboys": "DAL", "Denver Broncos": "DEN", "Detroit Lions": "DET", "Green Bay Packers": "GB", "Houston Texans": "HOU", "Indianapolis Colts": "IND",
        "Jacksonville Jaguars": "JAX", "Kansas City Chiefs": "KC", "Los Angeles Chargers": "LAC", "Los Angeles Rams": "LAR", "Las Vegas Raiders": "LV", "Miami Dolphins": "MIA",
        "Minnesota Vikings": "MIN", "New England Patriots": "NE", "New Orleans Saints": "NO", "New York Giants": "NYG", "New York Jets": "NYJ", "Philadelphia Eagles": "PHI",
        "Pittsburgh Steelers": "PIT", "San Francisco 49ers": "SF", "Seattle Seahawks": "SEA", "Tampa Bay Buccaneers": "TB", "Tennessee Titans": "TEN", "Washington Commanders": "WAS"}
POS = {"QB": "quarterback", "RB": "running back", "WR": "receiver", "TE": "tight end", "OT": "offensive tackle", "IOL": "interior lineman", "OL": "lineman", "EDGE": "edge rusher", "IDL": "defensive tackle",
       "DL": "defensive lineman", "LB": "linebacker", "CB": "cornerback", "S": "safety"}
PLURAL = {"QB": "Quarterbacks", "RB": "Running backs", "WR": "Receivers", "TE": "Tight ends", "OT": "Tackles", "IOL": "Guards and centers", "EDGE": "Edge rushers", "IDL": "Defensive tackles", "DL": "Defensive linemen",
          "LB": "Linebackers", "CB": "Cornerbacks", "S": "Safeties"}
nick = lambda team: team.split()[-1]
last = lambda name: re.sub(r"\s+(Jr\.?|Sr\.?|II|III|IV)$", "", name).split()[-1]
an = lambda w: "an" if w[0].lower() in "aeiou" else "a"


def two_hosts(skip=""):
    """today's two GMs for a video that isn't about their teams"""
    ok = [t for t in sorted(C) if t not in skip]
    d = datetime.date.today().toordinal()
    a = ok[d * 7 % len(ok)]
    rest = [t for t in ok if t != a]
    return a, rest[(d * 11 + 5) % len(rest)]


# ------------------------------------------------------------------ 1. Three calls
def chart():
    with open(os.path.join(HERE, "..", "trade_chart.csv"), newline="", encoding="utf-8") as f:
        return {int(r["pick"]): float(r["value"]) for r in csv.DictReader(f)}


def offers(team):
    """(your pick, caller, [steal, fair, rip-off]) from real 2027 picks. Each offer is (percent of your pick's value, [picks])."""
    V = chart(); own = {}
    with open(os.path.join(HERE, "..", "draft_order.csv"), newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            own.setdefault(r["team"], []).append(int(r["pick"]))
    mine = min(own[team]); want = V[mine]; best = []
    for loose, (t, ps) in itertools.product((0, 1), own.items()):
        first = min(ps)
        if t == team or first <= mine or (loose and best):
            continue
        ps = sorted(ps)[:8]
        every = [(100 * sum(V.get(p, 0) for p in c) / want, list(c)) for n in (1, 2, 3, 4) for c in itertools.combinations(ps, n)]
        near = [o for o in every if first in o[1]]                        # a real call: he moves up from his first pick
        steal = [o for o in near if 108 <= o[0] <= (160 if loose else 145) and len(o[1]) <= 3]
        fair = [o for o in near if (90 if loose else 95) <= o[0] <= (104 if loose else 102) and len(o[1]) <= 3]
        rip = [o for o in every if 45 <= o[0] <= (88 if loose else 84) and len(o[1]) == 4]     # four picks sounds like a lot. That's the trap.
        pairs = [(s, x) for s in steal for x in fair if len(x[1]) > len(s[1])]      # the fair one has more picks, so the steal isn't obvious
        pairs = pairs or [(s, x) for s in steal for x in fair if any(a < b for a, b in zip(x[1], s[1]))] or (loose and [(s, x) for s in steal for x in fair if x != s]) or []
        if pairs and rip:
            s, x = min(pairs, key=lambda q: (sum(q[1][1][1:]) / 60 + abs(q[0][0] - 114) / 6))
            best.append((abs(first - mine - 8), t, [s, x, min(rip, key=lambda o: max(o[1]))]))       # a caller who has to climb a bit is more fun
    if not best:
        raise RuntimeError(f"nobody can make {team} three offers")
    best.sort()
    _, t, o = best[(datetime.date.today().toordinal() // 32) % min(3, len(best))]
    return mine, t, o


def call(team):
    v = sorted(CODE).index(team)
    mine, other, (steal, fair, rip) = offers(team)
    me, him = nick(team), nick(other)
    order = [[0, 1, 2], [1, 0, 2], [2, 0, 1], [1, 2, 0], [0, 2, 1], [2, 1, 0]][v % 6]          # where the steal hides changes every video
    src, tags = [steal, fair, rip], ["THE STEAL", "FAIR DEAL", "THE RIP-OFF"]
    of = [dict(items=[f"PICK {p}" for p in src[k][1]], pct=round(src[k][0]), tag=tags[k]) for k in order]
    picks = lambda k: (lambda p: f"pick {p[0]}" if len(p) == 1 else "picks " + ", ".join(map(str, p[:-1])) + f" and {p[-1]}")(src[k][1])
    sims = X.data("sims.json"); s0 = next(s for s in sims["slots"] if s["team"] == team)
    star = next((t[0] for t in s0["top"] if t[0]), None)
    band = f"{me.upper()}' PICK {mine}"; b = dict(offers=of, band=band, call=1); two = dict(call=1)
    N = {1: "One", 2: "Two", 3: "Three"}; I = ["Offer one.", "Fine. Offer two.", "Last one. Offer three."]
    sure = [["Hmm. What else have you got?", "I'm thinking."], ["Hold on. Let me look at that.", "Keep talking."], ["That's your last offer?", "Give me a second."]]
    out = [
        L("ring", "", dict(two, m=["shocked", "neutral"], hold=.75), gap=0),
        L("ring", f"It's the {him}. I want pick {mine}!", dict(two, m=["shocked", "angry"], t="RING RING"), who="b", gap=.1),
        L("pair", f"Everybody wants pick {mine}. What are you giving me?", dict(two, m=["angry", "neutral"], lines=[f"THE {me.upper()}' PHONE", "IS RINGING"]), who="a", gap=.1),
        L("pair", "He'll make three offers. One is a steal. One is a rip-off.", dict(two, m=["neutral", "happy"], lines=["3 OFFERS", "1 STEAL", "1 RIP-OFF"]), gap=.1),
        L("pair", "You're picking up this phone. Which one do you take?", dict(two, m=["shocked", "neutral"], lines=["WHICH ONE", "DO YOU TAKE?"]), gap=.2),
    ]
    for i, k in enumerate(order):
        n = len(src[k][1])
        out.append(L("offer", f"{I[i]} I'll give you {picks(k)}." + (" That's four picks!" if n == 4 else ""), dict(b, n=i, m=["neutral", "happy" if n == 4 else "neutral"]), who="b", gap=.15))
        out.append(L("offer", sure[i][v % 2], dict(b, n=i, still=1, bar=1, m=["neutral", "neutral"]), who="a", gap=1.1))
    out += [
        L("think", "Come on, I don't have all day. One, two, or three?", dict(b, m=["shocked", "angry"]), who="b", gap=.1),
        L("think", "Pick one now.", dict(b, bar=1, m=["shocked", "angry"]), gap=2.0),
    ]
    rev = sorted(range(3), key=lambda i: {2: 0, 1: 1, 0: 2}[order[i]])      # the rip-off first, the steal last
    for i in rev:
        k = order[i]; pc = of[i]["pct"]
        say = {2: f"Offer {N[i + 1].lower()} is the rip-off! Four picks sounds great, but they're only worth {pc} percent of yours.",
               1: f"Offer {N[i + 1].lower()} is a fair deal. Nobody wins.",
               0: f"The steal was offer {N[i + 1].lower()}! That's {pc - 100} percent more than your pick is worth."}[k]
        out.append(L("value", say, dict(b, n=i, m=[["happy", "disappointed"], ["neutral", "neutral"], ["disappointed", "happy"]][k], hold=2.3), gap=.35))
    if star:
        out.append(L("pair", f"And if you hung up, you're probably drafting {star}. Not bad.", dict(two, m=["happy", "angry"], lines=["HUNG UP?", "YOU GET " + last(star).upper()]), gap=.2))
    out.append(L("pair", "So who'd you take? Comment one, two, three, or hang up.", dict(two, m=["happy", "neutral"], lines=["COMMENT", "1, 2, 3", "OR HANG UP"]), gap=.1))
    out.append(L("pair", f"And send this to {an(me)} {me} fan. They'd take the rip-off.", dict(two, m=["neutral", "happy"], lines=["SEND THIS TO", f"{an(me).upper()} {me.upper()} FAN"]), who="b", gap=.8))
    return out, (code_of(team), code_of(other)), ""


code_of = CODE.get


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


def aloud(s):
    """an answer in the middle of a sentence: the Jets, quarterbacks, Jeremiah Smith"""
    return "the " + s if s in {nick(t) for t in CODE} else s[0].lower() + s[1:] if s in PLURAL.values() or s.startswith("About") else s


def cap1(s):
    return re.sub(r"(^|[.!?] )([a-z])", lambda m: m[1] + m[2].upper(), s).replace("Jr..", "Jr.")


def quiz(theme, date=None):
    rnd = random.Random(f"{date or datetime.date.today()}{theme}")
    hook, big, qs = questions(theme, rnd)
    qs = [q for q in qs if len({o[0] for o in q["opts"]}) == len(q["opts"]) >= 2]
    if len(qs) < 2:
        raise RuntimeError(f"not enough questions for {theme}")
    names = " ".join(o[0] for q in qs for o in q["opts"]) + " ".join(q["title"].title() for q in qs)
    A, B = two_hosts([c for t, c in CODE.items() if nick(t) in names])
    nk = {c: nick(t) for t, c in CODE.items()}; a, b = nk[A], nk[B]
    N = len(qs); word = {2: "Two", 3: "Three", 4: "Four"}[N]; sc = [0, 0]
    wins = [i % 2 for i in range(N)]; rnd.shuffle(wins)                     # who's right each time
    if N == 3 and rnd.random() < .5:
        wins = [1 - w for w in wins]
    out = [L("pair", hook, dict(lines=big, m=["neutral", "neutral"]), gap=.1),
           L("pair", "I already know what happened.", dict(lines=big, m=["happy", "angry"]), who="a", gap=.05),
           L("pair", "No, you don't. Loser buys lunch.", dict(lines=[f"{N} QUESTIONS", "LOSER", "BUYS LUNCH"], m=["angry", "angry"]), who="b", gap=.1),
           L("pair", "Pick a side every time, and keep score.", dict(lines=["WHOSE SIDE", "ARE YOU ON?"], m=["angry", "angry"]), gap=.15)]
    A1 = ["It's {}. Easy.", "I'm going with {}.", "{}. I'd bet my job on it.", "{}. Trust me."]; B1 = ["No way. {}.", "You're crazy. It's {}.", "Wrong. {}.", "Come on. {}."]
    for i, q in enumerate(qs):
        w = wins[i]; good, bad = q["opts"][0], q["opts"][1]
        said = [good, bad] if w == 0 else [bad, good]
        p = dict(title=q["title"], say=[[x[0].upper(), x[1]] for x in said], sc=list(sc))
        out.append(L("vs", q["say"], dict(p, show=0, m=["neutral", "neutral"]), gap=.1))
        if q.get("fixed"):
            say = {"START HIM": "Start him. No question.", "SIT HIM": "Sit him. I don't trust it."}
            s1, s2 = say[said[0][0]], say[said[1][0]]
        else:
            s1, s2 = (cap1(x[i % 4].format(aloud(y[0]))) for x, y in ((A1, said[0]), (B1, said[1])))
        out.append(L("vs", s1, dict(p, show=1, m=["happy", "neutral"]), who="a", gap=.08))
        out.append(L("vs", s2, dict(p, show=2, m=["neutral", "angry"]), who="b", gap=.08))
        out.append(L("vs", "Who's right?", dict(p, show=2, bar=1, m=["angry", "angry"]), gap=1.7))
        sc[w] += 1
        out.append(L("right", q["tell"], dict(p, sc=list(sc), win=w, note=q["note"]), gap=.4))
    if sc[0] == sc[1]:
        out.append(L("pair", "It's a tie. You're both paying.", dict(lines=[f"{sc[0]} TO {sc[1]}", "IT'S A TIE"], sc=sc, m=["shocked", "shocked"]), gap=.15))
    else:
        w = 0 if sc[0] > sc[1] else 1
        out.append(L("pair", "Told you! I want the steak.", dict(lines=[f"THE {[a, b][w].upper()} GM", "WINS"], sc=sc, m=["happy", "disappointed"] if w == 0 else ["disappointed", "happy"]), who="ab"[w], gap=.1))
    out.append(L("pair", f"Did you beat both of them? Comment your score out of {word.lower()}.", dict(lines=["COMMENT", "YOUR SCORE", f"OUT OF {N}"], sc=sc, m=["neutral", "neutral"]), gap=.8))
    return out, (A, B), ""


# ------------------------------------------------------------------ 3. Sunday's fantasy cheat sheet
def sunday(rows, wk):
    """rows: the players in today's games from x_daily.sunday_rows()"""
    top = sorted(rows, key=lambda r: -r["proj"])[:3]
    st = [r for r in rows if r["rank"] <= {"QB": 14, "RB": 30, "WR": 36, "TE": 12}[r["p"]]]
    smash = [r for r in sorted(st, key=lambda r: -r["m"]) if r not in top][:3]
    sl = sorted([r for r in rows if r not in st and r["m"] >= 1], key=lambda r: -r["proj"])[:3]
    f = lambda t: X.FF.get(t, t)
    out = [L("poster", f"Week {wk}. Don't set your lineup until you watch this.", dict(lines=[f"WEEK {wk}", "WAIT!", "CHECK YOUR LINEUP"], m=["shocked"]), who="a")]
    for title, chip, lst, intro, tell in (
            ("SMASH SPOTS", "SOFTEST MATCHUPS", smash, "First, smash spots. These guys have the softest matchups today.", lambda r: f"{r['n']} against the {f(r['opp'])}."),
            ("SLEEPERS", "DEEP LEAGUES", sl, "Need a sleeper? Try these.", lambda r: f"{r['n']}, against the {f(r['opp'])}. We project {r['proj']:.0f}."),
            ("TOP 3 TODAY", "PPR PROJECTIONS", top[::-1], "And the top three projections of the day.", lambda r: f"{r['n']}, {r['proj']:.1f} points.")):
        rw = [[(str(3 - i) if lst[0] in top else r["p"]), r["n"].upper(), f"{r['p']} vs {f(r['opp'])} · {r['proj']:.1f} projected"] for i, r in enumerate(lst)]
        out.append(L("list", intro, dict(title=title, rows=rw, n=-1), who="a", gap=.1))
        out += [L("list", tell(r), dict(title=title, rows=rw, n=i, m=["happy"]), who="a", gap=.2) for i, r in enumerate(lst)]
    out.append(L("poster", "Check who's inactive before kickoff. Who are you stuck on? Comment and we'll help.", dict(lines=["WHO ARE YOU", "STUCK ON?"], pill="COMMENT YOUR START/SIT", at=2), who="a", gap=.8))
    return out, host(), ""


# ------------------------------------------------------------------ 4. guess the player
def guess(p):
    leg = p.get("kind") == "legend"; col = p["college"].split(";")[0].strip(); pos = POS.get(p["pos"], p["pos"]); nk = p["team"]
    m = re.match(r"Round (\d+), pick (\d+) in (\d+)", p["draft"]); ln = p["lines"][0]
    cl = [f"{pos.capitalize()} · {p['rookie']}-{p['last']}" if leg else f"{pos.capitalize()} · NFL since {p['rookie']}", f"College: {col}", f"Drafted: {p['draft']}", ln, f"Most of his career: {nk}" if leg else f"Wears #{p['num']} for the {nk}"]
    y, rest = ln.split(":", 1) if ":" in ln else ("", ln)
    sp = [f"Clue one. He {'was' if leg else 'is'} {an(pos)} {pos}. {'His first year was' if leg else 'In the league since'} {p['rookie']}.", f"He went to {col}.",
          f"He was the {ordinal(m[2])} pick in the {m[3]} draft." if m else f"{'He was undrafted' if 'ndraft' in p['draft'] else 'Drafted, ' + p['draft']}.",
          f"In {y}, he had {rest.strip()}." if y else f"His numbers: {rest}.", f"Last clue. He played most of his career for the {nk}." if leg else f"Last clue. He wears number {p['num']} for the {nk}."]
    what = "LEGEND" if leg else "PLAYER"; base = dict(title=f"WHO IS THIS {what}?", clues=cl, by=1000)
    who = f"NFL {what.lower()}"
    out = [L("file", f"Psst. I've got a secret file on an {who}.", dict(base, n=-1, m=["shocked"]), who="a", gap=.1),
           L("file", "Five clues. Guess him on the first one, and it's worth five points.", dict(base, n=-1, m=["neutral"]), who="a", gap=.15)]
    pts = ["", "Four points now.", "Three points.", "Two points.", ""]
    for i, s in enumerate(sp):
        out.append(L("file", f"{pts[i]} {s}".strip(), dict(base, n=i, hold=4.0, m=[["neutral", "happy", "shocked", "neutral", "angry"][i]]), who="a", gap=1.2))
    out += [L("reveal", f"It's {p['name']}!", dict(name=p["name"], sub=f"{pos.capitalize()} · {nk}", m=["happy"]), who="a", gap=1.0),
            L("poster", "How many points did you get? Comment five, four, three, two, or one.", dict(lines=["HOW MANY", "POINTS?"], pill="COMMENT 5, 4, 3, 2 OR 1", at=1, m=["neutral"]), who="a", gap=.8)]
    return out, host(next((c for t, c in CODE.items() if nick(t) == nk), "")), ""      # never his own team's GM: that would be a hint


# ------------------------------------------------------------------ 5. the countdown
def take(title, rows, sub):
    t = title.title().replace("Qbs", "QBs"); A, B = two_hosts(); ws = title.split()
    first = re.sub(r"^5 ", "Five ", t[0] + t[1:].lower().replace("qbs", "QBs")).replace("The 5", "The five")
    big = [" ".join(ws[:len(ws) // 2]), " ".join(ws[len(ws) // 2:])]
    out = [L("pair", first + ".", dict(lines=big, m=["happy", "neutral"]), who="a", gap=.1),
           L("pair", "This better be good.", dict(lines=big, m=["neutral", "angry"]), who="b", gap=.1),
           L("pair", sub, dict(lines=["1,000", "SIMULATED DRAFTS"], m=["neutral", "neutral"]), gap=.15)]
    rw = [[str(5 - i), p["name"].upper(), p.get("_info") or f"{p['college']} · around pick {p['adp']['avg']:.0f}"] for i, p in enumerate(rows[::-1])]
    talk = [None, "Okay, that one I get.", None, "Him? Come on.", "You've lost your mind!"]
    for i, p in enumerate(rows[::-1]):
        n = 5 - i; e = (p.get("expert") or {}).get("avg"); k = f"{p['adp']['avg']:.0f}"
        more = f"We have him going at pick {k}." if "sleeping" in title.lower() else f"Experts say pick {e:.0f}. Our drafts say {k}." if "too high" in title.lower() else f"He goes around pick {k}."
        d = dict(title="2027 NFL DRAFT", rows=rw, n=i, up=1)
        out.append(L("list", f"Number {n}. {p['name']}, the {POS.get(p['position'], p['position'])} from {p['college']}. {more}", dict(d, m=["happy", ["neutral", "neutral", "neutral", "angry", "shocked"][i]]), who="a", gap=.12))
        if talk[i]:
            out.append(L("list", talk[i], dict(d, m=["neutral", ["", "neutral", "", "angry", "shocked"][i]]), who="b", gap=.12))
    out.append(L("pair", "So who's right, me or him? Tell us in the comments.", dict(lines=["WHO'S RIGHT?", "ME OR HIM"], m=["neutral", "angry"]), who="b", gap=.8))
    return out, (A, B), ""


# ------------------------------------------------------------------ 6. breaking news: no game and no jokes, just the story
def news(story, cards=None):
    head = re.sub(r"</?em>", "", story["headline"]).strip(); kind = story.get("kind"); sad = kind == "injury"
    srcs = [s for s in story["sources"] if s][:2]
    m0 = ["disappointed" if sad else "shocked"]
    out = [L("news", f"Breaking news. {head}.", dict(head=head, m=m0), who="a", gap=.2)]
    if story.get("summary"):
        out.append(L("news", story["summary"].strip(), dict(head=head, m=["neutral"]), who="a", gap=.25))
    for i, m in enumerate([m.strip() for m in story.get("means", []) if m][:3], 1):
        out.append(L("point", ("Here's what it means. " if i == 1 else "") + m + ("" if m[-1] in ".!?" else "."), dict(band="WHAT IT MEANS", i=i, text=m), who="a", gap=.25))
    if cards:
        out.append(L("cards", "Here are his numbers.", dict(title="BY THE NUMBERS", cards=cards, hold=3.6), who="a"))
    out.append(L("poster", f"Confirmed by {' and '.join(srcs)}. What do you think? Tell us in the comments.", dict(lines=["WHAT DO", "YOU THINK?"], pill="TELL US IN THE COMMENTS", at=2), who="a", gap=.8))
    return out, host(), ""
