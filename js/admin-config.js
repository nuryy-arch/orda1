/* Вход на страницу библиотекаря (admin.html).
   Пароль не записывайте в файлы. Сменить его: как это сделать, написано в README.md */
window.ADMIN = {
  login: "admin",
  passwordHash: "a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3"
};

(function () {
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
  /* true, если логин и пароль библиотекаря верны; вход запоминается до закрытия вкладки */
  window.ADMIN.signIn = function (login, password) {
    var A = window.ADMIN;
    if (String(login).trim() !== A.login || sha256(password) !== A.passwordHash) return false;
    try { sessionStorage.setItem("ordaAdmin", A.passwordHash); } catch (e) {}
    return true;
  };
})();
