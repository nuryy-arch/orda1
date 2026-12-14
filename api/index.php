<?php
// Единая точка входа: index.php?action=...
require __DIR__ . '/lib.php';
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
start_session();
$action = $_GET['action'] ?? '';

function reader(): ?array {
    if (empty($_SESSION['user'])) return null;
    $u = query('SELECT name, grp, card FROM users WHERE id = ?', [$_SESSION['user']])->fetch();
    if (!$u) return null;
    return $u + ['loans' => query('SELECT book_id AS book, taken_at AS date FROM loans WHERE user_id = ? AND returned_at IS NULL', [$_SESSION['user']])->fetchAll()];
}
function students_list(): array {
    return query('SELECT u.id, u.name, u.grp, u.login, u.card,
        (SELECT COUNT(*) FROM loans l WHERE l.user_id = u.id AND l.returned_at IS NULL) AS books
        FROM users u ORDER BY u.grp, u.name')->fetchAll();
}
// Пароль без похожих знаков (0/o, 1/l/i), чтобы его было легко переписать с карточки
function new_password(): string {
    $abc = 'abcdefghjkmnpqrstuvwxyz23456789'; $p = '';
    for ($i = 0; $i < 8; $i++) $p .= $abc[random_int(0, strlen($abc) - 1)];
    return $p;
}
function active_loans(int $book): int {
    return (int)query('SELECT COUNT(*) FROM loans WHERE book_id = ? AND returned_at IS NULL', [$book])->fetchColumn();
}
// Записать книгу за читателем: свободный экземпляр уходит из наличия
function issue(int $user, int $book): array {
    db()->exec('BEGIN IMMEDIATE');
    $u = query('SELECT name, grp FROM users WHERE id = ?', [$user])->fetch();
    $b = query('SELECT title FROM books WHERE id = ?', [$book])->fetch();
    $error = !$u ? 'noReader' : (!$b ? 'noBook' : '');
    if (!$error && query('SELECT 1 FROM loans WHERE user_id = ? AND book_id = ? AND returned_at IS NULL', [$user, $book])->fetch()) $error = 'alreadyHas';
    if (!$error && !query('UPDATE books SET taken = taken + 1 WHERE id = ? AND taken < total', [$book])->rowCount()) $error = 'noCopies';
    if ($error) { db()->exec('ROLLBACK'); fail(409, $error); }
    query('INSERT INTO loans (user_id, book_id, taken_at) VALUES (?, ?, ?)', [$user, $book, date('Y-m-d')]);
    db()->exec('COMMIT');
    return ['title' => $b['title'], 'name' => $u['name'], 'grp' => $u['grp']];
}
function is_admin(): bool { return !empty($_SESSION['admin']); }
function reply(array $data = []): void {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data + ['ok' => true], JSON_UNESCAPED_UNICODE);
    exit;
}
function input(string $name, int $max = 300): string {
    $v = $_POST[$name] ?? '';
    return is_string($v) ? mb_substr_safe(trim($v), $max) : '';
}
function mb_substr_safe(string $s, int $max): string {
    preg_match('/^.{0,' . $max . '}/us', $s, $m);
    return $m[0] ?? '';
}

// Данные для страниц: подключается тегом <script>
if ($action === 'boot') {
    $data = [
        'books' => all_books(),
        'users' => (int)query('SELECT COUNT(*) FROM users')->fetchColumn(),
        'visitors' => (int)query('SELECT COUNT(*) FROM visitors')->fetchColumn(),
    ];
    $server = [
        'csrf' => $_SESSION['csrf'], 'user' => reader(), 'admin' => is_admin(),
        'inCollege' => in_college(client_ip()), 'ip' => is_admin() ? client_ip() : '',
        'maxPdfMb' => $GLOBALS['CFG']['max_pdf_mb'],
    ];
    $flags = JSON_UNESCAPED_UNICODE | JSON_HEX_TAG;
    header('Content-Type: application/javascript; charset=utf-8');
    echo 'window.SERVER=' . json_encode($server, $flags) . ';';
    echo 'window.DATA.books=' . json_encode($data['books'], $flags) . ';';
    echo 'window.DATA.settings.users=' . $data['users'] . ';';
    echo 'window.DATA.settings.visitors=' . $data['visitors'] . ';';
    exit;
}

