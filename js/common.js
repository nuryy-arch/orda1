/* Общее для всех страниц: язык, шапка, подвал, доступность, помощник */
(function () {
  var D = window.DATA;
  if (!window.SERVER) {
    document.getElementById("main").innerHTML = '<p style="padding:40px;text-align:center">Сервер не отвечает. Сайту нужен хостинг с PHP, открывать файлы с диска нельзя.<br>Сервер жауап бермейді.</p>';
    return;
  }
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var params = new URLSearchParams(location.search);
  var lang = params.get("lang") || store.get("lang") || D.settings.defaultLang;
  if (lang !== "ru" && lang !== "kk") lang = D.settings.defaultLang;
  store.set("lang", lang);
  document.documentElement.lang = lang;

  var T = window.I18N[lang];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function L(o) { return o == null ? "" : (typeof o === "string" ? o : (o[lang] || o.ru || o.kk || "")); }
  /* Ссылка на внутреннюю страницу с сохранением языка */
  function url(page, q) {
    var p = new URLSearchParams(q || {});
    p.set("lang", lang);
    return page + "?" + p.toString();
  }
  var ICONS = {
    search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.5-4.5"/>', down:'<path d="m6 9 6 6 6-6"/>', menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
    eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', book:'<path d="M4 19V5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2zm0 0a2 2 0 0 1 2-2h14M9 8h7"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>', ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>',
    pin:'<path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>', phone:'<path d="M5 3h4l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 7 9 6 9-6"/>', chat:'<path d="M4 5h16v11H9l-5 4z"/>', access:'<circle cx="12" cy="12" r="10"/><path d="M7 9.5h10M12 10v4m0 0-3 4m3-4 3 4"/><circle cx="12" cy="6.5" r=".6"/>',
    contrast:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>', drop:'<path d="M12 3s7 7 7 11a7 7 0 0 1-14 0c0-4 7-11 7-11z"/>', link:'<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    font:'<path d="M5 20 12 4l7 16M8 14h8"/>', reset:'<path d="M4 12a8 8 0 1 0 3-6L4 9m0-6v6h6"/>',
    instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6"/>', facebook:'<path d="M15 3h-2a4 4 0 0 0-4 4v3H6v4h3v7h4v-7h3l1-4h-4V7h3z"/>', youtube:'<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>'
  };
  function icon(n) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + "</svg>"; }
  var page = document.body.getAttribute("data-page");
  var server = window.SERVER;
  var logged = function () { return !!(server && server.user); };
  var ABOUT = ["history", "info", "structure", "rules", "contact"];

  /* ---------- Шапка ---------- */
  function act(p) { return page === p ? ' class="active"' : ""; }
  var aboutLinks = ABOUT.map(function (k) {
    var cur = page === "about" && (params.get("page") || "info") === k ? ' class="active"' : "";
    return "<a" + cur + ' href="' + url("about.html", { page: k }) + '">' + T[k] + "</a>";
  }).join("");
  function a11yBtn(key, inner, label) { return '<button type="button" data-a="' + key + '" title="' + label + '" aria-label="' + label + '">' + inner + "</button>"; }
  var header =
    '<div class="a11y"><div class="wrap"><b>' + icon("access") + T.access + "</b>" +
      a11yBtn("plus", "+A", T.bigger) + a11yBtn("minus", "−A", T.smaller) + a11yBtn("contrast", icon("contrast"), T.contrast) +
      a11yBtn("gray", icon("drop"), T.gray) + a11yBtn("links", icon("link"), T.links) + a11yBtn("font", icon("font"), T.font) + a11yBtn("reset", icon("reset"), T.reset) +
    "</div></div>" +
    '<header class="header"><div class="wrap">' +
      '<a class="logo" href="' + url("index.html") + '"><img src="img/logo.png" alt="' + esc(L(D.college.library)) + '" width="150" height="73"></a>' +
      '<nav class="nav" id="nav">' +
        '<div class="drop"><button type="button"' + act("about") + ' aria-expanded="false">' + T.about + " " + icon("down") + '</button><div class="drop-menu">' + aboutLinks + "</div></div>" +
        "<a" + act("catalog") + ' href="' + url("catalog.html") + '">' + T.catalog + "</a>" +
        "<a" + act("news") + ' href="' + url("news.html") + '">' + T.news + "</a>" +
        "<a" + act("e-libraries") + ' href="' + url("e-libraries.html") + '">' + T.elib + "</a>" +
        '<a class="mobile-only" href="' + url("search.html") + '">' + T.search + "</a>" +
        '<a class="mobile-only" href="' + url("login.html") + '">' + (logged() ? server.user.name.split(" ")[0] : T.login) + "</a>" +
      "</nav>" +
      '<div class="tools">' +
        '<a class="icon-btn" href="' + url("search.html") + '" aria-label="' + T.search + '">' + icon("search") + "</a>" +
        '<button type="button" class="lang-btn" id="langBtn">' + (lang === "ru" ? "Қаз" : "Рус") + "</button>" +
        '<a class="btn dark login-link" href="' + url("login.html") + '">' + (logged() ? server.user.name.split(" ")[0] : T.login) + "</a>" +
        '<button type="button" class="icon-btn burger" id="burger" aria-label="' + T.menu + '" aria-expanded="false">' + icon("menu") + "</button>" +
      "</div></div></header>";

  /* ---------- Подвал ---------- */
  var C = D.college;
  function li(href, text) { return '<li><a href="' + href + '">' + esc(text) + "</a></li>"; }
  var social = ["instagram", "facebook", "youtube"].filter(function (s) { return C[s]; }).map(function (s) {
    return '<a href="' + esc(C[s]) + '" target="_blank" rel="noopener" aria-label="' + s + '">' + icon(s) + "</a>";
  }).join("");
  var footer =
    '<footer class="footer"><div class="wrap cols">' +
      '<div class="brand"><img src="img/logo.png" alt="ORDA"><p>' + T.footerText + '</p><div class="social">' + social + "</div></div>" +
      "<div><h4>" + T.about + "</h4><ul>" + ABOUT.map(function (k) { return li(url("about.html", { page: k }), T[k]); }).join("") + "</ul></div>" +
      "<div><h4>" + T.useful + "</h4><ul>" + li(url("index.html"), T.home) + li(url("catalog.html"), T.catalog) + li(url("news.html"), T.news) + li(url("e-libraries.html"), T.elib) + li(esc(C.site), T.collegeSite) + "</ul></div>" +
      "<div><h4>" + T.categories + "</h4><ul>" + D.categories.slice(0, 6).map(function (c) { return li(url("catalog.html", { category: c.id }), L(c.name)); }).join("") + "</ul></div>" +
      "<div><h4>" + T.contact + "</h4><ul>" +
        '<li class="ic">' + icon("pin") + "<span>" + esc(L(C.address)) + "</span></li>" +
        '<li class="ic">' + icon("phone") + '<a href="tel:' + C.phone.replace(/[^+\d]/g, "") + '">' + esc(C.phone) + "</a></li>" +
        '<li class="ic">' + icon("mail") + '<a href="mailto:' + esc(C.email) + '">' + esc(C.email) + "</a></li></ul></div>" +
    "</div>" +
    '<div class="partners wrap"><h4>' + T.partners + "</h4><div>" + D.partners.map(function (p) {
      return '<a href="' + esc(p.url) + '">' + (p.logo ? '<img src="' + esc(p.logo) + '" alt="' + esc(p.name) + '" height="32">' : esc(p.name)) + "</a>";
    }).join("") + "</div></div>" +
    '<div class="copy">© ' + new Date().getFullYear() + " " + esc(L(C.name)) + ". " + T.rights + "</div></footer>";

  document.getElementById("header").outerHTML = header;
  document.getElementById("footer").outerHTML = footer;
  document.title = (T[page] ? T[page] + " — " : "") + L(C.library);

  /* ---------- Язык и меню ---------- */
  document.getElementById("langBtn").onclick = function () {
    var next = lang === "ru" ? "kk" : "ru";
    store.set("lang", next);
    var p = new URLSearchParams(location.search);
    p.set("lang", next);
    location.search = p.toString();
  };
  var nav = document.getElementById("nav"), burger = document.getElementById("burger"), drop = nav.querySelector(".drop"), dropBtn = drop.querySelector("button");
  burger.onclick = function () { burger.setAttribute("aria-expanded", nav.classList.toggle("open")); };
  dropBtn.onclick = function () { dropBtn.setAttribute("aria-expanded", drop.classList.toggle("open")); };
  document.addEventListener("click", function (e) { if (!drop.contains(e.target)) drop.classList.remove("open"); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { drop.classList.remove("open"); nav.classList.remove("open"); } });

  /* ---------- Доступность ---------- */
  var a = { size: 0, contrast: false, gray: false, links: false, font: false };
  try { Object.assign(a, JSON.parse(store.get("a11y") || "{}")); } catch (e) {}
  function applyA11y() {
    var h = document.documentElement;
    h.style.fontSize = a.size ? 100 + a.size * 10 + "%" : "";
    ["contrast", "gray", "links", "font"].forEach(function (k) {
      h.classList.toggle("a-" + k, !!a[k]);
      document.querySelector('[data-a="' + k + '"]').setAttribute("aria-pressed", !!a[k]);
    });
    store.set("a11y", JSON.stringify(a));
  }
  document.querySelector(".a11y").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var k = b.getAttribute("data-a");
    if (k === "plus") a.size = Math.min(a.size + 1, 4);
    else if (k === "minus") a.size = Math.max(a.size - 1, -2);
    else if (k === "reset") a = { size: 0, contrast: false, gray: false, links: false, font: false };
    else a[k] = !a[k];
    applyA11y();
  });
  applyA11y();

  /* ---------- Поиск по книгам (общий) ---------- */
  function norm(s) { return String(s || "").toLowerCase().replace(/ё/g, "е").trim(); }
  function catName(id) { var c = D.categories.filter(function (x) { return x.id === id; })[0]; return c ? L(c.name) : ""; }
  function matches(b, q) {
    var hay = norm([b.title, b.author, b.isbn, catName(b.category)].join(" "));
    var digits = String(q).replace(/[\s-]/g, "");
    if (/^\d{9}[\dxX]$/.test(digits) && String(b.isbn || "").indexOf("978" + digits.slice(0, 9)) === 0) return true;
    if (/^\d{9}[\dxX]$|^\d{13}$/.test(digits) && String(b.isbn || "").replace(/[\s-]/g, "").toLowerCase() === digits.toLowerCase()) return true;
    return norm(q).split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }

  /* ---------- Помощник ---------- */
  var chatHtml =
    '<button type="button" class="fab" id="fab" aria-label="' + T.helper + '">' + icon("chat") + "</button>" +
    '<div class="chat" id="chat" hidden><header>' + T.helper + '<button type="button" id="chatClose" aria-label="' + T.close + '">×</button></header>' +
    '<div class="chat-log" id="chatLog" aria-live="polite"><div class="msg">' + T.hello + "</div></div>" +
    '<div class="quick"><button type="button">' + T.qRead + '</button><button type="button">' + T.qFind + '</button><button type="button">' + T.qContact + "</button></div>" +
    '<form id="chatForm"><input id="chatInput" placeholder="' + T.ask + '" aria-label="' + T.ask + '" autocomplete="off"><button aria-label="' + T.send + '">' + icon("arrow") + "</button></form></div>";
  document.body.insertAdjacentHTML("beforeend", chatHtml);
  var chat = document.getElementById("chat"), log = document.getElementById("chatLog");
  document.getElementById("fab").onclick = function () { chat.hidden = !chat.hidden; };
  document.getElementById("chatClose").onclick = function () { chat.hidden = true; };
  function say(html, me) {
    log.insertAdjacentHTML("beforeend", '<div class="msg' + (me ? " me" : "") + '">' + html + "</div>");
    log.scrollTop = log.scrollHeight;
  }
  function answer(q) {
    say(esc(q), true);
    var contacts = esc(C.phone) + ", " + esc(C.email);
    if (q === T.qRead) return say(T.aRead);
    if (q === T.qFind) return say(T.aFind + ' <a href="' + url("search.html") + '">' + T.search + "</a>");
    if (q === T.qContact || /контакт|телефон|байланыс|адрес|мекен/i.test(q)) return say(contacts + "<br>" + esc(L(C.address)));
    var found = D.books.filter(function (b) { return matches(b, q); }).slice(0, 4);
    if (found.length) return say(T.aFound + "<br>" + found.map(function (b) { return '<a href="' + url("book.html", { id: b.id }) + '">' + esc(b.title) + "</a>"; }).join("<br>"));
    say(T.aNone + " " + contacts);
  }
  chat.querySelector(".quick").onclick = function (e) { if (e.target.tagName === "BUTTON") answer(e.target.textContent); };
  document.getElementById("chatForm").onsubmit = function (e) {
    e.preventDefault();
    var input = document.getElementById("chatInput"), q = input.value.trim();
    if (q) answer(q);
    input.value = "";
  };

  /* ---------- Установка приложения ---------- */
  var deferred = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; });
  if (page === "home" && !store.get("installClosed")) {
    document.body.insertAdjacentHTML("beforeend",
      '<div class="install" id="install"><img src="img/icon-192.png" alt=""><div><b>' + T.installTitle + "</b><span id=\"installText\">" + T.installText + '</span></div><button type="button" class="btn dark" id="installBtn">' + T.install + '</button><button type="button" class="icon-btn" id="installClose" aria-label="' + T.close + '">×</button></div>');
    document.getElementById("installClose").onclick = function () { document.getElementById("install").remove(); store.set("installClosed", "1"); };
    document.getElementById("installBtn").onclick = function () {
      if (deferred) { deferred.prompt(); deferred = null; }
      else document.getElementById("installText").textContent = T.installHelp;
    };
  }
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(function () {});

  /* На странице библиотекаря нет подвала и помощника */
  if (page === "admin") Array.prototype.forEach.call(document.querySelectorAll(".footer,.fab,.chat"), function (el) { el.remove(); });

  /* Картинка QR-кода (библиотека qrcode-generator) */
  function qr(text) {
    var q = window.qrcode(0, "M");
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  }
  window.APP = { qr: qr, D: D, T: T, lang: lang, params: params, esc: esc, L: L, url: url, icon: icon, store: store, logged: logged, matches: matches, norm: norm, catName: catName, ABOUT: ABOUT };
})();
