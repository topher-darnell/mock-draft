"""Daily data posts for X: one data-heavy image (1200x1500, 4:5) plus the post text, from the site's own data.

    python3 x_daily.py                 today's theme (by weekday), saved to ../x_posts/<date>-<theme>.png and .txt
    python3 x_daily.py simvsexperts    a specific theme

Themes (weekday): Mon fantasy_weekend · Tue draft_order · Wed positions · Thu trades · Fri team_targets · Sat startsit · Sun simvsexperts.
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


# ---------------- themes: each returns (html, post text, slug) ----------------

def simvsexperts():
    """top 15 on the big board: where they go in 1,000 simulated drafts (range + average) vs the expert average"""
    sims = data("sims.json")["sims"]
    tint = tints()
    ps = [p for p in data("players.json") if p.get("adp")][:12]
    top = 32.0
    hi = max(min(p["adp"]["max"], top) for p in ps)
    scale = int(max(hi, 16))
    rows = ""
    for p in ps:
        a, e = p["adp"], p.get("expert") or {}
        x = lambda v: f"{min(v, scale) / scale * 100:.1f}%"
        mn, mx = a["min"], min(a["max"], scale)
        gap = (e.get("avg") - a["avg"]) if e.get("avg") else None
        gtxt = "—" if gap is None else f'<span class="{"hot" if abs(gap) >= 2 else "dim"}">{gap:+.1f}</span>'
        rows += (f'<tr><td class="rk">{p["rank"]}</td>'
                 f'<td class="nm"><b>{esc(p["name"])}</b><span>{esc(p["position"])} · {esc(p["college"])}</span></td>'
                 f'<td><div class="rng"><div class="axis"></div><div class="bar" style="left:{x(mn)};width:calc({x(mx)} - {x(mn)})"></div>'
                 f'<div class="avg" style="left:{x(a["avg"])}"></div>'
                 + (f'<div class="exp" style="left:{x(e["avg"])}"></div>' if e.get("avg") else "") +
                 f'</div></td><td class="num">{a["avg"]:.1f}</td><td class="num">{e.get("avg", "—")}</td><td class="num">{gtxt}</td>'
                 f'<td><span class="team" style="background:{tint.get(a.get("team"), "#333")}">{esc(short(a.get("team", "")))}</span>'
                 f' <span class="num" style="font-size:18px">{a.get("teamPct", 0):.0f}%</span></td></tr>')
    body = (f'<div class="legend"><span><i class="lg-bar"></i>Range in {sims:,} sims (picks 1–{scale})</span><span><i class="lg-avg"></i>Sim average</span>'
            f'<span><i class="lg-exp"></i>Expert average</span><span class="hot">Orange gap = 2+ picks apart</span></div>'
            f'<table><tr><th>#</th><th>Prospect</th><th>Where he goes</th><th style="text-align:right">Sims</th><th style="text-align:right">Exp</th>'
            f'<th style="text-align:right">Exp−Sim</th><th>Most likely</th></tr>{rows}</table>')
    big = max((p for p in ps if (p.get("expert") or {}).get("avg")), key=lambda p: abs(p["expert"]["avg"] - p["adp"]["avg"]))
    gap = big["expert"]["avg"] - big["adp"]["avg"]
    lock = max(ps, key=lambda p: p["adp"].get("teamPct", 0))
    txt = (f"1,000 simulated drafts vs the experts: where the top 12 on our board really go.\n\n"
           f"🔒 Biggest lock: {lock['name']} to the {short(lock['adp']['team'])} in {lock['adp']['teamPct']:.0f}% of sims\n"
           f"⚖️ Biggest disagreement: {big['name']}, sims say pick {big['adp']['avg']:.1f}, experts say {big['expert']['avg']:.1f} "
           f"({'we have him higher' if gap > 0 else 'experts are higher'})\n\n"
           f"Run your own mock: bigheadgm.com")
    note = f"{sims:,} simulated drafts · {n_mocks()} expert mocks · {datetime.date.today():%b %-d, %Y}"
    return page("2027 NFL Draft · Data", "SIMS VS. <em>EXPERTS</em>", "The top 12 on our big board: every pick they landed at in 1,000 simulated drafts, "
                "our average, and where the experts' mocks have them.", body, note), txt, "simvsexperts"


THEMES = {"simvsexperts": simvsexperts}
BY_DAY = {6: "simvsexperts"}


def render(html_text, png):
    from playwright.sync_api import sync_playwright
    tmp = png.replace(".png", ".html")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(html_text)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={"width": 1200, "height": 1500}, device_scale_factor=1.5)
        pg.goto("file://" + tmp); pg.wait_for_timeout(300)
        pg.screenshot(path=png)
        b.close()
    os.remove(tmp)


if __name__ == "__main__":
    name = sys.argv[1] if len(sys.argv) > 1 else BY_DAY.get(datetime.date.today().weekday(), "simvsexperts")
    os.makedirs(OUT, exist_ok=True)
    h, txt, sl = THEMES[name]()
    base = os.path.join(OUT, f"{datetime.date.today():%Y-%m-%d}-{sl}")
    render(h, base + ".png")
    with open(base + ".txt", "w", encoding="utf-8") as f:
        f.write(txt + "\n")
    print(base + ".png"); print(txt); print(len(txt), "characters" + ("  (over X's 280 limit!)" if len(txt) > 280 else ""))
