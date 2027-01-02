<?php
require_once 'db.php';

function findOrderRow(PDO $conn, array $data) {
    $id   = (int)($data['order_id'] ?? 0);
    $code = trim($data['order_code'] ?? '');
    if ($id > 0) {
        $s = $conn->prepare('SELECT * FROM orders WHERE order_id = ?');
        $s->execute([$id]);
        $row = $s->fetch();
        if ($row) return $row;
    }
    if ($code !== '') {
        $s = $conn->prepare('SELECT * FROM orders WHERE order_code = ?');
        $s->execute([$code]);
        $row = $s->fetch();
        if ($row) return $row;
    }
    return null;
}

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
    $email   = trim($_GET['email'] ?? '');

    $where = [];
    $params = [];
    if ($user_id > 0) { $where[] = 'o.user_id = ?'; $params[] = $user_id; }
    if ($email !== '') { $where[] = 'o.customer_email = ?'; $params[] = $email; }

    if (!$where) jsonResponse(['status' => 'success', 'data' => []]);

    $stmt = $conn->prepare("SELECT o.* FROM orders o WHERE " . implode(' OR ', $where) . " ORDER BY o.created_at DESC");
    $stmt->execute($params);
    $orders = $stmt->fetchAll();

    if ($orders) {
        $ids = array_column($orders, 'order_id');
        $in  = implode(',', array_fill(0, count($ids), '?'));
        $it  = $conn->prepare("SELECT order_id, product_id, product_name, size_code, quantity, unit_price FROM order_items WHERE order_id IN ($in)");
        $it->execute($ids);
        $by = [];
        foreach ($it->fetchAll() as $row) {
            $by[$row['order_id']][] = [
                'id'   => $row['product_id'],
                'name' => $row['product_name'],
                'size' => $row['size_code'],
                'q'    => (int)$row['quantity'],
                'u'    => (float)$row['unit_price']
            ];
        }
        foreach ($orders as &$o) {
            $o['items'] = $by[$o['order_id']] ?? [];
        }
        unset($o);
    }

    jsonResponse(['status' => 'success', 'data' => $orders]);
}

function ensureCancelStatus(PDO $conn) {
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        $conn->exec("ALTER TABLE orders MODIFY status enum('pending','confirmed','preparing','shipping','delivered','cancelled','refunded','cancel_requested') DEFAULT 'pending'");
    } catch (Throwable $e) {}
}

function restoreOrderStock(PDO $conn, $oid) {
    $items = $conn->prepare("SELECT product_id, quantity FROM order_items WHERE order_id=?");
    $items->execute([$oid]);
    $back = $conn->prepare("UPDATE products SET stock = stock + ? WHERE product_id=?");
    foreach ($items->fetchAll() as $it) {
        if ($it['product_id']) $back->execute([(int)$it['quantity'], (int)$it['product_id']]);
    }
}

if ($action === 'cancel' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureCancelStatus($conn);
    $data = getJsonBody();
    $order = findOrderRow($conn, $data);
    if (!$order) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy đơn hàng'], 404);

    $st = $order['status'];
    if ($st === 'cancel_requested') {
        jsonResponse(['status' => 'error', 'message' => 'Đơn đang chờ xác nhận hủy'], 400);
    }
    if (!in_array($st, ['pending', 'confirmed', 'preparing'], true)) {
        jsonResponse(['status' => 'error', 'message' => 'Đơn hàng không thể hủy'], 400);
    }

    $reason = $data['reason'] ?? 'Khách hủy';
    $oid = (int)$order['order_id'];

    $conn->prepare("UPDATE orders SET status='cancel_requested', cancelled_reason=? WHERE order_id=?")
         ->execute([$reason, $oid]);
    $conn->prepare("INSERT INTO order_status_history (order_id, old_status, new_status, note) VALUES (?,?, 'cancel_requested', ?)")
         ->execute([$oid, $st, $reason]);

    jsonResponse(['status' => 'success', 'message' => 'Đơn chuyển sang chờ hủy']);
}

if ($action === 'confirm_cancel' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureCancelStatus($conn);
    $data = getJsonBody();
    $order = findOrderRow($conn, $data);
    if (!$order) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy đơn hàng'], 404);
    if ($order['status'] !== 'cancel_requested') {
        jsonResponse(['status' => 'error', 'message' => 'Đơn không ở trạng thái chờ hủy'], 400);
    }
    $oid = (int)$order['order_id'];
    $conn->prepare("UPDATE orders SET status='cancelled' WHERE order_id=?")->execute([$oid]);
    $conn->prepare("INSERT INTO order_status_history (order_id, old_status, new_status, note) VALUES (?, 'cancel_requested', 'cancelled', 'Xác nhận hủy đơn')")
         ->execute([$oid]);
    restoreOrderStock($conn, $oid);
    jsonResponse(['status' => 'success', 'message' => 'Đã hủy đơn hàng']);
}

