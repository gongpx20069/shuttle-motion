"""Stage the pinned original release and the desktop-only interface."""
import hashlib
from io import BytesIO
from pathlib import Path
import shutil
from urllib.request import urlopen
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SITE = ROOT / "build" / "rally-desktop"
REV = "c23cec2f1ff3cbaa71066ac49591d2b00078b415"
DIGEST = "702d45354bf66b91e20600863f9f2d9895dfcff8f086be7482542982f341567d"
BUNDLE = "assets/index-B9espSh7.js"
# These are the same engine hooks used by :app:prepareRallyGame.
HOOKS = (
    ("if(this.catchAt&&e===-1&&!this.out)", "if(!this.duel&&this.catchAt&&e===-1&&!this.out)"),
    ("this.server===-1&&!i.swing", "!this.duel&&this.server===-1&&!i.swing"),
    ("e===1?.15:this.ai.delay", "(this.duel||e===1)?.15:this.ai.delay"),
    ("t.side===1?1:this.ai.precision", "this.duel||t.side===1?1:this.ai.precision"),
    ("t.side===1&&!this.setting.training&&!e&&this.readFinish", "!this.duel&&t.side===1&&!this.setting.training&&!e&&this.readFinish"),
    ("else if(t.side===-1){const p=this.tendency", "else if(!this.duel&&t.side===-1){const p=this.tendency"),
    ("submit(t){if(!this.canSubmit)return", "submit(t){if(this.duel||!this.canSubmit)return"),
    ("const t=yt;if(!t||!zt||Dn||Ki)return;", "const t=yt;if(!t||!zt||Dn||Ki)return;if(t.duel&&t.duelHeld()){si=n;return}"),
    ("s.side===1?this.plan=this.preview(this.queued,o)", "this.duel?this.plan=this.duelPlan(s,this.queued,o):s.side===1?this.plan=this.preview(this.queued,o)"),
    ("s.side===1&&this.out&&this.setting.assist===0", "(this.duel||s.side===1)&&this.out&&this.setting.assist===0"),
    ("t.side===-1&&r>.26", "!this.duel&&t.side===-1&&r>.26"),
    ('const s=ai===0&&!t.out&&t.phase==="flight"&&t.playerTurn',
     'const s=(t.duel||ai===0)&&!t.out&&t.phase==="flight"&&(t.duel||t.playerTurn)'),
)


def original_archive():
    archive = SITE.parent / f"rally-{REV}.zip"
    if archive.is_file():
        data = archive.read_bytes()
    else:
        print("Downloading the pinned BadmintonWorld-Play release…", flush=True)
        with urlopen(f"https://codeload.github.com/Bearcoder6/BadmintonWorld-Play/zip/{REV}", timeout=60) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("BadmintonWorld-Play archive checksum mismatch")
    if not archive.is_file():
        archive.write_bytes(data)
    return ZipFile(BytesIO(data))


def prepare():
    SITE.mkdir(parents=True, exist_ok=True)
    game = SITE / "game"
    adapter_path = ROOT / "app" / "src" / "main" / "js" / "game" / "rally21-motion.js"
    adapter = adapter_path.read_text(encoding="utf-8")
    prefix = f"BadmintonWorld-Play-{REV}/"
    manifest = SITE / "engine.sha256"
    version = hashlib.sha256((DIGEST + repr(HOOKS) + adapter).encode()).hexdigest()
    if not (manifest.is_file() and manifest.read_text() == version
            and (game / BUNDLE).is_file() and (game / "index.html").is_file()):
        with original_archive() as upstream:
            source = upstream.read(prefix + BUNDLE).decode("utf-8")
            for before, after in HOOKS:
                if source.count(before) != 1:
                    raise ValueError(f"Original game hook changed: {before}")
                source = source.replace(before, after)
            for member in upstream.infolist():
                if member.is_dir():
                    continue
                if not member.filename.startswith(prefix):
                    raise ValueError("Unexpected original game archive layout")
                relative = Path(member.filename[len(prefix):])
                if relative.is_absolute() or relative.drive or ".." in relative.parts:
                    raise ValueError("Unexpected original game file path")
                target = game / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(upstream.read(member))
            (game / BUNDLE).write_text(source + "\n;\n" + adapter, encoding="utf-8", newline="\n")
        manifest.write_text(version)
    for name in ("index.html", "match.js", "desktop.css"):
        shutil.copyfile(HERE / name, SITE / name)
    for name in ("phone.html", "phone.js", "phone-link.js", "sensor.js", "rally.css"):
        shutil.copyfile(ROOT / "web" / "rally" / name, SITE / name)
