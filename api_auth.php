<?php
require_once 'db.php';

$action = $_GET['action'] ?? '';
$data   = getJsonBody();

if ($action === 'register' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $name     = trim($data['name'] ?? '');
    $email    = trim($data['email'] ?? '');
    $password = $data['password'] ?? '';
    $phone    = trim($data['phone'] ?? '');

    if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        jsonResponse(['status' => 'error', 'message' => 'Dữ liệu không hợp lệ'], 400);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);

    try {
        $stmt = $conn->prepare("
            INSERT INTO users (username, email, password, full_name, phone, role_id)
            VALUES (?, ?, ?, ?, ?, 3)
        ");
        $stmt->execute([$email, $email, $hash, $name, $phone]);
        jsonResponse(['status' => 'success', 'message' => 'Đăng ký thành công']);
    } catch (PDOException $e) {
        if ($e->getCode() == 23000) {
            jsonResponse(['status' => 'error', 'message' => 'Email đã tồn tại'], 409);
        }
        jsonResponse(['status' => 'error', 'message' => $e->getMessage()], 500);
    }
}

if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $email    = trim($data['email'] ?? '');
    $password = $data['password'] ?? '';

    $stmt = $conn->prepare("
        SELECT u.user_id, u.username, u.email, u.password, u.full_name, u.phone, u.address,
               r.role_name
        FROM users u
        JOIN roles r ON u.role_id = r.role_id
        WHERE u.email = ? AND u.is_active = 1
    ");
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    $ok = false;
    if ($user) {
        $stored = (string)$user['password'];
        if (password_get_info($stored)['algo']) {
            $ok = password_verify($password, $stored);
        } else {
            $ok = hash_equals($stored, $password);
            if ($ok) {
                $rehash = password_hash($password, PASSWORD_DEFAULT);
                $fix = $conn->prepare("UPDATE users SET password = ? WHERE user_id = ?");
                $fix->execute([$rehash, $user['user_id']]);
            }
        }
    }
    if (!$ok) {
        jsonResponse(['status' => 'error', 'message' => 'Email hoặc mật khẩu không đúng'], 401);
    }

    unset($user['password']);
    $user['id']   = (int)$user['user_id'];
    $user['role'] = $user['role_name'];
    unset($user['user_id'], $user['role_name']);

    jsonResponse(['status' => 'success', 'user' => $user]);
}

if ($action === 'update_profile' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $userId   = (int)($data['user_id'] ?? 0);
    $emailKey = trim($data['email_login'] ?? '');

    if ($userId > 0) {
        $stmt = $conn->prepare("SELECT u.*, r.role_name FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ?");
        $stmt->execute([$userId]);
    } else {
        $stmt = $conn->prepare("SELECT u.*, r.role_name FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.email = ?");
        $stmt->execute([$emailKey]);
    }
    $user = $stmt->fetch();
    if (!$user) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy tài khoản'], 404);

    $name    = trim($data['full_name'] ?? $user['full_name']);
    $phone   = trim($data['phone'] ?? '');
    $address = trim($data['address'] ?? '');
    $email   = trim($data['email'] ?? $user['email']);
    $oldPass = $data['old_password'] ?? '';
    $newPass = $data['new_password'] ?? '';

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(['status' => 'error', 'message' => 'Email chưa đúng định dạng'], 400);
    }

    $hash = $user['password'];
    if ($newPass !== '') {
        if (!password_verify($oldPass, $user['password'])) {
            jsonResponse(['status' => 'error', 'message' => 'Mật khẩu hiện tại chưa đúng'], 400);
        }
        if (strlen($newPass) < 6) {
            jsonResponse(['status' => 'error', 'message' => 'Mật khẩu mới ít nhất 6 ký tự'], 400);
        }
        $hash = password_hash($newPass, PASSWORD_DEFAULT);
    }

    $dup = $conn->prepare("SELECT user_id FROM users WHERE (email = ? OR username = ?) AND user_id <> ?");
    $dup->execute([$email, $email, $user['user_id']]);
    if ($dup->fetch()) jsonResponse(['status' => 'error', 'message' => 'Email này đã được sử dụng'], 409);

    $upd = $conn->prepare("UPDATE users SET full_name=?, phone=?, address=?, email=?, username=?, password=? WHERE user_id=?");
    $upd->execute([$name, $phone ?: null, $address ?: null, $email, $email, $hash, $user['user_id']]);

    jsonResponse([
        'status'  => 'success',
        'message' => 'Đã lưu thông tin tài khoản',
        'user'    => [
            'id'        => (int)$user['user_id'],
            'email'     => $email,
            'name'      => $name,
            'full_name' => $name,
            'phone'     => $phone,
            'address'   => $address,
            'role'      => $user['role_name']
        ]
    ]);
}

if ($action === 'delete_account' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $userId = (int)($data['user_id'] ?? 0);
    if ($userId < 1) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy tài khoản'], 400);
    $conn->prepare("UPDATE users SET is_active=0 WHERE user_id=?")->execute([$userId]);
    jsonResponse(['status' => 'success', 'message' => 'Đã xóa tài khoản']);
}

jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);