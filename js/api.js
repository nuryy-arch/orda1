/* Запросы к серверу и подсчёт свободных экземпляров */
(function () {
  window.STOCK = {
    free: function (b) { return Math.max(0, b.total - b.taken); }
  };
  window.API = {
    post: function (action, data) {
      var body = data instanceof FormData ? data : new URLSearchParams(data || {});
      return fetch("api/index.php?action=" + action, {
        method: "POST", body: body, credentials: "same-origin",
        headers: { "X-CSRF-Token": window.SERVER ? window.SERVER.csrf : "" }
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok || !d.ok) throw new Error(d.error || "serverError");
          return d;
        });
      });
    },
    /* Понятный текст ошибки */
    message: function (err) {
      var T = window.APP.T;
      var map = { wrong: T.loginWrong, cardUnknown: T.cardUnknown, network: T.netOutside, isbnExists: T.isbnExists, tooBig: T.tooBig, fileType: T.fileType, fields: T.fields, loginTaken: T.loginTaken, tooMany: T.tooMany, noReader: T.noReader, noCopies: T.noCopies, alreadyHas: T.alreadyHas, badRequest: T.badRequest, hasLoans: T.hasLoans, login: T.needLogin };
      return map[err.message] || T.serverError;
    }
  };
})();
