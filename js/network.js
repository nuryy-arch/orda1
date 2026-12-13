/* Чтение книг только из сети колледжа.
   Впишите внешний IP-адрес интернета колледжа. Узнать его: подключитесь к Wi-Fi колледжа
   и откройте admin.html, после входа вверху будет «IP этой сети».
   Можно несколько адресов и подсети: ["203.0.113.10", "203.0.113.0/24"].
   Пока список пуст, книги не открываются ни у кого. */
window.NETWORK = {
  allowedIPs: []
};

(function () {
  function num(ip) { return String(ip).split(".").reduce(function (n, part) { return n * 256 + Number(part); }, 0); }
  function isV4(ip) { return /^\d{1,3}(\.\d{1,3}){3}$/.test(String(ip)); }
  window.NETWORK.allows = function (ip) {
    /* IPv6-адрес (ipify иногда отдаёт его вместо IPv4) правилами вида a.b.c.d не проверить */
    if (!isV4(ip)) return false;
    return window.NETWORK.allowedIPs.some(function (rule) {
      var p = String(rule).trim().split("/");
      if (!isV4(p[0])) return false;
      var size = Math.pow(2, 32 - (p[1] === undefined ? 32 : Number(p[1])));
      return Math.floor(num(ip) / size) === Math.floor(num(p[0]) / size);
    });
  };
  /* Внешний адрес текущей сети (его сообщает сервис api.ipify.org) */
  window.NETWORK.currentIP = function () {
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 8000);
    return fetch("https://api.ipify.org?format=json", { cache: "no-store", signal: stop.signal })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { clearTimeout(timer); return d.ip; });
  };
})();
