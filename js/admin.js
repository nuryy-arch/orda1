/* Страница библиотекаря: добавление по ISBN и учёт экземпляров */
(function () {
  var A = window.APP, D = A.D, T = A.T, esc = A.esc, L = A.L, S = window.STOCK;
  var main = document.getElementById("main");
  var CFG = window.ADMIN, SESSION = "ordaAdmin";

  /* SHA-256: пароль в admin-config.js хранится не открытым текстом */
  function sha256(text) {
    var bytes = Array.prototype.slice.call(new TextEncoder().encode(text)), bits = bytes.length * 8, i, j;
    bytes.push(128);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push(Math.floor(bits / Math.pow(2, i * 8)) & 255);
    var H = [], K = [], n = 2, found = 0;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    while (found < 64) {
      for (j = 2; j * j <= n && n % j; j++) {}
      if (j * j > n) { if (found < 8) H.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))); found++; }
      n++;
    }
    function r(x, k) { return (x >>> k) | (x << (32 - k)); }
    for (var o = 0; o < bytes.length; o += 64) {
      var w = [], v = H.slice();
      for (i = 0; i < 64; i++) {
        if (i < 16) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
        else w[i] = (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
        var t1 = (v[7] + (r(v[4], 6) ^ r(v[4], 11) ^ r(v[4], 25)) + ((v[4] & v[5]) ^ (~v[4] & v[6])) + K[i] + w[i]) | 0;
        var t2 = ((r(v[0], 2) ^ r(v[0], 13) ^ r(v[0], 22)) + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]))) | 0;
        v.pop(); v.unshift((t1 + t2) | 0); v[4] = (v[4] + t1) | 0;
      }
      for (i = 0; i < 8; i++) H[i] = (H[i] + v[i]) | 0;
    }
    return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
  }
  function authed() { try { return sessionStorage.getItem(SESSION) === CFG.passwordHash; } catch (e) { return false; } }

  /* Окно входа. Пока вход не выполнен, остальная страница не строится */
  function showLogin() {
    main.innerHTML = '<div class="page"><div class="wrap"><form class="card login" id="adminLogin" style="transform:none"><img src="img/logo.png" alt="ORDA"><h1 class="page-title">' + T.adminLogin + "</h1>" +
      '<div class="login-fields"><label>' + T.loginName + '<input name="login" autocomplete="username" required></label><label>' + T.password + '<input name="password" type="password" autocomplete="current-password" required></label></div>' +
      '<button class="btn dark">' + T.login + '</button><div class="status" id="loginError" role="alert"></div></form></div></div>';
    document.getElementById("adminLogin").onsubmit = function (e) {
      e.preventDefault();
      var el = e.target.elements;
      if (el.login.value.trim() === CFG.login && sha256(el.password.value) === CFG.passwordHash) {
        try { sessionStorage.setItem(SESSION, CFG.passwordHash); } catch (err) {}
        start();
      } else {
        document.getElementById("loginError").textContent = T.loginWrong;
        el.password.value = "";
        el.password.focus();
      }
    };
  }

  function start() {

  function field(name, label, attrs, value) {
    return "<label>" + label + '<input name="' + name + '" ' + (attrs || "") + ' value="' + esc(value || "") + '"></label>';
  }
  function select(name, label, list) {
    return "<label>" + label + '<select name="' + name + '">' + list.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
  }
  main.innerHTML = '<div class="page"><div class="wrap"><h1 class="page-title">' + T.admin + '</h1><p class="lead">' + T.adminLead + '</p><p class="note" id="netInfo" style="margin:0 0 24px">' + T.netChecking + "</p>" +
    '<section class="panel"><h2>' + T.addByIsbn + '</h2><div class="row scan"><button type="button" class="btn" id="scanCam">' + T.scanCamera + '</button><label class="btn">' + T.scanPhoto + '<input type="file" id="scanFile" accept="image/*" class="sr"></label><button type="button" class="btn dark" id="scanStop" hidden>' + T.scanStop + '</button></div><div id="reader" hidden></div><form class="row" id="isbnForm"><input id="isbn" placeholder="ISBN" aria-label="ISBN" autocomplete="off"><button class="btn dark">' + T.find + "</button></form>" +
    '<form id="bookForm"><div class="fields">' +
      field("title", T.bookTitle + " *", "required") + field("author", T.bookAuthor + " *", "required") +
      select("category", T.category, D.categories.map(function (c) { return [c.id, L(c.name)]; })) +
      select("lang", T.language, [["kk", "Қазақша"], ["ru", "Русский"], ["en", "English"]]) +
      field("year", T.year, 'inputmode="numeric"') + field("isbn", "ISBN") +
      field("total", T.total + " *", 'type="number" min="0" step="1" required', "1") + field("taken", T.taken, 'type="number" min="0" step="1" required', "0") +
      field("cover", T.coverUrl) + field("file", T.fileUrl) +
    '</div><button class="btn">' + T.save + '</button></form><div class="status" id="status" role="status"></div></section>' +
    '<p class="row actions"><button type="button" class="btn dark" id="toggleFund" aria-expanded="false">' + T.fund + '</button><button type="button" class="btn dark" id="download">' + T.download + '</button><button type="button" class="btn" id="logout">' + T.logout + '</button></p>' +
    '<section class="panel" id="fund" hidden><h2>' + T.fund + '</h2><input type="search" id="filter" placeholder="' + T.query + '" aria-label="' + T.query + '"><ul class="items" id="items"></ul>' +
    '<p class="row" style="margin-top:18px"><button type="button" class="btn" id="reset">' + T.resetLocal + "</button></p></section></div></div>";

  var netInfo = document.getElementById("netInfo");
  window.NETWORK.currentIP().then(function (ip) {
    netInfo.textContent = T.netYourIp + ": " + ip + ". " + (window.NETWORK.allows(ip) ? T.netListed : T.netNotListed);
  }).catch(function () { netInfo.textContent = T.netError; });

  var form = document.getElementById("bookForm"), el = form.elements;
  var status = document.getElementById("status"), items = document.getElementById("items"), filter = document.getElementById("filter");
  var editing = null;   /* книга с тем же ISBN, уже имеющаяся в фонде */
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
      return fetch("api/kazneb?isbn=" + encodeURIComponent(typed || isbn))
        .then(function (r) { if (!r.ok) throw new Error("api/kazneb: " + r.status); return r.json(); })
        .then(function (r) { if (r.problem) { down = true; why = r.problem; } return parseKazneb(r.text); })
        .catch(function (e) { down = true; why = e.message; return null; });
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
    /* старый ISBN из 10 знаков на штрихкоде выглядит как 978... */
    editing = D.books.filter(function (b) {
      var have = clean(b.isbn);
      return have === isbn || (isbn.length === 10 && have.length === 13 && have.indexOf("978" + isbn.slice(0, 9)) === 0);
    })[0] || null;
    if (editing) {
      ["title", "author", "category", "lang", "year", "isbn", "cover", "file"].forEach(function (k) { el[k].value = editing[k] || ""; });
      el.total.value = editing.total == null ? 1 : editing.total;
      el.taken.value = editing.taken || 0;
      lock(true);
      status.textContent = T.isbnExists;
      return;
    }
    lock(false);
    el.isbn.value = isbn;
    status.textContent = T.searching;
    lookup(isbn, typed).then(function (b) {
      if (mine !== request) return;
      if (!b) { status.textContent = T.isbnMissing; el.title.focus(); return; }
      ["title", "author", "year", "cover"].forEach(function (k) { if (b[k]) el[k].value = b[k]; });
      if (b.lang === "ru" || b.lang === "en" || b.lang === "kk") el.lang.value = b.lang;
      status.textContent = T.isbnFound;
    }).catch(function (e) { if (mine === request) status.textContent = T.isbnOffline + (e.message ? " (KazNEB: " + e.message + ")" : ""); });
  };

  /* У существующей книги здесь меняется только количество */
  function lock(on) {
    ["title", "author", "category", "lang", "year", "isbn", "cover", "file"].forEach(function (k) { el[k].disabled = on; });
  }

  form.onsubmit = function (e) {
    e.preventDefault();
    var total = Number(el.total.value), taken = Number(el.taken.value), ok;
    if (taken > total) { status.textContent = T.stockBad; return; }
    if (editing) ok = S.setCount(editing, total, taken);
    else {
      var isbn = clean(el.isbn.value);
      var twin = isbn && D.books.filter(function (b) { return clean(b.isbn) === isbn; })[0];
      if (twin) { editing = twin; lock(true); status.textContent = T.isbnExists; return; }
      var now = new Date();
      var day = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
      ok = S.add({
        id: "u" + now.getTime(), title: el.title.value.trim(), author: el.author.value.trim(), category: el.category.value, lang: el.lang.value,
        year: el.year.value.trim(), isbn: isbn, cover: el.cover.value.trim(), file: el.file.value.trim(), size: "", views: 0, added: day, total: total, taken: taken
      });
    }
    var title = el.title.value;
    editing = null; lock(false); form.reset(); document.getElementById("isbn").value = "";
    status.textContent = ok ? T.saved + ": " + title : T.saveFail;
    draw();
  };

  function draw() {
    var q = filter.value.trim();
    /* на экране не больше 50 книг, остальные находятся поиском */
    items.innerHTML = D.books.filter(function (b) { return !q || A.matches(b, q); }).slice(-50).reverse().map(function (b) {
      var free = S.free(b), known = free !== null;
      return '<li data-id="' + esc(b.id) + '"><div><a href="' + A.url("book.html", { id: b.id }) + '"><b>' + esc(b.title) + "</b></a><small>" + esc(b.author) + (b.isbn ? " · ISBN " + esc(b.isbn) : "") + "</small></div>" +
        '<div class="avail' + (known && !free ? " none" : "") + '">' + (known ? T.available + ": " + free + " " + T.of + " " + b.total : T.stockUnknown) + "</div>" +
        '<div class="row"><button type="button" class="btn" data-do="give"' + (free ? "" : " disabled") + ">" + T.give + '</button><button type="button" class="btn dark" data-do="ret"' + (known && b.taken > 0 ? "" : " disabled") + ">" + T.ret + "</button>" +
        (S.isExtra(b) ? '<button type="button" class="btn" data-do="del">' + T.del + "</button>" : "") + "</div></li>";
    }).join("") || "<li>" + T.nothing + "</li>";
  }
  items.onclick = function (e) {
    var action = e.target.getAttribute("data-do");
    if (!action) return;
    var id = e.target.closest("li").getAttribute("data-id");
    var b = D.books.filter(function (x) { return String(x.id) === id; })[0];
    var ok = true;
    if (action === "give") ok = S.setCount(b, Number(b.total), (Number(b.taken) || 0) + 1);
    if (action === "ret") ok = S.setCount(b, Number(b.total), Number(b.taken) - 1);
    if (action === "del") {
      if (!confirm(T.delAsk + " «" + b.title + "»?")) return;
      ok = S.remove(b);
      if (editing === b) { editing = null; lock(false); form.reset(); }
    }
    if (!ok) status.textContent = T.saveFail;
    draw();
  };
  filter.oninput = draw;
  document.getElementById("download").onclick = function () {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([S.exportText()], { type: "text/javascript" }));
    a.download = "added.js";
    document.body.appendChild(a); a.click(); a.remove();
  };
  document.getElementById("reset").onclick = function () {
    if (confirm(T.resetAsk)) { S.reset(); location.reload(); }
  };
  document.getElementById("toggleFund").onclick = function () {
    var fund = document.getElementById("fund");
    fund.hidden = !fund.hidden;
    this.setAttribute("aria-expanded", !fund.hidden);
  };
  document.getElementById("logout").onclick = function () {
    try { sessionStorage.removeItem(SESSION); } catch (e) {}
    stopCamera().then(function () { location.reload(); });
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

  if (authed()) start(); else showLogin();
})();
