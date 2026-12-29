"""Daily data posts: a pack of 5 data-heavy images (1080x1350, 4:5) plus the post text, from the site's own data.
X gets images 1-4 in one post; TikTok and Instagram get all 5; YouTube gets a video of all 5 (--video).

    python3 x_daily.py                 today's theme (by weekday): ../x_posts/<date>-<theme>-1..5.jpg and .txt
    python3 x_daily.py simvsexperts    a specific theme
    python3 x_daily.py --publish       also copy the images to docs/x/ (served at bigheadgm.com/x/, last 7 days kept)

Themes (weekday): Mon positions · Tue fantasy_weekend · Wed draft_order · Thu trades · Fri team_targets · Sat startsit · Sun simvsexperts.
Every number comes from the site's data files (docs/data/*.json, mockdraft/*.csv), so a post is only as fresh as the last update.
"""
import csv
import datetime
import html
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, "..", "docs"))
OUT = os.path.normpath(os.path.join(HERE, "..", "x_posts"))
FONTS = "/usr/share/fonts/truetype/google-fonts/ofl"
esc = html.escape

SHORT = {}


def data(name):
    with open(os.path.join(DOCS, "data", name), encoding="utf-8") as f:
        return json.load(f)


def short(team):
    return team.split()[-1] if team else ""


APP_STORE = "https://apps.apple.com/app/big-head-gm/id6835944276"


def x_len(text):
    """characters as X counts them: every link (bigheadgm.com included) is 23"""
    import re
    return len(re.sub(r"(https?://\S+|\b[\w-]+\.(?:com|net|org|app)\b\S*)", "x" * 23, text))


def n_mocks():
    with open(os.path.join(HERE, "expert_mocks.csv"), newline="", encoding="utf-8") as f:
        return len({(r["analyst"], r["date"]) for r in csv.DictReader(f)})


def tints():
    with open(os.path.join(HERE, "gm_info.csv"), newline="", encoding="utf-8") as f:
        return {r["team"]: r.get("tint", "#2A323D") for r in csv.DictReader(f)}


CSS = f"""
@font-face {{ font-family: Anton; src: url(file://{FONTS}/anton/Anton-Regular.ttf); }}
@font-face {{ font-family: Mont; src: url(file://{FONTS}/montserrat/Montserrat[wght].ttf); font-weight: 100 900; }}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{ width: 1200px; height: 1500px; background: #0E0B0B; color: #FFF4E2; font-family: Mont, sans-serif; overflow: hidden; position: relative; }}
body::before {{ content: ""; position: absolute; inset: 0; background-image: linear-gradient(rgba(242,169,59,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(242,169,59,.06) 1px, transparent 1px);
  background-size: 40px 40px; -webkit-mask-image: radial-gradient(ellipse 90% 70% at 50% 25%, #000 25%, transparent 85%); }}
body::after {{ content: ""; position: absolute; left: 50%; top: -300px; width: 1100px; height: 1000px; transform: translateX(-50%); background: radial-gradient(circle, rgba(242,169,59,.13), transparent 62%); }}
.wrap {{ position: relative; z-index: 1; padding: 54px 60px 0; height: 100%; display: flex; flex-direction: column; }}
.kick {{ font: 800 22px Mont; letter-spacing: .16em; color: #F2A93B; text-transform: uppercase; display: flex; gap: 12px; align-items: center; }}
.kick i {{ display: inline-block; width: 12px; height: 12px; border-radius: 50%; background: #3DDC84; box-shadow: 0 0 0 6px rgba(61,220,132,.18); }}
h1 {{ font: 400 92px/0.98 Anton; margin: 14px 0 10px; letter-spacing: .5px; }}
h1 em {{ font-style: normal; color: #F2A93B; }}
.dek {{ font: 600 25px/1.35 Mont; color: #C9B9A4; max-width: 1040px; }}
.foot {{ margin-top: auto; height: 96px; display: flex; align-items: center; justify-content: space-between; border-top: 1px solid rgba(242,169,59,.25); font: 700 21px Mont; color: #8F8070; }}
.foot b {{ font: 800 30px Mont; color: #FFF4E2; }} .foot b span {{ color: #F2A93B; }}
.mono {{ font-family: "DejaVu Sans Mono", monospace; }}
table {{ width: 100%; border-collapse: separate; border-spacing: 0 7px; margin-top: 26px; }}
th {{ font: 800 15px Mont; letter-spacing: .12em; color: #8F8070; text-transform: uppercase; text-align: left; padding: 0 10px 2px; }}
td {{ background: linear-gradient(160deg, rgba(34,28,26,.95), rgba(22,18,17,.95)); padding: 9px 10px; font: 700 21px Mont; vertical-align: middle; border-top: 1px solid rgba(242,169,59,.10); border-bottom: 1px solid rgba(0,0,0,.4); }}
td:first-child {{ border-radius: 12px 0 0 12px; border-left: 1px solid rgba(242,169,59,.14); }} td:last-child {{ border-radius: 0 12px 12px 0; }}
.rk {{ font: 400 34px Anton; color: #F2A93B; width: 52px; text-align: center; }}
.nm b {{ display: block; font: 800 24px Mont; color: #FFF; white-space: nowrap; }} .nm span {{ font: 600 16px Mont; color: #A8998A; }}
.team {{ display: inline-block; padding: 4px 9px; border-radius: 7px; font: 800 16px Mont; color: #fff; white-space: nowrap; }}
.num {{ font: 800 23px "DejaVu Sans Mono", monospace; color: #FFF; text-align: right; white-space: nowrap; }}
.hot {{ color: #F2A93B; }} .up {{ color: #3DDC84; }} .down {{ color: #FF7A6B; }} .dim {{ color: #8F8070; }}
.rng {{ position: relative; height: 34px; width: 330px; }}
.rng .axis {{ position: absolute; left: 0; right: 0; top: 16px; height: 2px; background: rgba(255,255,255,.08); }}
.rng .bar {{ position: absolute; top: 11px; height: 12px; border-radius: 6px; background: linear-gradient(90deg, rgba(242,169,59,.35), rgba(242,169,59,.75)); }}
.rng .avg {{ position: absolute; top: 5px; width: 6px; height: 24px; margin-left: -3px; border-radius: 3px; background: #FFF; box-shadow: 0 0 10px rgba(255,255,255,.6); }}
.rng .exp {{ position: absolute; top: 4px; width: 0; height: 0; margin-left: -9px; border-left: 9px solid transparent; border-right: 9px solid transparent; border-top: 13px solid #7DB4FF; }}
.legend {{ display: flex; gap: 26px; margin-top: 18px; font: 700 18px Mont; color: #A8998A; align-items: center; }}
.legend span {{ display: inline-flex; gap: 9px; align-items: center; }}
.lg-bar {{ width: 44px; height: 12px; border-radius: 6px; background: linear-gradient(90deg, rgba(242,169,59,.35), rgba(242,169,59,.75)); }}
.lg-avg {{ width: 6px; height: 22px; border-radius: 3px; background: #fff; }}
.lg-exp {{ width: 0; height: 0; border-left: 9px solid transparent; border-right: 9px solid transparent; border-top: 13px solid #7DB4FF; }}
.cards {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 24px; }}
.card {{ padding: 18px 20px; border-radius: 16px; border: 1px solid rgba(242,169,59,.2); background: linear-gradient(160deg, rgba(34,28,26,.95), rgba(22,18,17,.95)); }}
.card b {{ display: block; font: 400 52px/1 Anton; color: #F2A93B; }} .card span {{ font: 700 18px/1.3 Mont; color: #C9B9A4; }}
"""


