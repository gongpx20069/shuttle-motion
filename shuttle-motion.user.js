// ==UserScript==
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
const workerSource="// A classic worker lets the MediaPipe WASM loader call importScripts.\nconst base = \"https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14\";\nlet tracker;\nself.onmessage = async ({data}) => {\n    try {\n        if (data.players) {\n            const {FilesetResolver, PoseLandmarker} = await import(`${base}/vision_bundle.mjs`);\n            const files = await FilesetResolver.forVisionTasks(`${base}/wasm`);\n            const create = delegate => PoseLandmarker.createFromOptions(files, {\n                baseOptions: {modelAssetPath: data.model ?? new URL(\"pose_landmarker_lite.task\",location.href).href, delegate},\n                runningMode: \"VIDEO\", numPoses: data.players\n            });\n            let delegate = data.delegate;\n            try {\n                tracker = await create(delegate);\n            } catch (error) {\n                if (delegate === \"CPU\") throw error;\n                console.warn(\"GPU unavailable, retrying on CPU\", error);\n                delegate = \"CPU\";\n                tracker = await create(delegate);\n            }\n            postMessage({delegate});\n        } else {\n            const result = tracker.detectForVideo(data.frame, data.ms);\n            postMessage({poses: result.landmarks, ms: data.ms});\n        }\n    } catch (error) {\n        postMessage({error: String(error)});\n    } finally {\n        data.frame?.close();\n    }\n};\n", modelUrl="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
// Match the Android detector's shoulder-relative units and mirrored direction.
function arm(points, left, aspect) {
    if (!points) return null;
    const [s, other, e, w] = (left ? [11,12,13,15] : [12,11,14,16]).map(i => points[i]);
    if ([s, other, e, w].some(p => !p || p.visibility < .5)) return null;
    // Include depth so turning sideways does not magnify normal hand movement.
    const span = Math.hypot((s.x-other.x)*aspect, s.y-other.y,(s.z-other.z)*aspect);
    if (span <= .06) return null;
    return {x:(w.x-s.x)*aspect/span, y:(w.y-s.y)/span, depth:(s.z-w.z)*aspect/span,
        ex:(e.x-s.x)*aspect/span, ey:(e.y-s.y)/span, ed:(s.z-e.z)*aspect/span, points:[other,s,e,w]};
}

function slots(poses, duel) {
    if (!duel) return [poses[0]];
    return [1,-1].map(side => {
        const candidates = poses.filter(p => side * (p[11].x + p[12].x - 1) >= .1);
        return candidates.length === 1 ? candidates[0] : null;
    });
}

const stance = p => p.y < -.35 ? (p.ey < .34 && p.y < p.ey-.12 ? "高位" : null) :
    p.y > .35 ? "低位" : "身前";
const distance = (p,q) => Math.hypot(p.x-q.x,p.y-q.y);

// Coordinates are metres in court space. The adapter supplies a reachable
// intercept while receiving, or a recovery position after the shot.
function autoSteps(player, target, sign, receiving) {
    if (!target) return {moveX:0,moveY:0};
    const dx = (target.x-player.x)*sign;
    const forward = (player.z-target.z)*sign;
    // Leave space in front of the hitting shoulder instead of running under the shuttle.
    const gap = !receiving ? 0 : target.y>1.8 ? .28 : Math.abs(target.z)<2.6 ? .42 : .18;
    const dy = forward-gap;
    const distance = Math.hypot(dx,dy);
    if (distance<.1) return {moveX:0,moveY:0};
    const scale = (receiving ? 1 : .7)/Math.max(.65,distance);
    return {moveX:dx*scale,moveY:dy*scale};
}

