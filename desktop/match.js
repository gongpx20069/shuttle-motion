import {postMotion} from "./phone-link.js";

const $ = id => document.getElementById(id);
const frame = $("game"), button = $("phones"), pairing = $("pairing");
const host = new URLSearchParams(location.hash.slice(1)).get("host");
const shots = {高远:"CLEAR",杀球:"SMASH",平推:"PUSH"};
const results = {already:"本拍已出",blocked:"尚未开球","off-turn":"未轮到你"};
let session;

function loadGame(duel) {
    return new Promise((resolve,reject) => {
        frame.onload = () => {
            const game = frame.contentWindow;
            if (typeof game.shuttleMotionSwing === "function") resolve(game);
            else reject(new Error("原版球场加载失败"));
        };
        frame.src = "./game/index.html?web" + (duel ? "&duel" : "");
    });
}

function stop() {
    const active = session;
    session = null;
    if (!active) return;
    active.abort.abort();
    active.game?.shuttleMotionEnable(false);
    if (active.room) postMotion("close",host,{room:active.room},{signal:AbortSignal.timeout(2500),keepalive:true})
        .catch(error=>console.error("关闭配对",error));
    pairing.hidden = true;
    $("last").textContent = "";
}

async function keyboard(message = "键鼠模式 · 在球场里选开始比赛") {
    stop();
    button.textContent = "双手机扫码";
    button.disabled = true;
    try {
        await loadGame(false);
        $("status").textContent = message;
    } catch (error) {
        console.error(error);
        $("status").textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

async function phones() {
    if (!host) {
        $("status").textContent = "双手机模式需要以可信 HTTPS 局域网模式启动 Desktop";
        return;
    }
    const active = session = {abort:new AbortController(),ready:false};
    const request = (path,data) => postMotion(path,host,data,{
        signal:AbortSignal.any([active.abort.signal,AbortSignal.timeout(12000)])
    });
    button.textContent = "返回键鼠";
    button.disabled = true;
    $("status").textContent = "正在准备双人球场…";
    try {
        const game = active.game = await loadGame(true);
        const {codes,room} = await request("open");
        if (active!==session) return;
        active.room = room;
        pairing.querySelectorAll("img").forEach((img,i)=>{ img.src=codes[i]; });
        pairing.hidden = false;
        button.disabled = false;
        game.shuttleMotionEnable(true);
        while (active===session) {
            const {ready,events} = await request("poll",{room});
            if (active!==session) return;
            const both = ready.every(Boolean);
            if (both!==active.ready) {
                game.shuttleMotionPlayers(both);
                active.playAt = performance.now()+3000;
                active.ready = both;
            }
            pairing.hidden = both;
            $("status").textContent = ready.map((connected,i)=>`P${i+1} ${connected ? "已连接" : "待扫码"}`).join("　·　");
            if (!both || document.hidden || performance.now()<active.playAt) continue;
            for (const {player,shot,direction} of events) {
                const result = game.shuttleMotionSwing(shots[shot],direction,player===0 ? 1 : -1);
                $("last").textContent = `P${player+1} ${shot} · ${results[result] ?? result.replace(/^queued:/,"")}`;
            }
        }
    } catch (error) {
        if (active!==session) return;
        console.error(error);
        await keyboard(`手机体感连接失败：${error.message} · 已返回键鼠`);
    }
}

button.onclick = () => session ? keyboard() : phones();
$("fullscreen").onclick = async () => {
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch (error) {
        console.error(error);
        $("status").textContent = "全屏未能启动";
    }
};
window.addEventListener("shuttle-motion-exit-duel",() => keyboard());
window.addEventListener("pagehide",stop);
keyboard();
