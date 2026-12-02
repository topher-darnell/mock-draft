"""Lock-your-mock contest: the server side. Runs in GitHub Actions (.github/workflows/contest.yml)
with the FIREBASE_SERVICE_ACCOUNT secret. Never run it with the key pasted anywhere else.

    python3 contest_admin.py setup   adds the contest's security rules to Firestore (keeps every rule already there)
                                     and turns on anonymous sign-in (fans enter without an account)
    python3 contest_admin.py board   reads every entry, scores it, and writes the public leaderboard to board/all

Scoring, per pick: 5 = right player at the exact pick, 3 = off by 1-2 picks, 2 = off by 3-5, 1 = still went in round 1.
Before the draft, everyone is scored against the experts' consensus (contest_target.json, written by build_pages.py).
On draft night, put the real picks in draft_results_2027.csv (pick,team,player) as they happen; each push re-scores.
"""
import csv
import datetime
import json
import os
import re
import sys

import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account

HERE = os.path.dirname(os.path.abspath(__file__))
SCOPES = ["https://www.googleapis.com/auth/cloud-platform", "https://www.googleapis.com/auth/firebase"]

RULES = """  // contest:start (written by mockdraft/contest_admin.py: the Lock-your-mock contest)
    match /contest/{uid} {
      function ok() {
        let d = request.resource.data;
        return request.auth != null && request.auth.uid == uid
          && request.time < timestamp.date(2027, 4, 30)
          && d.keys().hasOnly(['name', 'picks', 'edits', 'log', 'look', 'created', 'updated'])
          && (!('look' in d) || (d.look is string && d.look.size() <= 40))
          && d.name is string && d.name.size() >= 2 && d.name.size() <= 20
          && d.picks is list && d.picks.size() == 32
          && d.edits is int && d.log is list && d.log.size() <= 40
          && d.updated == request.time;
      }
      allow get: if request.auth != null && request.auth.uid == uid;
      allow create: if ok() && request.resource.data.created == request.time && request.resource.data.edits == 0;
      allow update: if ok() && request.resource.data.created == resource.data.created
        && request.resource.data.edits == resource.data.edits + 1
        && request.time > resource.data.updated + duration.value(6, 'd');
    }
    match /board/{doc} {
      allow read: if true;
    }
    // contest:end
"""

FRESH = """rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /votes/{id} {
      allow read: if true;
      allow create, update: if request.resource.data.keys().hasOnly(['a', 'b'])
        && request.resource.data.get('a', 0) is int && request.resource.data.get('b', 0) is int
        && request.resource.data.get('a', 0) + request.resource.data.get('b', 0)
           == (resource == null ? 0 : resource.data.get('a', 0) + resource.data.get('b', 0)) + 1;
    }
  }
}
"""


def session():
    raw = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip()
    if not raw:
        print("No FIREBASE_SERVICE_ACCOUNT secret: nothing to do.")
        sys.exit(0)
    info = json.loads(raw)
    creds = service_account.Credentials.from_service_account_info(info, scopes=SCOPES)
    creds.refresh(Request())
    s = requests.Session()
    s.headers.update({"Authorization": "Bearer " + creds.token, "x-goog-user-project": info["project_id"]})
    return s, info["project_id"]


def setup():
    s, pid = session()
    ok = True
    # 1) security rules: keep what's there, add (or refresh) the contest block
    r = s.get(f"https://firebaserules.googleapis.com/v1/projects/{pid}/releases/cloud.firestore")
    if r.status_code == 404:
        src = FRESH
        print("No Firestore rules yet: starting fresh.")
    else:
        r.raise_for_status()
        rs = s.get(f"https://firebaserules.googleapis.com/v1/{r.json()['rulesetName']}")
        rs.raise_for_status()
        src = rs.json()["source"]["files"][0]["content"]
    old = src
    src = re.sub(r"\n?[ \t]*// contest:start.*?// contest:end\n", "\n", src, flags=re.S)
    m = re.search(r"match\s+/databases/\{[^}]+\}/documents\s*\{\n", src)
    if not m:
        print("Couldn't find where to add the contest rules. Current rules:\n" + old)
        sys.exit(1)
    src = src[:m.end()] + RULES + src[m.end():]
    if "rules_version" not in src:
        src = "rules_version = '2';\n" + src
    if src == old:
        print("Rules already up to date.")
    else:
        body = {"source": {"files": [{"name": "firestore.rules", "content": src}]}}
        c = s.post(f"https://firebaserules.googleapis.com/v1/projects/{pid}/rulesets", json=body)
        if not c.ok:
            print("Rules didn't compile:", c.status_code, c.text[:2000])
            sys.exit(1)
        name = c.json()["name"]
        u = s.patch(f"https://firebaserules.googleapis.com/v1/projects/{pid}/releases/cloud.firestore",
                    json={"release": {"name": f"projects/{pid}/releases/cloud.firestore", "rulesetName": name}})
        if u.status_code == 404:
            u = s.post(f"https://firebaserules.googleapis.com/v1/projects/{pid}/releases",
                       json={"name": f"projects/{pid}/releases/cloud.firestore", "rulesetName": name})
        print("Rules released:" if u.ok else "Rules release failed:", u.status_code, u.text[:500])
        ok &= u.ok
    # 2) anonymous sign-in, so fans can enter without an account
    a = s.patch(f"https://identitytoolkit.googleapis.com/admin/v2/projects/{pid}/config?updateMask=signIn.anonymous.enabled",
                json={"signIn": {"anonymous": {"enabled": True}}})
    print("Anonymous sign-in on:" if a.ok else "Anonymous sign-in failed (turn it on in Firebase console > Authentication > Sign-in method > Anonymous):",
          a.status_code, a.text[:300])
    ok &= a.ok
    if not ok:
        sys.exit(1)


