"""Build the browser edition from the same pinned game as the Android app."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import urllib.request

here = Path(__file__).resolve().parent
web = here.parent
repo = web.parent
site = repo / "build" / "rally-web"
subprocess.run(
    ["cmd.exe", "/d", "/c", r".\gradlew.bat", ":app:prepareRallyGame"] if os.name == "nt"
    else ["./gradlew", ":app:prepareRallyGame"],
    cwd=repo, check=True,
)
game = repo / "app" / "build" / "generated" / "rally-assets" / "rally21"
shutil.copytree(game, site / "game", dirs_exist_ok=True)
for name in ("index.html", "rally.js", "rally.css", "phone.html", "phone.js", "phone-link.js", "sensor.js"):
    shutil.copyfile(here / name, site / name)
for name in ("motion.js", "worker.js", ".nojekyll"):
    shutil.copyfile(web / name, site / name)

model = json.loads((repo / "shared" / "pose-model.json").read_text(encoding="utf-8"))
name = "pose_landmarker_lite.task"
target = site / name
cached = repo / "app" / "build" / "generated" / "pose-assets" / name
for source in (target, cached):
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
print(site)
