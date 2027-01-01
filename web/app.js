import {Match, renderer, colors, shots} from "./game.js";
import {Detector, arm, slots} from "./motion.js";

const $ = id => document.getElementById(id);
const draw = renderer($("court"));
const video = document.querySelector("video");
const preview = document.querySelector("aside");
const overlay = $("arms").getContext("2d");
const detectors = [new Detector(),new Detector()];
const left = [false,false];
let game = new Match(false);
let paused = false, camera = null;
let delegate = "CPU";
let frames = 0, samples = 0, latency = 0, last = performance.now(), start = last;
const status = text => $("status").textContent = text;

function message() {
    if (paused) return "已暂停";
    if (!camera) return "";
    if (!camera.delegate) return "正在准备体感…";
    if (!camera.ready) return game.duel ? "镜像左 P1 · 右 P2，请分开站稳" : "请让肩、肘、腕入镜";
    const seconds = Math.ceil((camera.ready-performance.now())/1000);
    return seconds > 0 ? `准备 ${seconds}` : "";
}
function animate(now) {
    const hold = message();
    if (!hold) game.update(Math.min(.06,(now-last)/1000), detectors.map(d => d.ready === "高位"));
    draw(game,hold);
    frames++;
    if (now-start >= 1000) {
        const rate = n => Math.round(n*1000/(now-start));
        $("fps").textContent = `画面 ${rate(frames)} FPS` + (camera?.delegate ?
            ` · ${camera.delegate} 识别 ${rate(samples)} FPS · ${samples ? Math.round(latency/samples)+" ms" : "等待画面"}` : "");
        frames = samples = latency = 0;
        start = now;
    }
    last = now;
    requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

function processPoses({poses, ms}) {
    samples++;
    latency += performance.now()-ms;
    const arms = slots(poses,game.duel).map((p,i) => arm(p,left[i],video.videoWidth/video.videoHeight));
    overlay.clearRect(0,0,320,240);
    if (game.duel) {
        overlay.fillStyle = "#ffffffaa";
        overlay.fillRect(159,0,2,240);
    }
    if (arms.every(Boolean)) {
        camera.seen = ms;
        camera.since ??= ms;
        if (!camera.ready && ms-camera.since >= 500) camera.ready = performance.now()+3000;
    } else if (!camera.ready || ms-camera.seen >= 500) {
        camera.since = camera.ready = null;
    }
    const feedback = arms.map((p,i) => {
        const detector = detectors[i];
        const swing = detector.update(p,ms);
        if (!p) return `P${i+1} 请入镜`;
        overlay.strokeStyle = colors[i];
        overlay.lineWidth = 5;
        overlay.beginPath();
        for (const point of p.points) overlay.lineTo(point.x*320,point.y*240);
        overlay.stroke();
        if (swing && !message()) game.input(i,swing.shot,swing.direction);
        return `P${i+1} ${swing?.shot ?? detector.ready ?? (ms < detector.until ? "收拍" : "等待架拍")}`;
    });
    status(feedback.join("　·　"));
}

function stopCamera(text) {
    camera?.worker?.terminate();
    camera?.stream?.getTracks().forEach(track => track.stop());
    camera = null;
    samples = latency = 0;
    $("fps").textContent = "";
    video.srcObject = null;
    preview.hidden = $("preview").hidden = true;
    $("camera").textContent = "开启体感";
    detectors.forEach(d => d.reset());
    status(text);
}

async function startCamera() {
    const session = {};
    camera = session;
    $("camera").textContent = "关闭体感";
    status("请允许相机访问，首次开启需加载模型…");
    const fail = error => {
        if (camera !== session) return;
        console.error(error);
        stopCamera(error.name === "NotAllowedError" ? "请在网站权限中允许相机，或用键盘玩。" :
            "相机或模型加载失败，请检查摄像头和网络，或用键盘玩。");
        if (game.phase === "flight") setPaused(true);
    };
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:30},facingMode:"user"},audio:false
        });
        if (camera !== session) {
            stream.getTracks().forEach(t => t.stop());
            return;
        }
        session.stream = stream;
        stream.getVideoTracks()[0].onended = () => fail(new Error("Camera disconnected"));
        video.srcObject = stream;
        await video.play();
        if (camera !== session) return;
        preview.hidden = $("preview").hidden = false;
        $("preview").textContent = "隐藏预览";
        const worker = session.worker = new Worker("./worker.js");
        worker.onerror = fail;
        // Request the next frame only after the previous inference has returned.
        const capture = async () => {
            if (camera !== session) return;
            try {
                const ms = performance.now();
                const frame = await createImageBitmap(video);
                if (camera !== session) return frame.close();
                worker.postMessage({frame,ms},[frame]);
            } catch (error) { fail(error); }
        };
        worker.onmessage = ({data}) => {
            if (camera !== session) return;
            if (data.error) return fail(new Error(data.error));
            if (data.delegate) {
                session.delegate = data.delegate;
                if (delegate !== data.delegate) {
                    delegate = data.delegate;
                    $("delegate").textContent = `识别：${delegate}`;
                    status("GPU 不可用，已切换为 CPU");
                }
            }
            else processPoses(data);
            if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(capture);
            else requestAnimationFrame(capture);
        };
        worker.postMessage({players:game.duel ? 2 : 1,delegate});
    } catch (error) { fail(error); }
}