class MotionInput {
    detectors = [new Detector(),new Detector()];
    reset(index) {
        if (index===undefined) this.detectors.forEach(d => d.reset());
        else this.detectors[index].reset();
    }
    frame({poses,ms},aspect,hands,atNet) {
        return slots(poses,hands.length===2).map((pose,i) => {
            const p = arm(pose,hands[i],aspect);
            const detector = this.detectors[i];
            const swing = detector.update(p,ms,atNet[i]);
            const phase = !p ? "请入镜" : detector.ready ? detector.ready+(detector.start ? "挥拍" : "准备") :
                ms<detector.until ? "收拍" : "高球先架拍 · 身前直接挥";
            return {points:p?.points,high:detector.ready==="高位",phase,swing};
        });
    }
}

class Detector {
    constructor(racketGestures=false) {
        this.racketGestures = racketGestures;
    }
    reset() {
        this.prev = this.anchor = this.ready = this.start = this.extension = null;
        this.slice = null;
        this.until = 0;
    }
    update(p, ms, net=false) {
        if (!p || !this.prev || ms <= this.prev.ms || ms-this.prev.ms > 180) this.reset();
        if (!p) return;
        p.ms = ms;
        const prev = this.prev ?? p;
        this.prev = p;
        if (ms < this.until) return;
        const a = this.anchor ??= p;
        const pose = stance(p);
        if (!this.ready) {
            if (stance(a)==="身前" && pose && pose!=="高位" && ms>a.ms &&
                (distance(a,p)>.12 || p.depth-a.depth>.15)) {
                this.ready = "身前";
            } else if (!pose || pose !== stance(a) || distance(a,p) > .2) {
                this.anchor = p;
                return;
            } else if (ms-a.ms >= 65) {
                this.ready = pose;
                this.anchor = p;
                return;
            } else return;
        }
        const dx = p.x-a.x, dy = p.y-a.y, forward = p.depth-a.depth;
        const elbow = Math.hypot(p.ex-a.ex,p.ey-a.ey);
        const extended = Math.hypot(p.x,p.y)-Math.hypot(a.x,a.y) > .18 || forward > .22;
        if (!this.start) {
            if (distance(p,a) < .13 && forward < .2) return;
            this.start = prev;
            this.peak = 0;
        }
        this.peak = Math.max(this.peak, distance(p,prev)*1000/Math.max(1,ms-prev.ms));
        const elapsed = ms-this.start.ms;
        const high = this.ready === "高位";
        if (elapsed > 440 || (!high && (p.y<-.35 || (a.ey-p.ey > .22 && p.ey < .34 && dy < -.24)))) {
            this.reset();
            this.prev = this.anchor = p;
            return;
        }
        if (elapsed < 55) return;
        let shot;
        if (high) {
            // The reach before a steep smash can look like a clear for one camera frame.
            const top = this.extension ?? a;
            const down = p.y-top.y;
            const downSpeed = down*1000/Math.max(1,ms-(this.extension?.ms ?? this.start.ms));
            const snap = down-(p.ey-top.ey);
            if (down > .5 && downSpeed >= 4.2 && snap>.2) shot = "杀球";
            else if (this.racketGestures && down>.26 && down<=.5 && this.peak>=4.2 &&
                snap>.15 && prev.y-top.y>.23 && Math.abs(p.y-prev.y)<.08) shot = "点杀";
            else if (elapsed >= 115 && down > .23 && downSpeed < 4.2 &&
                snap>.1 && (forward > .1 || elbow > .08 || this.extension)) shot = "吊球";
            else if (this.extension && ms-top.ms >= 85 && down < .2) shot = "高远";
            else if (!this.extension && ((dy < -.34 && extended && (elbow > .1 || forward > .22)) ||
                (forward > .46 && Math.abs(dy) < .28 && elbow > .12))) this.extension = p;
        } else {
            const sweep = dx-(p.ex-a.ex);
            const press = dy-(p.ey-a.ey);
            const thrust = forward-(p.ed-a.ed);
            const tuck = p.ey-a.ey > .07 && (a.ed-p.ed > .05 || Math.abs(a.ex)-Math.abs(p.ex) > .05);
            if (this.racketGestures && dy>.12 && Math.abs(sweep)>.1 && Math.abs(dx)>.13 && Math.abs(dx)<.46 && dy<.42) {
                if (!this.slice || Math.abs(dx)>Math.abs(this.slice.dx)) this.slice = {dx,dy};
            }
            if (this.slice && (this.slice.dx-dx)*Math.sign(this.slice.dx)>.1 && this.slice.dy-dy>.06) {
                shot = "搓球";
            } else if (this.slice && elapsed<230) return;
            else if (a.depth > .22 && tuck && Math.abs(sweep) > .18 && Math.abs(dy) < .32) {
                if (net) shot = "勾对角";
            }
            else if (this.racketGestures && dy>.38 && press>.22 && this.peak>=4.2 && Math.abs(dx)<.32) shot = "下压";
            else if (dy < -.48 && p.ey > .15 && (extended || Math.abs(dx) > .28)) shot = "挑球";
            else if ((Math.abs(dx) > .36 && Math.abs(sweep)>.18 && Math.abs(dy) < .33) ||
                (forward > .32 && thrust>.12 && elbow > .08 && Math.abs(dy) < .28)) shot = "平推";
            else if (elapsed >= 110 && this.peak < 4.2 &&
                ((dy > .26 && press>.12) || (forward > .2 && thrust>.08 && elbow > .06))) shot = "轻放";
        }
        if (!shot) return;
        const direction = shot==="搓球" ? -Math.sign(this.slice.dx) : Math.abs(dx)<.28 ? 0 : -Math.sign(dx);
        this.reset();
        this.until = ms+260;
        return {shot, direction};
    }
}

