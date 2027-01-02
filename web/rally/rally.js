import {MotionInput} from "./motion.js";

const $ = id => document.getElementById(id);
const frame = $("game"), video = document.querySelector("video");
const motion = new MotionInput();
const hands = [false,false];
const sides = [1,-1];
const shots = {高远:"CLEAR",挑球:"LIFT",杀球:"SMASH",平推:"PUSH",吊球:"SOFT",轻放:"SOFT",勾对角:"CROSS"};
const feedback = {already:"本拍已接收",waiting:"等对手出球",timing:"请等来球再挥拍",
    "off-turn":"未轮到你","no-game":"请先在球场开始比赛",unsupported:"请使用单打或自由练习",blocked:"球场暂不接收挥拍"};
let duel = false, camera, loaded = false;
const status = text => { if ($("status").textContent!==text) $("status").textContent=text; };
const game = () => frame.contentWindow;

function stop(text) {
    const session = camera;
    camera = null;
    session?.worker?.terminate();
    session?.stream?.getTracks().forEach(track=>track.stop());
    video.srcObject = null;
    video.hidden = true;
    motion.reset();
    if (loaded) game().shuttleMotionEnable(false);
    $("camera").textContent = "开启体感";
    status(text);
}

function open(twoPlayers) {
    const reopen = !!camera;
    stop("正在加载原版球场…");
    loaded = false;
    duel = twoPlayers;
    $("camera").disabled = true;
    $("solo").setAttribute("aria-pressed",String(!duel));
    $("duel").setAttribute("aria-pressed",String(duel));
    $("hand2").hidden = !duel;
    frame.onload = () => {
        const ready = typeof game().shuttleMotionSwing === "function";
        loaded = ready;
        $("camera").disabled = !ready;
        status(!ready ? "球场未加载，请刷新页面" : duel ?
            "开启体感后，镜像左侧 P1、右侧 P2" : "在原版球场开始比赛，再开启体感");
        if (ready && reopen) start();
    };
    frame.src = "./game/index.html?web" + (duel ? "&duel" : "");
}

function onFrame(session, data) {
    const {ms} = data;
    const players = duel ? hands : [hands[0]];
    const bridge = game();
    const arms = motion.frame(data,video.videoWidth/video.videoHeight,players,
        players.map((_,i)=>bridge.shuttleMotionAtNet(sides[i])));
    if (duel) {
        if (arms.every(arm=>session.ready ? arm.present : arm.points)) {
            session.lastSeen = ms;
            session.since ??= ms;
            if (!session.ready && ms-session.since>=500) {
                session.ready = true;
                session.playAt = performance.now()+3000;
                bridge.shuttleMotionPlayers(true);
            }
        } else if (!session.ready || ms-session.lastSeen>=500) {
            if (session.ready) bridge.shuttleMotionPlayers(false);
            session.since = null;
            session.ready = false;
        }
    }
    for (const [i,arm] of arms.entries()) {
        bridge.shuttleMotionOverhead(arm.high,sides[i]);
        if (!arm.swing || document.hidden || (duel && (!session.ready || ms<session.playAt))) continue;
        const {shot,direction} = arm.swing;
        const result = bridge.shuttleMotionSwing(shots[shot],direction,sides[i]);
        const detail = result.startsWith("queued:") ? result.slice(7) : feedback[result] ?? result;
        status(`P${i+1} ${shot} · ${detail}`);
        session.feedbackUntil = ms+850;
    }
    if (ms >= session.feedbackUntil) status(arms.map((arm,i)=>`P${i+1} ${arm.phase}`).join("　·　"));
}

async function start() {
    if (!loaded || camera) return;
    const session = camera = {feedbackUntil:0};
    $("camera").textContent = "关闭体感";
    status("请允许摄像头访问");
    const fail = error => {
        if (session!==camera) return;
        console.error("Motion camera",error);
        stop(error.name==="NotAllowedError" ? "未允许摄像头，请检查网站权限" : "体感启动或识别失败，请检查相机和网络");
    };
    try {
        const stream = await navigator.mediaDevices.getUserMedia({audio:false,
            video:{facingMode:"user",width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}}});
        if (session!==camera) return stream.getTracks().forEach(track=>track.stop());
        session.stream = stream;
        stream.getVideoTracks()[0].onended = () => fail(new Error("Camera disconnected"));
        video.srcObject = stream;
        await video.play();
        if (session!==camera) return;
        video.hidden = false;
        status("正在加载姿态模型…");
        const worker = session.worker = new Worker("./worker.js");
        worker.onerror = fail;
        const capture = async () => {
            if (session!==camera) return;
            try {
                const ms = performance.now();
                const image = await createImageBitmap(video);
                if (session!==camera) return image.close();
                worker.postMessage({frame:image,ms},[image]);
            } catch (error) { fail(error); }
        };
        worker.onmessage = ({data}) => {
            if (session!==camera) return;
            if (data.error) return fail(new Error(data.error));
            if (data.delegate) game().shuttleMotionEnable(true);
            else onFrame(session,data);
            if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(capture);
            else requestAnimationFrame(capture);
        };
        worker.postMessage({players:duel ? 2 : 1,delegate:"CPU"});
    } catch (error) { fail(error); }
}

$("solo").onclick = () => { if (duel) open(false); };
$("duel").onclick = () => { if (!duel) open(true); };
$("camera").onclick = () => camera ? stop("体感已关闭") : start();
for (const [i,side] of sides.entries()) {
    const button = $(`hand${i+1}`);
    button.onclick = () => {
        hands[i] = !hands[i];
        motion.reset(i);
        if (loaded) game().shuttleMotionOverhead(false,side);
        button.textContent = `P${i+1} ${hands[i] ? "左手" : "右手"}`;
    };
}
$("fullscreen").onclick = async () => {
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch (error) {
        console.error("Fullscreen unavailable",error);
        status("浏览器不支持此全屏方式");
    }
};
window.addEventListener("shuttle-motion-exit-duel",()=>open(false));
window.addEventListener("pagehide",()=>stop("体感已关闭"));
open(false);
