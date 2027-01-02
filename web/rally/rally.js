import {MotionInput, duelGap} from "./motion.js?v=zones";
import {postMotion} from "./phone-link.js";

const $ = id => document.getElementById(id);
const frame = $("game"), video = document.querySelector("video");
const preview = $("preview"), canvas = $("arms"), pen = canvas.getContext("2d");
const motion = new MotionInput();
const hands = [false,false];
const sides = [1,-1];
const colors = ["#64dcff","#ff9d7c"];
const actionLabels = {高远:"高远球",挑球:"挑球",杀球:"杀球",平推:"平抽／推球",吊球:"吊球",轻放:"轻放",勾对角:"勾对角"};
const shots = {高远:"CLEAR",挑球:"LIFT",杀球:"SMASH",平推:"PUSH",吊球:"SOFT",轻放:"SOFT",勾对角:"CROSS"};
const feedback = {already:"本拍已接收",waiting:"等对手出球",timing:"请等来球再挥拍",
    "off-turn":"未轮到你","no-game":"请先在球场开始比赛",unsupported:"请使用单打或自由练习",blocked:"球场暂不接收挥拍"};
let duel = false, camera, loaded = false;
const hostKey = new URLSearchParams(location.hash.slice(1)).get("host");
let phones;
const status = text => { if ($("status").textContent!==text) $("status").textContent=text; };
const game = () => frame.contentWindow;

function drawArms(arms) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const w = Math.round(width*devicePixelRatio), h = Math.round(height*devicePixelRatio);
    if (canvas.width!==w) canvas.width = w;
    if (canvas.height!==h) canvas.height = h;
    pen.setTransform(w/width,0,0,h/height,0,0);
    pen.clearRect(0,0,width,height);
    if (duel) {
        const middle = width/2, gap = width*duelGap;
        pen.fillStyle = "#071321b3";
        pen.fillRect(middle-gap/2,0,gap,height);
        pen.strokeStyle = "#ffffffdf";
        pen.lineWidth = 1.5;
        pen.beginPath();
        pen.moveTo(middle,0);
        pen.lineTo(middle,height);
        pen.stroke();
    }
    for (const [i,{points}] of arms.entries()) {
        pen.fillStyle = pen.strokeStyle = colors[i];
        if (!points) continue;
        const joint = points.map(p=>[(1-p.x)*width,p.y*height]);
        pen.lineWidth = 2.5;
        pen.lineJoin = "round";
        pen.beginPath();
        pen.moveTo(...joint[0]);
        for (const p of joint.slice(1)) pen.lineTo(...p);
        pen.stroke();
        for (const [x,y] of joint) {
            pen.beginPath();
            pen.arc(x,y,3,0,2*Math.PI);
            pen.fill();
        }
    }
    if (duel) {
        pen.font = "bold 11px system-ui";
        pen.textAlign = "center";
        for (const [i,color] of colors.entries()) {
            const x = width*(i===0 ? .225 : .775);
            pen.fillStyle = "#071321e0";
            pen.fillRect(x-22,3,44,16);
            pen.fillStyle = color;
            pen.fillText(i===0 ? "P1 左侧" : "P2 右侧",x,15);
        }
    }
}

function showAction(i,shot,result) {
    const detail = result.startsWith("queued:") ? result.slice(7) : feedback[result] ?? result;
    $(`motion${i+1}`).textContent = `P${i+1} 识别：${actionLabels[shot]} · 球场：${detail}`;
}

function stop(text) {
    const session = camera;
    camera = null;
    session?.worker?.terminate();
    session?.stream?.getTracks().forEach(track=>track.stop());
    video.srcObject = null;
    preview.hidden = $("motions").hidden = true;
    motion.reset();
    if (loaded) game().shuttleMotionEnable(false);
    $("camera").textContent = "开启体感";
    status(text);
}

function open(twoPlayers,afterLoad) {
    const reopen = !afterLoad && !!camera;
    stopPhones();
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
            "开启体感后，P1 站镜像左边，P2 站右边，避开中间隔带" : "在原版球场开始比赛，再开启体感");
        if (ready && afterLoad) afterLoad();
        else if (ready && reopen) start();
    };
    frame.src = "./game/index.html?web" + (duel ? "&duel" : "");
}

