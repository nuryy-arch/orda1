/* Объединяет книги из data.js, added.js и изменения из этого браузера */
(function () {
  var D = window.DATA, F = window.ADDED || {};
  var KEY = "ordaStock";
  var local = { books: [], stock: {}, removed: [] };
  try { Object.assign(local, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}

  /* Каталог из РАБИС (js/catalog.js) */
  D.books = D.books.concat((window.CATALOG || []).map(function (r, i) {
    return { id: 100001 + i, title: r[0], author: r[1], category: r[2], lang: r[3], year: r[4], isbn: r[5],
      total: r[6], taken: 0, added: r[7], cover: "", file: "", size: "", views: 0 };
  }));

  var baseIds = D.books.map(function (b) { return String(b.id); });
  var seen = {};
  /* Добавленные книги: из файла и из браузера, без повторов */
  var extra = (local.books || []).concat(F.books || []).filter(function (b) {
    var id = String(b.id);
    if (seen[id] || baseIds.indexOf(id) > -1) return false;
    seen[id] = true;
    return true;
  });
  var removed = (F.removed || []).concat(local.removed || []);
  local.removed = local.removed || [];
  D.books = D.books.concat(extra).filter(function (b) { return removed.indexOf(String(b.id)) === -1; });

  D.books.forEach(function (b) {
    Object.assign(b, (F.stock || {})[b.id], local.stock[b.id]);
  });

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(local)); return true; } catch (e) { return false; }
  }

  window.STOCK = {
    /* Сколько экземпляров свободно; null, если количество не указано */
    free: function (b) {
      var total = parseInt(b.total, 10);
      if (isNaN(total)) return null;
      return Math.max(0, total - (parseInt(b.taken, 10) || 0));
    },
    setCount: function (b, total, taken) {
      b.total = total; b.taken = taken;
      local.stock[b.id] = { total: total, taken: taken };
      return save();
    },
    add: function (b) {
      D.books.push(b); local.books.push(b);
      return save();
    },
    isExtra: function (b) { return baseIds.indexOf(String(b.id)) === -1; },
    remove: function (b) {
      var id = String(b.id);
      D.books.splice(D.books.indexOf(b), 1);
      local.books = local.books.filter(function (x) { return String(x.id) !== id; });
      delete local.stock[id];
      local.removed.push(id);
      removed.push(id);
      return save();
    },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} },
    /* Содержимое нового файла added.js */
    exportText: function () {
      var stock = Object.assign({}, F.stock, local.stock);
      var books = D.books.filter(function (b) { return baseIds.indexOf(String(b.id)) === -1; });
      books.forEach(function (b) { delete stock[b.id]; });
      return "/* Создано на странице библиотекаря. Положите этот файл в папку js. */\nwindow.ADDED = " + JSON.stringify({ books: books, stock: stock, removed: removed.filter(function (v, i) { return removed.indexOf(v) === i; }) }, null, 2) + ";\n";
    }
  };
})();
