"""Bundle our input adapter only. The game stays on its author's site."""
import json
from pathlib import Path

plugin = Path(__file__).resolve().parent
web = plugin.parent
output = web / "build" / "shuttle-motion.user.js"
output.parent.mkdir(exist_ok=True)
model = json.loads((web.parent / "shared/pose-model.json").read_text(encoding="utf-8"))
worker = (web / "worker.js").read_text(encoding="utf-8")
sources = [web / "motion.js", plugin / "swipe.js", plugin / "controller.js"]
body = "\n".join(path.read_text(encoding="utf-8").replace("export ", "") for path in sources)
output.write_text("""// ==UserScript==
// @name         Shuttle Motion · 单人体感
// @namespace    https://github.com/gongpx20069/shuttle-motion
// @version      0.2.0
// @description  将摄像头挥拍转换为球场鼠标操作，需手动开启。
// @match        https://bearcoder6.github.io/BadmintonWorld-Play/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==
(() => {
"use strict";
""" + f"const workerSource={json.dumps(worker)}, modelUrl={json.dumps(model['url'])};\n"
    + body + "\n})();\n", encoding="utf-8")
print(output)
