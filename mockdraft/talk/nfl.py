"""The 7 PM NFL shows (Topher picked these four, Dec 29). Real records, scores and stats from docs/games/franchise-data.json; the ratings are Big Head GM's own.

    money(date)      "$100 million team": five stars with (made-up) prices, sign three. Two GMs try it, then the best team possible.
    roast(a, b)      two rival GMs trash talk each other using only true stats
    who(date, used)  "Who's better?": two real stat lines with no names, twice. The bigger name loses.
    cup(ep)          the GM tournament: 32 GMs, comments vote. Nine episodes. cup.json holds the seeds and the votes.
Each returns (lines, (left GM, right GM), extra).
"""
import csv
import datetime
import itertools
import json
import os
import random

from talk.formats import CODE, POS, an, last
from talk.engine import L, NICK

HERE = os.path.dirname(os.path.abspath(__file__))
CUP = os.path.join(HERE, "cup.json")
RIVALS = [("DAL", "PHI"), ("KC", "LV"), ("CHI", "GB"), ("PIT", "BAL"), ("SF", "SEA"), ("BUF", "MIA"), ("NYG", "WAS"), ("DET", "MIN"), ("NYJ", "NE"), ("CIN", "CLE"), ("DEN", "LAC"), ("ATL", "NO"),
          ("HOU", "TEN"), ("LAR", "ARI"), ("TB", "CAR"), ("JAX", "IND")]
FULL = {v: k for k, v in CODE.items()}
SHORT = lambda s: s.replace(" yds", " yards")


def league():
    with open(os.path.join(HERE, "..", "..", "docs", "games", "franchise-data.json"), encoding="utf-8") as f:
        F = json.load(f)
    F["games"] = [g for g in F["schedule"] if len(g) > 4 and g[3] is not None]
    F["rec"] = {}
    for t in NICK:
        g = [(w, (y if a == t else x), *((p, q) if a == t else (q, p))) for w, x, y, p, q in F["games"] for a in [x] if t in (x, y)]
        F["rec"][t] = dict(g=sorted(g), w=sum(p > q for *_, p, q in g), l=sum(p < q for *_, p, q in g), t=sum(p == q for *_, p, q in g), pf=sum(k[2] for k in g), pa=sum(k[3] for k in g))
    return F


def record(r):
    return f"{r['w']}-{r['l']}" + (f"-{r['t']}" if r["t"] else "")


def nums(p):
    """{'yds': 3668, 'TD': 27, ...} from a season line"""
    o = {}
    for x in p[5].split(" · "):
        k = x.split(" ", 1)
        if len(k) == 2 and k[0].replace(",", "").replace(".", "").isdigit():
            o[k[1].replace("rush ", "")] = float(k[0].replace(",", ""))
    return o


def healthy(p):
    return not p[5].startswith("Injured") and "No 2026" not in p[5]


