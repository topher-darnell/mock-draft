"""
Builds the website's read-only pages from the data, so search engines can find them:

  docs/players/index.html        the full big board
  docs/players/<player>.html     one profile page per prospect
  docs/teams/index.html          all 32 teams
  docs/teams/<team>.html         one mock draft page per team
  docs/odds.html                 who goes #1: our simulations next to the betting odds
  docs/awards.html               2026 NFL award odds (MVP, OPOY, DPOY, rookies, coach), from award_odds.csv
  docs/games/*.html              the games hub and the two games (their code is games/*.js)
  docs/sitemap.xml, robots.txt   the list of pages for Google

Run it after export_json.py, from the mockdraft folder:
    python3 auto_mocks.py 1000 --save
    python3 export_json.py
    python3 build_pages.py

It reads docs/data/*.json plus sim_first.csv, sim_teams.csv, gm_info.csv and
market_odds.csv (the sportsbook odds, typed in by hand with their date and source).
"""

import csv
import datetime
import html
import json
import os
import re

import consensus
import expert_signal
import fantasy

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, "..", "docs"))
SITE = "https://bigheadgm.com/"
DRAFT_DATE = "April 29, 2027"
GM_V, SITE_JS_V = "7", "2"
AV_V = "2"   # docs/avatar.js + docs/gms/avatar-parts.*
# the stylesheet's version is its own fingerprint, so a changed style.css can never be served from an old cache
CSS_V = __import__("hashlib").md5(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "style.css"), "rb").read()).hexdigest()[:8]
CAREER_V = "88"
SAVES_V = "1"
GOATLE_V = "5"      # bump when games/goatle.js changes       # bump when games/saves.js changes     # bump when career.js changes
FRANCHISE_V = "59"   # bump when franchise-data.json or franchise.js changes       # bump with the files in index.html
ICON_V = "8"
TODAY = datetime.date.today()

POS_NAME = {"QB": "quarterback", "RB": "running back", "WR": "wide receiver", "TE": "tight end",
            "OT": "offensive tackle", "IOL": "interior offensive lineman", "EDGE": "edge rusher",
            "IDL": "interior defensive lineman", "LB": "linebacker", "CB": "cornerback", "S": "safety"}
POS_PLURAL = {"QB": "quarterbacks", "RB": "running backs", "WR": "wide receivers", "TE": "tight ends",
              "OT": "offensive tackles", "IOL": "interior offensive linemen", "EDGE": "edge rushers",
              "IDL": "interior defensive linemen", "LB": "linebackers", "CB": "cornerbacks", "S": "safeties"}
POS_ORDER = ["QB", "RB", "WR", "TE", "OT", "IOL", "EDGE", "IDL", "LB", "CB", "S"]
YEAR_NAME = {"RS Senior": "redshirt senior", "RS Junior": "redshirt junior", "RS Sophomore": "redshirt sophomore"}

# the site menu: a few groups that open into dropdowns. (href, label) or (group label, [(href, label)])
NAV_GROUPS = [
    ("", "Home"),
    ("Draft", [("?start=1", "Mock draft simulator"), ("contest.html", "Lock-your-mock contest 🔒"), ("players/", "Big board"), ("teams/", "Team mocks"), ("experts.html", "Expert mocks"),
               ("odds.html", "#1 pick odds"), ("insights.html", "1,000 drafts"), ("trade-machine.html", "Trade machine")]),
    ("Fantasy", [("fantasy.html", "Fantasy home"), ("fantasy-start-sit.html", "Start/sit"), ("fantasy-waiver-wire.html", "Waiver wire"),
                 ("fantasy-trade.html", "Trade analyzer"), ("fantasy-ros.html", "Rest-of-season rankings"), ("fantasy-draft.html", "Fantasy Mock Draft")]),
    ("my-team.html", "My Team"),
    ("Games", [("games/", "All games"), ("my-gm.html", "My GM & XP ⭐"), ("shop.html", "Shop 🪙"), ("games/franchise.html", "Franchise"), ("games/process.html", "The Process 🏈"), ("games/career.html", "Career"), ("games/goatle.html", "GOATle"),
               ("games/fantasle.html", "Fantasle"), ("games/prospectle.html", "Prospectle"), ("games/17-0.html", "17-0"),
               ("games/blitz.html", "Blitz"), ("games/juke.html", "Juke")]),
    ("Scores & News", [("scores.html", "Scores"), ("cfp.html", "College Football Playoff 🏈"), ("bets.html", "Best bets & parlays"), ("news.html", "News"), ("awards.html", "Award odds")]),
]
NAV_JS = ("<script data-nav>(function(){var n=document.currentScript.previousElementSibling;if(!n||n.dataset.ready)return;n.dataset.ready=1;"
          "function close(x){n.querySelectorAll('.nav-g[aria-expanded=true]').forEach(function(b){if(b!==x){b.setAttribute('aria-expanded','false');document.getElementById(b.getAttribute('aria-controls')).hidden=true;}});}"
          "n.querySelectorAll('.nav-g').forEach(function(b){b.addEventListener('click',function(e){e.stopPropagation();var m=document.getElementById(b.getAttribute('aria-controls')),open=b.getAttribute('aria-expanded')!=='true';close(b);"
          "b.setAttribute('aria-expanded',open?'true':'false');m.hidden=!open;if(open){var r=b.getBoundingClientRect(),w=m.offsetWidth,left=Math.max(8,Math.min(r.left,innerWidth-w-8));m.style.left=left+'px';m.style.top=(r.bottom+window.scrollY-n.getBoundingClientRect().top-window.scrollY+6)+'px';}});});"
          "document.addEventListener('click',function(e){if(!n.contains(e.target))close();});document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});"
          "var row=n.querySelector('.site-nav-row');if(row)row.addEventListener('scroll',function(){close();});addEventListener('resize',function(){close();});})();</script>")


def nav_current(path):
    """which menu link a page belongs to"""
    if path in ("index.html", ""):
        return ""
    for d, key in (("players/", "players/"), ("teams/", "teams/"), ("fantasy/", "fantasy.html")):
        if path.startswith(d):
            return key
    if path == "games/index.html":
        return "games/"
    if path == "fantasy-start-em-sit-em.html":
        return "fantasy-start-sit.html"
    return path


def nav_html(path, cur=None):
    """the site menu for a page at `path` (inside docs/)"""
    root = "../" * path.count("/")
    hrefs = {a for a, b in NAV_GROUPS if not isinstance(b, list)} | {h for a, b in NAV_GROUPS if isinstance(b, list) for h, _ in b}
    mine = nav_current(path)
    cur = mine if mine in hrefs or cur is None else cur
    href = lambda h: (root + h) if h else (root or "./")
    row, menus = [], []
    for i, (a, b) in enumerate(NAV_GROUPS):
        if isinstance(b, list):
            on = any(h == cur for h, _ in b)
            mid = f"nav-m{i}"
            row.append(f'<button type="button" class="nav-g{" on" if on else ""}" aria-expanded="false" aria-controls="{mid}">{esc(a)}<i aria-hidden="true"></i></button>')
            menus.append(f'<div class="nav-menu" id="{mid}" hidden>' + "".join(
                f'<a href="{href(h)}"' + (' aria-current="page"' if h == cur else "") + f">{esc(l)}</a>" for h, l in b) + "</div>")
        else:
            row.append(f'<a href="{href(a)}"' + (' aria-current="page"' if a == cur else "") + f">{esc(b)}</a>")
    return f'<nav class="site-nav" aria-label="Site"><div class="wrap site-nav-row">{"".join(row)}</div>{"".join(menus)}</nav>{NAV_JS}'


def refresh_navs():
    """put the same menu on every page, including the hand-made ones (home, 1,000 drafts, My Team...)"""
    pat = re.compile(r'<nav class="site-nav".*?</nav>(?:<script data-nav>.*?</script>)?', re.S)
    n = 0
    for dirpath, _dirs, files in os.walk(DOCS):
        for f in files:
            if not f.endswith(".html"):
                continue
            full = os.path.join(dirpath, f)
            rel = os.path.relpath(full, DOCS).replace(os.sep, "/")
            with open(full, encoding="utf-8") as fh:
                text = fh.read()
            if 'class="site-nav"' not in text:
                continue
            new = pat.sub(lambda m: nav_html(rel), text, count=1)
            if new != text:
                with open(full, "w", encoding="utf-8") as fh:
                    fh.write(new)
                n += 1
    return n


NAV = [("", "Home"), ("?start=1", "Mock draft"), ("players/", "Big board"), ("teams/", "Team mocks"), ("odds.html", "#1 pick odds"), ("awards.html", "Award odds"),
       ("experts.html", "Expert mocks"), ("insights.html", "1,000 drafts"), ("fantasy.html", "Fantasy"), ("my-team.html", "My Team"), ("games/", "Games"), ("scores.html", "Scores & News")]


# ---------- small helpers ----------

def esc(text):
    return html.escape(str(text), quote=True)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "").replace(".", "")).strip("-")


def read_csv(name):
    path = os.path.join(HERE, name)
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def read_json(name):
    with open(os.path.join(DOCS, "data", name), encoding="utf-8") as f:
        return json.load(f)


def ordinal(n):
    if 10 <= n % 100 <= 20:
        return f"{n}th"
    return f"{n}{ {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th') }"


def feet(h):
    parts = str(h or "").split("-")
    return f"{parts[0]}'{parts[1]}\"" if len(parts) == 2 else (h or "—")


def num(v):
    return f"{v:,}" if isinstance(v, int) else str(v)


def pct(v):
    return f"{round(v)}%"


def a_or_an(word):
    return "an" if word[0].lower() in "aeiou" else "a"


def american(prob):
    """a chance (0-100) as American odds, rounded the way sportsbooks show them"""
    p = max(0.5, min(99.5, prob)) / 100
    if p >= 0.5:
        return f"-{int(round(100 * p / (1 - p) / 5) * 5)}"
    raw = 100 * (1 - p) / p
    step = 5 if raw < 400 else 25 if raw < 1000 else 100 if raw < 5000 else 500
    return f"+{int(round(raw / step) * step)}"


def implied(odds):
    """American odds as a chance (0-100)"""
    n = int(str(odds).replace("+", ""))
    return 100 * (100 / (n + 100) if n > 0 else -n / (-n + 100))


