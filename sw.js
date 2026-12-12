/* Сначала сеть, при отсутствии связи берётся сохранённая копия оформления. Ответы сервера не сохраняются. */
var CACHE = "orda-lib-v2";
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.indexOf("/api/") > -1) return;
  e.respondWith(
    fetch(e.request).then(function (r) {
      if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      return r;
    }).catch(function () { return caches.match(e.request); })
  );
});
