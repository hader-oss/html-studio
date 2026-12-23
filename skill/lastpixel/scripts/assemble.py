#!/usr/bin/env python3
"""LastPixel: write ONE self-contained lastpixel.html (and LICENSES.txt) into a folder.

Usage: python3 assemble.py <destination folder> [file name]
       python3 assemble.py <destination folder> --open <deck.html>
Inlines assets/lastpixel-font.css and assets/lastpixel-N.js into assets/lastpixel.html (Python standard library only).
The licence texts (assets/LICENSES.txt) go into the page (shown by About) and next to it as LICENSES.txt.
--open writes a launch copy, <deck name>.lastpixel-open.html, that carries the deck's current bytes and opens straight
on it (no file picker). To Bake into the deck the user connects the file once (one tap). Write it again after
editing the deck yourself, so the copy holds the newest version.
"""
import base64, hashlib, json, pathlib, re, sys

here = pathlib.Path(__file__).resolve().parent.parent / "assets"
args = sys.argv[1:]
deck = None
if "--open" in args:
    i = args.index("--open")
    if i + 1 >= len(args):
        sys.exit("--open needs the deck file")
    deck = pathlib.Path(args[i + 1]).expanduser()
    del args[i:i + 2]
if not args:
    sys.exit(__doc__)
a = args[0]
if a.startswith("-") or a == "/?":
    print(__doc__)
    sys.exit(0 if a in ("-h", "--help", "-help", "/?") else 2)
dest = pathlib.Path(a).expanduser()
html = (here / "lastpixel.html").read_text(encoding="utf-8")
lic = (here / "LICENSES.txt").read_text(encoding="utf-8")

preload = ""
if deck is not None:
    if not deck.is_file():
        sys.exit("no such deck: " + str(deck))
    if re.search(r"\.(?:lastpixel|studio)-(?:draft(-\d+)?|copy(-\d+)?|open)\.html?$", deck.name, re.I):
        sys.exit(deck.name + " is a LastPixel draft, copy or launch copy, not a deck; open the deck itself")
    raw = deck.read_bytes()
    if len(raw) > 100 * 1024 * 1024:
        sys.exit(deck.name + " is over 100 MB; give the plain editor and let the user press Open")
    meta = {"ds": 1, "name": deck.name, "size": len(raw), "mtime": int(deck.stat().st_mtime * 1000),
            "sha256": hashlib.sha256(raw).hexdigest(), "b64": base64.b64encode(raw).decode("ascii")}
    block = json.dumps(meta, ensure_ascii=True).replace("<", "\\u003c")
    preload = '<script type="application/json" id="dsPreload">' + block + "</script>\n"
    name = re.sub(r"\.(x?html?)$", "", deck.name, flags=re.I) + ".lastpixel-open.html"
else:
    name = args[1] if len(args) > 1 else "lastpixel.html"
dest.mkdir(parents=True, exist_ok=True)

def inline(m):
    js = (here / m.group(1)).read_text(encoding="utf-8")
    js = js.replace("</script", "<\\/script").replace("<!--", "<\\!--")
    return "<script>" + js + "</script>"

def inline_css(m):
    return "<style>" + (here / m.group(1)).read_text(encoding="utf-8") + "</style>"

def lic_block():
    t = re.sub(r"[^\x00-\x7e]", lambda m: "\\u%04x" % ord(m.group(0)), lic)
    t = re.sub(r"</script", "<\\/script", t, flags=re.I).replace("<!--", "<\\!--")
    return '<script type="text/plain" id="dsLicenses">\nLICENSES.txt (non-ASCII letters are written as \\uXXXX)\n' + t + "\n</script>"

if preload:  # before the first script, so LastPixel finds it when it starts
    first = re.search(r'<script src="lastpixel-\d+\.js"></script>', html)
    html = html[:first.start()] + preload + html[first.start():]
html = re.sub(r'<link rel="stylesheet" href="(lastpixel-font\.css)">', inline_css, html)
out, n = re.subn(r'<script src="(lastpixel-\d+\.js)"></script>', inline, html)
if n == 0:
    sys.exit("no script parts found in " + str(here / "lastpixel.html"))
out = out.replace("<!--LICENSES-->", lic_block(), 1)
target = dest / name
target.write_text(out, encoding="utf-8", newline="\n")
(dest / "LICENSES.txt").write_text(lic, encoding="utf-8", newline="\n")
print(f"wrote {target} ({target.stat().st_size} bytes, {n} parts inlined" + (f", holding {deck.name} as it is now" if deck else "") + f") and {dest / 'LICENSES.txt'}")
