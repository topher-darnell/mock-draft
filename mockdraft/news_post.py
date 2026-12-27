"""Breaking-news posts for TikTok, Instagram and YouTube Shorts, in the daily-data look.

    python3 news_post.py story.json [--publish]

story.json (written by the breaking-news scheduled task, after the story is confirmed by two independent sources):
  {
    "key": "jeremiah-smith-declares",           unique id for the story (used to never post it twice)
    "kind": "draft" | "nfl" | "injury" | "college",
    "headline": "Jeremiah Smith declares for the 2027 NFL Draft",   short; one or two words can be wrapped in <em> for orange
    "summary": "The Ohio State receiver made it official on Monday.",
    "means": ["...", "...", "..."],              up to 3 short plain-English lines on what it changes
    "player": "Jeremiah Smith",                  optional: adds a data slide from our sims or fantasy numbers
    "sources": ["ESPN", "The Athletic"]          the outlets that confirmed it (at least two)
  }

Writes x_posts/<date>-news-<key>-1..N.jpg, .mp4, -caption.txt and -x.txt (the X post); --publish copies them to docs/x/ and logs the key in
news_log.json (one line per post: date, key, headline). Never posts betting content, real photos or logos: the slides
are text and our own numbers only.
"""
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import x_daily as X  # noqa: E402

LOG = os.path.join(HERE, "news_log.json")
TAGS = {"draft": "#NFLDraft #NFL #2027NFLDraft #breakingnews", "nfl": "#NFL #NFLNews #breakingnews",
        "injury": "#fantasyfootball #NFL #injuryupdate #breakingnews", "college": "#CFB #collegefootball #NFLDraft #breakingnews"}
KIND = {"draft": "Draft news", "nfl": "NFL news", "injury": "Injury news", "college": "College football"}
NEWS_CSS = """
.news h1 { font-size: 118px; line-height: .95; margin-top: 70px; }
.news .dek { font-size: 33px; line-height: 1.35; margin-top: 18px; max-width: 1080px; }
.bk { display: inline-block; margin-bottom: 26px; padding: 12px 26px 10px; background: #FF3B30; color: #fff; font: 400 70px/1 Anton; letter-spacing: 3px; border-radius: 10px; transform: rotate(-2deg); }
.src { margin-top: 34px; font: 700 26px Mont; color: #A8998A; }
.means { list-style: none; margin-top: 40px; display: grid; gap: 22px; }
.means li { display: grid; grid-template-columns: 76px 1fr; align-items: center; gap: 16px; padding: 30px 28px; border-radius: 18px;
  background: linear-gradient(160deg, rgba(34,28,26,.95), rgba(22,18,17,.95)); border: 1px solid rgba(242,169,59,.16); font: 700 36px/1.28 Mont; color: #FFF4E2; }
.means li b { font: 400 60px/1 Anton; color: #F2A93B; text-align: center; }
.news .cards { grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 36px; }
.news .card { padding: 28px 28px; }
.news .card b { font-size: 92px; } .news .card span { font-size: 25px; }
.kick.red { color: #FF6B5B; } .kick.red i { background: #FF3B30; box-shadow: 0 0 0 6px rgba(255,59,48,.22); }
@media (max-width: 1100px) {          /* the phone-video version: centred in its panel */
  .wrap.news { justify-content: center; }
  .news h1 { font-size: 92px !important; margin-top: 0 !important; line-height: .96 !important; }
  .news .dek { font-size: 29px !important; }
  .news .src { font-size: 21px; }
  .news .means { gap: 16px; margin-top: 26px; }
  .news .means li { font-size: 28px !important; padding: 24px 20px !important; grid-template-columns: 56px 1fr; }
  .news .means li b { font-size: 50px; }
  .news .cards { gap: 14px; }
  .news .card { padding: 22px 20px !important; }
  .news .card b { font-size: 70px !important; } .news .card span { font-size: 20px !important; }
  .bk { font-size: 56px; margin-bottom: 22px; }
}
"""


def esc(s):
    return X.esc(s)


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:48]


