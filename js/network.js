/* Чтение книг только из сети колледжа.
   Впишите внешний IP-адрес интернета колледжа. Узнать его: подключитесь к Wi-Fi колледжа
   и откройте admin.html, после входа вверху будет «IP этой сети».
   Можно несколько адресов и подсети: ["203.0.113.10", "203.0.113.0/24"].
   Пока список пуст, книги не открываются ни у кого. */
window.NETWORK = {
  allowedIPs: []
};

(function () {
  function num(ip) { return ip.split(".").reduce(function (n, part) { return n * 256 + Number(part); }, 0); }
  window.NETWORK.allows = function (ip) {
    return window.NETWORK.allowedIPs.some(function (rule) {
      var p = String(rule).trim().split("/"), size = Math.pow(2, 32 - (p[1] === undefined ? 32 : Number(p[1])));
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
