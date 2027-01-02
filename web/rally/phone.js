import {postMotion} from "./phone-link.js";
import {PhoneStroke} from "./sensor.js";

const key = new URLSearchParams(location.hash.slice(1)).get("key");
const button = document.querySelector("#connect");
const status = document.querySelector("#phone-status");
const last = document.querySelector("#last-stroke");
const show = text => status.textContent = text;
const supported = !!(key && isSecureContext && window.DeviceMotionEvent);
const needsPermission = typeof window.DeviceMotionEvent?.requestPermission==="function";
let session;

function showConnect() {
    button.textContent = needsPermission ? "允许动作权限" : "重新连接";
    button.hidden = false;
}

function stop(text) {
    const previous = session;
    session = null;
    if (previous) {
        clearInterval(previous.timer);
        window.removeEventListener("devicemotion",previous.motion);
    }
    showConnect();
    show(text);
}

async function connect() {
    if (session) return;
    const active = session = {};
    button.hidden = true;
    last.textContent = "";
    try {
        if (needsPermission && await DeviceMotionEvent.requestPermission()!=="granted") {
            if (session===active) stop("未允许动作传感器访问");
            return;
        }
        if (session!==active) return;
        const sensor = new PhoneStroke();
        let lastSample = 0, heartbeatPending = false;
        const started = performance.now();
        show("正在连接…");
        const send = async (shot) => {
            if (!shot && heartbeatPending) return;
            if (!shot) heartbeatPending = true;
            try {
                const {player} = await postMotion("phone",key,shot ? {shot,direction:0} : {},
                    {signal:AbortSignal.timeout(5000)});
                if (session!==active) return;
                active.player = player;
                button.textContent = "断开";
                button.hidden = false;
                show(`P${player} 已连接 · 请保持网页在前台`);
                if (shot) last.textContent = `识别：${shot}`;
            } catch (error) {
                if (session===active) stop(`连接中断：${error.message}`);
            } finally {
                if (!shot) heartbeatPending = false;
            }
        };
        active.motion = event => {
            const now = performance.now();
            const result = sensor.sample(event,now);
            if (!result.available) return;
            lastSample = now;
            if (!active.player) send();
            else if (result.shot) send(result.shot);
        };
        window.addEventListener("devicemotion",active.motion);
        active.timer = setInterval(()=>{
            const now = performance.now();
            if (now-(lastSample || started)>3500) stop("未收到传感器数据，请检查浏览器权限或设备支持");
            else if (active.player && now-lastSample<1500) send();
        },800);
    } catch (error) {
        if (session===active) stop(`传感器无法启动：${error.message}`);
    }
}
button.onclick = () => session ? stop("手机已断开") : connect();
if (!supported) show("请用支持动作传感器的手机浏览器打开 HTTPS 二维码");
else if (needsPermission) {
    showConnect();
    show("浏览器要求手动允许动作权限");
} else connect();
document.addEventListener("visibilitychange",()=>{ if (document.hidden && session) stop("手机已暂停，请回到网页后重连"); });
