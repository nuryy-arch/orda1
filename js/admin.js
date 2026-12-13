/* Страница библиотекаря: добавление по ISBN и учёт экземпляров */
(function () {
  if (!window.APP) return;
  var A = window.APP, D = A.D, T = A.T, esc = A.esc, L = A.L, S = window.STOCK;
  var main = document.getElementById("main");

  /* Окно входа. Пока вход не выполнен, остальная страница не строится */
  function showLogin() {
    main.innerHTML = '<div class="page"><div class="wrap"><form class="card login" id="adminLogin" style="transform:none"><img src="img/logo.png" alt="ORDA"><h1 class="page-title">' + T.adminLogin + "</h1>" +
      '<div class="login-fields"><label>' + T.loginName + '<input name="login" autocomplete="username" required></label><label>' + T.password + '<input name="password" type="password" autocomplete="current-password" required></label></div>' +
      '<button class="btn dark">' + T.login + '</button><div class="status" id="loginError" role="alert"></div></form></div></div>';
    document.getElementById("adminLogin").onsubmit = function (e) {
      e.preventDefault();
      window.API.post("admin_login", new FormData(e.target)).then(function () { location.reload(); }).catch(function (err) {
        document.getElementById("loginError").textContent = window.API.message(err);
        e.target.elements.password.value = "";
      });
    };
  }

  function start() {

  function field(name, label, attrs, value) {
    return "<label>" + label + '<input name="' + name + '" ' + (attrs || "") + ' value="' + esc(value || "") + '"></label>';
  }
  function select(name, label, list) {
    return "<label>" + label + '<select name="' + name + '">' + list.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
  }
  main.innerHTML = '<div class="page"><div class="wrap"><h1 class="page-title">' + T.admin + '</h1><p class="lead">' + T.adminLead + '</p><p class="note" id="netInfo" style="margin:0 0 24px"></p>' +
    '<section class="panel"><h2>' + T.addByIsbn + '</h2><div class="row scan"><button type="button" class="btn" id="scanCam">' + T.scanCamera + '</button><label class="btn">' + T.scanPhoto + '<input type="file" id="scanFile" accept="image/*" class="sr"></label><button type="button" class="btn dark" id="scanStop" hidden>' + T.scanStop + '</button></div><div id="reader" hidden></div><form class="row" id="isbnForm"><input id="isbn" placeholder="ISBN" aria-label="ISBN" autocomplete="off"><button class="btn dark">' + T.find + "</button></form>" +
    '<form id="bookForm"><div class="fields">' +
      field("title", T.bookTitle + " *", "required") + field("author", T.bookAuthor + " *", "required") +
      select("category", T.category, D.categories.map(function (c) { return [c.id, L(c.name)]; })) +
      select("lang", T.language, [["kk", "Қазақша"], ["ru", "Русский"], ["en", "English"]]) +
      field("year", T.year, 'inputmode="numeric"') + field("isbn", "ISBN") +
      field("total", T.total + " *", 'type="number" min="0" step="1" required', "1") + field("taken", T.taken, 'type="number" min="0" step="1" required', "0") +
      field("coverUrl", T.coverUrl) + field("coverFile", T.coverFile, 'type="file" accept="image/jpeg,image/png,image/webp"') + field("pdfFile", T.pdfFile, 'type="file" accept="application/pdf"') +
    '</div><button class="btn">' + T.save + '</button></form><div class="status" id="status" role="status"></div></section>' +
    '<p class="row actions"><button type="button" class="btn dark" id="toggleFund" aria-expanded="false">' + T.fund + '</button><button type="button" class="btn" id="newBook">' + T.newBook + '</button><button type="button" class="btn" id="logout">' + T.logout + '</button></p>' +
    '<section class="panel" id="fund" hidden><h2>' + T.fund + '</h2><input type="search" id="filter" placeholder="' + T.query + '" aria-label="' + T.query + '"><ul class="items" id="items"></ul>' +
    "</section></div></div>";

  var netInfo = document.getElementById("netInfo");
  netInfo.textContent = T.netYourIp + ": " + window.SERVER.ip + ". " + (window.SERVER.inCollege ? T.netListed : T.netNotListed);

  var form = document.getElementById("bookForm"), el = form.elements;
  var status = document.getElementById("status"), items = document.getElementById("items"), filter = document.getElementById("filter");
  var editing = null;   /* книга, которую сейчас изменяют */
  var request = 0;      /* номер запроса, чтобы старый ответ не затёр новый */

  function clean(s) { return String(s || "").replace(/[^0-9xX]/g, "").toUpperCase(); }

  /* Разбор библиографической записи KazNEB: "Название [Мәтін] / Автор .- Город : Издательство, год" */
  function parseKazneb(text) {
    var m = String(text || "").match(/^(.+?)\s*\[+(Мәтін|Текст|Text)\]+(.*)$/m);
    if (!m) return null;
    var rest = m[3];
    var author = (rest.match(/\/\s*([^\/;]*?)\s*(?:\.\.\.|;|\.\s*[-–]|[-–]\s|$)/) || ["", ""])[1];
    var year = (rest.match(/,\s*((?:19|20)\d\d)(?!\d)/) || ["", ""])[1];
    return { title: m[1].replace(/\s*:\s*$/, ""), author: author, year: year, cover: "", lang: m[2] === "Мәтін" ? "kk" : "ru" };
  }

  /* Казахстанские ISBN сначала ищутся в KazNEB, остальные сначала в мировых базах */
  function lookup(isbn, typed) {
    var down = false, why = "";
    function kazneb() {
      var q = typed || isbn;
      /* На Vercel работает функция api/kazneb.js, на обычном сервере PHP */
      return fetch("api/kazneb?isbn=" + encodeURIComponent(q))
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function () { return window.API.post("kazneb", { isbn: q }); })
        .then(function (r) {
        if (r.problem) { down = true; why = r.problem; }
        return parseKazneb(r.text);
      }).catch(function (e) { down = true; why = "сервер: " + e.message; return null; });
    }
    function world() { return lookupWorld(isbn).catch(function () { down = true; return null; }); }
    var order = /^(978601|9965)/.test(isbn) ? [kazneb, world] : [world, kazneb];
    return order[0]().then(function (b) { return b || order[1](); }).then(function (b) {
      if (!b && down) throw new Error(why);
      return b;
    });
  }

  /* Поиск в мировых открытых базах книг */
  function lookupWorld(isbn) {
    function json(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    function openLibrary() {
      return json("https://openlibrary.org/api/books?bibkeys=ISBN:" + isbn + "&format=json&jscmd=data").then(function (d) {
        var b = d["ISBN:" + isbn];
        return b && {
          title: b.title, author: (b.authors || []).map(function (a) { return a.name; }).join(", "),
          year: (String(b.publish_date || "").match(/\d{4}/) || [""])[0], cover: b.cover ? b.cover.medium : "", lang: ""
        };
      });
    }
    function google() {
      return json("https://www.googleapis.com/books/v1/volumes?q=isbn:" + isbn).then(function (d) {
        var v = d.items && d.items[0] && d.items[0].volumeInfo;
        return v && {
          title: v.title, author: (v.authors || []).join(", "), year: String(v.publishedDate || "").slice(0, 4),
          cover: v.imageLinks ? String(v.imageLinks.thumbnail).replace("http:", "https:") : "", lang: v.language
        };
      });
    }
    var failed = 0;
    function safe(f) { return f().catch(function () { failed++; return null; }); }
    return safe(openLibrary).then(function (first) {
      return first || safe(google).then(function (second) {
        if (!second && failed === 2) throw new Error("offline");
        return second;
      });
    });
  }

  document.getElementById("isbnForm").onsubmit = function (e) {
    e.preventDefault();
    var typed = document.getElementById("isbn").value;
    var isbn = findIsbn(typed) || clean(typed), mine = ++request;
    if (isbn.length !== 10 && isbn.length !== 13) { status.textContent = T.isbnBad; return; }
    form.reset();
    editing = null;
    var same = D.books.filter(function (b) { return clean(b.isbn) === isbn; })[0];
    if (same) { edit(same); status.textContent = T.isbnExists; return; }
    el.isbn.value = isbn;
    status.textContent = T.searching;
    lookup(isbn, typed).then(function (b) {
      if (mine !== request) return;
      if (!b) { status.textContent = T.isbnMissing; el.title.focus(); return; }
      ["title", "author", "year"].forEach(function (k) { if (b[k]) el[k].value = b[k]; });
      if (b.cover) el.coverUrl.value = b.cover;
      if (b.lang === "ru" || b.lang === "en" || b.lang === "kk") el.lang.value = b.lang;
      status.textContent = T.isbnFound;
    }).catch(function (e) { if (mine === request) status.textContent = T.isbnOffline + (e.message ? " (KazNEB: " + e.message + ")" : ""); });
  };

  /* Заполнить форму данными имеющейся книги */
  function edit(b) {
    form.reset();
    editing = b;
    ["title", "author", "category", "lang", "year", "isbn", "total", "taken"].forEach(function (k) { el[k].value = b[k]; });
  }
  function clearForm() { editing = null; form.reset(); document.getElementById("isbn").value = ""; }

  function update(r) { D.books = r.books; draw(); }
  function showError(err) { status.textContent = window.API.message(err); }

  form.onsubmit = function (e) {
    e.preventDefault();
    if (Number(el.taken.value) > Number(el.total.value)) { status.textContent = T.stockBad; return; }
    var file = el.pdfFile.files[0];
    if (file && file.size > window.SERVER.maxPdfMb * 1048576) { status.textContent = T.tooBig; return; }
    var data = new FormData(form), title = el.title.value, button = form.querySelector("button");
    if (editing) data.append("id", editing.id);
    button.disabled = true;
    status.textContent = T.saving;
    window.API.post("book_save", data).then(function (r) {
      update(r);
      clearForm();
      status.textContent = T.saved + ": " + title;
    }).catch(showError).then(function () { button.disabled = false; });
  };
  document.getElementById("newBook").onclick = function () { clearForm(); status.textContent = ""; };

  function draw() {
    var q = filter.value.trim();
    items.innerHTML = D.books.filter(function (b) { return !q || A.matches(b, q); }).map(function (b) {
      var free = S.free(b), known = free !== null;
      return '<li data-id="' + esc(b.id) + '"><div><a href="' + A.url("book.html", { id: b.id }) + '"><b>' + esc(b.title) + "</b></a><small>" + esc(b.author) + (b.isbn ? " · ISBN " + esc(b.isbn) : "") + "</small></div>" +
        '<div class="avail' + (known && !free ? " none" : "") + '">' + (known ? T.available + ": " + free + " " + T.of + " " + b.total : T.stockUnknown) + "</div>" +
        '<div class="row"><button type="button" class="btn" data-do="give"' + (free ? "" : " disabled") + ">" + T.give + '</button><button type="button" class="btn dark" data-do="ret"' + (known && b.taken > 0 ? "" : " disabled") + ">" + T.ret + "</button>" +
        '<button type="button" class="btn" data-do="edit">' + T.edit + '</button><button type="button" class="btn" data-do="del">' + T.del + "</button></div></li>";
    }).join("") || "<li>" + T.nothing + "</li>";
  }
  items.onclick = function (e) {
    var action = e.target.getAttribute("data-do");
    if (!action) return;
    var id = e.target.closest("li").getAttribute("data-id");
    var b = D.books.filter(function (x) { return String(x.id) === id; })[0];
    if (action === "edit") { edit(b); status.textContent = T.editing + ": " + b.title; window.scrollTo(0, 0); return; }
    if (action === "del") {
      if (!confirm(T.delAsk + " «" + b.title + "»?")) return;
      window.API.post("book_delete", { id: id }).then(function (r) { if (editing === b) clearForm(); update(r); }).catch(showError);
      return;
    }
    window.API.post("stock", { id: id, delta: action === "give" ? 1 : -1 }).then(update).catch(showError);
  };
  filter.oninput = draw;
  document.getElementById("toggleFund").onclick = function () {
    var fund = document.getElementById("fund");
    fund.hidden = !fund.hidden;
    this.setAttribute("aria-expanded", !fund.hidden);
  };
  document.getElementById("logout").onclick = function () {
    stopCamera().then(function () { return window.API.post("logout"); }).then(function () { location.reload(); });
  };

  /* ---------- Сканирование QR-кода и штрихкода ---------- */
  var reader = document.getElementById("reader"), camBtn = document.getElementById("scanCam"), stopBtn = document.getElementById("scanStop"), fileInput = document.getElementById("scanFile");
  var scanner = null, running = null;

  function makeScanner() {
    var F = window.Html5QrcodeSupportedFormats;
    return scanner || (scanner = new Html5Qrcode("reader", { formatsToSupport: [F.QR_CODE, F.EAN_13], verbose: false }));
  }
  /* ISBN из текста кода: ISBN-13 (978/979) или ISBN-10, в том числе внутри ссылки */
  function findIsbn(text) {
    var parts = String(text).match(/[0-9][0-9\- ]{8,}[0-9Xx]/g) || [];
    for (var i = 0; i < parts.length; i++) {
      var c = clean(parts[i]);
      if (/^97[89]\d{10}$/.test(c) || /^\d{9}[\dX]$/.test(c)) return c;
    }
    return "";
  }
  function useCode(text) {
    var isbn = findIsbn(text);
    if (!isbn) { status.textContent = T.scanNoIsbn + " " + String(text).slice(0, 80); return; }
    document.getElementById("isbn").value = isbn;
    document.getElementById("isbnForm").requestSubmit();
  }
  function camera(on) { reader.hidden = !on; stopBtn.hidden = !on; camBtn.disabled = on; fileInput.disabled = on; }
  /* Всегда дожидается запуска камеры, прежде чем остановить её */
  function stopCamera() {
    if (!running) return Promise.resolve();
    var current = running;
    running = null;
    return current.then(function () { return scanner.stop(); }).catch(function () {}).then(function () { camera(false); });
  }
  /* Штрихкод читается только горизонтально. Если фото не прочиталось, пробуем его повернуть и уменьшить */
  function redraw(file, max, turn) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var k = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
        var c = document.createElement("canvas"), x = c.getContext("2d");
        c.width = turn ? h : w;
        c.height = turn ? w : h;
        x.translate(c.width / 2, c.height / 2);
        if (turn) x.rotate(Math.PI / 2);
        x.drawImage(img, -w / 2, -h / 2, w, h);
        c.toBlob(function (blob) { blob ? resolve(new File([blob], "scan.jpg", { type: "image/jpeg" })) : reject(); }, "image/jpeg", 0.92);
      };
      img.onerror = reject;
      img.src = url;
    });
  }
  function scanPhoto(file) {
    var tries = [[2000, true], [1200, false], [1200, true]];
    camBtn.disabled = fileInput.disabled = true;
    function read(f) { return makeScanner().scanFile(f, false); }
    function attempt(i) {
      if (i >= tries.length) return Promise.reject();
      return redraw(file, tries[i][0], tries[i][1]).then(read).catch(function () { return attempt(i + 1); });
    }
    function done() { camBtn.disabled = fileInput.disabled = false; }
    return read(file).catch(function () { return attempt(0); }).then(function (text) { done(); return text; }, function (err) { done(); throw err; });
  }
  camBtn.onclick = function () {
    var done = false;
    camera(true);
    status.textContent = T.scanAim;
    running = makeScanner().start({ facingMode: "environment" }, {
      fps: 10,
      videoConstraints: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }
    }, function (text) {
      if (done) return;
      done = true;
      stopCamera().then(function () { useCode(text); });
    }, function () {});
    running.catch(function () { running = null; camera(false); status.textContent = window.isSecureContext ? T.scanNoCamera : T.scanHttps; });
  };
  stopBtn.onclick = function () { stopCamera(); status.textContent = ""; };
  fileInput.onchange = function () {
    var file = fileInput.files[0];
    if (!file) return;
    status.textContent = T.searching;
    scanPhoto(file).then(useCode, function () { status.textContent = T.scanFail; });
    fileInput.value = "";
  };
  draw();
  }

  if (window.SERVER.admin) start(); else showLogin();
})();