def page(kicker, title, dek, body, note):
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="wrap">
  <div class="kick"><i></i>{esc(kicker)}</div>
  <h1>{title}</h1><p class="dek">{esc(dek)}</p>
  {body}
  <div class="foot"><span>{esc(note)}</span><b>bighead<span>gm</span>.com</b></div>
</div></body></html>"""


# ---------------- building blocks ----------------
FF = {"ARI": "Cardinals", "ATL": "Falcons", "BAL": "Ravens", "BUF": "Bills", "CAR": "Panthers", "CHI": "Bears", "CIN": "Bengals", "CLE": "Browns",
      "DAL": "Cowboys", "DEN": "Broncos", "DET": "Lions", "GB": "Packers", "HOU": "Texans", "IND": "Colts", "JAX": "Jaguars", "KC": "Chiefs",
      "LV": "Raiders", "LAC": "Chargers", "LAR": "Rams", "MIA": "Dolphins", "MIN": "Vikings", "NE": "Patriots", "NO": "Saints", "NYG": "Giants",
      "NYJ": "Jets", "PHI": "Eagles", "PIT": "Steelers", "SF": "49ers", "SEA": "Seahawks", "TB": "Buccaneers", "TEN": "Titans", "WAS": "Commanders"}
TINT = tints()


def tint_of(team):
    t = FF.get(team, team)
    return TINT.get(team) or next((v for k, v in TINT.items() if k.endswith(" " + t)), "#333")


def c_rk(x):
    return f'<td class="rk">{esc(str(x))}</td>'


def c_who(name, sub=""):
    return f'<td class="nm"><b>{esc(name)}</b><span>{esc(sub)}</span></td>'


def c_bar(frac, label="", width=300, color=None):
    f = max(0.0, min(1.0, frac))
    bg = color or "linear-gradient(90deg, rgba(242,169,59,.45), #F2A93B)"
    return (f'<td><div class="rng" style="width:{width}px"><div class="axis"></div><div class="bar" style="left:0;width:{f * 100:.1f}%;background:{bg}"></div></div>'
            + (f'<div class="bl">{esc(label)}</div>' if label else "") + "</td>")


def c_num(txt, cls=""):
    return f'<td class="num {cls}">{txt}</td>'


def c_team(team, pct=None):
    nm = FF.get(team, short(team))
    return (f'<td><span class="team" style="background:{tint_of(team)}">{esc(nm)}</span>'
            + (f' <span class="num" style="font-size:18px">{pct:.0f}%</span>' if pct is not None else "") + "</td>")


def table(heads, rows):
    right = ' style="text-align:right"'
    th = "".join(f'<th{right if h.startswith(">") else ""}>{esc(h.lstrip(">"))}</th>' for h in heads)
    return f'<table><tr>{th}</tr>{"".join("<tr>" + r + "</tr>" for r in rows)}</table>'


def cards(items):
    return '<div class="cards">' + "".join(f'<div class="card"><b>{esc(str(v))}</b><span>{esc(t)}</span></div>' for v, t in items) + "</div>"


def today():
    return f"{datetime.date.today():%b %-d, %Y}"


def sims_note():
    return f"{data('sims.json')['sims']:,} simulated drafts · {n_mocks()} expert mocks · {today()}"


# ---------------- themes: each returns (kicker, [5 slide htmls], post text, reply text, slug) ----------------

def th_simvsexperts():
    sims = data("sims.json")["sims"]
    allp = [p for p in data("players.json") if (p.get("adp") or {}).get("avg") is not None]
    ps = allp[:12]
    scale = 32
    rows = []
    for p in ps:
        a, e = p["adp"], p.get("expert") or {}
        x = lambda v: f"{min(v, scale) / scale * 100:.1f}%"
        gap = (e.get("avg") - a["avg"]) if e.get("avg") else None
        g = "—" if gap is None else f'<span class="{"hot" if abs(gap) >= 2 else "dim"}">{gap:+.1f}</span>'
        rows.append(c_rk(p["rank"]) + c_who(p["name"], f'{p["position"]} · {p["college"]}') +
                    f'<td><div class="rng" style="width:330px"><div class="axis"></div><div class="bar" style="left:{x(a["min"])};width:calc({x(min(a["max"], scale))} - {x(a["min"])})"></div>'
                    f'<div class="avg" style="left:{x(a["avg"])}"></div>' + (f'<div class="exp" style="left:{x(e["avg"])}"></div>' if e.get("avg") else "") + '</div></td>'
                    + c_num(f'{a["avg"]:.1f}') + c_num(str(e.get("avg", "—"))) + c_num(g) + c_team(a.get("team", ""), a.get("teamPct", 0)))
    legend = (f'<div class="legend"><span><i class="lg-bar"></i>Range in {sims:,} sims (picks 1–{scale})</span><span><i class="lg-avg"></i>Sim average</span>'
              f'<span><i class="lg-exp"></i>Expert average</span><span class="hot">Orange = 2+ picks apart</span></div>')
    s1 = page("2027 NFL Draft · Data · 1/5", "SIMS VS. <em>EXPERTS</em>", "The top 12 on our big board: every pick they landed at in 1,000 simulated drafts, our average, and the experts' average.",
              legend + table(["#", "Prospect", "Where he goes", ">Sims", ">Exp", ">Exp−Sim", "Most likely"], rows), sims_note())
    both = [p for p in allp if (p.get("expert") or {}).get("avg") and p["expert"].get("n", 0) >= 3 and p["adp"]["avg"] <= 40]
    def gap_rows(lst):
        hi = max(abs(p["expert"]["avg"] - p["adp"]["avg"]) for p in lst) or 1
        return [c_rk(i + 1) + c_who(p["name"], f'{p["position"]} · {p["college"]}') +
                c_bar(abs(p["expert"]["avg"] - p["adp"]["avg"]) / hi, f'{abs(p["expert"]["avg"] - p["adp"]["avg"]):.1f} picks', 260) +
                c_num(f'{p["adp"]["avg"]:.1f}') + c_num(f'{p["expert"]["avg"]:.1f}') for i, p in enumerate(lst)]
    hi_us = sorted(both, key=lambda p: p["adp"]["avg"] - p["expert"]["avg"])[:10]
    hi_ex = sorted(both, key=lambda p: p["expert"]["avg"] - p["adp"]["avg"])[:10]
    s2 = page("Sims vs. Experts · 2/5", "WE'RE <em>HIGHER</em>", "Prospects our 1,000 sims take earlier than the experts' mocks do (3+ expert mocks, sim average inside the top 40).",
              table(["#", "Prospect", "Gap", ">Sims", ">Exp"], gap_rows(hi_us)), sims_note())
    s3 = page("Sims vs. Experts · 3/5", "EXPERTS ARE <em>HIGHER</em>", "Prospects the experts' mocks take earlier than our 1,000 sims do.",
              table(["#", "Prospect", "Gap", ">Sims", ">Exp"], gap_rows(hi_ex)), sims_note())
    locks = sorted([p for p in allp if p["adp"].get("teamPct") and p["adp"]["avg"] <= 40], key=lambda p: -p["adp"]["teamPct"])[:10]
    s4 = page("Sims vs. Experts · 4/5", "THE <em>LOCKS</em>", "The most predictable first-round matches: how often the same team takes him in 1,000 simulated drafts.",
              table(["#", "Prospect", "How often", "Team"], [c_rk(i + 1) + c_who(p["name"], f'{p["position"]} · {p["college"]} · avg pick {p["adp"]["avg"]:.1f}') +
                    c_bar(p["adp"]["teamPct"] / 100, f'{p["adp"]["teamPct"]:.0f}% of sims', 300) + c_team(p["adp"]["team"]) for i, p in enumerate(locks)]), sims_note())
    wild = sorted([p for p in allp if p["adp"]["avg"] <= 32], key=lambda p: -(p["adp"]["max"] - p["adp"]["min"]))[:10]
    s5 = page("Sims vs. Experts · 5/5", "THE <em>WILD CARDS</em>", "First-round talents with the widest landing range: earliest and latest pick across 1,000 simulated drafts.",
              table(["#", "Prospect", "Range", ">Earliest", ">Latest"], [c_rk(i + 1) + c_who(p["name"], f'{p["position"]} · {p["college"]} · avg {p["adp"]["avg"]:.1f}') +
                    c_bar((p["adp"]["max"] - p["adp"]["min"]) / 60, f'{p["adp"]["max"] - p["adp"]["min"]} picks wide', 280) + c_num(str(p["adp"]["min"])) + c_num(str(p["adp"]["max"]))
                    for i, p in enumerate(wild)]), sims_note())
    lock, big = locks[0], max(both, key=lambda p: abs(p["expert"]["avg"] - p["adp"]["avg"]))
    txt = (f"Sims vs. Experts: 1,000 simulated drafts against {n_mocks()} expert mocks 🧵\n\n"
           f"🔒 {lock['name']} to the {short(lock['adp']['team'])} in {lock['adp']['teamPct']:.0f}% of sims\n"
           f"⚖️ {big['name']}: sims {big['adp']['avg']:.1f}, experts {big['expert']['avg']:.1f}\n\nbigheadgm.com")
    reply = f"5/5: the wild cards. {wild[0]['name']} has gone anywhere from pick {wild[0]['adp']['min']} to {wild[0]['adp']['max']}. Run your own mock at bigheadgm.com"
    return [s1, s2, s3, s4, s5], txt, reply, "simvsexperts"


def th_fantasy_weekend():
    import fantasy
    sc = fantasy.scores()
    wk = sc["week"]
    ps = []
    for g in sc["games"]:
        if not g["final"]:
            continue
        for side in ("away", "home"):
            for r in g.get(side + "_all", []):
                if r["p"] in ("QB", "RB", "WR", "TE"):
                    ps.append(dict(r, t=g[side], o=g["home" if side == "away" else "away"]))
    ps.sort(key=lambda r: -r["pts"])
    done = sum(g["final"] for g in sc["games"])
    note = f"PPR scoring · Week {wk} · {done} of {len(sc['games'])} games final · {today()}"
    def rows(lst):
        hi = lst[0]["pts"] if lst else 1
        return [c_rk(i + 1) + c_who(r["n"], f'{r["p"]} · {FF.get(r["t"], r["t"])} vs {FF.get(r["o"], r["o"])}') + c_bar(r["pts"] / hi, r["line"], 330) + c_num(f'{r["pts"]:.1f}')
                for i, r in enumerate(lst)]
    heads = ["#", "Player", "Stat line", ">PPR"]
    slides = [page(f"Fantasy · Week {wk} · 1/5", f"WEEK {wk} <em>TOP 12</em>", "The best PPR fantasy days of the week, every position.", table(heads, rows(ps[:12])), note)]
    for k, (pos, nm) in enumerate((("QB", "QUARTERBACKS"), ("RB", "RUNNING BACKS"), ("WR", "RECEIVERS"), ("TE", "TIGHT ENDS")), 2):
        slides.append(page(f"Fantasy · Week {wk} · {k}/5", f"TOP <em>{nm}</em>", f"Week {wk}'s best fantasy days at {pos}.",
                           table(heads, rows([r for r in ps if r["p"] == pos][:10])), note))
    t = ps[0]
    txt = (f"Week {wk} fantasy, by the numbers 🧵\n\n🏆 {t['n']}: {t['pts']:.1f} PPR ({t['line']})\n"
           f"Top 12 overall + the best QB, RB and WR days inside.\n\nbigheadgm.com")
    te = [r for r in ps if r["p"] == "TE"]
    reply = f"5/5: tight ends. {te[0]['n']} led the way with {te[0]['pts']:.1f}. Full scores and every player's line at bigheadgm.com" if te else "5/5: tight ends. bigheadgm.com"
    return slides, txt[:280], reply, "fantasy_weekend"


def th_draft_order():
    import subprocess
    def order(text):
        rows = list(csv.DictReader(text.splitlines()))
        return [r for r in rows if r["round"] == "1"]
    cur = order(open(os.path.join(HERE, "draft_order.csv"), encoding="utf-8").read())
    prev_pos = {}
    try:
        h = subprocess.run(["git", "log", "-2", "--format=%H", "--", "mockdraft/draft_order.csv"], cwd=os.path.dirname(HERE), capture_output=True, text=True).stdout.split()
        if len(h) == 2:
            old = subprocess.run(["git", "show", f"{h[1]}:mockdraft/draft_order.csv"], cwd=os.path.dirname(HERE), capture_output=True, text=True).stdout
            prev_pos = {(r["team"], r["from"]): int(r["pick"]) for r in order(old)}
    except Exception:
        pass
    import consensus
    built = [(s, p) for s, p in consensus.build() if s["round"] == 1]
    mock, slot = {s["pick"]: p for s, p in built}, {s["pick"]: s for s, p in built}
    def mv(r):
        o = prev_pos.get((r["team"], r["from"]))
        if o is None:
            return "—", 0
        d = o - int(r["pick"])
        return (f'<span class="up">▲{d}</span>' if d > 0 else f'<span class="down">▼{-d}</span>' if d < 0 else '<span class="dim">—</span>'), d
    def rows(lst):
        out = []
        for r in lst:
            pl = mock.get(int(r["pick"]))
            s = slot.get(int(r["pick"]), {})
            team = s.get("team") or r["team"]          # our mock has trades: show the team that makes the pick, never the one that dealt it
            how = (f'TRADE with {short(r["team"])}' if team != r["team"] else f'via {short(r["from"])}' if r["from"] else "")
            out.append(c_rk(r["pick"]) + c_team(team) + c_who(pl["name"] if pl else "", " · ".join(x for x in ((f'{pl["position"]} · {pl["college"]}' if pl else ""), how) if x))
                       + c_num(mv(r)[0] if team == r["team"] else '<span class="hot">TRADE</span>'))
        return out
    note = f"Current draft order · our mock's pick in each slot · {today()}"
    heads = ["Pick", "Team", "Our mock's pick", ">Move"]
    s1 = page("2027 NFL Draft · Order · 1/5", "THE <em>ORDER</em>: 1–11", "The current order and our mock, with the trades we predict. TRADE = a deal in our mock, not a real one.", table(heads, rows(cur[:11])), note)
    s2 = page("2027 NFL Draft · Order · 2/5", "PICKS <em>12–22</em>", "TRADE = a deal we predict in our mock, not a real one. The team shown makes the pick.", table(heads, rows(cur[11:22])), note)
    s3 = page("2027 NFL Draft · Order · 3/5", "PICKS <em>23–32</em>", "TRADE = a deal we predict in our mock, not a real one. The team shown makes the pick.", table(heads, rows(cur[22:32])), note)
    moved = sorted(cur, key=lambda r: -mv(r)[1])
    risers = [r for r in moved if mv(r)[1] > 0][:10]
    fallers = [r for r in moved[::-1] if mv(r)[1] < 0][:10]
    def mrows(lst):
        hi = max([abs(mv(r)[1]) for r in lst] + [1])
        return [c_rk(r["pick"]) + c_team(r["team"]) + c_bar(abs(mv(r)[1]) / hi, f'from #{prev_pos.get((r["team"], r["from"]))}', 300,
                None if mv(r)[1] > 0 else "linear-gradient(90deg, rgba(255,122,107,.4), #FF7A6B)") + c_num(mv(r)[0]) for r in lst]
    s4 = page("2027 NFL Draft · Order · 4/5", "<em>RISERS</em>", "Teams that climbed the most since last week (a climb = a worse record than the teams around them).",
              table(["Pick", "Team", "Last week", ">Move"], mrows(risers)) if risers else cards([("0", "teams moved up this week")]), note)
    s5 = page("2027 NFL Draft · Order · 5/5", "<em>FALLERS</em>", "Teams that dropped the most since last week, mostly by winning.",
              table(["Pick", "Team", "Last week", ">Move"], mrows(fallers)) if fallers else cards([("0", "teams moved down this week")]), note)
    top = cur[0]; pl = mock.get(1)
    txt = (f"The 2027 draft order, updated 🧵\n\n1️⃣ {short(top['team'])} on the clock" + (f": we have them taking {pl['name']}" if pl else "") +
           (f"\n📈 Biggest riser: {short(risers[0]['team'])} (▲{mv(risers[0])[1]})" if risers else "") + "\n\nFull order + our mock: bigheadgm.com")
    reply = (f"5/5: the fallers. {short(fallers[0]['team'])} slid {-mv(fallers[0])[1]} spots. Mock it yourself at bigheadgm.com" if fallers else "5/5. Mock it yourself at bigheadgm.com")
    return [s1, s2, s3, s4, s5], txt[:280], reply, "draft_order"


def th_positions():
    sims = data("sims.json")
    pos = sims["positions"]
    allp = [p for p in data("players.json") if (p.get("adp") or {}).get("avg") is not None]
    r1 = sorted(pos, key=lambda x: -x["rounds"][0])
    hi = r1[0]["rounds"][0]
    s1 = page("2027 NFL Draft · Positions · 1/5", "ROUND 1 <em>BY POSITION</em>", f"How many players at each position go in round 1, averaged over {sims['sims']:,} simulated drafts.",
              table(["#", "Position", "Per draft", ">Round 1", ">Round 2"], [c_rk(i + 1) + c_who(x["pos"], f'first one off: pick {x["off"][0]}–{x["off"][2]}, avg {x["off"][1]}') +
                    c_bar(x["rounds"][0] / hi, "", 300) + c_num(f'{x["rounds"][0]:.1f}') + c_num(f'{x["rounds"][1]:.1f}') for i, x in enumerate(r1[:12])]), sims_note())
    first = sorted(pos, key=lambda x: x["off"][1])[:12]
    s2 = page("2027 NFL Draft · Positions · 2/5", "FIRST <em>OFF THE BOARD</em>", "The average pick where the first player at each position goes, with the earliest and latest it happened.",
              table(["#", "Position", "Average first pick", ">Earliest", ">Latest"], [c_rk(i + 1) + c_who(x["pos"], "") + c_bar(1 - min(x["off"][1], 64) / 64, f'pick {x["off"][1]}', 300) +
                    c_num(str(x["off"][0])) + c_num(str(x["off"][2])) for i, x in enumerate(first)]), sims_note())
    def pos_slide(k, title, posset, dek):
        lst = sorted([p for p in allp if p["position"] in posset], key=lambda p: p["adp"]["avg"])[:10]
        return page(f"2027 NFL Draft · Positions · {k}/5", title, dek,
                    table(["#", "Prospect", "Sim average", ">Avg", ">Board", "Most likely"], [c_rk(i + 1) + c_who(p["name"], f'{p["position"]} · {p["college"]}') +
                          c_bar(1 - min(p["adp"]["avg"], 100) / 100, "", 240) + c_num(f'{p["adp"]["avg"]:.1f}') + c_num(f'#{p["rank"]}') + c_team(p["adp"].get("team", ""), p["adp"].get("teamPct", 0))
                          for i, p in enumerate(lst)]), sims_note())
    s3 = pos_slide(3, "THE <em>QB</em> CLASS", {"QB"}, "Every quarterback in order of where he goes in our sims.")
    s4 = pos_slide(4, "THE <em>PASS CATCHERS</em>", {"WR", "TE"}, "Receivers and tight ends, in order of where they go in our sims.")
    s5 = pos_slide(5, "THE <em>TRENCHES</em>", {"OT", "IOL", "EDGE", "IDL", "DL"}, "Linemen on both sides, in order of where they go in our sims.")
    qb = next(x for x in pos if x["pos"] == "QB")
    txt = (f"Position runs in the 2027 draft, from 1,000 simulated drafts 🧵\n\n🏈 {r1[0]['pos']} leads round 1: {r1[0]['rounds'][0]:.1f} a draft\n"
           f"🎯 QBs in round 1: {qb['rounds'][0]:.1f}, first one off at pick {qb['off'][1]} on average\n\nbigheadgm.com")
    reply = "5/5: the trenches. Every lineman's landing spot in our sims. Mock it yourself at bigheadgm.com"
    return [s1, s2, s3, s4, s5], txt[:280], reply, "positions"


def th_trades():
    sims = data("sims.json")
    T = sims["trades"]
    with open(os.path.join(HERE, "sim_trades.csv"), newline="", encoding="utf-8") as f:      # all 60 saved trades (sims.json keeps 25)
        top = [{"pick": int(t["pick"]), "round": int(t["round"]), "from": t["from"], "to": t["to"], "pct": float(t["pct"]),
                "player": t["player"], "pos": t["position"], "gave": t["gave"].split()} for t in csv.DictReader(f) if t.get("pick")]
    def mix(rows, skip_to=(), skip_players=()):
        """most common first, but every team (both sides) and every player shows up once"""
        out, teams, names = [], set(), set(skip_players)
        for t in rows:
            if t["to"] in skip_to or {t["to"], t["from"]} & teams or t["player"] in names:
                continue
            teams |= {t["to"], t["from"]}; names.add(t["player"]); out.append(t)
        return out[:8]
    r1 = mix([t for t in top if t["round"] == 1])
    hi = max([t["pct"] for t in top] + [1])
    def trow(i, t):
        return (c_rk(i + 1) + c_team(t["to"]) + c_who(f'#{t["pick"]} from {short(t["from"])}', f'gives {", ".join("#" + str(g) for g in t["gave"])} · takes {t["player"]} ({t["pos"]})') +
                c_bar(t["pct"] / hi, "", 200) + c_num(f'{t["pct"]:.0f}%'))
    s1 = page("2027 NFL Draft · Trades · 1/5", "THE <em>TRADE MACHINE</em>", f"The top trade-ups in {sims['sims']:,} simulated drafts, with a different team in every deal.",
              cards([(f"{T['per_draft']:.1f}", "trades per draft"), (f"{T['r1']:.1f}", "round 1 trades per draft"), (len({t['to'] for t in top}), "teams trading up")]) +
              table(["#", "Moves up", "Deal", "How often", ">"], [trow(i, t) for i, t in enumerate(r1[:8])]), sims_note())
    def agg(key):
        d = {}
        for t in top:
            d[t[key]] = d.get(t[key], 0) + t["pct"]
        return sorted(d.items(), key=lambda x: -x[1])[:10]
    def arows(lst, lab):
        h = lst[0][1] if lst else 1
        return [c_rk(i + 1) + c_team(k) + c_bar(v / h, "", 340) + c_num(f'{v:.0f}') for i, (k, v) in enumerate(lst)]
    s2 = page("2027 NFL Draft · Trades · 2/5", "MOST LIKELY TO <em>TRADE UP</em>", "Teams ranked by how often they move up in our sims (sum of each trade's % of drafts).",
              table(["#", "Team", "Trade-up score", ">Score"], arows(agg("to"), "")), sims_note())
    s3 = page("2027 NFL Draft · Trades · 3/5", "MOST LIKELY TO <em>TRADE DOWN</em>", "Teams that most often sell their pick for extra picks in our sims.",
              table(["#", "Team", "Trade-down score", ">Score"], arows(agg("from"), "")), sims_note())
    pl = agg("player")
    h = pl[0][1] if pl else 1
    s4 = page("2027 NFL Draft · Trades · 4/5", "WORTH <em>MOVING UP</em> FOR", "The prospects teams trade up for most often in our sims.",
              table(["#", "Prospect", "Trade-up score", ">Score"], [c_rk(i + 1) + c_who(k, next((f'{t["pos"]}' for t in top if t["player"] == k), "")) + c_bar(v / h, "", 340) + c_num(f'{v:.0f}')
                                                                     for i, (k, v) in enumerate(pl)]), sims_note())
    shown = {t["to"] for t in r1}
    later = mix(top, shown, {t["player"] for t in r1}) or mix(top, shown)
    s5 = page("2027 NFL Draft · Trades · 5/5", "MORE <em>DEALS</em>", "Trade-ups by teams that weren't on the first slide.",
              table(["#", "Moves up", "Deal", "How often", ">"], [trow(i, t) for i, t in enumerate(later)]), sims_note())
    t0 = r1[0] if r1 else top[0]
    txt = (f"The trade machine: what 1,000 simulated drafts say about trades 🧵\n\n🔁 {T['per_draft']:.1f} trades per draft, {T['r1']:.1f} in round 1\n"
           f"📈 Most common: {short(t0['to'])} up to #{t0['pick']} for {t0['player']} ({t0['pct']:.0f}%)\n\nbigheadgm.com")
    reply = "5/5: more deals from the sims. Try trading up yourself in a mock at bigheadgm.com"
    return [s1, s2, s3, s4, s5], txt[:280], reply, "trades"


def th_team_targets():
    sims = data("sims.json")
    import sim_targets
    mine = sim_targets.early_targets()          # what each team ends up with, trades included (slots would credit other teams' trade-ups to it)
    seen, firsts = set(), []
    for s in sims["slots"]:
        if s["round"] == 1 and s["team"] not in seen:
            seen.add(s["team"]); firsts.append(dict(s, top=mine[s["team"]]))
    def rows(lst):
        out = []
        for s in lst:
            tp = s["top"][:3]
            a = tp[0] if tp else ["—", "", 0]
            rest = " · ".join(f"{n} {p:.0f}%" for n, _, p in tp[1:])
            out.append(c_rk(s["pick"]) + c_team(s["team"]) + c_who(f"{a[0]} ({a[1]})", rest) + c_bar(a[2] / 100, "", 180) + c_num(f"{a[2]:.0f}%"))
        return out
    heads = ["Has", "Team", "Most likely pick · next two", "How often", ">"]
    slides = []
    chunks = [firsts[i:i + 8] for i in range(0, min(len(firsts), 32), 8)]
    for k, ch in enumerate(chunks[:4], 1):
        slides.append(page(f"2027 NFL Draft · Team targets · {k}/5", f"WHO EVERY TEAM <em>TAKES</em>", f"Who each team ends up with most often in {sims['sims']:,} simulated drafts, trades included, and the next two.",
                           table(heads, rows(ch)), sims_note()))
    sure = sorted(firsts, key=lambda s: -(s["top"][0][2] if s["top"] else 0))[:10]
    slides.append(page("2027 NFL Draft · Team targets · 5/5", "THE <em>SURE THINGS</em>", "The team and player matches our sims are most certain about, trades included.", table(heads, rows(sure)), sims_note()))
    while len(slides) < 5:
        slides.insert(-1, slides[0])
    s0 = sure[0]
    txt = (f"Who every team takes in round 1, from 1,000 simulated drafts 🧵\n\n🔒 Surest pick: {short(s0['team'])} → {s0['top'][0][0]} ({s0['top'][0][2]:.0f}%)\n"
           f"Find your team inside 👇\n\nbigheadgm.com")
    reply = f"5/5: the sure things. Disagree? Run your own mock at bigheadgm.com"
    return slides, txt[:280], reply, "team_targets"


def th_startsit():
    import fantasy
    p = fantasy.weekly_picks(per_pos=5, fill=5)      # 5 starts + 5 sits per position fills the slide
    wk = p["week"]
    note = f"PPR projections · Week {wk} · {today()}"
    def rows(lst, call):
        out = []
        for r in lst:
            d = r["proj"] - r["avg"]
            m = (r["m"] - 1) * 100
            out.append(f'<td><span class="team" style="background:{"#1E7A4A" if call == "start" else "#8A2F27"}">{call.upper()}</span></td>' +
                       c_who(r["n"], f'{r["p"]} · {FF.get(r["t"], r["t"])} vs {FF.get(r["opp"], r["opp"])}') +
                       c_bar(min(r["proj"], 30) / 30, f'matchup {m:+.0f}%', 240, "linear-gradient(90deg,#1E9E5A,#3DDC84)" if call == "start" else "linear-gradient(90deg,#B8463A,#FF7A6B)") +
                       c_num(f'{r["proj"]:.1f}') + c_num(f'{r["avg"]:.1f}') + c_num(f'<span class="{"up" if d >= 0 else "down"}">{d:+.1f}</span>'))
        return out
    heads = ["", "Player", "Projection", ">Proj", ">Usual", ">Diff"]
    slides = []
    for k, (pos, nm) in enumerate((("QB", "QBS"), ("RB", "RBS"), ("WR", "WRS"), ("TE", "TES")), 1):
        st, si = p["start"].get(pos, [])[:5], p["sit"].get(pos, [])[:5]
        slides.append(page(f"Fantasy · Week {wk} · {k}/5", f"START/SIT: <em>{nm}</em>", f"Week {wk} at {pos}: who our projections like above their usual, and who they don't.",
                           table(heads, rows(st, "start") + rows(si, "sit")), note))
    allr = [(r, "start") for v in p["start"].values() for r in v] + [(r, "sit") for v in p["sit"].values() for r in v]
    jumps = sorted(allr, key=lambda x: -abs(x[0]["proj"] - x[0]["avg"]))[:10]
    slides.append(page(f"Fantasy · Week {wk} · 5/5", "BIGGEST <em>SWINGS</em>", "The biggest gaps between this week's projection and a player's usual output.",
                       table(heads, [rows([r], c)[0] for r, c in jumps]), note))
    j = jumps[0][0]
    txt = (f"Week {wk} start/sit, by the numbers 🧵\n\n📈 Biggest swing: {j['n']}, projected {j['proj']:.1f} vs his usual {j['avg']:.1f}\n"
           f"QBs, RBs, WRs and TEs inside.\n\nbigheadgm.com")
    reply = f"5/5: the biggest swings of Week {wk}. Every projection, every scoring format at bigheadgm.com"
    return slides, txt[:280], reply, "startsit"


def sunday_rows():
    """everyone in today's games with a projection, and the week"""
    import fantasy
    ros = fantasy.rest_of_season()
    wk = ros["from"]
    played = fantasy.week_points(wk)[1]
    rows = []
    for r in ros["players"]:
        w, opp, m, a, q = r["sched"][0]
        if w != wk or not opp or r["g"] < 4 or r["t"] in played or r["p"] not in ("QB", "RB", "WR", "TE"):
            continue
        if a == 0 or r["out"]:
            continue
        rows.append(dict(r, opp=opp, m=m, proj=r["ppg"]["ppr"] * m * a * q, avg=r["ppg"]["ppr"]))
    for pos in ("QB", "RB", "WR", "TE"):
        for i, r in enumerate(sorted((x for x in rows if x["p"] == pos), key=lambda x: -x["avg"]), 1):
            r["rank"] = i
    return rows, wk


