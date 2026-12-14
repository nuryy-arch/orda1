<?php
// Общие функции сервера
error_reporting(E_ALL);
ini_set('display_errors', '0');

$CFG = is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : [];
$CFG += require __DIR__ . '/config.sample.php';
date_default_timezone_set($CFG['timezone']);

function fail(int $code, string $error): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $error]);
    exit;
}

function db(): PDO {
    global $CFG;
    static $db = null;
    if ($db) return $db;
    $dir = $CFG['data_dir'];
    if (!is_dir("$dir/books") && !@mkdir("$dir/books", 0750, true)) fail(500, 'data_dir');
    $db = new PDO("sqlite:$dir/library.sqlite", null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('CREATE TABLE IF NOT EXISTS books (
        id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, author TEXT NOT NULL,
        category TEXT NOT NULL, lang TEXT NOT NULL, year TEXT DEFAULT "", isbn TEXT DEFAULT "",
        cover TEXT DEFAULT "", pdf TEXT DEFAULT "", size TEXT DEFAULT "",
        total INTEGER NOT NULL DEFAULT 1, taken INTEGER NOT NULL DEFAULT 0,
        views INTEGER NOT NULL DEFAULT 0, added TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        grp TEXT NOT NULL, password TEXT NOT NULL, created TEXT NOT NULL,
        card TEXT UNIQUE DEFAULT NULL)');
    /* на случай обновления с прежней версии базы, где колонки card ещё нет */
    $cols = $db->query("PRAGMA table_info(users)")->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('card', $cols, true)) $db->exec('ALTER TABLE users ADD COLUMN card TEXT UNIQUE DEFAULT NULL');
    $db->exec('CREATE TABLE IF NOT EXISTS loans (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, book_id INTEGER NOT NULL,
        taken_at TEXT NOT NULL, returned_at TEXT DEFAULT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS requests (
        code TEXT PRIMARY KEY, user_id INTEGER NOT NULL, book_id INTEGER NOT NULL, time INTEGER NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS visitors (id TEXT PRIMARY KEY, first TEXT NOT NULL, last TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS attempts (ip TEXT NOT NULL, time INTEGER NOT NULL)');
    seed_catalog($db);
    return $db;
}

// Один раз загружает каталог РАБИС (api/catalog.json). Удалённые потом книги не возвращаются.
function seed_catalog(PDO $db): void {
    $file = __DIR__ . '/catalog.json';
    if ((int)$db->query('PRAGMA user_version')->fetchColumn() >= 1 || !is_file($file)) return;
    $rows = json_decode(file_get_contents($file), true);
    if (!is_array($rows)) return;
    $db->exec('BEGIN IMMEDIATE');
    if ((int)$db->query('PRAGMA user_version')->fetchColumn() < 1) {
        $st = $db->prepare('INSERT INTO books (title, author, category, lang, year, isbn, total, added) VALUES (?,?,?,?,?,?,?,?)');
        foreach ($rows as $r) $st->execute($r);
        $db->exec('PRAGMA user_version = 1');
    }
    $db->exec('COMMIT');
}

function query(string $sql, array $args = []): PDOStatement {
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}

function start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    ini_set('session.use_strict_mode', '1');
    session_name('orda');
    session_set_cookie_params(['path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}

function client_ip(): string {
    global $CFG;
    if ($CFG['trust_proxy'] && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $list = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
        return trim(end($list)); // последний адрес добавлен вашим прокси
    }
    return $_SERVER['REMOTE_ADDR'] ?? '';
}

// IP входит в одну из разрешённых подсетей (IPv4 и IPv6)
function in_college(string $ip): bool {
    global $CFG;
    $addr = @inet_pton($ip);
    if ($addr === false) return false;
    foreach ($CFG['college_networks'] as $rule) {
        [$net, $bits] = array_pad(explode('/', trim($rule), 2), 2, null);
        $net = @inet_pton($net);
        if ($net === false || strlen($net) !== strlen($addr)) continue;
        $bits = $bits === null ? strlen($net) * 8 : max(0, min((int)$bits, strlen($net) * 8));
        $bytes = intdiv($bits, 8);
        if (substr($addr, 0, $bytes) !== substr($net, 0, $bytes)) continue;
        $rest = $bits % 8;
        if ($rest && ((ord($addr[$bytes]) ^ ord($net[$bytes])) >> (8 - $rest))) continue;
        return true;
    }
    return false;
}

// Не больше 10 неудачных попыток за 10 минут для пары «адрес + логин».
// Отдельно по логину, потому что весь колледж может выходить в сеть с одного адреса.
function attempt_key(string $login): string { return client_ip() . '|' . strtolower($login); }
function check_attempts(string $login): void {
    query('DELETE FROM attempts WHERE time < ?', [time() - 600]);
    if (query('SELECT COUNT(*) FROM attempts WHERE ip = ?', [attempt_key($login)])->fetchColumn() >= 10) fail(429, 'tooMany');
}
function note_attempt(string $login): void { query('INSERT INTO attempts VALUES (?, ?)', [attempt_key($login), time()]); }

function book_public(array $b): array {
    return [
        'id' => (int)$b['id'], 'title' => $b['title'], 'author' => $b['author'], 'category' => $b['category'],
        'lang' => $b['lang'], 'year' => $b['year'], 'isbn' => $b['isbn'], 'cover' => $b['cover'],
        'size' => $b['size'], 'hasFile' => $b['pdf'] !== '', 'total' => (int)$b['total'],
        'taken' => (int)$b['taken'], 'views' => (int)$b['views'], 'added' => $b['added'],
    ];
}
function all_books(): array {
    return array_map('book_public', query('SELECT * FROM books ORDER BY id')->fetchAll());
}
