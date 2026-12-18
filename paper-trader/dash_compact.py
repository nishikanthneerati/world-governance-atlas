"""Print dash_state.json compactly (spark lines thinned to <=30 points, rounded) for pushing to the dashboard."""
import json, os
s = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "dash_state.json")))
for r in s["instruments"]:
    sp = r.get("spark", [])
    k = max(1, len(sp) // 30)
    r["spark"] = [round(v, 1) for v in (sp[::k] + sp[-1:] if sp and (len(sp) - 1) % k else sp[::k])]
    for f in ("R1", "S1", "st_line", "bbu", "bbl", "close"):
        if f in r and r[f] is not None:
            r[f] = round(r[f], 1)
    r.pop("bars", None); r.pop("st", None)
for t in s["today"]:
    for f in ("charges", "cap", "pts", "lots", "S", "day"):
        t.pop(f, None)
print(json.dumps(s, separators=(",", ":")))