// The same gesture has different outcomes in the back court, at the net and on serve.
function swipePath(shot,direction,left) {
    const side = direction || (left ? -1 : 1);
    const aim = direction*.08;
    switch (shot) {
        case "杀球": case "下压": return [[aim,.31]];
        case "点杀": return [[aim*.5,.11]];
        case "高远": case "挑球": return [[aim,-.31]];
        case "平推": return [[side*.29,0]];
        case "勾对角": return [[side*.105,0]];
        case "吊球": case "轻放": return [[0,0]];
        case "搓球": return [[side*.18,.08],[side*.04,.15]];
        default: throw new Error(`不支持的动作：${shot}`);
    }
}

function sendStroke(court,swing,left) {
    const rect = court.getBoundingClientRect();
    const size = Math.min(rect.width,rect.height);
    const x = rect.left+rect.width*.5, y = rect.top+rect.height*.55;
    if (document.hidden || document.elementFromPoint(x,y)!==court) return false;
    const dispatch = (type,dx,dy) => court.dispatchEvent(new PointerEvent(type,{
        bubbles:true,cancelable:true,pointerType:"mouse",pointerId:1,isPrimary:true,
        button:type==="pointermove" ? -1 : 0,buttons:type==="pointerup" ? 0 : 1,
        clientX:x+dx*size,clientY:y+dy*size
    }));
    const path = swipePath(swing.shot,swing.direction,left);
    dispatch("pointerdown",0,0);
    let x0=0,y0=0;
    for (const [dx,dy] of path) {
        for (let i=1;i<=5;i++) dispatch("pointermove",x0+(dx-x0)*i/5,y0+(dy-y0)*i/5);
        x0=dx; y0=dy;
    }
    dispatch("pointerup",x0,y0);
    return true;
}