def logged():
    try:
        with open(LOG, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return []


def page(kicker, title, dek, body, note, red=False):
    h = X.page(kicker, title, dek, body, note)
    h = h.replace("</style>", NEWS_CSS + "</style>", 1).replace('<div class="wrap">', '<div class="wrap news">', 1)
    if red:
        h = h.replace('<div class="kick">', '<div class="kick red">', 1)
    return h


def prospect(name):
    with open(os.path.join(X.DOCS, "data", "players.json"), encoding="utf-8") as f:
        for p in json.load(f):
            if p["name"].lower() == name.lower():
                return p
    return None


def fantasy_player(name):
    try:
        import fantasy
        for p in fantasy.rest_of_season()["players"]:
            if p["n"].lower() == name.lower():
                return p
    except Exception:
        return None
    return None


def talk_video(story, out):
    """the voiced version (talk/), or None"""
    try:
        from talk import engine, formats
        ds = data_slide(story["player"], 1, 1, "") if story.get("player") else None
        cards = re.findall(r'<div class="card"[^>]*><b[^>]*>(.*?)</b><span>(.*?)</span>', ds or "", re.S)
        lines, team, nk = formats.news(story, [[a, b] for a, b in cards][:4])
        print(f"VOICED: {engine.make(lines, out, team, nk):.0f} seconds")
        return out
    except Exception as e:
        print(f"WARNING-VOICE: the voiced video failed ({type(e).__name__}: {e}); made the slides video instead")
        return None


def data_slide(name, n, total, note):
    p = prospect(name)
    if p and p.get("adp") and p["adp"].get("avg") is not None:
        a, e = p["adp"], p.get("expert") or {}
        cards = [(f"#{p['rank']}", "on our big board"), (f"{a['avg']:.1f}", "average pick in 1,000 sims"),
                 (f"{a['min']}-{a['max']}", "range of picks in our sims")]
        if a.get("team"):
            cards.append((f"{a.get('teamPct', 0):.0f}%", f"of sims: {X.FF.get(a['team'], a['team'].split()[-1])}"))
        if e.get("avg"):
            cards.append((f"{e['avg']:.1f}", f"expert mock average ({e.get('n', 0)} mocks)"))
        st = p.get("stats") or {}
        line = ", ".join(f"{st[k]} {lbl}" for k, lbl in (("rec_yds", "rec yds"), ("rush_yds", "rush yds"), ("pass_yds", "pass yds"), ("rec_td", "rec TD"),
                                                          ("rush_td", "rush TD"), ("pass_td", "pass TD"), ("tackles", "tackles"), ("sacks", "sacks")) if st.get(k))
        return page(f"2027 NFL Draft · {n}/{total}", f"WHERE <em>{esc(name.split()[-1].upper())}</em> GOES",
                    f"{p['position']} · {p['college']}" + (f" · {st.get('season')}: {line}" if line else ""), X.cards(cards[:6]), note)
    f = fantasy_player(name)
    if f:
        cards = [(f"{f['ppg']['ppr']:.1f}", "PPR points a game"), (f"{f['ppg']['half']:.1f}", "half-PPR points a game"), (str(f["g"]), "games played")]
        return page(f"Fantasy · {n}/{total}", f"<em>{esc(name.split()[-1].upper())}</em> BY THE NUMBERS", f"{f['p']} · {X.FF.get(f['t'], f['t'])} · this season", X.cards(cards), note)
    return None


def build(story):
    key = slug(story.get("key") or story["headline"])
    when = f"{datetime.date.today():%b %-d, %Y}"
    srcs = [s for s in story.get("sources", []) if s][:4]
    if len(srcs) < 2:
        raise SystemExit("needs at least two sources that confirmed the story")
    note = f"Confirmed by {' and '.join(srcs[:2])}{' + more' if len(srcs) > 2 else ''} · {when}"
    means = [m for m in story.get("means", []) if m][:3]
    total = 2 + bool(means) + bool(story.get("player") and data_slide(story["player"], 1, 1, note))
    slides = []
    head = story["headline"].strip()
    title = head if "<em>" in head else esc(head)
    slides.append(page(f"Breaking · {KIND.get(story.get('kind'), 'NFL news')} · 1/{total}", f'<span class="bk">BREAKING</span><br>{title.upper()}', story.get("summary", ""),
                       f'<p class="src">Sources: {esc(", ".join(srcs))}</p>', note, red=True))
    if means:
        slides.append(page(f"What it means · 2/{total}", "WHAT IT <em>MEANS</em>", "",
                           '<ul class="means">' + "".join(f"<li><b>{i}</b><span>{esc(m)}</span></li>" for i, m in enumerate(means, 1)) + "</ul>", note))
    if story.get("player"):
        ds = data_slide(story["player"], len(slides) + 1, total, note)
        if ds:
            slides.append(ds)
    slides.append(page(f"Big Head GM · {len(slides) + 1}/{total}", "MORE AT <em>BIGHEADGM.COM</em>",
                       "1,000 simulated drafts, every expert mock, fantasy projections and the draft order, updated all week.",
                       X.cards([("1,000", "simulated drafts"), ("Free", "mock draft simulator"), ("App", "Big Head GM on the App Store")]), note))
    return key, slides


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    with open(args[0], encoding="utf-8") as f:
        story = json.load(f)
    key, slides = build(story)
    if any(e["key"] == key for e in logged()):
        raise SystemExit(f"already posted: {key}")
    os.makedirs(X.OUT, exist_ok=True)
    base = os.path.join(X.OUT, f"{datetime.date.today():%Y-%m-%d}-news-{key}")
    files = X.render(slides, base)
    vid = talk_video(story, base + ".mp4") or X.make_video(slides, base, base + ".mp4", "BREAKING NEWS", kicker="BIG HEAD GM", kcolor=(255, 107, 91))[0]
    head = re.sub(r"</?em>", "", story["headline"]).strip()
    cap = f"🚨 {head}\n\n{story.get('summary', '').strip()}\n\nFull data at bigheadgm.com\n\n{TAGS.get(story.get('kind'), TAGS['nfl'])}"
    with open(base + "-caption.txt", "w", encoding="utf-8") as f:
        f.write(cap + "\n")
    print("\n".join(files)); print("VIDEO:", vid); print("CAPTION:", cap)
    print("TITLE:", (head[:90] + " #shorts"))
    summ = story.get("summary", "").strip()                      # X: one post, up to 4 pictures, under 280 characters
    xt = f"🚨 {head}\n\n{summ}\n\nMore at bigheadgm.com"
    while X.x_len(xt) > 280 and summ:
        summ = summ.rsplit(" ", 1)[0] if " " in summ else ""
        xt = f"🚨 {head}\n\n{summ}…\n\nMore at bigheadgm.com" if summ else f"🚨 {head}\n\nMore at bigheadgm.com"
    with open(base + "-x.txt", "w", encoding="utf-8") as f:
        f.write(xt + "\n")
    print("XTEXT:", xt.replace("\n", "\\n"))
    if "--publish" in sys.argv:
        print("URLS:", " ".join(X.publish(files + [vid])))
        log = logged()
        log.append({"date": f"{datetime.date.today():%Y-%m-%d}", "key": key, "headline": head,
                    "summary": re.sub(r"<[^>]+>", "", story.get("summary", "")).strip(), "sources": story.get("sources", [])})
        with open(LOG, "w", encoding="utf-8") as f:
            json.dump(log[-200:], f, indent=1)