def nice_date(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def write(path, text):
    full = os.path.join(DOCS, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(text)


# ---------- the shared page shell ----------

def page(path, title, description, body, crumbs=None, nav="", scripts=(), body_class="info-page", og_title=None):
    """path: where the page lives inside docs/. crumbs: [(label, path)] for the breadcrumb trail."""
    root = "../" * path.count("/")
    url = SITE + (path[:-len("index.html")] if path.endswith("index.html") else path)
    links = "".join(
        f'<a href="{(root + href) if href else (root or "./")}"'
        + (' aria-current="page"' if href == nav else "") + f">{esc(label)}</a>"
        for href, label in NAV)
    ld = ""
    trail = ""
    if crumbs:
        items = [("Big Head GM", "")] + crumbs
        ld = '<script type="application/ld+json">' + json.dumps({
            "@context": "https://schema.org", "@type": "BreadcrumbList",
            "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": label, "item": SITE + href}
                                for i, (label, href) in enumerate(items)]}) + "</script>"
        trail = '<nav class="pg-crumbs" aria-label="You are here">' + " <span>›</span> ".join(
            f'<a href="{root}{href or "./"}">{esc(label)}</a>' for label, href in [("Home", "")] + crumbs[:-1]) + \
            f' <span>›</span> <b>{esc(crumbs[-1][0])}</b></nav>'
    tags = "".join(f'\n  <script src="{root}{s}"></script>' for s in scripts)
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(description)}">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Big Head GM">
  <meta property="og:title" content="{esc(og_title or title)}">
  <meta property="og:description" content="{esc(description)}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{SITE}icons/og-image.jpg?v={ICON_V}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="manifest" href="{root}manifest.json?v=7">
  <link rel="apple-touch-icon" href="{root}icons/apple-touch-icon.png?v={ICON_V}">
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/png" sizes="32x32" href="{root}icons/favicon-32.png?v={ICON_V}">
  <meta name="theme-color" content="#10151C">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,600;0,700;0,900;1,900&family=Space+Grotesk:wght@600;700&display=swap">
  <link rel="stylesheet" href="{root}style.css?v={CSS_V}">
  {ld}
  <script>try{{var a=(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform())||(window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true||/[?&]intro\b/.test(location.search);if(a)document.documentElement.classList.add("in-app");if(a&&!sessionStorage.getItem("bhg-intro")){{document.documentElement.classList.add("intro-pending");setTimeout(function(){{document.documentElement.classList.remove("intro-pending")}},4000)}}}}catch(e){{}}</script>
</head>
<body class="{body_class}">

  <header class="site-header">
    <div class="wrap header-row">
      <a class="brand" href="{root or './'}" aria-label="Big Head GM home">
        <span class="brand-word">BIG HEAD <span>GM</span></span>
      </a>
      <a class="header-cta" href="{root}?start=1">Start <span class="cta-long">mock </span>draft</a>
    </div>
  </header>
  {nav_html(path, cur=nav)}

  <main class="wrap pg-main">
    {trail}
{body}
  </main>

  <footer class="site-footer">
    <div class="wrap footer-row">
      <a class="brand-word footer-word" href="{root}">BIG HEAD <span>GM</span></a>
      <div class="footer-text">
        <p><b>Big Head GM</b> · a free 2027 NFL mock draft simulator. <a href="{root}?start=1">Run your own mock</a><span class="app-link"> · <a href="{root}app.html">Get the app</a></span> · <a href="{root}privacy.html">Privacy</a> · <a href="{root}support.html">Support</a></p>
        <p>Big board: Pro Football Network consensus · Draft order: Tankathon · Team needs: NFL.com · Updated {TODAY.strftime('%B')} {TODAY.day}, {TODAY.year}</p>
        <p>Not affiliated with the NFL or any NFL team. Every GM is an original character.</p>
      </div>
    </div>
  </footer>

  {gd_tabs(root, path)}
  <script src="{root}avatar.js?v={AV_V}"></script>
  <script src="{root}gm.js?v={GM_V}"></script>
  <script src="{root}site.js?v={SITE_JS_V}"></script>
  <script src="{root}newsletter.js?v=1"></script>
  <script src="{root}getapp.js?v=17"></script>
  <script src="{root}appfeel.js?v=5"></script>{tags}
  <!-- Visit counter: GoatCounter (no cookies, no personal data). Stats: https://topherdarnell.goatcounter.com -->
  <script data-goatcounter="https://topherdarnell.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</body>
</html>
"""


def signup(src):
    """the "weekly mock in your inbox" box; newsletter.js turns it on"""
    return """<section class="nl" data-from="{src}" hidden>
      <h2>Get the weekly mock</h2>
      <p>One email a week: the new top 10, the biggest risers and fallers, and the #1 pick odds. Free, no spam, unsubscribe anytime.</p>
      <form class="nl-form" method="post">
        <label class="sr-only" for="nl-email-{src}">Email address</label>
        <input id="nl-email-{src}" type="email" name="email_address" placeholder="you@email.com" autocomplete="email" required>
        <button class="pg-button" type="submit">Sign up</button>
      </form>
      <p class="nl-note" role="status"></p>
    </section>""".replace("{src}", src)


def gm_tag(team, mood="neutral", size=44, cls="avatar"):
    """an empty tile that site.js fills with the team's GM"""
    return f'<span class="{cls}" data-gm="{esc(team)}" data-mood="{mood}" data-size="{size}"></span>'


# ---------- load everything ----------

players = read_json("players.json")
teams = read_json("teams.json")
order = read_json("draft_order.json")
sims = read_json("sims.json")
SIMS = f"{sims['sims']:,}"
gm_info = {r["team"]: r for r in read_csv("gm_info.csv")}
by_name = {p["name"]: p for p in players}
by_pos = {}
for p in players:
    by_pos.setdefault(p["position"], []).append(p)
for p in players:
    p["slug"] = slug(p["name"])
    p["pos_rank"] = by_pos[p["position"]].index(p) + 1
assert len({p["slug"] for p in players}) == len(players), "two players share a page name"
needs = {t["name"]: t["needs"] for t in teams}
team_names = sorted(needs)
round_of = {o["pick"]: o["round"] for o in order}
slots_by_team = {}
for s in sims["slots"]:
    slots_by_team.setdefault(s["team"], []).append(s)
MOCK_LIST = consensus.build()                       # [(slot, player)] for every pick, in order
MOCK = {s_["pick"]: p for s_, p in MOCK_LIST}
slots_by_team = {}                                   # our mock has trades, so a pick can belong to a new team
for s_, _p in MOCK_LIST:
    slots_by_team.setdefault(s_["team"], []).append(s_)
favorites = {}
for r in read_csv("sim_teams.csv"):
    favorites.setdefault(r["team"], []).append((r["name"], r["position"], float(r["pct"])))


def short(team):
    return gm_info.get(team, {}).get("short") or team.split(" ")[-1]


def player_link(name, root, text=None, cls=""):
    p = by_name.get(name)
    label = esc(text or name)
    c = f' class="{cls}"' if cls else ""
    return f'<a{c} href="{root}players/{p["slug"]}.html">{label}</a>' if p else label


def team_link(team, root, text=None):
    return f'<a href="{root}teams/{slug(team)}.html">{esc(text or team)}</a>'


def projection(p):
    """a short label and a sentence for where he's likely to go"""
    a = p.get("adp") or {}
    if not a.get("avg"):
        return "Undrafted", f"He went undrafted in all {SIMS} simulated drafts, so he projects as a priority free agent for now."
    avg = a["avg"]
    rnd = round_of.get(min(max(1, round(avg)), len(order)), 7)
    if a["pct"] < 50:
        label = "Late rounds"
    elif avg <= 5.5:
        label = "Top-5 pick"
    elif avg <= 10.5:
        label = "Top-10 pick"
    elif rnd == 1:
        label = "Round 1"
    else:
        label = f"Round {rnd}"
    often = "" if a["pct"] >= 100 else f" He was drafted in {a['pct']:g}% of them."
    text = (f"Across {SIMS} simulated drafts he came off the board at pick {avg:g} on average "
            f"(round {rnd}), as early as #{a['min']} and as late as #{a['max']}.{often}")
    return label, text


# ---------- stats, the same sets the player card uses ----------

def ratio(a, b, digits=1, scale=1):
    return f"{scale * a / b:.{digits}f}" if a and b else None


def stat_tiles(p):
    s = p.get("stats")
    if not s:
        return []
    g = s.get
    pos = p["position"]
    if pos == "QB":
        rows = [("Pass yds", g("pass_yds")), ("Pass TD", g("pass_td")), ("INT", g("pass_int")),
                ("Comp %", ratio(g("pass_cmp"), g("pass_att"), 1, 100)), ("Rush yds", g("rush_yds")), ("Rush TD", g("rush_td"))]
    elif pos == "RB":
        rows = [("Rush yds", g("rush_yds")), ("Rush TD", g("rush_td")), ("Yds/carry", ratio(g("rush_yds"), g("rush_att"))),
                ("Catches", g("rec")), ("Rec yds", g("rec_yds"))]
    elif pos in ("WR", "TE"):
        rows = [("Catches", g("rec")), ("Rec yds", g("rec_yds")), ("Rec TD", g("rec_td")),
                ("Yds/catch", ratio(g("rec_yds"), g("rec"))), ("Rush yds", g("rush_yds"))]
    elif pos in ("EDGE", "IDL"):
        rows = [("Sacks", g("sacks")), ("TFL", g("tfl")), ("Tackles", g("tackles")), ("INT", g("def_int")), ("PBU", g("pass_breakups"))]
    elif pos == "LB":
        rows = [("Tackles", g("tackles")), ("TFL", g("tfl")), ("Sacks", g("sacks")), ("INT", g("def_int")), ("PBU", g("pass_breakups"))]
    else:
        rows = [("INT", g("def_int")), ("PBU", g("pass_breakups")), ("Tackles", g("tackles")), ("TFL", g("tfl")), ("Sacks", g("sacks"))]
    return [(k, v) for k, v in rows if v is not None][:6]


def stat_sentence(p):
    s = p.get("stats")
    if not s:
        return ""
    g = s.get
    season = g("season", 2025)
    games = f" in {g('games')} games" if g("games") else ""
    pos = p["position"]
    first = p["name"].split(" ")[0]
    if pos == "QB" and g("pass_yds"):
        bits = [f"threw for {num(g('pass_yds'))} yards"]
        if g("pass_td") is not None:
            bits.append(f"{g('pass_td')} touchdowns")
        if g("pass_int") is not None:
            bits.append(f"{g('pass_int')} interceptions")
        line = bits[0] + (", " + " and ".join(bits[1:]) if len(bits) > 1 else "")
    elif pos == "RB" and g("rush_yds"):
        line = f"ran for {num(g('rush_yds'))} yards" + (f" and {g('rush_td')} touchdowns" if g("rush_td") is not None else "")
    elif pos in ("WR", "TE") and g("rec"):
        line = f"caught {g('rec')} passes for {num(g('rec_yds') or 0)} yards" + (f" and {g('rec_td')} touchdowns" if g("rec_td") is not None else "")
    elif g("tackles") or g("sacks") or g("def_int"):
        bits = []
        if g("tackles"):
            bits.append(f"{g('tackles'):g} tackles")
        if g("tfl"):
            bits.append(f"{g('tfl'):g} tackles for loss")
        if g("sacks"):
            bits.append(f"{g('sacks'):g} sacks")
        if g("def_int"):
            bits.append(f"{g('def_int')} interceptions")
        if not bits:
            return ""
        line = "had " + (", ".join(bits[:-1]) + " and " + bits[-1] if len(bits) > 1 else bits[0])
    else:
        return ""
    if s.get("note") == "so far":
        return f" This season ({season}), {first} has {re.sub(r'^(threw|ran|caught|had)', lambda m: {'threw': 'thrown', 'ran': 'run', 'caught': 'caught', 'had': 'had'}[m.group(1)], line)}{games}."
    return f" In {season}, {first} {line}{games}."


# ---------- player pages ----------

def player_page(p):
    root = "../"
    pos = p["position"]
    same = by_pos[pos]
    a = p.get("adp") or {}
    label, proj_text = projection(p)
    year = YEAR_NAME.get(p.get("year", ""), (p.get("year") or "").lower())
    size = f" He measures {feet(p['height'])} and {p['weight']} pounds." if p.get("height") and p.get("weight") else ""
    age = f" He will be {p['age']:.1f} years old on draft day ({DRAFT_DATE})." if p.get("age") else ""
    intro = (f"{p['name']} is {a_or_an(year or pos)} {year + ' ' if year else ''}{POS_NAME[pos]} from {p['college']}. "
             f"He is ranked #{p['rank']} on the 2027 NFL Draft big board and {ordinal(p['pos_rank'])} among "
             f"{len(same)} {POS_PLURAL[pos]}.{size}{age}{stat_sentence(p)}")

    facts = [("Big board", f"#{p['rank']}"), (f"{pos} rank", f"{p['pos_rank']} of {len(same)}"),
             ("Projection", label), ("Avg pick", f"{a['avg']:g}" if a.get("avg") else "Undrafted"),
             ("Height", feet(p.get("height"))), ("Weight", f"{p['weight']} lb" if p.get("weight") else "—"),
             ("Class", p.get("year") or "—"), ("Draft-day age", f"{p['age']:.1f}" if p.get("age") else "—")]
    facts_html = "".join(f"<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>" for k, v in facts)

    fit = ""
    if a.get("team"):
        t = a["team"]
        need_note = f" {pos} is one of the {short(t)}' top needs." if pos in needs.get(t, []) else ""
        fit = f"""
    <section class="pg-section">
      <h2 class="home-h2">Most likely team</h2>
      <a class="pg-fit" href="{root}teams/{slug(t)}.html">
        {gm_tag(t, "happy", 76)}
        <span class="pg-fit-text">
          <b>{esc(t)}</b>
          <span>Took him in {a['teamPct']:g}% of the drafts where he was picked.{esc(need_note)}</span>
          <span class="pg-go">See the {esc(short(t))} mock draft →</span>
        </span>
      </a>
    </section>"""

    tiles = stat_tiles(p)
    s = p.get("stats") or {}
    if tiles:
        bits = [f"{s['games']} games"] if s.get("games") else []
        if s.get("note"):
            bits.append(re.sub(r"^\d{4} at ", "at ", s["note"]))
        stats = f"""
    <section class="pg-section">
      <h2 class="home-h2">{s.get('season', 2025)} stats</h2>
      {f'<p class="in-note">{esc(" · ".join(bits))}</p>' if bits else ''}
      <dl class="pc-stats pg-stats">{''.join(f'<div><dt>{esc(k)}</dt><dd>{esc(num(v))}</dd></div>' for k, v in tiles)}</dl>
    </section>"""
        prev = p.get("stats_prev")
        ptiles = stat_tiles({**p, "stats": prev}) if prev else []
        if ptiles:
            stats += f"""
    <section class="pg-section">
      <h2 class="home-h2">{prev.get('season', 2025)} stats</h2>
      {f'<p class="in-note">{prev["games"]} games</p>' if prev.get("games") else ''}
      <dl class="pc-stats pg-stats">{''.join(f'<div><dt>{esc(k)}</dt><dd>{esc(num(v))}</dd></div>' for k, v in ptiles)}</dl>
    </section>"""
    elif pos in ("OT", "IOL"):
        stats = """
    <section class="pg-section">
      <h2 class="home-h2">Stats</h2>
      <p class="pg-text">Offensive linemen don't get box-score stats.</p>
    </section>"""
    else:
        stats = ""

    start = max(0, min(p["pos_rank"] - 4, len(same) - 8))
    peers = same[start:start + 8]
    peers_html = "".join(
        f'<li class="bb-row{" me" if q is p else ""}"><span class="bb-rank">{pos}{q["pos_rank"]}</span>'
        f'<span class="bb-text"><a class="bb-name" href="{q["slug"]}.html">{esc(q["name"])}</a>'
        f'<span class="bb-meta">{esc(q["college"])}</span></span><span class="bb-adp">#{q["rank"]}</span></li>'
        for q in peers)

    i = players.index(p)
    prev_p = players[i - 1] if i > 0 else None
    next_p = players[i + 1] if i + 1 < len(players) else None
    pager = '<nav class="pg-pager" aria-label="More prospects">' + \
        (f'<a href="{prev_p["slug"]}.html">← #{prev_p["rank"]} {esc(prev_p["name"])}</a>' if prev_p else "<span></span>") + \
        (f'<a href="{next_p["slug"]}.html">#{next_p["rank"]} {esc(next_p["name"])} →</a>' if next_p else "<span></span>") + "</nav>"

    body = f"""
    <p class="eyebrow">2027 NFL DRAFT PROFILE</p>
    <div class="pg-head">
      <span class="pg-rank">#{p['rank']}</span>
      <div>
        <h1 class="pg-title">{esc(p['name'])}</h1>
        <p class="pg-meta">{pos} · {esc(p['college'])}{' · ' + esc(p['year']) if p.get('year') else ''}</p>
      </div>
    </div>
    <p class="pg-text">{esc(intro)}</p>
    <dl class="pc-facts pg-facts">{facts_html}</dl>

    <section class="pg-section">
      <h2 class="home-h2">Draft projection</h2>
      <p class="pg-text"><b>{esc(label)}.</b> {esc(proj_text)}</p>
    </section>{fit}{stats}

    <section class="pg-section">
      <h2 class="home-h2">Top {esc(POS_PLURAL[pos])}</h2>
      <ol class="bb-list">{peers_html}</ol>
      <p class="pg-more"><a href="./#{pos}">All {len(same)} {esc(POS_PLURAL[pos])} on the big board →</a></p>
    </section>

    <section class="pg-cta">
      <div>
        <h2>Think you'd take him sooner?</h2>
        <p>Run your own 2027 mock draft against 31 big-headed GMs.</p>
      </div>
      <a class="pg-button" href="{root}?start=1">Start mock draft</a>
    </section>
    {signup("player")}
    {pager}"""

    proj_bit = f"projected {label.lower()}" if a.get("avg") else "projected undrafted"
    desc = (f"{p['name']} 2027 NFL Draft profile: {pos} from {p['college']}, #{p['rank']} on the big board, {proj_bit}. "
            f"Size, stats and where he goes in {SIMS} simulated mock drafts.")
    return page(f"players/{p['slug']}.html", f"{p['name']} 2027 NFL Draft Profile · {pos}, {p['college']} · Big Head GM", desc, body,
                crumbs=[("Big board", "players/"), (p["name"], f"players/{p['slug']}.html")], nav="players/",
                og_title=f"{p['name']} · 2027 NFL Draft profile")


def board_row(p, root=""):
    a = p.get("adp") or {}
    adp = f"ADP {a['avg']:g}" if a.get("avg") else "UDFA"
    return (f'<li class="bb-row" data-pos="{p["position"]}" data-find="{esc((p["name"] + " " + p["college"]).lower())}">'
            f'<span class="bb-rank">{p["rank"]}</span>'
            f'<span class="bb-text"><a class="bb-name" href="{root}{p["slug"]}.html">{esc(p["name"])}</a>'
            f'<span class="bb-meta">{p["position"]}{p["pos_rank"]} · {esc(p["college"])}</span></span>'
            f'<span class="bb-adp">{adp}</span></li>')


def players_index():
    chips = '<button class="filter active" data-pos="All" aria-pressed="true">All</button>' + "".join(
        f'<button class="filter" data-pos="{pos}" aria-pressed="false">{pos}</button>' for pos in POS_ORDER)
    body = f"""
    {home_switch("draft")}
    <p class="eyebrow">2027 NFL DRAFT</p>
    <h1 class="in-title">Big board</h1>
    <p class="in-sub">All {len(players)} prospects in the 2027 NFL Draft class, ranked. Tap a name for his profile, stats and where he goes in {SIMS} simulated drafts. ADP is his average pick in those drafts.</p>
    <label class="bb-search"><span class="sr-only">Search players or schools</span>
      <input type="search" id="bb-search" placeholder="Search a player or school" autocomplete="off"></label>
    <div class="in-chips bb-chips" id="bb-chips" aria-label="Position">{chips}</div>
    <p class="in-note" id="bb-count">{len(players)} prospects</p>
    <ol class="bb-list bb-board" id="bb-list">{''.join(board_row(p) for p in players)}</ol>
    <p class="pg-text" id="bb-none" hidden>No prospects match that search.</p>"""
    return page("players/index.html", f"2027 NFL Draft Big Board: Top {len(players)} Prospects · Big Head GM",
                f"The 2027 NFL Draft big board: all {len(players)} prospects ranked, with positions, schools and average pick from {SIMS} simulated mock drafts.",
                body, crumbs=[("Big board", "players/")], nav="players/")


# ---------- team pages ----------

def pick_row(s, root, show_team=False):
    """one pick: our logical mock's player, with the sims' most common choices at that slot underneath"""
    chosen = MOCK.get(s["pick"])
    sims_top = {n: v for n, _, v in s["top"]}
    if chosen:
        name, pos, share = chosen["name"], chosen["position"], sims_top.get(chosen["name"])
    else:
        name, pos, share = s["top"][0]
    others = " · ".join(f"{player_link(n, root)} {pct(v)}" for n, _, v in s["top"] if n != name)
    college = by_name[name]["college"] if name in by_name else ""
    lead = gm_tag(s["team"], "happy" if (share or 0) >= 40 else "focused", 40) if show_team else ""
    top = esc(short(s["team"])) if show_team else f"Round {s['round']}"
    return f"""<li class="in-pick">
        <span class="in-pick-no">{s['pick']}</span>{lead}
        <span class="in-pick-text">
          <span class="in-pick-team">{top}</span>
          <span class="in-pick-name">{player_link(name, root)}</span>
          <span class="in-pick-meta">{pos} · {esc(college)}</span>
          {f'<span class="in-pick-alt">Sims also like: {others}</span>' if others else ''}
          {f'<span class="in-pick-alt in-pick-trade">🔁 Trade: the {esc(short(s["team"]))} move up with the {esc(short(s["trade"]["from"]))}, sending {", ".join("#" + str(n) for n in s["trade"]["gave"])}</span>' if s.get("trade") else ''}
        </span>
        {f'<span class="in-pick-pct" title="Taken here in {pct(share)} of simulated drafts">{pct(share)}</span>' if share else ''}
      </li>"""


def team_page(team):
    root = "../"
    info = gm_info.get(team, {})
    picks = [o for o in order if o["team"] == team]
    slots = slots_by_team.get(team, [])
    firsts = [o for o in picks if o["round"] == 1]
    need = needs.get(team, [])
    sh = short(team)

    if firsts:
        first_text = (f"including {'pick' if len(firsts) == 1 else 'picks'} "
                      + ", ".join(f"#{o['pick']}" for o in firsts) + " in the first round")
    else:
        first_text = "with no first-round pick" + (f"; their first pick is #{picks[0]['pick']} in round {picks[0]['round']}" if picks else "")
    need_text = ", ".join(POS_NAME[n] for n in need[:-1]) + (f" and {POS_NAME[need[-1]]}" if len(need) > 1 else POS_NAME.get(need[0], "") if need else "")
    lead = ""
    if slots:
        n, pos, share = slots[0]["top"][0]
        lead = (f" In {SIMS} simulated drafts, their most likely first pick is {n} ({pos}, {by_name[n]['college']}) "
                f"at #{slots[0]['pick']}, in {pct(share)} of drafts.")
    intro = (f"The {team} hold {len(picks)} {'pick' if len(picks) == 1 else 'picks'} in the 2027 NFL Draft, {first_text}. "
             f"Their biggest needs are {need_text}.{lead}")

    by_round = {}
    for o in picks:
        by_round.setdefault(o["round"], []).append(o)
    picks_html = "".join(
        f'<li><b>Round {r}</b><span>' + ", ".join(
            f"#{o['pick']}" + (f" <i>(from {esc(short(o['from']))})</i>" if o.get("from") else "") for o in by_round[r]) + "</span></li>"
        for r in sorted(by_round))

    favs = favorites.get(team, [])
    favs_html = "".join(
        f'<li class="bb-row"><span class="bb-rank">{by_name[n]["rank"] if n in by_name else ""}</span>'
        f'<span class="bb-text">{player_link(n, root, cls="bb-name")}'
        f'<span class="bb-meta">{pos} · {esc(by_name[n]["college"]) if n in by_name else ""}</span></span>'
        f'<span class="bb-adp">{pct(v)}</span></li>' for n, pos, v in favs[:8])

    i = team_names.index(team)
    prev_t, next_t = team_names[i - 1], team_names[(i + 1) % len(team_names)]

    body = f"""
    <p class="eyebrow">2027 NFL MOCK DRAFT</p>
    <div class="in-team-head pg-team-head">
      {gm_tag(team, "neutral", 110)}
      <div>
        <h1 class="pg-title">{esc(team)} mock draft</h1>
        <p class="pg-meta">{len(picks)} picks · Needs: {' · '.join(need)}</p>
        {f'<p class="pg-quote">“{esc(info["catchphrase"])}” <span>the {esc(sh)} GM</span></p>' if info.get("catchphrase") else ''}
      </div>
    </div>
    <p class="pg-text">{esc(intro)}</p>

    <section class="pg-cta">
      <div>
        <h2>Be the {esc(sh)} GM</h2>
        <p>Make every {esc(sh)} pick yourself, with trades and a grade at the end.</p>
      </div>
      <a class="pg-button" href="{root}?team={slug(team)}">Draft as the {esc(sh)}</a>
    </section>

    <section class="pg-section">
      <h2 class="home-h2">{esc(sh)} 7-round mock draft</h2>
      <p class="in-note">Our mock takes the best player available, leans toward the {esc(sh)}' needs, and doesn't stack up one position. The % is how often the {esc(sh)} took that player at that pick in {SIMS} simulated drafts.</p>
      <ol class="in-mock">{''.join(pick_row(s, root) for s in slots)}</ol>
    </section>

    <section class="pg-section pg-two">
      <div>
        <h2 class="home-h2">Players they draft most</h2>
        <p class="in-note">How often each player ended up with the {esc(sh)}, in any round.</p>
        <ol class="bb-list">{favs_html}</ol>
      </div>
      <div>
        <h2 class="home-h2">All {esc(sh)} picks</h2>
        <p class="in-note">The 2027 draft order as of today.</p>
        <ul class="pg-picks">{picks_html}</ul>
      </div>
    </section>

    {signup("team")}

    <nav class="pg-pager" aria-label="More teams">
      <a href="{slug(prev_t)}.html">← {esc(prev_t)}</a>
      <a href="{slug(next_t)}.html">{esc(next_t)} →</a>
    </nav>"""
    desc = (f"{team} 2027 mock draft: {len(picks)} picks, team needs and the most likely selection at every slot "
            f"from {SIMS} simulated drafts. Then run the {sh} draft yourself.")
    return page(f"teams/{slug(team)}.html", f"{team} 2027 Mock Draft: Picks, Needs and Projections · Big Head GM", desc, body,
                crumbs=[("Team mocks", "teams/"), (team, f"teams/{slug(team)}.html")], nav="teams/",
                og_title=f"{team} 2027 mock draft")


def teams_index():
    cards = ""
    for team in team_names:
        picks = [o for o in order if o["team"] == team]
        firsts = ", ".join(f"#{o['pick']}" for o in picks if o["round"] == 1) or "none"
        sh = short(team)
        city = team.rsplit(" ", 1)[0]
        cards += (f'<a class="home-team" href="{slug(team)}.html" aria-label="{esc(team)} mock draft">'
                  f'{gm_tag(team, "neutral", 60)}'
                  f'<span class="home-team-city">{esc(city)}</span>'
                  f'<span class="home-team-name{" long" if len(sh) > 9 else ""}">{esc(sh)}</span>'
                  f'<span class="home-team-picks">1st: {firsts}</span>'
                  f'<span class="home-team-go">See mock →</span></a>')
    body = f"""
    <p class="eyebrow">2027 NFL MOCK DRAFT</p>
    <h1 class="in-title">Team mock drafts</h1>
    <p class="in-sub">Find your team to see <b>its full 7-round mock draft</b>: every pick it holds, its biggest needs, and who it takes most often in {SIMS} simulated drafts. Teams are listed A to Z by city.</p>
    <div class="home-teams pg-teams">{cards}</div>

    <section class="pg-section">
      <h2 class="home-h2">Round 1, pick by pick</h2>
      <p class="in-note">Our first-round mock: best player available, team needs, no position stacked twice.</p>
      <ol class="in-mock">{''.join(pick_row(s, "../", True) for s in sims['slots'] if s['round'] == 1)}</ol>
    </section>"""
    return page("teams/index.html", "2027 NFL Mock Draft for All 32 Teams · Big Head GM",
                f"A 2027 NFL mock draft page for every team: needs, picks and the most likely selections from {SIMS} simulated drafts.",
                body, crumbs=[("Team mocks", "teams/")], nav="teams/")


# ---------- who goes #1 ----------

def odds_page():
    first = read_csv("sim_first.csv")
    market = read_csv("market_odds.csv")
    books = {}
    for r in market:
        books.setdefault(r["book"], []).append(r)
    team = first[0]["team"] if first else order[0]["team"]
    ours = {r["name"]: float(r["pct"]) for r in first}
    fd = {r["name"]: r["odds"] for r in books.get("FanDuel", [])}
    ka = {r["name"]: float(r["prob"]) for r in books.get("Kalshi", [])}

    names = sorted(set(ours) | set(fd) | set(ka),
                   key=lambda n: -max(ours.get(n, 0), implied(fd[n]) if n in fd else 0, ka.get(n, 0)))
    rows = ""
    for n in names:
        p = by_name.get(n, {})
        o = ours.get(n)
        rows += f"""<tr>
          <th scope="row">{player_link(n, "")}<span>{esc(p.get('position', ''))} · {esc(p.get('college', ''))}</span></th>
          <td><b>{pct(o) if o else '0%'}</b><span>{american(o) if o else 'never'}</span></td>
          <td>{esc(fd.get(n, '—'))}<span>{pct(implied(fd[n])) if n in fd else ''}</span></td>
          <td>{pct(ka[n]) if n in ka else '—'}</td>
        </tr>"""

    def source(book):
        rs = books.get(book)
        if not rs:
            return ""
        return f'{book} as of {nice_date(rs[0]["as_of"])}, reported by <a href="{esc(rs[0]["url"])}" rel="noopener nofollow">{esc(rs[0]["reported_by"])}</a>'
    sources = " · ".join(x for x in (source("FanDuel"), source("Kalshi")) if x)

    our_top = max(ours, key=ours.get) if ours else ""
    fd_top = min(fd, key=lambda n: -implied(fd[n])) if fd else ""
    ka_top = max(ka, key=ka.get) if ka else ""
    qb_note = ""
    market_qbs = [n for n in list(fd) + list(ka) if by_name.get(n, {}).get("position") == "QB"]
    if market_qbs and not any(by_name.get(n, {}).get("position") == "QB" for n in ours):
        qb_note = (f" Our simulations always have the {short(team)} making the pick, and quarterback isn't one of their top needs, "
                   f"so no quarterback goes first in any of our {SIMS} drafts. The betting markets are pricing in something our "
                   f"simulations don't: the draft order isn't final, and a team that needs a quarterback could end up with the pick or trade up for it.")
    summary = f"In our simulations, {our_top} goes first most often ({pct(ours[our_top])})." if our_top else ""
    lock1 = next((r["player"] for r in read_csv("mock_locks.csv") if r["pick"] == "1"), None) if os.path.exists(os.path.join(HERE, "mock_locks.csv")) else None
    if lock1 and lock1 != our_top:
        summary += f" Our own mock takes {lock1} at #1: that's our call, so the numbers below are what the simulations do on their own."
    if fd_top:
        summary += f" FanDuel's favorite is {fd_top} ({fd[fd_top]})."
    if ka_top:
        summary += f" On Kalshi, the favorite is {ka_top} ({pct(ka[ka_top])})."

    body = f"""
    <p class="eyebrow">2027 NFL DRAFT ODDS</p>
    <h1 class="in-title">Who goes #1?</h1>
    <p class="in-sub">Odds to be the first pick in the 2027 NFL Draft: what {SIMS} Big Head GM simulated drafts say, next to the latest sportsbook and prediction-market prices.</p>

    <a class="pg-fit od-clock" href="teams/{slug(team)}.html">
      {gm_tag(team, "focused", 76)}
      <span class="pg-fit-text">
        <span class="od-label">ON THE CLOCK AT #1</span>
        <b>{esc(team)}</b>
        <span>Needs: {' · '.join(needs.get(team, []))}</span>
      </span>
    </a>

    <div class="od-wrap">
      <table class="od-table">
        <thead><tr>
          <th scope="col">Player</th>
          <th scope="col">Our sims</th>
          <th scope="col">FanDuel</th>
          <th scope="col">Kalshi</th>
        </tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
    <p class="in-note">“Our sims” is how often each player went first in {SIMS} simulated drafts, with that chance as American odds underneath. Under each FanDuel price is the chance it implies. Kalshi is a prediction market, so its prices are already chances. {sources}.</p>

    <section class="pg-section">
      <h2 class="home-h2">What the numbers say</h2>
      <p class="pg-text">{esc(summary)}{esc(qb_note)}</p>
    </section>

    <section class="pg-cta">
      <div>
        <h2>Make the pick yourself</h2>
        <p>Take over the {esc(short(team))} and decide who goes #1.</p>
      </div>
      <a class="pg-button" href="./?team={slug(team)}">Draft as the {esc(short(team))}</a>
    </section>

    {signup("odds")}

    <p class="od-fine">Big Head GM is not a sportsbook and does not take bets. Odds are shown for information only, change often, and may differ by sportsbook and state. Sports betting is for adults 21 and over where legal. If you or someone you know has a gambling problem, call 1-800-GAMBLER.</p>"""
    return page("odds.html", "2027 NFL Draft #1 Pick Odds: Who Goes First Overall? · Big Head GM",
                f"Odds to be the #1 pick in the 2027 NFL Draft: {SIMS} simulated drafts compared with FanDuel and Kalshi. {summary}".strip(),
                body, crumbs=[("#1 pick odds", "odds.html")], nav="odds.html")


# ---------- 2026 NFL award odds ----------

AWARDS = [("mvp", "MVP", "Most Valuable Player"), ("opoy", "OPOY", "Offensive Player of the Year"),
          ("dpoy", "DPOY", "Defensive Player of the Year"), ("oroy", "OROY", "Offensive Rookie of the Year"),
          ("droy", "DROY", "Defensive Rookie of the Year"), ("coy", "Coach", "Coach of the Year")]
FF_ALIAS = {"Kenneth Walker III": "Kenneth Walker"}


def experts_page():
    """docs/experts.html: the latest 2027 mock drafts from well-known analysts (expert_mocks.csv), side by side with ours"""
    rows = read_csv("expert_mocks.csv")
    mocks = []
    for r in rows:
        if not mocks or mocks[-1]["analyst"] != r["analyst"]:
            mocks.append({k: r[k] for k in ("analyst", "outlet", "date", "url")} | {"picks": []})
        mocks[-1]["picks"].append(r)
    mocks.sort(key=lambda m: m["date"], reverse=True)
    have = {p["name"]: p for p in players}
    nick = lambda t: t.split()[-1]

    def who(name, pos, cls=""):
        p = have.get(name)
        nm = f'<a href="players/{p["slug"]}.html">{esc(name)}</a>' if p else esc(name)
        return f'<b class="{cls}">{nm}</b><span>{esc(pos)}</span>'

    # what the experts agree on: average pick for everyone taken in at least two mocks
    seen = {}
    for m in mocks:
        for r in m["picks"]:
            seen.setdefault(r["player"], []).append(int(r["pick"]))
    ours = {p["name"]: s_["pick"] for s_, p in MOCK_LIST if s_["round"] == 1}
    agree = sorted(((sum(v) / len(v), n, v) for n, v in seen.items() if len(v) >= 2), key=lambda x: (x[0], -len(x[2])))[:24]
    arows = ""
    for avg, n, v in agree:
        pos = next(r["position"] for m in mocks for r in m["picks"] if r["player"] == n)
        o = ours.get(n)
        arows += (f'<tr><th scope="row">{who(n, pos)}</th><td>{avg:.1f}<span>{min(v)}–{max(v)}</span></td>'
                  f'<td>{len(v)} of {len(mocks)}</td><td>{o if o else "—"}</td></tr>')

    ones = [m["picks"][0]["player"] for m in mocks]
    top = max(set(ones), key=ones.count)
    our1 = MOCK_LIST[0][1]["name"]
    after = [m for m in mocks if m["date"] >= "2026-11-17"]     # after the Chargers' first win flipped #1 to the Titans
    if not after:
        after_txt = "All of them came out before the Chargers beat the Ravens on Nov. 16, when the Chargers still held the top pick."
    else:
        who_ = ", ".join(f'{m["analyst"]} ({m["outlet"]}, {nice_date(m["date"]).rsplit(",", 1)[0]})' for m in after)
        firsts = "; ".join(f'{m["analyst"].split()[-1]} has the {nick(m["picks"][0]["team"])} taking {m["picks"][0]["player"]}' for m in after)
        before = len(mocks) - len(after)
        after_txt = (f"{esc(who_)} came out after the Chargers beat the Ravens on Nov. 16 and the Titans took over #1: {esc(firsts)}. "
                     f"The other {before} were done when the Chargers still held the top pick.")

    # side by side, pick by pick
    n_rows = max(len(m["picks"]) for m in mocks)
    head = "".join(f'<th scope="col">{esc(m["analyst"])}<span>{esc(m["outlet"])} · {nice_date(m["date"]).rsplit(",", 1)[0]}</span></th>' for m in mocks)
    grid = ""
    for i in range(n_rows):
        s_, p = MOCK_LIST[i]
        cells = f'<td class="ex-ours"><i>{esc(nick(s_["team"]))}</i>{who(p["name"], p["position"])}</td>'
        for m in mocks:
            if i < len(m["picks"]):
                r = m["picks"][i]
                same = " ex-same" if r["player"] == p["name"] else ""
                cells += f'<td class="{same.strip()}"><i>{esc(nick(r["team"]))}</i>{who(r["player"], r["position"])}</td>'
            else:
                cells += '<td class="ex-none">—</td>'
        grid += f'<tr><th scope="row">{i + 1}</th>{cells}</tr>'

    srcs = "".join(f'<li><b>{esc(m["analyst"])}</b>, {esc(m["outlet"])}, {nice_date(m["date"])}: '
                   f'{"full first round" if len(m["picks"]) >= 32 else f"first {len(m['picks'])} picks"}. '
                   f'<a href="{esc(m["url"])}" rel="noopener nofollow">Read it →</a></li>' for m in mocks)
    body = f"""
    <p class="eyebrow">2027 NFL DRAFT · EXPERT MOCKS</p>
    <h1 class="in-title">Expert mock drafts</h1>
    <p class="in-sub">The newest 2027 first-round mocks from well-known draft analysts, next to ours. Player names link to their scouting pages.</p>

    <section class="pg-section">
      <h2 class="home-h2">Who goes #1?</h2>
      <p class="pg-text"><b>{esc(top)}</b> goes first in {ones.count(top)} of {len(mocks)} expert mocks. {after_txt} Our mock has the {esc(nick(MOCK_LIST[0][0]["team"]))} taking <b>{esc(our1)}</b>.</p>
    </section>

    <section class="pg-section">
      <h2 class="home-h2">Where the experts agree</h2>
      <p class="in-note">Average pick for every player taken in at least two of these mocks. Range is earliest to latest.</p>
      <div class="od-wrap"><table class="od-table ex-agree">
        <thead><tr><th scope="col">Player</th><th scope="col">Avg pick</th><th scope="col">Mocks</th><th scope="col">Ours</th></tr></thead>
        <tbody>{arows}</tbody></table></div>
    </section>

    <section class="pg-section">
      <h2 class="home-h2">Pick by pick</h2>
      <p class="in-note">Each mock uses the draft order from the day it came out, so teams can differ. <span class="ex-key">Highlighted</span> = same player as our mock at that pick. Swipe the table sideways on a phone.</p>
      <div class="ex-scroll"><table class="ex-grid">
        <thead><tr><th scope="col">#</th><th scope="col" class="ex-ours">Big Head GM<span>today</span></th>{head}</tr></thead>
        <tbody>{grid}</tbody></table></div>
    </section>

    <section class="pg-section">
      <h2 class="home-h2">The mocks</h2>
      <ul class="ex-src">{srcs}</ul>
      <p class="in-note">We list each analyst's picks with a link to the full article, where you'll find their reasoning. Mocks change every week, so we add new ones as they come out.</p>
    </section>"""
    return page("experts.html", "2027 NFL Expert Mock Drafts: Kiper, CBS, PFN, WalterFootball vs Big Head GM",
                f"The latest 2027 NFL first-round mock drafts from {', '.join(m['analyst'] for m in mocks)}, side by side with the Big Head GM mock.",
                body, crumbs=[("Expert mocks", "experts.html")], nav="experts.html")


def awards_page():
    rows = read_csv("award_odds.csv")
    team_of = {r["name"]: r["team"] for r in read_csv("fantasy_stats.csv")}
    have = {f[:-5] for f in os.listdir(os.path.join(DOCS, "fantasy")) if f.endswith(".html")}

    def who(n):
        ff = FF_ALIAS.get(n, n)
        name = f'<a href="fantasy/{slug(ff)}.html">{esc(n)}</a>' if slug(ff) in have else esc(n)
        t = team_of.get(ff)
        return name, (esc(FF_TEAM.get(t, t)) if t else "")

    def source(rs):
        r = rs[0]
        seen, by_ = [], []
        for x in rs:                                   # every outlet the numbers came from
            if x["url"] not in seen:
                seen.append(x["url"])
                by_.append(f'<a href="{esc(x["url"])}" rel="noopener nofollow">{esc(x["reported_by"])}</a>')
        return f'{esc(r["book"])} as of {nice_date(r["as_of"])}, reported by {" and ".join(by_)}'

    by = {}
    for r in rows:
        by.setdefault(r["award"], {}).setdefault(r["book"], []).append(r)

    # MVP: two books side by side
    mvp = by.get("mvp", {})
    dk = {r["name"]: r["odds"] for r in mvp.get("DraftKings", [])}
    fd = {r["name"]: r["odds"] for r in mvp.get("FanDuel", [])}
    names = sorted(set(dk) | set(fd), key=lambda n: -max(implied(dk[n]) if n in dk else 0, implied(fd[n]) if n in fd else 0))
    mrows = ""
    for n in names:
        name, tm = who(n)
        cell = lambda d: f'{esc(d[n])}<span>{pct(implied(d[n]))}</span>' if n in d else "—"
        mrows += f'<tr><th scope="row">{name}<span>{tm}</span></th><td>{cell(dk)}</td>' + (f'<td>{cell(fd)}</td>' if fd else "") + '</tr>'
    fav = names[0] if names else ""
    mvp_asof = nice_date(max(r["as_of"] for v in mvp.values() for r in v)) if mvp else ""
    fav_line = (f"{esc(fav)} is the favorite at both sportsbooks as of {mvp_asof}." if fd else
                f"{esc(fav)} is the big favorite at DraftKings as of {mvp_asof}" + (f" ({esc(dk[fav])})." if fav in dk else "."))
    mvp_src = " · ".join(source(v) for v in mvp.values())

    cards = ""
    for key, short_name, full in AWARDS[1:]:
        books = by.get(key, {})
        if not books:
            continue
        book, rs = next(iter(books.items()))
        top = max(implied(r["odds"]) for r in rs)
        items = ""
        for i, r in enumerate(sorted(rs, key=lambda r: -implied(r["odds"])), 1):
            name, tm = who(r["name"])
            ch = implied(r["odds"])
            items += (f'<li><span class="aw-rk">{i}</span><span class="aw-who"><b>{name}</b>{f"<span>{tm}</span>" if tm else ""}</span>'
                      f'<span class="aw-odds"><b>{esc(r["odds"])}</b><span>{pct(ch)}</span></span>'
                      f'<span class="aw-bar" aria-hidden="true"><i style="width:{max(4, round(100 * ch / top))}%"></i></span></li>')
        cards += (f'<section class="aw-card" id="{key}"><p class="aw-tag">{esc(short_name)}</p><h2>{esc(full)}</h2>'
                  f'<ol class="aw-list">{items}</ol><p class="aw-src">{source(rs)}</p></section>')

    jump = "".join(f'<a href="#{k}">{esc(s)}</a>' for k, s, _ in AWARDS)
    body = f"""
    <p class="eyebrow">2026 NFL SEASON · AWARD ODDS</p>
    <h1 class="in-title">NFL award odds</h1>
    <p class="in-sub">Who's favored to win MVP, Offensive and Defensive Player of the Year, both Rookie of the Year awards and Coach of the Year, with the chance each price implies. Player names link to their fantasy pages.</p>
    <nav class="aw-jump" aria-label="Awards">{jump}</nav>

    <section class="pg-section" id="mvp">
      <h2 class="home-h2">MVP</h2>
      <p class="pg-text">{fav_line}</p>
      <div class="od-wrap">
        <table class="od-table aw-mvp">
          <thead><tr><th scope="col">Player</th><th scope="col">DraftKings</th>{'<th scope="col">FanDuel</th>' if fd else ""}</tr></thead>
          <tbody>{mrows}</tbody>
        </table>
      </div>
      <p class="in-note">Under each price is the chance it implies. {mvp_src}.</p>
    </section>

    <div class="aw-grid">{cards}</div>

    <p class="od-fine">Big Head GM is not a sportsbook and does not take bets. Odds are shown for information only, change often, and may differ by sportsbook and state. Sports betting is for adults 21 and over where legal. If you or someone you know has a gambling problem, call 1-800-GAMBLER.</p>"""
    return page("awards.html", "2026 NFL Award Odds: MVP, OPOY, DPOY, Rookie of the Year · Big Head GM",
                f"2026 NFL award odds as of {mvp_asof}: MVP from {'DraftKings and FanDuel' if fd else 'DraftKings'}, plus Offensive and Defensive Player of the Year, both Rookie of the Year awards and Coach of the Year. {fav} leads the MVP race.",
                body, crumbs=[("Award odds", "awards.html")], nav="awards.html")


FF_CTA = ('<a class="ff-cta" href="fantasy-draft.html">'
          '<span class="ff-cta-text"><span class="ff-cta-tag">NEW</span><b class="ff-cta-title">Fantasy mock draft</b>'
          '<span class="ff-cta-sub">Set up your league and draft against the computer. Free, no sign-up.</span></span>'
          '<span class="ff-cta-chips" aria-hidden="true"><i>4 to 16 teams</i><i>PPR</i><i>Superflex</i><i>Dynasty</i><i>Rookie drafts</i></span>'
          '<span class="ff-cta-go">Draft now →</span></a>')
FF_TRADE_CTA = ('<a class="ff-cta" href="fantasy-trade.html">'
                '<span class="ff-cta-text"><span class="ff-cta-tag">NEW</span><b class="ff-cta-title">Trade analyzer</b>'
                '<span class="ff-cta-sub">Who wins your trade? Redraft or dynasty, any scoring.</span></span>'
                '<span class="ff-cta-go">Check a trade →</span></a>')
FF_ROS_CTA = ('<a class="ff-cta" href="fantasy-ros.html">'
              '<span class="ff-cta-text"><span class="ff-cta-tag">NEW</span><b class="ff-cta-title">Rest-of-season rankings</b>'
              '<span class="ff-cta-sub">Every player through Week 17, with matchups and playoff schedules.</span></span>'
              '<span class="ff-cta-go">See rankings →</span></a>')
FF_SS_CTA = ('<a class="ff-cta" href="fantasy-start-sit.html">'
             '<span class="ff-cta-text"><span class="ff-cta-tag">NEW</span><b class="ff-cta-title">Start or sit?</b>'
             '<span class="ff-cta-sub">Look up any player and get a start or sit call for this week.</span></span>'
             '<span class="ff-cta-go">Who do I start? →</span></a>')
FF_WW_CTA = ('<a class="ff-cta" href="fantasy-waiver-wire.html">'
             '<span class="ff-cta-text"><span class="ff-cta-tag">NEW</span><b class="ff-cta-title">Waiver wire pickups</b>'
             '<span class="ff-cta-sub">Who to grab this week, at every position, and why.</span></span>'
             '<span class="ff-cta-go">See the pickups →</span></a>')
FF_CTAS = '<div class="ff-ctas">' + FF_WW_CTA + FF_SS_CTA + FF_TRADE_CTA + FF_ROS_CTA + FF_CTA + '</div>'


# ---------- fantasy ----------

FF_TEAM = {"ARI": "Cardinals", "ATL": "Falcons", "BAL": "Ravens", "BUF": "Bills", "CAR": "Panthers", "CHI": "Bears",
           "CIN": "Bengals", "CLE": "Browns", "DAL": "Cowboys", "DEN": "Broncos", "DET": "Lions", "GB": "Packers",
           "HOU": "Texans", "IND": "Colts", "JAX": "Jaguars", "KC": "Chiefs", "LV": "Raiders", "LAC": "Chargers",
           "LAR": "Rams", "MIA": "Dolphins", "MIN": "Vikings", "NE": "Patriots", "NO": "Saints", "NYG": "Giants",
           "NYJ": "Jets", "PHI": "Eagles", "PIT": "Steelers", "SF": "49ers", "SEA": "Seahawks", "TB": "Buccaneers",
           "TEN": "Titans", "WAS": "Commanders"}


def ff_leader_rows(rows, fmt, pos="All", n=50):
    rows = sorted([r for r in rows if pos == "All" or r["p"] == pos], key=lambda r: -r["s"][fmt])[:n]
    return "".join(
        f'<tr><td class="ff-rk">{i}</td><th scope="row"><a href="fantasy/{slug(r["n"])}.html">{esc(r["n"])}</a><span>{r["p"]} · {esc(FF_TEAM.get(r["t"], r["t"]))} · {esc(r["line"])}</span></th>'
        f'<td>{r["g"]}</td><td><b>{r["s"][fmt]:.1f}</b></td><td>{r["s"][fmt] / r["g"]:.1f}</td></tr>'
        for i, r in enumerate(rows, 1))


def ff_rookie_rows(rows, key, fmt, n=25):
    rows = sorted(rows, key=lambda r: -r[key][fmt])[:n]
    out = ""
    for i, r in enumerate(rows, 1):
        p = by_name.get(r["n"])
        name = f'<a href="players/{p["slug"]}.html">{esc(r["n"])}</a>' if p else esc(r["n"])
        age = f' · age {r["age"]:g}' if r["age"] else ""
        why = f' · {esc(r["why"])}' if r["why"] else ""
        out += (f'<li class="ff-rook"><span class="bb-rank">{i}</span>{gm_tag(r["team"], "happy", 40)}'
                f'<span class="bb-text"><b class="ff-rname">{name}</b>'
                f'<span class="bb-meta">{r["p"]} · {esc(r["c"])}{age}{why}</span>'
                f'<span class="bb-meta">Projected pick #{r["pick"]:g} · most often to the {esc(short(r["team"]))} ({r["tp"]:g}%)</span></span></li>')
    return out


def trending_intro(trend):
    if not trend["ready"]:
        return ('<div class="tr-soon"><b>Trending is updating.</b> Check back after Tuesday\'s stats update.</div>')
    span = f'Week {trend["to"]}' if trend["from"] == trend["to"] else f'Weeks {trend["from"]}–{trend["to"]}'
    return (f'<p class="in-note">Fantasy points per game in {span} compared with Weeks 1–{trend["from"] - 1}, in your scoring, '
            f'plus carries and targets (how much the offense uses him). Only games he played count, so byes and injuries '
            f'don\'t drag anyone down. Game-by-game stats from <a href="https://github.com/nflverse" rel="noopener nofollow">nflverse</a>.</p>')


def ff_week_hub():
    """Fantasy page design A: the week on top, then this week's calls, the best adds and every tool."""
    try:
        picks = fantasy.picks_now(per_pos=2, fill=2)
        ww = fantasy.waiver_wire()
    except Exception as e:  # the page still builds without this week's data
        print("fantasy week hub skipped:", e)
        return FF_CTAS
    wk = picks["week"]
    games = read_csv("fantasy_schedule.csv")
    left = sorted((g for g in games if int(g["week"]) == wk and not g.get("home_score")), key=lambda g: (g["day"], g.get("time", "")))
    when = ""
    if left:
        g = left[0]
        try:
            d = datetime.date.fromisoformat(g["day"])
            tm = ""
            if g.get("time"):
                hh, mm = (int(x) for x in g["time"].split(":")[:2])
                tm = f' · {(hh - 1) % 12 + 1}:{mm:02d} {"PM" if hh >= 12 else "AM"} ET'
            when = f'Next kickoff: {d.strftime("%a, %b")} {d.day}{tm} ({esc(g["away"])} at {esc(g["home"])})'
        except ValueError:
            when = ""
    label = f"Week {wk}" + (" · Fantasy playoffs" if wk in fantasy.PLAYOFF_WEEKS else "")
    away = {g["away"] for g in games if int(g["week"]) == wk}

    def row(r, call):
        d = r["proj"] - r["avg"]
        tag = {"start": ("START", "st"), "sit": ("SIT", "si")}[call]
        nm = f'<a href="fantasy/{slug(r["n"])}.html">{esc(r["n"])}</a>'
        opp = f'{"at" if r["t"] in away else "vs"} {esc(r["opp"])}'
        return (f'<li><i class="fw-{tag[1]}">{tag[0]}</i><span>{nm}<small>{esc(r["p"])} · {esc(r["t"])} {opp}</small></span>'
                f'<em class="{"up" if d >= 0 else "dn"}">{d:+.1f}</em></li>')
    starts = sorted((r for v in picks["start"].values() for r in v), key=lambda r: -(r["proj"] - r["avg"]))[:4]
    sits = sorted((r for v in picks["sit"].values() for r in v), key=lambda r: (r["proj"] - r["avg"]))[:3]
    ss = "".join(row(r, "start") for r in starts) + "".join(row(r, "sit") for r in sits)
    if not ss:
        ss = f'<li class="fw-none">Week {wk} calls come out once this week\'s games are done.</li>'
    adds = []
    for pos in ("QB", "RB", "WR", "TE"):
        for r in (ww.get("pos") or {}).get(pos, [])[:2]:
            adds.append(r)
    adds = sorted(adds, key=lambda r: -r.get("ppg", 0))[:4] if adds else []
    wl = "".join(f'<li><i class="fw-ad">ADD</i><span><a href="fantasy/{slug(r["n"])}.html">{esc(r["n"])}</a>'
                 f'<small>{esc(r["p"])} · {esc(r["t"])} · {esc((r.get("why") or [""])[0].split(":")[0])}</small></span><em>{r.get("ppg", 0):.1f}</em></li>' for r in adds)
    tools = [("fantasy-start-sit.html", "Start / sit", "Look up any player"), ("fantasy-waiver-wire.html", "Waiver wire", "Every position"),
             ("fantasy-ros.html", "Rankings", "Rest of season"), ("fantasy-trade.html", "Trade analyzer", "Who wins it"),
             ("fantasy-draft.html", "Mock draft", "Fantasy, vs. bots"), ("my-team.html", "My Team", "Your lineup")]
    tl = "".join(f'<a href="{h}"><b>{t}</b><small>{s_}</small></a>' for h, t, s_ in tools)
    return f"""
    <div class="fw">
      <a class="fw-week" href="my-team.html"><span><b>{label}</b><small>{when or "Set your lineup before kickoff"}</small></span><span class="fw-go">My team ›</span></a>
      <div class="fw-grid">
        <section class="fw-card"><div class="fw-h"><h2>Start / sit · Week {wk}</h2><a href="fantasy-start-em-sit-em.html">All calls ›</a></div>
          <ul class="fw-list">{ss}</ul><p class="fw-note">Number = projected PPR points vs. his usual.</p></section>
        <section class="fw-card"><div class="fw-h"><h2>Waiver wire</h2><a href="fantasy-waiver-wire.html">Every position ›</a></div>
          <ul class="fw-list">{wl or '<li class="fw-none">No adds this week.</li>'}</ul><p class="fw-note">Number = PPR points a game.</p></section>
      </div>
      <nav class="fw-tools" aria-label="Fantasy tools">{tl}</nav>
    </div>"""


def fantasy_page():
    lead = fantasy.leaders()
    rook = fantasy.rookies()
    trend = fantasy.trends()
    if trend["ready"]:
        for r in trend["players"]:
            r["slug"] = slug(r["n"])
    data = json.dumps({"trends": trend, "leaders": [dict(r, slug=slug(r["n"])) for r in lead], "rookies": [
        dict(r, slug=by_name[r["n"]]["slug"] if r["n"] in by_name else "", short=short(r["team"])) for r in rook]},
        separators=(",", ":")).replace("</", "<\\/")
    fmt_btns = "".join(f'<button class="filter{" active" if k == "ppr" else ""}" data-fmt="{k}" aria-pressed="{"true" if k == "ppr" else "false"}">{label}</button>'
                       for k, label in fantasy.FORMATS)
    pos_btns = "".join(f'<button class="filter{" active" if p == "All" else ""}" data-pos="{p}" aria-pressed="{"true" if p == "All" else "false"}">{p}</button>'
                       for p in ("All", "QB", "RB", "WR", "TE"))
    top = {k: max(lead, key=lambda r: r["s"][k]) for k, _ in fantasy.FORMATS}
    r1 = max(rook, key=lambda r: r["dyn"]["ppr"])
    body = f"""
    {home_switch("fantasy")}
    <p class="eyebrow">FANTASY FOOTBALL</p>
    <h1 class="in-title">Fantasy football</h1>
    <p class="in-sub">This week's calls, the best pickups, and who's leading in 2026. Pick your league's scoring and the leaders update.</p>
    {ff_week_hub()}
    <h2 class="home-h2 fw-lead-h">Leaders and rookies</h2>

    <div class="ff-tabs" id="ff-tabs" role="tablist" aria-label="Show">
      <a href="#leaders" role="tab" data-tab="leaders" class="active" aria-selected="true">2026 leaders</a><a href="#trending" role="tab" data-tab="trending" aria-selected="false">Trending</a><a href="#next-year" role="tab" data-tab="next-year" aria-selected="false">Rookies for next season</a><a href="#dynasty" role="tab" data-tab="dynasty" aria-selected="false">Dynasty rookies</a>
    </div>

    <div class="ff-bar">
      <p class="ff-label">Your scoring</p>
      <div class="in-chips ff-fmt" id="ff-fmt" aria-label="Scoring">{fmt_btns}</div>
    </div>

    <section class="pg-section ff-panel" id="leaders" role="tabpanel">
      <h2 class="home-h2">Who's leading in 2026</h2>
      <p class="in-note">Season totals {fantasy.STATS_AS_OF}. Tap a position to see just that group.</p>
      <label class="bb-search"><span class="sr-only">Search a player</span>
        <input type="search" id="ff-search" placeholder="Search {len(lead)} players" autocomplete="off"></label>
      <div class="ff-filters">
        <div class="in-chips bb-chips" id="ff-pos" aria-label="Position">{pos_btns}</div>
        <label class="ff-team"><span class="sr-only">Team</span>
          <select id="ff-team"><option value="">All teams</option>{"".join(f'<option value="{a}">{esc(n)}</option>' for a, n in sorted(FF_TEAM.items(), key=lambda x: x[1]))}</select></label>
      </div>
      <div class="od-wrap">
        <table class="od-table ff-table">
          <thead><tr><th scope="col" class="ff-rk">#</th><th scope="col">Player</th><th scope="col">GP</th><th scope="col">Pts</th><th scope="col">PPG</th></tr></thead>
          <tbody id="ff-lead">{ff_leader_rows(lead, "ppr")}</tbody>
        </table>
      </div>
      <button class="secondary gm-wide ff-more" id="ff-more">Show all players</button>
    </section>

    <section class="pg-section ff-panel" id="trending" role="tabpanel">
      <h2 class="home-h2">Who's trending</h2>
      {trending_intro(trend)}
      <div class="in-chips bb-chips" id="tr-pos" aria-label="Position">{pos_btns.replace('data-pos=', 'data-tpos=')}</div>
      <div class="tr-cols">
        <div><h3 class="tr-h up">Heating up</h3><ol class="tr-list" id="tr-up"></ol></div>
        <div><h3 class="tr-h down">Cooling off</h3><ol class="tr-list" id="tr-down"></ol></div>
      </div>
    </section>

    <section class="pg-section ff-panel" id="next-year" role="tabpanel">
      <h2 class="home-h2">Best 2027 rookies for next season</h2>
      <p class="in-note">Who should help a fantasy team the most as a rookie in 2027. Backs and receivers drafted early get the biggest boost; rookie quarterbacks and tight ends usually take time.</p>
      <ol class="bb-list ff-list" id="ff-y1">{ff_rookie_rows(rook, "y1", "ppr")}</ol>
    </section>

    <section class="pg-section ff-panel" id="dynasty" role="tabpanel">
      <h2 class="home-h2">2027 dynasty rookie rankings</h2>
      <p class="in-note">For leagues where you keep players for years. Youth and position matter more here: a 20-year-old receiver can be a starter for a decade. Rankings are for 1-QB leagues.</p>
      <ol class="bb-list ff-list" id="ff-dyn">{ff_rookie_rows(rook, "dyn", "ppr")}</ol>
    </section>

    <section class="pg-section">
      <h2 class="home-h2">How the scoring works</h2>
      <p class="pg-text"><b>Standard:</b> 1 point per 10 rushing or receiving yards, 6 per rushing or receiving touchdown, 1 per 25 passing yards, 4 per passing touchdown, minus 2 per interception. <b>Half PPR</b> adds half a point per catch. <b>PPR</b> adds a full point per catch. <b>TE Premium</b> is PPR plus an extra half point for every tight end catch. Fumbles and two-point conversions aren't counted.</p>
      <p class="pg-text"><b>Rookie rankings</b> are our own model, not anyone's consensus. They mix where each player goes in our {SIMS} simulated drafts (the biggest part), his age on draft day and his college production. Most-likely team comes from those same simulations and will change as the draft order does.</p>
    </section>

    <section class="pg-cta">
      <div>
        <h2>Put him on your team</h2>
        <p>Run a mock and draft the rookies you want.</p>
      </div>
      <a class="pg-button" href="./?start=1">Start a mock draft</a>
    </section>

    {signup("fantasy")}

    <p class="od-fine">2026 stats: <a href="https://www.fftoday.com/stats/playerstats.php" rel="noopener nofollow">FFToday</a>, {fantasy.STATS_AS_OF}. Players traded at the deadline are listed with their new team. Updated every Tuesday.</p>
    <script type="application/json" id="ff-data">{data}</script>"""
    desc = (f"2026 fantasy football leaders in Standard, Half PPR, PPR and TE Premium scoring, plus 2027 rookie rankings for next season and dynasty. "
            f"PPR leader: {top['ppr']['n']}. Top dynasty rookie: {r1['n']}.")
    return page("fantasy.html", "Fantasy Football Leaders 2026 and 2027 Dynasty Rookie Rankings · Big Head GM", desc,
                body, crumbs=[("Fantasy", "fantasy.html")], nav="fantasy.html", scripts=("fantasy.js?v=10",))


# ---------- games ----------

def games_pages():
    hub = f"""
    <p class="eyebrow">BIG HEAD GM GAMES</p>
    <h1 class="in-title">Games</h1>
    <p class="in-sub">Quick games for when you're not on the clock. Free, no sign-up, and they work on your phone.</p>
    <h2 class="home-h2 gh-h2">Daily games <span class="gh-badge">NEW</span></h2>
    <p class="in-note">A new mystery player every day at midnight Eastern. Share your score and see if your friends can beat it.</p>
    <div class="gh-grid gh-daily">
      <a class="gh-card" href="goatle.html">
        <span class="gh-art gh-pl" aria-hidden="true"><i class="g">WR</i><i class="y">SF</i><i class="g">#80</i><i>💍3</i></span>
        <span class="gh-text"><b>GOATle <span class="gh-badge">NEW</span></b>
          <span>Guess the mystery NFL legend in 6 tries from his position, team, number, all-time rank, rings, era and All-Pros. New legend every day, or play unlimited.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card" href="prospectle.html">
        <span class="gh-art gh-pl" aria-hidden="true"><i class="g">SEC</i><i class="y">WR</i><i>6-2</i><i class="g">#7</i></span>
        <span class="gh-text"><b>Prospectle</b>
          <span>Guess the mystery 2027 prospect in 8 tries. Green is a match, yellow is close. New player every day, or play unlimited.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card" href="fantasle.html">
        <span class="gh-art gh-pl" aria-hidden="true"><i class="g">WR</i><i class="y">25.7</i><i>NFC W</i><i class="g">9</i></span>
        <span class="gh-text"><b>Fantasle</b>
          <span>Guess the mystery NFL fantasy player in 8 tries from his team, position and PPR points per game. New player every day, or play unlimited.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card" href="17-0.html">
        <span class="gh-art gh-p17" aria-hidden="true"><b>17-0</b><span>🟩🟩🟩🟩🟩🟩🟩🟩🟩</span></span>
        <span class="gh-text"><b>17-0</b>
          <span>Draft a PPR lineup one random team at a time, then play a 17-week season. Use 2026 teams or any team since 1999. Can you go undefeated?</span>
          <span class="pg-go">Play →</span></span>
      </a>
    </div>
    <h2 class="home-h2 gh-h2">More games</h2>
    <div class="gh-grid">
      <a class="gh-card" href="process.html">
        <span class="gh-art gh-pr" aria-hidden="true"><img src="process-cover.webp?v=3" srcset="process-cover-sm.webp?v=3 480w, process-cover.webp?v=3 1200w" sizes="(min-width: 900px) 480px, 100vw" alt="" width="1200" height="800" loading="lazy"></span>
        <span class="gh-text"><b>The Process <em class="fx-new">NEW</em></b>
          <span>College football dynasty: take over a program, win the 12-team playoff, send stars to the NFL Draft, then recruit and work the transfer portal. Don't get fired.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card" href="career.html">
        <span class="gh-art gh-juke" aria-hidden="true">{gm_tag("Detroit Lions", "happy", 60, "gh-gm")}{gm_tag("Dallas Cowboys", "shocked", 60, "gh-gm")}{gm_tag("Green Bay Packers", "focused", 60, "gh-gm")}</span>
        <span class="gh-text"><b>Career</b>
          <span>Start as a college recruit or go straight to the NFL. Chase the Heisman, get drafted and play a whole career week by week, all the way to the Hall of Fame.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card" href="franchise.html">
        <span class="gh-art gh-juke" aria-hidden="true">{gm_tag("Kansas City Chiefs", "happy", 60, "gh-gm")}{gm_tag("Philadelphia Eagles", "angry", 60, "gh-gm")}{gm_tag("Detroit Lions", "shocked", 60, "gh-gm")}</span>
        <span class="gh-text"><b>Franchise</b>
          <span>Draft 22 starters from every active NFL player against 31 GMs, then play the season, the playoffs and the Super Bowl.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card friends-only" href="online.html">
        <span class="gh-art gh-juke" aria-hidden="true">{gm_tag("Pittsburgh Steelers", "happy", 60, "gh-gm")}{gm_tag("Buffalo Bills", "trade", 60, "gh-gm")}{gm_tag("Washington Commanders", "focused", 60, "gh-gm")}</span>
        <span class="gh-text"><b>Online Franchise <em class="fx-new">NEW</em></b>
          <span>Up to 8 friends in one league. Draft real NFL players live, together, while computer GMs run the other teams.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card" href="blitz.html">
        <span class="gh-art gh-blitz" aria-hidden="true"><span>DRAFT</span><span>PASS</span></span>
        <span class="gh-text"><b>Draft Day Blitz</b>
          <span>20 prospects, 7 picks, 4 seconds each. Swipe to draft or pass, then see how your class grades out. New daily challenge every day.</span>
          <span class="pg-go">Play →</span></span>
      </a>
      <a class="gh-card" href="juke.html">
        <span class="gh-art gh-juke" aria-hidden="true">{gm_tag("Chicago Bears", "trade", 60, "gh-gm")}{gm_tag("New York Jets", "trade", 60, "gh-gm")}{gm_tag("Dallas Cowboys", "trade", 60, "gh-gm")}</span>
        <span class="gh-text"><b>Juke</b>
          <span>Run the ball as your own GM through 32 angry big-headed GMs. Collect footballs, unlock skins and power-ups, finish missions and claim a daily reward.</span>
          <span class="pg-go">Play →</span></span>
      </a>
    </div>
    {signup("games")}"""
    write("games/index.html", page("games/index.html", "Free Football Games: Prospectle, Fantasle, 17-0, Franchise, Draft Day Blitz and Juke · Big Head GM",
          "Free football games from Big Head GM: Prospectle, a daily guess-the-prospect game, Draft Day Blitz, a daily swipe-to-draft challenge, and Juke, an endless runner through 32 big-headed GMs.",
          hub, crumbs=[("Games", "games/")], nav="games/"))

    blitz = """
    <div class="gm-shell" id="blitz">
      <div class="gm-top">
        <div><p class="eyebrow" id="bz-eyebrow">DRAFT DAY BLITZ</p><h1 class="gm-title">Draft Day Blitz</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>

      <section id="bz-intro" class="gm-panel">
        <p class="pg-text">20 prospects flash by. You have <b>7 picks</b> and <b>4 seconds</b> on each one. Their rankings are hidden, so you have to know your prospects.</p>
        <ul class="gm-rules">
          <li><b>Swipe right</b> (or tap Draft) to take him.</li>
          <li><b>Swipe left</b> (or tap Pass) to let him go. No going back.</li>
          <li>Players at your <b>team needs</b> are worth 25% more.</li>
        </ul>
        <button class="start" id="bz-daily">Play today's challenge</button>
        <button class="secondary gm-wide" id="bz-free">Free play (random cards)</button>
        <p class="in-note" id="bz-record"></p>
      </section>

      <section id="bz-play" class="gm-panel" hidden>
        <div class="bz-hud">
          <span id="bz-left">Card 1 of 20</span>
          <span id="bz-needs"></span>
          <span id="bz-picks">7 picks left</span>
        </div>
        <div class="bz-timer" aria-hidden="true"><span id="bz-time"></span></div>
        <div class="bz-stage">
          <div class="bz-card" id="bz-card" tabindex="0" aria-live="polite"></div>
        </div>
        <div class="bz-buttons">
          <button class="secondary" id="bz-pass">← Pass</button>
          <button class="start" id="bz-draft">Draft →</button>
        </div>
        <ol class="bz-roster" id="bz-roster" aria-label="Your class so far"></ol>
      </section>

      <section id="bz-done" class="gm-panel" hidden>
        <div class="bz-grade"><span id="bz-letter">A</span><div><b id="bz-score"></b><span id="bz-detail"></span></div></div>
        <p class="bz-squares" id="bz-squares" aria-hidden="true"></p>
        <div class="bz-buttons">
          <button class="secondary" id="bz-share">Share result</button>
          <button class="start" id="bz-again">Play again</button>
        </div>
        <p class="in-note" id="bz-share-note" role="status"></p>
        <h2 class="home-h2">Your class</h2>
        <ol class="bb-list" id="bz-class"></ol>
        <h2 class="home-h2">Who you passed on</h2>
        <ol class="bb-list" id="bz-missed"></ol>
        <p class="pg-more"><a href="../?start=1">Now run a full mock draft →</a></p>
        <section class="nl" data-from="blitz" hidden>
      <h2>Get the weekly mock</h2>
      <p>One email a week: the new top 10, the biggest risers and fallers, and the #1 pick odds. Free, no spam, unsubscribe anytime.</p>
      <form class="nl-form" method="post">
        <label class="sr-only" for="nl-email-blitz">Email address</label>
        <input id="nl-email-blitz" type="email" name="email_address" placeholder="you@email.com" autocomplete="email" required>
        <button class="pg-button" type="submit">Sign up</button>
      </form>
      <p class="nl-note" role="status"></p>
    </section>
      </section>
    </div>"""
    write("games/blitz.html", page("games/blitz.html", "Draft Day Blitz: A Daily NFL Draft Game · Big Head GM",
          "Draft Day Blitz: 20 prospects, 7 picks, 4 seconds each. Swipe to draft or pass with rankings hidden, then get your grade. A new 2027 NFL Draft challenge every day.",
          blitz, nav="games/", scripts=("games/blitz.js?v=1",), body_class="info-page game-page"))

    juke = """
    <div class="gm-shell" id="juke">
      <div class="gm-top">
        <div><p class="eyebrow">BIG HEAD GM GAMES</p><h1 class="gm-title">Juke</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>
      <div class="jk-frame">
        <canvas id="jk-canvas" width="360" height="560" aria-label="Juke: dodge the big-headed GMs"></canvas>
        <div class="jk-overlay jk-menu" id="jk-start">
          <div class="jk-wallet"><span><i class="coin" aria-hidden="true"></i> <b class="jk-coins">0</b></span><span>Multiplier <b class="jk-mult">x1</b></span></div>
          <h2>Run through 32 angry GMs</h2>
          <p>You're running as your own GM. <b>Swipe</b> or tap a side to change lanes. Every football is a coin: spend coins here or on your GM's closet.</p>
          <label class="jk-hs" id="jk-headstart" hidden><input type="checkbox" id="jk-use-start" checked> Start with a helmet (<span id="jk-headstart-n">0</span> left)</label>
          <button class="start" id="jk-go">Start running</button>
          <div class="jk-nav">
            <button class="secondary" data-jk="jk-shop">🛒 Shop</button>
            <button class="secondary" id="jk-open-daily" data-jk="jk-daily">🎁 Daily reward</button>
          </div>
          <div class="jk-ms-box"><p class="jk-ms-h">Missions <small>finish all 3 to raise your multiplier</small></p><div id="jk-start-ms"></div></div>
          <p class="in-note" id="jk-best"></p>
        </div>
        <div class="jk-overlay jk-menu jk-scroll" id="jk-shop" hidden>
          <div class="jk-wallet"><button class="text-button" data-jk="jk-start">‹ Back</button><span><i class="coin" aria-hidden="true"></i> <b class="jk-coins">0</b></span></div>
          <h2>Shop</h2>
          <p class="jk-sub">Skins <small>your GM in a football uniform</small></p>
          <ul class="jk-skins" id="jk-skins"></ul>
          <p class="jk-sub">Power-ups <small>last longer each level</small></p>
          <ul class="jk-ups" id="jk-ups"></ul>
          <p class="in-note" id="jk-shop-note" role="status"></p>
        </div>
        <div class="jk-overlay jk-menu" id="jk-daily" hidden>
          <div class="jk-wallet"><button class="text-button" data-jk="jk-start">‹ Back</button><span><i class="coin" aria-hidden="true"></i> <b class="jk-coins">0</b></span></div>
          <h2>Daily reward</h2>
          <ol class="jk-days" id="jk-days"></ol>
          <button class="start" id="jk-claim">Claim today's reward</button>
          <p class="in-note" id="jk-daily-note" role="status"></p>
          <button class="secondary" data-jk="jk-start">Play</button>
        </div>
        <div class="jk-overlay" id="jk-revive" hidden>
          <h2>Keep running?</h2>
          <p>Spend <i class="coin" aria-hidden="true"></i> <b id="jk-revive-cost">300</b> to shake off the tackle.</p>
          <span class="jk-timer" id="jk-revive-time">4</span>
          <div class="bz-buttons">
            <button class="secondary" id="jk-revive-no">No thanks</button>
            <button class="start" id="jk-revive-yes">Keep running</button>
          </div>
        </div>
        <div class="jk-overlay jk-menu jk-scroll" id="jk-over" hidden>
          <span class="jk-tackler" id="jk-tackler"></span>
          <h2 id="jk-over-title">Tackled!</h2>
          <p id="jk-over-text"></p>
          <div class="jk-score" id="jk-over-score"></div>
          <div class="jk-ms-box" id="jk-over-missions"></div>
          <div class="bz-buttons">
            <button class="secondary" id="jk-share">Share</button>
            <button class="start" id="jk-retry">Run it back</button>
          </div>
          <div class="jk-nav"><button class="secondary" data-jk="jk-shop">🛒 Shop</button><button class="secondary" data-jk="jk-start">Menu</button></div>
          <p class="in-note" id="jk-share-note" role="status"></p>
        </div>
      </div>
      <p class="in-note jk-help">Swipe or tap left/right · arrow keys on a computer · P to pause</p>
    </div>"""
    write("games/juke.html", page("games/juke.html", "Juke: Dodge 32 Big-Headed GMs · Big Head GM",
          "Juke is a free endless-runner football game. Swipe to dodge 32 big-headed GMs, collect footballs, unlock skins and power-ups, finish missions and claim daily rewards.",
          juke, nav="games/", scripts=("games/juke.js?v=8",), body_class="info-page game-page"))

    franchise = f"""
    <div class="gm-shell fr-shell">
      <div class="gm-top">
        <div><p class="eyebrow">BIG HEAD GM GAMES</p><h1 class="gm-title">Franchise</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>
      <div id="fr-app" data-v="{FRANCHISE_V}"><p class="in-note">Loading every NFL player…</p></div>
    </div>"""
    write("games/franchise.html", page("games/franchise.html", "Franchise: Draft Any NFL Player and Play the Season · Big Head GM",
          "Franchise is a free NFL game: draft a 22-man starting lineup from every active NFL player in a snake draft against 31 GMs, then play the 2026 season, the playoffs and the Super Bowl.",
          franchise, nav="games/", scripts=(f"games/saves.js?v={SAVES_V}", f"games/franchise.js?v={FRANCHISE_V}"), body_class="info-page game-page"))

    career = f"""
    <div class="gm-shell fr-shell">
      <div class="gm-top">
        <div><p class="eyebrow">BIG HEAD GM GAMES</p><h1 class="gm-title">Career</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>
      <div id="cr-app" data-v="{FRANCHISE_V}"><p class="in-note">Loading the league…</p></div>
    </div>"""
    write("games/career.html", page("games/career.html", "Career: Create a Player and Play a Whole NFL Career · Big Head GM",
          "Career is a free NFL game: create a player, get drafted, play week by week, win awards, sign contracts, chase real NFL records and retire into the Hall of Fame.",
          career, nav="games/", scripts=(f"games/saves.js?v={SAVES_V}", f"games/career.js?v={CAREER_V}"), body_class="info-page game-page"))

    # The Process: a college football dynasty (games/process.js). Year one uses the real 2027 prospects on their schools.
    pdata = {"players": [[p["name"], p["position"], p["college"], p["rank"], p.get("year", ""),
                          round((p.get("expert") or {}).get("avg") or (p.get("adp") or {}).get("avg") or p["rank"], 1)] for p in players
                         if not (p["name"] == "Ryan Williams" and p["college"] == "Alabama")],   # same player as Ryan Coleman-Williams
             "order": [s_["team"] for s_ in json.load(open(os.path.join(HERE, "..", "docs", "data", "draft_order.json"), encoding="utf-8"))[:32]]}
    # college ratings for year one (mockdraft/college_ratings.csv): a prospect on the list gets his rating as a 7th field,
    # everyone else on the list joins his school's roster as "roster": [name, pos, school, rating]
    _nk = lambda n, sc: (re.sub(r"[^a-z ]", "", n.lower().replace(" jr", "").replace(" iii", "").replace(" ii", "")).strip(), sc)
    _cr = {_nk(r["name"], r["school"]): r for r in read_csv("college_ratings.csv")}
    _used = set()
    for row in pdata["players"]:
        k = _nk(row[0], row[2])
        row.append(int(_cr[k]["rating"]) if k in _cr else None)
        if k in _cr: _used.add(k)
    pdata["roster"] = [[r["name"], r["pos"], r["school"], int(r["rating"])] for k, r in _cr.items() if k not in _used]
    process = f"""
    <div class="gm-shell fr-shell pr-shell">
      <div class="gm-top">
        <div><p class="eyebrow">BIG HEAD GM GAMES</p><h1 class="gm-title">The Process</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>
      <div id="pr-app"><p class="in-note">Loading 68 programs…</p></div>
      <script type="application/json" id="pr-data">{json.dumps(pdata, separators=(",", ":")).replace("</", "<\\/")}</script>
    </div>"""
    college = f"""
    <div class="gm-shell fr-shell">
      <div class="gm-top">
        <div><p class="eyebrow">CAREER MODE</p><h1 class="gm-title">College Career</h1></div>
        <a class="gm-exit" href="career.html">Career</a>
      </div>
      <div id="cc-app"><p class="in-note">Loading…</p></div>
      <script type="application/json" id="pr-data">{json.dumps(pdata, separators=(",", ":")).replace("</", "<\\/")}</script>
    </div>"""
    write("games/college.html", page("games/college.html", "College Career: Recruit to Heisman to NFL Draft · Big Head GM",
          "College Career is a free football game: create a high school recruit, pick your school, win the starting job, chase the Heisman and the national title, then declare for the NFL Draft and go pro.",
          college, nav="games/career.html", scripts=(f"games/schools.js?v={PROCESS_V}", f"games/college.js?v={COLLEGE_V}"), body_class="info-page game-page", og_title="College Career: recruit to Heisman to the NFL"))
    story = f"""
    <div class="gm-shell fr-shell st-shell">
      <div class="gm-top">
        <div><p class="eyebrow">CAREER MODE · STORY</p><h1 class="gm-title">Story Mode</h1></div>
        <a class="gm-exit" href="career.html">Career</a>
      </div>
      <div id="cc-app"><p class="in-note">Loading…</p></div>
      <script type="application/json" id="pr-data">{json.dumps(pdata, separators=(",", ":")).replace("</", "<\\/")}</script>
    </div>"""
    write("games/story.html", page("games/story.html", "Story Mode: Tyrese Omah · Big Head GM",
          "Story Mode is a free football story game: play as Tyrese Omah, #25, from his freshman year at Pohama High under Coach Robinson to college and the NFL Draft.",
          story, nav="games/career.html", scripts=(f"games/story.js?v={STORY_V}", f"games/schools.js?v={PROCESS_V}", f"games/college.js?v={COLLEGE_V}"), body_class="info-page game-page st-page", og_title="Story Mode: Tyrese Omah"))
    write("games/process.html", page("games/process.html", "The Process: College Football Dynasty Game · Big Head GM",
          "The Process is a free college football dynasty game: take over a program, win the 12-team playoff, send stars to the NFL Draft, then recruit and work the transfer portal. Don't get fired.",
          process, nav="games/", scripts=(f"games/saves.js?v={SAVES_V}", f"games/schools.js?v={PROCESS_V}", f"games/process.js?v={PROCESS_V}"), body_class="info-page game-page fr-page", og_title="The Process: college football dynasty"))


# ---------- GOATle (the daily guess-the-legend game) ----------
# The Big Head GM all-time list, in order (same order as Career mode's Legends in docs/games/career.js).
# [name, pos, team, team name, number, rings (Super Bowls; NFL titles before the Super Bowl), first-team All-Pros, years]
# Main team = where he played the most or is best known. Checked against Pro Football Hall of Fame and Wikipedia.
GOATLE = [
    ["Tom Brady", "QB", "NE", "New England Patriots", 12, 7, 3, "2000–22"],
    ["Jerry Rice", "WR", "SF", "San Francisco 49ers", 80, 3, 10, "1985–2004"],
    ["Lawrence Taylor", "EDGE", "NYG", "New York Giants", 56, 2, 8, "1981–93"],
    ["Jim Brown", "RB", "CLE", "Cleveland Browns", 32, 1, 8, "1957–65"],
    ["Walter Payton", "RB", "CHI", "Chicago Bears", 34, 1, 5, "1975–87"],
    ["Joe Montana", "QB", "SF", "San Francisco 49ers", 16, 4, 3, "1979–94"],
    ["Peyton Manning", "QB", "IND", "Indianapolis Colts", 18, 2, 7, "1998–2015"],
    ["Barry Sanders", "RB", "DET", "Detroit Lions", 20, 0, 6, "1989–98"],
    ["Dan Marino", "QB", "MIA", "Miami Dolphins", 13, 0, 3, "1983–99"],
    ["Reggie White", "EDGE", "PHI", "Philadelphia Eagles", 92, 1, 8, "1985–2000"],
    ["Johnny Unitas", "QB", "IND", "Baltimore Colts", 19, 3, 5, "1956–73"],
    ["Otto Graham", "QB", "CLE", "Cleveland Browns", 14, 7, 7, "1946–55"],
    ["Dick Butkus", "LB", "CHI", "Chicago Bears", 51, 0, 5, "1965–73"],
    ["Bruce Smith", "EDGE", "BUF", "Buffalo Bills", 78, 0, 8, "1985–2003"],
    ["Ray Lewis", "LB", "BAL", "Baltimore Ravens", 52, 2, 7, "1996–2012"],
    ["Emmitt Smith", "RB", "DAL", "Dallas Cowboys", 22, 3, 4, "1990–2004"],
    ["Aaron Rodgers", "QB", "GB", "Green Bay Packers", 12, 1, 4, "2005–now"],
    ["Mean Joe Greene", "IDL", "PIT", "Pittsburgh Steelers", 75, 4, 5, "1969–81"],
    ["Randy Moss", "WR", "MIN", "Minnesota Vikings", 84, 0, 4, "1998–2012"],
    ["Anthony Munoz", "OT", "CIN", "Cincinnati Bengals", 78, 0, 9, "1980–92"],
    ["Patrick Mahomes", "QB", "KC", "Kansas City Chiefs", 15, 3, 2, "2017–now"],
    ["Aaron Donald", "IDL", "LAR", "Los Angeles Rams", 99, 1, 8, "2014–23"],
    ["John Elway", "QB", "DEN", "Denver Broncos", 7, 2, 0, "1983–98"],
    ["Eric Dickerson", "RB", "LAR", "Los Angeles Rams", 29, 0, 5, "1983–93"],
    ["Larry Allen", "IOL", "DAL", "Dallas Cowboys", 73, 1, 6, "1994–2007"],
    ["Don Hutson", "WR", "GB", "Green Bay Packers", 14, 3, 8, "1935–45"],
    ["Alan Page", "IDL", "MIN", "Minnesota Vikings", 88, 0, 5, "1967–81"],
    ["Brett Favre", "QB", "GB", "Green Bay Packers", 4, 1, 3, "1991–2010"],
    ["Junior Seau", "LB", "LAC", "San Diego Chargers", 55, 0, 6, "1990–2009"],
    ["Bruce Matthews", "IOL", "TEN", "Houston Oilers", 74, 0, 7, "1983–2001"],
    ["O.J. Simpson", "RB", "BUF", "Buffalo Bills", 32, 0, 5, "1969–79"],
    ["Emlen Tunnell", "S", "NYG", "New York Giants", 45, 2, 6, "1948–61"],
    ["Tony Gonzalez", "TE", "KC", "Kansas City Chiefs", 88, 0, 6, "1997–2013"],
    ["Deacon Jones", "EDGE", "LAR", "Los Angeles Rams", 75, 0, 5, "1961–74"],
    ["Sammy Baugh", "QB", "WAS", "Washington", 33, 2, 4, "1937–52"],
    ["Drew Brees", "QB", "NO", "New Orleans Saints", 9, 1, 1, "2001–20"],
    ["Rod Woodson", "CB", "PIT", "Pittsburgh Steelers", 26, 1, 6, "1987–2003"],
    ["Bob Lilly", "IDL", "DAL", "Dallas Cowboys", 74, 1, 7, "1961–74"],
    ["Mike Singletary", "LB", "CHI", "Chicago Bears", 50, 1, 7, "1981–92"],
    ["J.J. Watt", "EDGE", "HOU", "Houston Texans", 99, 0, 5, "2011–22"],
    ["Ronnie Lott", "S", "SF", "San Francisco 49ers", 42, 4, 8, "1981–94"],
    ["Night Train Lane", "CB", "DET", "Detroit Lions", 81, 0, 7, "1952–65"],
    ["Ed Reed", "S", "BAL", "Baltimore Ravens", 20, 1, 5, "2002–13"],
    ["Larry Fitzgerald", "WR", "ARI", "Arizona Cardinals", 11, 0, 1, "2004–20"],
    ["Roger Staubach", "QB", "DAL", "Dallas Cowboys", 12, 2, 0, "1969–79"],
    ["Steve Young", "QB", "SF", "San Francisco 49ers", 8, 3, 3, "1985–99"],
    ["Deion Sanders", "CB", "DAL", "Dallas Cowboys", 21, 2, 6, "1989–2005"],
    ["Rob Gronkowski", "TE", "NE", "New England Patriots", 87, 4, 4, "2010–21"],
    ["LaDainian Tomlinson", "RB", "LAC", "San Diego Chargers", 21, 0, 3, "2001–11"],
    ["Terrell Owens", "WR", "SF", "San Francisco 49ers", 81, 0, 5, "1996–2010"],
    ["Joe Thomas", "OT", "CLE", "Cleveland Browns", 73, 0, 6, "2007–17"],
    ["Adrian Peterson", "RB", "MIN", "Minnesota Vikings", 28, 0, 4, "2007–21"],
    ["Mel Blount", "CB", "PIT", "Pittsburgh Steelers", 47, 4, 2, "1970–83"],
    ["Earl Campbell", "RB", "TEN", "Houston Oilers", 34, 0, 3, "1978–85"],
    ["Darrell Green", "CB", "WAS", "Washington", 28, 2, 1, "1983–2002"],
    ["Steve Largent", "WR", "SEA", "Seattle Seahawks", 80, 0, 1, "1976–89"],
    ["Jack Lambert", "LB", "PIT", "Pittsburgh Steelers", 58, 4, 6, "1974–84"],
    ["Mike Webster", "IOL", "PIT", "Pittsburgh Steelers", 52, 4, 5, "1974–90"],
    ["Gale Sayers", "RB", "CHI", "Chicago Bears", 40, 0, 5, "1965–71"],
    ["Marshall Faulk", "RB", "LAR", "St. Louis Rams", 28, 1, 3, "1994–2005"],
    ["Travis Kelce", "TE", "KC", "Kansas City Chiefs", 87, 3, 4, "2013–now"],
    ["Jim Otto", "IOL", "LV", "Oakland Raiders", 0, 0, 10, "1960–74"],
    ["Jim Parker", "OT", "IND", "Baltimore Colts", 77, 2, 8, "1957–67"],
    ["Derrick Brooks", "LB", "TB", "Tampa Bay Buccaneers", 55, 1, 5, "1995–2008"],
    ["Gino Marchetti", "EDGE", "IND", "Baltimore Colts", 89, 2, 7, "1952–66"],
    ["Mike Haynes", "CB", "NE", "New England Patriots", 40, 1, 2, "1976–89"],
    ["Calvin Johnson", "WR", "DET", "Detroit Lions", 81, 0, 3, "2007–15"],
    ["Merlin Olsen", "IDL", "LAR", "Los Angeles Rams", 74, 0, 5, "1962–76"],
    ["Ken Houston", "S", "WAS", "Washington", 27, 0, 2, "1967–80"],
    ["Marvin Harrison", "WR", "IND", "Indianapolis Colts", 88, 1, 3, "1996–2008"],
    ["Jonathan Ogden", "OT", "BAL", "Baltimore Ravens", 75, 1, 4, "1996–2007"],
    ["Lance Alworth", "WR", "LAC", "San Diego Chargers", 19, 2, 6, "1962–72"],
    ["Randy White", "IDL", "DAL", "Dallas Cowboys", 54, 1, 7, "1975–88"],
    ["Lenny Moore", "RB", "IND", "Baltimore Colts", 24, 2, 5, "1956–67"],
    ["Brian Dawkins", "S", "PHI", "Philadelphia Eagles", 20, 0, 4, "1996–2011"],
    ["Jack Ham", "LB", "PIT", "Pittsburgh Steelers", 59, 4, 6, "1971–82"],
    ["Randall McDaniel", "IOL", "MIN", "Minnesota Vikings", 64, 0, 7, "1988–2001"],
    ["Larry Wilson", "S", "ARI", "St. Louis Cardinals", 8, 0, 5, "1960–72"],
    ["Kellen Winslow", "TE", "LAC", "San Diego Chargers", 80, 0, 3, "1979–87"],
    ["Joe Schmidt", "LB", "DET", "Detroit Lions", 56, 2, 8, "1953–65"],
    ["John Hannah", "IOL", "NE", "New England Patriots", 73, 0, 7, "1973–85"],
    ["Shannon Sharpe", "TE", "DEN", "Denver Broncos", 84, 3, 4, "1990–2003"],
    ["Franco Harris", "RB", "PIT", "Pittsburgh Steelers", 32, 4, 1, "1972–84"],
    ["Derrick Henry", "RB", "TEN", "Tennessee Titans", 22, 0, 1, "2016–now"],
    ["Michael Irvin", "WR", "DAL", "Dallas Cowboys", 88, 3, 1, "1988–99"],
    ["Paul Warfield", "WR", "MIA", "Miami Dolphins", 42, 3, 3, "1964–77"],
    ["Terry Bradshaw", "QB", "PIT", "Pittsburgh Steelers", 12, 4, 1, "1970–83"],
    ["Warren Sapp", "IDL", "TB", "Tampa Bay Buccaneers", 99, 1, 4, "1995–2007"],
    ["Fran Tarkenton", "QB", "MIN", "Minnesota Vikings", 10, 0, 1, "1961–78"],
    ["Mike Ditka", "TE", "CHI", "Chicago Bears", 89, 2, 2, "1961–72"],
    ["Forrest Gregg", "OT", "GB", "Green Bay Packers", 75, 6, 7, "1956–71"],
    ["Rosey Brown", "OT", "NYG", "New York Giants", 79, 1, 6, "1953–65"],
    ["Chuck Bednarik", "LB", "PHI", "Philadelphia Eagles", 60, 2, 6, "1949–62"],
    ["Buck Buchanan", "IDL", "KC", "Kansas City Chiefs", 86, 1, 4, "1963–75"],
    ["Dwight Stephenson", "IOL", "MIA", "Miami Dolphins", 57, 0, 4, "1980–87"],
    ["Bart Starr", "QB", "GB", "Green Bay Packers", 15, 5, 1, "1956–71"],
    ["Adam Vinatieri", "K", "NE", "New England Patriots", 4, 4, 3, "1996–2019"],
    ["Derrick Thomas", "EDGE", "KC", "Kansas City Chiefs", 58, 0, 2, "1989–99"],
    ["Dermontti Dawson", "IOL", "PIT", "Pittsburgh Steelers", 63, 0, 6, "1988–2000"],
    ["Charles Woodson", "CB", "LV", "Oakland Raiders", 24, 1, 4, "1998–2015"],
    ["Tony Dorsett", "RB", "DAL", "Dallas Cowboys", 33, 1, 1, "1977–88"],
    ["Troy Polamalu", "S", "PIT", "Pittsburgh Steelers", 43, 2, 4, "2003–14"],
    ["Michael Strahan", "EDGE", "NYG", "New York Giants", 92, 1, 4, "1993–2007"],
    ["Larry Little", "IOL", "MIA", "Miami Dolphins", 66, 2, 5, "1967–80"],
    ["Sean Taylor", "S", "WAS", "Washington", 21, 0, 0, "2004–07"],
    ["Troy Aikman", "QB", "DAL", "Dallas Cowboys", 8, 3, 0, "1989–2000"],
    ["Steve Van Buren", "RB", "PHI", "Philadelphia Eagles", 15, 2, 5, "1944–51"],
    ["Marion Motley", "RB", "CLE", "Cleveland Browns", 76, 5, 2, "1946–55"],
    ["Marcus Allen", "RB", "LV", "Los Angeles Raiders", 32, 1, 2, "1982–97"],
    ["Devin Hester", "KR", "CHI", "Chicago Bears", 23, 0, 3, "2006–16"],
    ["Mel Hein", "IOL", "NYG", "New York Giants", 7, 2, 8, "1931–45"],
    ["Danny Fortmann", "IOL", "CHI", "Chicago Bears", 21, 3, 6, "1936–43"],
    ["Lee Roy Selmon", "EDGE", "TB", "Tampa Bay Buccaneers", 63, 0, 1, "1976–84"],
    ["Ray Guy", "P", "LV", "Oakland Raiders", 8, 3, 6, "1973–86"],
    ["Raymond Berry", "WR", "IND", "Baltimore Colts", 82, 2, 3, "1955–67"],
    ["Cris Carter", "WR", "MIN", "Minnesota Vikings", 80, 0, 2, "1987–2002"],
    ["John Mackey", "TE", "IND", "Baltimore Colts", 88, 1, 1, "1963–72"],
    ["Thurman Thomas", "RB", "BUF", "Buffalo Bills", 34, 0, 2, "1988–2000"],
    ["Kurt Warner", "QB", "LAR", "St. Louis Rams", 13, 1, 2, "1998–2009"],
    ["Dan Fouts", "QB", "LAC", "San Diego Chargers", 14, 0, 1, "1973–87"],
    ["Justin Tucker", "K", "BAL", "Baltimore Ravens", 9, 1, 5, "2012–24"],
    ["Art Shell", "OT", "LV", "Oakland Raiders", 78, 2, 2, "1968–82"],
    ["Gene Upshaw", "IOL", "LV", "Oakland Raiders", 63, 2, 3, "1967–81"],
    ["Ray Nitschke", "LB", "GB", "Green Bay Packers", 66, 5, 2, "1958–72"],
    ["John Randle", "IDL", "MIN", "Minnesota Vikings", 93, 0, 6, "1990–2003"],
    ["Ted Hendricks", "LB", "LV", "Oakland Raiders", 83, 4, 4, "1969–83"],
    ["Champ Bailey", "CB", "DEN", "Denver Broncos", 24, 0, 3, "1999–2013"],
    ["Paul Krause", "S", "MIN", "Minnesota Vikings", 22, 0, 3, "1964–79"],
    ["Morten Andersen", "K", "NO", "New Orleans Saints", 7, 0, 4, "1982–2007"],
]


def goatle_page():
    rows = [[n, pos, ab, team, num, i + 1, rings, ap, yrs, int(yrs[:4]) // 10 * 10] for i, (n, pos, ab, team, num, rings, ap, yrs) in enumerate(GOATLE)]
    data = json.dumps(rows, separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/")
    body = f"""
    <div class="gm-shell pl-shell gt-shell" id="goatle">
      <div class="gm-top">
        <div><p class="eyebrow" id="pl-eyebrow">DAILY</p><h1 class="gm-title">GOATle</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>
      <div class="in-chips pl-modes" id="pl-modes">
        <button class="filter active" data-mode="daily" aria-pressed="true">Daily</button>
        <button class="filter" data-mode="unlimited" aria-pressed="false">Unlimited</button>
        <button class="filter" data-mode="help" aria-pressed="false">How to play</button>
        <button class="filter" data-mode="stats" aria-pressed="false">Stats</button>
      </div>

      <section class="gm-panel" id="pl-help" hidden>
        <p class="pg-text">Guess the mystery <b>NFL legend</b> in <b>6 tries</b>. Every answer is on the Big Head GM all-time list of the {len(GOATLE)} greatest players ever. After each guess, every box tells you how close you are.</p>
        <ul class="gm-rules">
          <li><span class="pl-key g"></span> <b>Green</b>: exact match.</li>
          <li><span class="pl-key y"></span> <b>Yellow</b>: close. Same side of the ball (offense, defense or special teams), a team in the same division, jersey number within 2, all-time rank within 3, rings within 1, started one decade off, All-Pros within 2.</li>
          <li>Arrows tell you about the <b>mystery legend</b> compared with your guess: <b>↑ Higher / ↓ Lower</b> number, <b>↑ Better / ↓ Worse</b> all-time rank (better means closer to #1), <b>↑ More / ↓ Fewer</b> rings and All-Pros, <b>↑ Newer / ↓ Older</b> era.</li>
          <li><b>Team</b> is the team he's best known for. <b>Rings</b> are Super Bowl wins (NFL titles for players before the Super Bowl). <b>Era</b> is the decade he started. <b>All-Pro</b> counts first-team All-Pro selections.</li>
        </ul>
        <p class="pg-text">The daily legend is the same for everyone and changes at midnight Eastern. Unlimited gives you a new legend every round.</p>
        <button class="start gm-wide" id="pl-help-close">Play</button>
      </section>

      <section class="gm-panel" id="pl-stats" hidden>
        <div class="pl-statrow" id="pl-statrow"></div>
        <h2 class="home-h2">Guesses (daily)</h2>
        <div class="pl-dist" id="pl-dist"></div>
        <button class="start gm-wide" id="pl-stats-close">Back to the game</button>
      </section>

      <section class="gm-panel" id="pl-game">
        <div class="pl-mystery" id="pl-mystery" aria-hidden="true"></div>
        <p class="in-note pl-count" id="pl-count">Guess 1 of 6</p>
        <div class="pl-head" aria-hidden="true"><span>Pos</span><span>Team</span><span>#</span><span>Rank</span><span>Rings</span><span>Era</span><span>All-Pro</span></div>
        <ol class="pl-board" id="pl-board" aria-live="polite"></ol>
        <div class="pl-search">
          <label class="sr-only" for="pl-input">Guess a legend</label>
          <input id="pl-input" type="search" placeholder="Type a legend's name" autocomplete="off" autocapitalize="words" spellcheck="false">
          <ul class="pl-suggest" id="pl-suggest" role="listbox" hidden></ul>
        </div>
        <div class="pl-done" id="pl-done" hidden>
          <div class="pl-reveal">
            <span class="pl-gm" id="pl-gm"></span>
            <div><p class="pl-result" id="pl-result"></p><a class="pl-name" id="pl-answer" href="#"></a><span class="pl-meta" id="pl-meta"></span></div>
          </div>
          <p class="bz-squares pl-squares" id="pl-squares" aria-hidden="true"></p>
          <div class="bz-buttons">
            <button class="secondary" id="pl-share">Share</button>
            <button class="start" id="pl-next">Play unlimited</button>
          </div>
          <p class="in-note" id="pl-share-note" role="status"></p>
          <p class="in-note" id="pl-countdown"></p>
          <p class="in-note">Chase these legends yourself in <a href="career.html">Career mode</a>.</p>
        </div>
        <button class="pl-giveup" id="pl-giveup">Give up</button>
      </section>
      {signup("goatle")}
    </div>
    <script type="application/json" id="pl-data">{data}</script>"""
    write("games/goatle.html", page("games/goatle.html", "GOATle: Guess the NFL Legend · Big Head GM",
          "GOATle is a free daily NFL legends guessing game. Guess the mystery all-time great in 6 tries from his position, team, jersey number, all-time rank, rings, era and All-Pros. Play daily or unlimited.",
          body, nav="games/", scripts=("games/mystery.js?v=4", f"games/goatle.js?v={GOATLE_V}"), body_class="info-page game-page", og_title="GOATle: guess today's mystery NFL legend"))


# ---------- Prospectle (the daily guess-the-prospect game) ----------

CONF = {}
for conf, schools in {
    "SEC": "Alabama|Arkansas|Auburn|Florida|Georgia|Kentucky|LSU|Mississippi State|Missouri|Oklahoma|Ole Miss|South Carolina|Tennessee|Texas|Texas A&M|Vanderbilt",
    "Big Ten": "Illinois|Indiana|Iowa|Maryland|Michigan|Michigan State|Minnesota|Nebraska|Northwestern|Ohio State|Oregon|Penn State|Rutgers|UCLA|USC|Washington|Wisconsin",
    "ACC": "California|Clemson|Duke|Florida State|Georgia Tech|Louisville|Miami (FL)|NC State|North Carolina|Pittsburgh|SMU|Stanford|Syracuse|Virginia|Virginia Tech|Wake Forest",
    "Big 12": "Arizona State|BYU|Baylor|Cincinnati|Colorado|Houston|Kansas State|Oklahoma State|TCU|Texas Tech|UCF|Utah|West Virginia",
    "Independent": "Notre Dame",
    "Pac-12": "Boise State|Fresno State",
    "Mountain West": "Nevada|UNLV",
    "American": "Army|Florida Atlantic|Memphis|Temple|Tulsa|UTSA",
    "C-USA": "Liberty",
    "FCS": "Austin Peay|North Dakota State|Youngstown State|Yale",
}.items():
    for school in schools.split("|"):
        CONF[school] = conf
PROSPECTLE_POOL = 75         # the daily answer is always one of the top 75 on the board


def prospectle_page():
    rows = []
    def _csv(name):
        try:
            with open(os.path.join(HERE, name), newline="", encoding="utf-8") as fh:
                return list(csv.DictReader(fh))
        except OSError:
            return []
    pnum = {r["name"]: r["number"] for r in _csv("prospect_jerseys.csv")}
    pcol = {r["college"]: [r["color"], r["alt"]] for r in _csv("college_colors.csv")}
    for p in players:
        a = p.get("adp") or {}
        ft, inch = (p["height"].split("-") + ["0"])[:2] if p.get("height") else ("0", "0")
        rows.append([p["name"], p["slug"], p["position"], p["college"], CONF.get(p["college"], "Other"),
                     int(ft) * 12 + int(inch), int(p.get("weight") or 0), p["year"],
                     round(a["avg"]) if a.get("avg") and a.get("pct", 0) >= 50 else 0,
                     a.get("team", ""), 1 if p["rank"] <= PROSPECTLE_POOL else 0, p["rank"], pnum.get(p["name"], "")])
    missing = sorted({p["college"] for p in players if p["college"] not in CONF})
    assert not missing, f"add these schools to CONF: {missing}"
    data = json.dumps(rows, separators=(",", ":")).replace("</", "<\\/")
    colors = json.dumps(pcol, separators=(",", ":")).replace("</", "<\\/")
    body = f"""
    <div class="gm-shell pl-shell" id="prospectle">
      <div class="gm-top">
        <div><p class="eyebrow" id="pl-eyebrow">DAILY</p><h1 class="gm-title">Prospectle</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>
      <div class="in-chips pl-modes" id="pl-modes">
        <button class="filter active" data-mode="daily" aria-pressed="true">Daily</button>
        <button class="filter" data-mode="unlimited" aria-pressed="false">Unlimited</button>
        <button class="filter" data-mode="help" aria-pressed="false">How to play</button>
        <button class="filter" data-mode="stats" aria-pressed="false">Stats</button>
      </div>

      <section class="gm-panel" id="pl-help" hidden>
        <p class="pg-text">Guess the mystery <b>2027 NFL Draft prospect</b> in <b>8 tries</b>. After each guess, every box tells you how close you are.</p>
        <ul class="gm-rules">
          <li><span class="pl-key g"></span> <b>Green</b>: exact match.</li>
          <li><span class="pl-key y"></span> <b>Yellow</b>: close. Same position group, height within 2 inches, weight within 10 lbs, class one year off, big board rank within 10, jersey number within 2.</li>
          <li>Arrows and words tell you about the <b>mystery player</b> compared with your guess: <b>↑ Taller / ↓ Shorter</b>, <b>↑ Heavier / ↓ Lighter</b>, <b>↑ Older / ↓ Younger</b> (class), and <b>↑ Better / ↓ Worse</b> for big board rank (better means closer to #1).</li>
          <li><b>Rank</b> is his spot on the 2027 big board (#1 is the top prospect). <b>↑</b> means the mystery player is ranked lower (a bigger number).</li>
        </ul>
        <p class="pg-text">The daily player is the same for everyone and changes at midnight Eastern. Unlimited gives you a new player every round.</p>
        <button class="start gm-wide" id="pl-help-close">Play</button>
      </section>

      <section class="gm-panel" id="pl-stats" hidden>
        <div class="pl-statrow" id="pl-statrow"></div>
        <h2 class="home-h2">Guesses (daily)</h2>
        <div class="pl-dist" id="pl-dist"></div>
        <button class="start gm-wide" id="pl-stats-close">Back to the game</button>
      </section>

      <section class="gm-panel" id="pl-game">
        <div class="pl-mystery" id="pl-mystery" aria-hidden="true"></div>
        <p class="in-note pl-count" id="pl-count">Guess 1 of 8</p>
        <div class="pl-head" aria-hidden="true"><span>School</span><span>Conf</span><span>Pos</span><span>#</span><span>Ht</span><span>Wt</span><span>Class</span><span>Rank</span></div>
        <ol class="pl-board" id="pl-board" aria-live="polite"></ol>
        <div class="pl-search">
          <label class="sr-only" for="pl-input">Guess a 2027 prospect</label>
          <input id="pl-input" type="search" placeholder="Type a prospect's name" autocomplete="off" autocapitalize="words" spellcheck="false">
          <ul class="pl-suggest" id="pl-suggest" role="listbox" hidden></ul>
        </div>
        <div class="pl-done" id="pl-done" hidden>
          <div class="pl-reveal">
            <span class="pl-gm" id="pl-gm"></span>
            <div><p class="pl-result" id="pl-result"></p><a class="pl-name" id="pl-answer" href="#"></a><span class="pl-meta" id="pl-meta"></span></div>
          </div>
          <p class="bz-squares pl-squares" id="pl-squares" aria-hidden="true"></p>
          <div class="bz-buttons">
            <button class="secondary" id="pl-share">Share</button>
            <button class="start" id="pl-next">Play unlimited</button>
          </div>
          <p class="in-note" id="pl-share-note" role="status"></p>
          <p class="in-note" id="pl-countdown"></p>
        </div>
        <button class="pl-giveup" id="pl-giveup">Give up</button>
      </section>
      {signup("prospectle")}
    </div>
    <script type="application/json" id="pl-data">{data}</script>
    <script type="application/json" id="pl-colors">{colors}</script>"""
    write("games/prospectle.html", page("games/prospectle.html", "Prospectle: Guess the 2027 NFL Draft Prospect · Big Head GM",
          "Prospectle is a free daily NFL draft guessing game. Guess the mystery 2027 prospect in 8 tries using his school, conference, position, size, class and projected pick. Play daily or unlimited.",
          body, nav="games/", scripts=("games/mystery.js?v=4", "games/prospectle.js?v=9"), body_class="info-page game-page", og_title="Prospectle: guess today's mystery 2027 NFL Draft prospect"))


# ---------- NFL fantasy player profiles (docs/fantasy/<player>.html) ----------

FF_POS_NAME = {"QB": "quarterback", "RB": "running back", "WR": "wide receiver", "TE": "tight end"}
FF_POS_PLURAL = {"QB": "quarterbacks", "RB": "running backs", "WR": "wide receivers", "TE": "tight ends"}


_GL = {}


def game_log(name, pos, team):
    """one row per week of the season so far: opponent, result, the stats that matter for his position, PPR points.
    Includes games from the week in progress once they're final, and marks byes and games he missed."""
    if not _GL:
        rows = fantasy.read("fantasy_weekly.csv")
        if os.path.exists(os.path.join(fantasy.HERE, "fantasy_live.csv")):
            rows += fantasy.read("fantasy_live.csv")
        have = set()                                   # (team, week) with stats loaded
        for r in rows:
            _GL.setdefault(fantasy._key(r["name"]), []).append(r)
            have.add((r["team"], int(r["week"])))
        games = {}
        for g in fantasy.read("fantasy_schedule.csv"):
            w = int(g["week"])
            done = g.get("away_score", "") != ""
            for me, op, home in ((g["away"], g["home"], False), (g["home"], g["away"], True)):
                sc = (int(g["away_score"]), int(g["home_score"])) if done else None
                mine, theirs = (sc[1], sc[0]) if (sc and home) else (sc if sc else (None, None))
                games[(me, w)] = {"opp": op, "home": home, "done": done and (me, w) in have, "us": mine, "them": theirs}   # final but no stats yet: wait
        _GL["__games__"] = games
    games = _GL["__games__"]
    mine = sorted(_GL.get(fantasy._key(name), []), key=lambda r: int(r["week"]))
    if not mine:
        return ""
    by_week = {int(r["week"]): r for r in mine}
    last = max(w for (t, w), g in games.items() if g["done"])
    first = min(by_week)
    f = fantasy.f
    n = lambda r, c: int(f(r.get(c, 0)))
    if pos == "QB":
        cols = ["Cmp/Att", "Yds", "TD", "INT", "Rush"]
        cells = lambda r: [f"{n(r, 'cmp')}/{n(r, 'att')}", n(r, "pass_yds"), n(r, "pass_td"), n(r, "int"), n(r, "rush_yds")]
    elif pos == "RB":
        cols = ["Car", "Rush", "Rec", "Yds", "TD"]
        cells = lambda r: [n(r, "car"), n(r, "rush_yds"), n(r, "rec"), n(r, "rec_yds"), n(r, "rush_td") + n(r, "rec_td")]
    else:
        cols = ["Tgt", "Rec", "Yds", "TD"]
        cells = lambda r: [n(r, "tgt"), n(r, "rec"), n(r, "rec_yds"), n(r, "rec_td") + n(r, "rush_td")]
    best = max((fantasy.points(r, "ppr") for r in mine), default=0)
    out, tot, tot_pts = [], [0] * len(cols), 0.0
    for w in range(1, last + 1):
        r = by_week.get(w)
        t = r["team"] if r else (mine[-1]["team"] if w > int(mine[-1]["week"]) else next((x["team"] for x in mine if int(x["week"]) >= w), team))
        g = games.get((t, w))
        if not g:
            if w > first:
                out.append(f'<tr class="gl-off"><th scope="row">{w}</th><td class="gl-l" colspan="{len(cols) + 2}">Bye</td></tr>')
            continue
        if not g["done"]:
            continue
        where = ("vs " if g["home"] else "@ ") + g["opp"]
        res = ("W" if g["us"] > g["them"] else "L" if g["us"] < g["them"] else "T") + f' {g["us"]}-{g["them"]}'
        if not r:
            if w < first:
                continue                                    # before his first game (not on the team yet, or a rookie)
            out.append(f'<tr class="gl-off"><th scope="row">{w}</th><td class="gl-l">{where}<i>{res}</i></td>'
                       f'<td class="gl-l" colspan="{len(cols) + 1}">Did not play</td></tr>')
            continue
        vals = cells(r)
        pts = fantasy.points(r, "ppr")
        tot_pts += pts
        for i, v in enumerate(vals):
            if isinstance(v, int):
                tot[i] += v
        cls = " gl-top" if pts == best and pts > 0 else ""
        out.append(f'<tr class="gl-row{cls}"><th scope="row">{w}</th><td class="gl-l">{where}<i class="gl-res {res[0]}">{res}</i></td>'
                   + "".join(f"<td>{esc(str(v))}</td>" for v in vals) + f'<td class="gl-pts"><b>{pts:.1f}</b></td></tr>')
    if pos == "QB":
        comp = sum(n(r, "cmp") for r in mine); att = sum(n(r, "att") for r in mine)
        tot[0] = f"{comp}/{att}"
    games_played = len(mine)
    foot = (f'<tr class="gl-tot"><th scope="row">All</th><td class="gl-l">{games_played} game{"s" if games_played != 1 else ""}</td>'
            + "".join(f"<td>{t_:,}</td>" if isinstance(t_, int) else f"<td>{t_}</td>" for t_ in tot)
            + f'<td class="gl-pts"><b>{tot_pts:.1f}</b></td></tr>')
    head = '<th scope="col">Wk</th><th scope="col" class="gl-l">Game</th>' + "".join(f'<th scope="col">{c}</th>' for c in cols + ["PPR"])
    return (f'<div class="gl-wrap"><table class="gl-table"><thead><tr>{head}</tr></thead>'
            f'<tbody>{"".join(out)}</tbody><tfoot>{foot}</tfoot></table></div>')


def nfl_profiles():
    lead = fantasy.leaders()
    rosd = fantasy.rest_of_season()
    ros = {r["n"]: r for r in rosd["players"]}
    raw = {r["name"]: r for r in fantasy.read("fantasy_stats.csv")}
    full = {FF_TEAM[a]: next(t for t in team_names if t.endswith(FF_TEAM[a])) for a in FF_TEAM}
    fmts = [k for k, _ in fantasy.FORMATS]
    rank, prank = {}, {}
    for k in fmts:
        for i, r in enumerate(sorted(lead, key=lambda r: -r["s"][k]), 1):
            rank[(r["n"], k)] = i
        for pos in FF_POS_NAME:
            for i, r in enumerate(sorted([x for x in lead if x["p"] == pos], key=lambda r: -r["s"][k]), 1):
                prank[(r["n"], k)] = i
    count = {pos: sum(1 for r in lead if r["p"] == pos) for pos in FF_POS_NAME}
    paths = []
    for r in lead:
        n, pos, g = r["n"], r["p"], r["g"]
        st = raw[n]
        f = fantasy.f
        team = full.get(FF_TEAM.get(r["t"], ""), r["t"])
        sl = slug(n)
        ppr, ppg = r["s"]["ppr"], r["s"]["ppr"] / g
        who = f"a free agent {FF_POS_NAME[pos]}" if r["t"] == "FA" else f"a {FF_POS_NAME[pos]} for the {team}"
        intro = (f"{n} is {who}. {fantasy.STATS_AS_OF[0].upper() + fantasy.STATS_AS_OF[1:]}, "
                 f"he has {ppr:.1f} PPR fantasy points in {g} game{'s' if g != 1 else ''}, an average of {ppg:.1f} points per game (PPG). That ranks "
                 f"{ordinal(prank[(n, 'ppr')])} among {count[pos]} {FF_POS_PLURAL[pos]} and {ordinal(rank[(n, 'ppr')])} among all "
                 f"{len(lead)} players in PPR scoring.")
        if r["line"]:
            intro += f" His season so far: {r['line']}."
        x = ros.get(n)
        if x:
            i = x.get("inj")
            if i:
                hurt = f" ({i['inj'].split(' (')[0].lower()})" if i.get("inj") else ""
                if i["s"] == "season":
                    intro += f" He's out for the season{hurt}."
                elif i["s"] == "ir":
                    intro += f" He's on injured reserve{hurt}" + (f" and is expected back around Week {i['back']}." if i.get("back") and i["back"] < 99 else ".")
                elif i["s"] == "out":
                    intro += f" He's out{hurt}" + (f" until about Week {i['back']}." if i.get("back") else ".")
                else:
                    intro += f" He's {i['s']} for Week {rosd['from']}{hurt}."
            q = x.get("qb")
            if q:
                intro += (f" The {short(team)} have a new starting quarterback, {q['name']}"
                          f"{' (expected)' if q['status'] == 'expected' else ''}, which should {'help' if q['m'] > 1 else 'hurt'} his numbers a little.")
            if x["ros"]["ppr"] > 0:
                intro += (f" For the rest of the season (Weeks {rosd['from']}–{rosd['to']}) we project {x['ros']['ppr']:.0f} PPR points,"
                          f" counting his bye, matchups and any games he'll miss.")

        fmt_rows = "".join(
            f'<tr><th scope="row">{label}</th><td><b>{r["s"][k]:.1f}</b></td><td>{r["s"][k] / g:.1f}</td>'
            f'<td>{pos}{prank[(n, k)]}</td><td>#{rank[(n, k)]}</td></tr>'
            for k, label in fantasy.FORMATS if k != "tep" or pos == "TE")

        tiles = [("Games", g)]
        if pos == "QB":
            tiles += [("Pass yds", f(st["pass_yds"])), ("Pass TD", f(st["pass_td"])), ("INT", f(st["int"])),
                      ("Rush yds", f(st["rush_yds"])), ("Rush TD", f(st["rush_td"]))]
        elif pos == "RB":
            tiles += [("Rush yds", f(st["rush_yds"])), ("Rush TD", f(st["rush_td"])), ("Catches", f(st["rec"])),
                      ("Rec yds", f(st["rec_yds"])), ("Rec TD", f(st["rec_td"]))]
        else:
            tiles += [("Catches", f(st["rec"])), ("Rec yds", f(st["rec_yds"])), ("Rec TD", f(st["rec_td"])),
                      ("Per catch", round(f(st["rec_yds"]) / f(st["rec"]), 1) if f(st["rec"]) else "—")]
            if f(st["rush_yds"]) or f(st["rush_td"]):
                tiles += [("Rush yds", f(st["rush_yds"])), ("Rush TD", f(st["rush_td"]))]
        show = lambda v: v if isinstance(v, str) else (f"{int(v):,}" if float(v).is_integer() else f"{v:g}")
        tiles_html = "".join(f"<div><dt>{esc(k)}</dt><dd>{esc(show(v))}</dd></div>" for k, v in tiles)

        def mini(rows, me=None):
            return "".join(
                f'<li class="bb-row{" me" if q["n"] == me else ""}"><span class="bb-rank">{q["p"]}{prank[(q["n"], "ppr")]}</span>'
                f'<span class="bb-text"><a class="bb-name" href="{slug(q["n"])}.html">{esc(q["n"])}</a>'
                f'<span class="bb-meta">{esc(FF_TEAM.get(q["t"], q["t"]))} · {q["s"]["ppr"]:.1f} pts · {q["g"]} GP</span></span>'
                f'<span class="ff-ppg"><b>{q["s"]["ppr"] / q["g"]:.1f}</b><span>PPR PPG</span></span></li>' for q in rows)
        order = list(FF_POS_NAME)
        mates = sorted([q for q in lead if q["t"] == r["t"]], key=lambda q: (order.index(q["p"]), -q["s"]["ppr"]))
        mates_html = ""
        for ps in order:
            grp = [q for q in mates if q["p"] == ps]
            if grp:
                mates_html += f'<h3 class="ff-grp">{FF_POS_PLURAL[ps].capitalize()}</h3><ol class="bb-list">{mini(grp, n)}</ol>'
        same = sorted([q for q in lead if q["p"] == pos], key=lambda q: -q["s"]["ppr"])
        i = prank[(n, "ppr")] - 1
        start = max(0, min(i - 3, len(same) - 7))
        peers = same[start:start + 7]

        body = f"""
    <p class="eyebrow">2026 FANTASY PROFILE</p>
    <div class="pg-head">
      {gm_tag(team, "happy", 64, "avatar ff-head-gm")}
      <div>
        <h1 class="pg-title">{esc(n)}</h1>
        <p class="pg-meta">{pos} · {esc(team)} · {pos}{prank[(n, 'ppr')]} in PPR</p>
      </div>
    </div>
    <div class="mt-row"><button class="mt-btn" data-mt="{sl}" aria-pressed="false">+ Add to My Team</button>
      <span class="mt-note" hidden>Saved. <a href="../my-team.html">See your lineup →</a></span></div>
    <p class="pg-text">{esc(intro)}</p>

    <section class="pg-section">
      <h2 class="home-h2">Fantasy points by scoring</h2>
      <div class="od-wrap">
        <table class="od-table ff-fmt-table">
          <thead><tr><th scope="col">Scoring</th><th scope="col">Points</th><th scope="col">PPG</th><th scope="col">{pos} rank</th><th scope="col">Overall</th></tr></thead>
          <tbody>{fmt_rows}</tbody>
        </table>
      </div>
      <p class="in-note">Standard: 1 point per 10 rushing or receiving yards, 6 per touchdown, 1 per 25 passing yards, 4 per passing TD, minus 2 per interception. Half PPR and PPR add half or a full point per catch.{' TE Premium adds another half point per catch for tight ends.' if pos == 'TE' else ''}</p>
    </section>

    {f'<section class="pg-section"><h2 class="home-h2">Latest news</h2>{player_news(n)}</section>' if player_news(n) else ""}

    <section class="pg-section">
      <h2 class="home-h2">2026 stats</h2>
      <p class="in-note">{esc(fantasy.STATS_AS_OF[0].upper() + fantasy.STATS_AS_OF[1:])}</p>
      <dl class="pc-stats pg-stats">{tiles_html}</dl>
    </section>

    {f'<section class="pg-section"><h2 class="home-h2">Game log</h2><p class="in-note">Every game this season, PPR points. His best game is highlighted.</p>{game_log(n, pos, r["t"])}</section>' if game_log(n, pos, r["t"]) else ""}

    <section class="pg-section">
      <h2 class="home-h2">{esc(short(team))} fantasy players</h2>
      {mates_html}
      <p class="pg-more"><a href="../fantasy.html?team={r['t']}">{esc(short(team))} on the leaderboard →</a></p>
    </section>

    <section class="pg-section">
      <h2 class="home-h2">{pos}s near him in PPR</h2>
      <ol class="bb-list">{mini(peers, n)}</ol>
      <p class="pg-more"><a href="../fantasy.html">All fantasy leaders →</a></p>
      <p class="pg-more"><a href="../fantasy-ros.html">Rest-of-season rankings →</a> · <a href="../fantasy-start-sit.html?p={sl}">Start or sit him? →</a> · <a href="../fantasy-trade.html?give={sl}">Trade value →</a></p>
    </section>

    <section class="pg-cta">
      <div>
        <h2>Can you guess today's mystery player?</h2>
        <p>Fantasle: find the NFL fantasy player in 8 tries.</p>
      </div>
      <a class="pg-button" href="../games/fantasle.html">Play Fantasle</a>
    </section>
    {signup("nfl-player")}"""
        desc = (f"{n} fantasy stats 2026: {ppr:.1f} PPR points ({ppg:.1f} per game), {pos}{prank[(n, 'ppr')]} in PPR. "
                f"Game log, Standard, Half PPR and PPR points, ranks and season stats for the "
                f"{'free agent' if r['t'] == 'FA' else team} {FF_POS_NAME[pos]}.")
        write(f"fantasy/{sl}.html", page(f"fantasy/{sl}.html", f"{n} Fantasy Stats 2026 · {pos}, {short(team)} · Big Head GM",
                                          desc, body, crumbs=[("Fantasy", "fantasy.html"), (n, f"fantasy/{sl}.html")], nav="fantasy.html"))
        paths.append(f"fantasy/{sl}.html")
    return paths


# ---------- Fantasy mock draft (docs/fantasy-draft.html + fantasy-draft.js) ----------

ROOKIE_PPG = (3.0, 0.135)
RECENCY = {2026: 1.0, 2025: 0.6, 2024: 0.35}   # how much each season counts toward the long-run number    # rookie PPR points per game = 3 + 0.135 x our rookie score (top rookie WR ~ 16)


def fantasy_draft_data():
    """every player the fantasy mock can draft, with points per game in each scoring format"""
    lead = fantasy.leaders()
    ages = {r["name"]: int(r["age"]) for r in fantasy.read("nfl_ages.csv") if r["age"]}
    fmts = [k for k, _ in fantasy.FORMATS]
    vets, ratio = [], {}
    # past seasons, so one down year (or one hot month) doesn't decide a player's long-run value
    past = {}
    if os.path.exists(os.path.join(fantasy.HERE, "fantasy_seasons.csv")):
        for r in fantasy.read("fantasy_seasons.csv"):
            past.setdefault(fantasy._key(r["name"]), []).append(r)
    for pos in ("QB", "RB", "WR", "TE"):
        group = sorted([r for r in lead if r["p"] == pos and r["g"] >= 4], key=lambda r: -r["s"]["ppr"] / r["g"])
        base = {k: sorted(r["s"][k] / r["g"] for r in group[:40])[len(group[:40]) // 2] for k in fmts}
        ratio[pos] = {k: (sum(r["s"][k] for r in group[:30]) / max(1, sum(r["s"]["ppr"] for r in group[:30]))) for k in fmts}
        for r in group + [r for r in lead if r["p"] == pos and 1 <= r["g"] < 4]:
            # few games? pull toward an average starter so one big week doesn't make a star (worth 3 games)
            ppg = [round((r["s"][k] + 3 * base[k]) / (r["g"] + 3), 2) for k in fmts]
            if ppg[2] < 4:
                continue
            real = [round(r["s"][k] / r["g"], 1) for k in fmts]     # what he's actually averaging, shown on the page
            # long run: 2026 plus earlier seasons, each weighted by recency and games played
            long = []
            for k in fmts:
                pts, wts = r["s"][k] * RECENCY[2026] + 3 * base[k], r["g"] * RECENCY[2026] + 3
                for old in past.get(fantasy._key(r["n"]), []):
                    w = RECENCY.get(int(old["season"]), 0)
                    pts += float(old[k]) * w
                    wts += int(old["games"]) * w
                long.append(round(pts / wts, 2))
            vets.append([r["n"], r["t"], pos, r["g"], ppg, ages.get(r["n"], 0), slug(r["n"]), real, long])
    rooks = []
    for x in fantasy.rookies():
        a, b = ROOKIE_PPG
        y1 = a + b * x["y1"]["ppr"]
        dyn = a + b * x["dyn"]["ppr"]
        rooks.append([x["n"], x["p"], x["c"], [round(y1 * ratio[x["p"]][k], 2) for k in fmts],
                      [round(dyn * ratio[x["p"]][k], 2) for k in fmts],
                      round(x["age"], 1) if x["age"] else 0, short(x["team"]) if x["team"] else "", slug(x["n"])])
    return {"v": vets, "r": rooks}


def fantasy_draft_page():
    data = json.dumps(fantasy_draft_data(), separators=(",", ":")).replace("</", "<\\/")
    chips = lambda name, opts, on: "".join(
        f'<button class="filter{" active" if v == on else ""}" data-set="{name}" data-v="{v}" aria-pressed="{"true" if v == on else "false"}">{label}</button>'
        for v, label in opts)
    step = lambda key, label, lo, hi, v: (
        f'<div class="fd-step" data-key="{key}" data-lo="{lo}" data-hi="{hi}"><span class="fd-step-label">{label}</span>'
        f'<button class="fd-step-btn" data-d="-1" aria-label="Fewer {label}">−</button><b class="fd-step-v">{v}</b>'
        f'<button class="fd-step-btn" data-d="1" aria-label="More {label}">+</button></div>')
    body = f"""
    <div class="fd" id="fd">
      <section id="fd-setup">
        <p class="eyebrow">FANTASY FOOTBALL</p>
        <h1 class="in-title">Fantasy mock draft</h1>
        <p class="in-sub">Set up your league, then draft against 3 to 15 computer managers. Free, no sign-up.</p>

        <div class="fd-group"><h2 class="fd-h">Teams in your league</h2>
          <div class="in-chips">{chips("teams", [(n, str(n)) for n in (4, 6, 8, 10, 12, 14, 16)], 12)}</div></div>
        <div class="fd-group"><h2 class="fd-h">Your draft spot</h2>
          <div class="in-chips" id="fd-slots"></div></div>
        <div class="fd-group"><h2 class="fd-h">Scoring</h2>
          <div class="in-chips">{chips("fmt", [("ppr", "PPR"), ("half", "Half PPR"), ("std", "Standard"), ("tep", "TE Premium")], "ppr")}</div></div>
        <div class="fd-group"><h2 class="fd-h">League type</h2>
          <div class="in-chips">{chips("kind", [("redraft", "Redraft 2027"), ("dynasty", "Dynasty startup"), ("rookie", "Rookie draft")], "redraft")}</div>
          <p class="in-note" id="fd-kind-note"></p></div>
        <div class="fd-group" id="fd-qb-group"><h2 class="fd-h">Quarterbacks</h2>
          <div class="in-chips">{chips("qb", [("1qb", "1 QB"), ("sf", "Superflex"), ("2qb", "2 QB")], "1qb")}</div></div>
        <div class="fd-group" id="fd-lineup-group"><h2 class="fd-h">Starting lineup</h2>
          <div class="fd-steps">{step("rb", "RB", 1, 3, 2)}{step("wr", "WR", 1, 4, 2)}{step("te", "TE", 0, 2, 1)}{step("flex", "FLEX", 0, 3, 1)}{step("bench", "Bench", 0, 10, 6)}</div>
          <p class="in-note">FLEX can be a RB, WR or TE. Kickers and defenses aren't drafted.</p></div>
        <div class="fd-group" id="fd-rounds-group" hidden><h2 class="fd-h">Rounds</h2>
          <div class="in-chips">{chips("rrounds", [(n, str(n)) for n in (2, 3, 4, 5)], 4)}</div></div>
        <div class="fd-group"><h2 class="fd-h">Draft order</h2>
          <div class="in-chips">{chips("order", [("snake", "Snake"), ("linear", "Linear"), ("third", "3rd-round reversal")], "snake")}</div></div>
        <div class="fd-group"><h2 class="fd-h">Pick speed</h2>
          <div class="in-chips">{chips("speed", [("fast", "Fast"), ("normal", "Normal"), ("slow", "Slow")], "normal")}</div></div>

        <p class="fd-summary" id="fd-summary"></p>
        <button class="start gm-wide" id="fd-start">Start the draft</button>
        <p class="in-note">Rankings use 2026 points per game ({esc(fantasy.STATS_AS_OF)}), adjusted for age, plus our 2027 rookie rankings. <a href="fantasy.html">See the fantasy leaders</a> or <a href="fantasy-trade.html">check a trade</a>.</p>
      </section>

      <section id="fd-draft" hidden>
        <div class="fd-top">
          <div><p class="eyebrow" id="fd-eyebrow"></p><h1 class="fd-title" id="fd-title">Draft room</h1></div>
          <button class="secondary fd-quit" id="fd-quit">Settings</button>
        </div>
        <div class="fd-status" id="fd-status" role="status"></div>
        <div class="fd-mine-wrap">
          <div class="fd-mine-head"><h2 class="section-label">YOUR PICKS</h2><span class="fd-mine-count" id="fd-mine-count"></span></div>
          <ol class="fd-mine" id="fd-mine"></ol>
        </div>
        <div class="fd-cols">
          <div class="fd-main">
            <div class="in-chips fd-filters" id="fd-filters"></div>
            <input class="fd-search" id="fd-search" type="search" placeholder="Search players" autocomplete="off" spellcheck="false" aria-label="Search players">
            <p class="in-note fd-note"><b>'26 PPG</b> is what each player is averaging this season in your scoring. <b>'27 proj</b> is our projection for next season, adjusted for age (rookies included).</p>
            <ol class="fd-board" id="fd-board"></ol>
            <div class="fd-bar">
              <button class="secondary" id="fd-pause">Pause</button>
              <button class="secondary" id="fd-auto">Auto-pick for me</button>
            </div>
          </div>
          <aside class="fd-side">
            <h2 class="section-label">YOUR TEAM</h2>
            <ol class="fd-roster" id="fd-roster"></ol>
            <h2 class="section-label">LATEST PICKS</h2>
            <ol class="fd-feed" id="fd-feed"></ol>
          </aside>
        </div>
      </section>

      <section id="fd-results" hidden>
        <p class="eyebrow" id="fd-r-eyebrow">DRAFT COMPLETE</p>
        <div class="fd-grade" id="fd-grade"></div>
        <h2 class="home-h2" id="fd-r-head">Your starting lineup</h2>
        <ol class="fd-roster" id="fd-r-lineup"></ol>
        <h2 class="home-h2">League power rankings</h2>
        <p class="in-note" id="fd-power-note"></p>
        <ol class="fd-power" id="fd-power"></ol>
        <h2 class="home-h2">Full draft board</h2>
        <div class="fd-grid-wrap"><table class="fd-grid" id="fd-grid"></table></div>
        <div class="fd-again">
          <button class="secondary" id="fd-settings">Change settings</button>
          <button class="start" id="fd-again">Draft again</button>
        </div>
      </section>
    </div>
    <script id="fd-data" type="application/json">{data}</script>
    {signup("fantasy-draft")}"""
    desc = ("Free fantasy football mock draft for 2027. Pick 4, 6, 8, 10, 12, 14 or 16 teams, PPR, Half PPR, Standard or TE Premium, "
            "Superflex or 2 QB, your own lineup, snake or linear, redraft, dynasty startup or rookie draft.")
    return page("fantasy-draft.html", "Fantasy Football Mock Draft 2027 · PPR, Superflex, Dynasty · Big Head GM", desc,
                body, crumbs=[("Fantasy", "fantasy.html"), ("Mock draft", "fantasy-draft.html")], nav="fantasy.html",
                scripts=("fantasy-draft.js?v=5",))



def fantasy_trade_page():
    d = fantasy_draft_data()
    ros = fantasy.rest_of_season()
    # redraft: share of the rest of the season each injured player should be available, and why
    d["inj"] = {}
    for r in ros["players"]:
        if r.get("inj"):
            games = [a for w, opp, m, a, q in r["sched"] if opp]
            d["inj"][slug(r["n"])] = [round(sum(games) / max(1, len(games)), 2), r["inj"]["s"], r["inj"].get("back", 0)]
    # redraft: new starting QB moves pass catchers up or down (same numbers as the rankings)
    d["qb"] = {}
    for r in ros["players"]:
        if r.get("qb"):
            qs = [q for w, opp, m, a, q in r["sched"] if opp]
            d["qb"][slug(r["n"])] = [round(sum(qs) / max(1, len(qs)), 3), r["qb"]["name"], r["qb"]["status"]]
    data = json.dumps(d, separators=(",", ":")).replace("</", "<\\/")
    chips = lambda name, opts, on: "".join(
        f'<button class="filter{" active" if v == on else ""}" data-set="{name}" data-v="{v}" aria-pressed="{"true" if v == on else "false"}">{label}</button>'
        for v, label in opts)
    side = lambda key, title: f"""
          <div class="ft-side">
            <div class="ft-side-head"><h2 class="ft-h">{title}</h2><span class="ft-total">Value <b id="ft-{key}-total">0</b></span></div>
            <ol class="ft-list" id="ft-{key}-list"></ol>
            <div class="ft-search">
              <label class="sr-only" for="ft-{key}-q">Add a player to {title.lower()}</label>
              <input id="ft-{key}-q" type="search" placeholder="+ Add a player" autocomplete="off" spellcheck="false">
              <ul class="ft-sug" id="ft-{key}-sug" role="listbox" hidden></ul>
            </div>
          </div>"""
    body = f"""
    <div class="ft" id="ft">
      <p class="eyebrow">FANTASY FOOTBALL</p>
      <h1 class="in-title">Fantasy trade analyzer</h1>
      <p class="in-sub">Add the players on each side and see who wins the trade, for your league's scoring. Free, no sign-up.</p>

      <div class="ft-settings">
        <div class="ft-set"><span class="fd-h">Scoring</span><div class="in-chips">{chips("fmt", [("ppr", "PPR"), ("half", "Half PPR"), ("std", "Standard"), ("tep", "TE Premium")], "ppr")}</div></div>
        <div class="ft-set"><span class="fd-h">Teams</span><div class="in-chips">{chips("teams", [(n, str(n)) for n in (8, 10, 12, 14, 16)], 12)}</div></div>
        <div class="ft-set"><span class="fd-h">Quarterbacks</span><div class="in-chips">{chips("qb", [("1qb", "1 QB"), ("sf", "Superflex"), ("2qb", "2 QB")], "1qb")}</div></div>
        <div class="ft-set"><span class="fd-h">League</span><div class="in-chips">{chips("kind", [("redraft", "Redraft (rest of 2026)"), ("dynasty", "Dynasty")], "redraft")}</div></div>
      </div>
      <p class="in-note" id="ft-kind-note"></p>

      <p class="ft-example" id="ft-example" hidden>This is an example trade. Remove players or tap <b>Clear</b> to start your own.</p>
      <div class="mt-mine" id="ft-mine" hidden></div>
      <div class="ft-sides">{side("give", "You give")}
        <button class="ft-swap" id="ft-swap" aria-label="Swap sides">⇄</button>{side("get", "You get")}
      </div>

      <div class="ft-verdict" id="ft-verdict" aria-live="polite"></div>
      <div class="ft-balance" id="ft-balance" hidden></div>

      <div class="ft-actions">
        <button class="secondary" id="ft-clear">Clear</button>
        <button class="start" id="ft-share">Copy link to this trade</button>
      </div>
      <p class="in-note" id="ft-share-note" role="status"></p>

      <h2 class="home-h2">How the values work</h2>
      <ul class="gm-rules">
        <li><b>Value</b> runs from 0 to 100. It's how many more points a player should score than a typical starter you could pick up off waivers, in your scoring and league size.</li>
        <li>Stars are worth more than two average starters added together, and each extra player in a trade counts a little less. You only get so many lineup spots.</li>
        <li><b>Redraft</b> uses each player's 2026 points per game, steadied for players who've missed games. <b>Dynasty</b> also weighs age and adds the 2027 rookies and rookie picks.</li>
        <li>In redraft, <b>injuries</b> (games he'll miss) and <b>new starting quarterbacks</b> (up to 15% up or down for receivers) count, the same as in our rest-of-season rankings.</li>
        <li>In 1 QB leagues, quarterbacks are worth less than their points suggest, since good ones are easy to find. Superflex and 2 QB change that.</li>
        <li>News from the last few days may not be in yet. Check injuries before you accept.</li>
      </ul>
      <p class="in-note">Stats {esc(fantasy.STATS_AS_OF)}. Updated every Tuesday.</p>
      <p class="pg-more"><a href="fantasy-draft.html">Try the fantasy mock draft →</a></p>
    </div>
    <script id="ft-data" type="application/json">{data}</script>
    {signup("fantasy-trade")}"""
    desc = ("Free fantasy football trade analyzer for 2026. See who wins your trade in PPR, Half PPR, Standard or TE Premium, "
            "1 QB or Superflex, redraft or dynasty with 2027 rookie picks.")
    return page("fantasy-trade.html", "Fantasy Football Trade Analyzer 2026 · Who Wins the Trade · Big Head GM", desc,
                body, crumbs=[("Fantasy", "fantasy.html"), ("Trade analyzer", "fantasy-trade.html")], nav="fantasy.html",
                scripts=("fantasy-trade.js?v=7",))


TRADE_MACHINE_V = "1"


def trade_machine_page():
    """NFL trade machine: trade real players and 2027/2028 draft picks between two teams and get a grade"""
    with open(os.path.join(DOCS, "games", "franchise-data.json"), encoding="utf-8") as fh:
        fr = json.load(fh)
    with open(os.path.join(DOCS, "data", "teams.json"), encoding="utf-8") as fh:
        teams = json.load(fh)
    with open(os.path.join(DOCS, "data", "draft_order.json"), encoding="utf-8") as fh:
        order = json.load(fh)
    with open(os.path.join(DOCS, "data", "trade_chart.json"), encoding="utf-8") as fh:
        chart = json.load(fh)
    abbr = {}
    for t in teams:
        abbr[t["name"]] = next(a for a, n in FF_TEAM.items() if t["name"].endswith(" " + n))
    d = {
        "season": fr["season"], "slots": fr["slots"],
        "teams": sorted([[abbr[t["name"]], t["name"], FF_TEAM[abbr[t["name"]]], t.get("needs", [])] for t in teams], key=lambda x: x[2]),
        # name, team, position, rating, age, potential, this season's line, years in the league
        "players": [[n, tm, pos, rt, age, pot or rt, line, exp or 0] for n, tm, pos, rt, age, line, pot, exp, *_ in fr["players"] if rt >= 55],
        "picks": [[o["pick"], o["round"], abbr.get(o["team"], ""), abbr.get(o.get("from") or "", "")] for o in order],
        "chart": [round(chart[str(k)], 1) for k in range(1, 258)],
    }
    data = json.dumps(d, separators=(",", ":")).replace("</", "<\\/")
    side = lambda key: f"""
          <div class="ft-side tm-side" id="tm-{key}">
            <div class="ft-side-head">
              <label class="sr-only" for="tm-{key}-team">Team</label>
              <select class="tm-team" id="tm-{key}-team"></select>
              <span class="ft-total">Sends <b id="tm-{key}-total">0</b></span>
            </div>
            <ol class="ft-list" id="tm-{key}-list"></ol>
            <div class="ft-search">
              <label class="sr-only" for="tm-{key}-q">Add a player this team sends</label>
              <input id="tm-{key}-q" type="search" placeholder="+ Add a player" autocomplete="off" spellcheck="false">
              <ul class="ft-sug" id="tm-{key}-sug" role="listbox" hidden></ul>
            </div>
            <label class="sr-only" for="tm-{key}-pick">Add a draft pick this team sends</label>
            <select class="tm-pick" id="tm-{key}-pick"></select>
          </div>"""
    body = f"""
    <div class="ft tm" id="tm">
      <p class="eyebrow">NFL TRADE MACHINE</p>
      <h1 class="in-title">NFL trade machine</h1>
      <p class="in-sub">Pick two teams, trade real players and 2027 or 2028 draft picks, and see who wins. Free, no sign-up.</p>
      <div class="ft-sides">{side("a")}
        <button class="ft-swap" id="tm-swap" aria-label="Swap teams">⇄</button>{side("b")}
      </div>
      <div class="ft-verdict" id="tm-verdict" aria-live="polite"></div>
      <div class="ft-balance" id="tm-balance" hidden></div>
      <div class="tm-impact" id="tm-impact" hidden></div>
      <div class="ft-actions">
        <button class="secondary" id="tm-clear">Clear</button>
        <button class="secondary" id="tm-random">Random trade 🎲</button>
        <button class="start" id="tm-share">Share this trade</button>
      </div>
      <p class="in-note" id="tm-share-note" role="status"></p>

      <h2 class="home-h2">How the values work</h2>
      <ul class="gm-rules">
        <li>Everything is measured in <b>draft pick points</b>, the same chart our mock draft uses for trades: the #1 pick is worth 3,000, #32 is about 590, #100 is 100.</li>
        <li><b>Players</b> are valued from their rating (the same ratings as our Franchise game), their position (quarterbacks are worth the most, then pass rushers, receivers and tackles; running backs and linebackers the least), their age and, for young players, how much better they can get.</li>
        <li><b>2027 picks</b> belong to whoever owns them now in the <a href="./?start=1">current draft order</a>. <b>2028 picks</b> count as a typical pick in that round, a bit less since they're a year away.</li>
        <li><b>Fair</b> means the two sides are within 10% of each other. A bigger gap shows who wins and how much, like a pick of that size.</li>
        <li>It doesn't count salaries or the cap. Contracts can make a trade work (or not) in real life.</li>
      </ul>
      <p class="in-note">Ratings and rosters from the {fr["season"]} season, through week {fr.get("through_week", "")}. Updated weekly.</p>
      <p class="pg-more"><a href="./?start=1">Make trades during a mock draft →</a> · <a href="fantasy-trade.html">Fantasy trade analyzer →</a></p>
    </div>
    <script id="tm-data" type="application/json">{data}</script>
    {signup("trade-machine")}"""
    desc = ("Free NFL trade machine: trade real players and 2027 or 2028 draft picks between any two teams and see who wins, "
            "graded with the draft pick value chart. Share your trade.")
    return page("trade-machine.html", "NFL Trade Machine 2027 · Trade Players and Draft Picks · Big Head GM", desc,
                body, crumbs=[("Draft", "./?start=1"), ("Trade machine", "trade-machine.html")], nav="",
                scripts=(f"trade-machine.js?v={TRADE_MACHINE_V}",))


def fantasy_ros_page():
    ros = fantasy.rest_of_season()
    ros["players"] = ros["players"] + fantasy.kd_rest_of_season()
    for r in ros["players"]:
        r["slug"] = slug(r["n"])
    data = json.dumps(ros, separators=(",", ":")).replace("</", "<\\/")
    fmt_btns = "".join(f'<button class="filter{" active" if k == "ppr" else ""}" data-fmt="{k}" aria-pressed="{"true" if k == "ppr" else "false"}">{label}</button>'
                       for k, label in fantasy.FORMATS)
    pos_btns = "".join(f'<button class="filter{" active" if p == "All" else ""}" data-pos="{p}" aria-pressed="{"true" if p == "All" else "false"}">{"D/ST" if p == "DEF" else p}</button>'
                       for p in ("All", "QB", "RB", "WR", "TE", "K", "DEF")) + '<button class="filter mt-filter" data-pos="MINE" aria-pressed="false" hidden>My Team</button>'
    weeks = f'Weeks {ros["from"]}–{ros["to"]}'
    po_w = f'{min(ros["playoffs"])}–{max(ros["playoffs"])}'
    sort_opts = [("ros", f"Rest of season (Wk {ros['from']}–{ros['to']})"), ("po", f"Playoffs (Wk {po_w})"),
                 ("week", f"This week (Wk {ros['from']})"), ("ppg", "Points per game")]
    sort_btns = "".join(f'<button class="filter{" active" if k == "ros" else ""}" data-sort="{k}" aria-pressed="{"true" if k == "ros" else "false"}">{label}</button>'
                        for k, label in sort_opts)
    body = f"""
    <div class="rs">
      <p class="eyebrow">FANTASY FOOTBALL · {weeks.upper()}</p>
      <h1 class="in-title">Rest-of-season rankings and playoff schedules</h1>
      <p class="in-sub">Every player ranked on what he should score from Week {ros["from"]} through Week {ros["to"]}, using his points per game, his bye and who he plays. Green means an easy matchup, red a tough one. Fantasy playoffs are Weeks 15–17.</p>

      <div class="ff-bar"><p class="ff-label">Your scoring</p><div class="in-chips" id="rs-fmt">{fmt_btns}</div></div>
      <div class="ff-bar"><p class="ff-label">Rank by</p><div class="in-chips" id="rs-sort">{sort_btns}</div></div>
      <div class="rs-tools">
        <div class="in-chips" id="rs-pos">{pos_btns}</div>
        <label class="rs-check"><input type="checkbox" id="rs-out"> Show players out for the season or not playing</label>
      </div>
      <div class="rs-key" aria-hidden="true"><span class="rs-m g2">Easy</span><span class="rs-m g1">Good</span><span class="rs-m n">Average</span><span class="rs-m r1">Tough</span><span class="rs-m r2">Very tough</span><span class="rs-m bye">BYE</span></div>

      <div class="rs-wrap">
        <table class="rs-table">
          <thead><tr><th scope="col">#</th><th scope="col" class="rs-pl">Player</th><th scope="col" id="rs-proj-h" title="Projected fantasy points, Weeks {ros['from']}–{ros['to']}">Proj</th><th scope="col">PPG</th>
            {"".join(f'<th scope="col" class="rs-w{" po" if w in ros["playoffs"] else ""}">{w}</th>' for w in range(ros["from"], ros["to"] + 1))}</tr></thead>
          <tbody id="rs-body"></tbody>
        </table>
      </div>
      <button class="secondary gm-wide" id="rs-more">Show more</button>

      <h2 class="home-h2">Easiest fantasy playoff schedules</h2>
      <p class="in-note">Teams whose Week 15–17 opponents give up the most fantasy points to each position. Good to know before your trade deadline.</p>
      <div class="rs-po" id="rs-po"></div>

      <h2 class="home-h2">How it works</h2>
      <ul class="gm-rules">
        <li><b>Matchups:</b> for each defense, we add up the fantasy points it has allowed to each position per game this season and compare it with an average defense. "Easy" gives up about 10% or more above average, "very tough" about 10% or more below.</li>
        <li><b>Rank by:</b> "Rest of season" adds up every week left. "Playoffs" counts only Weeks {po_w}, when most leagues crown a champ, so players with easy playoff matchups move up. "This week" is just Week {ros['from']}. "Points per game" ignores the schedule.</li>
        <li><b>Projection:</b> a player's points per game (mostly his season average, with extra weight on his last 3 games) times each week's matchup, with 0 on his bye week.</li>
        <li><b>New quarterbacks:</b> when a team changes starters (trade, injury, benching), its receivers and tight ends move halfway toward the change in quarterback scoring, and running backs a little, up to 15% either way. Marked "New QB" in the list.</li>
        <li><b>Fill-ins:</b> when a player who's been part of his offense lately is out, most of his usual points go to healthy teammates: a running back's mostly to the other backs, a receiver's to receivers and tight ends, split by how much each has been scoring, at 75% (backups are usually less effective). Marked "More work."</li>
        <li><b>Injuries:</b> players on injured reserve or out get 0 for the weeks they're expected to miss (marked OUT), from the official NFL roster and injury report plus the latest news. Players out for the season, or not playing with no injury news, are hidden unless you turn them on. Injury news changes fast, so double-check before kickoff.</li>
      </ul>
      <div class="ff-ctas">{FF_TRADE_CTA}{FF_CTA}</div>
      <p class="od-fine">Stats and schedule: <a href="https://github.com/nflverse" rel="noopener nofollow">nflverse</a> and FFToday, {esc(fantasy.STATS_AS_OF)}. Updated every Tuesday.</p>
    </div>
    <script type="application/json" id="rs-data">{data}</script>
    {signup("fantasy-ros")}"""
    desc = (f"Rest-of-season fantasy football rankings for {weeks} of 2026 with matchups, bye weeks and fantasy playoff schedules (Weeks 15–17). "
            "PPR, Half PPR, Standard and TE Premium.")
    return page("fantasy-ros.html", f"Rest of Season Fantasy Rankings 2026 · Playoff Schedules · Big Head GM", desc, body,
                crumbs=[("Fantasy", "fantasy.html"), ("Rest of season", "fantasy-ros.html")], nav="fantasy.html",
                scripts=("fantasy-ros.js?v=8",))


def fantasy_startsit_page():
    ros = fantasy.rest_of_season()
    trend = fantasy.trends()
    recent = {r["n"]: r for r in trend["players"]} if trend["ready"] else {}
    played = fantasy.week_points(ros["from"])[1]
    idx = 1 if len(played) >= 24 else 0          # this week's games are nearly all done: look ahead to next week
    week = ros["from"] + idx
    games = [g for g in fantasy.read("fantasy_schedule.csv") if int(g["week"]) == week]
    days = sorted(g["day"] for g in games)
    when = ""
    if days:
        d0, d1 = datetime.date.fromisoformat(days[0]), datetime.date.fromisoformat(days[-1])
        when = f'{d0.strftime("%b")} {d0.day}–{d1.day}' if d0.month == d1.month else f'{d0.strftime("%b")} {d0.day}–{d1.strftime("%b")} {d1.day}'
    away = sorted({g["away"] for g in games})
    rows = []
    for r in ros["players"]:
        if len(r["sched"]) <= idx:
            continue
        w, opp, m, avail, qm = r["sched"][idx]
        t = recent.get(r["n"])
        rows.append({"n": r["n"], "t": r["t"], "p": r["p"], "slug": slug(r["n"]), "ppg": r["ppg"], "opp": opp, "m": m,
                     "sd": r["sd"], "out": r["out"], "a": avail, "q": qm, "inj": r.get("inj"), "qb": r.get("qb"), "fill": (r.get("fill") or {}).get(w),
                     "hot": [t["was"]["ppr"], t["now"]["ppr"]] if t and t["g0"] >= 2 and t["gw"] >= 2 else None,
                     "use": [round(t["tgt"][0] + (t["car"][0] if r["p"] == "RB" else 0), 1),
                             round(t["tgt"][1] + (t["car"][1] if r["p"] == "RB" else 0), 1)] if t and t["g0"] >= 2 and t["gw"] >= 2 and r["p"] != "QB" else None})
    for r in fantasy.kd_rest_of_season():                  # kickers and defenses: no trends, a wider range
        if len(r["sched"]) <= idx:
            continue
        w, opp, m, avail, qm = r["sched"][idx]
        rows.append({"n": r["n"], "t": r["t"], "p": r["p"], "slug": slug(r["n"]), "ppg": r["ppg"], "opp": opp, "m": m,
                     "sd": 0.55, "out": False, "a": 1.0, "q": 1.0, "inj": None, "qb": None, "fill": None, "hot": None, "use": None})
    data = json.dumps({"week": week, "when": when, "away": away, "span": [trend.get("from"), trend.get("to")], "players": rows},
                      separators=(",", ":")).replace("</", "<\\/")
    fmt_btns = "".join(f'<button class="filter{" active" if k == "ppr" else ""}" data-fmt="{k}" aria-pressed="{"true" if k == "ppr" else "false"}">{label}</button>'
                       for k, label in fantasy.FORMATS)
    body = f"""
    <div class="ss" id="ss">
      <p class="eyebrow">FANTASY FOOTBALL · WEEK {week}{(" · " + when.upper()) if when else ""}</p>
      <h1 class="in-title">Start or sit?</h1>
      <p class="in-sub">Look up any player and get a call for Week {week}: start, flex or sit, with his projection, his matchup and how he's played lately.</p>

      <div class="ss-look">
        <label class="sr-only" for="ss-q">Look up a player</label>
        <input id="ss-q" type="search" placeholder="Look up any player, kicker or defense" autocomplete="off" spellcheck="false">
        <ul class="ft-sug" id="ss-sug" role="listbox" hidden></ul>
      </div>
      <div class="ss-try" id="ss-try"></div>
      <div class="mt-mine" id="ss-mine" hidden></div>
      <div class="ss-result" id="ss-result" aria-live="polite"></div>
      <div class="ft-set ss-fmtrow"><span class="fd-h">Scoring</span><div class="in-chips" id="ss-fmt">{fmt_btns}</div></div>
      <div class="ft-actions"><button class="start" id="ss-share">Copy link to this call</button></div>
      <p class="in-note" id="ss-share-note" role="status"></p>
      <div class="ss-picks">{home_startem()}</div>

      <h2 class="home-h2">How we decide</h2>
      <ul class="gm-rules">
        <li><b>Start</b> means his projection this week is in the top 12 quarterbacks, 24 running backs, 30 receivers, 12 tight ends, 12 kickers or 12 defenses. <b>Flex</b> is the next group: fine in a flex spot or a deep league. Below that is <b>sit</b>.</li>
        <li><b>Projection</b> = his points per game (season average with extra weight on his last 3 games) times this week's matchup: how many fantasy points his opponent gives up to his position compared with an average defense.</li>
        <li><b>Range</b> is a normal bad week to a normal good week, from how much his scoring has swung this season.</li>
        <li><b>Lately</b> compares his last 3 games with the rest of the season. <b>Touches</b> are targets, plus carries for running backs.</li>
        <li><b>New quarterbacks</b> (trades, injuries, benchings) move receivers' projections up or down, up to 15%.</li>
        <li><b>Injuries</b> come from the official NFL injury report and the latest news: out means 0, doubtful counts a quarter, questionable a little less than normal. Weather and late news aren't counted, so check before kickoff.</li>
      </ul>
      <div class="ff-ctas">{FF_ROS_CTA}{FF_TRADE_CTA}{FF_CTA}</div>
      <p class="od-fine">Stats and schedule: <a href="https://github.com/nflverse" rel="noopener nofollow">nflverse</a>, {esc(fantasy.STATS_AS_OF)}.</p>
    </div>
    <script type="application/json" id="ss-data">{data}</script>
    {signup("fantasy-startsit")}"""
    desc = (f"Should I start or sit him? Look up any player for Week {week} of 2026 and get a start, flex or sit call with his projection, "
            "matchup and recent form in PPR, Half PPR, Standard or TE Premium.")
    return page("fantasy-start-sit.html", f"Start or Sit? Week {week} Player Lookup + Start 'Em Sit 'Em Picks · Big Head GM", desc, body,
                crumbs=[("Fantasy", "fantasy.html"), ("Start/sit", "fantasy-start-sit.html")], nav="fantasy.html",
                scripts=("fantasy-start-sit.js?v=10",))


POS_FULL = {"QB": "Quarterbacks", "RB": "Running backs", "WR": "Wide receivers", "TE": "Tight ends", "DEF": "Defenses to stream", "K": "Kickers to stream"}


def se_matchup(m):
    return "g2" if m >= 1.1 else "g1" if m >= 1.04 else "n" if m > 0.96 else "r1" if m > 0.9 else "r2"


def se_card(r, call, depth="", meter=False):
    why = "".join(f"<li>{esc(w)}</li>" for w in r["why"])
    if meter:                                   # home page: this week's projection against his usual, as a bar
        top = max(r["proj"], r["avg"], 1) * 1.25
        d = r["proj"] - r["avg"]
        why = (f'<li class="se-meter" aria-hidden="true"><span class="se-m-track"><i class="se-m-fill" style="--p:{r["proj"] / top * 100:.0f}%"></i>'
               f'<i class="se-m-usual" style="left:{r["avg"] / top * 100:.0f}%"></i></span><b class="{"up" if d >= 0 else "down"}">{d:+.1f}</b></li>') + why
    return (f'<li class="se-card se-{call}"><div class="se-top"><span class="ss-tag {"ss-go" if call == "start" else "ss-no"}">{call.upper()}</span>'
            f'<span class="fd-pos {r["p"].lower()}">{r["p"]}</span>'
            f'<span class="fd-who"><b><a href="{depth}fantasy/{slug(r["n"])}.html">{esc(r["n"])}</a></b><span>{esc(FF_TEAM.get(r["t"], r["t"]))}</span></span>'
            f'<span class="rs-m {se_matchup(r["m"])}">vs {r["opp"]}</span></div>'
            f'<p class="se-proj">Projected <b>{r["proj"]:.1f}</b> PPR this week · usually {r["avg"]:.1f}</p>'
            f'<ul class="se-why">{why}</ul></li>')


def fantasy_startem_page():
    p = fantasy.weekly_picks()
    when = startsit_when(p["week"])
    sections = ""
    for pos in ("QB", "RB", "WR", "TE"):
        st, si = p["start"][pos], p["sit"][pos]
        if not st and not si:
            continue
        sections += f"""
      <h2 class="home-h2">{POS_FULL[pos]}</h2>
      <div class="se-cols">
        <div><h3 class="tr-h up">Start 'em</h3><ol class="se-list">{"".join(se_card(r, "start") for r in st) or '<li class="ff-none">No strong starts this week.</li>'}</ol></div>
        <div><h3 class="tr-h down">Sit 'em</h3><ol class="se-list">{"".join(se_card(r, "sit") for r in si) or '<li class="ff-none">No clear sits this week.</li>'}</ol></div>
      </div>"""
    body = f"""
    <div class="se">
      <p class="eyebrow">FANTASY FOOTBALL · WEEK {p["week"]}{(" · " + when.upper()) if when else ""}</p>
      <h1 class="in-title">Week {p["week"]} start 'em, sit 'em</h1>
      <p class="in-sub">Players you might be on the fence about. Starts have a better week than usual coming; sits face a tough one. Every pick says why. PPR scoring.</p>
      {sections}
      <a class="ff-cta se-tool" href="fantasy-start-sit.html"><span class="ff-cta-text"><b class="ff-cta-title">Not sure about one of your players?</b>
        <span class="ff-cta-sub">Look him up and get a start or sit call in seconds.</span></span><span class="ff-cta-go">Who do I start? →</span></a>
      <h2 class="home-h2">How we pick</h2>
      <ul class="gm-rules">
        <li>We skip the obvious studs and focus on borderline players: the ones people actually ask about.</li>
        <li><b>Starts</b> project at least 6% above their usual points per game this week. <b>Sits</b> project at least 8% below theirs.</li>
        <li>Projections use season scoring with extra weight on the last 3 games, the opponent's fantasy points allowed to that position, injuries and new quarterbacks. A player who's on fire is never a sit, and a player who lost his role is never a start.</li>
        <li>New picks every Tuesday. Check injury news before kickoff.</li>
      </ul>
      <p class="od-fine">Stats and schedule: <a href="https://github.com/nflverse" rel="noopener nofollow">nflverse</a> and FFToday, {esc(fantasy.STATS_AS_OF)}.</p>
    </div>
    {signup("fantasy-startem")}"""
    desc = f"Week {p['week']} fantasy football start 'em, sit 'em picks for 2026 at QB, RB, WR and TE, with the reason for every call."
    return page("fantasy-start-em-sit-em.html", f"Week {p['week']} Start 'Em Sit 'Em: Fantasy Football Picks · Big Head GM", desc, body,
                crumbs=[("Fantasy", "fantasy.html"), (f"Week {p['week']} start 'em, sit 'em", "fantasy-start-em-sit-em.html")], nav="fantasy.html")


def sc_when(g):
    import datetime as _dt
    d = _dt.date.fromisoformat(g["day"])
    day = f"{d.strftime('%a')}, {d.strftime('%b')} {d.day}"
    if g["final"]:
        return f"{day} · Final"
    if not g.get("time"):
        return day
    h, m = (int(x) for x in g["time"].split(":"))
    return f"{day} · {(h - 1) % 12 + 1}:{m:02d} {'PM' if h >= 12 else 'AM'} ET"


def sc_game(g, have, full=True):
    a, h = g["away"], g["home"]
    name = lambda t: esc(FF_TEAM.get(t, t))
    if not g["final"]:
        # not played yet: same card as a final, kickoff time instead of a score
        t = ""
        if g.get("time"):
            hh, mm = (int(x) for x in g["time"].split(":"))
            t = f"{(hh - 1) % 12 + 1}:{mm:02d} {'PM' if hh >= 12 else 'AM'} ET"
        return (f'<li class="sc-game sc-up" data-g="{a}@{h}" data-an="{name(a)}" data-hn="{name(h)}"><p class="sc-when">{t or "Time TBA"}</p>'
                f'<div class="sc-row"><span>{name(a)}</span><b>-</b></div>'
                f'<div class="sc-row"><span>@ {name(h)}</span><b>-</b></div></li>')
    sa, sh = g["score"]
    row = lambda t, pts, win, at="": f'<div class="sc-row{" win" if win else ""}"><span>{at}{name(t)}</span><b>{pts}</b></div>'
    rows = row(a, sa, sa > sh) + row(h, sh, sh > sa, "@ ")
    tops = ""
    if full and not (g["away_all"] or g["home_all"]):    # final score is in, player stats aren't yet
        tops = '<p class="sc-wait">Player stats and fantasy points post in a few hours.</p>'
    elif full:
        def plist(side):
            out = ""
            for r in g[side + "_top"]:
                nm = (f'<a href="fantasy/{slug(r["n"])}.html">{esc(r["n"])}</a>' if r["n"] in have else esc(r["n"]))
                out += (f'<li><span class="gd-pos {r["p"]}">{"D/ST" if r["p"] == "DEF" else r["p"]}</span><span class="sc-pl">{nm}<i>{esc(r["line"])}</i></span>'
                        f'<b>{r["pts"]:.1f}</b></li>')
            return out
        tops = (f'<div class="sc-tops"><div><h4>{name(a)}</h4><ol>{plist("away")}</ol></div>'
                f'<div><h4>{name(h)}</h4><ol>{plist("home")}</ol></div></div>')
        def alist(side):
            return "".join(f'<li><span class="gd-pos {r["p"]}">{"D/ST" if r["p"] == "DEF" else r["p"]}</span><span class="sc-pl">'
                           f'{(f"<a href={chr(34)}fantasy/{slug(r[chr(110)])}.html{chr(34)}>{esc(r[chr(110)])}</a>") if r["n"] in have else esc(r["n"])}'
                           f'<i>{esc(r["line"])}</i></span><b>{r["pts"]:.1f}</b></li>' for r in g[side + "_all"])
        n_all = len(g["away_all"]) + len(g["home_all"])
        tops += (f'<details class="sc-all"><summary>All {n_all} fantasy scorers</summary><div class="sc-tops">'
                 f'<div><h4>{name(a)}</h4><ol>{alist("away")}</ol></div><div><h4>{name(h)}</h4><ol>{alist("home")}</ol></div></div></details>')
    return (f'<li class="sc-game" data-g="{a}@{h}" data-an="{name(a)}" data-hn="{name(h)}" data-s="{sa}-{sh}">'
            f'<p class="sc-when">{sc_when(g)}</p>{rows}{tops}</li>')


def upcoming_html(up, have):
    """Games not played yet, first on the page, one heading per day."""
    import datetime as _dt
    if not up:
        return ""
    out, days = "", {}
    for g in up:
        days.setdefault(g["day"], []).append(g)
    for day, gs in days.items():
        d = _dt.date.fromisoformat(day)
        out += (f'<h2 class="home-h2">{d.strftime("%A")}, {d.strftime("%b")} {d.day}</h2>'
                f'<ol class="sc-list sc-upgrid">{"".join(sc_game(g, have) for g in gs)}</ol>')
    return out


def bets_page():
    """Best bets and parlays: the shell. docs/bets.js fills it from docs/bets.json (mockdraft/best_bets.py)."""
    body = """
    <div class="se bt">
      <p class="eyebrow">NFL · 2026 SEASON · BEST BETS</p>
      <h1 class="in-title">NFL best bets and parlays</h1>
      <p class="in-sub">Where our model disagrees with the betting lines this week: sides and totals, player props and three parlays. Updated through the day.</p>
      <div id="bt-app"><p class="sc-wait">Loading this week's picks…</p></div>
      <h2 class="home-h2">How the picks work</h2>
      <ul class="bt-how">
        <li><b>Game bets:</b> we rate every team from this season's scores (adjusted for opponents and home field), blend that with the betting market, and pick where we see a real gap from the spread, total or moneyline.</li>
        <li><b>Player bets:</b> our weekly projections (the same ones behind start/sit: recent form, matchup, injuries, QB changes) compared to real prop lines.</li>
        <li><b>"Our chance"</b> is how often we think the bet wins. <b>"Worth it at"</b> is the worst odds where it still makes sense. Worse odds than that, skip it.</li>
        <li><b>Parlays</b> use one leg per game and multiply the chances. They pay big because they usually lose.</li>
      </ul>
      <p class="od-fine bt-fine">For fun and info only. These are picks from a computer model, not advice, and no pick is a lock. Big Head GM doesn't take bets or link to sportsbooks. You must be 21+ (18+ in some states) and in a state where sports betting is legal. Only bet what you can afford to lose. Gambling problem? Call or text 1-800-GAMBLER.</p>
    </div>
    <script src="bets.js?v=2" defer></script>"""
    return page("bets.html", "NFL Best Bets and Parlays This Week (2026) · Big Head GM",
                "This week's NFL best bets from our model: spreads, totals, moneylines, player props, anytime touchdown picks and three parlays.",
                body, crumbs=[("Best bets", "bets.html")], nav="scores.html")


def scores_page():
    cur = fantasy.scores()
    if not cur:
        return None
    have = {r["n"] for r in fantasy.leaders()}
    wk = cur["week"]
    done = [g for g in cur["games"] if g["final"]][::-1]
    up = [g for g in cur["games"] if not g["final"]]
    prev = fantasy.scores(wk - 1) if wk > 1 and not cur["done"] else None
    body = f"""
    <div class="se sc">
      <p class="eyebrow">NFL · 2026 SEASON · WEEK {wk}</p>
      <h1 class="in-title">Week {wk} scores and fantasy stats</h1>
      <p class="in-sub">Kickoff times for the games still to come, final scores, every player's fantasy points (PPR) and the latest news.</p>
      {upcoming_html(up, have)}
      {f'<h2 class="home-h2">Final</h2><ol class="sc-list">{"".join(sc_game(g, have) for g in done)}</ol>' if done else ""}
      {f'<h2 class="home-h2">Week {wk - 1}</h2><ol class="sc-list">{"".join(sc_game(g, have) for g in prev["games"][::-1])}</ol>' if prev else ""}
      <div class="home-h2-row nw-head"><h2 class="home-h2">Quick hits</h2><a class="section-note nw-all" href="news.html">All news →</a></div>
      <ol class="nw-list">{"".join(news_li(r) for r in news_items()[:8])}</ol>
      <a class="ff-cta se-tool" href="bets.html"><span class="ff-cta-text"><b class="ff-cta-title">Best bets and parlays</b>
        <span class="ff-cta-sub">Where our model disagrees with the lines this week, plus player props and 3 parlays.</span></span><span class="ff-cta-go">See the picks →</span></a>
      <a class="ff-cta se-tool" href="fantasy-waiver-wire.html"><span class="ff-cta-text"><b class="ff-cta-title">Someone come out of nowhere?</b>
        <span class="ff-cta-sub">See who's worth grabbing on waivers this week.</span></span><span class="ff-cta-go">Waiver wire →</span></a>
      <p class="od-fine sc-oddsnote" hidden>Betting lines from <span class="sc-book">ESPN</span> via ESPN, updated <span class="sc-upd"></span>. For fun and info only: Big Head GM doesn't take bets. 21+. Gambling problem? Call or text 1-800-GAMBLER.</p>
      <p class="od-fine">Scores and stats: <a href="https://github.com/nflverse" rel="noopener nofollow">nflverse</a>. PPR: 1 point per catch, 0.1 per rushing or receiving yard, 6 per TD, 0.04 per passing yard, 4 per passing TD, −2 per interception.</p>
    </div>
    <script src="odds-lines.js?v=1" defer></script>"""
    first = done[0] if done else None
    lead = (f"{FF_TEAM.get(first['away'])} {first['score'][0]}, {FF_TEAM.get(first['home'])} {first['score'][1]}" if first else "")
    desc = f"NFL Week {wk} 2026 scores with fantasy stats for every game{': ' + lead if lead else ''}. Top fantasy scorers, stat lines and PPR points."
    return page("scores.html", f"NFL Week {wk} Scores, Fantasy Stats and News (2026) · Big Head GM", desc, body,
                crumbs=[(f"Week {wk} scores", "scores.html")], nav="scores.html")


def home_scores():
    cur = fantasy.scores()
    if not cur:
        return ""
    games = [g for g in cur["games"] if g["final"]][::-1][:4]
    if not games:
        return ""
    have = {r["n"] for r in fantasy.leaders()}
    items = ""
    for g in games:
        a, h = g["away"], g["home"]
        sa, sh = g["score"]
        best = max(g["away_top"] + g["home_top"], key=lambda r: r["pts"], default=None)
        star = (f'<p class="sc-star">Top: {esc(best["n"])} {best["pts"]:.1f} pts</p>' if best else "")
        items += (f'<li class="sc-game"><p class="sc-when">{sc_when(g)}</p>'
                  f'<div class="sc-row{" win" if sa > sh else ""}"><span>{esc(FF_TEAM.get(a, a))}</span><b data-count="{sa}">{sa}</b></div>'
                  f'<div class="sc-row{" win" if sh > sa else ""}"><span>@ {esc(FF_TEAM.get(h, h))}</span><b data-count="{sh}">{sh}</b></div>{star}</li>')
    return f"""
        <div class="home-h2-row"><h2 class="home-h2">Scores</h2><a class="section-note nw-all" href="scores.html">All Week {cur["week"]} scores →</a></div>
        <ol class="sc-list sc-home">{items}</ol>"""


def ww_card(r):
    nxt = "".join(f'<li class="ww-wk{" bye" if not opp else ""}"><span>Wk {w}</span><b>{"BYE" if not opp else "vs " + esc(opp)}</b>'
                  f'<i>{"" if not opp else f"{v:.1f}"}</i></li>' for w, opp, v in r["next"])
    why = "".join(f"<li>{esc(x)}</li>" for x in r["why"])
    tag = '<span class="ss-tag ss-go">ADD NOW</span>' if r["add"] else '<span class="ss-tag ww-look">WORTH A LOOK</span>'
    return (f'<li class="se-card ww-card"><div class="se-top">{tag}<span class="gd-pos {r["p"]}">{"D/ST" if r["p"] == "DEF" else r["p"]}</span>'
            f'<span class="ww-name">{"<b>" + esc(r["n"]) + "</b>" if r["p"] in ("K", "DEF") else f"<a href={chr(34)}fantasy/{slug(r[chr(110)])}.html{chr(34)}>{esc(r[chr(110)])}</a>"}<span>{esc(FF_TEAM.get(r["t"], r["t"]))} · {r["ppg"]:.1f} PPG this season</span></span></div>'
            f'<ol class="ww-next" aria-label="Projected PPR points">{nxt}</ol><ul class="ww-why">{why}</ul></li>')


def fantasy_waiver_page():
    w = fantasy.waiver_wire()
    wk = w["week"]
    when = startsit_when(wk)
    best = w["pos"]["RB"][:2] + w["pos"]["WR"][:2] + w["pos"]["TE"][:1] + w["pos"]["QB"][:1] + w["pos"]["DEF"][:1]   # a mix of positions
    top = "".join(f'<li><span class="gd-pos {r["p"]}">{"D/ST" if r["p"] == "DEF" else r["p"]}</span><a href="#{slug(r["n"])}">{esc(r["n"])}</a>'
                  f'<span class="ww-top-why">{esc(r["why"][0].split(":")[0])}</span></li>' for r in best)
    sections = ""
    for pos in ("RB", "WR", "TE", "QB", "DEF", "K"):
        rows = w["pos"].get(pos, [])
        if not rows:
            continue
        cards = "".join(ww_card(r).replace('<li class="se-card ww-card">', f'<li class="se-card ww-card" id="{slug(r["n"])}">', 1) for r in rows)
        sections += f"""
      <h2 class="home-h2">{POS_FULL[pos]}</h2>
      <ol class="se-list ww-list">{cards}</ol>"""
    soon = w["soon"]
    body = f"""
    <div class="se ww">
      <p class="eyebrow">FANTASY FOOTBALL · WEEK {wk}{(" · " + when.upper()) if when else ""}</p>
      <h1 class="in-title">Week {wk} waiver wire pickups</h1>
      <p class="in-sub">Players who are probably still available in your league and have a good few weeks coming: a bigger role, a teammate out, a hot streak or an easy schedule. Every pickup says why. PPR scoring.</p>
      <div class="ww-top"><h2 class="gd-sub">Top adds this week</h2><ol>{top}</ol></div>
      {sections}
      <a class="ff-cta se-tool" href="fantasy-start-sit.html"><span class="ff-cta-text"><b class="ff-cta-title">Picked someone up?</b>
        <span class="ff-cta-sub">See if he should start over your current guys with the start/sit tool.</span></span><span class="ff-cta-go">Who do I start? →</span></a>
      <h2 class="home-h2">How we pick</h2>
      <ul class="gm-rules">
        <li><b>Probably available:</b> not among this season's top scorers at his position (top {fantasy.LIKELY_ROSTERED["QB"]} QBs, {fantasy.LIKELY_ROSTERED["RB"]} RBs, {fantasy.LIKELY_ROSTERED["WR"]} WRs, {fantasy.LIKELY_ROSTERED["TE"]} TEs), not a regular starter by points per game, and not a starter last season. Your league may differ, so check your waiver list.</li>
        <li><b>Ranked by</b> projected PPR points over Weeks {soon[0]}–{soon[-1]}, with this week counting most. Projections use season scoring with extra weight on recent games, matchups, injuries, new quarterbacks and extra work when a teammate is out.</li>
        <li><b>Add now</b> means he projects like a usable starter right away. <b>Worth a look</b> means a bench stash or a deeper-league add.</li>
        <li>New pickups every Tuesday, before waivers run.</li>
      </ul>
      <p class="od-fine">Stats and schedule: <a href="https://github.com/nflverse" rel="noopener nofollow">nflverse</a> and FFToday, {esc(fantasy.STATS_AS_OF)}.</p>
    </div>
    {signup("fantasy-waivers")}"""
    names = ", ".join(r["n"] for r in best[:3])
    desc = f"Week {wk} fantasy football waiver wire pickups for 2026: {names} and more at RB, WR, TE and QB, with the reason for every add."
    return page("fantasy-waiver-wire.html", f"Week {wk} Waiver Wire Pickups: Fantasy Football 2026 · Big Head GM", desc, body,
                crumbs=[("Fantasy", "fantasy.html"), (f"Week {wk} waiver wire", "fantasy-waiver-wire.html")], nav="fantasy.html")


def home_startem():
    """home page block: one start and one sit per position"""
    p = fantasy.picks_now(per_pos=1)
    st = [r for pos in ("QB", "RB", "WR", "TE") for r in p["start"][pos]]
    si = [r for pos in ("QB", "RB", "WR", "TE") for r in p["sit"][pos]]
    when = startsit_when(p["week"])
    return f"""
        <div class="home-h2-row hf-head">
          <h2 class="home-h2">Week {p["week"]} start 'em, sit 'em</h2>
          <span class="section-note"><span class="tc-lbl">PROJECTION MODEL</span>{esc(when) + " · " if when else ""}PPR · new every Tuesday</span>
        </div>
        <div class="se-cols se-home">
          <div><h3 class="tr-h up">Start 'em</h3><ol class="se-list">{"".join(se_card(r, "start", meter=True) for r in st)}</ol></div>
          <div><h3 class="tr-h down">Sit 'em</h3><ol class="se-list">{"".join(se_card(r, "sit", meter=True) for r in si)}</ol></div>
        </div>
        <a class="pg-go" href="fantasy-start-em-sit-em.html">All Week {p["week"]} picks →</a>"""


# ---------- Game Day home (test page): My team + fantasy first ----------
GD_CUT = {"QB": (12, 12), "RB": (24, 36), "WR": (30, 42), "TE": (12, 16), "K": (12, 12), "DEF": (12, 12)}   # (start if rank <=, flex if rank <=)
INJ_WORD = {"questionable": "Questionable", "doubtful": "Doubtful", "out": "Out", "ir": "On IR", "season": "Out for season"}


def gameday_data():
    """every player's call for this week, for the My team card"""
    ros = fantasy.rest_of_season()
    wk = ros["from"]
    picks = fantasy.weekly_picks(per_pos=3)
    called = {r["n"]: ("START", r["why"][0]) for pos in picks["start"] for r in picks["start"][pos]}
    called.update({r["n"]: ("SIT", r["why"][0]) for pos in picks["sit"] for r in picks["sit"][pos]})
    done_pts, done_teams = fantasy.week_points(wk)
    done_pts.update(fantasy.kd_week_points(wk))
    news = {}
    for r in news_items():
        news.setdefault(r["player"], r)
    rows = []
    for p in ros["players"] + fantasy.kd_rest_of_season():
        w, opp, m, a, q = p["sched"][0]
        proj = p["ppg"]["ppr"] * m * a * q if w == wk else 0
        rows.append({"p": p, "opp": opp if w == wk else "", "m": m, "a": a, "proj": proj})
    for pos in GD_CUT:
        ranked = sorted([r for r in rows if r["p"]["p"] == pos], key=lambda r: -r["proj"])
        for i, r in enumerate(ranked, 1):
            r["rk"] = i
    out = []
    for r in rows:
        p = r["p"]
        start_cut, flex_cut = GD_CUT[p["p"]]
        inj = p.get("inj") or {}
        if r["a"] == 0:
            call, why = "OUT", INJ_WORD.get(inj.get("s"), "Out") + (f": {inj['inj']}" if inj.get("inj") else "")
        elif not r["opp"]:
            call, why = "BYE", ""
        elif p["n"] in called:
            call, why = called[p["n"]]
        elif (p.get("fill") or {}).get(wk) and r["rk"] <= flex_cut:
            call = "START" if r["rk"] <= start_cut else "FLEX"
            why = f"More work: {p['fill'][wk]['t']} (projected {p['p']}{r['rk']})"
        else:
            call = "START" if r["rk"] <= start_cut else "FLEX" if r["rk"] <= flex_cut else "SIT"
            why = f"Projected {'D/ST' if p['p'] == 'DEF' else p['p']}{r['rk']} this week"
            if inj.get("s") in ("questionable", "doubtful"):
                why = INJ_WORD[inj["s"]] + (f" ({inj['inj'].lower()})" if inj.get("inj") else "")
        if call != "OUT" and inj.get("s") in ("questionable", "doubtful"):     # an injury tag always shows
            why = INJ_WORD[inj["s"]] + (f": {inj['inj']}" if inj.get("inj") else "")
        n = news.get(p["n"])
        act = done_pts.get(p["n"]) or ([0, 0, 0, "Did not play"] if p["t"] in done_teams and p["p"] != "K" else None)
        k = (r["proj"] / p["ppg"]["ppr"]) if p["ppg"]["ppr"] else 0
        out.append([p["n"], p["t"], p["p"], slug(p["n"]), [round(p["ppg"][f] * k, 1) for f in ("std", "half", "ppr")], r["opp"], se_matchup(r["m"]) if r["opp"] else "",
                    call, r["rk"], why, [n["kind"], n["text"], n["date"]] if n else None, act])
    # everyone else on an NFL roster at QB/RB/WR/TE (the Franchise players): no projection this week, but you can add them
    with open(os.path.join(DOCS, "games", "franchise-data.json"), encoding="utf-8") as fh:
        roster = json.load(fh)["players"]
    norm = lambda n: re.sub(r"[^a-z]", "", re.sub(r"\s+(jr\.?|sr\.?|ii|iii|iv|v)$", "", n.lower().strip()))
    ovr = {}
    for x in roster:
        ovr.setdefault(norm(x[0]), x[3])
    have = {norm(x[0]) for x in out}
    for x in roster:
        if x[2] in ("QB", "RB", "WR", "TE") and norm(x[0]) not in have:
            have.add(norm(x[0]))
            out.append([x[0], x[1], x[2], slug(x[0]), [0, 0, 0], "", "", "NONE", 0, "", None, None])
    # players we add by hand (fantasy_manual.csv): practice squad signings and others not on the weekly roster yet.
    # His first possible week counts as a coin flip (questionable); after that he projects his full number.
    mpath = os.path.join(HERE, "fantasy_manual.csv")
    if os.path.exists(mpath):
        with open(mpath, newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                out = [x for x in out if norm(x[0]) != norm(r["name"])]
                opp = next((x[5] for x in out if x[1] == r["team"] and x[5]), "")
                mm = next((x[6] for x in out if x[1] == r["team"] and x[5]), "")
                k = 0 if wk < int(r["first_week"] or wk) or not opp else 0.5 if wk == int(r["first_week"] or wk) else 1
                proj = [round(float(r[f]) * k, 1) for f in ("std", "half", "ppr")]
                out.append([r["name"], r["team"], r["pos"], slug(r["name"]), proj, opp, mm, "START" if k else "SIT", -1,
                            ("Questionable: " if k == 0.5 else "") + r["note"], None, None])
                ovr[norm(r["name"])] = int(r["ovr"])
    out.sort(key=lambda x: -x[4][2])
    # the next few weeks (this week counts most), PPR, so My Team can compare its players with waiver pickups
    soon = list(range(wk, min(ros["to"], wk + fantasy.WAIVER_WEEKS - 1) + 1))
    def soon_avg(p):
        games = [(p["ppg"]["ppr"] * m * a * q, fantasy.WAIVER_WT[i]) for i, (w, opp, m, a, q) in enumerate(x for x in p["sched"] if x[0] in soon) if opp]
        return round(sum(v * wt for v, wt in games) / sum(wt for v, wt in games), 1) if games else 0
    avg = {slug(p["n"]): soon_avg(p) for p in ros["players"] + fantasy.kd_rest_of_season()}
    for x in out:
        x.append(avg.get(x[3], 0))
        x.append(ovr.get(norm(x[0]), 0))          # our overall rating (the same one Franchise uses), 0 for K and D/ST
    ww = fantasy.waiver_wire()
    wire = [[slug(r["n"]), r["avg"], r["why"][0]] for pos in ww["pos"] for r in ww["pos"][pos]]
    return {"week": wk, "soon": [soon[0], soon[-1]], "players": out, "ww": wire}


def lineup_card(ups=2, title="Your team this week"):
    """the "Your lineup this week" card; gameday.js fills it from the player's saved team"""
    data = json.dumps(gameday_data(), separators=(",", ":")).replace("</", "<\\/")
    return f"""
        <section class="gd-card gd-team" aria-labelledby="gd-team-h">
          <div class="gd-row">
            <h2 class="gd-h" id="gd-team-h">{title}</h2>
            <button class="gd-link" id="gd-edit" hidden>Edit team</button>
          </div>
          <p class="gd-alert" id="gd-alert" role="status" hidden></p>
          <div id="gd-empty" class="gd-empty">
            <p>Add your players to see their ratings and projected points every week, plus injuries and news on your guys.</p>
            <button class="hero-start gd-add" id="gd-add">Add your players</button>
          </div>
          <div class="gd-editor" id="gd-editor" hidden>
            <div class="gd-set">
              <p class="gd-sub">Your league</p>
              <div class="gd-slots" id="gd-slots"></div>
              <div class="in-chips gd-fmt" id="gd-fmt" aria-label="Scoring"></div>
            </div>
            <p class="gd-sub">Your players</p>
            <div class="ft-search gd-search">
              <label class="sr-only" for="gd-q">Add a player</label>
              <input id="gd-q" type="search" placeholder="+ Add a player, kicker or defense" autocomplete="off" spellcheck="false">
              <ul class="ft-sug" id="gd-sug" role="listbox" hidden></ul>
            </div>
          </div>
          <ol class="gd-list" id="gd-list"></ol>
          <button class="hero-start gd-done" id="gd-done" hidden>Done</button>
          <div class="gd-ups" id="gd-ups" data-max="{ups}" hidden><h3 class="gd-sub">Waiver pickups for your team</h3><ol class="gd-list" id="gd-ups-list"></ol>
            <a class="gd-more" href="fantasy-waiver-wire.html">All waiver pickups →</a></div>
          <div class="gd-news" id="gd-news" hidden><h3 class="gd-sub">News on your players</h3><ol class="nw-list" id="gd-news-list"></ol></div>
          <label class="app-remind gd-alerts" id="gd-push" hidden><span><b>Breaking news on your players</b><small>An alert when one of your players is hurt, traded or back. Only your players.</small></span>
            <input type="checkbox" role="switch" aria-label="Breaking news on your players"><i aria-hidden="true"></i></label>
          <label class="app-remind gd-alerts" id="gd-alerts" hidden><span><b>Game-day alerts</b><small>Sunday at 11 AM ET: check your lineup (we name anyone hurt). Tuesday night: new waiver pickups.</small></span>
            <input type="checkbox" role="switch" aria-label="Game-day alerts"><i aria-hidden="true"></i></label>
          <p class="gd-fine" id="gd-fine">Saved on this phone. No account needed. PPR.</p>
          <script type="application/json" id="gd-data">{data}</script>
          <script src="gameday.js?v=22" defer></script>
        </section>"""


def gd_tools():
    hot = ""
    tr = fantasy.trends()
    if tr["ready"]:
        up = sorted([t for t in tr["players"] if t["g0"] >= 2 and t["gw"] >= 2], key=lambda t: t["was"]["ppr"] - t["now"]["ppr"])
        hot = f'{up[0]["n"].split()[-1]} is heating up' if up else ""
    return f"""
        <section class="gd-phone" aria-labelledby="gd-tools-h">
          <h2 class="gd-h" id="gd-tools-h">Tools</h2>
          <div class="gd-tools">
            <a class="gd-card gd-tool" href="fantasy-trade.html"><b>Trade analyzer</b><span>Who wins the deal?</span></a>
            <a class="gd-card gd-tool" href="fantasy-start-sit.html"><b>Start or sit</b><span>Look up any player</span></a>
            <a class="gd-card gd-tool" href="fantasy-ros.html"><b>Rest of season</b><span>Playoff schedules</span></a>
            <a class="gd-card gd-tool" href="fantasy-waiver-wire.html"><b>Waiver wire</b><span>Week {fantasy.waiver_wire()["week"]} pickups</span></a>
            <a class="gd-card gd-tool" href="fantasy-draft.html"><b>Fantasy mock</b><span>Practice your draft</span></a>
            <a class="gd-card gd-tool" href="?start=1"><b>2027 mock draft</b><span>You're on the clock</span></a>
            <a class="gd-card gd-tool" href="trade-machine.html"><b>Trade machine</b><span>Real players &amp; picks</span></a>
            <a class="gd-card gd-tool" href="awards.html"><b>Award odds</b><span>MVP, OPOY, rookies</span></a>
            <a class="gd-card gd-tool" href="experts.html"><b>Expert mocks</b><span>Kiper, CBS &amp; more</span></a>
          </div>
        </section>"""


def my_team_page():
    body = f"""
    <div class="mt-page">
      <p class="eyebrow">FANTASY FOOTBALL · WEEK {fantasy.rest_of_season()["from"]}</p>
      <h1 class="in-title">My Team</h1>
      <p class="in-sub">Add your fantasy players once. We set your best lineup every week, flag injuries, and find waiver pickups that beat the guys you have. Saved on this phone, no account.</p>
      {lineup_card(ups=4, title="Your team this week")}
      <h2 class="home-h2">Your team in every tool</h2>
      <div class="gd-tools mt-tools">
        <a class="gd-card gd-tool" href="fantasy-start-sit.html"><b>Start or sit</b><span>Look up any player</span></a>
        <a class="gd-card gd-tool" href="fantasy-trade.html"><b>Trade analyzer</b><span>Your players one tap away</span></a>
        <a class="gd-card gd-tool" href="fantasy-ros.html#mine"><b>Rest of season</b><span>Your players' schedules</span></a>
        <a class="gd-card gd-tool" href="news.html"><b>News</b><span>Your players are marked</span></a>
      </div>
      <h2 class="home-h2">How it works</h2>
      <ul class="gm-rules">
        <li><b>Your lineup</b> fills your league's starting spots with the best projections this week. Hurt players and byes go to the bench. Set your spots and scoring with <b>Edit team</b>.</li>
        <li><b>Waiver pickups</b> are players who are probably free in your league and project more PPR points a game over the next 3 weeks than your weakest player at the same spot.</li>
        <li><b>Saved on this device.</b> Nothing is sent anywhere. On a new phone or browser, add your players again.</li>
      </ul>
    </div>"""
    desc = "Save your fantasy football team for free, no account: your best lineup every week, injury alerts and waiver pickups that beat your players."
    return page("my-team.html", "My Team: Free Fantasy Lineup Helper · Big Head GM", desc, body,
                crumbs=[("Fantasy", "fantasy.html"), ("My Team", "my-team.html")], nav="my-team.html")


# the phone tab bar: plain links. Draft, Fantasy and News all live under Home, with a switch at the top (home_switch).
# Every page in a section must be linked from that section's front page, because phones don't show the site menu. (key, label, home page)
TABS = [("home", "Home", ""), ("games", "Play", "games/"), ("friends", "Friends", "friends.html"), ("shop", "Shop", "shop.html"), ("settings", "Settings", "settings.html")]
TAB_ICON = {
    "friends": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.6c1.9.9 3 2.8 3 5.4" stroke-linecap="round"/>',
    "home": '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    "games": '<path d="M7 4.5v15l12.5-7.5z" stroke-linejoin="round"/>',
    "shop": '<path d="M5 8h14l1 12H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1" stroke-linejoin="round"/>',
    "settings": '<path d="M3 7h9M18 7h3M3 17h3M12 17h9" stroke-linecap="round"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/>',
}
HOME_SWITCH = [("draft", "Draft", ""), ("fantasy", "Fantasy", "fantasy.html"), ("news", "News", "news.html")]


def tab_of(path):
    """which tab a page lights up"""
    if path.startswith("games/"):
        return "games"
    if path == "friends.html":
        return "friends"
    if path in ("shop.html", "coins.html", "my-gm.html"):
        return "shop"
    if path in ("settings.html", "support.html", "privacy.html", "terms.html"):
        return "settings"
    if path == "app.html":
        return ""
    return "home"


def gd_tabs(root="", path="index.html"):
    """phone tab bar on every page"""
    on = tab_of(path)
    bar = ""
    for k, label, h in TABS:
        svg = f'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">{TAB_ICON[k]}</svg>'
        bar += f'<a class="t-{k}" href="{(root + h) if h else (root or "./")}"' + (' aria-current="page"' if k == on else "") + f">{svg}{label}</a>"
    return f'<nav class="gd-tabs" aria-label="Sections">{bar}</nav>'


def home_switch(on):
    """phones: Draft / Fantasy / News at the top of the Home tab's three front pages (xp.js remembers the last one you used)"""
    return ('<nav class="hsw" aria-label="Home">' + "".join(
        f'<a href="{h or "./"}"' + (' aria-current="page"' if k == on else "") + f">{label}</a>" for k, label, h in HOME_SWITCH) + "</nav>")


DRAFT_TOOLS = [("players/", "Big board", "Every prospect, ranked"), ("teams/", "Team mocks", "All 7 rounds for your team"),
               ("trade-machine.html", "Trade machine", "Real players and picks"), ("contest.html", "Lock your mock", "Enter the contest"),
               ("experts.html", "Expert mocks", "What the experts say"), ("odds.html", "#1 pick odds", "Who goes first"),
               ("insights.html", "1,000 drafts", "What our sims say")]


def draft_tools(cls=""):
    return (f'<nav class="fw-tools dh-tools {cls}" aria-label="Draft pages">' + "".join(f'<a href="{h}"><b>{t}</b><small>{x}</small></a>' for h, t, x in DRAFT_TOOLS) + "</nav>")


def shop_page():
    """docs/shop.html: coin packs (store.js, only where the store is open), today's picks, and everything in the closet (shop.js)"""
    c = store_cfg()
    data = json.dumps({k: v for k, v in c.items() if not k.startswith("_")}, separators=(",", ":")).replace("<", "\\u003c")
    body = f"""
    <div class="sh">
      <div class="sh-top"><h1 class="in-title">Shop</h1><a class="sh-closet" href="my-gm.html#mg-closet">My closet ›</a></div>
      <section class="sh-coins" id="cs" data-shop="1" hidden>
        <h2 class="sh-h">Get coins</h2>
        <span id="cs-have" hidden></span>
        <div id="cs-closed" class="cs-closed" hidden></div>
        <div id="cs-shop">
          <ul class="cs-packs" id="cs-packs"></ul>
          <p class="cs-note" id="cs-note" role="status"></p>
          <p class="cs-fine" id="cs-guest" hidden>You're playing as a guest, so coins you buy stay on this phone. <a href="my-gm.html#mg-account">Make a free account</a> to keep them if you change phones.</p>
          <p class="cs-fine">One-time purchase. Coins have no cash value. Under 18? Ask a parent first. <a href="terms.html">Terms</a> · <a href="support.html">Help</a></p>
        </div>
      </section>
      <section aria-labelledby="sh-day-h"><div class="sh-row"><h2 class="sh-h" id="sh-day-h">Today's picks</h2><span class="sh-left" id="sh-left"></span></div>
        <div class="sh-day" id="sh-day"></div></section>
      <section aria-labelledby="sh-all-h"><h2 class="sh-h" id="sh-all-h">Everything</h2>
        <div class="sh-chips" id="sh-chips" role="group" aria-label="Item type"></div>
        <div class="sh-grid" id="sh-grid"></div>
        <button class="secondary sh-more" id="sh-more" hidden>Show more</button></section>
      <dialog class="sh-sheet" id="sh-sheet" aria-labelledby="sh-s-name"></dialog>
    </div>
    <script type="application/json" id="cs-data">{data}</script>"""
    return page("shop.html", "Shop: Hats, Hair and Outfits for Your GM · Big Head GM", "Spend the coins you earn on hats, hair, glasses, outfits and shoes for your Big Head GM.", body,
                crumbs=[("Shop", "shop.html")], nav="shop.html", scripts=("shop.js?v=1", "store.js?v=3"))


def full_team(a):
    return next(t for t in team_names if t.endswith(" " + FF_TEAM[a]))


def friends_page(online=False):
    """docs/friends.html: friends, requests, the leaderboard. docs/games/online.html (in Play): online franchise leagues and their lobbies. Both run friends.js + social.js"""
    title = "Online Franchise" if online else "Friends"
    data = json.dumps({"page": "online" if online else "friends", "dv": league_data(), "teams": sorted([[a, full_team(a)] for a in FF_TEAM], key=lambda x: x[1])}, separators=(",", ":"))
    body = f"""
    <div class="fd-page" id="fp" aria-live="polite"><h1 class="in-title">{title}</h1><p class="in-note" id="fp-load">Loading…</p></div>
    <section class="mg-account fp-acct" id="mg-account" hidden></section>
    <dialog class="sh-sheet fp-sheet" id="fp-sheet"></dialog>
    <script type="application/json" id="fp-data">{data}</script>"""
    path = "games/online.html" if online else "friends.html"
    return page(path, f"{title} · Big Head GM", "Draft real NFL players live with up to 7 friends in one league." if online else "Add friends, compare levels and streaks, and invite them to play.", body,
                crumbs=[("Games", "games/"), (title, path)] if online else [(title, path)], nav="games/" if online else path, scripts=("social.js?v=2",) + (() if online else ("chat.js?v=1",)) + ("friends.js?v=3",)).replace("</title>", '</title>\n  <meta name="robots" content="noindex">', 1)


LEAGUE_DATA_DAYS = 7          # online leagues draft from a frozen copy of the player list, so an update can't change a draft that's running


def league_data():
    """docs/games/league/<date>.json: a frozen franchise-data.json, a new one at most once a week. Returns the newest one's name."""
    d = os.path.join(DOCS, "games", "league")
    os.makedirs(d, exist_ok=True)
    have = sorted(f[:-5] for f in os.listdir(d) if f.endswith(".json"))
    today_ = datetime.date.today()
    if not have or (today_ - datetime.date.fromisoformat(have[-1])).days >= LEAGUE_DATA_DAYS:
        with open(os.path.join(DOCS, "games", "franchise-data.json"), encoding="utf-8") as src, open(os.path.join(d, f"{today_}.json"), "w", encoding="utf-8") as out:
            out.write(src.read())
        have.append(str(today_))
    return have[-1]


def settings_page():
    """docs/settings.html: your GM and account, the app's alerts, fantasy scoring, help (settings.js)"""
    go = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>'
    row = lambda h, t, x="", i="": f'<a class="st-row" href="{h}"><span>{t}</span><em{f" id={chr(34)}{i}{chr(34)}" if i else ""}>{x}</em>{go}</a>'
    sw = lambda i, t, x: (f'<label class="st-row st-sw" id="{i}" hidden><span><b>{t}</b><small>{x}</small></span><input type="checkbox" role="switch" aria-label="{t}"><i aria-hidden="true"></i></label>')
    fmts = "".join(f'<option value="{k}">{esc(l)}</option>' for k, l in fantasy.FORMATS)
    body = f"""
    <div class="st">
      <h1 class="in-title">Settings</h1>
      <a class="st-me" href="my-gm.html"><span id="st-av"></span><span><b id="st-lv">My GM</b><small>Edit your look</small></span>{go}</a>
      <section><h2>Account</h2><div class="st-box">{row("my-gm.html#mg-account", "Account", "Sign up or sign in", "st-acct")}</div></section>
      <section><h2>Alerts</h2><div class="st-box">
        {sw("st-daily", "Daily puzzles", "10 AM, when the new Fantasle and Prospectle are up")}
        {sw("st-team", "Game-day lineup", "Sunday lineup check and Tuesday waivers")}
        {sw("st-news", "Player news", "Breaking news on your My Team players")}
        <p class="st-note" id="st-denied" hidden>Notifications are off for Big Head GM on this phone. <a href="app-settings:">Open Settings</a>, turn on Allow Notifications, then come back.</p>
        <p class="st-note" id="st-web">Alerts work in the free iPhone app. <a href="https://apps.apple.com/app/big-head-gm/id6835944276">Get it on the App Store</a></p>
      </div></section>
      <section><h2>Fantasy</h2><div class="st-box">
        <label class="st-row"><span>Scoring</span><select id="st-fmt" aria-label="Fantasy scoring">{fmts}</select></label>
        {row("my-team.html", "My Team")}</div></section>
      <section><h2>Help and legal</h2><div class="st-box">{row("support.html", "Support")}{row("privacy.html", "Privacy")}{row("terms.html", "Terms for coins")}</div></section>
    </div>"""
    return page("settings.html", "Settings · Big Head GM", "Your GM, account, alerts and fantasy scoring.", body, crumbs=[("Settings", "settings.html")],
                nav="settings.html", scripts=("settings.js?v=2",)).replace("</title>", '</title>\n  <meta name="robots" content="noindex">', 1)


def draft_home_page():
    """the Draft tab's home: start a mock, the top of ours, and every draft page"""
    first = [(sl, pl) for sl, pl in MOCK_LIST if sl["round"] == 1][:5]
    ab = lambda team: next((a for a, n in FF_TEAM.items() if team.endswith(" " + n)), team[:3].upper())
    def li(sl, pl):
        a = ab(sl["team"]); c = TEAM_COL.get(a, ("#1F2A37", "#2A3644"))
        return (f'<li><i>{sl["pick"]}</i><a class="dh-tm" href="teams/{slug(sl["team"])}.html" style="background:{c[0]};box-shadow:inset 0 0 0 3px {c[1]}" aria-label="{esc(sl["team"])}">{a}</a>'
                f'<span><a href="players/{slug(pl["name"])}.html">{esc(pl["name"])}</a><small>{esc(pl["position"])} · {esc(pl["college"])}</small></span></li>')
    body = f"""
    {home_switch("draft")}
    <p class="eyebrow">2027 NFL DRAFT</p>
    <h1 class="in-title">Draft</h1>
    <p class="in-sub">Run your own mock, or see how we think all 7 rounds go.</p>
    <a class="dh-start" href="./?start=1"><b>Start a mock draft</b><small>Pick your team and make the calls</small></a>
    {draft_tools()}
    <section class="fw-card dh-mock"><div class="fw-h"><h2>Our mock draft</h2><a href="./">All 7 rounds ›</a></div>
      <ol class="dh-list">{"".join(li(*x) for x in first)}</ol></section>"""
    return page("draft.html", "2027 NFL Draft: Mock Draft Simulator, Big Board and Team Mocks · Big Head GM",
                "Everything for the 2027 NFL Draft: a free 7-round mock draft simulator, the big board, team mocks, expert mocks, #1 pick odds and a trade machine.",
                body, crumbs=[("Draft", "draft.html")], nav="draft.html")


def refresh_css_v():
    """point every page (hand-made ones too) at the current style.css fingerprint"""
    for dirpath, _dirs, files in os.walk(DOCS):
        for f in files:
            if f.endswith(".html"):
                full = os.path.join(dirpath, f)
                with open(full, encoding="utf-8") as fh:
                    text = fh.read()
                new = re.sub(r'style\.css\?v=[\w]+', f"style.css?v={CSS_V}", text)
                if new != text:
                    with open(full, "w", encoding="utf-8") as fh:
                        fh.write(new)


def refresh_tabs():
    """the same phone tab bar on every page, including the hand-made ones"""
    pat = re.compile(r'<nav class="gd-tabs".*?</nav>(?:<div class="tab-sheets">.*?<!--/tabs-->)?(?:<script data-tabs>.*?</script>)?', re.S)
    n = 0
    for dirpath, _dirs, files in os.walk(DOCS):
        for f in files:
            if not f.endswith(".html"):
                continue
            full = os.path.join(dirpath, f)
            rel = os.path.relpath(full, DOCS).replace(os.sep, "/")
            with open(full, encoding="utf-8") as fh:
                text = fh.read()
            if 'class="gd-tabs"' not in text:
                continue
            new = pat.sub(lambda m: gd_tabs("../" * rel.count("/"), rel), text, count=1)
            if new != text:
                with open(full, "w", encoding="utf-8") as fh:
                    fh.write(new)
                n += 1
    return n


def startsit_when(week):
    days = sorted(g["day"] for g in fantasy.read("fantasy_schedule.csv") if int(g["week"]) == week)
    if not days:
        return ""
    d0, d1 = datetime.date.fromisoformat(days[0]), datetime.date.fromisoformat(days[-1])
    return f'{d0.strftime("%b")} {d0.day}–{d1.day}' if d0.month == d1.month else f'{d0.strftime("%b")} {d0.day}–{d1.strftime("%b")} {d1.day}'


# ---------- Quick hits: short NFL news (mockdraft/news.csv) ----------
NEWS_TAG = {"injury": "Injury", "return": "Return", "trade": "Trade", "qb": "New QB", "news": "Roster", "result": "Final"}


def news_items():
    path = os.path.join(HERE, "news.csv")
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    return sorted(rows, key=lambda r: r["date"], reverse=True)


def news_li(r, depth=""):
    d = datetime.date.fromisoformat(r["date"])
    sl = slug(r["player"])
    has = sl in {slug(x["n"]) for x in fantasy.leaders()}   # every player with stats gets a fantasy page
    text = esc(r["text"])
    if has and r["player"] in r["text"]:                       # link the player's name to his fantasy page
        text = text.replace(esc(r["player"]), f'<a href="{depth}fantasy/{sl}.html">{esc(r["player"])}</a>', 1)
    return (f'<li class="nw-item" data-slug="{sl}"><span class="nw-tag {r["kind"]}">{NEWS_TAG.get(r["kind"], "News")}</span>'
            f'<span class="nw-text">{text} <span class="nw-meta"><a class="nw-src" href="{esc(r["url"])}" rel="noopener nofollow" target="_blank">{esc(r["source"])}</a>'
            f' · <time datetime="{r["date"]}">{d.strftime("%b")} {d.day}</time></span></span></li>')


def home_news(n=8):
    items = news_items()[:n]
    if not items:
        return ""
    return f"""
        <div class="home-h2-row hf-head nw-head">
          <h2 class="home-h2">Quick hits</h2>
          <a class="section-note nw-all" href="news.html">All news →</a>
        </div>
        <ol class="nw-list">{"".join(news_li(r) for r in items)}</ol>"""


NEWS_DAYS = 14          # Quick hits drops anything older than this (as long as enough newer stories are left)


def posted_news():
    """the breaking stories we posted on social (news_log.json, written by news_post.py), newest first"""
    try:
        with open(os.path.join(HERE, "news_log.json"), encoding="utf-8") as fh:
            rows = json.load(fh)
    except (OSError, ValueError):
        return []
    kind = lambda h: ("Draft" if "declares" in h or "draft" in h.lower() else "Portal" if "leaving" in h or "portal" in h else "News")
    out = []
    for r in reversed(rows):
        h = re.sub(r"</?em>", "", r["headline"])
        out.append({"date": r["date"], "posted": True, "tag": kind(h), "player": "", "text": r.get("summary") or h,
                    "source": ", ".join(r.get("sources", []))})
    return out


def posted_li(r):
    d = datetime.date.fromisoformat(r["date"])
    pl = max((p for p in players if p["name"] in r["text"]), key=lambda p: len(p["name"]), default=None)
    text = esc(r["text"])
    if pl:
        text = text.replace(esc(pl["name"]), f'<a href="players/{pl["slug"]}.html">{esc(pl["name"])}</a>', 1)
    src = esc(r["source"]) + " · " if r["source"] else ""
    return (f'<li class="nw-item"><span class="nw-tag news">{r["tag"]}</span><span class="nw-text">{text} '
            f'<span class="nw-meta">{src}<time datetime="{r["date"]}">{d.strftime("%b")} {d.day}</time></span></span></li>')


def news_list():
    """our posted stories and news.csv together, newest first, without old injury notes"""
    items = sorted(posted_news() + news_items(), key=lambda r: r["date"], reverse=True)
    cut = (datetime.date.today() - datetime.timedelta(days=NEWS_DAYS)).isoformat()
    fresh = [r for r in items if r["date"] >= cut]
    return "".join(posted_li(r) if r.get("posted") else news_li(r) for r in (fresh if len(fresh) >= 5 else items[:12]))


def news_page():
    body = f"""
    {home_switch("news")}
    <div class="nw-page">
      <p class="eyebrow">NFL NEWS</p>
      <h1 class="in-title">Quick hits</h1>
      <p class="in-sub">Short NFL news that matters for fantasy and the draft: injuries, returns, trades, draft declarations and new starters.</p>
      <nav class="fw-tools nw-tools" aria-label="Scores and news pages"><a href="scores.html"><b>Scores</b><small>Games and fantasy stats</small></a><a href="cfp.html"><b>College Playoff 🏈</b><small>Bracket and box scores</small></a><a href="bets.html"><b>Best bets</b><small>Picks and parlays</small></a><a href="awards.html"><b>Award odds</b><small>MVP, OPOY, rookies</small></a></nav>
      <ol class="nw-list">{news_list()}</ol>
      <div class="ff-ctas">{FF_SS_CTA}{FF_ROS_CTA}</div>
    </div>"""
    desc = "Quick NFL news for fantasy football: injuries, returns, trades and new starting quarterbacks, in one line each with the source."
    return page("news.html", "NFL Quick Hits: Injuries, Trades and Fantasy News · Big Head GM", desc, body,
                crumbs=[("News", "news.html")], nav="scores.html")


def player_news(name, n=2, depth="../"):
    items = [r for r in news_items() if r["player"] == name][:n]
    return f'<ol class="nw-list nw-player">{"".join(news_li(r, depth) for r in items)}</ol>' if items else ""

# ---------- Fantasle (guess the NFL fantasy player) ----------

DIVISION = {}
for div, abbrs in {"AFC East": "BUF MIA NE NYJ", "AFC North": "BAL CIN CLE PIT", "AFC South": "HOU IND JAX TEN",
                   "AFC West": "DEN KC LV LAC", "NFC East": "DAL NYG PHI WAS", "NFC North": "CHI DET GB MIN",
                   "NFC South": "ATL CAR NO TB", "NFC West": "ARI LAR SF SEA"}.items():
    for a in abbrs.split():
        DIVISION[a] = div
FANTASLE_POOL = 60           # the daily answer is one of the top 60 in PPR points per game


def fantasle_page():
    full = {FF_TEAM[a]: next(t for t in team_names if t.endswith(FF_TEAM[a])) for a in FF_TEAM}
    lead = fantasy.leaders()
    ranked = sorted([r for r in lead if r["g"] >= 5], key=lambda r: -r["s"]["ppr"] / r["g"])[:FANTASLE_POOL]
    pool = {r["n"] for r in ranked}
    stats = {r["name"]: r for r in fantasy.read("fantasy_stats.csv")}
    with open(os.path.join(HERE, "fantasy_stats.csv"), newline="", encoding="utf-8") as fh:
        raw_team = {r["name"]: r["team"] for r in csv.DictReader(fh)}   # team before any release/move
    ages = {r["name"]: int(r["age"]) for r in fantasy.read("nfl_ages.csv") if r["age"]}
    try:
        _base = lambda n: re.sub(r"[^a-z]", "", re.sub(r"\s+(jr\.?|sr\.?|ii|iii|iv|v)$", "", n.lower().strip()))
        numbers = {}
        for _r in fantasy.read("fantasy_status.csv"):
            if _r.get("number"):
                numbers[_r["name"]] = _r["number"]; numbers.setdefault(_base(_r["name"]), _r["number"])
    except Exception:
        numbers = {}
    # our own player ratings (the same ones Franchise and My Team use)
    with open(os.path.join(DOCS, "games", "franchise-data.json"), encoding="utf-8") as fh:
        roster = [(x[0], x[1], x[2], x[3], x[4]) for x in json.load(fh)["players"]]
    ovr, rage = {}, {}
    for n, _ab, _pos, o, _age in roster:
        ovr.setdefault(_base(n), o); rage.setdefault(_base(n), _age)
    rows = []
    for r in lead:
        s_ = stats[r["n"]]
        if r["t"] not in DIVISION:            # released (free agent): keep his last team so the puzzle doesn't change
            r = dict(r, t=raw_team.get(r["n"], "FA"))
            if r["t"] not in DIVISION:
                continue
        team = full.get(FF_TEAM.get(r["t"], ""), r["t"])
        rows.append([r["n"], r["t"], team, DIVISION[r["t"]].replace("North", "N").replace("South", "S").replace("East", "E").replace("West", "W"),
                     r["p"], round(r["s"]["ppr"] / r["g"], 1),
                     int(fantasy.f(s_["pass_td"]) + fantasy.f(s_["rush_td"]) + fantasy.f(s_["rec_td"])),
                     int(fantasy.f(s_["pass_yds"]) + fantasy.f(s_["rush_yds"]) + fantasy.f(s_["rec_yds"])),
                     int(fantasy.f(s_["rec"])), 1 if r["n"] in pool else 0, slug(r["n"]), ages.get(r["n"]) or rage.get(_base(r["n"]), 0), numbers.get(r["n"]) or numbers.get(_base(r["n"]), ""),
                     ovr.get(_base(r["n"]), 0)])
    # the same man twice under two first names (Kenneth / Kenny): keep the one with more yards
    best = {}
    for r in rows:
        k = (r[0].split(" ")[0][:1], _base(" ".join(r[0].split(" ")[1:])), r[1], r[4])
        if k not in best or (r[9], r[7]) > (best[k][9], best[k][7]):
            best[k] = r
    rows = [r for r in rows if best[(r[0].split(" ")[0][:1], _base(" ".join(r[0].split(" ")[1:])), r[1], r[4])] is r]
    # everyone else on an NFL roster at QB/RB/WR/TE can be guessed too (never the answer): stats from the weekly box scores
    have = {_base(r[0]) for r in rows}
    wk = {}
    for w in fantasy.read("fantasy_weekly.csv"):
        t = wk.setdefault(_base(w["name"]), {"g": 0, "py": 0, "ptd": 0, "int": 0, "ry": 0, "rtd": 0, "rec": 0, "rcy": 0, "rctd": 0})
        t["g"] += 1
        for k, c in (("py", "pass_yds"), ("ptd", "pass_td"), ("int", "int"), ("ry", "rush_yds"), ("rtd", "rush_td"), ("rec", "rec"), ("rcy", "rec_yds"), ("rctd", "rec_td")):
            t[k] += fantasy.f(w[c])
    for n, ab, pos, o, age in roster:
        if pos not in ("QB", "RB", "WR", "TE") or _base(n) in have or ab not in DIVISION:
            continue
        have.add(_base(n))
        t = wk.get(_base(n)) or {"g": 0, "py": 0, "ptd": 0, "int": 0, "ry": 0, "rtd": 0, "rec": 0, "rcy": 0, "rctd": 0}
        ppr = t["py"] * 0.04 + t["ptd"] * 4 - t["int"] * 2 + (t["ry"] + t["rcy"]) * 0.1 + (t["rtd"] + t["rctd"]) * 6 + t["rec"]
        team = full.get(FF_TEAM.get(ab, ""), ab)
        rows.append([n, ab, team, DIVISION[ab].replace("North", "N").replace("South", "S").replace("East", "E").replace("West", "W"), pos,
                     round(ppr / t["g"], 1) if t["g"] else 0.0, int(t["ptd"] + t["rtd"] + t["rctd"]), int(t["py"] + t["ry"] + t["rcy"]), int(t["rec"]),
                     0, slug(n), age or 0, numbers.get(n) or numbers.get(_base(n), ""), o])
    data = json.dumps(rows, separators=(",", ":")).replace("</", "<\\/")
    body = f"""
    <div class="gm-shell pl-shell" id="fantasle">
      <div class="gm-top">
        <div><p class="eyebrow" id="pl-eyebrow">DAILY</p><h1 class="gm-title">Fantasle</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>
      <div class="in-chips pl-modes" id="pl-modes">
        <button class="filter active" data-mode="daily" aria-pressed="true">Daily</button>
        <button class="filter" data-mode="unlimited" aria-pressed="false">Unlimited</button>
        <button class="filter" data-mode="help" aria-pressed="false">How to play</button>
        <button class="filter" data-mode="stats" aria-pressed="false">Stats</button>
      </div>

      <section class="gm-panel" id="pl-help" hidden>
        <p class="pg-text">Guess the mystery <b>NFL fantasy player</b> in <b>8 tries</b>. The answer is always one of the top {FANTASLE_POOL} in PPR points per game, but you can guess any QB, RB, WR or TE on an NFL roster. After each guess, every box tells you how close you are.</p>
        <ul class="gm-rules">
          <li><span class="pl-key g"></span> <b>Green</b>: exact match.</li>
          <li><span class="pl-key y"></span> <b>Yellow</b>: close. Division is yellow when he's in the same conference (AFC or NFC). Position is yellow for another RB/WR/TE. Numbers are yellow within 3 PPG, 150 yards, 2 touchdowns, 2 years of age, 2 jersey numbers or 3 overall.</li>
          <li><b>OVR</b> is his overall rating in Big Head GM (the same rating as Franchise mode), out of 99.</li>
          <li><b>↑</b> means the mystery player's number is higher. <b>↓</b> means it's lower.</li>
          <li>Arrows and words describe the <b>mystery player</b> compared with your guess: <b>↑ Higher / ↓ Lower</b> PPG, <b>↑ More / ↓ Fewer</b> yards and touchdowns, <b>↑ Older / ↓ Younger</b>.</li>
          <li><b>PPG</b> is PPR fantasy points per game. <b>Yds</b> and <b>TD</b> count passing, rushing and receiving together. Season totals {fantasy.STATS_AS_OF}.</li>
        </ul>
        <p class="pg-text">The daily player is the same for everyone and changes at midnight Eastern. Unlimited gives you a new player every round.</p>
        <button class="start gm-wide" id="pl-help-close">Play</button>
      </section>

      <section class="gm-panel" id="pl-stats" hidden>
        <div class="pl-statrow" id="pl-statrow"></div>
        <h2 class="home-h2">Guesses (daily)</h2>
        <div class="pl-dist" id="pl-dist"></div>
        <button class="start gm-wide" id="pl-stats-close">Back to the game</button>
      </section>

      <section class="gm-panel" id="pl-game">
        <div class="pl-mystery" id="pl-mystery" aria-hidden="true"></div>
        <p class="in-note pl-count" id="pl-count">Guess 1 of 8</p>
        <div class="pl-head" aria-hidden="true"><span>Team</span><span>Div</span><span>Pos</span><span>#</span><span>PPG</span><span>Yds</span><span>TD</span><span>Age</span><span>OVR</span></div>
        <ol class="pl-board" id="pl-board" aria-live="polite"></ol>
        <div class="pl-search">
          <label class="sr-only" for="pl-input">Guess an NFL player</label>
          <input id="pl-input" type="search" placeholder="Type a player's name" autocomplete="off" autocapitalize="words" spellcheck="false">
          <ul class="pl-suggest" id="pl-suggest" role="listbox" hidden></ul>
        </div>
        <div class="pl-done" id="pl-done" hidden>
          <div class="pl-reveal">
            <span class="pl-gm" id="pl-gm"></span>
            <div><p class="pl-result" id="pl-result"></p><a class="pl-name" id="pl-answer" href="#"></a><span class="pl-meta" id="pl-meta"></span></div>
          </div>
          <p class="bz-squares pl-squares" id="pl-squares" aria-hidden="true"></p>
          <div class="bz-buttons">
            <button class="secondary" id="pl-share">Share</button>
            <button class="start" id="pl-next">Play unlimited</button>
          </div>
          <p class="in-note" id="pl-share-note" role="status"></p>
          <p class="in-note" id="pl-countdown"></p>
          <p class="pg-more"><a href="../fantasy.html">See the full fantasy leaderboard →</a></p>
        </div>
        <button class="pl-giveup" id="pl-giveup">Give up</button>
      </section>
      {signup("fantasle")}
    </div>
    <script type="application/json" id="pl-data">{data}</script>"""
    write("games/fantasle.html", page("games/fantasle.html", "Fantasle: Guess the NFL Fantasy Player · Big Head GM",
          "Fantasle is a free daily NFL fantasy football guessing game. Guess the mystery player in 8 tries from his team, division, position, PPR points per game, touchdowns, yards and catches.",
          body, nav="games/", scripts=("games/mystery.js?v=4", "games/fantasle.js?v=11"), body_class="info-page game-page", og_title="Fantasle: guess today's mystery NFL fantasy player"))


# ---------- home page: today's games and fantasy leaders ----------

def home_mock():
    """the home page's 7-round mock: the same logical mock as the team pages (consensus.py)"""
    via = {o["pick"]: o["from"] for o in order}
    picks = [(s_, by_name.get(p["name"], p)) for s_, p in MOCK_LIST]
    out = ""
    for s_, pl in picks:
        t = s_["team"]
        tint = gm_info.get(t, {}).get("tint", "#2A323D")
        frm = f' <i>via {esc(short(via[s_["pick"]]))}</i>' if via.get(s_["pick"]) else ""
        if s_.get("trade"):
            frm = f' <i class="hm-trade" title="{esc(s_["trade"]["why"])}">🔁 trade with {esc(short(s_["trade"]["from"]))}</i>'
        elif s_.get("sent"):
            frm = f' <i>via {esc(short(s_["sent"]["from"]))} (trade)</i>'
        nm = f'<a class="hm-name" href="players/{pl["slug"]}.html">{esc(pl["name"])}</a>' if pl.get("slug") else f'<b class="hm-name">{esc(pl["name"])}</b>'
        share = round(next((pct for n_, _, pct in s_.get("top", []) if n_ == pl["name"]), 0))
        ex = expert_signal.EXPERT.get(pl["name"])
        meta = " · ".join(x for x in (f'#{pl["rank"]} board' if pl.get("rank") else "", f'EXP {ex["avg"]:g}' if ex else "") if x)
        tip = (f"Taken here in {share}% of our {SIMS} simulated drafts" if share else
               "Picked here by trade or by team need, so it isn't one of this pick's most common simulated choices")
        data = (f'<span class="hm-data" title="{esc(tip)}"><span class="hm-sim"><i class="hm-bar" style="--p:{min(share, 100)}%"></i>'
                f'<b>{f"{share}%" if share else "—"}</b></span><small>{esc(meta)}</small></span>')
        out += (f'<li data-round="{s_["round"]}" data-team="{esc(t)}"{"" if s_["round"] == 1 else " hidden"}><span class="hm-pick">{s_["pick"]}</span>'
                f'<a class="hm-team" href="teams/{slug(t)}.html" style="--tint:{tint}">{esc(short(t))}</a>'
                f'<span class="hm-text">{nm}<span>{esc(pl["position"])} · {esc(pl["college"])}{frm}</span></span>{data}</li>')
    return out




def app_page():
    """bigheadgm.com/app: install it like an app (no App Store). getapp.js does the buttons."""
    feats = [("Fantasle", "Guess the mystery fantasy player. New one daily.", "games/fantasle.html"),
             ("Prospectle", "Guess the mystery 2027 draft prospect. Daily.", "games/prospectle.html"),
             ("Trade analyzer", "Who wins the deal? Any scoring.", "fantasy-trade.html"),
             ("Fantasy", "Start/sit, rankings, waiver wire, live scores.", "fantasy.html")]
    tiles = "".join(f'<a class="app-feat" href="{h}"><b>{esc(n)}</b><span>{esc(d)}</span></a>' for n, d, h in feats)
    body = f"""
    <section class="app-page" id="app-page">
      <div class="app-hero">
        <img class="app-icon" src="icons/icon-512.png?v=4" alt="Big Head GM app icon" width="132" height="132">
        <h1>Big Head GM is an <span>app</span>.</h1>
        <p><b>Now on the App Store for iPhone.</b> Free, no sign-up, with daily game reminders.
           On Android, put it on your home screen in 10 seconds: it opens full screen and works offline.</p>
        <button type="button" class="app-btn app-only-android" data-install>Install the app</button>
        <a class="app-btn app-only-ios" href="https://apps.apple.com/app/big-head-gm/id6835944276">Get it on the App Store</a>
        <a class="app-ios-alt app-only-ios" href="#app-ios">or add it to your home screen instead</a>
        <p class="app-done">You're using the app. You're all set 🫡</p>
      </div>

      <div class="app-how">
        <div class="app-steps" id="app-ios">
          <h2>On iPhone or iPad</h2>
          <ol>
            <li><b>Open bigheadgm.com in Safari.</b> <span>(Chrome on iPhone works too.)</span></li>
            <li><b>Tap the Share button</b> <span class="app-share" aria-hidden="true"></span> <span>at the bottom of the screen (top right on iPad).</span></li>
            <li><b>Scroll down and tap "Add to Home Screen"</b>, then <b>Add</b>.</li>
          </ol>
          <p class="app-note">The Big Head GM icon shows up next to your other apps.</p>
        </div>
        <div class="app-steps" id="app-android">
          <h2>On Android</h2>
          <ol>
            <li><b>Tap "Install the app"</b> above. <span>That's it.</span></li>
            <li><span>No button? In Chrome, tap the</span> <b>⋮ menu</b> <span>then</span> <b>"Install app"</b> <span>or</span> <b>"Add to Home screen"</b>.</li>
          </ol>
          <p class="app-note">On a computer: Chrome or Edge shows an install icon at the right of the address bar.</p>
        </div>
      </div>

      <h2 class="app-h2">What's inside</h2>
      <div class="app-feats">{tiles}</div>
      <p class="app-tip"><b>Tip:</b> long-press the app icon to jump straight to Fantasle, Prospectle, the trade analyzer or your lineup.</p>
    </section>"""
    return page("app.html", "Get the Big Head GM App (Free, No App Store) · Big Head GM",
                "Install Big Head GM on your phone's home screen: Fantasle, Prospectle, the trade analyzer and free fantasy start/sit. Free, no sign-up.",
                body, crumbs=[("Get the app", "app.html")])


# ---------- privacy + support (needed for the App Store listing) ----------

SUPPORT_EMAIL = "bigheadgm.support@gmail.com"       # public support address; set it once it exists (the pages show it everywhere it's needed)
POLICY_DATE = "2026-12-25"


def contact_html():
    if SUPPORT_EMAIL:
        return f'<a href="mailto:{esc(SUPPORT_EMAIL)}">{esc(SUPPORT_EMAIL)}</a>'
    return "our support email (coming very soon)"


def privacy_page():
    body = f"""
    <article class="lg-page">
      <p class="eyebrow">BIG HEAD GM</p>
      <h1 class="in-title">Privacy policy</h1>
      <p class="in-sub">The short version: accounts are optional, no ads, no selling your data. Effective {nice_date(POLICY_DATE)}. This covers bigheadgm.com and the Big Head GM app for iPhone.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Visit counts.</b> We use GoatCounter to count page views. It records the page, the site that sent you, your browser and screen size, and your country. It does not use cookies, does not store your IP address, and does not follow you to other sites. We use it only to see which pages people like.</li>
        <li><b>Your email, only if you sign up for the newsletter.</b> If you type your email into a newsletter box, it goes to Kit, the company that sends our weekly email. We use it only to send that email. Every email has an unsubscribe link, and you can ask us to delete your address at any time.</li>
        <li><b>That's it.</b> Accounts are optional (see below), and we never ask for your phone number, contacts, photos or location.</li>
      </ul>

      <h2>What stays on your phone</h2>
      <p>Your Fantasle and Prospectle streaks and stats, saved mock drafts, your fantasy lineup and settings are saved on your own device (in your browser's or the app's local storage). They are never sent to us. Deleting the app, or clearing your browser's site data, erases them.</p>

      <h2>Notifications</h2>
      <p>The iPhone app can remind you when a new daily Fantasle and Prospectle is ready. The reminder is scheduled on your phone itself, so we don't collect a device ID and there's no notification server. It's off until you turn it on, and you can turn it off anytime in the app or in iPhone Settings.</p>
      <p>Game-day alerts on My Team (a Sunday lineup check and a Tuesday waiver reminder) work the same way: scheduled on your phone, no server.</p>
      <p><b>Big Head GM accounts</b> are optional. If you make one, your email and a password go to Google's Firebase Authentication to sign you in, and your GM (name, look, level, XP, coins and closet) is saved to your account in Firebase so it follows you to other devices. Only you can read it. We don't send marketing email or sell anything. Delete your account any time on <a href="my-gm.html">My GM</a>: that removes the account and the GM saved to it. Guests' GMs stay on their own device.</p>
      <p><b>Friends and online leagues</b> need an account. Friends you accept, people you send a request to, and people in your leagues can see your GM's name, look, level, XP and day streak, and your picks in the league. They never see your email. People can only add you with your friend code, and you can remove a friend or leave a league any time. Deleting your account removes your friend code, your friends list and your name from leagues.</p>
      <p><b>Messages</b> are only between two friends who both turned them on, and only for people 13 and older. We ask for your birth month and year to check, and save only whether you can use messages, not your birthday. Messages are kept on Google's Firebase so both phones can show them, and are deleted after about 30 days. They aren't end-to-end encrypted. We don't read them unless someone reports one: then a copy of that message is saved for a person to review, for up to 90 days. You can block anyone. Deleting your account deletes the messages you sent to your current friends right away, and any others when their 30 days are up. <a href="https://firebase.google.com/support/privacy" rel="noopener nofollow">Firebase privacy</a>.</p>
      <p><b>Breaking news on your players</b> (app version 1.1 and later) is also off until you turn it on. When you do, your phone gets an alert ID from Apple and Google's Firebase Cloud Messaging, and follows the players on your My Team, so an alert about a player goes only to people who have him. Firebase sees that alert ID and the player names you follow; it doesn't get your name, email or location, and we don't keep a list of who you are. Turn it off in the app or in iPhone Settings anytime. <a href="https://firebase.google.com/support/privacy" rel="noopener nofollow">Firebase privacy</a>.</p>{purchases_privacy()}

      <h2>What we never do</h2>
      <ul>
        <li>Sell or rent your information.</li>
        <li>Show ads or use ad tracking. The app does not track you across other companies' apps and websites.</li>
        <li>Knowingly collect information from children under 13. Big Head GM isn't made for kids.</li>
      </ul>

      <h2>Links and odds</h2>
      <p>We link to news stories, stats sites and sportsbook odds reports. Those sites have their own privacy policies. Big Head GM is not a sportsbook and does not take bets.</p>

      <h2>Changes and questions</h2>
      <p>If this policy changes, we'll update it here and change the date at the top. Questions, or want your newsletter email deleted? Reach us at {contact_html()}.</p>
    </article>"""
    return page("privacy.html", "Privacy Policy · Big Head GM",
                "Big Head GM privacy policy: accounts are optional, no ads, no selling data. What we count, what stays on your phone, and how to reach us.",
                body, crumbs=[("Privacy", "privacy.html")])


def store_cfg():
    with open(os.path.join(HERE, "store.json"), encoding="utf-8") as fh:
        return json.load(fh)


def store_button():
    """the "Get coins" button on My GM: only where the store is open (the app needs the version with the purchases plugin)"""
    c = store_cfg()
    ios, web = bool(c["ios_live"] and c["ios_key"]), bool(c["web_live"] and c["web_key"])
    if not (ios or web):
        return ""
    return (f'<a class="mg-get" href="coins.html" id="mg-get" hidden>+ Get</a><script>(function(){{var c=window.Capacitor,n=!!(c&&c.isNativePlatform&&c.isNativePlatform());'
            f'if(n?({str(ios).lower()}&&c.isPluginAvailable&&c.isPluginAvailable("Purchases")):{str(web).lower()})document.getElementById("mg-get").hidden=false;}})();</script>')


def coins_page():
    c = store_cfg()
    data = json.dumps({k: v for k, v in c.items() if not k.startswith("_")}, separators=(",", ":")).replace("<", "\\u003c")
    body = f"""
    <div id="cs" class="cs">
      <p class="eyebrow">COIN STORE</p>
      <h1 class="in-title">Get coins</h1>
      <p class="in-sub">You have <i class="coin" aria-hidden="true"></i><b id="cs-have">0</b>. Coins unlock looks in your closet and gear in Juke. You can always earn them free by playing.</p>
      <div id="cs-closed" class="cs-closed" hidden></div>
      <div id="cs-shop">
        <ul class="cs-packs" id="cs-packs"></ul>
        <p class="cs-note" id="cs-note" role="status"></p>
        <p class="cs-fine" id="cs-guest" hidden>You're playing as a guest, so coins you buy stay on this phone. <a href="my-gm.html#mg-account">Make a free account</a> to keep them if you change phones.</p>
        <p class="cs-fine">One-time purchase, no subscription. Coins never expire, have no cash value, and can't be traded or bet. Under 18? Ask a parent first. <a href="terms.html">Terms</a> · <a href="privacy.html">Privacy</a> · <a href="support.html">Help</a></p>
      </div>
    </div>
    <script type="application/json" id="cs-data">{data}</script>"""
    return page("coins.html", "Get Coins · Big Head GM", "Buy coins for your Big Head GM's closet.", body,
                crumbs=[("My GM", "my-gm.html"), ("Get coins", "coins.html")], nav="games/", scripts=("store.js?v=3",)).replace("</title>", '</title>\n  <meta name="robots" content="noindex">', 1)


def terms_page():
    body = f"""
    <article class="lg-page">
      <p class="eyebrow">BIG HEAD GM</p>
      <h1 class="in-title">Terms for coins</h1>
      <p class="in-sub">The short version: coins are for fun inside Big Head GM. They aren't money.</p>
      <h2>What coins are</h2>
      <p>Coins unlock looks and game extras in Big Head GM. You earn them by playing, and you can buy more. Buying coins gives you permission to use them here. It doesn't give you anything you can sell, trade, give away, bet or turn into cash. Coins you buy never expire.</p>
      <h2>Buying</h2>
      <p>Each pack is a one-time purchase, not a subscription. The price is shown before you pay. In the iPhone app, Apple takes the payment. On the website, cards are handled by Stripe through RevenueCat. We never see your full card number.</p>
      <p>If you're under 18, ask a parent or guardian before you buy.</p>
      <h2>Refunds</h2>
      <p>For purchases in the iPhone app, ask Apple at <a href="https://reportaproblem.apple.com" rel="noopener">reportaproblem.apple.com</a>. For purchases on the website, contact us at {contact_html()}. If coins you paid for never showed up, we'll add them or refund you. Nothing here takes away refund rights the law gives you. If a purchase is refunded, its coins are taken back.</p>
      <h2>Keeping your coins</h2>
      <p>Coins on an account follow you to any device you sign in on. If you play as a guest, they're saved only on that device, and we can't bring them back if the app is deleted or the browser's data is cleared.</p>
      <h2>Changes</h2>
      <p>We may add items, change what things cost in coins, or fix mistakes in the store. If someone cheats or uses a stolen card, we can remove those coins.</p>
      <p>Questions? Reach us at {contact_html()}.</p>
    </article>"""
    return page("terms.html", "Terms for Coins · Big Head GM", "How coins work in Big Head GM: buying, refunds and keeping them.", body, crumbs=[("Terms for coins", "terms.html")])


def purchases_privacy():
    """shown on the privacy page once the store is open"""
    c = store_cfg()
    if not (c["ios_live"] or c["web_live"]):
        return ""
    return """
      <p><b>Buying coins</b> is optional. RevenueCat keeps a record of what was bought and an ID for you (your account ID, or a random one if you're a guest). In the app, Apple takes the payment. On the website, Stripe takes your card and email for the payment and receipt. We don't get your full card number. <a href="https://www.revenuecat.com/privacy" rel="noopener nofollow">RevenueCat privacy</a> · <a href="https://stripe.com/privacy" rel="noopener nofollow">Stripe privacy</a>.</p>"""


def support_page():
    qa = [("How do I play Fantasle and Prospectle?",
           "Guess the mystery player (Fantasle) or 2027 draft prospect (Prospectle) in 8 tries. Green means a match, yellow means close, and arrows tell you to go higher or lower. A new daily puzzle comes out at midnight Eastern, and Unlimited mode lets you keep playing."),
          ("Where do the fantasy points come from?",
           "Fantasy points are PPR unless you pick another scoring setting. Scores and stats come from nflverse and update after games finish, usually the same night or the next morning."),
          ("Something looks wrong.",
           f"Tell us the page and what looks off at {contact_html()} and we'll fix it, usually the same day."),
          ("How do I turn daily reminders on or off?",
           "In the app, open Games and use the reminder switch, or go to iPhone Settings → Notifications → Big Head GM."),
          ("How do I delete my data?",
           "Your streaks, stats and mock drafts live only on your phone. Deleting the app erases them. If you signed up for the newsletter, use the unsubscribe link in any email, or email us and we'll delete your address."),
          ("Is Big Head GM free?",
           "Yes. Every game and tool is free, with no ads, and you don't need an account. You can buy coins for avatar looks and game extras if you want, but you also earn them free by playing.")]
    items = "".join(f"<details class=\"lg-q\"><summary>{esc(q)}</summary><p>{a}</p></details>" for q, a in qa)
    body = f"""
    <article class="lg-page">
      <p class="eyebrow">BIG HEAD GM</p>
      <h1 class="in-title">Support</h1>
      <p class="in-sub">Questions, bugs or ideas? Email {contact_html()}. A real person reads every message.</p>
      <h2>Common questions</h2>
      {items}
      <p class="pg-text">See also our <a href="privacy.html">privacy policy</a>.</p>
    </article>"""
    return page("support.html", "Support · Big Head GM",
                "Get help with Big Head GM: Fantasle, Prospectle, fantasy points, reminders and your data. Contact us anytime.",
                body, crumbs=[("Support", "support.html")])


def vote_section():
    """"Who ya got?": this week's start/sit matchups fans vote on (votes.csv; live counts in Firestore via vote.js).
    Hidden until firebase_web.json (the public web config of the Big Head GM Firebase project) exists."""
    cfg_path = os.path.join(HERE, "firebase_web.json")
    rows = []
    if os.path.exists(os.path.join(HERE, "votes.csv")):
        with open(os.path.join(HERE, "votes.csv"), newline="", encoding="utf-8") as fh:
            rows = list(csv.DictReader(fh))
    if not rows or not os.path.exists(cfg_path):
        return "<!-- home-vote:start (written by build_pages.py) --><!-- home-vote:end -->"
    with open(cfg_path, encoding="utf-8") as fh:
        cfg = json.load(fh)
    wk = max(int(r["week"]) for r in rows)
    data = {"week": wk, "firebase": {"projectId": cfg["projectId"], "apiKey": cfg["apiKey"]},
            "matchups": [{k: r[k] for k in ("id", "pos", "a", "b", "pick", "why")} for r in rows if int(r["week"]) == wk]}
    blob = json.dumps(data, separators=(",", ":")).replace("</", "<\\/")
    return f"""<!-- home-vote:start (written by build_pages.py) -->
    <section class="vt wrap" id="vote" aria-labelledby="vt-h" hidden>
      <div class="vt-head"><div><p class="eyebrow">WEEK {wk} · FANTASY</p><h2 class="vt-title" id="vt-h">Who ya <span>got?</span> 🤔</h2></div>
        <span class="vt-count"></span></div>
      <p class="vt-sub">Tap A or B. See what everyone else picked, and our call.</p>
      <ol class="vt-list"></ol>
      <a class="vt-more" href="fantasy-start-sit.html">Compare any players →</a>
      <script type="application/json" id="vote-data">{blob}</script>
      <script src="vote.js?v=3" defer></script>
    </section>
    <!-- home-vote:end -->"""


TEAM_COL = {'ARI': ('#97233F', '#FFFFFF'), 'ATL': ('#A71930', '#FFFFFF'), 'BAL': ('#241773', '#9E7C0C'), 'BUF': ('#00338D', '#C60C30'), 'CAR': ('#101820', '#0085CA'), 'CHI': ('#0B162A', '#C83803'), 'CIN': ('#FB4F14', '#000000'), 'CLE': ('#311D00', '#FF3C00'), 'DAL': ('#041E42', '#FFFFFF'), 'DEN': ('#FB4F14', '#002244'), 'DET': ('#0076B6', '#FFFFFF'), 'GB': ('#203731', '#FFB612'), 'HOU': ('#03202F', '#A71930'), 'IND': ('#002C5F', '#FFFFFF'), 'JAX': ('#006778', '#D7A22A'), 'KC': ('#E31837', '#FFB81C'), 'LAC': ('#0080C6', '#FFC20E'), 'LAR': ('#003594', '#FFD100'), 'LV': ('#000000', '#A5ACAF'), 'MIA': ('#008E97', '#FC4C02'), 'MIN': ('#4F2683', '#FFC62F'), 'NE': ('#002244', '#C60C30'), 'NO': ('#101820', '#D3BC8D'), 'NYG': ('#0B2265', '#A71930'), 'NYJ': ('#125740', '#FFFFFF'), 'PHI': ('#004C54', '#A5ACAF'), 'PIT': ('#101820', '#FFB612'), 'SF': ('#AA0000', '#B3995D'), 'SEA': ('#002244', '#69BE28'), 'TB': ('#D50A0A', '#FFFFFF'), 'TEN': ('#0C2340', '#4B92DB'), 'WAS': ('#5A1414', '#FFB612')}  # team colors (main, trim), same as the games


def home_feature():
    """the homepage (design A, a live command center): order + news strip, the mock up front with today's games,
    the career games, fantasy / big board / tools, and every team"""
    with open(os.path.join(DOCS, "data", "sims.json"), encoding="utf-8") as fh:
        sims = json.load(fh)
    with open(os.path.join(DOCS, "data", "players.json"), encoding="utf-8") as fh:
        board = json.load(fh)
    try:
        with open(os.path.join(HERE, "news_log.json"), encoding="utf-8") as fh:
            news = [re.sub(r"<[^>]+>", "", n["headline"]) for n in json.load(fh)][-2:][::-1]
    except (OSError, ValueError, KeyError):
        news = []
    ab = lambda team: next((a for a, n in FF_TEAM.items() if team.endswith(" " + n)), team[:3].upper())
    pct = {(sl["pick"], t[0]): t[2] for sl in sims["slots"] for t in sl["top"]}
    first_team = MOCK_LIST[0][0]["team"]
    nick = first_team.split()[-1]
    by = {p["name"]: p for p in board}
    nexts = {sl["pick"]: [t for t in sl["top"]] for sl in sims["slots"]}
    def num(v): return "–" if v in (None, "", 0) else (f"{v:,}" if isinstance(v, int) else str(v))
    def line25(st):
        if not st: return "–"
        bits = []
        if st.get("pass_yds"): bits.append(f'{st["pass_yds"]:,} pass yds, {st.get("pass_td", 0)} TD')
        if st.get("rush_yds", 0) >= 100: bits.append(f'{st["rush_yds"]:,} rush yds, {st.get("rush_td", 0)} TD')
        if st.get("rec_yds", 0) >= 100: bits.append(f'{st.get("rec", 0)} rec, {st["rec_yds"]:,} yds, {st.get("rec_td", 0)} TD')
        if st.get("tackles"): bits.append(f'{st["tackles"]} tkl, {st.get("tfl", 0)} TFL, {st.get("sacks", 0)} sacks')
        if st.get("def_int"): bits.append(f'{st["def_int"]} INT')
        return "; ".join(bits) or "–"
    rows = ""
    trades_done = []
    last_rd = 0
    for sl, pl in MOCK_LIST:
        if sl["round"] != last_rd:
            last_rd = sl["round"]
            rows += f'<tr class="mt-rd" data-r="{last_rd}"><td colspan="26"><span>Round {last_rd}</span></td></tr>'

        P = by.get(pl["name"], {})
        st = P.get("stats") or {}
        pc = pct.get((sl["pick"], pl["name"]))
        alt = next((t for t in nexts.get(sl["pick"], []) if t[0] != pl["name"]), None)
        ex = P.get("expert") or {}
        nm = esc(pl["name"])
        name_html = f'<a href="players/{slug(pl["name"])}.html">{nm}</a>' if P else nm
        cells = [
            f'<td class="mt-n">{sl["pick"]}</td>',
            f'<td class="mt-tm"><a href="teams/{slug(sl["team"])}.html" style="background:{TEAM_COL.get(ab(sl["team"]), ("#1F2A37", "#2A3644"))[0]};box-shadow:inset 0 0 0 3px {TEAM_COL.get(ab(sl["team"]), ("#1F2A37", "#2A3644"))[1]}">{esc(ab(sl["team"]))}</a></td>',
            f'<td class="mt-pl{" mt-tp" if (sl.get("trade") or sl.get("sent")) else ""}">{name_html}<small>'
            + (f'<b class="mt-tto">⇄ Traded to {esc(ab(sl["team"]))}</b> · ' if (sl.get("trade") or sl.get("sent")) else "")
            + f'{esc(pl["position"])} · {esc(pl["college"])}</small></td>',
            f'<td>{P.get("rank", "–")}</td>',
            f'<td class="mt-hot">{f"{pc:.0f}%" if pc else "–"}</td>',
            f'<td class="mt-alt">{esc(alt[0]) + f" <small>{alt[2]:.0f}%</small>" if alt else "–"}</td>',
            f'<td>{ex.get("avg", "–")}{f" <small>({ex.get(chr(110))})</small>" if ex.get("n") else ""}</td>',
            f'<td>{esc(P.get("height", "–") or "–")}</td>',
            f'<td>{esc(str(P.get("weight") or "–"))}</td>',
            f'<td>{P.get("age", "–")}</td>',
            f'<td>{esc(P.get("year", "–") or "–")}</td>',
            f'<td>{num(st.get("games"))}</td>',
            f'<td>{(str(st.get("pass_cmp", 0)) + "/" + str(st.get("pass_att"))) if st.get("pass_att") else "–"}</td>',
            f'<td>{num(st.get("pass_yds"))}</td>',
            f'<td>{(str(st.get("pass_td", 0)) + "-" + str(st.get("pass_int", 0))) if st.get("pass_att") else "–"}</td>',
            f'<td>{num(st.get("rush_yds"))}</td>',
            f'<td>{num(st.get("rush_td"))}</td>',
            f'<td>{num(st.get("rec"))}</td>',
            f'<td>{num(st.get("rec_yds"))}</td>',
            f'<td>{num(st.get("rec_td"))}</td>',
            f'<td>{num(st.get("tackles"))}</td>',
            f'<td>{num(st.get("tfl"))}</td>',
            f'<td>{num(st.get("sacks"))}</td>',
            f'<td>{num(st.get("def_int"))}</td>',
            f'<td>{num(st.get("pass_breakups"))}</td>',
            f'<td class="mt-25">{esc(line25(P.get("stats_prev")))}</td>',
        ]
        tr = sl.get("trade")
        rows += f'<tr data-r="{sl["round"]}"' + (' class="mt-traded"' if tr else "") + '>' + "".join(cells) + "</tr>"
        if tr:
            trades_done.append((sl, pl, tr))
    cols = ["#", "Team", "Player", "Board", "% of sims", "Next most likely", "Expert avg", "Ht", "Wt", "Age", "Class",
             "2026 G", "Cmp/Att", "Pass yds", "TD-INT", "Rush yds", "Rush TD", "Rec", "Rec yds", "Rec TD",
             "Tackles", "TFL", "Sacks", "INT", "PBU", "2025 season"]
    tabs = '<div class="mt-tabs" role="tablist"><button class="on" data-rd="0">All 7 rounds</button>' + "".join(f'<button data-rd="{r}">Round {r}</button>' for r in range(1, 8)) + '</div>'
    js = ("<script>(function(){var t=document.querySelector('.mt-tabs'),w=document.querySelector('.mt-wrap');if(!t||!w)return;"
          "t.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var r=b.dataset.rd;"
          "t.querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b)});"
          "w.querySelectorAll('tbody tr').forEach(function(tr){tr.hidden=r!=='0'&&tr.dataset.r!==r});w.scrollTop=0;});})();</script>")
    tsum = "".join(f'<li><span class="mt-ts-dot" style="background:{TEAM_COL.get(ab(tr["to"]), ("#1F2A37", "#2A3644"))[0]};box-shadow:inset 0 0 0 2px {TEAM_COL.get(ab(tr["to"]), ("#1F2A37", "#2A3644"))[1]}">{esc(ab(tr["to"]))}</span>'
                   f'<span><b>{esc(tr["to"].split()[-1])} move up to #{sl["pick"]}</b><small>Get it from {esc(ab(tr["from"]))} for {", ".join("#" + str(g) for g in tr["gave"])} · take {esc(pl["name"])}</small></span></li>'
                   for sl, pl, tr in trades_done)
    trade_box = f'<div class="mt-trades"><p class="mt-trades-h">Trades in our mock</p><ul>{tsum}</ul></div>' if tsum else ""
    picks = (tabs + '<div class="mt-wrap" tabindex="0" aria-label="7-round mock draft table, scroll for more"><table class="mt">'
             '<thead><tr>' + "".join(f'<th class="mt-h{i}">{h}</th>' for i, h in enumerate(cols)) + '</tr></thead>'
             '<tbody>' + rows + '</tbody></table></div>' + trade_box + js)
    order = "".join(f"<span>{sl['pick']} {esc(ab(sl['team']))}</span>" for sl, _ in MOCK_LIST[:10])
    heads = "".join(f'<a href="news.html">{esc(h)}</a>' for h in news)
    top5 = "".join(f'<li><span>{p["rank"]}</span><a href="players/{slug(p["name"])}.html">{esc(p["name"])}</a><small>{esc(p["position"])} · {esc(p["college"])}</small></li>' for p in board[:5])
    teams = "".join(f'<a href="teams/{slug(t)}.html" aria-label="{esc(t)} mock draft">{esc(ab(t))}</a>' for t in sorted({sl["team"] for sl in sims["slots"]}, key=lambda t: ab(t)))
    try:
        wk = fantasy.waiver_wire()["week"]
    except Exception:
        wk = ""
    daily = [("P", "Prospectle", "Guess the 2027 prospect", "games/prospectle.html", "bhg-pl-daily"),
             ("F", "Fantasle", "Guess the fantasy player", "games/fantasle.html", "bhg-fl-daily"),
             ("G", "GOATle", "Guess the NFL legend", "games/goatle.html", "bhg-gt-daily"),
             ("17", "17-0", "Draft a lineup, go unbeaten", "games/17-0.html", "bhg-17-daily")]
    dl = "".join(f'<a class="ha-day" href="{u}" data-key="{k}"><span class="ha-day-k">{t}</span><span class="ha-who"><b>{n}</b><small>{d}</small></span><span class="ha-day-st">Play</span></a>' for t, n, d, u, k in daily)
    return f"""<!-- home-feature:start (written by build_pages.py) -->
    {home_switch("draft")}
    <div class="ha-strip"><div class="wrap"><b>2027 ORDER</b>{order}{'<b>NEWS</b>' + heads if heads else ''}</div></div>
    <section class="ha">
      <div class="wrap">
        <div class="ha-card ha-mock">
          <div class="ha-mock-head">
            <div><p class="ha-eye">2027 MOCK DRAFT · ALL 7 ROUNDS · FROM 1,000 SIMULATIONS</p>
            <h1 class="ha-h1">The {esc(nick)} are on the clock.</h1></div>
            <button class="ha-go" data-start>Make your picks</button>
          </div>
          {picks}
          <p class="mt-hint">Scroll down for all 257 picks, or pick a round, and scroll sideways for each player's stats. 2026 stats are this college season so far.</p>
          <a class="ha-more" href="teams/">All 32 team mocks →</a>
        </div>
        {draft_tools("ha-phone")}
        <div class="ha-card ha-today ha-wide">
          <div class="ha-row"><h2 class="ha-h2">Today</h2><span class="ha-note" id="ha-played"></span></div>
          <div class="ha-days">{dl}</div>
        </div>
        <div class="ha-row ha-wide"><h2 class="ha-h2">Play a career</h2><a class="ha-link" href="games/">All games</a></div>
        <div class="ha-modes ha-wide">
          <a class="ha-mode" href="games/story.html"><span class="ha-art"><img src="games/story/ch1/04.webp?v=1" alt="" loading="lazy"></span><span class="ha-tag">NEW</span><b>Story Mode</b><small>Tyrese and Thomas, from Pohama High to the NFL.</small></a>
          <a class="ha-mode" href="games/franchise.html"><span class="ha-art ha-gms"><img src="gms/kc-happy.webp" alt="" loading="lazy"><img src="gms/chi-neutral.webp" alt="" loading="lazy"><img src="gms/phi-angry.webp" alt="" loading="lazy"></span><span class="ha-tag">GM</span><b>Franchise</b><small>Draft any NFL player, play the season and playoffs.</small></a>
          <a class="ha-mode" href="games/career.html"><span class="ha-art ha-gms"><img src="gms/dal-happy.webp" alt="" loading="lazy"><img src="gms/det-happy.webp" alt="" loading="lazy"><img src="gms/gb-shocked.webp" alt="" loading="lazy"></span><span class="ha-tag">PLAYER</span><b>Career</b><small>College or straight to the pros. Chase the Hall.</small></a>
          <a class="ha-mode" href="games/process.html"><span class="ha-art"><img src="games/process-cover.webp?v=3" alt="" loading="lazy"></span><span class="ha-tag">COACH</span><b>The Process</b><small>Take over a college program and build a dynasty.</small></a>
        </div>
        <div class="ha-three ha-wide">
          <div class="ha-card"><h2 class="ha-h2">Fantasy{f' · Week {wk}' if wk else ''}</h2>
            <div class="ha-tiles"><a href="fantasy-start-sit.html"><b>Start / sit</b><small>Pick between two</small></a><a href="fantasy-waiver-wire.html"><b>Waiver wire</b><small>Best pickups</small></a><a href="fantasy-ros.html"><b>Rankings</b><small>Rest of season</small></a><a href="my-team.html"><b>My Team</b><small>Your lineup</small></a><a href="fantasy-draft.html"><b>Mock draft</b><small>Fantasy, vs. bots</small></a><a href="fantasy-trade.html"><b>Trade analyzer</b><small>Who wins it</small></a></div></div>
          <div class="ha-card"><h2 class="ha-h2">Big board</h2><ol class="ha-board">{top5}</ol><a class="ha-link" href="players/">Full big board →</a></div>
          <div class="ha-card"><h2 class="ha-h2">Tools</h2>
            <a class="ha-tool" href="trade-machine.html"><b>Trade machine</b><small>Real players and picks</small></a>
            <a class="ha-tool" href="teams/"><b>Team mocks</b><small>All 32 teams</small></a>
            <a class="ha-tool" href="experts.html"><b>Expert mocks</b><small>What the analysts say</small></a></div>
        </div>
        <div class="ha-card"><div class="ha-row"><h2 class="ha-h2">Choose your team</h2><span class="ha-note">Mock, needs and picks for every team</span></div><div class="ha-teams">{teams}</div></div>
      </div>
      <script>
        (function () {{   // which daily games you've already played today
          var p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {{ timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }}).formatToParts(new Date()).map(function (x) {{ return [x.type, x.value]; }}));
          var day = Math.floor((Date.UTC(+p.year, +p.month - 1, +p.day) - Date.UTC(2026, 10, 10)) / 864e5) + 1, n = 0, all = document.querySelectorAll(".ha-day");
          all.forEach(function (a) {{
            var g = null; try {{ g = JSON.parse(localStorage.getItem(a.dataset.key)); }} catch (e) {{}}
            if (g && g.day === day && g.done) {{ n++; a.classList.add("done"); a.querySelector(".ha-day-st").textContent = g.won === false ? "Done" : "Solved"; }}
          }});
          document.getElementById("ha-played").textContent = n + " of " + all.length + " played";
        }})();
      </script>
    </section>
    <!-- home-feature:end -->"""


def home_sparks(names, weeks=6):
    """tiny SVG trend lines: each player's PPR points over the last few weeks (a gap = didn't play)"""
    rows = fantasy.read("fantasy_weekly.csv")
    if not rows:
        return {}
    last = max(int(r["week"]) for r in rows)
    wk = list(range(last - weeks + 1, last + 1))
    pts = {}
    for r in rows:
        if r["name"] in names and int(r["week"]) in wk:
            pts.setdefault(r["name"], {})[int(r["week"])] = fantasy.points(r, "ppr")
    out = {}
    for n, d in pts.items():
        vals = [d.get(w) for w in wk]
        hi = max([v for v in vals if v is not None] + [10])
        xy = [(i * 64 / (weeks - 1), 22 - (v / hi) * 18) for i, v in enumerate(vals) if v is not None]
        if len(xy) < 2:
            continue
        line = " ".join(f"{x:.1f},{y:.1f}" for x, y in xy)
        lx, ly = xy[-1]
        tip = ", ".join(f"Wk {w}: {'—' if v is None else f'{v:.1f}'}" for w, v in zip(wk, vals))
        out[n] = (f'<svg class="hf-spark" viewBox="-2 0 70 26" width="70" height="26" role="img" aria-label="PPR points, {tip}">'
                  f'<polyline pathLength="100" points="{line}"/><circle cx="{lx:.1f}" cy="{ly:.1f}" r="2.4"/></svg>')
    return out


def home_pulse():
    """home page: a live ticker and a strip of animated numbers above the mock draft"""
    cur = fantasy.scores()
    games = cur["games"] if cur else []
    done = [g for g in games if g["final"]]
    items = []
    for g in done[::-1][:8]:
        a, h = g["away"], g["home"]
        sa, sh = g["score"]
        items.append(f'<span class="tk-i"><em class="tk-k">FINAL</em>{esc(FF_TEAM.get(a, a))} <b>{sa}</b> · {esc(FF_TEAM.get(h, h))} <b>{sh}</b></span>')
    for s_, pl in MOCK_LIST[:3]:
        items.append(f'<span class="tk-i"><em class="tk-k mk">MOCK</em>#{s_["pick"]} {esc(short(s_["team"]))}: <b>{esc(pl["name"])}</b> {esc(pl["position"])}</span>')
    for r in news_items()[:5]:
        t = r["text"] if len(r["text"]) <= 96 else r["text"][:93].rsplit(" ", 1)[0] + "…"
        items.append(f'<span class="tk-i"><em class="tk-k {esc(r["kind"])}">{esc(NEWS_TAG.get(r["kind"], "News").upper())}</em>{esc(t)}</span>')
    lead = fantasy.leaders()
    if lead:
        top = max((r for r in lead if r["g"] >= 4), key=lambda r: r["s"]["ppr"] / r["g"])
        items.append(f'<span class="tk-i"><em class="tk-k ff">PPG LEADER</em>{esc(top["n"])} <b>{top["s"]["ppr"] / top["g"]:.1f}</b></span>')
    strip = "".join(items)
    mocks = len({(r["analyst"], r["date"]) for r in read_csv("expert_mocks.csv")})
    nums = [(sims["sims"], "simulated drafts"), (mocks, "expert mocks tracked"), (len(players), "prospects on the board"),
            (len(lead), "fantasy players tracked")]
    if games:
        nums.insert(3, (len(done), f"of {len(games)} Week {cur['week']} games final"))
    cells = "".join(f'<li><b data-count="{v}">{v:,}</b><span>{esc(t)}</span></li>' for v, t in nums)
    return f"""<div class="hd-pulse">
          <div class="tk" aria-label="Latest scores, picks and news"><span class="tk-live"><i class="tc-dot" aria-hidden="true"></i>LIVE</span>
            <div class="tk-view"><div class="tk-run">{strip}<span aria-hidden="true" class="tk-dup">{strip}</span></div></div></div>
          <ul class="hd-nums">{cells}</ul>
        </div>"""


def home_blocks():
    lead = fantasy.leaders()
    MIN_GP = 4
    ppg = lambda r: r["s"]["ppr"] / r["g"]
    keep = []
    for pos in FF_POS_NAME:          # the top 30 at each position by PPR points per game
        keep += sorted([r for r in lead if r["p"] == pos and r["g"] >= MIN_GP], key=lambda r: -ppg(r))[:30]
    keep.sort(key=lambda r: -ppg(r))
    prank = {}
    for pos in FF_POS_NAME:
        for i, r in enumerate(sorted([x for x in lead if x["p"] == pos], key=lambda x: -x["s"]["ppr"]), 1):
            prank[r["n"]] = i
    full = {FF_TEAM[a]: next(t for t in team_names if t.endswith(FF_TEAM[a])) for a in FF_TEAM}
    spark = home_sparks({r["n"] for r in keep})
    rows = "".join(
        f'<li data-pos="{r["p"]}" data-team="{esc(full.get(FF_TEAM.get(r["t"], ""), r["t"]))}" data-posrank="{prank[r["n"]]}" '
        f'data-ppg="{ppg(r):.1f}" data-pts="{r["s"]["ppr"]:.1f}" data-gp="{r["g"]}" data-half="{r["s"]["half"]:.1f}" '
        f'data-std="{r["s"]["std"]:.1f}" data-line="{esc(r["line"])}"><span class="hf-rk">{i}</span><span class="hf-name"><a class="hf-link" href="fantasy/{slug(r["n"])}.html">{esc(r["n"])}</a>'
        f'<span><em class="hf-prk">{r["p"]}{prank[r["n"]]}</em> {esc(FF_TEAM.get(r["t"], r["t"]))} · {r["s"]["ppr"]:.1f} pts · {r["g"]} GP</span></span>'
        f'{spark.get(r["n"], "")}<span class="hf-ppg"><b>{ppg(r):.1f}</b><span>PPG</span></span></li>'
        for i, r in enumerate(keep, 1))
    chips = "".join(f'<button class="filter{" active" if p_ == "All" else ""}" data-pos="{p_}" aria-pressed="{"true" if p_ == "All" else "false"}">{p_}</button>'
                    for p_ in ("All", "QB", "RB", "WR", "TE"))
    block = f"""<!-- home-daily:start (written by build_pages.py) -->
    <section class="home-daily">
      <div class="wrap">
        <div class="gd-home">{lineup_card()}{gd_tools()}
        </div>
        {home_pulse()}
        <div class="hd-blk hd-news">{home_news()}
        {home_scores()}</div>

        <div class="hd-blk hd-games">
        <div class="home-h2-row">
          <h2 class="home-h2">More free games</h2>
          <a class="section-note nw-all" href="games/">All games →</a>
        </div>
        <div class="hd-grid">
          <a class="hd-card" href="games/17-0.html">
            <span class="hd-tiles hd-p17" aria-hidden="true">🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩</span>
            <b>17-0</b>
            <span>Draft a PPR lineup from random teams. Can it go undefeated?</span>
            <span class="pg-go">Play today's →</span>
          </a>
          <a class="hd-card" href="games/blitz.html">
            <b>Draft Day Blitz</b>
            <span>A daily swipe-to-draft challenge against the clock.</span>
            <span class="pg-go">Play →</span>
          </a>
          <a class="hd-card" href="games/franchise.html">
            <b>Franchise</b>
            <span>Draft any NFL player, then play the season.</span>
            <span class="pg-go">Play →</span>
          </a>
          <a class="hd-card" href="games/career.html">
            <b>Career</b>
            <span>Start in college or the pros and play a whole career.</span>
            <span class="pg-go">Play →</span>
          </a>
          <a class="hd-card" href="games/process.html">
            <b>The Process <em class="fx-new">NEW</em></b>
            <span>A college football dynasty. Don't get fired.</span>
            <span class="pg-go">Play →</span>
          </a>
          <a class="hd-card" href="games/juke.html">
            <b>Juke</b>
            <span>An endless runner through 32 big-headed GMs.</span>
            <span class="pg-go">Play →</span>
          </a>
        </div>
        </div>

        <div class="hd-blk hd-startem">{home_startem()}</div>

        <div class="hd-blk hd-mock">
        <div class="home-h2-row hf-head">
          <h2 class="home-h2">2027 mock draft</h2>
          <span class="section-note"><span class="tc-lbl">SIM ENGINE</span>All 7 rounds · from {SIMS} simulations</span>
        </div>
        <div class="hf-card hf-wide">
          <a class="hd-cta" href="?start=1">
            <span class="hd-cta-gms" aria-hidden="true"><img src="gms/nyj-happy.webp" alt="" width="54" height="65"><img src="gms/ten-neutral.webp" alt="" width="54" height="65"><img src="gms/lac-happy.webp" alt="" width="54" height="65"></span>
            <span class="hd-cta-text"><b>Think you can do better?</b><span>Run your own mock against 31 big-headed GMs. Trade up or down, then get your grade.</span></span>
            <span class="hd-cta-go">Start mock draft</span>
          </a>
          <a class="hd-cta hd-cta-ct" href="contest.html">
            <span class="hd-cta-lock" aria-hidden="true">🔒</span>
            <span class="hd-cta-text"><b>Lock your mock</b><span>Free contest: lock in your first round, update it weekly, get scored live on draft night.</span></span>
            <span class="hd-cta-go">Enter</span>
          </a>
          <div class="in-chips hf-chips" id="hm-rounds" aria-label="Round">{"".join(f'<button class="filter{" active" if r_ == 1 else ""}" data-round="{r_}" aria-pressed="{"true" if r_ == 1 else "false"}" aria-label="Round {r_}">R{r_}</button>' for r_ in range(1, 8))}</div>
          <label class="hm-team-pick"><span class="hm-team-label">Or pick a team to see its full 7-round mock</span>
            <select id="hm-team"><option value="">🏈 Choose a team</option>{"".join(f'<option value="{esc(t)}">{esc(t)}</option>' for t in team_names)}</select></label>
          <div class="hm-head" aria-hidden="true"><span>Pick</span><span>Player</span><span>Sims · board · exp</span></div>
          <ol class="hf-list hf-scroll hm-list" id="hm-list">{home_mock()}</ol>
          <p class="hf-foot">At each pick: the player that team takes most often in our simulations who's still on the board.</p>
          <a class="pg-go" href="?start=1">Think you can do better? Run your own mock →</a>
        </div>
        </div>
        <script>
          (function () {{
            var list = document.getElementById("hm-list"), chips = document.querySelectorAll("#hm-rounds .filter"),
                pick = document.getElementById("hm-team");
            function show(test) {{
              Array.prototype.forEach.call(list.children, function (li) {{ li.hidden = !test(li); }});
              list.scrollTop = 0;
            }}
            chips.forEach(function (c) {{
              c.addEventListener("click", function () {{
                var r = c.getAttribute("data-round");
                chips.forEach(function (x) {{ x.classList.toggle("active", x === c); x.setAttribute("aria-pressed", x === c ? "true" : "false"); }});
                pick.value = "";
                list.classList.remove("by-team");
                show(function (li) {{ return li.getAttribute("data-round") === r; }});
              }});
            }});
            pick.addEventListener("change", function () {{
              var t = pick.value;
              if (!t) {{ chips[0].click(); return; }}
              chips.forEach(function (x) {{ x.classList.remove("active"); x.setAttribute("aria-pressed", "false"); }});
              list.classList.add("by-team");
              show(function (li) {{ return li.getAttribute("data-team") === t; }});
            }});
          }})();
        </script>

        <div class="hd-blk hd-leaders">
        <div class="home-h2-row hf-head">
          <h2 class="home-h2">Fantasy leaders</h2>
          <span class="section-note"><span class="tc-lbl">LAST 6 WEEKS</span>PPR · {esc(fantasy.STATS_AS_OF.replace(" of the 2026 season", ""))}</span>
        </div>
        <div class="hf-card hf-wide">
          <div class="in-chips hf-chips" id="hf-pos" aria-label="Position">{chips}</div>
          <ol class="hf-list hf-scroll" id="hf-list">{rows}</ol>
          <p class="hf-foot">Ranked by PPR points per game (PPG), {MIN_GP}+ games played. Scroll for more.</p>
          <a class="pg-go" href="fantasy.html">All {len(lead)} players, every scoring format →</a>
        </div>
        </div>
        <dialog class="pop" id="pop" aria-label="Player">
          <button class="pop-close" id="pop-close" aria-label="Close">✕</button>
          <div id="pop-body"></div>
        </dialog>
        <script src="home-pop.js?v=1" defer></script>
        <script>
          (function () {{
            var root = document.querySelector(".home-daily"); if (!root) return;
            var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
            function count(el) {{
              var end = +el.getAttribute("data-count"), t0 = null, fmt = function (v) {{ return Math.round(v).toLocaleString(); }};
              if (still || !end) {{ el.textContent = fmt(end); return; }}
              function step(t) {{ t0 = t0 || t; var k = Math.min(1, (t - t0) / 1100); el.textContent = fmt(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }}
              el.textContent = "0"; requestAnimationFrame(step);
            }}
            var els = root.querySelectorAll(".hd-pulse, .hf-card, .hd-news, .se-home, .sc-game");
            if (!("IntersectionObserver" in window)) {{ els.forEach(function (e) {{ e.classList.add("tc-in"); }}); return; }}
            var io = new IntersectionObserver(function (es) {{
              es.forEach(function (e) {{
                if (!e.isIntersecting) return;
                e.target.classList.add("tc-in"); io.unobserve(e.target);
                e.target.querySelectorAll("[data-count]").forEach(count);
              }});
            }}, {{ threshold: 0.15 }});
            els.forEach(function (e) {{ e.classList.add("tc-wait"); io.observe(e); }});
          }})();
        </script>
        <script>
          (function () {{
            var list = document.getElementById("hf-list"), chips = document.querySelectorAll("#hf-pos .filter");
            chips.forEach(function (c) {{
              c.addEventListener("click", function () {{
                var pos = c.getAttribute("data-pos"), n = 0;
                chips.forEach(function (x) {{ x.classList.toggle("active", x === c); x.setAttribute("aria-pressed", x === c ? "true" : "false"); }});
                Array.prototype.forEach.call(list.children, function (li) {{
                  var on = pos === "All" || li.getAttribute("data-pos") === pos;
                  li.hidden = !on;
                  if (on) li.querySelector(".hf-rk").textContent = ++n;
                }});
                list.scrollTop = 0;
              }});
            }});
          }})();
        </script>
      </div>
    </section>
    <!-- home-daily:end -->"""
    path = os.path.join(DOCS, "index.html")
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    block = "<!-- home-daily:start (written by build_pages.py) --><!-- home-daily:end -->"   # design B: kept simple
    text = re.sub(r"<!-- home-daily:start.*?<!-- home-daily:end -->", lambda m: block, text, flags=re.S)
    feat = home_feature()
    if "<!-- home-feature:start" in text:
        text = re.sub(r"<!-- home-feature:start.*?<!-- home-feature:end -->", lambda m: feat, text, flags=re.S)
    else:
        text = text.replace('    <section class="hero">', "    " + feat + '\n\n    <section class="hero">', 1)
    vote = "<!-- home-vote:start (written by build_pages.py) --><!-- home-vote:end -->"   # design B: no vote block on the homepage
    if "<!-- home-vote:start" in text:
        text = re.sub(r"<!-- home-vote:start.*?<!-- home-vote:end -->", lambda m: vote, text, flags=re.S)
    else:
        text = text.replace("<!-- home-feature:end -->", "<!-- home-feature:end -->\n\n    " + vote, 1)
    tabs = f"<!-- tabs:start -->{gd_tabs('', 'index.html')}<!-- tabs:end -->"
    if "<!-- tabs:start -->" in text:
        text = re.sub(r"<!-- tabs:start -->.*?<!-- tabs:end -->", lambda m: tabs, text, flags=re.S)
    else:
        text = text.replace('  <script src="gm.js', "  " + tabs + '\n  <script src="gm.js', 1)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


# ---------- 17-0 (draft a PPR lineup from random teams, play a 17-week season) ----------

def perfect_page():
    lead = fantasy.leaders()
    full = {FF_TEAM[a]: next(t for t in team_names if t.endswith(FF_TEAM[a])) for a in FF_TEAM}
    tg = {}
    for r in lead:
        tg[r["t"]] = max(tg.get(r["t"], 0), r["g"])
    ppg = lambda r: r["s"]["ppr"] / r["g"]
    by = {pos: sorted([r for r in lead if r["p"] == pos and r["g"] >= 4], key=lambda r: -ppg(r)) for pos in FF_POS_NAME}
    nth = lambda pos, n: ppg(by[pos][n - 1])
    # a typical opponent: about a 12-team league's median starters, a bit easier so 17-0 stays possible
    opp = 0.95 * (nth("QB", 12) + nth("RB", 12) + nth("RB", 24) + nth("WR", 12) + nth("WR", 24) + nth("TE", 12) + nth("WR", 30))
    rows = [[r["n"], slug(r["n"]), r["t"], full.get(FF_TEAM.get(r["t"], ""), r["t"]), r["p"], round(ppg(r), 2), r["g"], tg[r["t"]]]
            for r in lead]
    data = json.dumps({"opp": round(opp, 1), "players": rows}, separators=(",", ":")).replace("</", "<\\/")
    body = f"""
    <div class="gm-shell p17-shell" id="perfect">
      <div class="gm-top">
        <div><p class="eyebrow" id="p17-eyebrow">BIG HEAD GM GAMES</p><h1 class="gm-title">17-0</h1></div>
        <a class="gm-exit" href="./">All games</a>
      </div>

      <section class="gm-panel" id="p17-intro">
        <p class="pg-text">Build a PPR fantasy lineup one random NFL team at a time, then see if it can go <b>17-0</b>.</p>
        <div class="p17-era" id="p17-era" role="tablist" aria-label="Which players">
          <button class="on" data-era="now" role="tab" aria-selected="true"><b>2026 season</b><span>This year's teams</span></button>
          <button data-era="all" role="tab" aria-selected="false"><b>All-time <em class="fx-new">NEW</em></b><span>Any team, 1999 to 2025</span></button>
        </div>
        <p class="in-note p17-era-note" id="p17-era-note" hidden>Each round spins a team and a year, like the 2007 Patriots or the 2013 Broncos. Every player's real PPR points per game from that season.</p>
        <ul class="gm-rules">
          <li>Each round spins a team. Take <b>one player</b> from it for an open spot: QB, RB, RB, WR, WR, TE and FLEX (RB, WR or TE).</li>
          <li>Each player shows his <b>PPR points per game</b> and games played. Pick smart: a big average from a guy who keeps missing games can cost you. You get <b>one re-spin</b>.</li>
          <li>Your season uses each player's real PPR points per game from that season, with good and bad weeks. Players who missed games that year can miss games for you too.</li>
        </ul>
        <button class="start gm-wide" id="p17-daily">Play today's draft</button>
        <button class="secondary gm-wide" id="p17-free">Free play</button>
        <button class="secondary gm-wide" id="p17-board-open" hidden>Leaderboards</button>
        <p class="in-note" id="p17-intro-best">Today's draft: same teams for everyone, new teams at midnight Eastern.</p>
      </section>

      <section class="gm-panel" id="p17-draft" hidden>
        <p class="in-note p17-round" id="p17-round">Round 1 of 7</p>
        <div class="p17-team" id="p17-team"><span class="p17-gm" id="p17-gm"></span><b id="p17-team-name">…</b></div>
        <ul class="p17-list" id="p17-list"></ul>
        <button class="secondary gm-wide" id="p17-respin" hidden>Re-spin</button>
        <h2 class="home-h2 p17-h2">Your lineup</h2>
        <ol class="p17-lineup" id="p17-lineup"></ol>
      </section>

      <section class="gm-panel" id="p17-season" hidden>
        <div class="p17-head"><h2 class="home-h2" id="p17-head">Draft complete!</h2><span class="p17-record" id="p17-record" hidden>0-0</span></div>
        <p class="in-note" id="p17-proj"></p>
        <button class="start gm-wide p17-kick" id="p17-play">Kick off the season ▶</button>
        <ol class="p17-lineup" id="p17-lineup-s"></ol>
        <ol class="p17-weeks" id="p17-weeks"></ol>
        <div class="pl-done p17-end" id="p17-end" hidden>
          <p class="p17-title" id="p17-title"></p>
          <p class="pl-meta" id="p17-line"></p>
          <p class="bz-squares pl-squares" id="p17-squares" aria-hidden="true"></p>
          <div class="bz-buttons">
            <button class="secondary" id="p17-share">Share</button>
            <button class="start" id="p17-again">Free play</button>
          </div>
          <p class="in-note" id="p17-note" role="status"></p>
          <form class="p17-post" id="p17-post" hidden>
            <label for="p17-name" id="p17-post-label">Put your record on today's leaderboard</label>
            <div class="p17-post-row">
              <input id="p17-name" maxlength="20" placeholder="Your name" autocomplete="nickname" autocapitalize="words">
              <button class="start" id="p17-post-btn" type="submit">Post my record</button>
            </div>
          </form>
          <p class="in-note" id="p17-post-note" role="status"></p>
          <button class="text-button p17-board-link" id="p17-board-link" type="button" hidden>See today's leaderboard →</button>
          <p class="in-note" id="p17-best"></p>
          <p class="pg-more"><a href="../fantasy.html">See every player's PPR stats →</a></p>
        </div>
      </section>
      <section class="gm-panel p17-board" id="p17-board" hidden>
        <div class="p17-head"><h2 class="home-h2">Leaderboard</h2><span class="in-note" id="p17-board-day"></span></div>
        <div class="in-chips p17-chips" id="p17-board-modes">
          <button class="filter active" data-board="daily" aria-pressed="true">Daily</button>
          <button class="filter" data-board="free" aria-pressed="false">Free play</button>
        </div>
        <div class="in-chips p17-chips p17-sort" id="p17-board-sort" aria-label="Sort by">
          <span class="in-note">Sort:</span>
          <button class="filter active" data-sort="ppg" aria-pressed="true">Team PPG</button>
          <button class="filter" data-sort="wins" aria-pressed="false">Best record</button>
        </div>
        <p class="in-note" id="p17-board-sum"></p>
        <ol class="p17-rank" id="p17-board-list"></ol>
        <h3 class="ff-grp">17-0 Hall of Fame</h3>
        <ol class="p17-rank p17-hof" id="p17-hof"></ol>
      </section>
      {signup("17-0")}
    </div>
    <script type="application/json" id="p17-data">{data}</script>"""
    write("games/17-0.html", page("games/17-0.html", "17-0: Draft a Fantasy Team and Go Undefeated · Big Head GM",
          "17-0 is a free fantasy football game. Draft a PPR lineup one random NFL team at a time, then play a 17-week season with real stats. Play with 2026 teams or any team since 1999. Can you go undefeated?",
          body, nav="games/", scripts=("games/perfect.js?v=8",), body_class="info-page game-page", og_title="17-0: can your fantasy team go undefeated?"))


# ---------- sitemap ----------

def sitemap(paths):
    day = TODAY.isoformat()
    urls = "".join(f"  <url><loc>{SITE}{p}</loc><lastmod>{day}</lastmod></url>\n" for p in paths)
    write("sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n")


# ---------- My GM (xp.js on every page) ----------
XP_V = "15"
PROCESS_V = "7"
COLLEGE_V = "43"
STORY_V = "42"


def my_gm_page():
    """docs/my-gm.html: build your own big-headed GM; it levels up with XP from everything you do on the site (my-gm.js, xp.js)"""
    body = """
    <section class="mg-top">
      <div class="mg-stage">
        <div class="mg-av" id="mg-av"></div>
        <span class="mg-lvbadge" id="mg-lvb" aria-hidden="true">1</span>
      </div>
      <div class="mg-info">
        <p class="eyebrow" id="mg-name">YOUR BIG HEAD GM</p>
        <h1 id="mg-lv">Level 1</h1>
        <div class="mg-track" aria-hidden="true"><u id="mg-bar"></u></div>
        <p class="mg-xp" id="mg-xp"></p>
        <div class="mg-stats">
          <div class="mg-stat mg-wallet"><i class="coin coin-lg" aria-hidden="true"></i><div><b id="mg-coins">0</b><span>coins</span></div>""" + store_button() + """</div>
          <div class="mg-stat mg-fire"><span class="mg-flame" aria-hidden="true">🔥</span><div><b id="mg-streak">0</b><span id="mg-best">day streak</span></div></div>
        </div>
        <div class="mg-nextcard" id="mg-next"></div>
        <div class="mg-actions"><button class="mg-random" id="mg-random">🎲 Random look</button><a class="mg-toclo" href="#mg-closet">Open the closet ↓</a></div>
      </div>
    </section>
    <section class="mg-account" id="mg-account"></section>
    <section class="mg-closet" id="mg-closet">
      <div class="mg-closet-head">
        <h2 class="mg-h2">Your closet</h2>
        <p class="mg-sub">You start with 2 of every style and every skin tone. Every game pays coins and every level pays more.</p>
        <p class="mg-legend"><span class="t-free">Free</span><span class="t-common">Common <i class="coin" aria-hidden="true"></i>250</span><span class="t-rare">Rare <i class="coin" aria-hidden="true"></i>750</span><span class="t-epic">Epic <i class="coin" aria-hidden="true"></i>2,000</span><span class="t-legendary">Legendary <i class="coin" aria-hidden="true"></i>5,000</span></p>
        <div class="in-chips mg-tabs" id="mg-tabs"></div>
      </div>
      <div class="mg-opts" id="mg-opts"></div>
    </section>
    <div class="mg-cols">
      <section><h2 class="mg-h2">How to earn coins and XP</h2><ul class="mg-how" id="mg-how"></ul></section>
      <section><h2 class="mg-h2">Recent XP</h2><ul class="mg-log" id="mg-log"></ul>
        <p class="mg-note">Guests' GMs, coins and XP are saved on this device; with an account they're saved to your account too. Every XP you earn also pays the same in coins, every level-up pays a bonus, and Juke footballs are coins too. Keep your streak alive for the backgrounds coins can't buy.</p></section>
    </div>"""
    return page("my-gm.html", "My GM: Level Up Your Big Head GM | Big Head GM",
                "Build your own big-headed GM and level it up with XP from daily games, mock drafts, the mock contest and more. Unlock new gear as you go.",
                f'<main class="wrap mg">{body}</main>', crumbs=[("My GM", "my-gm.html")], nav="my-gm.html",
                scripts=("my-gm.js?v=12",), og_title="My GM: level up your Big Head GM")


def add_xp_everywhere():
    """xp.js goes right before the GoatCounter tag on every page, so every counted event also earns XP"""
    n = 0
    for dirpath, _, files in os.walk(DOCS):
        for f in files:
            if not f.endswith(".html"):
                continue
            path = os.path.join(dirpath, f)
            with open(path, encoding="utf-8") as fh:
                old = fh.read()
            if "data-goatcounter=" not in old:
                continue
            depth = os.path.relpath(path, DOCS).count(os.sep)
            tag = f'<script src="{"../" * depth}xp.js?v={XP_V}"></script>'
            new = re.sub(r'<script src="[^"]*xp\.js[^"]*"></script>\s*', "", old)
            new = new.replace("<script data-goatcounter=", tag + "\n  <script data-goatcounter=", 1)
            if new != old:
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(new)
                n += 1
    return n


# ---------- Lock-your-mock contest ----------
CONTEST_LOCK = "2027-04-30T00:00:00Z"      # round 1 starts Thu Apr 29, 2027, 8pm ET (Washington, D.C.)


def contest_target():
    """the experts' consensus first round: everyone's average pick across the latest expert mocks
    (a mock that leaves a player out counts as pick 40). Pre-draft standings are scored against this."""
    rows = read_csv("expert_mocks.csv")
    mocks = {}
    for r in rows:
        if int(r["pick"]) <= 32:
            mocks.setdefault((r["analyst"], r["date"]), {})[r["player"]] = int(r["pick"])
    latest = {}
    for (a, d), picks in mocks.items():
        if a not in latest or d > latest[a][0]:
            latest[a] = (d, picks)
    sets = [p for _, p in latest.values()]
    from config import RETURNED
    names = {n for p in sets for n in p if n not in RETURNED}   # players who went back to school are out
    avg = {n: sum(p.get(n, 40) for p in sets) / len(sets) for n in names}
    return [n for n in sorted(names, key=lambda n: (avg[n], n))][:32]


def contest_page():
    """docs/contest.html: lock in your 2027 first-round mock, update it weekly, get scored live on draft night (contest.js)"""
    cfg_path = os.path.join(HERE, "firebase_web.json")
    cfg = {}
    if os.path.exists(cfg_path):
        with open(cfg_path, encoding="utf-8") as fh:
            c = json.load(fh)
        cfg = {"projectId": c["projectId"], "apiKey": c["apiKey"]}
    target = contest_target()
    with open(os.path.join(HERE, "contest_target.json"), "w", encoding="utf-8") as fh:   # the board workflow reads this
        json.dump({"updated": datetime.date.today().isoformat(), "picks": target}, fh, indent=1)
        fh.write("\n")
    r1 = [(s_, p) for s_, p in MOCK_LIST if s_["round"] == 1]
    pool = sorted(players, key=lambda p: p["rank"])[:160]
    data = {
        "firebase": cfg, "lock": CONTEST_LOCK,
        "order": [s_["team"] for s_ in json.load(open(os.path.join(HERE, "..", "docs", "data", "draft_order.json"), encoding="utf-8"))[:32]],
        "ours": [p["name"] for _, p in r1],
        "teams": sorted(team_names),
        "oursTeams": [s_["team"] if s_.get("trade") or s_.get("sent") else "" for s_, _ in r1],
        "target": target,
        "players": [[p["name"], p["position"], p["college"], p["rank"], p["slug"]] for p in pool],
    }
    blob = json.dumps(data, separators=(",", ":")).replace("</", "<\\/")
    body = f"""
    <section class="ct-hero">
      <p class="eyebrow">2027 NFL DRAFT · FREE CONTEST</p>
      <h1>Lock your <span>mock</span> 🔒</h1>
      <p class="ct-sub">Make your first-round mock. Lock it in. Update it once a week until the draft.
        On draft night we score every entry live, pick by pick. Top of the board is the <b>Best Mocker in America</b>.</p>
      <div class="ct-stats"><div><b id="ct-count">—</b><span>entries</span></div><div><b id="ct-clock">—</b><span>until mocks lock</span></div><div><b id="ct-rank">—</b><span>leaderboard opens</span></div></div>
    </section>
    <div class="ct-tabs" role="tablist">
      <button class="filter active" data-tab="mine" role="tab" aria-selected="true">My mock</button>
      <button class="filter" data-tab="board" role="tab" aria-selected="false">Leaderboard</button>
      <button class="filter" data-tab="how" role="tab" aria-selected="false">How it works</button>
    </div>
    <section class="ct-pane" id="ct-mine"><p class="ct-note">Loading…</p></section>
    <section class="ct-pane" id="ct-board" hidden><p class="ct-note">Loading…</p></section>
    <section class="ct-pane ct-how" id="ct-how" hidden>
      <h2>How it works</h2>
      <ol>
        <li><b>Make your mock.</b> Pick a player for all 32 first-round picks. Start from our mock, the experts' consensus, or a blank sheet.</li>
        <li><b>Lock it in.</b> Pick a name for the leaderboard (no email, no sign-up).</li>
        <li><b>Update once a week.</b> Every update gets a change log, and you see how many fans agree with each pick. Mocks lock for good when round 1 starts: Thursday, April 29, 2027, 8pm ET.</li>
        <li><b>Like other mocks.</b> Browse everyone's mocks and like the best ones.</li>
        <li><b>Draft night.</b> Every real pick is scored live against every entry.</li>
      </ol>
      <h3>Points for each of your 32 picks</h3>
      <table class="ct-pts"><tbody>
        <tr><td><b>5</b></td><td>Right player at the exact pick</td></tr>
        <tr><td><b>3</b></td><td>Right player, off by 1 or 2 picks</td></tr>
        <tr><td><b>2</b></td><td>Right player, off by 3 to 5 picks</td></tr>
        <tr><td><b>1</b></td><td>Your player still went in round 1</td></tr>
        <tr><td><b>+2</b></td><td>You called a real trade: the right team trading into that pick</td></tr>
        <tr><td><b>+1</b></td><td>Your player went to the team you had him going to, at a different pick</td></tr>
      </tbody></table>
      <p><b>Trades:</b> tap the team next to any pick to have another team trade up into it.</p>
      <p>Most points wins. Ties go to more exact picks, then to whoever locked in first.</p>
      <p><b>The leaderboard opens on draft night.</b> Until then, check out everyone's mocks in the All mocks tab and like your favorites. The most-liked mocks rise to the top.</p>
      <p>Picks are scored by pick number. The team next to each pick follows the current standings, so it will move around until the season ends.</p>
      <p>Your entry is saved to this browser (or the app). If you clear your browsing data, you lose access to it.</p>
    </section>
    <div class="ct-sheet" id="ct-sheet" hidden>
      <div class="ct-sheet-card" role="dialog" aria-modal="true" aria-labelledby="ct-sheet-h">
        <div class="ct-sheet-top"><h3 id="ct-sheet-h">Pick</h3><button class="ct-x" id="ct-sheet-x" aria-label="Close">✕</button></div>
        <input id="ct-search" type="search" placeholder="Search players" autocomplete="off">
        <div class="in-chips" id="ct-pos"></div>
        <ul class="ct-plist" id="ct-plist"></ul>
      </div>
    </div>
    <script type="application/json" id="contest-data">{blob}</script>"""
    return page("contest.html", "Lock Your Mock: 2027 NFL Mock Draft Contest | Big Head GM",
                "Lock in your 2027 first-round mock draft, update it weekly, and get scored live on draft night. Free, no sign-up. Can you be the Best Mocker in America?",
                f'<main class="wrap ct">{body}</main>', crumbs=[("Mock contest", "contest.html")], nav="contest.html",
                scripts=("contest.js?v=5",), og_title="Lock your mock: the 2027 mock draft contest")


def main():
    paths = ["", "draft.html", "players/", "teams/", "odds.html", "awards.html", "experts.html", "insights.html", "fantasy.html", "fantasy-draft.html", "fantasy-trade.html", "trade-machine.html", "fantasy-ros.html", "fantasy-start-sit.html", "fantasy-start-em-sit-em.html", "fantasy-waiver-wire.html", "my-team.html", "scores.html", "cfp.html", "bets.html", "news.html", "shop.html", "games/", "games/prospectle.html", "games/goatle.html", "games/fantasle.html", "games/17-0.html", "games/blitz.html", "games/juke.html", "games/franchise.html", "games/career.html", "games/college.html", "games/story.html", "games/process.html", "contest.html", "my-gm.html", "app.html", "privacy.html", "support.html"]
    write("players/index.html", players_index())
    for p in players:
        write(f"players/{p['slug']}.html", player_page(p))
        paths.append(f"players/{p['slug']}.html")
    write("teams/index.html", teams_index())
    for team in team_names:
        write(f"teams/{slug(team)}.html", team_page(team))
        paths.append(f"teams/{slug(team)}.html")
    write("odds.html", odds_page())
    write("awards.html", awards_page())
    write("experts.html", experts_page())
    write("contest.html", contest_page())
    write("my-gm.html", my_gm_page())
    write("fantasy.html", fantasy_page())
    write("fantasy-draft.html", fantasy_draft_page())
    write("fantasy-trade.html", fantasy_trade_page())
    write("trade-machine.html", trade_machine_page())
    try:  # the playoff bracket from its last saved data (cfp.py fetches new scores)
        import cfp
        with open(os.path.join(DOCS, "data", "cfp.json"), encoding="utf-8") as fh:
            write("cfp.html", cfp.page_html(json.load(fh)))
    except FileNotFoundError:
        pass
    write("fantasy-ros.html", fantasy_ros_page())
    write("fantasy-start-sit.html", fantasy_startsit_page())
    write("fantasy-start-em-sit-em.html", fantasy_startem_page())
    write("fantasy-waiver-wire.html", fantasy_waiver_page())
    if fantasy.scores():
        write("scores.html", scores_page())
    write("bets.html", bets_page())
    # slug -> team for every fantasy player, so phones can follow alerts for the teams on their My Team
    with open(os.path.join(DOCS, "data", "player-teams.json"), "w", encoding="utf-8") as f:
        json.dump({slug(r["n"]): r["t"] for r in fantasy.leaders()}, f, separators=(",", ":"))
    write("app.html", app_page())
    write("privacy.html", privacy_page())
    write("coins.html", coins_page())
    write("terms.html", terms_page())
    write("support.html", support_page())
    write("news.html", news_page())
    write("draft.html", draft_home_page())
    write("shop.html", shop_page())
    write("settings.html", settings_page())
    write("friends.html", friends_page())
    write("games/online.html", friends_page(online=True))
    write("my-team.html", my_team_page())
    games_pages()
    prospectle_page()
    goatle_page()
    fantasle_page()
    perfect_page()
    home_blocks()
    paths += nfl_profiles()
    sitemap(paths)
    refresh_navs()
    refresh_tabs()
    refresh_css_v()
    add_xp_everywhere()
    print(f"Built {len(players)} player pages, {len(team_names)} team pages, the odds page, the games pages and sitemap.xml ({len(paths)} pages)")


if __name__ == "__main__":
    main()
