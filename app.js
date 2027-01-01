import {arena} from "./arena.js?v=court2";
import {Match, sides} from "./match.js?v=court2";
import {Detector, arm, slots} from "./motion.js?v=arena";

const $ = id => document.getElementById(id);
const court = $("court");
const colors = ["#63e9ff","#ff956d"];
const video = document.querySelector("video");
const preview = document.querySelector("aside");
const overlay = $("arms").getContext("2d");
const detectors = [new Detector(),new Detector()];
const left = [false,false];
let duel = false, camera = null, game = new Match(false), paused = false;
let delegate = "CPU";
let frames = 0, samples = 0, latency = 0, start = performance.now();
const status = text => $("status").textContent = text;

let render;
try {
    render = arena(court);
} catch (error) {
    $("cue").textContent = "3D 球场启动失败，请启用 WebGL 2 或更换浏览器";
    throw error;
}
let last = start, audio, feedbackUntil = 0;
function sound(event) {
    if (!audio || audio.state !== "running") return;
    const osc = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    const pitch = event.shot==="smash" ? 1240 : event.shot==="hairpin" ? 570 : 850;
    osc.frequency.setValueAtTime(pitch,now);
    osc.frequency.exponentialRampToValueAtTime(180,now+.08);
    gain.gain.setValueAtTime(.085,now);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.1);
    osc.connect(gain).connect(audio.destination);
    osc.start(); osc.stop(now+.11);
}
document.addEventListener("pointerdown",() => {
    if (window.AudioContext) audio = new AudioContext();
},{once:true});
function hold(now) {
    if (paused) return "已暂停";
    if (!camera) return "";
    if (!camera.delegate) return "正在加载体感…";
    if (!camera.ready) return duel ? "左 P1 · 右 P2，请分开站稳" : "请让肩、肘、腕入镜";
    const countdown = Math.ceil((camera.ready-now)/1000);
    return countdown>0 ? `准备 ${countdown}` : "";
}
function input(i,gesture,direction=0) {
    const now = performance.now();
    if (hold(now)) return;
    const result = game.input(i,gesture,direction);
    $("feedback").textContent = `P${i+1} ${gesture} · ${result}`;
    feedbackUntil = now + (result==="等待电脑出球" ? 440 : 1250);
}
function animate(now) {
    const message = hold(now);
    const dt = message ? 0 : Math.max(0,Math.min(.095,(now-last)/1000))*.8;
    last = now;
    if (now>=feedbackUntil && $("feedback").textContent) $("feedback").textContent="";
    game.advance(dt);
    for (const event of game.events) {
        if (event.kind==="hit") sound(event);
        if (event.kind==="serve-ready") $("feedback").textContent="";
    }
    render(game,dt,left,now-start>=1000 ? frames*1000/(now-start) : 0);
    const {near,far} = game.state.score;
    const labels = {score:`P1　${near} : ${far}　${game.names.far}`,cue:message || game.cue,
        hit:game.lastHit,rally:`${game.state.rallyHits} 拍`};
    for (const [id,value] of Object.entries(labels)) if ($(id).textContent !== value) $(id).textContent=value;
    frames++;
    if (now-start >= 1000) {
        const rate = n => Math.round(n*1000/(now-start));
        $("fps").textContent = `画面 ${rate(frames)} FPS` + (camera?.delegate ?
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
        const swing = detector.update(p,ms,game.atNet(i));
        game.players[sides[i]].high = detector.ready === "高位";
        if (!p) return `P${i+1} 请入镜`;
        overlay.strokeStyle = colors[i];
        overlay.lineWidth = 5;
        overlay.beginPath();
        for (const point of p.points) overlay.lineTo(point.x*320,point.y*240);
        overlay.stroke();
        if (swing) input(i,swing.shot,swing.direction);
        const phase = detector.ready ? detector.ready+(detector.start ? "挥拍" : "架拍") :
            (ms < detector.until ? "收拍" : "等待架拍");
        return `P${i+1} ${phase}`;
    });
    status(feedback.join("　·　"));
}

function stopCamera(text) {
    camera?.worker?.terminate();
    camera?.stream?.getTracks().forEach(track => track.stop());
    camera = null;
    for (const player of Object.values(game.players)) if (player) player.high = false;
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
        if (game.state.phase==="rally") setPaused(true);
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

function setPaused(value) {
    paused = value;
    $("pause").textContent = paused ? "继续" : "暂停";
}
const settings = document.querySelector("dialog");
let resumeAfterSettings = false;
$("settings").onclick = () => {
    resumeAfterSettings = !paused;
    setPaused(true);
    settings.showModal();
};
settings.onclose = () => {
    if (resumeAfterSettings && !document.hidden) setPaused(false);
};
function openCourt(twoPlayers) {
    const reopen = !!camera && twoPlayers!==duel;
    if (reopen) stopCamera("切换模式");
    duel = twoPlayers;
    game = new Match(duel,$("difficulty").value);
    detectors.forEach(d => d.reset());
    setPaused(settings.open);
    $("feedback").textContent="";
    $("difficulty").hidden=duel;
    $("solo").setAttribute("aria-pressed",String(!duel));
    $("duel").setAttribute("aria-pressed",String(duel));
    $("hand2").hidden = !duel;
    $("help").textContent = duel ? "镜像左 P1 近场 · 右 P2 远场 · 先得 7 分" : "单人对战电脑 · 先得 7 分";
    if (reopen) startCamera();
}
$("restart").onclick = () => openCourt(duel);
$("difficulty").onchange = () => openCourt(false);
$("pause").onclick = () => setPaused(!paused);
document.addEventListener("visibilitychange",() => { if (document.hidden) setPaused(true); });
const keys = ["a","s","d","f","g","h","j","k","l",";","'","/"];
const shots = ["挑球","平推","高远","杀球","吊球","勾对角"];
window.addEventListener("keydown",event => {
    if (settings.open || event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.target.tagName==="SELECT") return;
    const index = keys.indexOf(event.key.toLowerCase());
    if (index>=0) input(index<6 ? 0 : 1,shots[index%6]);
    else if (event.key===" " || event.key==="Enter") {
        event.preventDefault();
        input(event.key===" " ? 0 : 1,"挑球");
    }
});
court.onclick = event => {
    if (game.state.phase==="over") return openCourt(duel);
    const x = event.offsetX/court.clientWidth;
    input(duel && x>.5 ? 1 : 0,"挑球");
};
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
        game.players[sides[i]].high = false;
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
