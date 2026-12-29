"""The 7 PM video is a roast battle every day (Topher, Dec 29). The other three shows still work, if he wants them back. Real records, scores and stats from docs/games/franchise-data.json; the ratings are Big Head GM's own.

    money(date)      "$100 million team": five stars with (made-up) prices, sign three. Two GMs try it, then the best team possible.
    roast(a, b)      a rap-style roast: each GM gets 16 lines that rhyme (8, switch, 8, switch, twice), over a beat, and every stat is true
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
from talk.engine import L, NICK, ordinal
from talk import bars

HERE = os.path.dirname(os.path.abspath(__file__))
CUP = os.path.join(HERE, "cup.json")
RIVALS = [("DAL", "PHI"), ("KC", "LV"), ("CHI", "GB"), ("PIT", "BAL"), ("SF", "SEA"), ("BUF", "MIA"), ("NYG", "WAS"), ("DET", "MIN"), ("NYJ", "NE"), ("CIN", "CLE"), ("DEN", "LAC"), ("ATL", "NO"),
          ("HOU", "TEN"), ("LAR", "ARI"), ("TB", "CAR"), ("JAX", "IND")]
DIVISIONS = ["BUF MIA NE NYJ", "BAL CIN CLE PIT", "HOU IND JAX TEN", "DEN KC LV LAC", "DAL NYG PHI WAS", "CHI DET GB MIN", "ATL CAR NO TB", "ARI LAR SF SEA"]
FAMOUS = [("DAL", "SF"), ("KC", "BUF"), ("PHI", "KC"), ("NE", "PIT"), ("GB", "DAL"), ("LAR", "LAC"), ("NYG", "NYJ"), ("DET", "SF"), ("BAL", "KC"), ("CIN", "KC"), ("SEA", "NE"), ("CHI", "PHI"), ("LV", "PIT"), ("HOU", "DAL"), ("MIA", "TB"), ("MIN", "NO")]


def matchups():
    """every battle in order: the 16 rivalries, then the famous ones, then the rest of each division (64 days)"""
    have = {frozenset(x) for x in RIVALS + FAMOUS}
    rest = [p for d in DIVISIONS for p in itertools.combinations(d.split(), 2) if frozenset(p) not in have]
    pool = FAMOUS + [rest[i] for k in range(5) for i in range(k, len(rest), 5)]; out = list(RIVALS)
    while pool:
        near = {t for p in out[-3:] for t in p}; near1 = set(out[-1])
        p = next((p for p in pool if not set(p) & near), None) or next((p for p in pool if not set(p) & near1), pool[0])
        out.append(p); pool.remove(p)
    return out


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
# Two lines that rhyme for every kind of fact. {things} are filled in from the season; the rhyme never sits on a filled-in word.
RHYMES = {
    "record": ["{rec}? That's not a record, that's a cry for help,|I'd leave a review, but they'd shut down your Yelp.",
               "{rec}, and you're planning a parade route,|The only thing you're winning is a race to get kicked out.",
               "You're {rec}, your playoff run's a run to the fridge,|You missed the big dance by a mile, not a smidge.",
               "{rec}, your fans want a refund instead,|They'd pay even more to watch paint dry in a shed.",
               "{rec}, I asked Siri, she said, 'Who's that?'|I asked for your highlights, she sent me a cat.",
               "You're {rec}, your trophy case holds all your snacks,|There's room for your lunch and a couple backpacks."],
    "streak": ["{n} straight losses, that's not a slump, that's a career,|The milk in my fridge had a much better year.",
               "You lost {n} in a row, do you practice or nap?|You couldn't find a win with a flashlight and map.",
               "{n} straight losses, you're a weekly free meal,|Teams circle your game like a two-for-one deal.",
               "You lost {n} in a row, your fans know the drill,|They leave after kickoff, and beat traffic still.",
               "{n} straight losses, your bye week got scared,|It saw you were coming, and came unprepared.",
               "You lost {n} in a row, man, you lose in your sleep,|You'd lose to a scarecrow, you'd lose to a sheep."],
    "blowout": ["{who} won {a} to {b}, that was rough on TV,|They blurred the whole thing so the kids couldn't see.",
               "{who} won {a} to {b}, and the band went home,|The ref checked his watch and got lost in his phone.",
               "{who} won {a} to {b}, you got sent to your room,|The cleanup crew came with a mop and a broom.",
               "{who} won {a} to {b}, you got packed like a lunch,|With a juice box, a napkin, and carrots to crunch.",
               "{who} won {a} to {b}, that's a nap, not a game,|Your own water boy said he don't know your name.",
               "{who} won {a} to {b}, I've seen better fights|When grandmas play bingo on Saturday nights."],
    "badloss": ["You lost to the {x}, that should be a crime,|They're {rec}, they lose all the time.",
               "You lost to the {x}, they were shocked, so was I,|They watched it back twice, 'cause they thought it's a lie.",
               "The {x} are {rec}, and they beat you too,|When they need a win, man, they just call you.",
               "You lost to the {x}, that's a whole new low,|That's losing a race to a man made of snow.",
               "The {x} won {n} games, and your name's on the list,|They wrote you a thank-you, they blew you a kiss.",
               "You lost to the {x}, don't you ever talk loud,|They're {rec}, and you made their moms proud."],
    "offense": ["You're {n} in scoring, your offense is a prank,|My grandma moves quicker in line at the bank.",
               "{n} in points, you got lost near the goal,|You'd need GPS just to fall in a hole.",
               "You're {n} in scoring, three plays and a punt,|You couldn't find eggs on an Easter egg hunt.",
               "{n} in points, man, your punter's a star,|He's out there so much that he parked his own car.",
               "You're {n} in scoring, that's dial-up speed,|You're buffering now, let me know when you lead.",
               "{n} in points, who's been calling your plays?|A kid with a crayon, he's stuck in the maze."],
    "defense": ["Your defense is {n}, it's a drive-through at best,|They pull up, get seven, and you wish them the best.",
               "{n} on defense, you tackle like a hug,|You'd miss a parked car, you'd get trucked by a bug.",
               "Your defense is {n}, it's got holes like a net,|A wet paper towel puts up more of a threat.",
               "{n} on defense, you're an open-house sign,|Come in, take your shoes off, the end zone is fine.",
               "Your defense is {n}, it's a red carpet walk,|They stroll to the end zone, they stop and they talk.",
               "{n} on defense, did you tackle in socks?|You slide right on by like a dog on wet rocks."],
    "picks": ["{x} threw {n} picks, he's a real Santa Claus,|He gives to the needy and waits for applause.",
               "{n} picks from {x}, he should drive the mail truck,|He delivers to strangers and wishes them luck.",
               "{x} threw {n} picks, that's a whole lot of trust|In guys who don't play for him. That's kind of sus.",
               "{n} picks from {x}, he's a charity now,|You can write off his passes, I'll teach you how.",
               "{x} threw {n} picks, he's got friends everywhere,|He's met every safety, he's so kind to share.",
               "{n} picks from {x}, he can't keep the ball,|He'd throw an interception to a guy at the mall."],
    "close": ["You lost {n} by a field goal or less, what a choke,|You tell it so much that it's your only joke.",
               "{n} lost by a field goal or less? That's so you,|You lead the whole race, then you stop to tie your shoe.",
               "You lost {n} by a field goal or less, that's a curse,|You'd fumble the bag and then fumble the purse.",
               "{n} lost by a field goal or less, what a tease,|You got to the door and you dropped all the keys."],
    "most": ["{who} put {n} on you, that's a bowling score,|They ran out of fireworks and went to the store.",
               "You gave up {n} in week {w}, what a deal,|They scored while the coach finished eating his meal.",
               "{who} put {n} on you, was your defense on break?|They left you a tip and a slice of their cake.",
               "You gave up {n} in week {w}, that's insane,|The scoreboard got tired and complained of back pain.",
               "{who} put {n} on you, they got bored and they napped,|Their mascot went in, and he scored, and they clapped.",
               "You gave up {n} in week {w}, goodness me,|That's what happens when eleven guys guard a tree."],
    "dud": ["You scored {n} in week {w}, that's adorable, man,|My toddler scores more with a ball and a can.",
               "{n} points in week {w}, did the team bus get lost?|I'd ask for a refund, whatever it cost.",
               "You scored {n} in week {w}, I've seen more from a snail,|And he took the long way, and he stopped for the mail.",
               "{n} points in week {w}, you put fans to sleep,|The hot dog guy left, and he's counting up sheep.",
               "You scored {n} in week {w}, what a thrilling event,|I want those three hours back, each minute I spent.",
               "{n} points in week {w}, your offense called in sick,|It left you a note, and it got away quick."],
    "h2h": ["We beat you week {w}, {a} to {b}, that was fun,|You're saved in my phone as the easiest one.",
               "Week {w}, we won, {a} to {b}, here's the tape,|I watch it each morning, it's my favorite escape.",
               "We beat you week {w}, {a} to {b}, and it's true,|We live in your head, got a pool with a view.",
               "Week {w}, we won, {a} to {b}, it's on my wall,|It's right by the picture of you looking small."],
}


def facts(F, t, foe):
    """[(kind, how much it hurts, big number, label, what fills the rhyme)] about team t. Every one is true."""
    R = F["rec"]; r = R[t]; o = []; th = lambda n: ordinal(n).upper(); who = lambda c: "We" if c == foe else f"The {NICK[c]}"
    if r["l"] > r["w"]:
        o.append(("record", 9 + r["l"] - r["w"], record(r), "THEIR RECORD", dict(rec=f"{r['w']}, {r['l']} and {r['t']}" if r["t"] else f"{r['w']} and {r['l']}")))
    run = best = 0
    for g in r["g"]:
        run = run + 1 if g[2] < g[3] else 0; best = max(best, run)
    if best >= 3:
        o.append(("streak", 5 + best * 2, f"{best} STRAIGHT", "LOSSES", dict(n=best)))
    w = max(r["g"], key=lambda g: g[3] - g[2])
    if w[3] - w[2] >= 10:
        o.append(("blowout", (w[3] - w[2]) / 2, f"{w[2]}-{w[3]}", f"WEEK {w[0]} VS. {NICK[w[1]].upper()}", dict(who=who(w[1]), a=w[3], b=w[2] or "nothing", wk=w[0])))
    bad = [g for g in r["g"] if g[2] < g[3] and g[1] != foe and R[g[1]]["w"] < R[g[1]]["l"]]
    if bad:
        b = min(bad, key=lambda g: (R[g[1]]["w"], -(g[3] - g[2]))); q = R[b[1]]
        o.append(("badloss", 14 - q["w"], f"LOST TO {NICK[b[1]].upper()}", f"WHO ARE {record(q)}", dict(x=NICK[b[1]], n=q["w"], rec=(f"{q['w']}, {q['l']} and {q['t']}" if q["t"] else f"{q['w']} and {q['l']}"), one=q["w"] == 1, wk=b[0])))
    pf = sorted(R, key=lambda k: -R[k]["pf"]).index(t) + 1; pa = sorted(R, key=lambda k: R[k]["pa"]).index(t) + 1
    if pf >= 14:
        o.append(("offense", pf / 2.6, th(pf), "IN POINTS SCORED", dict(n=ordinal(pf))))
    if pa >= 14:
        o.append(("defense", pa / 2.6, th(pa), "IN POINTS ALLOWED", dict(n=ordinal(pa))))
    qb = max((p for p in F["players"] if p[1] == t and p[2] == "QB"), key=lambda p: nums(p).get("yds", 0), default=None)
    n = int(nums(qb).get("INT", 0)) if qb else 0
    if n >= 5:
        o.append(("picks", n / 1.6, f"{n} PICKS", qb[0].upper(), dict(n=n, x=last(qb[0]))))
    close = [g for g in r["g"] if 0 < g[3] - g[2] <= 3]
    if close:
        o.append(("close", 3 + len(close), f"{len(close)} LOSS{'ES' if len(close) > 1 else ''}", "BY 3 POINTS OR LESS", dict(n=["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"][len(close)])))
    m = max(r["g"], key=lambda g: g[3])
    if m[0] != w[0]:
        o.append(("most", m[3] / 6, f"{m[3]} POINTS", f"ALLOWED IN WEEK {m[0]}", dict(who=who(m[1]), n=m[3], w=m[0], wk=m[0])))
    z = min(r["g"], key=lambda g: g[2])
    if z[2] <= 17 and z[0] != w[0]:
        o.append(("dud", (20 - z[2]) / 2.5, f"{z[2]} POINTS", f"SCORED IN WEEK {z[0]}", dict(n=z[2] or "zero", w=z[0], wk=z[0])))
    lost = [g for g in r["g"] if g[1] == foe and g[2] < g[3]]
    if lost and len(lost) * 2 > sum(g[1] == foe for g in r["g"]) and lost[-1][0] not in (w[0], m[0]):
        g = max(lost, key=lambda g: g[3] - g[2])
        o.append(("h2h", 11 + (g[3] - g[2]) / 4, f"{g[2]}-{g[3]}", f"WEEK {g[0]} VS. {NICK[foe].upper()}", dict(w=g[0], a=g[3], b=g[2] or "nothing", wk=g[0])))
    return sorted(o, key=lambda x: -x[1])


def pick4(fs):
    """up to four facts, never two about the same game or two of the same kind"""
    out = []
    for x in fs:
        if len(out) < 4 and all(x[0] != y[0] and (x[4].get("wk") is None or x[4]["wk"] != y[4].get("wk")) for y in out):
            out.append(x)
    return out


KEY = lambda r: r.split("|")[1][:28]


def oldest(options, used, told, rnd):
    """the rhyme that was used longest ago (or never), and not in this battle"""
    left = [r for r in options if r not in told] or list(options)
    rnd.shuffle(left)
    r = min(left, key=lambda r: max((i for i, u in enumerate(used) if u == KEY(r)), default=-1))
    told.add(r)
    return r


def fact_rhyme(f, used, told, rnd):
    left = RHYMES[f[0]]
    if f[4].get("one"):                                                   # "won 1 games"
        left = [r for r in left if "won {n} games" not in r]
    return oldest(left, used, told, rnd)


def roast(a, b, used=()):
    """8 lines, the other GM's 8, and once more: 16 lines each. Every verse is something his team is famous for, a stat, his outfit and a bigger stat. No filler.
    used: what earlier battles used, oldest first: rhymes, and "DAL:record" for facts about a team"""
    used = list(used); F = league(); rnd = random.Random(f"{a}{b}{F.get('through_week')}"); A, B = NICK[a], NICK[b]; told = set()
    old = lambda t, x: used[-160:].count(f"{t}:{x[0]}")                    # facts this team hasn't been roasted for lately come first
    got = {}
    for t, foe in ((b, a), (a, b)):
        fs = pick4(sorted(facts(F, t, foe), key=lambda x: old(t, x)))
        if len(fs) < 4:
            fs = pick4(facts(F, t, foe))
        if len(fs) < 2:
            raise RuntimeError(f"not enough roasts for the {NICK[t]}")
        x = [None] * (4 - len(fs)) + sorted(fs, key=lambda y: y[1]); got[t] = [x[0], x[2], x[1], x[3]]      # each verse ends on its bigger fact, and the worst one is last. A good team can run out of bad facts: then it's another outfit joke
    rap = dict(rap=1)
    out = [L("pair", f"{A}! {B}! Roast battle!", dict(rap, lines=[A.upper(), "ROAST BATTLE", B.upper()], m=["angry", "angry"]), gap=0)]
    after = [("Oh! Okay. My turn.", "b"), ("That was cute. Give me the mic.", "a"), ("Oh, now I'm mad.", "b"), ("Ouch!", "a")]
    for v in range(4):
        t, foe, me, him = (b, a, "a", "b") if v % 2 == 0 else (a, b, "b", "a"); rd = v // 2; f1, f2 = got[t][rd * 2:rd * 2 + 2]
        stat = lambda x: (fact_rhyme(x, used, told, rnd).format(**x[4]), x) if x else (oldest(bars.EXTRA, used, told, rnd), None)
        verse = [(oldest(bars.TEAM[t], used, told, rnd), None), stat(f1), (oldest(bars.LOOK[t], used, told, rnd), None), stat(f2)]
        for c, (two, fx) in enumerate(verse):
            for k, ln in enumerate(two.split("|")):
                m = ["shocked", "angry", "shocked", "angry", "shocked", "angry", "shocked", "disappointed"][c * 2 + k]
                d = dict(rap, band=f"{NICK[foe].upper()} GM: ROUND {rd + 1}", on=him, still=k, m=["happy", m] if me == "a" else [m, "happy"])
                d.update(dict(big=fx[2], label=fx[3]) if fx else dict(face=him, fm="shocked" if k == 0 else "disappointed"))
                out.append(L("roast", ln[0].upper() + ln[1:], d, who=me, gap=0))
        s, w = after[v]
        out.append(L("pair", s, dict(rap, burn=1, lines=["OHHH!"] if v < 3 else ["OHHHHH!"], y=560, m=["happy", "angry"] if me == "a" else ["angry", "happy"]), who=w, gap=0))
    out.append(L("pair", f"Who won? Comment {A} or {B}.", dict(rap, lines=["WHO WON?", A.upper(), f"OR {B.upper()}?"], m=["angry", "angry"]), gap=0))
    keys = [KEY(r) for r in told] + [f"{t}:{x[0]}" for t in got for x in got[t] if x]
    return out, (a, b), dict(names=[A, B], keys=keys)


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