def th_sunday_fantasy():
    """Sunday-morning fantasy cheat sheet for TikTok: today's projections, matchups, sleepers, injuries (PPR)"""
    rows, wk = sunday_rows()
    STARTER = {"QB": 14, "RB": 30, "WR": 36, "TE": 12}
    note = f"PPR projections · Week {wk} · check inactives before kickoff · {today()}"
    def prow(i, r, extra=None):
        mt = (r["m"] - 1) * 100
        return (c_rk(i + 1) + c_who(r["n"], f'{r["p"]}{r["rank"]} · {FF.get(r["t"], r["t"])} vs {FF.get(r["opp"], r["opp"])}') +
                c_bar(min(r["proj"], 32) / 32, extra or f"matchup {mt:+.0f}% vs average", 260) + c_num(f'{r["proj"]:.1f}') + c_num(f'{r["avg"]:.1f}'))
    heads = ["#", "Player", "Today", ">Proj", ">Usual"]
    top = sorted(rows, key=lambda r: -r["proj"])[:12]
    s1 = page(f"Fantasy · Week {wk} · 1/5", f"SUNDAY <em>TOP 12</em>", "The highest PPR projections for today's games, every position.", table(heads, [prow(i, r) for i, r in enumerate(top)]), note)
    starters = [r for r in rows if r["rank"] <= STARTER[r["p"]]]
    smash = sorted(starters, key=lambda r: -r["m"])[:10]
    s2 = page(f"Fantasy · Week {wk} · 2/5", "SMASH <em>SPOTS</em>", "Starters with the softest matchups today: how many more fantasy points the defense gives up than average.",
              table(heads, [prow(i, r) for i, r in enumerate(smash)]), note)
    tough = sorted(starters, key=lambda r: r["m"])[:10]
    s3 = page(f"Fantasy · Week {wk} · 3/5", "TOUGH <em>SPOTS</em>", "Starters facing the stingiest defenses today. Lower the expectations, not always the lineup.",
              table(heads, [prow(i, r) for i, r in enumerate(tough)]), note)
    sleep = sorted([r for r in rows if r["rank"] > STARTER[r["p"]] and r["m"] >= 1.0], key=lambda r: -r["proj"])[:10]
    s4 = page(f"Fantasy · Week {wk} · 4/5", "SUNDAY <em>SLEEPERS</em>", "Not usual starters, but today's matchup puts them on the radar for deep leagues and bye-week holes.",
              table(heads, [prow(i, r) for i, r in enumerate(sleep)]), note)
    games = {}
    for r in rows:
        k = tuple(sorted((r["t"], r["opp"])))
        games.setdefault(k, []).append(r)
    gl = sorted(games.items(), key=lambda kv: -sum(x["proj"] for x in sorted(kv[1], key=lambda x: -x["proj"])[:8]))[:8]
    hi = max([sum(x["proj"] for x in sorted(v, key=lambda x: -x["proj"])[:8]) for _, v in gl] + [1])
    grow = []
    for i, ((a, b), v) in enumerate(gl):
        best = sorted(v, key=lambda x: -x["proj"])
        tot = sum(x["proj"] for x in best[:8])
        grow.append(c_rk(i + 1) + c_who(f"{FF.get(a, a)} vs {FF.get(b, b)}", " · ".join(f'{x["n"].split()[-1]} {x["proj"]:.0f}' for x in best[:3])) +
                    c_bar(tot / hi, "", 280) + c_num(f"{tot:.0f}"))
    s5 = page(f"Fantasy · Week {wk} · 5/5", "BEST <em>FANTASY GAMES</em>", "Today's games ranked by the projected PPR points of the top 8 fantasy players in each one, with the 3 best.",
              table(["#", "Game", "Fantasy firepower", ">Points"], grow), note)
    t, sm = top[0], smash[0]
    txt = (f"Week {wk} Sunday cheat sheet 🏈\n\n🔥 Top projection: {t['n']} ({t['proj']:.1f} PPR)\n🎯 Smash spot: {sm['n']} vs the {FF.get(sm['opp'], sm['opp'])}\n"
           f"💤 Sleeper: {sleep[0]['n'] if sleep else '—'}\n\nbigheadgm.com")
    return [s1, s2, s3, s4, s5], txt, "", "sunday_fantasy"


