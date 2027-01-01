"""Build a static site from web sources and the Android app's shared assets."""
import hashlib
import json
from pathlib import Path
import shutil
import urllib.request
import xml.etree.ElementTree as ET

web = Path(__file__).resolve().parent
shared = web.parent / "shared"
site = web / "build"
site.mkdir(exist_ok=True)
(site / "game.js").unlink(missing_ok=True)
for name in (".nojekyll", "index.html", "style.css", "app.js", "court.js", "court-sw.js", "motion.js", "worker.js"):
    shutil.copyfile(web / name, site / name)

model = json.loads((shared / "pose-model.json").read_text())
target = site / "pose_landmarker_lite.task"
android_model = web.parent / "app/build/generated/pose-assets" / target.name
for source in (target, android_model):
    if source.is_file() and hashlib.sha256(source.read_bytes()).hexdigest() == model["sha256"]:
        if source != target:
            shutil.copyfile(source, target)
        break
else:
    with urllib.request.urlopen(model["url"], timeout=60) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != model["sha256"]:
        raise ValueError("Pose model checksum mismatch")
    target.write_bytes(data)

# The shared mark uses solid paths and one rotation around its center.
android = "{http://schemas.android.com/apk/res/android}"
group = ET.parse(shared / "res/drawable/shuttle.xml").find("group")
svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", viewBox="18 18 72 72")
rotation = " ".join(group.attrib[android + k] for k in ("rotation", "pivotX", "pivotY"))
g = ET.SubElement(svg, "g", transform=f"rotate({rotation})")
for path in group.findall("path"):
    ET.SubElement(g, "path", fill=path.attrib[android + "fillColor"], d=path.attrib[android + "pathData"])
ET.ElementTree(svg).write(site / "shuttle.svg", encoding="utf-8")