function setPaused(value) {
    paused = value;
    $("pause").textContent = paused ? "继续" : "暂停";
}
function restart(duel) {
    const reopen = camera && duel !== game.duel;
    if (reopen) stopCamera("切换模式");
    game = new Match(duel);
    setPaused(false);
    $("solo").setAttribute("aria-pressed",String(!duel));
    $("duel").setAttribute("aria-pressed",String(duel));
    $("hand2").hidden = !duel;
    $("help").textContent = duel ? "左 P1 近场 · 右 P2 远场 · 键盘空格 / 回车" : "单人对战电脑 · 先得 7 分获胜";
    if (reopen) startCamera();
}
$("camera").onclick = () => camera ? stopCamera("体感已关闭，可用键盘继续。") : startCamera();
$("delegate").onclick = () => {
    delegate = delegate === "CPU" ? "GPU" : "CPU";
    $("delegate").textContent = `识别：${delegate}`;
    if (camera) {
        stopCamera("切换识别处理器");
        startCamera();
    }
};
$("solo").onclick = () => game.duel && restart(false);
$("duel").onclick = () => !game.duel && restart(true);
$("restart").onclick = () => restart(game.duel);
$("pause").onclick = () => setPaused(!paused);
$("preview").onclick = () => {
    preview.hidden = !preview.hidden;
    $("preview").textContent = preview.hidden ? "显示预览" : "隐藏预览";
};
for (let i=0;i<2;i++) {
    const button = $("hand"+(i+1));
    button.onclick = () => {
        left[i] = !left[i];
        detectors[i].reset();
        button.textContent = `P${i+1} ${left[i] ? "左手" : "右手"}`;
    };
}
$("fullscreen").onclick = async () => {
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch (error) {
        console.error(error);
        status("浏览器未允许全屏，请尝试 F11。");
    }
};
document.onfullscreenchange = () => $("fullscreen").textContent = document.fullscreenElement ? "退出全屏" : "全屏";
window.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    const index = ["a","s","d","f","g","j","k","l",";","'"," ","enter"].indexOf(key);
    if (index < 0) return;
    event.preventDefault();
    if (event.repeat || message()) return;
    game.input(index >= 10 ? index-10 : Math.floor(index/5),shots[index >= 10 ? 0 : index%5],0);
});
document.addEventListener("visibilitychange", () => {
    if (document.hidden) setPaused(true);
});
window.addEventListener("pagehide", () => stopCamera("体感已关闭"));