TITLES = {"fantasy_weekend": "FANTASY WEEKEND", "draft_order": "THE DRAFT ORDER", "positions": "POSITION RUNS", "trades": "THE TRADE MACHINE",
          "team_targets": "WHO EVERY TEAM TAKES", "startsit": "START / SIT", "simvsexperts": "SIMS VS. EXPERTS", "sunday_fantasy": "SUNDAY CHEAT SHEET"}
TAGS = {"fantasy_weekend": "#fantasyfootball #NFL #fantasy", "sunday_fantasy": "#fantasyfootball #fantasyfootballadvice #NFL #NFLSunday", "startsit": "#fantasyfootball #startsit #NFL"}

THEMES = {"fantasy_weekend": th_fantasy_weekend, "draft_order": th_draft_order, "positions": th_positions, "trades": th_trades,
          "team_targets": th_team_targets, "startsit": th_startsit, "simvsexperts": th_simvsexperts,
          "sunday_fantasy": th_sunday_fantasy}
# made at 5 AM ET: fantasy weekend on Tuesday (Monday's score update is in), draft order on Wednesday (Tuesday's weekly update is in)
BY_DAY = {0: "positions", 1: "fantasy_weekend", 2: "draft_order", 3: "trades", 4: "team_targets", 5: "startsit", 6: "simvsexperts"}

