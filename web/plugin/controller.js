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