if ($action === 'upload_proof' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = getJsonBody();
    $order = findOrderRow($conn, $data);
    if (!$order) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy đơn hàng'], 404);
    if (($order['payment_method'] ?? '') !== 'bank') {
        jsonResponse(['status' => 'error', 'message' => 'Đơn này không thanh toán chuyển khoản'], 400);
    }

    $image = $data['image'] ?? '';
    if (!preg_match('#^data:image/(jpeg|jpg|png|webp);base64,#i', $image)) {
        jsonResponse(['status' => 'error', 'message' => 'Ảnh không đúng định dạng'], 400);
    }
    $bin = base64_decode(substr($image, strpos($image, ',') + 1), true);
    if ($bin === false || strlen($bin) < 32 || strlen($bin) > 2500000) {
        jsonResponse(['status' => 'error', 'message' => 'Ảnh quá lớn hoặc bị hỏng'], 400);
    }

    $dir = __DIR__ . '/uploads/proofs';
    if (!is_dir($dir) && !mkdir($dir, 0777, true)) {
        jsonResponse(['status' => 'error', 'message' => 'Không tạo được thư mục uploads/proofs'], 500);
    }

    $oid = (int)$order['order_id'];
    $file = $dir . '/' . $oid . '.jpg';
    if (function_exists('imagecreatefromstring')) {
        $im = @imagecreatefromstring($bin);
        if (!$im) jsonResponse(['status' => 'error', 'message' => 'Không đọc được ảnh'], 400);
        imagejpeg($im, $file, 82);
        imagedestroy($im);
    } else {
        file_put_contents($file, $bin);
    }

    $rel = 'uploads/proofs/' . $oid . '.jpg';
    $conn->prepare("UPDATE orders SET payment_proof=? WHERE order_id=?")->execute([$rel, $oid]);
    jsonResponse(['status' => 'success', 'message' => 'Đã lưu minh chứng', 'proof' => $rel . '?t=' . time()]);
}

if ($action === 'delete_proof' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = getJsonBody();
    $order = findOrderRow($conn, $data);
    if (!$order) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy đơn hàng'], 404);

    $oid = (int)$order['order_id'];
    $file = __DIR__ . '/uploads/proofs/' . $oid . '.jpg';
    if (is_file($file)) unlink($file);
    $conn->prepare("UPDATE orders SET payment_proof=NULL WHERE order_id=?")->execute([$oid]);
    jsonResponse(['status' => 'success', 'message' => 'Đã xóa minh chứng']);
}

if ($action === 'all') {
    $orders = $conn->query("SELECT * FROM orders ORDER BY created_at DESC")->fetchAll();
    if ($orders) {
        $ids = array_column($orders, 'order_id');
        $in  = implode(',', array_fill(0, count($ids), '?'));
        $it  = $conn->prepare("SELECT order_id, product_id, product_name, size_code, quantity, unit_price FROM order_items WHERE order_id IN ($in)");
        $it->execute($ids);
        $by = [];
        foreach ($it->fetchAll() as $row) {
            $by[$row['order_id']][] = [
                'id' => $row['product_id'], 'name' => $row['product_name'],
                'size' => $row['size_code'], 'q' => (int)$row['quantity'], 'u' => (float)$row['unit_price']
            ];
        }
        foreach ($orders as &$o) { $o['items'] = $by[$o['order_id']] ?? []; }
        unset($o);
    }
    jsonResponse(['status' => 'success', 'data' => $orders]);
}

if ($action === 'update_status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = getJsonBody();
    $orderId = (int)($data['order_id'] ?? 0);
    $map = [
        'pending' => 'pending', 'confirmed' => 'confirmed', 'preparing' => 'preparing',
        'shipping' => 'shipping', 'delivered' => 'delivered', 'cancelled' => 'cancelled',
        'cancel_requested' => 'cancel_requested',
        'Pending' => 'pending', 'Processing' => 'preparing', 'Shipping' => 'shipping',
        'Completed' => 'delivered', 'Cancelled' => 'cancelled', 'CancelRequested' => 'cancel_requested'
    ];
    $status = $map[$data['status'] ?? ''] ?? '';
    if ($orderId < 1 || $status === '') jsonResponse(['status' => 'error', 'message' => 'Trạng thái không hợp lệ'], 400);
    $old = $conn->prepare("SELECT status FROM orders WHERE order_id = ?");
    $old->execute([$orderId]);
    $prev = $old->fetchColumn();
    if ($prev === false) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy đơn'], 404);
    $conn->prepare("UPDATE orders SET status = ? WHERE order_id = ?")->execute([$status, $orderId]);
    if ($status === 'cancelled' && $prev !== 'cancelled' && $prev !== 'cancel_requested') {
        restoreOrderStock($conn, $orderId);
    }
    if ($status === 'cancelled' && $prev === 'cancel_requested') {
        restoreOrderStock($conn, $orderId);
    }
    $conn->prepare("INSERT INTO order_status_history (order_id, old_status, new_status, note) VALUES (?,?,?,?)")
         ->execute([$orderId, $prev, $status, 'Cập nhật từ nhân viên']);
    jsonResponse(['status' => 'success']);
}

if ($action === 'confirm_payment' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = getJsonBody();
    $orderId = (int)($data['order_id'] ?? 0);
    if ($orderId < 1) jsonResponse(['status' => 'error', 'message' => 'Thiếu mã đơn'], 400);
    try {
        $conn->query("SELECT payment_confirmed FROM orders LIMIT 1");
    } catch (Throwable $e) {
        $conn->exec("ALTER TABLE orders ADD COLUMN payment_confirmed TINYINT(1) NOT NULL DEFAULT 0");
    }
    $conn->prepare("UPDATE orders SET payment_confirmed = 1 WHERE order_id = ?")->execute([$orderId]);
    jsonResponse(['status' => 'success']);
}

if ($action === 'delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $order = findOrderRow($conn, getJsonBody());
    if (!$order) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy đơn hàng'], 404);
    $oid = (int)$order['order_id'];
    $conn->prepare("DELETE FROM orders WHERE order_id=?")->execute([$oid]);
    $file = __DIR__ . '/uploads/proofs/' . $oid . '.jpg';
    if (is_file($file)) unlink($file);
    jsonResponse(['status' => 'success']);
}

jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);