EXTRA_CSS = """
.bl { font: 600 15px Mont; color: #A8998A; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 340px; }
.cards { grid-template-columns: repeat(3, 1fr); }
"""


def render(htmls, base):
    from playwright.sync_api import sync_playwright
    out = []
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={"width": 1200, "height": 1500}, device_scale_factor=0.9)  # saves 1080x1350: TikTok allows max 1080 px
        for i, h in enumerate(htmls, 1):
            tmp = f"{base}-{i}.html"
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(h.replace("</style>", EXTRA_CSS + "</style>", 1))
            pg.goto("file://" + tmp); pg.wait_for_timeout(250)
            over = pg.evaluate("document.querySelector('.foot').getBoundingClientRect().bottom > 1500 || document.querySelector('table, .cards') && document.querySelector('.foot').getBoundingClientRect().top < [...document.querySelectorAll('table, .cards')].pop().getBoundingClientRect().bottom")
            if over:
                print(f"WARNING: slide {i} runs into the footer")
            jpg = f"{base}-{i}.jpg"
            pg.screenshot(path=jpg, type="jpeg", quality=86)
            os.remove(tmp); out.append(jpg)
        b.close()
    return out


def publish(files):
    """copy to docs/x/ so they're public at bigheadgm.com/x/<name>; keep the last 7 days there"""
    import glob
    import shutil
    dst = os.path.join(DOCS, "x")
    os.makedirs(dst, exist_ok=True)
    cutoff = (datetime.date.today() - datetime.timedelta(days=7)).isoformat()
    for f in glob.glob(os.path.join(dst, "*.jpg")) + glob.glob(os.path.join(dst, "*.mp4")) + glob.glob(os.path.join(dst, "*.txt")):
        if os.path.basename(f)[:10] < cutoff:
            os.remove(f)
    urls = []
    for f in files:
        shutil.copy(f, dst)
        urls.append("https://bigheadgm.com/x/" + os.path.basename(f))
    return urls


