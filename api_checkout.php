<?php
require_once 'db.php';

$data = getJsonBody();
$action = $_GET['action'] ?? 'place';

if ($action === 'place' && $_SERVER['REQUEST_METHOD'] === 'POST') {

    $items          = $data['items'] ?? [];          // [{id, size, qty}]
    $customer_name  = trim($data['customer_name'] ?? '');
    $customer_phone = trim($data['customer_phone'] ?? '');
    $customer_email = trim($data['customer_email'] ?? '');
    $address        = trim($data['shipping_address'] ?? '');
    $recipient_name = trim($data['recipient_name'] ?? $customer_name);
    $recipient_phone= trim($data['recipient_phone'] ?? $customer_phone);
    $delivery_date  = $data['delivery_date'] ?? null;
    $delivery_slot  = $data['delivery_slot'] ?? null;
    $is_express     = !empty($data['is_express']) ? 1 : 0;
    $message_card   = trim($data['message_card'] ?? '');
    $coupon_code    = strtoupper(trim($data['coupon_code'] ?? ''));
    $user_id        = !empty($data['user_id']) ? (int)$data['user_id'] : null;
    $payment_method = $data['payment_method'] ?? 'cod';

    if (empty($items) || !$customer_name || !$customer_phone || !$address) {
        jsonResponse(['status' => 'error', 'message' => 'Thiếu thông tin bắt buộc'], 400);
    }

    try {
        $conn->beginTransaction();

        // 1. Lấy giá & stock thật từ DB
        $subtotal = 0;
        $orderItems = [];

        foreach ($items as $it) {
            $pid  = (int)$it['id'];
            $size = $it['size'] ?? 'M';
            $qty  = max(1, (int)$it['qty']);

            $stmt = $conn->prepare("SELECT product_id, product_name, price, stock FROM products WHERE product_id=? AND (is_active=1 OR is_active IS NULL) FOR UPDATE");
            $stmt->execute([$pid]);
            $p = $stmt->fetch();
            if (!$p) throw new Exception("Sản phẩm #$pid không tồn tại");

            if ($p['stock'] < $qty) throw new Exception("Sản phẩm {$p['product_name']} chỉ còn {$p['stock']} sản phẩm");

            // Lấy hệ số size
            $stmtS = $conn->prepare("SELECT multiplier FROM sizes WHERE size_code=?");
            $stmtS->execute([$size]);
            $mul = $stmtS->fetchColumn() ?: 1.0;

            $unit = round($p['price'] * $mul / 10000) * 10000;   // làm tròn như frontend
            $line = $unit * $qty;
            $subtotal += $line;

            $orderItems[] = [
                'product_id'   => $pid,
                'product_name' => $p['product_name'],
                'size_code'    => $size,
                'quantity'     => $qty,
                'unit_price'   => $unit,
                'line_total'   => $line
            ];

            // Trừ stock
            $conn->prepare("UPDATE products SET stock = stock - ? WHERE product_id=?")->execute([$qty, $pid]);
        }

        // 2. Tính coupon
        $discount = 0;
        $shipping = 30000;
        $express_fee = $is_express ? 20000 : 0;

        if ($coupon_code) {
            $stmt = $conn->prepare("SELECT * FROM coupons WHERE coupon_code=? AND is_active=1");
            $stmt->execute([$coupon_code]);
            $cp = $stmt->fetch();
            if ($cp) {
                if ($cp['discount_type'] === 'percent') {
                    $discount = round($subtotal * $cp['discount_value'] / 100);
                } elseif ($cp['discount_type'] === 'fixed') {
                    $discount = $cp['discount_value'];
                } elseif ($cp['discount_type'] === 'freeship') {
                    $shipping = 0;
                }
            }
        }

        // Miễn ship từ 500k
        if ($subtotal - $discount >= 500000) $shipping = 0;

        $total = $subtotal - $discount + $shipping + $express_fee;

        // 3. Tạo mã đơn
        $order_code = 'BLM-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -4));

        if ($user_id) {
            $chk = $conn->prepare("SELECT user_id FROM users WHERE user_id=?");
            $chk->execute([$user_id]);
            if (!$chk->fetchColumn()) $user_id = null;
        }

        // 4. Insert order
        $stmt = $conn->prepare("
            INSERT INTO orders (
                order_code, user_id, customer_name, customer_phone, customer_email,
                shipping_address, recipient_name, recipient_phone,
                delivery_date, delivery_slot, is_express, message_card,
                coupon_code, subtotal, discount_amount, shipping_fee, express_fee,
                total_amount, payment_method, status
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'pending')
        ");
        $stmt->execute([
            $order_code, $user_id, $customer_name, $customer_phone, $customer_email,
            $address, $recipient_name, $recipient_phone,
            $delivery_date, $delivery_slot, $is_express, $message_card,
            $coupon_code ?: null, $subtotal, $discount, $shipping, $express_fee,
            $total, $payment_method
        ]);
        $order_id = $conn->lastInsertId();

        // 5. Insert items
        $stmtItem = $conn->prepare("
            INSERT INTO order_items (order_id, product_id, product_name, size_code, quantity, unit_price, line_total)
            VALUES (?,?,?,?,?,?,?)
        ");
        foreach ($orderItems as $oi) {
            $stmtItem->execute([
                $order_id, $oi['product_id'], $oi['product_name'],
                $oi['size_code'], $oi['quantity'], $oi['unit_price'], $oi['line_total']
            ]);
        }

        // 6. History
        $conn->prepare("INSERT INTO order_status_history (order_id, new_status, note) VALUES (?, 'pending', 'Đơn hàng được tạo')")
             ->execute([$order_id]);

        $conn->commit();

        jsonResponse([
            'status'  => 'success',
            'message' => 'Đặt hàng thành công',
            'order'   => [
                'order_id'   => (int)$order_id,
                'order_code' => $order_code,
                'total'      => $total,
                'subtotal'   => $subtotal,
                'discount'   => $discount,
                'shipping'   => $shipping,
                'express'    => $express_fee
            ]
        ]);

    } catch (Exception $e) {
        $conn->rollBack();
        jsonResponse(['status' => 'error', 'message' => $e->getMessage()], 400);
    }
}

jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);