# ---------- Firestore REST helpers ----------
def enc(v):
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, float):
        return {"doubleValue": v}
    if isinstance(v, str):
        return {"stringValue": v}
    if isinstance(v, list):
        return {"arrayValue": {"values": [enc(x) for x in v]}}
    if isinstance(v, dict):
        return {"mapValue": {"fields": {k: enc(x) for k, x in v.items()}}}
    return {"nullValue": None}


def dec(f):
    for k in ("stringValue", "booleanValue", "doubleValue", "timestampValue"):
        if k in f:
            return f[k]
    if "integerValue" in f:
        return int(f["integerValue"])
    if "arrayValue" in f:
        return [dec(x) for x in f["arrayValue"].get("values", [])]
    if "mapValue" in f:
        return {k: dec(x) for k, x in f["mapValue"].get("fields", {}).items()}
    return None


def pts(mine, real):
    if not real:
        return 0
    d = abs(mine - real)
    return 5 if d == 0 else 3 if d <= 2 else 2 if d <= 5 else 1


def score(picks, against):
    at = {n: i + 1 for i, n in enumerate(against) if n}
    each = [pts(i + 1, at.get(n)) for i, n in enumerate(picks)]
    return sum(each), sum(1 for p in each if p == 5)


def board():
    s, pid = session()
    base = f"https://firestore.googleapis.com/v1/projects/{pid}/databases/(default)/documents"
    with open(os.path.join(HERE, "contest_target.json"), encoding="utf-8") as fh:
        target = json.load(fh)["picks"]
    actual = [""] * 32
    path = os.path.join(HERE, "draft_results_2027.csv")
    if os.path.exists(path):
        with open(path, newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                if r.get("player", "").strip() and 1 <= int(r["pick"]) <= 32:
                    actual[int(r["pick"]) - 1] = r["player"].strip()
    made = sum(1 for n in actual if n)
    mode = "pre" if not made else "final" if made == 32 else "live"
    against = target if mode == "pre" else actual

    entries, token = [], None
    while True:
        r = s.get(f"{base}/contest", params={"pageSize": 300, **({"pageToken": token} if token else {})})
        r.raise_for_status()
        j = r.json()
        for d in j.get("documents", []):
            f = {k: dec(v) for k, v in d["fields"].items()}
            if len(f.get("picks", [])) != 32:
                continue
            sc, ex = score(f["picks"], against)
            entries.append({"id": d["name"].rsplit("/", 1)[1], "n": f["name"], "s": sc, "x": ex, "a": str(f.get("look") or "")[:40], "c": f.get("created", "")})
        token = j.get("nextPageToken")
        if not token:
            break
    entries.sort(key=lambda e: (-e["s"], -e["x"], e["c"]))
    rank = 0
    for i, e in enumerate(entries):
        if i == 0 or (e["s"], e["x"]) != (entries[i - 1]["s"], entries[i - 1]["x"]):
            rank = i + 1
        e["r"] = rank

    # last week's ranks, for "up 3 spots since last week": a snapshot taken the first run of each week
    week = datetime.date.today().strftime("%G-W%V")
    snap = s.get(f"{base}/board/snap")
    snap = {k: dec(v) for k, v in snap.json().get("fields", {}).items()} if snap.ok else {}
    if snap.get("week") != week:
        prev = s.get(f"{base}/board/all")
        last = {e["id"]: e["r"] for e in ({k: dec(v) for k, v in prev.json().get("fields", {}).items()}.get("entries") or [])} if prev.ok else {}
        if mode != "pre":
            last = {}
        snap = {"week": week, "ranks": last}
        s.patch(f"{base}/board/snap", json={"fields": {k: enc(v) for k, v in snap.items()}}).raise_for_status()
    ranks = snap.get("ranks") or {}
    for e in entries:
        e["w"] = int(ranks.get(e["id"], 0))
        e.pop("c")

    doc = {"updated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
           "mode": mode, "count": len(entries), "target": target, "actual": actual, "entries": entries[:8000]}
    w = s.patch(f"{base}/board/all", json={"fields": {k: enc(v) for k, v in doc.items()}})
    w.raise_for_status()
    print(f"Board: {len(entries)} entries, mode {mode}, {made} real picks in.")
    for e in entries[:10]:
        print(f"  #{e['r']} {e['n']}: {e['s']} ({e['x']} exact)")


if __name__ == "__main__":
    {"setup": setup, "board": board}[sys.argv[1]]()