// Выдача PDF: только из сети колледжа и только вошедшим
if ($action === 'file') {
    if (!is_admin() && !in_college(client_ip())) fail(403, 'network');
    if (!is_admin() && !reader()) fail(401, 'login');
    $b = query('SELECT pdf FROM books WHERE id = ?', [(int)($_GET['id'] ?? 0)])->fetch();
    $path = $b && $b['pdf'] !== '' ? $CFG['data_dir'] . '/books/' . basename($b['pdf']) : '';
    if (!$path || !is_file($path)) fail(404, 'noFile');
    session_write_close();
    header('Content-Type: application/pdf');
    header('Content-Disposition: inline; filename="book.pdf"');
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
}

// Всё остальное: только POST с токеном страницы
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, 'method');
if (empty($_POST) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) fail(413, 'tooBig');
if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) fail(403, 'csrf');

switch ($action) {
case 'visit':
    // Один браузер считается один раз. Боты без JavaScript и cookie сюда не доходят.
    $v = $_COOKIE['orda_v'] ?? '';
    if (!is_string($v) || !preg_match('/^[a-f0-9]{32}$/', $v)) $v = bin2hex(random_bytes(16));
    setcookie('orda_v', $v, ['expires' => time() + 31536000, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
    query('INSERT OR IGNORE INTO visitors VALUES (?, ?, ?)', [$v, date('Y-m-d'), date('Y-m-d')]);
    query('UPDATE visitors SET last = ? WHERE id = ?', [date('Y-m-d'), $v]);
    reply(['visitors' => (int)query('SELECT COUNT(*) FROM visitors')->fetchColumn()]);

case 'view':
    // Один просмотр книги от одного посетителя в день
    $id = (int)input('id');
    $key = date('Y-m-d') . ':' . $id;
    if (empty($_SESSION['seen'][$key])) {
        query('UPDATE books SET views = views + 1 WHERE id = ?', [$id]);
        $_SESSION['seen'][$key] = true;
    }
    reply(['views' => (int)query('SELECT views FROM books WHERE id = ?', [$id])->fetchColumn()]);

case 'login':
    check_attempts(input('login', 40));
    $u = query('SELECT id, password FROM users WHERE login = ?', [strtolower(input('login', 40))])->fetch();
    if (!$u || $u['password'] === '' || !password_verify((string)($_POST['password'] ?? ''), $u['password'])) { note_attempt(input('login', 40)); fail(401, 'wrong'); }
    session_regenerate_id(true);
    $_SESSION['user'] = (int)$u['id'];
    reply();

case 'card_login':
    // Вход студента по штрихкоду студенческого билета, без пароля.
    $card = input('card', 60);
    if ($card === '') fail(422, 'fields');
    check_attempts('card:' . $card);
    $u = query('SELECT id FROM users WHERE card = ?', [$card])->fetch();
    if (!$u) { note_attempt('card:' . $card); fail(401, 'cardUnknown'); }
    session_regenerate_id(true);
    $_SESSION['user'] = (int)$u['id'];
    reply();

case 'admin_login':
    check_attempts('admin:' . input('login', 60));
    $ok = $CFG['admin_password'] !== ''
        && hash_equals($CFG['admin_login'], input('login', 60))
        && hash_equals($CFG['admin_password'], (string)($_POST['password'] ?? ''));
    if (!$ok) { note_attempt('admin:' . input('login', 60)); fail(401, 'wrong'); }
    session_regenerate_id(true);
    $_SESSION['admin'] = true;
    reply();

case 'request_create':
    // Студент выбрал книгу: получает одноразовый QR, который сканирует библиотекарь
    $me = reader() ? (int)$_SESSION['user'] : 0;
    if (!$me) fail(401, 'login');
    $book = (int)input('book');
    if (!query('SELECT 1 FROM books WHERE id = ? AND taken < total', [$book])->fetch()) fail(409, 'noCopies');
    if (query('SELECT 1 FROM loans WHERE user_id = ? AND book_id = ? AND returned_at IS NULL', [$me, $book])->fetch()) fail(409, 'alreadyHas');
    query('DELETE FROM requests WHERE (user_id = ? AND book_id = ?) OR time < ?', [$me, $book, time() - 86400]);
    $code = 'ORDA-R:' . bin2hex(random_bytes(8));
    query('INSERT INTO requests VALUES (?, ?, ?, ?)', [$code, $me, $book, time()]);
    reply(['code' => $code]);

case 'logout':
    unset($_SESSION['user'], $_SESSION['admin']);
    session_regenerate_id(true);
    reply();
}

// Дальше только для библиотекаря
if (!is_admin()) fail(401, 'login');

// Проверяет загруженный файл и сохраняет под случайным именем
function upload(string $field, array $types, string $dir, int $maxMb): ?string {
    $f = $_FILES[$field] ?? null;
    if (!$f || $f['error'] === UPLOAD_ERR_NO_FILE) return null;
    if ($f['error'] === UPLOAD_ERR_INI_SIZE || $f['error'] === UPLOAD_ERR_FORM_SIZE || $f['size'] > $maxMb * 1048576) fail(413, 'tooBig');
    if ($f['error'] !== UPLOAD_ERR_OK) fail(500, 'upload');
    $type = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    if (!isset($types[$type])) fail(422, 'fileType');
    if (!is_dir($dir) && !@mkdir($dir, 0750, true)) fail(500, 'upload');
    $name = bin2hex(random_bytes(12)) . '.' . $types[$type];
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) fail(500, 'upload');
    if ($type !== 'application/pdf') chmod("$dir/$name", 0644);
    return $name;
}

switch ($action) {
case 'book_save':
    $id = (int)input('id');
    $old = $id ? query('SELECT * FROM books WHERE id = ?', [$id])->fetch() : null;
    if ($id && !$old) fail(404, 'noBook');
    $b = [
        'title' => input('title'), 'author' => input('author'), 'category' => input('category', 20),
        'lang' => input('lang', 2), 'year' => input('year', 4), 'isbn' => preg_replace('/[^0-9X]/', '', strtoupper(input('isbn', 20))),
    ];
    $total = filter_var(input('total'), FILTER_VALIDATE_INT);
    $taken = filter_var(input('taken'), FILTER_VALIDATE_INT);
    if ($b['title'] === '' || $b['author'] === '' || !preg_match('/^[a-z]{1,20}$/', $b['category'])
        || !in_array($b['lang'], ['kk', 'ru', 'en'], true) || $total === false || $taken === false
        || $total < 0 || $taken < 0 || $taken > $total) fail(422, 'fields');
    if ($b['isbn'] !== '' && $b['isbn'] !== ($old['isbn'] ?? '') && query('SELECT 1 FROM books WHERE isbn = ? AND id <> ?', [$b['isbn'], $id])->fetch()) fail(409, 'isbnExists');

    if ($id && $taken < active_loans($id)) fail(422, 'hasLoans');

    $cover = $old['cover'] ?? '';
    $url = input('coverUrl', 500);
    if ($url !== '' && preg_match('#^https://#i', $url)) $cover = $url;
    $img = upload('coverFile', ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'], __DIR__ . '/../uploads/covers', 5);
    if ($img) $cover = "uploads/covers/$img";

    $pdf = $old['pdf'] ?? ''; $size = $old['size'] ?? '';
    $newPdf = upload('pdfFile', ['application/pdf' => 'pdf'], $CFG['data_dir'] . '/books', (int)$CFG['max_pdf_mb']);
    if ($newPdf) {
        if ($pdf !== '') @unlink($CFG['data_dir'] . '/books/' . basename($pdf));
        $pdf = $newPdf;
        $bytes = filesize($CFG['data_dir'] . "/books/$newPdf");
        $size = $bytes >= 1048576 ? round($bytes / 1048576, 1) . ' MB' : max(1, round($bytes / 1024)) . ' KB';
    }
    $values = [$b['title'], $b['author'], $b['category'], $b['lang'], $b['year'], $b['isbn'], $cover, $pdf, $size, $total, $taken];
    if ($id) {
        query('UPDATE books SET title=?, author=?, category=?, lang=?, year=?, isbn=?, cover=?, pdf=?, size=?, total=?, taken=? WHERE id=?', [...$values, $id]);
    } else {
        query('INSERT INTO books (title, author, category, lang, year, isbn, cover, pdf, size, total, taken, added) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [...$values, date('Y-m-d')]);
    }
    reply(['books' => all_books()]);

case 'stock':
    // Выдача и возврат без читателя. Книги, записанные за читателями, так не возвращаются.
    $id = (int)input('id');
    if (input('delta') === '1') query('UPDATE books SET taken = taken + 1 WHERE id = ? AND taken < total', [$id]);
    else query('UPDATE books SET taken = taken - 1 WHERE id = ? AND taken > ?', [$id, active_loans($id)]);
    reply(['books' => all_books()]);

case 'reader':
    $u = query('SELECT id, name, grp FROM users WHERE card = ?', [input('card', 60)])->fetch();
    if (!$u) fail(404, 'noReader');
    reply(['reader' => $u]);

case 'issue':
    $info = issue((int)input('user'), (int)input('book'));
    reply($info + ['books' => all_books()]);

case 'issue_request':
    $r = query('SELECT * FROM requests WHERE code = ? AND time >= ?', [input('code', 60), time() - 86400])->fetch();
    if (!$r) fail(404, 'badRequest');
    $info = issue((int)$r['user_id'], (int)$r['book_id']);
    query('DELETE FROM requests WHERE code = ?', [$r['code']]);
    reply($info + ['books' => all_books()]);

case 'loans':
    reply(['loans' => query('SELECT l.id, l.user_id AS user, l.book_id AS book, l.taken_at AS date, u.name, u.grp
        FROM loans l JOIN users u ON u.id = l.user_id WHERE l.returned_at IS NULL ORDER BY l.id DESC')->fetchAll()]);

case 'return':
    db()->exec('BEGIN IMMEDIATE');
    $l = query('SELECT * FROM loans WHERE id = ? AND returned_at IS NULL', [(int)input('loan')])->fetch();
    if ($l) {
        query('UPDATE loans SET returned_at = ? WHERE id = ?', [date('Y-m-d'), $l['id']]);
        query('UPDATE books SET taken = taken - 1 WHERE id = ? AND taken > 0', [$l['book_id']]);
    }
    db()->exec('COMMIT');
    reply(['books' => all_books()]);

case 'book_delete':
    $old = query('SELECT * FROM books WHERE id = ?', [(int)input('id')])->fetch();
    if ($old) {
        if ($old['pdf'] !== '') @unlink($CFG['data_dir'] . '/books/' . basename($old['pdf']));
        if (strpos($old['cover'], 'uploads/covers/') === 0) @unlink(__DIR__ . '/../uploads/covers/' . basename($old['cover']));
        query('DELETE FROM books WHERE id = ?', [$old['id']]);
        query('DELETE FROM loans WHERE book_id = ?', [$old['id']]);
        query('DELETE FROM requests WHERE book_id = ?', [$old['id']]);
    }
    reply(['books' => all_books()]);

case 'students':
    reply(['students' => students_list()]);

case 'students_import':
    // По одному участнику в строке: ФИО;группа (третьим можно указать штрихкод его билета).
    // Логин, пароль и QR создаются здесь. Пароль виден только в этом ответе.
    $lines = preg_split('/\r\n|\r|\n/', (string)($_POST['text'] ?? ''));
    $created = []; $skipped = [];
    if (function_exists('set_time_limit')) set_time_limit(600);
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '') continue;
        $parts = array_map('trim', preg_split('/[;\t]/', $line));
        if (count($parts) < 2 || $parts[0] === '' || $parts[1] === '') { $skipped[] = $line; continue; }
        [$name, $grp] = [mb_substr_safe($parts[0], 80), mb_substr_safe($parts[1], 40)];
        $card = mb_substr_safe($parts[2] ?? '', 60);
        if ($card === '') $card = 'ORDA-S-' . bin2hex(random_bytes(6));
        if (!preg_match('/^[0-9A-Za-z-]{3,60}$/', $card)
            || query('SELECT 1 FROM users WHERE card = ? OR (name = ? AND grp = ?)', [$card, $name, $grp])->fetch()) { $skipped[] = $line; continue; }
        $n = (int)query('SELECT IFNULL(MAX(id), 0) + 1 FROM users')->fetchColumn();
        while (query('SELECT 1 FROM users WHERE login = ?', [$login = sprintf('st%04d', $n)])->fetch()) $n++;
        $password = new_password();
        query('INSERT INTO users (login, name, grp, password, card, created) VALUES (?,?,?,?,?,?)',
            [$login, $name, $grp, password_hash($password, PASSWORD_DEFAULT), $card, date('Y-m-d')]);
        $created[] = ['name' => $name, 'grp' => $grp, 'login' => $login, 'password' => $password, 'card' => $card];
    }
    reply(['created' => $created, 'skipped' => $skipped, 'students' => students_list()]);

case 'student_password':
    $u = query('SELECT id, name, grp, login, card FROM users WHERE id = ?', [(int)input('id')])->fetch();
    if (!$u) fail(404, 'noReader');
    $password = new_password();
    if (!$u['card']) $u['card'] = 'ORDA-S-' . bin2hex(random_bytes(6));
    query('UPDATE users SET password = ?, card = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $u['card'], $u['id']]);
    reply(['created' => [$u + ['password' => $password]], 'students' => students_list()]);

case 'student_delete':
    $id = (int)input('id');
    if (query('SELECT 1 FROM loans WHERE user_id = ? AND returned_at IS NULL', [$id])->fetch()) fail(409, 'hasLoans');
    foreach (['loans', 'requests'] as $t) query("DELETE FROM $t WHERE user_id = ?", [$id]);
    query('DELETE FROM users WHERE id = ?', [$id]);
    reply(['students' => students_list()]);
}
fail(404, 'action');
