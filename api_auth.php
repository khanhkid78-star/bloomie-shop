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

    if (!$user || !password_verify($password, $user['password'])) {
        jsonResponse(['status' => 'error', 'message' => 'Email hoặc mật khẩu không đúng'], 401);
    }

    unset($user['password']);
    $user['id']   = (int)$user['user_id'];
    $user['role'] = $user['role_name'];
    unset($user['user_id'], $user['role_name']);

    jsonResponse(['status' => 'success', 'user' => $user]);
}

if ($action === 'update_profile' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $userId  = (int)($data['user_id'] ?? 0);
    $name    = trim($data['full_name'] ?? '');
    $phone   = trim($data['phone'] ?? '');
    $address = trim($data['address'] ?? '');

    $stmt = $conn->prepare("UPDATE users SET full_name=?, phone=?, address=? WHERE user_id=?");
    $stmt->execute([$name, $phone, $address, $userId]);
    jsonResponse(['status' => 'success', 'message' => 'Cập nhật thành công']);
}

jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);