const court = document.querySelector("canvas#court");
if (!court || document.getElementById("shuttle-controller")) return;
const host = document.createElement("div");
host.id = "shuttle-controller";
host.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483646";
const shadow = host.attachShadow({mode:"open"});
shadow.innerHTML = `<style>
div{font:13px system-ui;color:white;background:#102231ed;border-radius:14px;padding:8px}
button{font:600 14px system-ui;color:#102231;background:#83f5cf;border:0;border-radius:9px;padding:8px;cursor:pointer}
output{display:block;max-width:180px;margin-top:4px} video{width:145px;transform:scaleX(-1);display:block}
[hidden]{display:none}
</style><div><video muted playsinline hidden></video>
<button>开启体感</button> <button>右手</button><output>单人 · 请选择智能跑位</output></div>`;
document.body.append(host);
const [toggle,hand] = shadow.querySelectorAll("button");
const video = shadow.querySelector("video"), status = shadow.querySelector("output");
const detector = new Detector(true);
let current, left=false, feedbackUntil=0, dragging=false;
const show = text => status.textContent=text;
function stop(text) {
    const previous = current;
    current = null;
    previous?.worker?.terminate();
    previous?.stream?.getTracks().forEach(t=>t.stop());
    video.srcObject=null;
    video.hidden=true;
    toggle.textContent="开启体感";
    detector.reset();
    feedbackUntil=0;
    show(text);
}
function handle(poses,ms) {
    if (dragging || document.hidden || !document.querySelector("#home[hidden]") ||
        !document.querySelector("#hud:not([hidden])") || document.querySelector("#guide:not([hidden])")) {
        detector.reset();
        show("请进入比赛，松开鼠标");
        return;
    }
    const p = arm(poses[0],left,video.videoWidth/video.videoHeight);
    const swing = detector.update(p,ms,true);
    if (swing) {
        show(sendStroke(court,swing,left) ? `已划动 · ${swing.shot}` : "球场被遮挡，请继续比赛");
        feedbackUntil=ms+750;
    } else if (ms>=feedbackUntil) {
        show(!p ? "请让双肩、肘腕入镜" : detector.ready==="高位" ? "高位架拍" : "身前直接挥 · 高球先架拍");
    }
}
async function start() {
    const session = current = {};
    toggle.textContent="关闭体感";
    show("请允许摄像头访问");
    const fail = error => {
        if (session!==current) return;
        console.error("Shuttle Motion",error);
        stop(error.name==="NotAllowedError" ? "请允许相机权限" : "体感启动或识别失败，请检查相机和网络");
    };
    try {
        const stream = await navigator.mediaDevices.getUserMedia({video:{
            facingMode:"user",width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}
        },audio:false});
        if (session!==current) return stream.getTracks().forEach(t=>t.stop());
        session.stream=stream;
        stream.getVideoTracks()[0].onended=()=>fail(new Error("Camera disconnected"));
        video.srcObject=stream;
        await video.play();
        if (session!==current) return;
        video.hidden=false;
        show("正在加载姿态模型…");
        const url = URL.createObjectURL(new Blob([workerSource],{type:"text/javascript"}));
        try {
            session.worker=new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }
        const worker=session.worker;
        worker.onerror=fail;
        const capture = async () => {
            if (session!==current) return;
            try {
                const ms=performance.now();
                const frame=await createImageBitmap(video);
                if (session!==current) return frame.close();
                worker.postMessage({frame,ms},[frame]);
            } catch (error) { fail(error); }
        };
        worker.onmessage=({data})=>{
            if (session!==current) return;
            if (data.error) return fail(new Error(data.error));
            if (data.poses) handle(data.poses,data.ms);
            if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(capture);
            else requestAnimationFrame(capture);
        };
        worker.postMessage({players:1,delegate:"CPU",model:modelUrl});
    } catch (error) { fail(error); }
}
toggle.onclick=()=>current ? stop("体感已关闭") : start();
hand.onclick=()=>{
    left=!left;
    hand.textContent=left ? "左手" : "右手";
    detector.reset();
};
court.addEventListener("pointerdown",event=>{ if (event.isTrusted) dragging=true; });
for (const type of ["pointerup","pointercancel","blur"]) window.addEventListener(type,()=>dragging=false);
window.addEventListener("pagehide",()=>stop("体感已关闭"));

})();
