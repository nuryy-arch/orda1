/* Содержимое страниц */
(function () {
  var A = window.APP, D = A.D, T = A.T, esc = A.esc, L = A.L, url = A.url, icon = A.icon, params = A.params;
  var main = document.getElementById("main");
  var page = document.body.getAttribute("data-page");
  var LANGS = { kk: "Қазақша", ru: "Русский", en: "English" };
  var MONTHS = {
    ru: ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"],
    kk: ["қаңтар","ақпан","наурыз","сәуір","мамыр","маусым","шілде","тамыз","қыркүйек","қазан","қараша","желтоқсан"]
  };
  function date(s) { var p = String(s).split("-"); return Number(p[2]) + " " + MONTHS[A.lang][p[1] - 1] + " " + p[0]; }
  function byNew(a, b) { return b.added.localeCompare(a.added); }
  function byPop(a, b) { return b.views - a.views; }
  var newsSorted = D.news.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
  /* Значок «Новая» получают 8 последних добавленных книг */
  var newIds = D.books.slice().sort(byNew).slice(0, 8).map(function (b) { return b.id; });

  /* Если картинка новости не загрузилась, показываем заглушку */
  document.addEventListener("error", function (e) {
    var img = e.target;
    if (img.tagName !== "IMG" || !img.classList.contains("thumb")) return;
    img.outerHTML = '<div class="thumb ph">' + icon("book") + "</div>";
  }, true);
  function cover(b) {
    return b.cover ? '<img class="cover" src="' + esc(b.cover) + '" alt="' + esc(b.title) + '" loading="lazy">'
      : '<div class="cover ph">' + icon("book") + "<small>" + esc(b.title) + "</small></div>";
  }
  function availability(b) {
    var free = window.STOCK.free(b);
    if (free === null) return "";
    return '<div class="avail' + (free ? "" : " none") + '">' + (free ? T.available + ": " + free + " " + T.of + " " + b.total : T.noCopies) + "</div>";
  }
  function stockBox(b) {
    var free = window.STOCK.free(b);
    if (free === null) return '<div class="stock"><p>' + T.stockUnknown + "</p></div>";
    function cell(label, n, cls) { return '<div class="' + cls + '"><strong>' + n + "</strong><span>" + label + "</span></div>"; }
    return '<div class="stock">' + cell(T.total, b.total, "") + cell(T.taken, b.total - free, "") + cell(T.available, free, free ? "free" : "none") + "</div>";
  }
  function bookCard(b, mode) {
    var extra = mode === "new" ? "<span>" + icon("clock") + date(b.added) + "</span>" : (b.year ? "<span>" + icon("cal") + esc(b.year) + "</span>" : "");
    return '<a class="card book" href="' + url("book.html", { id: b.id }) + '">' + (newIds.indexOf(b.id) > -1 ? '<span class="badge">' + T.isNew + "</span>" : "") + cover(b) +
      '<div class="card-body"><h3>' + esc(b.title) + "</h3><p>" + esc(b.author) + "</p>" + availability(b) + '<div class="meta"><span>' + icon("eye") + b.views + "</span>" + extra + "</div></div></a>";
  }
  function newsCard(n, button) {
    var text = L(n.body);
    if (text.length > 110) text = text.slice(0, 110) + "...";
    return '<a class="card news" href="' + url("news-detail.html", { id: n.id }) + '">' +
      (n.image ? '<img class="thumb" src="' + esc(n.image) + '" alt="" loading="lazy"' + (n.pos ? ' style="object-position:' + esc(n.pos) + '"' : "") + ">" : '<div class="thumb ph">' + icon("book") + "</div>") +
      '<div class="card-body"><span class="date">' + date(n.date) + "</span><h3>" + esc(L(n.title)) + "</h3><p>" + esc(text) + "</p>" +
      (button ? '<span class="read-more">' + T.readMore + " " + icon("arrow") + "</span>" : "") + "</div></a>";
  }
  function libCard(e, full) {
    return '<a class="card lib' + (full ? " full" : "") + '" href="' + esc(e.url) + '" target="_blank" rel="noopener"><span class="lib-logo">' + esc(e.short) + "</span><div><h3>" + esc(L(e.name)) + "</h3><p>" + esc(L(e.text)) + "</p>" +
      (full ? '<span class="read-more">' + T.goSite + "</span>" : "") + "</div>" + icon("ext") + "</a>";
  }
  function secHead(label, title, href) {
    return '<div class="sec-head"><div><div class="eyebrow">' + label + "</div><h2>" + title + "</h2></div>" + (href ? '<a class="more" href="' + href + '">' + T.all + " " + icon("arrow") + "</a>" : "") + "</div>";
  }
  function crumbs(list, current) {
    return '<nav class="crumbs">' + list.map(function (c) { return '<a href="' + c[1] + '">' + esc(c[0]) + "</a>"; }).join("") + "<span>" + esc(current) + "</span></nav>";
  }
  function searchForm(value) {
    return '<form class="search-pill" action="search.html" method="get" role="search">' + icon("search") +
      '<input type="search" name="q" value="' + esc(value) + '" placeholder="' + T.searchPh + '" aria-label="' + T.search + '"><input type="hidden" name="lang" value="' + A.lang + '"><button class="btn">' + T.search + "</button></form>";
  }
  /* Простая разметка: абзацы, "## " подзаголовок, "- " список */
  function rich(text) {
    return String(text).split(/\n\n+/).map(function (block) {
      if (block.indexOf("## ") === 0) return "<h2>" + esc(block.slice(3)) + "</h2>";
      if (block.indexOf("- ") === 0) return "<ul>" + block.split("\n").map(function (l) { return "<li>" + esc(l.replace(/^- /, "")) + "</li>"; }).join("") + "</ul>";
      return "<p>" + esc(block) + "</p>";
    }).join("");
  }
  function pager(total, per, current) {
    var n = Math.ceil(total / per), h = "";
    if (n < 2) return "";
    for (var i = 1; i <= n; i++) h += '<button type="button" data-p="' + i + '"' + (i === current ? ' aria-current="page"' : "") + ">" + i + "</button>";
    if (current < n) h += '<button type="button" data-p="' + (current + 1) + '" aria-label="next">»</button>';
    return h;
  }
  function wrapPage(html) { main.innerHTML = '<div class="page"><div class="wrap">' + html + "</div></div>"; }

  var render = {
    home: function () {
      main.innerHTML =
        '<section class="hero"><div class="wrap"><h1>' + T.heroTitle + "</h1><p>" + T.heroText + "</p>" + searchForm("") +
          '<div class="stats"><div><strong>' + D.books.length + "</strong><span>" + T.statBooks + "</span></div><div><strong>" + esc(D.settings.users) + "</strong><span>" + T.statUsers + "</span></div><div><strong>" + D.categories.length + "</strong><span>" + T.statCats + "</span></div></div></div></section>" +
        '<section class="section"><div class="wrap">' + secHead(T.college, T.latestNews, url("news.html")) + '<div class="grid g3">' + newsSorted.slice(0, 3).map(function (n) { return newsCard(n, false); }).join("") + "</div></div></section>" +
        (D.books.length ? '<section class="section"><div class="wrap">' + secHead(T.library, T.popular, url("catalog.html", { sort: "popular" })) + '<div class="grid g4">' + D.books.slice().sort(byPop).slice(0, 8).map(function (b) { return bookCard(b); }).join("") + "</div></div></section>" : "") +
        (D.books.length ? '<section class="section"><div class="wrap">' + secHead(T.library, T.newest, url("catalog.html", { sort: "newest" })) + '<div class="grid g4">' + D.books.slice().sort(byNew).slice(0, 8).map(function (b) { return bookCard(b, "new"); }).join("") + "</div></div></section>" : "") +
        '<section class="section"><div class="wrap">' + secHead(T.library, T.elibBases) + '<div class="grid g3">' + D.eLibraries.map(function (e) { return libCard(e); }).join("") + "</div></div></section>";
    },

    catalog: function () {
      var state = { q: params.get("q") || "", category: params.get("category") || "", blang: params.get("blang") || "", year: params.get("year") || "", sort: params.get("sort") || "newest", p: Number(params.get("p")) || 1 };
      function options(list, selected, all) {
        return (all ? '<option value="">' + all + "</option>" : "") + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === selected ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("");
      }
      function unique(key) { return D.books.map(function (b) { return b[key]; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort(); }
      var years = unique("year").map(String);
      wrapPage('<h1 class="page-title">' + T.catalog + '</h1><div class="catalog"><form class="filters" id="filters">' +
        "<label>" + T.query + '<input type="search" name="q" value="' + esc(state.q) + '"></label>' +
        "<label>" + T.category + '<select name="category">' + options(D.categories.map(function (c) { return [c.id, L(c.name)]; }), state.category, T.allCats) + "</select></label>" +
        "<label>" + T.language + '<select name="blang">' + options(unique("lang").map(function (l) { return [l, LANGS[l] || l]; }), state.blang, T.allLangs) + "</select></label>" +
        (years.length ? "<label>" + T.year + '<select name="year">' + options(years.map(function (y) { return [y, y]; }), state.year, T.allYears) + "</select></label>" : "") +
        "<label>" + T.sort + '<select name="sort">' + options([["newest", T.sortNew], ["popular", T.sortPop], ["title", T.sortAz]], state.sort) + "</select></label>" +
        '<button type="button" class="btn" id="clear">' + T.clear + '</button></form><div><div class="toolbar" id="count" aria-live="polite"></div><div class="grid g4" id="list"></div><div class="pager" id="pager"></div></div></div>');
      var form = document.getElementById("filters"), list = document.getElementById("list"), pg = document.getElementById("pager");
      function draw() {
        var res = D.books.filter(function (b) {
          return (!state.q || A.matches(b, state.q)) && (!state.category || b.category === state.category) && (!state.blang || b.lang === state.blang) && (!state.year || String(b.year) === state.year);
        }).sort(state.sort === "popular" ? byPop : state.sort === "title" ? function (a, b) { return a.title.localeCompare(b.title, A.lang); } : byNew);
        var per = D.settings.perPage, max = Math.max(1, Math.ceil(res.length / per));
        state.p = Math.min(Math.max(1, state.p), max);
        list.innerHTML = res.slice((state.p - 1) * per, state.p * per).map(function (b) { return bookCard(b); }).join("") || '<div class="empty">' + T.nothing + "</div>";
        document.getElementById("count").textContent = T.found + ": " + res.length;
        pg.innerHTML = pager(res.length, per, state.p);
        var q = new URLSearchParams();
        Object.keys(state).forEach(function (k) { if (state[k] && !(k === "p" && state.p === 1)) q.set(k, state[k]); });
        q.set("lang", A.lang);
        try { history.replaceState(null, "", "?" + q.toString()); } catch (e) {}
      }
      form.addEventListener("input", function (e) { state[e.target.name] = e.target.value; state.p = 1; draw(); });
      form.addEventListener("submit", function (e) { e.preventDefault(); });
      document.getElementById("clear").onclick = function () {
        state = { q: "", category: "", blang: "", year: "", sort: "newest", p: 1 };
        Array.prototype.forEach.call(form.elements, function (el) { if (el.name) el.value = el.name === "sort" ? "newest" : ""; });
        draw();
      };
      pg.onclick = function (e) { var p = e.target.getAttribute("data-p"); if (p) { state.p = Number(p); draw(); window.scrollTo(0, 0); } };
      draw();
    },

    search: function () {
      var q = (params.get("q") || "").trim();
      wrapPage('<h1 class="page-title">' + T.search + "</h1>" + searchForm(q) +
        '<div class="result-info" id="info" aria-live="polite"></div><div class="grid g4" id="list"></div>');
      var input = main.querySelector('input[name="q"]'), info = document.getElementById("info"), list = document.getElementById("list");
      function draw(value) {
        var v = value.trim();
        var found = v ? D.books.filter(function (b) { return A.matches(b, v); }).sort(byPop) : [];
        info.innerHTML = v ? T.results + " «<i>" + esc(v) + "</i>»: " + T.resultsFound + " <b>" + found.length + "</b>" : T.typeQuery;
        list.innerHTML = found.map(function (b) { return bookCard(b); }).join("") || (v ? '<div class="empty">' + T.nothing + "</div>" : "");
      }
      input.addEventListener("input", function () { draw(input.value); });
      draw(q);
    },

    book: function () {
      var b = D.books.filter(function (x) { return String(x.id) === params.get("id"); })[0];
      if (!b) return wrapPage('<div class="empty">' + T.bookNotFound + '<br><br><a class="btn" href="' + url("catalog.html") + '">' + T.catalog + "</a></div>");
      document.title = b.title + " — " + L(D.college.library);
      var cat = A.catName(b.category);
      var similar = D.books.filter(function (x) { return x.id !== b.id && x.category === b.category; })
        .concat(D.books.filter(function (x) { return x.id !== b.id && x.category !== b.category; }).sort(byPop)).slice(0, 4);
      function row(k, v) { return "<div><dt>" + k + "</dt><dd>" + esc(v || T.noData) + "</dd></div>"; }
      wrapPage(crumbs([[T.home, url("index.html")], [T.catalog, url("catalog.html")], [cat, url("catalog.html", { category: b.category })]], b.title) +
        '<div class="book-top"><div>' + cover(b) + "</div><div><h1>" + esc(b.title) + '</h1><div class="author">' + icon("user") + esc(b.author) + "</div>" +
        '<dl class="info">' + row(T.language, LANGS[b.lang] || b.lang) + row(T.fileSize, b.size) + row(T.views, String(b.views)) + (b.year ? row(T.year, b.year) : "") + (b.isbn ? row("ISBN", b.isbn) : "") + "</dl>" + stockBox(b) +
        '<a class="tag" href="' + url("catalog.html", { category: b.category }) + '">' + esc(cat) + '</a><div class="read-box">' +
        (A.logged() ? '<button type="button" class="btn dark" id="read" disabled>' + icon("book") + T.read + "</button>"
                    : '<a class="btn dark" href="' + url("login.html", { back: b.id }) + '">' + icon("arrow") + T.needLogin + "</a>") +
        '<div class="note" id="netNote" role="status" hidden></div><div class="note" id="noFile" hidden>' + T.noFile + "</div></div></div></div>" +
        '<h2 class="sub-title">' + T.similar + '</h2><div class="grid g4">' + similar.map(function (x) { return bookCard(x); }).join("") + "</div>");
      var read = document.getElementById("read");
      /* Кнопка «Читать» включается только в сети колледжа */
      var netNote = document.getElementById("netNote");
      function checkNetwork() {
        read.disabled = true;
        netNote.hidden = false;
        netNote.textContent = T.netChecking;
        function refuse(text) {
          netNote.innerHTML = esc(text) + ' <button type="button" class="more" id="retry">' + T.netRetry + "</button>";
          document.getElementById("retry").onclick = checkNetwork;
        }
        window.NETWORK.currentIP().then(function (ip) {
          if (!window.NETWORK.allows(ip)) return refuse(T.netOutside);
          read.disabled = false;
          netNote.hidden = true;
        }).catch(function () { refuse(T.netError); });
      }
      if (read) checkNetwork();
      if (read) read.onclick = function () {
        if (b.file && /^(https?:)?\/\//i.test(b.file)) window.open(b.file, "_blank", "noopener"); else if (b.file) alert(T.badFile || "Ошибка в ссылке на файл книги.");
        else document.getElementById("noFile").hidden = false;
      };
    },

    news: function () {
      var cur = 1, per = D.settings.newsPerPage;
      wrapPage('<h1 class="page-title">' + T.news + '</h1><div class="grid g3" id="list"></div><div class="pager" id="pager"></div>');
      var pg = document.getElementById("pager");
      function draw() {
        document.getElementById("list").innerHTML = newsSorted.slice((cur - 1) * per, cur * per).map(function (n) { return newsCard(n, true); }).join("");
        pg.innerHTML = pager(newsSorted.length, per, cur);
      }
      pg.onclick = function (e) { var p = e.target.getAttribute("data-p"); if (p) { cur = Number(p); draw(); window.scrollTo(0, 0); } };
      draw();
    },

    "news-detail": function () {
      var n = D.news.filter(function (x) { return String(x.id) === params.get("id"); })[0];
      if (!n) return wrapPage('<div class="empty">' + T.newsNotFound + '<br><br><a class="btn" href="' + url("news.html") + '">' + T.news + "</a></div>");
      document.title = L(n.title) + " — " + L(D.college.library);
      wrapPage(crumbs([[T.home, url("index.html")], [T.news, url("news.html")]], L(n.title)) +
        '<article class="article">' + (n.image ? '<img src="' + esc(n.image) + '" alt="">' : "") + '<span class="date">' + date(n.date) + " · " + esc(L(D.college.name)) + "</span><h1>" + esc(L(n.title)) + '</h1><div class="prose">' + rich(L(n.body)) +
        (n.link ? '<p><a class="more" href="' + esc(n.link) + '" target="_blank" rel="noopener">' + T.source + " " + icon("ext") + "</a></p>" : "") +
        '</div><p><a class="btn" href="' + url("news.html") + '">← ' + T.back + "</a></p></article>");
    },

    "e-libraries": function () {
      wrapPage('<h1 class="page-title">' + T.elibBases + '</h1><p class="lead">' + T.elibLead + '</p><div class="grid g3">' + D.eLibraries.map(function (e) { return libCard(e, true); }).join("") + "</div>");
    },

    about: function () {
      var key = params.get("page");
      if (A.ABOUT.indexOf(key) < 0) key = "info";
      var C = D.college, body;
      document.title = T[key] + " — " + L(C.library);
      if (key === "contact") {
        function box(ic, label, value) { return "<div>" + icon(ic) + "<b>" + label + "</b>" + value + "</div>"; }
        body = '<div class="contacts">' + box("pin", T.address, esc(L(C.address))) + box("phone", T.phone, '<a href="tel:' + C.phone.replace(/[^+\d]/g, "") + '">' + esc(C.phone) + "</a>") + box("mail", T.email, '<a href="mailto:' + esc(C.email) + '">' + esc(C.email) + "</a>") + "</div>" +
          '<div class="prose"><p>' + T.footerText + "</p><p><b>" + T.hours + ":</b> " + esc(L(C.hours)) + '</p><p><a class="more" href="' + esc(C.instagram) + '" target="_blank" rel="noopener">Instagram ' + icon("ext") + "</a></p></div>";
      } else body = '<div class="prose">' + rich(L(D.about[key])) + "</div>";
      wrapPage(crumbs([[T.home, url("index.html")], [T.about, url("about.html", { page: "info" })]], T[key]) +
        '<div class="about"><aside class="side">' + A.ABOUT.map(function (k) { return "<a" + (k === key ? ' class="active"' : "") + ' href="' + url("about.html", { page: k }) + '">' + T[k] + "</a>"; }).join("") +
        '</aside><article class="article"><h1>' + T[key] + "</h1>" + body + "</article></div>");
    },

    login: function () {
      if (A.logged() && !params.get("done")) {
        /* Нажали «Выйти» */
        A.store.set("demoUser", "");
        location.replace(url("index.html"));
        return;
      }
      var back = params.get("back");
      wrapPage('<div class="card login" style="transform:none"><img src="img/logo.png" alt="ORDA"><h1 class="page-title">' + T.loginTitle + "</h1><p>" + (A.logged() ? T.loggedIn : T.loginLead) + "</p>" +
        (A.logged() ? '<a class="btn" href="' + url("catalog.html") + '">' + T.toCatalog + "</a>" : '<button type="button" class="btn dark" id="google">' + T.google + "</button>") +
        "<p>" + T.loginNote + "</p>" +
        '<form id="staff"><p><b>' + T.staffLogin + '</b></p><div class="login-fields"><label>' + T.loginName + '<input name="login" autocomplete="username" required></label><label>' + T.password + '<input name="password" type="password" autocomplete="current-password" required></label></div>' +
        '<button class="btn dark">' + T.login + '</button><div class="status" id="staffError" role="alert"></div></form></div>');
      document.getElementById("staff").onsubmit = function (e) {
        e.preventDefault();
        var el = e.target.elements;
        if (window.ADMIN.signIn(el.login.value, el.password.value)) { location.href = url("admin.html"); return; }
        document.getElementById("staffError").textContent = T.loginWrong;
        el.password.value = "";
      };
      var g = document.getElementById("google");
      if (g) g.onclick = function () {
        A.store.set("demoUser", "1");
        location.href = back ? url("book.html", { id: back }) : url("login.html", { done: "1" });
      };
    }
  };
  if (render[page]) render[page]();
})();
