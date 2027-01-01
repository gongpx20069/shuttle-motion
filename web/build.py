"""Build a static site from web sources and the Android app's shared assets."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

web = Path(__file__).resolve().parent
shared = web.parent / "shared"
site = web / "build"
site.mkdir(exist_ok=True)
for old in ("game.js", "court.js", "court-sw.js"):
    (site / old).unlink(missing_ok=True)
for name in (".nojekyll", "index.html", "style.css", "app.js", "match.js", "arena.js", "athlete.js", "pose.js", "motion.js", "worker.js"):
    shutil.copyfile(web / name, site / name)

def download(url, path, sha256):
    if path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == sha256:
        return
    with urllib.request.urlopen(url, timeout=60) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != sha256:
        raise ValueError(f"Checksum mismatch: {path.name}")
    path.write_bytes(data)


revision = "9e8112b2eae32f3b63291613d4583cbe2cfe0404"
deps = web.parent / "build/web-deps"
deps.mkdir(parents=True, exist_ok=True)
download(f"https://codeload.github.com/Haruu315/shuttle-rally-3d/zip/{revision}", deps / "core.zip",
         "8137500f31f5478561fa81603b444dec1b4f8990083ca41e8584cb24c9c1dd99")
with zipfile.ZipFile(deps / "core.zip") as archive:
    root = f"shuttle-rally-3d-{revision}/"
    (site / "rally-license.txt").write_bytes(archive.read(root + "LICENSE"))
    for name in archive.namelist():
        if name.startswith(root + "src/core/") and name.endswith(".ts"):
            target = deps / name.removeprefix(root + "src/")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(name))
subprocess.run(["node", web / "compile.mjs", deps / "core", site / "core"], check=True)

three = "https://cdn.jsdelivr.net/npm/three@0.180.0/"
download(three + "build/three.module.min.js", site / "three.module.min.js",
         "e2b5ee6bccd38fd6d8a2428546b83c5f2426d84b152ef82be8055556e3b40eb6")
download(three + "build/three.core.min.js", site / "three.core.min.js",
         "61ba0df005b05991361d040d8ff670e1aadfd0ce7aeebd1fdb0725957a8957de")
download(three + "LICENSE", site / "three-license.txt",
         "bfe119ea4fd413f5f7ca3fcd63adb0c4a073ed39daa2fe7d3e6b769e21272601")

model = json.loads((shared / "pose-model.json").read_text())
target = site / "pose_landmarker_lite.task"
android_model = web.parent / "app/build/generated/pose-assets" / target.name
for source in (target, android_model):
    if source.is_file() and hashlib.sha256(source.read_bytes()).hexdigest() == model["sha256"]:
        if source != target:
            shutil.copyfile(source, target)
        break
else:
    download(model["url"], target, model["sha256"])

# The shared mark uses solid paths and one rotation around its center.
android = "{http://schemas.android.com/apk/res/android}"
group = ET.parse(shared / "res/drawable/shuttle.xml").find("group")
svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", viewBox="18 18 72 72")
rotation = " ".join(group.attrib[android + k] for k in ("rotation", "pivotX", "pivotY"))
g = ET.SubElement(svg, "g", transform=f"rotate({rotation})")
for path in group.findall("path"):
    ET.SubElement(g, "path", fill=path.attrib[android + "fillColor"], d=path.attrib[android + "pathData"])
ET.ElementTree(svg).write(site / "shuttle.svg", encoding="utf-8")
