"""Writes the exact rules contest_admin.py would release (on a fresh project) for the emulator."""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import contest_admin as c
m = re.search(r"match\s+/databases/\{[^}]+\}/documents\s*\{\n", c.FRESH)
open("firestore.rules", "w").write(c.FRESH[:m.end()] + c.RULES + c.FRESH[m.end():])
open("firebase.json", "w").write('{"firestore":{"rules":"firestore.rules"},"emulators":{"auth":{"port":9099},"firestore":{"port":8080},"ui":{"enabled":false}}}')
