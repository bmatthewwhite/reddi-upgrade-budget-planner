<?php
/*
 * Reddi Upgrade Budget Planner: estimate request mailer
 * --------------------------------------------------------------
 * Receives the "Schedule a Free Estimate" form, sends it with
 * WordPress's own mail (the same setup reddi.com's other forms use),
 * and saves a backup copy of every request.
 * Upload next to calculator.js in /home-systems-calculator/.
 */

/* ======================= SETTINGS ======================= */

// Who receives the requests. Add more addresses to the list if needed:
// array('brandonw@reddi.com', 'someone@reddi.com')
$TO_EMAILS  = array('brandonw@reddi.com');

$SUBJECT    = 'Website Lead: Upgrade Budget Planner Estimate Request';

// Backup copy of every request (a CSV you can open in Excel). It is saved
// in your account's home folder, one level ABOVE public_html, so it can't
// be opened from the web. Leave as is unless you want it somewhere else.
$BACKUP_FILE = 'auto';   // 'auto' = one level above public_html

/* ===================== END SETTINGS ===================== */

// Find WordPress (public_html) by looking upward from this folder, so the
// same file works in /home-systems-calculator/ and in its /staging/ copy.
$WP_ROOT = '';
for ($d = dirname(__DIR__), $i = 0; $i < 4; $i++, $d = dirname($d)) {
    if (file_exists($d . '/wp-load.php')) { $WP_ROOT = $d; break; }
    // Also works if this folder sits outside public_html and is linked in.
    if (file_exists($d . '/public_html/wp-load.php')) { $WP_ROOT = $d . '/public_html'; break; }
}
if ($BACKUP_FILE === 'auto') {
    $BACKUP_FILE = $WP_ROOT ? dirname($WP_ROOT) . '/upgrade-planner-requests.csv' : '';
}
// Copies in a folder named "staging" mark their emails as tests.
$IS_STAGING = basename(__DIR__) === 'staging';
if ($IS_STAGING) $SUBJECT = '[TEST] ' . $SUBJECT;

date_default_timezone_set('America/Chicago');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function reply($ok, $error = '') {
    echo json_encode($ok ? array('ok' => true) : array('ok' => false, 'error' => $error));
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    reply(false, 'method');
}

function field($key, $max) {
    $v = isset($_POST[$key]) ? (string) $_POST[$key] : '';
    $v = str_replace(array("\r", "\0"), '', $v);
    $v = trim($v);
    return function_exists('mb_substr') ? mb_substr($v, 0, $max, 'UTF-8') : substr($v, 0, $max);
}
function one_line($v) {
    return trim(preg_replace('/\s+/', ' ', $v));
}

// Spam traps: a hidden field people never see, and forms sent faster
// than a person could type. Blocked requests are still saved to the
// backup file (marked BLOCKED) but not emailed, and the visitor still
// sees "Thank you" so bots don't retry.
$blocked = '';
if (field('rlc_hp_x', 200) !== '' || field('company', 200) !== '') $blocked = 'hidden trap field was filled';
$elapsed = (int) field('elapsed', 10);
if ($elapsed > 0 && $elapsed < 3) $blocked = 'sent ' . $elapsed . 's after opening the form';

$name    = one_line(field('name', 100));
$street  = one_line(field('street', 150));
$city    = one_line(field('city', 80));
$state   = one_line(field('state', 20));
$zip     = one_line(field('zip', 10));
$phone   = one_line(field('phone', 20));
$email   = one_line(field('email', 120));
$notes   = field('notes', 1000);
$results = field('results', 4000);
$page    = one_line(field('page', 300));

if ($name === '' || $street === '' || $city === '' || $state === '' || $zip === '' || $phone === '') {
    http_response_code(400);
    reply(false, 'missing');
}
if (!preg_match('/^\d{5}(-\d{4})?$/', $zip)) {
    http_response_code(400);
    reply(false, 'zip');
}
if (strlen(preg_replace('/\D/', '', $phone)) < 10) {
    http_response_code(400);
    reply(false, 'phone');
}
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    reply(false, 'email');
}

