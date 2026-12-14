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
  var TABS = [["give", T.tabGive], ["ret", T.tabRet], ["add", T.tabAdd], ["del", T.tabDel], ["students", T.students]];
  main.innerHTML = '<div class="page"><div class="wrap"><h1 class="page-title">' + T.admin + '</h1><p class="lead">' + T.adminLead + '</p>' +
    '<div class="row tabs" id="tabs">' + TABS.map(function (t) { return '<button type="button" class="btn" data-tab="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>" +
    '<div class="status" id="status" role="status"></div>' +
    '<div class="row scan" id="scanRow"><button type="button" class="btn" id="scanCam">' + T.scanCamera + '</button><label class="btn">' + T.scanPhoto + '<input type="file" id="scanFile" accept="image/*" class="sr"></label><button type="button" class="btn dark" id="scanStop" hidden>' + T.scanStop + '</button></div><div id="reader" hidden></div>' +
    '<section class="panel" id="addPanel" hidden><h2>' + T.addByIsbn + '</h2><form class="row" id="isbnForm"><input id="isbn" placeholder="ISBN" aria-label="ISBN" autocomplete="off"><button class="btn dark">' + T.find + "</button></form>" +
    '<form id="bookForm"><div class="fields">' +
      field("title", T.bookTitle + " *", "required") + field("author", T.bookAuthor + " *", "required") +
      select("category", T.category, D.categories.map(function (c) { return [c.id, L(c.name)]; })) +
      select("lang", T.language, [["kk", "Қазақша"], ["ru", "Русский"], ["en", "English"]]) +
      field("year", T.year, 'inputmode="numeric"') + field("isbn", "ISBN") +
      field("total", T.total + " *", 'type="number" min="0" step="1" required', "1") + field("taken", T.taken, 'type="number" min="0" step="1" required', "0") +
      field("coverUrl", T.coverUrl) + field("coverFile", T.coverFile, 'type="file" accept="image/jpeg,image/png,image/webp"') + field("pdfFile", T.pdfFile, 'type="file" accept="application/pdf"') +
    '</div><button class="btn">' + T.save + '</button> <button type="button" class="btn dark" id="newBook">' + T.newBook + '</button></form></section>' +
    '<div class="note" id="borrower" hidden></div>' +
    '<section class="panel" id="fund" hidden><h2 id="fundTitle"></h2><p id="giveHint">' + T.giveHint + "</p>" +
    '<input type="search" id="filter" placeholder="' + T.query + '" aria-label="' + T.query + '"><ul class="items" id="items"></ul></section>' +
    '<section class="panel" id="students" hidden><h2>' + T.students + '</h2><p class="lead">' + T.studentsLead + '</p>' +
    '<form id="studentsForm"><textarea name="text" rows="6" placeholder="' + T.importPlaceholder + '" required></textarea>' +
    '<button class="btn">' + T.importBtn + '</button></form><div class="status" id="studentsStatus" role="status"></div>' +
    '<div id="cardsBox" hidden><p class="note">' + T.cardsNote + '</p><p class="row"><button type="button" class="btn dark" id="printCards">' + T.printCards + '</button><button type="button" class="btn" id="saveCsv">' + T.saveCsv + '</button></p><div id="cards"></div></div>' +
    '<ul class="items" id="studentItems"></ul></section>' +
    '<p class="row actions"><button type="button" class="btn" id="logout">' + T.logout + '</button></p>' +
    '<p class="note" id="netInfo"></p></div></div>';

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
    var same = D.books.filter(function (b) {
      var have = clean(b.isbn);
      return have === isbn || (isbn.length === 10 && have.length === 13 && have.indexOf("978" + isbn.slice(0, 9)) === 0);
    })[0];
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

  var tab = "give";
  var borrower = null;   /* участник, чей QR отсканирован */
  var loans = [];        /* книги, записанные за участниками */
  function bookById(id) { return D.books.filter(function (x) { return String(x.id) === String(id); })[0]; }
  function bookRow(b, info, buttons, attrs) {
    return '<li data-id="' + esc(b.id) + '"' + (attrs || "") + '><div><a href="' + A.url("book.html", { id: b.id }) + '"><b>' + esc(b.title) + "</b></a><small>" + esc(b.author) + (b.isbn ? " · ISBN " + esc(b.isbn) : "") + "</small></div>" +
      info + '<div class="row">' + buttons + "</div></li>";
  }
  function draw() {
    if (tab !== "give" && tab !== "ret" && tab !== "del") return;
    var q = filter.value.trim(), rows = [];
    if (tab === "ret") {
      var words = A.norm(q).split(/\s+/);
      loans.forEach(function (l) {
        var b = bookById(l.book);
        if (!b || (borrower && String(l.user) !== String(borrower.id))) return;
        var who = A.norm(l.name + " " + l.grp);
        if (q && !A.matches(b, q) && !words.every(function (w) { return who.indexOf(w) > -1; })) return;
        rows.push(bookRow(b, "<div><b>" + esc(l.name) + "</b><small>" + esc(l.grp) + " · " + esc(l.date) + "</small></div>",
          '<button type="button" class="btn dark" data-do="ret">' + T.ret + "</button>", ' data-loan="' + esc(l.id) + '"'));
      });
      if (!borrower) D.books.forEach(function (b) {
        var anon = b.taken - loans.filter(function (l) { return String(l.book) === String(b.id); }).length;
        if (anon > 0 && (!q || A.matches(b, q))) rows.push(bookRow(b, "<div>" + T.issued + ": " + anon + "</div>", '<button type="button" class="btn dark" data-do="ret">' + T.ret + "</button>"));
      });
    } else {
      D.books.filter(function (b) { return q && A.matches(b, q); }).slice(0, 30).forEach(function (b) {
        var free = S.free(b);
        rows.push(bookRow(b, '<div class="avail' + (free ? "" : " none") + '">' + T.available + ": " + free + " " + T.of + " " + b.total + "</div>",
          tab === "give" ? '<button type="button" class="btn" data-do="give"' + (free ? "" : " disabled") + ">" + T.give + "</button>"
            : '<button type="button" class="btn dark" data-do="edit">' + T.edit + '</button><button type="button" class="btn" data-do="del">' + T.del + "</button>"));
      });
    }
    items.innerHTML = rows.slice(0, 50).join("") || "<li>" + (q ? T.nothing : tab === "ret" ? T.noIssued : T.typeBook) + "</li>";
  }
  function loadLoans() { return window.API.post("loans").then(function (r) { loans = r.loans; draw(); }).catch(showError); }
  function drawBorrower() {
    var box = document.getElementById("borrower");
    box.hidden = !borrower || (tab !== "give" && tab !== "ret");
    if (borrower) {
      box.innerHTML = T.readerIs + ": <b>" + esc(borrower.name) + "</b>, " + esc(borrower.grp) + ' <button type="button" class="more" id="clearReader">' + T.clearReader + "</button>";
      document.getElementById("clearReader").onclick = function () { borrower = null; drawBorrower(); draw(); };
    }
  }
  /* Отсканированный или введённый сканером код участника: true, если это не книга */
  function personCode(code) {
    if (/^ORDA-R:[0-9a-f]+$/.test(code)) {
      window.API.post("issue_request", { code: code }).then(function (r) {
        update(r);
        status.textContent = T.issued + ": " + r.title + " — " + r.name + ", " + r.grp;
        loadLoans();
      }).catch(showError);
      return true;
    }
    if (!/^[0-9A-Za-z-]{3,60}$/.test(code) || /^97[89]\d{10}$/.test(code.replace(/-/g, ""))) return false;
    window.API.post("reader", { card: code }).then(function (r) {
      borrower = r.reader;
      if (tab !== "give" && tab !== "ret") showTab("give");
      filter.value = "";
      status.textContent = "";
      drawBorrower();
      draw();
    }).catch(function (err) {
      var isbn = findIsbn(code);
      if (isbn) { filter.value = isbn; draw(); } else showError(err);
    });
    return true;
  }
  function showTab(name) {
    tab = name;
    var list = name === "give" || name === "ret" || name === "del";
    document.getElementById("addPanel").hidden = name !== "add";
    document.getElementById("fund").hidden = !list;
    document.getElementById("students").hidden = name !== "students";
    document.getElementById("scanRow").hidden = name === "students";
    Array.prototype.forEach.call(document.querySelectorAll("#tabs .btn"), function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.classList.toggle("dark", on);
      b.setAttribute("aria-pressed", on);
      if (on && list) document.getElementById("fundTitle").textContent = b.textContent;
    });
    document.getElementById("giveHint").hidden = name !== "give";
    filter.value = "";
    status.textContent = "";
    stopCamera();
    drawBorrower();
    if (name === "ret") loadLoans();
    draw();
  }
  items.onclick = function (e) {
    var action = e.target.getAttribute("data-do");
    if (!action) return;
    var id = e.target.closest("li").getAttribute("data-id");
    var b = D.books.filter(function (x) { return String(x.id) === id; })[0];
    var done = { give: T.issued, ret: T.returned, del: T.deleted }[action] + ": " + b.title;
    if (action === "edit") { showTab("add"); edit(b); status.textContent = T.editing + ": " + b.title; window.scrollTo(0, 0); return; }
    if (action === "del") {
      if (!confirm(T.delAsk + " «" + b.title + "»?")) return;
      window.API.post("book_delete", { id: id }).then(function (r) { if (editing === b) clearForm(); update(r); status.textContent = done; }).catch(showError);
      return;
    }
    var loan = e.target.closest("li").getAttribute("data-loan"), request;
    if (action === "give" && borrower) request = window.API.post("issue", { user: borrower.id, book: id });
    else if (action === "ret" && loan) request = window.API.post("return", { loan: loan });
    else {
      if (action === "give" && !confirm(T.giveNoReader)) return;
      request = window.API.post("stock", { id: id, delta: action === "give" ? 1 : -1 });
    }
    var who = action === "give" && borrower ? " — " + borrower.name : "";
    request.then(function (r) { update(r); status.textContent = done + who; if (action === "ret") loadLoans(); }).catch(showError);
  };
  filter.oninput = draw;
  /* USB-сканер печатает код и нажимает Enter */
  filter.onkeydown = function (e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    var code = filter.value.trim();
    if (/^ORDA-/.test(code) && personCode(code)) filter.value = "";
  };
  document.getElementById("logout").onclick = function () {
    stopCamera().then(function () { return window.API.post("logout"); }).then(function () { location.reload(); });
  };

  /* ---------- Студенты: массовое добавление и список для удаления ---------- */
  var studentsPanel = document.getElementById("students"), studentItems = document.getElementById("studentItems"), studentsStatus = document.getElementById("studentsStatus");
  var students = [], created = [];
  function drawStudents() {
    studentItems.innerHTML = students.map(function (u) {
      return '<li data-id="' + esc(u.id) + '"><div><b>' + esc(u.name) + "</b><small>" + esc(u.grp) + " · " + esc(u.login) + "</small></div>" +
        "<div>" + u.books + " " + T.booksOnHand + "</div>" +
        '<div class="row"><button type="button" class="btn dark" data-do="newPassword">' + T.newPassword + '</button><button type="button" class="btn" data-do="delStudent">' + T.del + "</button></div></li>";
    }).join("") || "<li>" + T.noStudents + "</li>";
  }
  /* Карточки с логином, паролем и QR: показываются один раз после создания */
  function drawCards() {
    document.getElementById("cardsBox").hidden = !created.length;
    document.getElementById("cards").innerHTML = created.map(function (u) {
      return '<div class="pass">' + A.qr(u.card) + "<div><b>" + esc(u.name) + "</b><br>" + esc(u.grp) + "<br>" + T.loginName + ": <b>" + esc(u.login) + "</b><br>" + T.password + ": <b>" + esc(u.password) + "</b></div></div>";
    }).join("");
  }
  document.getElementById("printCards").onclick = function () { window.print(); };
  document.getElementById("saveCsv").onclick = function () {
    /* начало с = + - @ Excel считает формулой */
    function cell(v) { v = String(v).replace(/^([=+\-@])/, "'$1"); return '"' + v.replace(/"/g, '""') + '"'; }
    var rows = [["ФИО", "Группа", "Логин", "Пароль"]].concat(created.map(function (u) { return [u.name, u.grp, u.login, u.password]; }));
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map(function (r) { return r.map(cell).join(";"); }).join("\r\n")], { type: "text/csv" }));
    a.download = "logins.csv";
    document.body.appendChild(a); a.click(); a.remove();
  };
  document.querySelector('[data-tab="students"]').addEventListener("click", function () {
    window.API.post("students").then(function (r) { students = r.students; drawStudents(); }).catch(showError);
  });
  document.getElementById("studentsForm").onsubmit = function (e) {
    e.preventDefault();
    var button = e.target.querySelector("button");
    button.disabled = true;
    window.API.post("students_import", new FormData(e.target)).then(function (r) {
      students = r.students;
      created = created.concat(r.created);
      drawStudents();
      drawCards();
      studentsStatus.textContent = T.studentsAdded + ": " + r.created.length + (r.skipped.length ? ". " + T.studentsSkipped + ": " + r.skipped.length + " (" + r.skipped.slice(0, 5).join(" | ") + ")" : "");
      if (!r.skipped.length) e.target.reset();
    }).catch(showError).then(function () { button.disabled = false; });
  };
  studentItems.onclick = function (e) {
    var action = e.target.getAttribute("data-do");
    if (!action) return;
    var id = e.target.closest("li").getAttribute("data-id"), u = students.filter(function (x) { return String(x.id) === id; })[0];
    if (action === "newPassword") {
      if (!confirm(T.newPassword + ": " + u.name + "?")) return;
      window.API.post("student_password", { id: id }).then(function (r) { students = r.students; created = created.concat(r.created); drawStudents(); drawCards(); }).catch(showError);
      return;
    }
    if (!confirm(T.delStudentAsk + " «" + u.name + "»?")) return;
    window.API.post("student_delete", { id: id }).then(function (r) { students = r.students; drawStudents(); }).catch(showError);
  };

  /* ---------- Сканирование QR-кода и штрихкода (ZXing) ---------- */
  var reader = document.getElementById("reader"), camBtn = document.getElementById("scanCam"), stopBtn = document.getElementById("scanStop"), fileInput = document.getElementById("scanFile");

  /* ISBN из текста кода: ISBN-13 (978/979) или ISBN-10, в том числе внутри ссылки */
  function findIsbn(text) {
    var parts = String(text).match(/[0-9][0-9\- ]{8,}[0-9Xx]/g) || [];
    for (var i = 0; i < parts.length; i++) {
      var c = clean(parts[i]);
      if (/^97[89]\d{10}$/.test(c) || /^\d{9}[\dX]$/.test(c)) return c;
    }
    return "";
  }
  var scanner = window.SCAN.attach({
    reader: reader, camBtn: camBtn, stopBtn: stopBtn, fileInput: fileInput,
    formats: ["Code128", "EAN13", "QRCode"],
    setStatus: function (s) { status.textContent = s; },
    aimText: T.scanAim, noCameraText: T.scanNoCamera, failText: T.scanFail, searchText: T.searching,
    pick: function (texts) { return texts.filter(findIsbn)[0] || texts[0] || ""; },
    onCode: function (text) {
      if (tab !== "add" && tab !== "del" && personCode(String(text).trim())) return;
      var isbn = findIsbn(text);
      if (!isbn) { status.textContent = T.scanNoIsbn + " " + String(text).slice(0, 80); return; }
      if (tab !== "add") { filter.value = isbn; status.textContent = "ISBN " + isbn; draw(); return; }
      document.getElementById("isbn").value = isbn;
      document.getElementById("isbnForm").requestSubmit();
    }
  });
  function stopCamera() { return scanner.stopCamera(); }
  document.getElementById("tabs").onclick = function (e) {
    var name = e.target.getAttribute("data-tab");
    if (name) showTab(name);
  };
  showTab("give");
  }


  if (window.SERVER.admin) start(); else showLogin();
})();
