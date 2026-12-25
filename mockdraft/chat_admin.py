"""Keeps the friends' chat tidy. Logs are public: this never prints a message, a name, an id or a code.

  sweep   every hour: tells the moderators' phones about new reports. Once a day also deletes messages older than 30 days and
          finished reports older than 90 days.
  mod     makes the account with a friend code a moderator (run by hand from GitHub's Actions page, "Chat moderator"; the code is read from the
          event file so it never shows in the log).
"""
import datetime, json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from contest_admin import session

NOW = datetime.datetime.now(datetime.timezone.utc)
iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")
val = lambda d, k: next(iter(d.get("fields", {}).get(k, {"": None}).values()))


def main(cmd):
    s, pid = session()
    db = f"projects/{pid}/databases/(default)/documents"
    base = os.environ.get("FIRESTORE_BASE", "https://firestore.googleapis.com/v1/")

    def query(q, under=""):
        r = s.post(f"{base}{db}{under}:runQuery", json={"structuredQuery": q})
        r.raise_for_status()
        return [x["document"] for x in r.json() if x.get("document")]

    def commit(writes):
        for i in range(0, len(writes), 300):
            s.post(f"{base}{db}:commit", json={"writes": writes[i:i + 300]}).raise_for_status()

    where = lambda f, op, v: {"fieldFilter": {"field": {"fieldPath": f}, "op": op, "value": v}}

    if cmd == "mod":
        with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as f:
            code = str(json.load(f)["inputs"]["code"]).strip().upper()
        r = s.get(f"{base}{db}/fcodes/{code}") if code.isalnum() and len(code) == 6 else None
        if r is None or not r.ok:
            sys.exit("No account has that friend code.")
        uid = val(r.json(), "uid")
        commit([{"update": {"name": f"{db}/admins/{uid}", "fields": {"push": {"stringValue": ""}}}}])
        print("Moderator added.")
        return

    new = [d for d in query({"from": [{"collectionId": "reports"}], "where": where("done", "EQUAL", {"booleanValue": False}), "limit": 100}) if "told" not in d["fields"]]
    print("New reports:", len(new))
    if new:
        phones = [val(a, "push") for a in query({"from": [{"collectionId": "admins"}], "limit": 10})]
        sent = 0
        for t in filter(None, phones):
            r = s.post(f"https://fcm.googleapis.com/v1/projects/{pid}/messages:send", json={"message": {"token": t,
                "notification": {"title": "Big Head GM: chat report", "body": f"{len(new)} message{'s' if len(new) > 1 else ''} to look at."},
                "data": {"url": "friends.html"}, "apns": {"payload": {"aps": {"sound": "default"}}}}})
            sent += r.ok
        print("Moderator phones alerted:", sent, "of", len(phones))
        if sent:
            commit([{"update": {"name": d["name"], "fields": {"told": {"booleanValue": True}}}, "updateMask": {"fieldPaths": ["told"]}} for d in new])

    if NOW.hour == 9 or cmd == "clean":
        old, gone = iso(NOW - datetime.timedelta(days=30)), 0
        msgs = query({"from": [{"collectionId": "msgs", "allDescendants": True}], "select": {"fields": [{"fieldPath": "at"}]}, "limit": 10000})
        dead = [{"delete": d["name"]} for d in msgs if val(d, "at") < old]
        done = query({"from": [{"collectionId": "reports"}], "where": where("at", "LESS_THAN", {"timestampValue": iso(NOW - datetime.timedelta(days=90))}), "limit": 300})
        dead += [{"delete": d["name"]} for d in done if val(d, "done")]
        commit(dead)
        print("Cleaned up:", len(dead))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "sweep")
