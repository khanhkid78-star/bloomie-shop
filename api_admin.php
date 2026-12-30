<?php
require_once 'db.php';

$action = $_GET['action'] ?? '';
$data   = getJsonBody();

// ===== SẢN PHẨM =====
if ($action === 'products') {
    $stmt = $conn->query("SELECT product_id, product_name, price, old_price, stock, is_active, is_featured FROM products ORDER BY product_id DESC");
    jsonResponse(['status' => 'success', 'data' => $stmt->fetchAll()]);
}

if ($action === 'update_product' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $id    = (int)$data['product_id'];
    $name  = $data['product_name'];
    $price = $data['price'];
    $stock = $data['stock'];
    $active= isset($data['is_active']) ? (int)$data['is_active'] : 1;

    $stmt = $conn->prepare("UPDATE products SET product_name=?, price=?, stock=?, is_active=? WHERE product_id=?");
    $stmt->execute([$name, $price, $stock, $active, $id]);
    jsonResponse(['status' => 'success', 'message' => 'Cập nhật thành công']);
}

if ($action === 'delete_product' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $id = (int)$data['product_id'];
    $conn->prepare("UPDATE products SET is_active=0 WHERE product_id=?")->execute([$id]); // soft delete
    jsonResponse(['status' => 'success', 'message' => 'Đã ẩn sản phẩm']);
}

// ===== ĐƠN HÀNG =====
if ($action === 'orders') {
    $status = $_GET['status'] ?? '';
    $sql = "SELECT * FROM orders";
    if ($status) $sql .= " WHERE status = " . $conn->quote($status);
    $sql .= " ORDER BY created_at DESC LIMIT 200";
    $stmt = $conn->query($sql);
    jsonResponse(['status' => 'success', 'data' => $stmt->fetchAll()]);
}

if ($action === 'update_status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $order_id = (int)$data['order_id'];
    $status   = $data['status'];
    $note     = $data['note'] ?? '';

    $old = $conn->query("SELECT status FROM orders WHERE order_id=$order_id")->fetchColumn();
    $conn->prepare("UPDATE orders SET status=? WHERE order_id=?")->execute([$status, $order_id]);
    $conn->prepare("INSERT INTO order_status_history (order_id, old_status, new_status, note) VALUES (?,?,?,?)")
         ->execute([$order_id, $old, $status, $note]);

    jsonResponse(['status' => 'success', 'message' => 'Đã cập nhật trạng thái']);
}

// ===== THỐNG KÊ NHANH =====
if ($action === 'stats') {
    $stats = [
        'total_orders'   => $conn->query("SELECT COUNT(*) FROM orders")->fetchColumn(),
        'pending'        => $conn->query("SELECT COUNT(*) FROM orders WHERE status='pending'")->fetchColumn(),
        'revenue'        => $conn->query("SELECT COALESCE(SUM(total_amount),0) FROM orders WHERE status IN ('delivered','shipping')")->fetchColumn(),
        'products'       => $conn->query("SELECT COUNT(*) FROM products WHERE is_active=1")->fetchColumn(),
        'low_stock'      => $conn->query("SELECT COUNT(*) FROM products WHERE stock < 5 AND is_active=1")->fetchColumn()
    ];
    jsonResponse(['status' => 'success', 'data' => $stats]);
}

if ($action === 'users') {
    $rows = $conn->query("
        SELECT u.user_id, u.email, u.full_name, u.phone, r.role_name AS role
        FROM users u JOIN roles r ON r.role_id = u.role_id
        ORDER BY u.user_id
    ")->fetchAll();
    jsonResponse(['status' => 'success', 'data' => $rows]);
}

if ($action === 'set_role' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $map = ['admin' => 1, 'clerk' => 2, 'customer' => 3];
    $email = trim($data['email'] ?? '');
    $role = $map[$data['role'] ?? ''] ?? 0;
    if ($email === '' || !$role) jsonResponse(['status' => 'error', 'message' => 'Vai trò không hợp lệ'], 400);
    $conn->prepare("UPDATE users SET role_id = ? WHERE email = ?")->execute([$role, $email]);
    jsonResponse(['status' => 'success']);
}

jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);