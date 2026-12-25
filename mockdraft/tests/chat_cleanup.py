"""chat_admin.py on the emulator: old messages and finished old reports go, new ones stay, a moderator can be added."""
import datetime, json, os, sys, tempfile, requests
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
os.environ["FIRESTORE_BASE"] = "http://127.0.0.1:8080/v1/"
import chat_admin as c
s = requests.Session(); s.headers["Authorization"] = "Bearer owner"
c.session = lambda: (s, "big-head-gm")
D = "projects/big-head-gm/databases/(default)/documents"; F = "http://127.0.0.1:8080/v1/" + D
ago = lambda d: {"timestampValue": c.iso(c.NOW - datetime.timedelta(days=d))}
def put(p, f): s.patch(f"{F}/{p}", json={"fields": f}).raise_for_status()
def has(p): return s.get(f"{F}/{p}").ok
put("friends/x_y/msgs/old", {"at": ago(31)}); put("friends/x_y/msgs/new", {"at": ago(29)})
put("reports/oldopen", {"at": ago(95), "done": {"booleanValue": False}}); put("reports/olddone", {"at": ago(95), "done": {"booleanValue": True}}); put("reports/newdone", {"at": ago(5), "done": {"booleanValue": True}})
put("fcodes/QQQQQQ", {"uid": {"stringValue": "someone"}})
c.main("clean")
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f: json.dump({"inputs": {"code": "qqqqqq"}}, f)
os.environ["GITHUB_EVENT_PATH"] = f.name; c.main("mod")
got = [has("friends/x_y/msgs/old"), has("friends/x_y/msgs/new"), has("reports/oldopen"), has("reports/olddone"), has("reports/newdone"), has("admins/someone")]
print("cleanup", got); sys.exit(got != [False, True, True, False, True, True])
