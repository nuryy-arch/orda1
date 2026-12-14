<?php
// Единая точка входа: index.php?action=...
require __DIR__ . '/lib.php';
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
start_session();
$action = $_GET['action'] ?? '';

function reader(): ?array {
    if (empty($_SESSION['user'])) return null;
    $u = query('SELECT name, grp FROM users WHERE id = ?', [$_SESSION['user']])->fetch();
    return $u ?: null;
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

case 'register':
    if (!in_college(client_ip())) fail(403, 'network');
    $login = strtolower(input('login', 40)); $name = input('name', 80); $grp = input('group', 40);
    $password = (string)($_POST['password'] ?? '');
    check_attempts($login);
    if (!preg_match('/^[a-z0-9._-]{3,40}$/', $login) || $name === '' || $grp === '' || strlen($password) < 6) fail(422, 'fields');
    if (query('SELECT 1 FROM users WHERE login = ?', [$login])->fetch()) { note_attempt($login); fail(409, 'loginTaken'); }
    query('INSERT INTO users (login, name, grp, password, created) VALUES (?,?,?,?,?)',
        [$login, $name, $grp, password_hash($password, PASSWORD_DEFAULT), date('Y-m-d')]);
    session_regenerate_id(true);
    $_SESSION['user'] = (int)db()->lastInsertId();
    reply();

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
    $delta = input('delta') === '1' ? 1 : -1;
    query('UPDATE books SET taken = taken + ? WHERE id = ? AND taken + ? BETWEEN 0 AND total', [$delta, (int)input('id'), $delta]);
    reply(['books' => all_books()]);

case 'book_delete':
    $old = query('SELECT * FROM books WHERE id = ?', [(int)input('id')])->fetch();
    if ($old) {
        if ($old['pdf'] !== '') @unlink($CFG['data_dir'] . '/books/' . basename($old['pdf']));
        if (strpos($old['cover'], 'uploads/covers/') === 0) @unlink(__DIR__ . '/../uploads/covers/' . basename($old['cover']));
        query('DELETE FROM books WHERE id = ?', [$old['id']]);
    }
    reply(['books' => all_books()]);

case 'students':
    reply(['students' => query('SELECT id, name, grp, card FROM users WHERE card IS NOT NULL ORDER BY grp, name')->fetchAll()]);

case 'students_import':
    // По одному студенту в строке: ФИО;группа;штрихкод (разделитель - точка с запятой или табуляция)
    $lines = preg_split('/\r\n|\r|\n/', (string)($_POST['text'] ?? ''));
    $added = 0; $skipped = [];
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '') continue;
        $parts = array_map('trim', preg_split('/[;\t]/', $line));
        if (count($parts) < 3 || $parts[0] === '' || $parts[1] === '' || $parts[2] === '') { $skipped[] = $line; continue; }
        [$name, $grp, $card] = [mb_substr_safe($parts[0], 80), mb_substr_safe($parts[1], 40), mb_substr_safe($parts[2], 60)];
        if (!preg_match('/^[0-9A-Za-z-]{3,60}$/', $card)) { $skipped[] = $line; continue; }
        if (query('SELECT 1 FROM users WHERE card = ?', [$card])->fetch()) { $skipped[] = $line; continue; }
        $login = 'card-' . $card;
        if (query('SELECT 1 FROM users WHERE login = ?', [$login])->fetch()) { $skipped[] = $line; continue; }
        query('INSERT INTO users (login, name, grp, password, card, created) VALUES (?,?,?,?,?,?)',
            [$login, $name, $grp, '', $card, date('Y-m-d')]);
        $added++;
    }
    reply(['added' => $added, 'skipped' => $skipped, 'students' => query('SELECT id, name, grp, card FROM users WHERE card IS NOT NULL ORDER BY grp, name')->fetchAll()]);

case 'student_delete':
    query('DELETE FROM users WHERE id = ? AND card IS NOT NULL', [(int)input('id')]);
    reply(['students' => query('SELECT id, name, grp, card FROM users WHERE card IS NOT NULL ORDER BY grp, name')->fetchAll()]);
}
fail(404, 'action');