# ------------------------------------------------------------------ $100 million team
def money(date):
    F = league()
    pool = [p for p in F["players"] if p[2] in ("QB", "RB", "WR", "TE", "EDGE") and p[3] >= 84 and healthy(p)]
    for n in range(4000):
        rnd = random.Random(f"money{date}{n}")
        five = rnd.sample(pool, 5)
        if len({last(p[0]) for p in five}) < 5 or len({p[1] for p in five}) < 5 or len({p[2] for p in five}) < 3 or sum(p[3] >= 93 for p in five) < 2:
            continue
        cost = [round(10 + ((p[3] - 78) / 21) ** 2 * 42) + rnd.randint(-4, 7) for p in five]
        opts = sorted(((sum(five[i][3] for i in c), sum(cost[i] for i in c), c) for c in itertools.combinations(range(5), 3) if sum(cost[i] for i in c) <= 100), reverse=True)
        top = max(range(5), key=lambda i: cost[i])
        if not 4 <= len(opts) <= 8 or opts[0][0] < opts[1][0] + 3 or top in opts[0][2] or opts[0][1] < 90:
            continue
        a = next((o for o in opts if top in o[2]), None)                  # the left GM has to have the superstar
        b = next((o for o in opts[1:] if top not in o[2] and a and o[0] != a[0]), None)
        if a and b:
            break
    else:
        raise RuntimeError("no $100 million puzzle worked")
    G = sorted(NICK); B = rnd.choice([t for t in G if t not in {p[1] for p in five}])
    rows = [dict(n=p[0].upper(), s=f"{POS[p[2]].capitalize()} · {NICK[p[1]]}", r=p[3], c=c) for p, c in zip(five, cost)]
    A = rnd.choice([t for t in G if t not in {p[1] for p in five} | {B}])
    P = dict(rows=rows, band="$100 MILLION. SIGN 3.")
    names = lambda c: (lambda q: f"{q[0]}, {q[1]} and {q[2]}")([last(five[i][0]) for i in c])
    out = [L("shop", "You have 100 million dollars. Sign three of these five.", dict(P, pop=1, m=["shocked", "happy"]), gap=.06)]
    for i in range(5):
        out.append(L("shop", f"{five[i][0]}, {cost[i]} million.", dict(P, on=i, m=["neutral", "neutral"]), gap=.02))
    out += [L("shop", f"I need {last(five[top][0])}. I don't care what it costs.", dict(P, on=top, m=["happy", "shocked"]), who="a", gap=.05),
            L("shop", "And that's why you're always broke.", dict(P, on=top, m=["angry", "happy"]), who="b", gap=.08),
            L("shop", "Pick your three.", dict(P, bar=1, m=["angry", "neutral"]), gap=2.4),
            L("shop", f"My team is {names(a[2])}.", dict(P, pick=a[2], total=a[0], band=f"HIS TEAM: {a[0]}", m=["happy", "neutral"]), who="a", gap=.1),
            L("shop", f"Mine's {names(b[2])}.", dict(P, pick=b[2], total=b[0], band=f"HIS TEAM: {b[0]}", m=["neutral", "happy"]), who="b", gap=.1),
            L("shop", f"The {NICK[A if a[0] > b[0] else B]} GM wins that one. But they both missed the best team.", dict(P, m=["shocked", "shocked"], band="THEY BOTH MISSED IT"), gap=.12),
            L("shop", f"It's {names(opts[0][2])}. That's {opts[0][0]}, for {opts[0][1]} million.", dict(P, pick=opts[0][2], total=opts[0][0], band=f"BEST TEAM: {opts[0][0]}", m=["shocked", "shocked"]), gap=.5),
            L("shop", "Did you find it? Comment your three.", dict(P, band="COMMENT YOUR 3", m=["disappointed", "neutral"]), gap=.4)]
    return out, (A, B), dict(star=five[top][0], names=[p[0] for p in five])


