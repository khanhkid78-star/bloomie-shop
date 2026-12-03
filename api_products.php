<?php
require_once 'db.php';

$action = $_GET['action'] ?? 'list';

switch ($action) {

    // Lấy danh sách sản phẩm + tags
    case 'list':
        $sql = "
            SELECT p.*, 
                   c.slug AS category_slug, c.category_name,
                   GROUP_CONCAT(ct.slug) AS tags
            FROM products p
            LEFT JOIN categories c ON p.category_id = c.category_id
            LEFT JOIN product_tags pt ON p.product_id = pt.product_id
            LEFT JOIN categories ct ON pt.category_id = ct.category_id
            WHERE p.is_active = 1
            GROUP BY p.product_id
            ORDER BY p.is_featured DESC, p.product_id ASC
        ";
        $stmt = $conn->query($sql);
        $rows = $stmt->fetchAll();

        // Chuẩn hóa dữ liệu giống frontend cũ
        $products = array_map(function($r) {
            return [
                'id'       => (int)$r['product_id'],
                'name'     => $r['product_name'],
                'price'    => (float)$r['price'],
                'old'      => $r['old_price'] ? (float)$r['old_price'] : null,
                'rate'     => (float)$r['rating'],
                'stock'    => (int)$r['stock'],
                'tags'     => $r['tags'] ? explode(',', $r['tags']) : [],
                'alt'      => $r['alt_text'],
                'image'    => $r['image_url'],
                'desc'     => $r['description'],
                'sp'       => $r['style_json'] ? json_decode($r['style_json'], true) : null,
                'featured' => (bool)$r['is_featured']
            ];
        }, $rows);

        jsonResponse(['status' => 'success', 'data' => $products]);
        break;

    // Lấy 1 sản phẩm
    case 'detail':
        $id = (int)($_GET['id'] ?? 0);
        $stmt = $conn->prepare("
            SELECT p.*, GROUP_CONCAT(ct.slug) AS tags
            FROM products p
            LEFT JOIN product_tags pt ON p.product_id = pt.product_id
            LEFT JOIN categories ct ON pt.category_id = ct.category_id
            WHERE p.product_id = ? AND p.is_active = 1
            GROUP BY p.product_id
        ");
        $stmt->execute([$id]);
        $r = $stmt->fetch();
        if (!$r) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy sản phẩm'], 404);

        jsonResponse([
            'status' => 'success',
            'data' => [
                'id'    => (int)$r['product_id'],
                'name'  => $r['product_name'],
                'price' => (float)$r['price'],
                'old'   => $r['old_price'] ? (float)$r['old_price'] : null,
                'rate'  => (float)$r['rating'],
                'stock' => (int)$r['stock'],
                'tags'  => $r['tags'] ? explode(',', $r['tags']) : [],
                'alt'   => $r['alt_text'],
                'image' => $r['image_url'],
                'desc'  => $r['description'],
                'care'  => $r['care_tips'] ? json_decode($r['care_tips'], true) : [],
                'sp'    => $r['style_json'] ? json_decode($r['style_json'], true) : null
            ]
        ]);
        break;

    // Categories
    case 'categories':
        $stmt = $conn->query("SELECT slug AS id, category_name AS name, description AS desc, bg_color FROM categories WHERE is_active = 1 ORDER BY sort_order");
        jsonResponse(['status' => 'success', 'data' => $stmt->fetchAll()]);
        break;

    // Sizes
    case 'sizes':
        $stmt = $conn->query("SELECT size_code AS code, size_name AS n, multiplier AS m, note FROM sizes");
        $sizes = [];
        foreach ($stmt->fetchAll() as $s) {
            $sizes[$s['code']] = ['n' => $s['n'], 'm' => (float)$s['m'], 'note' => $s['note']];
        }
        jsonResponse(['status' => 'success', 'data' => $sizes]);
        break;

    // Coupons
    case 'coupons':
        $stmt = $conn->query("SELECT coupon_code, description, discount_type, discount_value, min_order FROM coupons WHERE is_active = 1");
        jsonResponse(['status' => 'success', 'data' => $stmt->fetchAll()]);
        break;

    // Delivery slots
    case 'slots':
        $stmt = $conn->query("SELECT slot_label FROM delivery_slots WHERE is_active = 1 ORDER BY sort_order");
        jsonResponse(['status' => 'success', 'data' => array_column($stmt->fetchAll(), 'slot_label')]);
        break;

    default:
        jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);
}