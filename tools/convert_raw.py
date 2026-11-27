#!/usr/bin/env python3
"""Wandelt die Ausgabe von tools/extract.js in tools/adac_raw.json um und lädt die Bilder.

    node tools/run.mjs tools/extract.js extract.json
    python3 tools/convert_raw.py extract.json        # schreibt tools/adac_raw.json, lädt public/img/*.png
    python3 tools/build_data.py
"""
import html
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main(src):
    data = json.loads(Path(src).read_text(encoding="utf-8"))
    out = []
    for x in data:
        m = re.search(r"<h3>(.*?)</h3>(.*)$", x["detail"], re.S)
        title, body = html.unescape(m.group(1)), m.group(2)
        pm = re.match(r"<p>(.*?)</p>", body, re.S)
        text = html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"<br\s*/?>", "\n", pm.group(1)))) if pm else ""
        links = re.findall(r'href="([^"]+)"', body)
        videos = [v for v in re.findall(r'aria-label="([^"]+)"', body) if v != "Video abspielen"]
        sid = re.sub(r"[^0-9A-Za-z.\-]", "", x["nr"])
        base = x["img"].split("/v1/")[1].rsplit(".", 1)[0]
        out.append({
            "id": sid, "nr": x["nr"], "cat": x["cat"], "name": title,
            "img_src": "https://assets.adac.de/image/upload/c_limit,w_480,h_480,f_png/v1/" + base,
            "text": text, "links": links, "videos": videos,
        })
    (ROOT / "tools" / "adac_raw.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT / "public" / "img").mkdir(parents=True, exist_ok=True)
    for o in out:
        dest = ROOT / "public" / "img" / f"{o['id']}.png"
        if not dest.exists():
            urllib.request.urlretrieve(o["img_src"], dest)
    print(f"{len(out)} Zeichen geschrieben")


if __name__ == "__main__":
    main(sys.argv[1])