# ------------------------------------------------------------------ Roast battle
def jabs(F, t, foe, rnd):
    """[(kind, how much it hurts, big number, label, line)] about team t. Every one is true."""
    R = F["rec"]; r = R[t]; o = []; them = NICK[t]
    pick = lambda *x: "|" + "\t".join(rnd.sample(x, len(x)))                      # all of them; roast() uses the first one it hasn't told yet
    beat = lambda w, a: f"We beat you {a}" if w == foe else f"The {NICK[w]} beat you {a}"
    if r["l"] > r["w"]:
        o.append(("record", 9 + r["l"] - r["w"], record(r), "THEIR RECORD", (f"You're {r['w']}, {r['l']} and {r['t']}. " if r["t"] else f"You're {r['w']} and {r['l']}. ") + pick("I've seen bye weeks with more fight.", "Even your mascot wants a trade.", "Did you read the rules upside down?")))
    run = best = 0
    for g in r["g"]:
        run = run + 1 if g[2] < g[3] else 0; best = max(best, run)
    if best >= 3:
        o.append(("streak", 5 + best * 2, f"{best} IN A ROW", "LOSSES", f"You lost {best} games in a row. " + pick("That's not a slump. That's a hobby.", "Your fans started bringing homework.", "Even my phone battery wins sometimes.")))
    w = max(r["g"], key=lambda g: g[3] - g[2])
    if w[3] - w[2] >= 7:
        o.append(("blowout", (w[3] - w[2]) / 2, f"{w[2]}-{w[3]}", f"WEEK {w[0]} VS. {NICK[w[1]].upper()}", f"Week {w[0]}. {beat(w[1], f'{w[3]} to {w[2]}')}. " + pick("Did your team know there was a game?", "Were you even awake?", "I almost felt bad. Almost.")))
    bad = [g for g in r["g"] if g[2] < g[3] and g[1] != foe]
    if bad:
        b = min(bad, key=lambda g: (R[g[1]]["w"], -(g[3] - g[2]))); q = R[b[1]]
        if q["w"] < q["l"]:
            o.append(("badloss", 14 - q["w"], f"LOST TO {NICK[b[1]].upper()}", f"WHO ARE {record(q)}", f"You lost to the {NICK[b[1]]}. They have {q['w']} win{'s' if q['w'] != 1 else ''}. " + pick("You're one of them!", "And you helped!")))
    pf = sorted(R, key=lambda k: -R[k]["pf"]).index(t) + 1; pa = sorted(R, key=lambda k: R[k]["pa"]).index(t) + 1
    if pf >= 14:
        o.append(("offense", pf / 2.6, f"{pf}{'ST' if pf in (21, 31) else 'ND' if pf in (22, 32) else 'RD' if pf == 23 else 'TH'}", "IN POINTS SCORED", f"You're {ordinal_word(pf)} in scoring. " + pick("Is the end zone invisible?", "Do you need directions to the end zone?", "Try running the other way.")))
    if pa >= 14:
        o.append(("defense", pa / 2.6, f"{pa}{'ST' if pa in (21, 31) else 'ND' if pa in (22, 32) else 'RD' if pa == 23 else 'TH'}", "IN POINTS ALLOWED", f"Your defense is {ordinal_word(pa)} in points allowed. " + pick("That's not a defense. That's a welcome mat.", "They hold the door open for people.", "Very polite group.")))
    qb = max((p for p in F["players"] if p[1] == t and p[2] == "QB"), key=lambda p: nums(p).get("yds", 0), default=None)
    n = int(nums(qb).get("INT", 0)) if qb else 0
    if n >= 5:
        o.append(("picks", n / 1.6, f"{n} PICKS", qb[0].upper(), f"{qb[0]} threw {n} interceptions. " + pick("Does he know what color you wear?", "He shares with everybody.", "Every day is a birthday for the other team.")))
    close = [g for g in r["g"] if 0 < g[3] - g[2] <= 3]
    if close:
        o.append(("close", 3 + len(close), f"{len(close)} LOSS{'ES' if len(close) > 1 else ''}", "BY 3 POINTS OR LESS", f"You lost {len(close)} game{'s' if len(close) > 1 else ''} by a field goal or less. " + pick("So close. So funny.", "That has to hurt. Good.")))
    m = max(r["g"], key=lambda g: g[3])
    o.append(("most", m[3] / 6, f"{m[3]} POINTS", f"ALLOWED IN WEEK {m[0]}", f"{'We' if m[1] == foe else 'The ' + NICK[m[1]]} scored {m[3]} on you in week {m[0]}. " + pick("My grandma saw that and texted me.", "Did anybody tackle?", "Was tackling optional?")))
    z = min(r["g"], key=lambda g: g[2])
    if z[2] <= 17 and z[0] != w[0]:
        o.append(("dud", (20 - z[2]) / 2.5, f"{z[2]} POINTS", f"SCORED IN WEEK {z[0]}", f"You scored {z[2] or 'zero'} points in week {z[0]}. " + pick("My lunch had more points.", "The kicker's leg fell asleep.")))
    return sorted(o, key=lambda x: -x[1])


def tell(j, told):
    """the jab with a joke nobody has told yet in this battle"""
    fact, jokes = j[4].split("|", 1)
    k = next((x for x in jokes.split("\t") if x not in told), jokes.split("\t")[0]); told.add(k)
    return f"{fact.strip()} {k}"


def ordinal_word(n):
    from talk.engine import ordinal
    return "dead last" if n == 32 else ordinal(n)


