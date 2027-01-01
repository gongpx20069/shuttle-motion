import {prepareCourt, loadApp, clearCourt} from "./court.js";
import {Detector, arm, slots} from "./motion.js";

const $ = id => document.getElementById(id);
const court = $("court");
const colors = ["#63e9ff","#ff956d"];
const strokes = {挑球:"LIFT",平推:"PUSH",高远:"CLEAR",杀球:"SMASH",轻放:"SOFT"};
const video = document.querySelector("video");
const preview = document.querySelector("aside");
const overlay = $("arms").getContext("2d");
const detectors = [new Detector(),new Detector()];
const left = [false,false];
let duel = false, camera = null, bridge = null;
let delegate = "CPU";
let frames = 0, samples = 0, latency = 0, start = performance.now();
const status = text => $("status").textContent = text;

function syncMotion() {
    bridge?.shuttleMotionEnable(!!camera);
    if (!camera) return;
    if (duel) bridge?.shuttleMotionPlayers(!!camera.ready);
    detectors.forEach((d,i) => bridge?.shuttleMotionOverhead(d.ready === "高位",i ? -1 : 1));
}
function animate(now) {
    frames++;
    if (now-start >= 1000) {
        const rate = n => Math.round(n*1000/(now-start));
        $("fps").textContent = `页面 ${rate(frames)} FPS` + (camera?.delegate ?
            ` · ${camera.delegate} 识别 ${rate(samples)} FPS · ${samples ? Math.round(latency/samples)+" ms" : "等待画面"}` : "");
        frames = samples = latency = 0;
        start = now;
    }
    requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

function processPoses({poses, ms}) {
    samples++;
    latency += performance.now()-ms;
    const arms = slots(poses,duel).map((p,i) => arm(p,left[i],video.videoWidth/video.videoHeight));
    overlay.clearRect(0,0,320,240);
    if (duel) {
        overlay.fillStyle = "#ffffffaa";
        overlay.fillRect(159,0,2,240);
        const wasReady = !!camera.ready;
        if (arms.every(Boolean)) {
            camera.seen = ms;
            camera.since ??= ms;
            if (ms-camera.since >= 500) camera.ready = true;
        } else if (!camera.ready || ms-camera.seen >= 500) {
            camera.since = null;
            camera.ready = false;
        }
        if (wasReady !== !!camera.ready) bridge?.shuttleMotionPlayers(camera.ready);
    }
    const feedback = arms.map((p,i) => {
        const detector = detectors[i];
        const side = i ? -1 : 1;
        const overhead = detector.ready === "高位";
        const swing = detector.update(p,ms);
        if (overhead !== (detector.ready === "高位")) bridge?.shuttleMotionOverhead(!overhead,side);
        if (!p) return `P${i+1} 请入镜`;
        overlay.strokeStyle = colors[i];
        overlay.lineWidth = 5;
        overlay.beginPath();
        for (const point of p.points) overlay.lineTo(point.x*320,point.y*240);
        overlay.stroke();
        if (swing && bridge) {
            const reply = bridge.shuttleMotionSwing(strokes[swing.shot],swing.direction,side);
            if (reply.startsWith("queued:")) {
                camera.result = `P${i+1} ${reply.slice(7)}`;
                camera.resultUntil = ms+950;
            }
        }
        return `P${i+1} ${swing?.shot ?? detector.ready ?? (ms < detector.until ? "收拍" : "等待架拍")}`;
    });
    status(ms < camera.resultUntil ? camera.result : feedback.join("　·　"));
}

function stopCamera(text) {
    camera?.worker?.terminate();
    camera?.stream?.getTracks().forEach(track => track.stop());
    camera = null;
    syncMotion();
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
    syncMotion();
    $("camera").textContent = "关闭体感";
    status("请允许相机访问，首次开启需加载模型…");
    const fail = error => {
        if (camera !== session) return;
        console.error(error);
        stopCamera(error.name === "NotAllowedError" ? "请在网站权限中允许相机，或用键盘玩。" :
            "相机或模型加载失败，请检查摄像头和网络，或用键盘玩。");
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
        worker.postMessage({players:duel ? 2 : 1,delegate});
    } catch (error) { fail(error); }
}

function showSetup(text) {
    bridge = null;
    stopCamera("");
    $("setup").hidden = false;
    $("progress").textContent = text;
    $("choose").disabled = false;
    court.hidden = $("camera").hidden = document.querySelector("nav").hidden = document.querySelector("section").hidden = true;
    court.removeAttribute("src");
    $("help").textContent = "";
}
function openCourt(twoPlayers) {
    const reopen = !!camera || twoPlayers;
    if (camera) stopCamera("切换模式");
    bridge = null;
    duel = twoPlayers;
    $("setup").hidden = true;
    court.hidden = $("camera").hidden = document.querySelector("nav").hidden = document.querySelector("section").hidden = false;
    $("solo").setAttribute("aria-pressed",String(!duel));
    $("duel").setAttribute("aria-pressed",String(duel));
    $("hand2").hidden = !duel;
    $("help").textContent = duel ? "镜像左 P1 近场 · 右 P2 远场 · 两人站稳后倒数 3 秒" : "进入单打或自由练习，再开启体感。也可以直接使用鼠标。";
    court.src = "./rally21/index.html" + (duel ? "?duel" : "");
    if (reopen) startCamera();
}
court.onload = () => {
    if (court.hidden || court.contentWindow.location.href === "about:blank") return;
    const win = court.contentWindow;
    if (win.location.pathname.endsWith("/exit-duel")) return openCourt(false);
    if (typeof win.shuttleMotionSwing !== "function") return showSetup("游戏启动失败，请重新选择 APK 或刷新页面。");
    bridge = win;
    syncMotion();
};
function setupError(error) {
    console.error(error);
    showSetup(error.message);
}
$("choose").onclick = () => $("apk").click();
$("apk").onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    $("choose").disabled = true;
    $("progress").textContent = "正在本机校验并加载球场…";
    try {
        await loadApp(file);
        openCourt(false);
    } catch (error) { setupError(error); }
};
$("clear").onclick = async () => {
    try {
        await clearCourt();
        showSetup("本地球场已清除。");
    } catch (error) { setupError(error); }
};
prepareCourt().then(ready => {
    if (ready) openCourt(false);
    else showSetup("仅在此浏览器保存球场，之后可以直接打开。");
}).catch(error => {
    setupError(error);
    $("choose").disabled = true;
});
$("camera").onclick = () => camera ? stopCamera("体感已关闭，可用键盘继续。") : startCamera();
$("delegate").onclick = () => {
    delegate = delegate === "CPU" ? "GPU" : "CPU";
    $("delegate").textContent = `识别：${delegate}`;
    if (camera) {
        stopCamera("切换识别处理器");
        startCamera();
    }
};
$("solo").onclick = () => duel && openCourt(false);
$("duel").onclick = () => !duel && openCourt(true);
$("preview").onclick = () => {
    preview.hidden = !preview.hidden;
    $("preview").textContent = preview.hidden ? "显示预览" : "隐藏预览";
};
for (let i=0;i<2;i++) {
    const button = $("hand"+(i+1));
    button.onclick = () => {
        left[i] = !left[i];
        detectors[i].reset();
        bridge?.shuttleMotionOverhead(false,i ? -1 : 1);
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
window.addEventListener("pagehide", () => stopCamera("体感已关闭"));
