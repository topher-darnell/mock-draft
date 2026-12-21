"""Lock-your-mock contest: the server side. Runs in GitHub Actions (.github/workflows/contest.yml)
with the FIREBASE_SERVICE_ACCOUNT secret. Never run it with the key pasted anywhere else.

    python3 contest_admin.py setup   adds the contest's security rules to Firestore (keeps every rule already there)
                                     and turns on anonymous sign-in (fans enter without an account)
                                     and email sign-in (Big Head GM accounts: users/<uid>, see docs/account.js)
    python3 contest_admin.py board   reads every entry, scores it, and writes the public leaderboard to board/all

Scoring, per pick: 5 = right player at the exact pick, 3 = off by 1-2 picks, 2 = off by 3-5, 1 = still went in round 1;
+2 for calling a real trade (right team at a traded pick), +1 if your player went to the team you had him going to at another pick.
Before the draft nobody is ranked (you could just copy the experts); the board shows the field and the fans' consensus.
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
          && d.keys().hasOnly(['name', 'picks', 'teams', 'edits', 'log', 'look', 'created', 'updated'])
          && (!('teams' in d) || (d.teams is list && d.teams.size() == 32))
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
    // likes on contest mocks: likes/<entry id> = {n}, and likes/<entry id>/by/<fan id> marks who liked it (one each)
    match /likes/{id} {
      function by() { return /databases/$(database)/documents/likes/$(id)/by/$(request.auth.uid); }
      allow read: if true;
      allow create: if request.auth != null && request.resource.data.keys().hasOnly(['n']) && request.resource.data.n == 1
        && !exists(by()) && existsAfter(by());
      allow update: if request.auth != null && request.resource.data.keys().hasOnly(['n']) && (
        (request.resource.data.n == resource.data.n + 1 && !exists(by()) && existsAfter(by())) ||
        (request.resource.data.n == resource.data.n - 1 && exists(by()) && !existsAfter(by())));
      match /by/{uid} {
        function cnt() { return /databases/$(database)/documents/likes/$(id); }
        allow get: if request.auth != null && request.auth.uid == uid;
        allow create: if request.auth != null && request.auth.uid == uid && request.resource.data.size() == 0
          && getAfter(cnt()).data.n == (exists(cnt()) ? get(cnt()).data.n : 0) + 1;
        allow delete: if request.auth != null && request.auth.uid == uid
          && getAfter(cnt()).data.n == get(cnt()).data.n - 1;
      }
    }
    // accounts: each fan's saved GM (level, coins, look, closet) as one JSON string; only its owner can read or write it
    match /users/{uid} {
      allow get, delete: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['p', 'name', 'updated'])
        && request.resource.data.p is string && request.resource.data.p.size() < 20000
        && request.resource.data.name is string && request.resource.data.name.size() <= 20
        && request.resource.data.updated == request.time;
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
    # 3) email + password sign-in, for Big Head GM accounts (account.js)
    e = s.patch(f"https://identitytoolkit.googleapis.com/admin/v2/projects/{pid}/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired",
                json={"signIn": {"email": {"enabled": True, "passwordRequired": True}}})
    print("Email sign-in on:" if e.ok else "Email sign-in failed (turn it on in Firebase console > Authentication > Sign-in method > Email/Password):",
          e.status_code, e.text[:300])
    ok &= e.ok
    # 4) the "forgot password" email: our own layout (reset_email.html), subject and sender name
    t = "notification.sendEmail.resetPasswordTemplate"
    body = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "reset_email.html"), encoding="utf-8").read()
    m = s.patch(f"https://identitytoolkit.googleapis.com/admin/v2/projects/{pid}/config?updateMask={t}.subject,{t}.senderDisplayName,{t}.body,{t}.bodyFormat",
                json={"notification": {"sendEmail": {"resetPasswordTemplate": {
                    "subject": "Reset your Big Head GM password", "senderDisplayName": "Big Head GM", "body": body, "bodyFormat": "HTML"}}}})
    now = m.json().get("notification", {}).get("sendEmail", {}).get("resetPasswordTemplate", {}) if m.ok else {}
    print("Reset email:", m.status_code, "layout saved" if now.get("body", "").strip() == body.strip() else "layout NOT saved",
          "| subject:", now.get("subject"), "| from:", now.get("senderDisplayName"), "" if m.ok else m.json().get("error", {}).get("message", "")[:300])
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


def score(picks, against, teams=None, real_teams=None, order=None):
    """player points, +2 for calling the team that really traded into a pick, +1 if your player went to the team
    you had him going to at a different pick. Same rules as contest.js."""
    at = {n: i + 1 for i, n in enumerate(against) if n}
    went = {n: real_teams[i] for i, n in enumerate(against) if n and real_teams and real_teams[i]}
    order = order or [""] * 32
    teams = teams or [""] * 32
    total = exact = 0
    for i, n in enumerate(picks):
        p = pts(i + 1, at.get(n))
        exact += p == 5
        rt = real_teams[i] if real_teams else ""
        if rt and rt != order[i] and teams[i] == rt:
            p += 2
        if n in at and at[n] != i + 1 and went.get(n) == (teams[i] or order[i]):
            p += 1
        total += p
    return total, exact


def board():
    """Before the draft there are no rankings (anyone could copy a mock to top them): the board shows the field
    and the fans' consensus. On draft night everyone is scored, and "w" is your rank before the latest pick."""
    s, pid = session()
    base = f"https://firestore.googleapis.com/v1/projects/{pid}/databases/(default)/documents"
    actual, actual_teams = [""] * 32, [""] * 32
    with open(os.path.join(HERE, "..", "docs", "data", "draft_order.json"), encoding="utf-8") as fh:
        order = [s_["team"] for s_ in json.load(fh)[:32]]
    path = os.path.join(HERE, "draft_results_2027.csv")
    if os.path.exists(path):
        with open(path, newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                if r.get("player", "").strip() and 1 <= int(r["pick"]) <= 32:
                    actual[int(r["pick"]) - 1] = r["player"].strip()
                    actual_teams[int(r["pick"]) - 1] = (r.get("team") or "").strip()
    made = sum(1 for n in actual if n)
    mode = "pre" if not made else "final" if made == 32 else "live"

    raw, token = [], None
    while True:
        r = s.get(f"{base}/contest", params={"pageSize": 300, **({"pageToken": token} if token else {})})
        r.raise_for_status()
        j = r.json()
        for d in j.get("documents", []):
            f = {k: dec(v) for k, v in d["fields"].items()}
            if len(f.get("picks", [])) == 32:
                raw.append((d["name"].rsplit("/", 1)[1], f))
        token = j.get("nextPageToken")
        if not token:
            break

    # the fans' consensus: the most popular players at every pick
    crowd = []
    for i in range(32):
        c = {}
        for _, f in raw:
            c[f["picks"][i]] = c.get(f["picks"][i], 0) + 1
        top = sorted(c.items(), key=lambda kv: -kv[1])[:3]
        crowd.append([{"n": n, "p": round(100 * k / len(raw))} for n, k in top])
    ones = {}
    for _, f in raw:
        ones[f["picks"][0]] = ones.get(f["picks"][0], 0) + 1

    likes, token = {}, None
    while True:
        r = s.get(f"{base}/likes", params={"pageSize": 300, **({"pageToken": token} if token else {})})
        if not r.ok:
            break
        j = r.json()
        for d in j.get("documents", []):
            likes[d["name"].rsplit("/", 1)[1]] = int(dec(d.get("fields", {}).get("n", {"integerValue": "0"})) or 0)
        token = j.get("nextPageToken")
        if not token:
            break

    prev = s.get(f"{base}/board/all")
    prev = {k: dec(v) for k, v in prev.json().get("fields", {}).items()} if prev.ok else {}
    if mode == "pre":
        entries = [{"id": i, "n": f["name"], "a": str(f.get("look") or "")[:40], "u": f.get("edits", 0), "t": f.get("updated", ""),
                    "l": max(0, likes.get(i, 0)), "p": f["picks"],
                    "tm": f.get("teams") if isinstance(f.get("teams"), list) and any(f.get("teams")) else []} for i, f in raw]
        entries.sort(key=lambda e: e["t"], reverse=True)
        entries.sort(key=lambda e: -e["l"])                 # most liked first, newest first within a tie
        for e in entries[700:]:                              # keep the board under Firestore's 1 MB limit
            e.pop("p"); e.pop("tm")
    else:
        entries = []
        for i, f in raw:
            sc, ex = score(f["picks"], actual, f.get("teams"), actual_teams, order)
            entries.append({"id": i, "n": f["name"], "a": str(f.get("look") or "")[:40], "s": sc, "x": ex, "c": f.get("created", "")})
        entries.sort(key=lambda e: (-e["s"], -e["x"], e["c"]))
        rank = 0
        for k, e in enumerate(entries):
            if k == 0 or (e["s"], e["x"]) != (entries[k - 1]["s"], entries[k - 1]["x"]):
                rank = k + 1
            e["r"] = rank
        # "w": your rank before the newest pick (kept while the same pick count is re-run)
        if prev.get("mode") in ("live", "final") and prev.get("made") == made:
            before = prev.get("before") or {}
        elif prev.get("mode") in ("live", "final"):
            before = {e["id"]: e["r"] for e in prev.get("entries") or []}
        else:
            before = {}
        for e in entries:
            e["w"] = int(before.get(e["id"], 0))
            e.pop("c")

    doc = {"updated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
           "mode": mode, "made": made, "count": len(entries), "actual": actual, "actualTeams": actual_teams, "crowd": crowd,
           "ones": [{"n": n, "p": round(100 * k / max(1, len(raw)))} for n, k in sorted(ones.items(), key=lambda kv: -kv[1])[:5]],
           "entries": entries[:6000]}
    if mode != "pre":
        doc["before"] = before
    w = s.patch(f"{base}/board/all", json={"fields": {k: enc(v) for k, v in doc.items()}})
    w.raise_for_status()
    print(f"Board: {len(entries)} entries, mode {mode}, {made} real picks in.")


if __name__ == "__main__":
    {"setup": setup, "board": board}[sys.argv[1]]()