def roast(a, b):
    F = league(); rnd = random.Random(f"{a}{b}{F.get('through_week')}"); A, B = NICK[a], NICK[b]
    on_b, on_a, used = [], [], set()
    pool = {b: jabs(F, b, a, rnd), a: jabs(F, a, b, rnd)}
    for k in range(3):                                                    # take turns, and don't use the same kind of joke twice if there's a choice
        for t, got in ((b, on_b), (a, on_a)):
            left = [j for j in pool[t] if j not in got]
            j = next((x for x in left if x[0] not in used and x[0] not in {g[0] for g in got}), None) or next((x for x in left if x[0] not in {g[0] for g in got}), None)
            if j:
                got.append(j); used.add(j[0])
    if min(len(on_a), len(on_b)) < 3:
        raise RuntimeError(f"not enough roasts for {A} and {B}")
    on_a, on_b = [sorted(x, key=lambda j: j[1]) for x in (on_a, on_b)]    # save the worst for last
    band, told, weeks = "ONLY REAL STATS ALLOWED", set(), {j[3].split()[1] for x in (on_a, on_b) for j in x if j[0] == "blowout"}
    out = [L("pair", f"{A} against {B}. Roast battle. Only real stats.", dict(lines=[A.upper(), "ROAST BATTLE", B.upper()], m=["angry", "angry"]), gap=.05)]
    back = [("Hey! Low blow.", "Okay, okay. My turn."), ("Oh, you want to go there?", "That's all you've got?"), (None, None)]
    for k in range(3):
        for t, who, other in ((on_b, "a", "b"), (on_a, "b", "a")):
            j = t[k]; m = ["happy", "shocked"] if who == "a" else ["shocked", "happy"]
            out.append(L("roast", tell(j, told), dict(band=band, big=j[2], label=j[3], on=other, m=m), who=who, gap=.12))
            s = back[k][0 if other == "b" else 1]
            if s:
                out.append(L("roast", s, dict(band=band, big=j[2], label=j[3], on=other, still=1, m=["happy", "angry"] if other == "b" else ["angry", "happy"]), who=other, gap=.06))
    h = [g for g in F["rec"][a]["g"] if g[1] == b]
    wa, wb = sum(g[2] > g[3] for g in h), sum(g[2] < g[3] for g in h)
    if wa != wb and not {str(g[0]) for g in h} & weeks:
        w, x, me = (A, "a", wa) if wa > wb else (B, "b", wb); g = max((g for g in h if (g[2] > g[3]) == (wa > wb)), key=lambda g: abs(g[2] - g[3]))
        s = f"{max(g[2:])}-{min(g[2:])}"
        say = f"One more thing. We played you {'twice' if len(h) > 1 else 'this year'}. We won{' both' if me == 2 else f', {max(g[2:])} to {min(g[2:])}'}." if len(h) == me else f"One more thing. Week {g[0]}. We won, {max(g[2:])} to {min(g[2:])}."
        out.append(L("roast", say, dict(band="THE FINAL WORD", big=s, label=f"{w.upper()} WON, WEEK {g[0]}", on="b" if x == "a" else "a", m=["happy", "disappointed"] if x == "a" else ["disappointed", "happy"]), who=x, gap=.2))
    out.append(L("pair", f"Who won that? Comment {A} or {B}.", dict(lines=["WHO WON?", A.upper(), f"OR {B.upper()}?"], m=["angry", "angry"]), gap=.4))
    return out, (a, b), dict(names=[A, B])


# ------------------------------------------------------------------ Who's better?
def blind_pairs(F, floor=88, gap=5):
    """pairs where the lower-rated man has the better season, biggest surprise first"""
    want = {"QB": ("yds", "TD", "INT"), "RB": ("yds", "TD"), "WR": ("catches", "yds", "TD"), "TE": ("catches", "yds", "TD")}; o = []
    for pos, ks in want.items():
        ps = [p for p in F["players"] if p[2] == pos and healthy(p) and p[3] >= 74 and all(k in nums(p) for k in ks)]
        for hi, lo in itertools.permutations(ps, 2):
            if hi[3] < floor or hi[3] - lo[3] < gap or hi[1] == lo[1]:
                continue
            x, y = nums(hi), nums(lo)
            if all((y[k] <= x[k]) if k == "INT" else y[k] > x[k] for k in ks) and y["yds"] < x["yds"] * 1.45:
                o.append((hi[3] - lo[3] + (hi[3] - 88) * .8, hi, lo, ks))
    return sorted(o, key=lambda q: (-q[0], q[1][0]))


