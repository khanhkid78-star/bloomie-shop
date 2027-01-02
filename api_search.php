<?php
require_once 'db.php';

$action = $_GET['action'] ?? '';
$q = trim($_GET['q'] ?? '');
$like = '%' . $q . '%';
$ids = [];

if ($action === 'products') {
    $sql = "SELECT DISTINCT p.product_id AS id
            FROM products p
            LEFT JOIN categories c ON c.category_id = p.category_id
            WHERE (p.is_active = 1 OR p.is_active IS NULL)";
    $params = [];
    if ($q !== '') {
        $sql .= " AND (p.product_name LIKE ? OR c.category_name LIKE ? OR c.slug LIKE ? OR CAST(p.product_id AS CHAR) = ? OR REPLACE(CAST(p.price AS CHAR), '.00', '') LIKE ?)";
        $params = [$like, $like, $like, $q, $like];
    }
    $cat = trim($_GET['cat'] ?? '');
    if ($cat !== '') { $sql .= " AND c.slug = ?"; $params[] = $cat; }
    $stock = $_GET['stock'] ?? '';
    if ($stock === 'low') $sql .= " AND p.stock > 0 AND p.stock <= 5";
    elseif ($stock === 'ok') $sql .= " AND p.stock > 5";
    elseif ($stock === 'out') $sql .= " AND p.stock <= 0";
    $st = $conn->prepare($sql);
    $st->execute($params);
    $ids = array_map('strval', $st->fetchAll(PDO::FETCH_COLUMN));
}

if ($action === 'categories') {
    $sql = "SELECT slug AS id FROM categories WHERE is_active = 1";
    $params = [];
    if ($q !== '') {
        $sql .= " AND (category_name LIKE ? OR slug LIKE ? OR description LIKE ?)";
        $params = [$like, $like, $like];
    }
    $st = $conn->prepare($sql);
    $st->execute($params);
    $ids = array_map('strval', $st->fetchAll(PDO::FETCH_COLUMN));
}

if ($action === 'users') {
    $sql = "SELECT u.email AS id FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.is_active = 1";
    $params = [];
    $role = trim($_GET['role'] ?? '');
    if ($role !== '') { $sql .= " AND r.role_name = ?"; $params[] = $role; }
    if ($q !== '') {
        $sql .= " AND (u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)";
        array_push($params, $like, $like, $like);
    }
    $st = $conn->prepare($sql);
    $st->execute($params);
    $ids = array_map('strval', $st->fetchAll(PDO::FETCH_COLUMN));
}

if ($action === 'orders') {
    $sql = "SELECT DISTINCT o.order_code AS id
            FROM orders o
            LEFT JOIN order_items i ON i.order_id = o.order_id
            WHERE 1";
    $params = [];
    if ($q !== '') {
        $sql .= " AND (o.order_code LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR i.product_name LIKE ? OR CAST(o.total_amount AS CHAR) LIKE ?)";
        $params = [$like, $like, $like, $like, $like];
    }
    $st = $conn->prepare($sql);
    $st->execute($params);
    $ids = array_map('strval', $st->fetchAll(PDO::FETCH_COLUMN));
}

jsonResponse(['status' => 'success', 'ids' => $ids]);