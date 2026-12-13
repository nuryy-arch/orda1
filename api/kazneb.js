// Функция Vercel: /api/kazneb?isbn=... Ищет книгу в открытом каталоге kazneb.kz.
// Возвращает текст страницы книги, только если на ней есть именно этот ISBN.

// В каталоге ISBN записан с дефисами, а штрихкод даёт только цифры: перебираем разбиения
function variants(typed, d) {
  const v = [], m = typed.match(/(?:97[89]-)?\d{1,5}-\d{1,7}-\d{1,7}-[\dX]/);
  if (m) v.push(m[0]);
  if (d.length === 13 && d.startsWith("978601")) {
    for (const n of [2, 3, 4, 5]) v.push(`978-601-${d.slice(6, 6 + n)}-${d.slice(6 + n, 12)}-${d[12]}`);
  }
  if (d.length === 10 && d.startsWith("9965")) {
    for (const n of [2, 3, 4]) v.push(`9965-${d.slice(4, 4 + n)}-${d.slice(4 + n, 9)}-${d[9]}`);
  }
  v.push(d);
  return [...new Set(v)];
}

const toText = (html) => html
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
  .replace(/<\/?(div|p|h[1-6]|li|tr|br|ul|table)\b[^>]*>/gi, "\n")
  .replace(/<[^>]*>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&ndash;/g, "–").replace(/&mdash;/g, "—").replace(/&laquo;/g, "«").replace(/&raquo;/g, "»")
  .replace(/&amp;/g, "&")
  .replace(/[^\S\n]+/g, " ").replace(/\s*\n\s*/g, "\n");

async function get(url, stop) {
  const left = stop - Date.now();
  if (left <= 0) throw new Error("timed out");
  const r = await fetch(url, { headers: { "User-Agent": "ORDA-College-Library" }, signal: AbortSignal.timeout(left) });
  if (!r.ok) throw new Error("kazneb.kz: HTTP " + r.status);
  return r.text();
}

module.exports = async (req, res) => {
  const typed = String(req.query.isbn || "").slice(0, 40);
  let d = typed.toUpperCase().replace(/[^0-9X]/g, "");
  d = (d.match(/97[89]\d{10}$/) || [d])[0];
  if (d.length !== 10 && d.length !== 13) return res.status(200).json({ text: "", problem: "" });
  if (!/^[0-9A-Z-]{1,40}$/.test(typed)) return res.status(200).json({ text: "", problem: "" });
  const same = new RegExp("(?<!\\d)" + d.split("").join("[-‐-– ]?") + "(?!\\d)");
  const stop = Date.now() + 50000; // KazNEB отвечает медленно
  try {
    // все варианты записи ISBN запрашиваются одновременно
    const lists = await Promise.allSettled(variants(typed, d).map((q) =>
      get("https://kazneb.kz/ru/catalogue/result?flt=top&q=" + encodeURIComponent(q), stop)));
    const ok = lists.filter((r) => r.status === "fulfilled").map((r) => r.value);
    if (!ok.length) throw lists[0].reason;
    const ids = [...new Set(ok.filter((l) => same.test(toText(l)))
      .flatMap((l) => [...l.matchAll(/catalogue\/view\/(\d+)/g)].map((m) => m[1])))].slice(0, 10);
    for (const id of ids) {
      const text = toText(await get("https://kazneb.kz/ru/catalogue/view/" + id, stop));
      if (same.test(text)) return res.status(200).json({ text, problem: "" });
    }
    res.status(200).json({ text: "", problem: "" });
  } catch (e) {
    res.status(200).json({ text: "", problem: String((e.cause && e.cause.code) || e.message) });
  }
};