def who(date, used=()):
    F = league(); rnd = random.Random(f"who{date}"); P = blind_pairs(F); P += [q for q in blind_pairs(F, 82, 3) if q not in P]
    used = list(used)
    key = lambda q: f"{q[1][0]} / {q[2][0]}"
    seen = {n for u in used[-12:] for n in u.split(" / ")}
    two = []
    for n, q in enumerate(P + P):
        if n == len(P):                                                   # every pair has been used: start over
            used, seen, two = [], {x for u in used[-4:] for x in u.split(" / ")}, []
        if key(q) in used or {q[1][0], q[2][0]} & seen or (two and (q[1][2] == two[0][1][2] or {q[1][0], q[2][0]} & {two[0][1][0], two[0][2][0]})):
            continue
        two.append(q)
        if len(two) == 2:
            break
    if len(two) < 2:
        raise RuntimeError("no fresh pairs left for Who's better")
    two.reverse()                                                         # the bigger surprise goes last
    ids = {x[1] for q in two for x in q[1:3]}; A, B = rnd.sample([t for t in sorted(NICK) if t not in ids], 2)
    lab = {"yds": "YARDS", "TD": "TOUCHDOWNS", "INT": "INTERCEPTIONS", "catches": "CATCHES"}
    out = []; sure = [("Give me A. It's not even close.", "You're crazy. I want B."), ("I'm taking A again.", "B. And I'm right this time.")]
    for n, (_, hi, lo, ks) in enumerate(two):
        flip = rnd.random() < .5; pl = [lo, hi] if flip else [hi, lo]; v = [nums(p) for p in pl]
        good = lambda i, k: (v[i][k] < v[1 - i][k]) if k == "INT" else v[i][k] > v[1 - i][k]
        card = [dict(first=p[0].split(" ", 1)[0].upper(), last=p[0].split(" ", 1)[1].upper(), st=[[f"{int(v[i][k]):,}", "RUSH YARDS" if hi[2] == "RB" and k == "yds" else lab[k], good(i, k)] for k in ks]) for i, p in enumerate(pl)]
        d = dict(pl=card, band=f"WHO'S BETTER? {POS[hi[2]].upper()}S")
        out.append(L("blind", f"Two real {POS[hi[2]]}s. No names. {'Who do you want?' if n == 0 else 'This one is worse.'}", dict(d, m=["neutral", "neutral"]), gap=.06))
        out.append(L("blind", sure[n][0], dict(d, m=["happy", "neutral"]), who="a", gap=.05))
        out.append(L("blind", sure[n][1], dict(d, m=["neutral", "angry"]), who="b", gap=.05))
        out.append(L("blind", "Pick one.", dict(d, bar=1, m=["angry", "angry"]), gap=1.7))
        w = 0 if flip else 1; r = dict(d, show=1, tag=f"{last(hi[0]).upper()} IS RATED {hi[3] - lo[3]} HIGHER")
        out.append(L("blind", f"A is {pl[0][0]}. B is {pl[1][0]}!", dict(r, m=["shocked", "shocked"]), gap=.35))
        if n == 0:
            out.append(L("blind", f"{lo[0]} has the better numbers. Did you pick him?", dict(r, still=1, m=["happy", "disappointed"] if w == 0 else ["disappointed", "happy"]), gap=.25))
        else:
            out.append(L("blind", f"Wait. {lo[0]} is having a better year than {last(hi[0])}?", dict(r, still=1, m=["shocked", "shocked"]), who="b", gap=.15))
            out.append(L("blind", f"So who would you rather have? Comment {last(lo[0])} or {last(hi[0])}.", dict(r, still=1, m=["neutral", "neutral"]), gap=.4))
    q = two[-1]
    return out, (A, B), dict(names=[q[2][0], q[1][0]], keys=[key(x) for x in two])


# ------------------------------------------------------------------ GM tournament
def cup_state(F=None):
    if os.path.exists(CUP):
        with open(CUP, encoding="utf-8") as f:
            return json.load(f)
    F = F or league(); s = sorted(NICK, key=lambda t: (-F["rec"][t]["w"], -F["rec"][t]["t"], F["rec"][t]["pa"] - F["rec"][t]["pf"], t))
    order = [0]
    while len(order) < 32:                                                # 1 plays 32, 2 plays 31, and they can only meet in the final
        order = [x for i in order for x in (i, 2 * len(order) - 1 - i)]
    c = {"_": "votes: episode number -> the teams that won the comments, e.g. {\"1\": [\"BUF\", \"KC\"]}. A match with no winner listed goes to the better record.", "bracket": [s[i] for i in order], "votes": {}}
    with open(CUP, "w", encoding="utf-8") as f:
        json.dump(c, f, indent=1)
    return c