# ---------------- vertical video for TikTok / Instagram Reels / YouTube Shorts ----------------
SOUND_DIR = os.path.normpath(os.path.join(HERE, "..", "social_sound"))   # Big Head GM's own beat (make_beat.py); only original audio goes here
SECS = 5.0                                                                 # per slide


# The Short is drawn for a phone screen, not shrunk from the X picture. Phones are taller than 9:16, so TikTok,
# Reels and Shorts fill the height and cut ~120 px off each side; their buttons sit on the right and the account name
# at the bottom. So the slide lives in a panel centred in the frame (x 170-910, y 400-1500) with big text, only the columns and rows
# that fit, and the rows slide in one by one.
VW, VH = 740, 1100
VX, VY = (1080 - 740) // 2, 400            # centred in the frame
VERT_CSS = """
body { width: 740px !important; height: 1100px !important; background: transparent !important; }
body::before, body::after { display: none !important; }
.wrap { padding: 34px 30px 26px !important; justify-content: center !important; }
.foot { margin-top: 40px !important; }
.kick { font-size: 19px !important; }
h1 { font-size: 74px !important; line-height: .98 !important; margin: 10px 0 10px !important; }
.dek { font-size: 23px !important; line-height: 1.32 !important; }
table { margin-top: 14px !important; border-spacing: 0 8px !important; }
th { font-size: 14px !important; }
td { padding: 13px 10px !important; font-size: 24px !important; }
.rk { font-size: 38px !important; width: 52px !important; }
.nm b { font-size: 28px !important; white-space: normal !important; line-height: 1.12 !important; }
.nm span { font-size: 17px !important; line-height: 1.3 !important; display: block; margin-top: 3px; }
.num { font-size: 28px !important; }
.team { font-size: 18px !important; padding: 5px 10px !important; }
.legend, .bl { display: none !important; }
.cards { grid-template-columns: 1fr 1fr !important; }
.card b { font-size: 58px !important; } .card span { font-size: 20px !important; }
.foot { height: 52px !important; font-size: 16px !important; } .foot > span { display: none; }
.foot b { font-size: 26px !important; margin-left: auto; }
.vr { opacity: 0; }
"""
FIT_JS = """() => {
  const t = document.querySelector('table'), lim = document.querySelector('.foot').getBoundingClientRect().top - 6;
  let items = [];
  if (t) {
    const rows = [...t.rows], n = rows[0].cells.length;
    const hide = (i) => rows.forEach((r) => { if (r.cells[i]) r.cells[i].style.display = 'none'; });
    for (let i = n - 1; i >= 0; i--) if (rows.slice(1).some((r) => r.cells[i] && r.cells[i].querySelector('.rng'))) hide(i);
    for (let i = n - 1; t.scrollWidth > 682 && i > 2; i--) hide(i);
    let cut = false;
    rows.slice(1).forEach((r, k) => { if (cut || k >= 8 || r.getBoundingClientRect().bottom > lim) { r.style.display = 'none'; cut = true; } });
    items = rows.slice(1).filter((r) => r.style.display !== 'none');
  } else items = [...document.querySelectorAll('.card, .means li')];
  items.forEach((el, k) => { el.classList.add('vr'); el.dataset.vr = k; });
  return items.length;
}"""
STEP_JS = """([k, s]) => {
  document.querySelectorAll('[data-vr]').forEach((el) => {
    const i = +el.dataset.vr, p = i < k ? 1 : i === k ? s : 0;
    el.style.opacity = p; el.style.transform = `translateX(${(1 - p) * (1 - p) * 90}px)`;
  });
}"""