$when  = date('M j, Y g:i A T');
$body  = "New free estimate request from the Upgrade Budget Planner.\n\n";
$body .= "CONTACT\n";
$body .= "Name:    $name\n";
$body .= "Address: $street, $city, $state $zip\n";
$body .= "Phone:   $phone\n";
$body .= "Email:   " . ($email !== '' ? $email : '(not given)') . "\n";
if ($notes !== '') $body .= "\nCOMMENTS\n$notes\n";
$body .= "\nPLANNER RESULTS\n$results\n";
$body .= "\n--\nSent $when" . ($page !== '' ? " from $page" : '') . "\n";

/* ---------- Send with WordPress (wp_mail) ---------- */
$emailStatus = 'not sent';
$wpLoad = ($WP_ROOT ? $WP_ROOT : dirname(__DIR__)) . '/wp-load.php';
if ($blocked !== '') {
    $emailStatus = 'BLOCKED as spam (' . $blocked . '), not emailed';
} elseif (file_exists($wpLoad)) {
    define('WP_USE_THEMES', false);
    ob_start();                 // keep any plugin output out of the reply
    require_once $wpLoad;

    $wpErr = '';
    add_action('wp_mail_failed', function ($e) use (&$wpErr) { $wpErr = $e->get_error_message(); });

    $headers = array('Content-Type: text/plain; charset=UTF-8');
    if ($email !== '') $headers[] = 'Reply-To: ' . preg_replace('/[<>"\\\\,;:]/', '', $name) . ' <' . $email . '>';

    if (wp_mail($TO_EMAILS, $SUBJECT . ' - ' . $name, $body, $headers)) {
        $emailStatus = 'sent';
    } else {
        $emailStatus = 'FAILED' . ($wpErr ? ' (' . $wpErr . ')' : '');
        error_log('Upgrade Budget Planner: wp_mail failed: ' . $emailStatus);
    }
    ob_end_clean();
    header('Content-Type: application/json; charset=utf-8');
} else {
    $emailStatus = 'FAILED (wp-load.php not found at ' . $wpLoad . ')';
    error_log('Upgrade Budget Planner: ' . $emailStatus);
}

/* ---------- Backup copy ---------- */
$saved = false;
// If the home folder can't be written to, save inside this folder in a
// "requests" subfolder that is locked from the web instead.
$fallbackDir = __DIR__ . '/requests';
if (!$BACKUP_FILE || !@is_writable(file_exists($BACKUP_FILE) ? $BACKUP_FILE : dirname($BACKUP_FILE))) {
    if (!is_dir($fallbackDir)) @mkdir($fallbackDir, 0750);
    if (!file_exists($fallbackDir . '/.htaccess')) {
        @file_put_contents($fallbackDir . '/.htaccess', "Require all denied\nDeny from all\n");
    }
    if (!file_exists($fallbackDir . '/index.html')) @file_put_contents($fallbackDir . '/index.html', '');
    $BACKUP_FILE = $fallbackDir . '/upgrade-planner-requests.csv';
}
if ($BACKUP_FILE) {
    $isNew = !file_exists($BACKUP_FILE);
    $fh = @fopen($BACKUP_FILE, 'a');
    if ($fh) {
        if (flock($fh, LOCK_EX)) {
            if ($isNew) fputcsv($fh, array('Date', 'Name', 'Street', 'City', 'State', 'ZIP', 'Phone', 'Email', 'Comments', 'Planner Results', 'Email Status'));
            $row = array($when, $name, $street, $city, $state, $zip, $phone, $email, $notes, $results, $emailStatus);
            // Stop spreadsheet formulas from running if someone types one in.
            foreach ($row as $i => $cell) {
                if (preg_match('/^(?:[=+@\t]|-(?! ))/', $cell)) $row[$i] = "'" . $cell;
            }
            $saved = fputcsv($fh, $row) !== false;
            flock($fh, LOCK_UN);
        }
        fclose($fh);
    } else {
        error_log('Upgrade Budget Planner: could not write backup file ' . $BACKUP_FILE);
    }
}

// The visitor sees success if the email went out OR the request was saved.
if ($blocked !== '' || $emailStatus === 'sent' || $saved) reply(true);

http_response_code(500);
reply(false, 'send');
