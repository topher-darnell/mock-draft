"""
Take a prospect off the 2027 board because he is going back to school (or otherwise out of the draft).

    python3 mockdraft/remove_prospect.py "Dante Moore" "Oregon" "2026-12-14"

It adds him to RETURNED in config.py (so a board import can't put him back), removes him from
players.csv and re-ranks everyone, re-runs the 1,000 sims, export_json.py and build_pages.py, and
turns his old profile page into a short "he's going back to <school>" note. Commit and push after.
"""
import csv
import datetime
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, "..", "docs"))


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "").replace(".", "")).strip("-")


def main():
    if len(sys.argv) < 4:
        print(__doc__); sys.exit(1)
    name, school, day = sys.argv[1], sys.argv[2], sys.argv[3]
    path = os.path.join(HERE, "players.csv")
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    if not any(r["name"] == name for r in rows):
        print(f"{name} is not on the board (players.csv). Nothing to do."); sys.exit(1)
    rows = [r for r in rows if r["name"] != name]
    for i, r in enumerate(rows, 1):
        r["rank"] = str(i)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)

    cfg = os.path.join(HERE, "config.py"); s = open(cfg, encoding="utf-8").read()
    if f'"{name}"' not in s.split("RETURNED = {", 1)[1]:
        s = s.replace("RETURNED = {\n", f'RETURNED = {{\n    "{name}": "{day}: staying at {school} for 2027",\n', 1)
        open(cfg, "w", encoding="utf-8").write(s)

    for cmd in (["auto_mocks.py", "1000", "--save"], ["export_json.py"], ["build_pages.py"]):
        subprocess.run([sys.executable, cmd[0], *cmd[1:]], cwd=HERE, check=True, stdout=subprocess.DEVNULL)

    page = os.path.join(DOCS, "players", slug(name) + ".html")
    tmpl = open(os.path.join(DOCS, "players", "index.html"), encoding="utf-8").read()
    head = tmpl[:tmpl.index("<title>")]
    css = re.findall(r'<link rel="stylesheet"[^>]*>', tmpl)
    when = datetime.date.fromisoformat(day).strftime("%B %-d, %Y")
    html = head + f'''<title>{name} is returning to {school} · Big Head GM</title>
  <meta name="description" content="{name} is staying at {school}, so he is no longer on the 2027 NFL Draft big board.">
  <meta name="robots" content="noindex">
  <link rel="canonical" href="https://bigheadgm.com/players/">
  {"  ".join(css)}
</head>
<body>
  <main style="max-width:640px;margin:0 auto;padding:64px 20px;text-align:center">
    <h1 style="margin:0 0 12px">{name} is going back to {school}</h1>
    <p style="color:var(--muted,#9aa3b2);font-size:17px;line-height:1.5">He announced on {when} that he is staying at {school}, so he is off the 2027 NFL Draft big board and out of our simulations.</p>
    <p style="margin-top:28px"><a href="index.html" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#F2A93B;color:#111;font-weight:800;text-decoration:none">See the 2027 big board</a></p>
  </main>
</body>
</html>
'''
    open(page, "w", encoding="utf-8").write(html)
    print(f"Removed {name}: board now {len(rows)} players; sims, data and pages rebuilt; {os.path.relpath(page, DOCS)} is a note page.")


if __name__ == "__main__":
    main()