def vertical_frames(htmls, base):
    """For each slide: the PNG frames of its rows sliding in, one by one (3 frames a row), at 820x1220."""
    from playwright.sync_api import sync_playwright
    out = []
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={"width": VW, "height": VH})
        for i, h in enumerate(htmls, 1):
            tmp = f"{base}-v{i}.html"
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(h.replace("</style>", EXTRA_CSS + VERT_CSS + "</style>", 1))
            pg.goto("file://" + tmp); pg.wait_for_timeout(250)
            n = pg.evaluate(FIT_JS)
            frames = []
            for k in range(n + 1):
                for s in ((0.35, 0.7, 1.0) if k < n else (1.0,)):
                    pg.evaluate(STEP_JS, [k if k < n else n, s])
                    fp = f"{base}-v{i}-{len(frames):03d}.png"
                    pg.screenshot(path=fp, omit_background=True)
                    frames.append(fp)
            os.remove(tmp)
            out.append(frames)
        b.close()
    return out


def make_video(htmls, base, out, theme_title, audio=None, kicker="DAILY DATA", kcolor=(242, 169, 59)):
    """5 slides -> a full-frame 1080x1920 video: header, a progress bar that fills, each slide's rows sliding in, then a hold"""
    import glob
    import shutil
    import subprocess
    from PIL import Image, ImageDraw, ImageFont
    if audio is None:
        found = sorted(glob.glob(os.path.join(SOUND_DIR, "*")))
        audio = found[0] if found else None
    W, H = 1080, 1920
    L, R = VX, VX + VW
    cx = (L + R) // 2
    anton = ImageFont.truetype(f"{FONTS}/anton/Anton-Regular.ttf", 78)
    mont = ImageFont.truetype(f"{FONTS}/montserrat/Montserrat[wght].ttf", 28)
    try:
        mont.set_variation_by_axes([800])
    except Exception:
        pass
    tmpdir = out + ".parts"
    os.makedirs(tmpdir, exist_ok=True)
    frames = vertical_frames(htmls, os.path.join(tmpdir, "s"))
    N = len(frames)
    seg = (R - L - (N - 1) * 10) / N
    import numpy as np
    yy, xx = np.mgrid[0:H, 0:W]
    glow = np.exp(-(((xx - cx) / 620.0) ** 2 + ((yy - 260) / 520.0) ** 2))      # warm light behind the header
    base = np.stack([14 + 34 * glow, 11 + 18 * glow, 11 + 6 * glow], -1).astype("uint8")
    clips = []
    for i, fr in enumerate(frames):
        bg = Image.fromarray(base.copy())
        d = ImageDraw.Draw(bg, "RGBA")
        for y in range(0, H, 48):                                          # the faint grid of the site
            d.line([(0, y), (W, y)], fill=(255, 220, 180, 9))
        for x in range(0, W, 48):
            d.line([(x, 0), (x, H)], fill=(255, 220, 180, 9))
        tw = mont.getlength(kicker) + 30                                    # brand pill
        d.rounded_rectangle([cx - tw / 2 - 18, 178, cx + tw / 2 + 18, 226], 24, fill=(0, 0, 0, 120), outline=kcolor + (160,), width=2)
        d.ellipse([cx - tw / 2 - 2, 196, cx - tw / 2 + 10, 208], fill=kcolor)
        d.text((cx + 10, 202), kicker, font=mont, fill=kcolor, anchor="mm")
        tf = anton
        while tf.getlength(theme_title) > R - L and tf.size > 40:
            tf = ImageFont.truetype(f"{FONTS}/anton/Anton-Regular.ttf", tf.size - 4)
        d.text((cx, 290), theme_title, font=tf, fill=(255, 244, 226), anchor="mm")
        for k in range(N):                                                  # progress: which slide of N
            x = L + k * (seg + 10)
            d.rounded_rectangle([x, 352, x + seg, 360], 4, fill=(242, 169, 59) if k < i else (70, 58, 50))
        d.rounded_rectangle([L - 14, VY - 16, R + 14, VY + VH + 16], 30, fill=(20, 16, 15, 235), outline=(242, 169, 59, 70), width=2)   # the panel
        d.rounded_rectangle([cx - 60, VY - 17, cx + 60, VY - 12], 3, fill=(242, 169, 59))
        bgp = os.path.join(tmpdir, f"bg{i}.png")
        bg.save(bgp)
        lst = os.path.join(tmpdir, f"l{i}.txt")                            # 0.35 s of the header alone, rows at 30 fps, then the hold
        used = 0.35 + (len(fr) - 1) / 30
        with open(lst, "w") as fl:
            fl.write(f"file '{fr[0]}'\nduration 0.35\n")
            for f in fr[1:-1]:
                fl.write(f"file '{f}'\nduration {1 / 30:.5f}\n")
            fl.write(f"file '{fr[-1]}'\nduration {max(1.0, SECS - used):.3f}\nfile '{fr[-1]}'\n")
        x0 = L + i * (seg + 10)
        clip = os.path.join(tmpdir, f"c{i}.mp4")
        tmpc = clip + ".tmp.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "30", "-loop", "1", "-i", bgp, "-f", "concat", "-safe", "0", "-i", lst,
                        "-filter_complex",
                        f"[1:v]fps=30,format=rgba[s];[0:v][s]overlay=x={VX}:y={VY}:shortest=0,"
                        f"drawbox=x={x0:.0f}:y=352:w='max(2,{seg:.0f}*min(1,t/{SECS}))':h=8:color=0xF2A93B:t=fill,format=yuv420p[v]",
                        "-map", "[v]", "-t", str(SECS), "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", tmpc], check=True)
        os.replace(tmpc, clip)
        clips.append(clip)
    lst = os.path.join(tmpdir, "list.txt")
    with open(lst, "w") as fl:
        fl.writelines(f"file '{c}'\n" for c in clips)
    silent = os.path.join(tmpdir, "joined.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", silent], check=True)
    total = SECS * len(clips)
    if audio:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-stream_loop", "-1", "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                        "-af", f"afade=t=in:d=0.3,afade=t=out:st={total - 1.5}:d=1.5", "-c:a", "aac", "-b:a", "192k", "-t", str(total), "-movflags", "+faststart", out], check=True)
    else:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-c:v", "copy", "-c:a", "aac",
                        "-t", str(total), "-movflags", "+faststart", out], check=True)
    shutil.rmtree(tmpdir)
    return out, bool(audio)



