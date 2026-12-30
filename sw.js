/* Next Level: funciona sem internet depois da primeira visita. */
var CACHE = "nextlevel-v5";
var SHELL = ["/", "/manifest.webmanifest", "/assets/fonts.css", "/assets/anime-quest.css", "/assets/scoreboard-ui.css",
  "/assets/modules.css", "/assets/new-subjects.js", "/assets/curriculum.js", "/assets/exams.js", "/assets/boss.js", "/assets/study-resources.js",
  "/assets/reading-check.js", "/assets/modules.js", "/assets/trial.js", "/assets/accounts.js", "/assets/scoreboard-ui.js", "/assets/context-help.js",
  "/assets/next-level-for-etec.png", "/assets/banner-xp-dinamico-next-level.png", "/assets/banner-start.webp", "/assets/banner-final.webp",
  "/assets/icon-192.png"];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});

function keep(request, response) {
  if (!response.ok || response.type !== "basic") return Promise.resolve(response);
  var copy = response.clone();
  return caches.open(CACHE).then(function (cache) { return cache.put(request, copy); }).then(function () { return response; }, function () { return response; });
}

self.addEventListener("fetch", function (event) {
  var request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.indexOf("/api/") === 0 || url.pathname.indexOf("/admin") === 0) return;
  if (request.mode === "navigate") {
    // Links de convite e de senha levam token na URL: a página nunca é guardada por endereço.
    var isApp = ["/", "/conta", "/grupos", "/convite"].indexOf(url.pathname) >= 0;
    event.respondWith(fetch(request).then(function (response) { return isApp ? response : keep(url.pathname, response); })
      .catch(function () { return caches.match(isApp ? "/" : url.pathname).then(function (hit) { return hit || caches.match("/"); }); }));
    return;
  }
  // Imagens e fontes não mudam: cache primeiro. Código e dados: rede primeiro, cache sem internet.
  if (/\.(png|jpe?g|webp|svg|ttf)$/.test(url.pathname)) {
    event.respondWith(caches.match(request).then(function (hit) { return hit || fetch(request).then(function (response) { return keep(request, response); }); }));
  } else {
    event.respondWith(fetch(request).then(function (response) { return keep(request, response); }).catch(function () { return caches.match(request).then(function (hit) { return hit || Response.error(); }); }));
  }
});