function onFrame(session, data) {
    const {ms} = data;
    const players = duel ? hands : [hands[0]];
    const bridge = game();
    const arms = motion.frame(data,video.videoWidth/video.videoHeight,players,
        players.map((_,i)=>bridge.shuttleMotionAtNet(sides[i])));
    drawArms(arms);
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
    if (session.pending) {
        const result = bridge.shuttleMotionResult();
        if (result) {
            showAction(0,session.pending,result);
            session.pending = null;
        }
    }
    for (const [i,arm] of arms.entries()) {
        bridge.shuttleMotionOverhead(arm.high,sides[i]);
        if (!arm.swing || document.hidden) continue;
        const {shot,direction} = arm.swing;
        if (duel && (!session.ready || ms<session.playAt)) {
            showAction(i,shot,"尚未开球");
            continue;
        }
        const result = bridge.shuttleMotionSwing(shots[shot],direction,sides[i]);
        if (!duel) session.pending = result==="waiting" ? shot : null;
        showAction(i,shot,result);
    }
    status(arms.map((arm,i)=>`P${i+1} ${arm.phase}`).join("　·　"));
}

async function start() {
    if (!loaded || camera) return;
    stopPhones();
    const session = camera = {};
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
        preview.hidden = $("motions").hidden = false;
        $("motion1").textContent = "P1 等待识别动作";
        $("motion2").textContent = "P2 等待识别动作";
        $("motion2").hidden = !duel;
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

function stopPhones() {
    const session = phones;
    if (!session) return;
    phones = null;
    session.abort.abort();
    if (session.room) postMotion("close",hostKey,{room:session.room}, {signal:AbortSignal.timeout(2500),keepalive:true})
        .catch(error=>console.error("Close phone room",error));
    $("pairing").hidden = $("motions").hidden = true;
    $("phones").textContent = "手机体感";
    if (loaded) game().shuttleMotionEnable(false);
}

async function startPhones() {
    stop("正在创建手机手柄配对…");
    const session = phones = {abort:new AbortController(),ready:false};
    const request = (name,data) => postMotion(name,hostKey,data,{
        signal:AbortSignal.any([session.abort.signal,AbortSignal.timeout(12000)])
    });
    $("phones").textContent = "关闭手机体感";
    try {
        const {codes,room} = await request("open");
        if (phones!==session) return;
        session.room = room;
        $("pairing").querySelectorAll("img").forEach((img,i)=>{ img.src=codes[i]; });
        $("pairing").hidden = $("motions").hidden = $("motion2").hidden = false;
        const bridge = game();
        bridge.shuttleMotionEnable(true);
        for (const i of [1,2]) $(`motion${i}`).textContent = `P${i} 等待挥拍`;
        while (phones===session) {
            const {ready,events} = await request("poll",{room});
            if (phones!==session) return;
            if (ready.length!==2) throw new Error("房间已关闭，请重新配对");
            const both = ready.every(Boolean);
            if (both!==session.ready) {
                bridge.shuttleMotionPlayers(both);
                session.playAt = performance.now()+3000;
                session.ready = both;
            }
            $("pairing").hidden = both;
            status(ready.map((connected,i)=>`P${i+1} ${connected ? "已连接" : "待扫码连接"}`).join("　·　"));
            if (!both || document.hidden || performance.now()<session.playAt) continue;
            for (const {player,shot,direction} of events) {
                showAction(player,shot,bridge.shuttleMotionSwing(shots[shot],direction,sides[player]));
            }
        }
    } catch (error) {
        if (phones===session) {
            console.error("Phone room",error);
            stopPhones();
            status(`手机体感连接失败：${error.message}`);
        }
    }
}

$("phones").hidden = !hostKey || !isSecureContext;
$("phones").onclick = () => {
    if (phones) {
        stopPhones();
        status("手机体感已关闭");
    } else if (loaded && duel) startPhones();
    else if (loaded) open(true,startPhones);
};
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
window.addEventListener("pagehide",()=>{
    stopPhones();
    stop("体感已关闭");
});
open(false);
