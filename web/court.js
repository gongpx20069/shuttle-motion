// Only run the exact published app: its WebView module has access to this origin.
const digest = "4964427efa612b8002e0bb67c99e57b51ae5c8dc87e201894b159822920b2361";
const cacheName = `shuttle-motion-${digest}`;
const types = {
    html:"text/html; charset=utf-8", js:"text/javascript", css:"text/css", json:"application/json",
    glb:"model/gltf-binary", woff2:"font/woff2", svg:"image/svg+xml", webp:"image/webp",
    jpg:"image/jpeg", txt:"text/plain; charset=utf-8"
};

export async function prepareCourt() {
    if (!navigator.serviceWorker || !window.caches) throw Error("请使用 HTTPS 和支持本地存储的浏览器。");
    const registration = await navigator.serviceWorker.register("./court-sw.js", {scope:"./rally21/"});
    const worker = registration.installing || registration.waiting || registration.active;
    if (worker.state !== "activated") {
        await new Promise((resolve,reject) => worker.addEventListener("statechange", () => {
            if (worker.state === "activated") resolve();
            if (worker.state === "redundant") reject(Error("球场加载器启动失败，请刷新重试。"));
        }));
    }
    const cache = await caches.open(cacheName);
    return !!await cache.match("./rally21/index.html");
}

export async function loadApp(file) {
    const wrongApp = "请选择官方 Shuttle Motion 0.6.1 发布版 APK。";
    if (file.size !== 59753059) throw Error(wrongApp);
    const bytes = await file.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if (Array.from(hash,b => b.toString(16).padStart(2,"0")).join("") !== digest) throw Error(wrongApp);

    // This pinned APK is a classic ZIP with no archive comment. Read its central
    // directory, not the sequential records (the signing block precedes it).
    const view = new DataView(bytes);
    const u16 = offset => view.getUint16(offset,true);
    const u32 = offset => view.getUint32(offset,true);
    const end = bytes.byteLength-22;
    if (u32(end) !== 0x06054b50) throw Error("无法读取安装包目录。");
    const decoder = new TextDecoder();
    const prefix = "assets/rally21/";
    const cache = await caches.open(cacheName);
    let entry;
    for (let pos=u32(end+16);pos<end;) {
        if (u32(pos) !== 0x02014b50) throw Error("安装包目录无效。");
        const name = decoder.decode(new Uint8Array(bytes,pos+46,u16(pos+28)));
        const local = u32(pos+42);
        const start = local+30+u16(local+26)+u16(local+28);
        const length = u32(pos+20), method = u16(pos+10);
        pos += 46+u16(pos+28)+u16(pos+30)+u16(pos+32);
        if (!name.startsWith(prefix) || name.endsWith("/")) continue;
        let body = new Blob([new Uint8Array(bytes,start,length)]).stream();
        if (method === 8) body = body.pipeThrough(new DecompressionStream("deflate-raw"));
        else if (method !== 0) throw Error("浏览器不支持该压缩格式。");
        const response = new Response(body,{headers:{"Content-Type":types[name.split(".").pop()]}});
        const path = name.slice(prefix.length);
        if (path === "index.html") entry = response;
        else await cache.put(`./rally21/${path}`,response);
    }
    if (!entry) throw Error("未找到 App 游戏入口。");
    await cache.put("./rally21/index.html",entry);
}

export const clearCourt = () => caches.delete(cacheName);
