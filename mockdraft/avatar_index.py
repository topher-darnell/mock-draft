"""Put the avatar parts index (docs/gms/avatar-parts.json) inside docs/avatar.js so the closet knows every part before the picture loads."""
import json, re, pathlib
D = pathlib.Path(__file__).resolve().parent.parent / "docs"
idx = json.loads((D / "gms/avatar-parts.json").read_text())
js = (D / "avatar.js").read_text()
js = re.sub(r"const INDEX = (/\*INDEX\*/)?.*?;   //", "const INDEX = " + json.dumps(idx, separators=(",", ":")) + ";   //", js, count=1, flags=re.S)
(D / "avatar.js").write_text(js)
print("avatar index:", len(idx["parts"]), "parts")
