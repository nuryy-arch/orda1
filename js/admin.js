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

  /* Поиск в открытых базах книг */
  function lookup(isbn) {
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
    var isbn = clean(document.getElementById("isbn").value), mine = ++request;
    if (isbn.length !== 10 && isbn.length !== 13) { status.textContent = T.isbnBad; return; }
    form.reset();
    editing = null;
    var same = D.books.filter(function (b) { return clean(b.isbn) === isbn; })[0];
    if (same) { edit(same); status.textContent = T.isbnExists; return; }
    el.isbn.value = isbn;
    status.textContent = T.searching;
    lookup(isbn).then(function (b) {
      if (mine !== request) return;
      if (!b) { status.textContent = T.isbnMissing; el.title.focus(); return; }
      ["title", "author", "year"].forEach(function (k) { if (b[k]) el[k].value = b[k]; });
      if (b.cover) el.coverUrl.value = b.cover;
      if (b.lang === "ru" || b.lang === "en" || b.lang === "kk") el.lang.value = b.lang;
      status.textContent = T.isbnFound;
    }).catch(function () { if (mine === request) status.textContent = T.isbnOffline; });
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

  /* ---------- Сканирование QR-кода и штрихкода (ZXing) ---------- */
  var reader = document.getElementById("reader"), camBtn = document.getElementById("scanCam"), stopBtn = document.getElementById("scanStop"), fileInput = document.getElementById("scanFile");
  var stream = null, session = 0, canvas = document.createElement("canvas");

  ZXingWASM.prepareZXingModule({ overrides: { locateFile: function (path, prefix) {
    return /\.wasm$/.test(path) ? "js/vendor/" + path : prefix + path;
  } } });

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
  /* Читает коды из части изображения. Возвращает текст (сначала тот, где есть ISBN) или "" */
  function decode(source, width, height, crop, maxSide) {
    var sw = width * crop, sh = height * crop, k = Math.min(1, maxSide / Math.max(sw, sh));
    canvas.width = Math.round(sw * k);
    canvas.height = Math.round(sh * k);
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, (width - sw) / 2, (height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return ZXingWASM.readBarcodes(image, { formats: ["EAN13", "QRCode"], tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: 4 }).then(function (found) {
      var texts = found.filter(function (r) { return r.isValid; }).map(function (r) { return r.text; });
      return texts.filter(findIsbn)[0] || texts[0] || "";
    });
  }
  function camera(on) { reader.hidden = !on; stopBtn.hidden = !on; camBtn.disabled = on; fileInput.disabled = on; }
  function stopCamera() {
    session++;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
    reader.textContent = "";
    camera(false);
    return Promise.resolve();
  }
  camBtn.onclick = function () {
    var mine = ++session, video = document.createElement("video"), frame = 0;
    function failed() { if (mine !== session) return; stopCamera(); status.textContent = T.scanNoCamera; }
    camera(true);
    status.textContent = T.scanAim;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { failed(); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(function (s) {
      if (mine !== session) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s;
      var track = s.getVideoTracks()[0], can = track.getCapabilities ? track.getCapabilities() : {};
      if (can.focusMode && can.focusMode.indexOf("continuous") > -1) track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(function () {});
      if (can.zoom && can.zoom.max >= 2) track.applyConstraints({ advanced: [{ zoom: 2 }] }).catch(function () {});
      video.muted = true;
      video.setAttribute("playsinline", "");
      video.srcObject = s;
      reader.appendChild(video);
      return video.play().then(next);
    }).catch(failed);
    function next() {
      if (mine !== session) return;
      if (!video.videoWidth) { setTimeout(next, 100); return; }
      /* состояние на экране: по нему видно, идёт ли распознавание */
      status.textContent = T.scanAim + " 15–25 см. [" + video.videoWidth + "×" + video.videoHeight + " · " + (frame + 1) + "]";
      /* по очереди весь кадр и увеличенная середина */
      decode(video, video.videoWidth, video.videoHeight, frame++ % 2 ? 0.6 : 1, 1600).then(function (text) {
        if (mine !== session) return;
        if (!text) { setTimeout(next, 80); return; }
        stopCamera();
        useCode(text);
      }).catch(function (e) {
        if (mine !== session) return;
        stopCamera();
        status.textContent = T.scanFail + " (" + (e && e.message || e) + ")";
      });
    }
  };
  stopBtn.onclick = function () { stopCamera(); status.textContent = ""; };
  /* Фото пробуем в разных размерах и с увеличенной серединой */
  function decodePhoto(file) {
    var url = URL.createObjectURL(file), img = new Image();
    var tries = [[1, 1600], [1, 3000], [1, 900], [0.6, 1600], [0.35, 1600], [1, 500]];
    return new Promise(function (ok, fail) { img.onload = ok; img.onerror = fail; img.src = url; }).then(function step(_, i) {
      i = i || 0;
      if (i >= tries.length) return "";
      return decode(img, img.naturalWidth, img.naturalHeight, tries[i][0], tries[i][1]).then(function (text) { return text || step(null, i + 1); });
    }).finally(function () { URL.revokeObjectURL(url); });
  }
  fileInput.onchange = function () {
    var file = fileInput.files[0];
    if (!file) return;
    status.textContent = T.searching;
    decodePhoto(file).then(function (text) {
      if (text) useCode(text); else status.textContent = T.scanFail;
    }).catch(function (e) { status.textContent = T.scanFail + " (" + (e && e.message || e) + ")"; });
    fileInput.value = "";
  };
  draw();
  }

  if (window.SERVER.admin) start(); else showLogin();
})();
