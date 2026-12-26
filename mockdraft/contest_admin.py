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

# messages between friends: the database itself refuses these words, and phone numbers, emails and links. Keep in step with chat.js (tests/league_rules.py checks).
CHAT_WORDS = "fu+c+k|fuk(in|er)|motherf|sh[i1]+t(ty|head|s)?([^a-z]|$)|bullsh|b[i1]tch|(^|[^a-z])cunts?([^a-z]|$)|n[i1]gg|f[a4]gg?(ot|s?([^a-z]|$))|retard|whore|(^|[^a-z])sluts?([^a-z]|$)|porn|(^|[^a-z])(rape|raped|rapist|nudes?|sext|sexting|pussy|cock|tits|kike|spic|chink|gook|tranny|beaner|coon|kkk|kys)([^a-z]|$)|(my|your|ur) dick|dick ?pic|naked pic|(kill|hang|hurt) (your|ur) ?self|go die"
CHAT_PRIVATE = "(^|[^0-9])([0-9]{3}[ .()-]{0,3}){2}[0-9]{4}|[a-z0-9_.-]+@[a-z0-9-]+[.]|https?:|www[.]|[a-z0-9][.](com|net|org|gg|xyz|link|tv|ly|me/)([^a-z]|$)"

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
    // friends and online franchise (docs/social.js). Email accounts only, never anonymous fans.
    function acct() { return request.auth != null && request.auth.token.firebase.sign_in_provider == 'password'; }
    // what friends see: GM name, look, level, XP and streak. You need someone's id (from a friend code) to read one; nobody can list them.
    match /profiles/{uid} {
      allow get: if acct();
      allow delete: if acct() && request.auth.uid == uid;
      allow create, update: if acct() && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['name', 'look', 'lv', 'xp', 'streak', 'code', 'updated'])
        && request.resource.data.name is string && request.resource.data.name.size() >= 1 && request.resource.data.name.size() <= 20
        && request.resource.data.look is string && request.resource.data.look.size() <= 60
        && request.resource.data.lv is int && request.resource.data.xp is int && request.resource.data.streak is int
        && request.resource.data.code is string && request.resource.data.code.size() == 6
        && request.resource.data.updated == request.time;
    }
    match /fcodes/{code} {
      allow get: if acct();
      allow create: if acct() && code.matches('[A-Z2-9]{6}') && request.resource.data.keys().hasOnly(['uid']) && request.resource.data.uid == request.auth.uid;
      allow delete: if acct() && resource.data.uid == request.auth.uid;
    }
    // one document per pair, id "<smaller uid>_<bigger uid>": a request until the other person says ok.
    // lf/la: who sent the last message and when. s0/s1: when u[0]/u[1] last looked at the chat.
    function me() { return request.auth.uid; }
    function moderator() { return acct() && exists(/databases/$(database)/documents/admins/$(request.auth.uid)); }
    function blocked(a, b) { return exists(/databases/$(database)/documents/blocks/$(a + '_' + b)); }
    function chats(u) { return get(/databases/$(database)/documents/chatters/$(u)).data.ok == true; }
    function other(u) { return u[0] == request.auth.uid ? u[1] : u[0]; }
    match /friends/{id} {
      allow read, delete: if acct() && request.auth.uid in resource.data.u;
      allow create: if acct() && request.resource.data.keys().hasOnly(['u', 'from', 'ok', 'created'])
        && request.resource.data.u is list && request.resource.data.u.size() == 2 && request.resource.data.u[0] < request.resource.data.u[1]
        && id == request.resource.data.u[0] + '_' + request.resource.data.u[1]
        && request.auth.uid in request.resource.data.u && request.resource.data.from == request.auth.uid
        && request.resource.data.ok == false && request.resource.data.created == request.time
        && !blocked(other(request.resource.data.u), me()) && !blocked(me(), other(request.resource.data.u));
      function f() { return resource.data; }
      function g() { return request.resource.data; }
      function chg() { return g().diff(f()).affectedKeys(); }
      function slot() { return me() == f().u[0] ? 's0' : 's1'; }
      function accept() { return me() != f().from && chg().hasOnly(['ok']) && g().ok == true; }
      function sent() { return f().ok == true && chg().hasOnly(['lf', 'la', slot()]) && g().lf == me() && g().la == request.time && g()[slot()] == request.time
        && (!('la' in f()) || f().lf != me() || request.time > f().la + duration.value(500, 'ms')); }
      function saw() { return f().ok == true && chg().hasOnly([slot()]) && g()[slot()] == request.time; }
      allow update: if acct() && me() in f().u && (accept() || sent() || saw());
      match /msgs/{mid} {
        function pair() { return get(/databases/$(database)/documents/friends/$(id)).data; }
        function after() { return getAfter(/databases/$(database)/documents/friends/$(id)).data; }
        function m() { return request.resource.data; }
        allow read: if acct() && me() in pair().u;
        allow create: if acct() && m().keys().hasOnly(['from', 'text', 'at']) && m().from == me() && m().at == request.time
          && m().text is string && m().text.size() >= 1 && m().text.size() <= 300
          && !m().text.lower().matches('(?s).*(__WORDS__).*') && !m().text.lower().matches('(?s).*(__PRIVATE__).*')
          && me() in pair().u && pair().ok == true && after().lf == me() && after().la == request.time
          && chats(me()) && chats(other(pair().u)) && !exists(/databases/$(database)/documents/bans/$(request.auth.uid));
        allow delete: if acct() && resource.data.from == me();
      }
    }
    // turned messages on: 13 or older and agreed to the chat rules. One answer per account. The birthday is never sent.
    match /chatters/{uid} {
      allow get: if acct();
      allow create: if acct() && me() == uid && request.resource.data.keys().hasOnly(['ok', 'at']) && request.resource.data.ok is bool && request.resource.data.at == request.time;
      allow delete: if acct() && me() == uid;
    }
    // id "<who blocked>_<who is blocked>". The blocked person is never told.
    match /blocks/{id} {
      allow read, delete: if acct() && resource.data.by == me();
      allow create: if acct() && request.resource.data.keys().hasOnly(['by', 'who', 'name', 'at']) && request.resource.data.by == me() && request.resource.data.who is string
        && id == me() + '_' + request.resource.data.who && request.resource.data.name is string && request.resource.data.name.size() <= 20 && request.resource.data.at == request.time;
    }
    // a report must copy a real message the other person sent you. Only moderators can read them.
    match /reports/{id} {
      function r() { return request.resource.data; }
      function msg() { return get(/databases/$(database)/documents/friends/$(r().pair)/msgs/$(r().mid)).data; }
      allow create: if acct() && r().keys().hasOnly(['by', 'who', 'pair', 'mid', 'text', 'why', 'name', 'done', 'at']) && r().by == me() && r().who != me()
        && id == r().mid + '_' + me() && r().pair == (me() < r().who ? me() + '_' + r().who : r().who + '_' + me())
        && r().who == msg().from && r().text == msg().text && r().why in ['mean', 'sexual', 'threat', 'other']
        && r().name is string && r().name.size() <= 20 && r().done == false && r().at == request.time;
      allow read: if moderator();
      allow update: if moderator() && r().diff(resource.data).affectedKeys().hasOnly(['done', 'act']);
    }
    match /bans/{uid} {
      allow get: if acct() && (me() == uid || moderator());
      allow create, delete: if moderator();
    }
    // moderators are added only by mockdraft/chat_admin.py. They can save their phone's alert id, to hear about new reports.
    match /admins/{uid} {
      allow get: if acct() && me() == uid;
      allow update: if acct() && me() == uid && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['push']) && request.resource.data.push is string && request.resource.data.push.size() < 400;
    }
    // a league of up to 8 friends: lobby, then a live draft. Only the friends' picks are stored; every phone works out the computer's picks.
    match /leagues/{code} {
      function o() { return resource.data; }
      function n() { return request.resource.data; }
      function ch() { return n().diff(o()).affectedKeys(); }
      function mch() { return n().m.diff(o().m).affectedKeys(); }
      function person(p) {
        return p.keys().hasOnly(['name', 'look', 'team', 'auto', 'gone']) && p.name is string && p.name.size() >= 1 && p.name.size() <= 20
          && p.look is string && p.look.size() <= 60 && p.team is string && p.team.size() <= 3 && p.auto is bool;
      }
      function shape() {
        return n().keys().hasOnly(['name', 'host', 'uids', 'inv', 'm', 'status', 'seed', 'secs', 'rounds', 'cap', 'dv', 'picks', 'turn', 'at', 'all', 'created', 'updated',
            'step', 'till', 'log', 'offers', 'bids', 'away', 'label'])
          && n().name is string && n().name.size() >= 2 && n().name.size() <= 30
          && n().uids is list && n().uids.size() >= 1 && n().uids.size() <= 8 && n().m.keys().toSet() == n().uids.toSet()
          && n().inv is list && n().inv.size() <= 20
          && n().secs is int && n().secs >= 15 && n().secs <= 120 && n().rounds is int && n().rounds >= 1 && n().rounds <= 22
          && n().cap is bool && n().picks is list && n().updated == request.time;
      }
      function mine() { return me() in o().uids && ch().hasOnly(['m', 'updated']) && mch().hasOnly([me()]) && person(n().m[me()])
        && (o().status == 'lobby' || n().m[me()].team == o().m[me()].team); }
      function join() { return o().status == 'lobby' && !(me() in o().uids) && n().uids == o().uids.concat([me()])
        && ch().hasOnly(['uids', 'm', 'inv', 'updated']) && mch().hasOnly([me()]) && person(n().m[me()]) && n().inv == o().inv.removeAll([me()]); }
      function leave() { return o().status == 'lobby' && me() != o().host && me() in o().uids && n().uids == o().uids.removeAll([me()])
        && ch().hasOnly(['uids', 'm', 'updated']) && mch().hasOnly([me()]); }
      function invite() { return me() in o().uids && ch().hasOnly(['inv', 'updated']); }
      function decline() { return me() in o().inv && ch().hasOnly(['inv', 'updated']) && n().inv == o().inv.removeAll([me()]); }
      function setup() { return me() == o().host && o().status == 'lobby' && ch().hasOnly(['name', 'uids', 'm', 'inv', 'secs', 'rounds', 'cap', 'updated'])
        && me() in n().uids && o().uids.hasAll(n().uids) && mch() == o().uids.toSet().difference(n().uids.toSet()); }
      function start() { return me() == o().host && o().status == 'lobby' && n().status == 'draft'
        && ch().hasOnly(['status', 'seed', 'dv', 'turn', 'at', 'inv', 'updated']) && n().seed is int && n().dv is string && n().dv.size() <= 20
        && n().turn in n().uids && n().at == request.time && n().uids.size() >= 2; }
      // your turn, or the person on the clock ran out of time or turned on auto-pick
      function pick() { return o().status == 'draft' && me() in o().uids && ch().hasOnly(['picks', 'turn', 'at', 'status', 'updated'])
        && (o().turn == me() || o().m[o().turn].auto == true || request.time > o().at + duration.value(o().secs, 's'))
        && n().picks.size() == o().picks.size() + 1 && n().picks == o().picks.concat([n().picks[o().picks.size()]]) && n().picks[o().picks.size()] is int
        && n().at == request.time && ((n().status == 'draft' && n().turn in n().uids) || (n().status == 'drafted' && n().turn == '')); }
      function finish() { return o().status == 'drafted' && me() in o().uids && !('all' in o()) && ch().hasOnly(['all', 'updated']) && n().all is string && n().all.size() < 5000; }
      // ----- the seasons after the draft. A step (a week, a playoff round, an offseason day) is played by one phone, which saves the league in state/s. -----
      function playing() { return me() in o().uids && o().status in ['drafted', 'season']; }
      // everyone has to be ready for the step it goes to, or be on autopilot
      function set1(i) { return o().uids.size() <= i || o().uids[i] == me() || o().uids[i] in o().get('away', []) || o().get('till', {}).get(o().uids[i], 0) >= n().step; }
      function allSet() { return set1(0) && set1(1) && set1(2) && set1(3) && set1(4) && set1(5) && set1(6) && set1(7); }
      function live() { return o().status == 'season' && o().turn != ''; }                        // rookie draft picks going on
      function advance() { return playing() && n().status == 'season' && ch().hasOnly(['status', 'step', 'till', 'log', 'offers', 'bids', 'turn', 'at', 'label', 'updated'])
        && n().step is int && n().step > o().get('step', 0) && n().step <= o().get('step', 0) + 30 && n().at == request.time
        && ((allSet() && !live()) || (n().step == o().get('step', 0) + 1 && (me() == o().host || request.time > o().at + duration.value(1, 'd'))))
        && n().log == [] && n().bids.size() == 0 && n().offers is list && o().get('offers', []).hasAll(n().offers)
        && (n().turn == '' || n().turn in o().uids) && n().label is string && n().label.size() <= 40
        && (!('till' in ch()) || myTill()) && getAfter(/databases/$(database)/documents/leagues/$(code)/state/s).data.n == n().step; }
      function myTill() { return n().till.diff(o().get('till', {})).affectedKeys().hasOnly([me()]) && n().till[me()] is int && n().till[me()] <= o().get('step', 0) + 30; }
      function ready() { return playing() && ch().hasOnly(['till', 'updated']) && myTill(); }
      // a move goes on the end of the log, under your own name
      function last() { return n().log[n().log.size() - 1]; }
      function logged() { return n().log is list && n().log.size() == o().get('log', []).size() + 1 && n().log.size() <= 420 && n().log == o().get('log', []).concat([last()]); }
      function move() { return playing() && o().status == 'season' && ch().hasOnly(['log', 'updated']) && logged() && last().u == me() && last().k in ['t', 'rel', 'rs', 'lg', 'sg', 'sa']; }
      // your friend offered it to you, and that exact offer is still there
      function deal() { return playing() && o().status == 'season' && ch().hasOnly(['log', 'offers', 'updated']) && logged() && last().u == me() && last().k == 'ft'
        && last().o in o().get('offers', []) && last().o.to == me() && n().offers == o().offers.removeAll([last().o]); }
      function offer() { return playing() && o().status == 'season' && ch().hasOnly(['offers', 'updated']) && n().offers is list && (offerNew() || offerGone()); }
      function offerNew() { return n().offers.size() == o().get('offers', []).size() + 1 && n().offers.size() <= 40 && n().offers[n().offers.size() - 1].u == me()
        && n().offers[n().offers.size() - 1].to in o().uids && n().offers[n().offers.size() - 1].to != me() && n().offers == o().get('offers', []).concat([n().offers[n().offers.size() - 1]]); }
      function offerGone() { return o().offers.removeAll(n().offers).size() == 1 && n().offers == o().offers.removeAll(o().offers.removeAll(n().offers))
        && me() in [o().offers.removeAll(n().offers)[0].u, o().offers.removeAll(n().offers)[0].to]; }
      function bid() { return playing() && o().status == 'season' && ch().hasOnly(['bids', 'updated']) && n().bids.diff(o().get('bids', {})).affectedKeys().hasOnly([me()])
        && n().bids[me()] is string && n().bids[me()].size() < 800; }
      function rookie() { return playing() && live() && ch().hasOnly(['log', 'turn', 'at', 'updated']) && logged() && last().k == 'rk' && last().u == o().turn
        && (o().turn == me() || o().m[o().turn].auto == true || o().turn in o().get('away', []) || request.time > o().at + duration.value(o().secs, 's'))
        && n().at == request.time && (n().turn == '' || n().turn in o().uids); }
      // autopilot: for yourself, or the host for anyone. Leaving after the draft started turns it on for good.
      function pilot() { return me() in o().uids && o().status != 'lobby' && ch().hasOnly(['away', 'm', 'updated']) && n().away is list && o().uids.hasAll(n().away)
        && (me() == o().host || (n().away.toSet().difference(o().get('away', []).toSet()).hasOnly([me()]) && o().get('away', []).toSet().difference(n().away.toSet()).hasOnly([me()])))
        && (!('m' in ch()) || (mch().hasOnly([me()]) && person(n().m[me()]) && n().m[me()].team == o().m[me()].team)); }
      match /state/{s} {
        function was() { return get(/databases/$(database)/documents/leagues/$(code)).data; }
        function now() { return getAfter(/databases/$(database)/documents/leagues/$(code)).data; }
        allow get: if acct() && me() in was().uids;
        allow create, update: if acct() && s == 's' && me() in was().uids && request.resource.data.keys().hasOnly(['n', 'z']) && request.resource.data.z is bytes
          && request.resource.data.n == now().step && now().updated == request.time && now().step > was().get('step', 0);
        allow delete: if acct() && me() == was().host;
      }
      allow get: if acct();
      allow list: if acct() && (me() in resource.data.uids || me() in resource.data.inv);
      allow create: if acct() && code.matches('[A-Z2-9]{6}') && shape() && n().host == me() && n().uids == [me()] && person(n().m[me()])
        && n().status == 'lobby' && n().picks.size() == 0 && n().created == request.time && !n().keys().hasAny(['all', 'step', 'till', 'log', 'offers', 'bids', 'away', 'label', 'turn']);
      allow update: if acct() && shape() && (mine() || join() || leave() || invite() || decline() || setup() || start() || pick() || finish()
        || advance() || ready() || move() || deal() || offer() || bid() || rookie() || pilot());
      allow delete: if acct() && me() == resource.data.host;
    }
    // contest:end
"""
RULES = RULES.replace("__WORDS__", CHAT_WORDS).replace("__PRIVATE__", CHAT_PRIVATE)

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
          a.status_code, "" if a.ok else a.json().get("error", {}).get("message", "")[:300])   # never print the full reply: logs are public
    ok &= a.ok
    # 3) email + password sign-in, for Big Head GM accounts (account.js)
    e = s.patch(f"https://identitytoolkit.googleapis.com/admin/v2/projects/{pid}/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired",
                json={"signIn": {"email": {"enabled": True, "passwordRequired": True}}})
    print("Email sign-in on:" if e.ok else "Email sign-in failed (turn it on in Firebase console > Authentication > Sign-in method > Email/Password):",
          e.status_code, "" if e.ok else e.json().get("error", {}).get("message", "")[:300])   # never print the full reply: logs are public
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
