#!/usr/bin/env python3
"""Переносит каталог РАБИС (файл FDOS/DataBase) в сайт.
Запуск из корня проекта:  python3 tools/rabis_import.py путь/к/DataBase
Создаёт js/catalog.js (статичный сайт) или api/catalog.json (серверная версия, ключ --server)."""
import collections, datetime, json, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rabis_parse import records

def one(f, c):
    return " ".join(next((x for x in f.get(c, []) if x), "").split())

def isbn(raw):
    """ISBN-13 без дефисов (как на штрихкоде); если номер с ошибкой, то только цифры."""
    s = raw.upper().replace("Х", "X").split("(")[0]
    d = re.sub(r"[^0-9X]", "", s)
    if len(d) == 10 and re.fullmatch(r"\d{9}[\dX]", d):
        if sum((10 - i) * (10 if c == "X" else int(c)) for i, c in enumerate(d)) % 11 == 0:
            core = "978" + d[:9]
            return core + str(-sum(int(c) * (1 if i % 2 == 0 else 3) for i, c in enumerate(core)) % 10)
    return d if 9 <= len(d) <= 13 else ""

# префикс ББК -> раздел сайта (первое совпадение)
BBK = [("32.81", "it"), ("32.97", "it"), ("32.973", "it"), ("2", "nat"), ("3", "eng"), ("4", "nat"), ("5", "nat"),
       ("63", "hist"), ("65.43", "serv"), ("65", "biz"), ("66", "soc"), ("67", "biz"), ("68", "other"),
       ("74", "edu"), ("75.8", "serv"), ("73", "it"), ("75", "other"), ("77", "serv"), ("80", "lang"), ("81", "lang"), ("82", "lit"), ("83", "lit"),
       ("84", "lit"), ("85", "art"), ("60", "soc"), ("8", "lang"), ("7", "other"), ("6", "soc"), ("8", "lit"), ("9", "other")]
# если ББК не указан: по рубрике
WORDS = [("it", "информат|программ|компьютер|ақпараттық"), ("hist", "истори|тарих"), ("biz", "эконом|право|құқық|бухгалт|менедж|маркетинг|финанс|қаржы"),
         ("edu", "педагог|образован|білім"), ("lang", "язык|тіл"), ("lit", "литератур|әдебиет"), ("nat", "математ|физик|хими|биолог|эколог|географ"),
         ("eng", "техник|строит|құрылыс|электро|энерг"), ("art", "искусств|өнер|дизайн"), ("soc", "социол|психолог|философ|полит|саясат")]

def category(f):
    bbk = one(f, 61).replace(" ", "")
    if re.match(r"\d", bbk):
        for prefix, cat in BBK:
            if bbk.startswith(prefix):
                return cat
    head = one(f, 57).lower()
    return next((cat for cat, rx in WORDS if re.search(rx, head)), "other")

def day(raw):
    m = re.match(r"\s*(\d\d?)[.,](\d\d?)[.,](\d{4}|\d\d)", raw)
    if not m:
        return ""
    d, mo, y = map(int, m.groups())
    y += 2000 if y < 100 else 0
    try:
        date = datetime.date(y, mo, d)
    except ValueError:
        return ""
    return date.isoformat() if datetime.date(2000, 1, 1) <= date <= datetime.date.today() else ""

def convert(path):
    books, stats = {}, collections.Counter()
    for _, f in records(path):
        stats["records"] += 1
        title = one(f, 21)
        if len(title) > 2 and title[0] == '"' and title[-1] == '"' and title.count('"') == 2:
            title = title[1:-1].strip()
        if not title:
            stats["no_title"] += 1
            continue
        sub, vol = one(f, 24).lstrip(": "), one(f, 23)
        if sub:
            title += ": " + sub
        if vol and vol != "0":
            title += ". " + vol
        authors = []
        for a in f.get(1, []) + f.get(6, []):
            a = " ".join(a.split())
            if a and a not in authors:
                authors.append(a)
        author = ", ".join(authors[:4]) or one(f, 26) or one(f, 25) or "—"
        year = one(f, 31)
        year = year if re.fullmatch(r"(19|20)\d\d", year) else ""
        lang = {"rus": "ru", "kaz": "kk", "eng": "en"}.get(one(f, 71).lower()) or ("kk" if re.search("[әғқңөұүһі]", title.lower()) else "ru")
        code = isbn(one(f, 52))
        key = tuple(x.lower() for x in (title, author, year, code, one(f, 30), lang))
        b = books.setdefault(key, {"title": title[:300], "author": author[:300], "category": category(f), "lang": lang,
                                   "year": year, "isbn": code, "inv": set(), "records": 0, "added": ""})
        b["records"] += 1
        b["inv"].update(x.strip() for x in f.get(68, []) if x.strip())
        b["added"] = max([b["added"]] + [day(x) for x in f.get(70, [])])
    out = []
    for b in books.values():
        stats["without_inventory"] += not b["inv"]
        b["total"] = len(b.pop("inv")) or b["records"]
        del b["records"]
        b["added"] = b["added"] or "2009-01-01"
        out.append(b)
    stats["books"] = len(out)
    stats["copies"] = sum(b["total"] for b in out)
    return out, stats

FIELDS = ["title", "author", "category", "lang", "year", "isbn", "total", "added"]

if __name__ == "__main__":
    books, stats = convert(sys.argv[1])
    rows = [[b[k] for k in FIELDS] for b in books]
    body = ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows)
    if "--server" in sys.argv:
        path, text = "api/catalog.json", "[\n" + body + "\n]\n"
    else:
        path, text = "js/catalog.js", ("/* Каталог из РАБИС. Создан tools/rabis_import.py.\n   [название, автор, раздел, язык, год, ISBN, всего экземпляров, дата поступления] */\n"
                                       "window.CATALOG = [\n" + body + "\n];\n")
    with open(path, "w", encoding="utf-8") as out:
        out.write(text)
    print(path, dict(stats), dict(collections.Counter(b["category"] for b in books)), dict(collections.Counter(b["lang"] for b in books)))
