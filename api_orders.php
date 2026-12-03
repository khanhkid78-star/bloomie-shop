<?php
require_once 'db.php';

$action = $_GET['action'] ?? '';

if ($action === 'lookup') {
    $code = $_GET['code'] ?? $_GET['order_id'] ?? '';
    $stmt = $conn->prepare("
        SELECT o.*, 
               (SELECT JSON_ARRAYAGG(JSON_OBJECT(
                   'name', oi.product_name,
                   'size', oi.size_code,
                   'qty', oi.quantity,
                   'price', oi.unit_price,
                   'total', oi.line_total
               )) FROM order_items oi WHERE oi.order_id = o.order_id) AS items
        FROM orders o
        WHERE o.order_code = ? OR o.order_id = ?
    ");
    $stmt->execute([$code, $code]);
    $order = $stmt->fetch();
    if (!$order) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy đơn hàng'], 404);

    $order['items'] = json_decode($order['items'] ?? '[]', true);
    jsonResponse(['status' => 'success', 'data' => $order]);
}

if ($action === 'by_user') {
    $user_id = (int)($_GET['user_id'] ?? 0);
    $stmt = $conn->prepare("
        SELECT order_id, order_code, total_amount, status, created_at, delivery_date
        FROM orders WHERE user_id = ? ORDER BY created_at DESC
    ");
    $stmt->execute([$user_id]);
    jsonResponse(['status' => 'success', 'data' => $stmt->fetchAll()]);
}

if ($action === 'cancel' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = getJsonBody();
    $order_id = (int)($data['order_id'] ?? 0);
    $reason   = $data['reason'] ?? 'Khách hủy';

    $stmt = $conn->prepare("SELECT status FROM orders WHERE order_id=?");
    $stmt->execute([$order_id]);
    $st = $stmt->fetchColumn();
    if (!in_array($st, ['pending', 'confirmed'])) {
        jsonResponse(['status' => 'error', 'message' => 'Đơn hàng không thể hủy'], 400);
    }

    $conn->prepare("UPDATE orders SET status='cancelled', cancelled_reason=? WHERE order_id=?")
         ->execute([$reason, $order_id]);
    $conn->prepare("INSERT INTO order_status_history (order_id, old_status, new_status, note) VALUES (?,?, 'cancelled', ?)")
         ->execute([$order_id, $st, $reason]);

    // (Tùy chọn) hoàn stock lại
    jsonResponse(['status' => 'success', 'message' => 'Đã hủy đơn hàng']);
}

jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);