ROUND = ["ROUND 1", "ROUND 1", "ROUND 1", "ROUND 1", "SWEET 16", "SWEET 16", "ELITE 8", "FINAL 4", "THE FINAL"]
SPAN = [4, 4, 4, 4, 4, 4, 4, 2, 1]                                        # matches in each episode


def cup_matches(ep):
    """([this episode's matches], [(winner, "YOUR VOTES" or "BETTER RECORD") from the last one])"""
    F = league(); c = cup_state(F); R = F["rec"]; field = c["bracket"]; e = 1; prev = []
    while True:
        ms = [(field[i], field[i + 1]) for i in range(0, len(field), 2)]; nxt = []
        while ms:
            now, ms = ms[:SPAN[e - 1]], ms[SPAN[e - 1]:]
            if e == ep:
                return now, prev, R
            v = c["votes"].get(str(e), []); prev = []
            for a, b in now:
                w = a if a in v else b if b in v else max((a, b), key=lambda t: (R[t]["w"] + R[t]["t"] / 2, R[t]["pf"] - R[t]["pa"]))
                prev.append((w, "YOUR VOTES" if w in v else "NO VOTES, SO BETTER RECORD"))
            nxt += [w for w, _ in prev]; e += 1
        field = nxt


def cup(ep):
    ep = int(ep); ms, prev, R = cup_matches(ep); rd = ROUND[ep - 1]
    with open(os.path.join(HERE, "..", "gm_info.csv"), newline="", encoding="utf-8") as f:
        say = {CODE[r["team"]]: r["catchphrase"].replace("…", ".") for r in csv.DictReader(f)}
    n = len(ms); word = {4: "four", 2: "two", 1: "one"}[n]; out = []
    for i, m in enumerate(ms):
        A, B = NICK[m[0]], NICK[m[1]]; d = dict(cast=list(m), rec=[record(R[t]) for t in m], band=f"GM TOURNAMENT: {rd}" if i == 0 else f"{rd}: MATCH {i + 1} OF {n}")
        if i == 0:
            out.append(L("duel", "32 GMs. One champion. You vote." if ep == 1 else "The GM tournament is back. You vote." if ep < 9 else "This is the final. One of these GMs wins it all.", dict(d, pop=1, m=["angry", "angry"]), gap=.05))
            if prev:
                rows = [[str(k + 1), f"{NICK[w].upper()} GM", why] for k, (w, why) in enumerate(prev)]
                out.append(L("list", "Here's who moved on.", dict(cast=list(m), title="STILL ALIVE", rows=rows, n=len(rows) - 1, m=["neutral", "neutral"], hold=2.2), gap=.1))
        out.append(L("duel", f"{A} or {B}?", dict(d, m=["neutral", "neutral"]), gap=.05))
        out.append(L("duel", say[m[0]], dict(d, m=["happy", "angry"]), who="a", gap=.05))
        out.append(L("duel", say[m[1]], dict(d, m=["angry", "happy"]), who="b", gap=.05))
        out.append(L("duel", "", dict(d, bar=1, m=["angry", "angry"]), gap=1.1))
    rows = [[str(i + 1), f"{NICK[a].upper()} OR {NICK[b].upper()}", ""] for i, (a, b) in enumerate(ms)]
    out.append(L("list", f"Comment your {word + ' winners' if n > 1 else 'champion'}. {'The most votes move on.' if ep < 9 else 'The most votes wins it all.'}", dict(cast=list(ms[-1]), title="COMMENT YOUR WINNERS" if n > 1 else "COMMENT THE CHAMP", rows=rows, n=n - 1, m=["happy", "happy"]), gap=.1))
    if ep < 9:
        out.append(L("list", "Follow, or you'll miss who gets sent home.", dict(cast=list(ms[-1]), title="NEXT ONE: SATURDAY", rows=rows, n=n - 1, m=["happy", "happy"]), who="a", gap=.4))
    return out, ms[0], dict(round=rd, names=[f"{NICK[a]} or {NICK[b]}" for a, b in ms])
