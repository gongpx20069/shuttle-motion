// Only the app iframe is in scope. Its relative URLs never leave this browser.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
    const url = new URL(event.request.url);
    if (!url.href.startsWith(self.registration.scope)) return;
    if (url.pathname.endsWith("/exit-duel")) {
        event.respondWith(new Response("", {headers:{"Content-Type":"text/html"}}));
        return;
    }
    event.respondWith(caches.match(event.request, {ignoreSearch:true})
        .then(response => response || new Response("App resource missing", {status:404})));
});