QUIZ_CAP = {"positions": "We ran the 2027 NFL Draft 1,000 times. 3 questions about which positions go first.",
            "draft_order": "3 questions about the 2027 NFL Draft order right now.", "trades": "We ran the 2027 NFL Draft 1,000 times. 3 questions about who makes a trade.",
            "team_targets": "We ran the 2027 NFL Draft 1,000 times. Can you guess who 3 teams take?", "simvsexperts": "1,000 simulated drafts vs. the experts. 3 questions.",
            "fantasy_weekend": "Did you watch this week's games? 3 fantasy questions.", "startsit": "Start him or sit him? 4 players."}


def talk_video(name, out):
    """The voiced version (talk/): the data as a quiz, or Sunday's cheat sheet. None if it can't be made: the old slides video never goes out (Topher, Dec 28)."""
    try:
        from talk import engine, formats
        lines, team, nk = formats.sunday(*sunday_rows()) if name == "sunday_fantasy" else formats.quiz(name)
        print(f"VOICED: {engine.make(lines, out, team, nk):.0f} seconds")
        return out, True
    except Exception as e:
        print(f"VIDEO-FAILED: no video was made ({type(e).__name__}: {e}). Don't post to TikTok, Instagram or YouTube today; X still gets the pictures. Put this line in the report.")
        return None


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    name = args[0] if args else BY_DAY[datetime.date.today().weekday()]
    os.makedirs(OUT, exist_ok=True)
    slides, txt, reply, sl = THEMES[name]()
    base = os.path.join(OUT, f"{datetime.date.today():%Y-%m-%d}-{sl}")
    files = render(slides, base)
    social = txt                                      # TikTok / Instagram / YouTube caption starts from this
    txt = txt.replace(" 🧵", "") + "\n📱 Big Head GM is on the App Store: " + APP_STORE   # X: one post with images 1-4
    with open(base + ".txt", "w", encoding="utf-8") as f:
        f.write(txt + "\n")
    print("\n".join(files)); print("POST:", txt)
    n = x_len(txt)
    print(f"post: {n} characters as X counts them" + ("  (over X's 280 limit!)" if n > 280 else ""))
    vid = None
    if "--video" in sys.argv:
        voiced = talk_video(name, base + ".mp4")
        vid, has_sound = voiced or (None, False)
        if voiced and name in QUIZ_CAP:                  # never give away the answers
            social = f"{QUIZ_CAP[name]} How many can you get? Comment your score 👇\n\nbigheadgm.com"
        cap = social.replace(" 🧵", "").replace("bigheadgm.com", "Full data at bigheadgm.com") + "\n\n" + TAGS.get(name, "#NFLDraft #NFL #mockdraft")
        with open(base + "-caption.txt", "w", encoding="utf-8") as f:
            f.write(cap + "\n")
        print("VIDEO:", vid, "(with sound)" if has_sound else "(no sound file in social_sound/, silent)")
    if "--publish" in sys.argv:
        print("URLS:", " ".join(publish(files + ([vid] if vid else []) + [base + ".txt"])))
