<?php
require_once 'db.php';

function tableExists(PDO $conn, string $table): bool {
    try {
        $conn->query("SELECT 1 FROM `$table` LIMIT 1");
        return true;
    } catch (Throwable $e) {
        return false;
    }
}

function columnSet(PDO $conn, string $table): array {
    $set = [];
    if (!tableExists($conn, $table)) return $set;
    foreach ($conn->query("SHOW COLUMNS FROM `$table`") as $c) {
        $set[$c['Field']] = true;
    }
    return $set;
}

function slugifyName(string $name): string {
    $s = mb_strtolower(trim($name), 'UTF-8');
    $s = strtr($s, [
        'à'=>'a','á'=>'a','ạ'=>'a','ả'=>'a','ã'=>'a','â'=>'a','ầ'=>'a','ấ'=>'a','ậ'=>'a','ẩ'=>'a','ẫ'=>'a','ă'=>'a','ằ'=>'a','ắ'=>'a','ặ'=>'a','ẳ'=>'a','ẵ'=>'a',
        'è'=>'e','é'=>'e','ẹ'=>'e','ẻ'=>'e','ẽ'=>'e','ê'=>'e','ề'=>'e','ế'=>'e','ệ'=>'e','ể'=>'e','ễ'=>'e',
        'ì'=>'i','í'=>'i','ị'=>'i','ỉ'=>'i','ĩ'=>'i',
        'ò'=>'o','ó'=>'o','ọ'=>'o','ỏ'=>'o','õ'=>'o','ô'=>'o','ồ'=>'o','ố'=>'o','ộ'=>'o','ổ'=>'o','ỗ'=>'o','ơ'=>'o','ờ'=>'o','ớ'=>'o','ợ'=>'o','ở'=>'o','ỡ'=>'o',
        'ù'=>'u','ú'=>'u','ụ'=>'u','ủ'=>'u','ũ'=>'u','ư'=>'u','ừ'=>'u','ứ'=>'u','ự'=>'u','ử'=>'u','ữ'=>'u',
        'ỳ'=>'y','ý'=>'y','ỵ'=>'y','ỷ'=>'y','ỹ'=>'y','đ'=>'d'
    ]);
    $s = trim(preg_replace('/\s+/', ' ', preg_replace('/[^a-z0-9 ]+/', '', $s)));
    $known = [
        'hoa hong' => 'hong',
        'hoa huong duong' => 'huongduong',
        'hoa ly' => 'ly',
        'hoa tulip' => 'tulip',
        'hoa khai truong' => 'khaitruong',
        'hoa sinh nhat' => 'sinhnhat',
        'hoa tinh yeu' => 'tinhyeu',
        'hoa chia buon' => 'chiabuon',
        'hoa theo mua' => 'mua',
    ];
    return $known[$s] ?? str_replace(' ', '', $s);
}

function buildTags($raw, $categorySlug, $categoryName): array {
    $tags = [];
    if ($raw) {
        foreach (explode(',', (string)$raw) as $t) {
            $t = trim($t);
            if ($t !== '' && !in_array($t, $tags, true)) $tags[] = $t;
        }
    }
    $slug = $categorySlug ?: ($categoryName ? slugifyName($categoryName) : '');
    if ($slug !== '' && !in_array($slug, $tags, true)) array_unshift($tags, $slug);
    return $tags;
}

function mapProduct(array $r): array {
    $tags = buildTags($r['tags'] ?? null, $r['category_slug'] ?? null, $r['category_name'] ?? null);
    $style = $r['style_json'] ?? null;
    if (is_string($style)) $style = json_decode($style, true);
    return [
        'id'            => (int)$r['product_id'],
        'name'          => $r['product_name'],
        'price'         => (float)$r['price'],
        'old'           => isset($r['old_price']) && $r['old_price'] !== null && $r['old_price'] !== '' ? (float)$r['old_price'] : null,
        'rate'          => isset($r['rating']) && $r['rating'] !== null ? (float)$r['rating'] : 5,
        'rate_count'    => isset($r['rating_count']) ? (int)$r['rating_count'] : 0,
        'stock'         => (int)($r['stock'] ?? 0),
        'tags'          => $tags,
        'category_slug' => $tags[0] ?? null,
        'alt'           => $r['alt_text'] ?? $r['product_name'],
        'image'         => $r['image_url'] ?? null,
        'desc'          => $r['description'] ?? '',
        'care'          => !empty($r['care_tips']) ? (json_decode($r['care_tips'], true) ?: []) : [],
        'sp'            => $style ?: null,
        'featured'      => !empty($r['is_featured'])
    ];
}

$prodCols = columnSet($conn, 'products');
$catCols  = columnSet($conn, 'categories');
$hasTags  = tableExists($conn, 'product_tags') && isset($catCols['slug']);
$hasSlug  = isset($catCols['slug']);

$tagExpr = $hasTags
    ? "(SELECT GROUP_CONCAT(DISTINCT ct.slug ORDER BY ct.category_id SEPARATOR ',')
        FROM product_tags pt
        JOIN categories ct ON ct.category_id = pt.category_id
        WHERE pt.product_id = p.product_id)"
    : "NULL";

$col = function (string $name, string $expr) use ($prodCols) {
    return isset($prodCols[$name]) ? $expr : "NULL";
};

$listSql = "
    SELECT
        p.product_id,
        p.product_name,
        p.price,
        ".$col('old_price', 'p.old_price')." AS old_price,
        ".$col('stock', 'p.stock')." AS stock,
        ".$col('rating', 'p.rating')." AS rating,
        ".$col('rating_count', 'p.rating_count')." AS rating_count,
        ".$col('image_url', 'p.image_url')." AS image_url,
        ".$col('alt_text', 'p.alt_text')." AS alt_text,
        ".$col('description', 'p.description')." AS description,
        ".$col('care_tips', 'p.care_tips')." AS care_tips,
        ".$col('style_json', 'p.style_json')." AS style_json,
        ".$col('is_featured', 'p.is_featured')." AS is_featured,
        ".($hasSlug ? "c.slug" : "NULL")." AS category_slug,
        c.category_name AS category_name,
        $tagExpr AS tags
    FROM products p
    LEFT JOIN categories c ON c.category_id = p.category_id
    ".(isset($prodCols['is_active']) ? "WHERE (p.is_active = 1 OR p.is_active IS NULL)" : "")."
    ".(isset($prodCols['is_featured']) ? "ORDER BY p.is_featured DESC, p.product_id ASC" : "ORDER BY p.product_id ASC")."
";

function categoryIdByKey(PDO $conn, string $key): int {
    $key = trim($key);
    if ($key === '') return 0;
    if (ctype_digit($key)) {
        $s = $conn->prepare("SELECT category_id FROM categories WHERE category_id = ?");
        $s->execute([(int)$key]);
    } else {
        $s = $conn->prepare("SELECT category_id FROM categories WHERE slug = ?");
        $s->execute([$key]);
    }
    return (int)($s->fetchColumn() ?: 0);
}

$action = $_GET['action'] ?? 'list';

try {
    switch ($action) {

        case 'list':
            $rows = $conn->query($listSql)->fetchAll();
            jsonResponse(['status' => 'success', 'data' => array_map('mapProduct', $rows)]);
            break;

        case 'detail':
            $id = (int)($_GET['id'] ?? 0);
            $sql = $listSql;
            // listSql đã có WHERE hoặc chưa: gắn thêm điều kiện id một cách an toàn
            if (stripos($sql, 'WHERE') !== false) {
                $sql = preg_replace('/WHERE/i', 'WHERE p.product_id = ' . $id . ' AND', $sql, 1);
            } else {
                $sql = preg_replace('/ORDER BY/i', 'WHERE p.product_id = ' . $id . ' ORDER BY', $sql, 1);
            }
            $r = $conn->query($sql)->fetch();
            if (!$r) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy sản phẩm'], 404);
            jsonResponse(['status' => 'success', 'data' => mapProduct($r)]);
            break;

        case 'categories':
            if ($hasSlug) {
                $sql = "SELECT slug AS id, category_name AS name, description AS `desc`, "
                    . (isset($catCols['bg_color']) ? "bg_color" : "'#eef2e6' AS bg_color")
                    . " FROM categories "
                    . (isset($catCols['is_active']) ? "WHERE is_active = 1 " : "")
                    . (isset($catCols['sort_order']) ? "ORDER BY sort_order" : "ORDER BY category_id");
                jsonResponse(['status' => 'success', 'data' => $conn->query($sql)->fetchAll()]);
            }
            $rows = [];
            foreach ($conn->query("SELECT category_id, category_name, description FROM categories") as $c) {
                $rows[] = [
                    'id' => slugifyName($c['category_name']) ?: ('cat' . $c['category_id']),
                    'name' => $c['category_name'],
                    'desc' => $c['description'],
                    'bg_color' => '#eef2e6'
                ];
            }
            jsonResponse(['status' => 'success', 'data' => $rows]);
            break;

        case 'sizes':
            $stmt = $conn->query("SELECT size_code AS code, size_name AS n, multiplier AS m, note FROM sizes");
            $sizes = [];
            foreach ($stmt->fetchAll() as $s) {
                $sizes[$s['code']] = ['n' => $s['n'], 'm' => (float)$s['m'], 'note' => $s['note']];
            }
            jsonResponse(['status' => 'success', 'data' => $sizes]);
            break;

        case 'coupons':
            $stmt = $conn->query("SELECT coupon_code, description, discount_type, discount_value, min_order FROM coupons WHERE is_active = 1");
            jsonResponse(['status' => 'success', 'data' => $stmt->fetchAll()]);
            break;

        case 'slots':
            $stmt = $conn->query("SELECT slot_label FROM delivery_slots WHERE is_active = 1 ORDER BY sort_order");
            jsonResponse(['status' => 'success', 'data' => array_column($stmt->fetchAll(), 'slot_label')]);
            break;

        case 'rate':
            $body = getJsonBody();
            $pid = (int)($body['product_id'] ?? 0);
            $uid = (int)($body['user_id'] ?? 0);
            $stars = (int)($body['stars'] ?? 0);
            if ($pid < 1 || $uid < 1 || $stars < 1 || $stars > 5) {
                jsonResponse(['status' => 'error', 'message' => 'Đánh giá không hợp lệ'], 400);
            }
            if (!isset($prodCols['rating_count'])) {
                jsonResponse(['status' => 'error', 'message' => 'Chưa có cột rating_count'], 500);
            }
            $conn->beginTransaction();
            $p = $conn->prepare("SELECT rating, rating_count FROM products WHERE product_id = ? FOR UPDATE");
            $p->execute([$pid]);
            $row = $p->fetch();
            if (!$row) {
                $conn->rollBack();
                jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy sản phẩm'], 404);
            }
            $old = $conn->prepare("SELECT stars FROM product_ratings WHERE product_id = ? AND user_id = ?");
            $old->execute([$pid, $uid]);
            $prev = $old->fetch();
            $count = (int)$row['rating_count'];
            $avg = (float)$row['rating'];
            if ($prev) {
                $sum = $avg * $count - (int)$prev['stars'] + $stars;
                $avg = $count > 0 ? $sum / $count : $stars;
                $conn->prepare("UPDATE product_ratings SET stars = ? WHERE product_id = ? AND user_id = ?")
                    ->execute([$stars, $pid, $uid]);
            } else {
                $sum = $avg * $count + $stars;
                $count += 1;
                $avg = $sum / $count;
                $conn->prepare("INSERT INTO product_ratings (product_id, user_id, stars) VALUES (?, ?, ?)")
                    ->execute([$pid, $uid, $stars]);
            }
            $avg = round($avg, 1);
            $conn->prepare("UPDATE products SET rating = ?, rating_count = ? WHERE product_id = ?")
                ->execute([$avg, $count, $pid]);
            $conn->commit();
            jsonResponse(['status' => 'success', 'rate' => $avg, 'rate_count' => $count, 'mine' => $stars]);
            break;

        case 'update_stock':
            $body = getJsonBody();
            $id = (int)($body['product_id'] ?? 0);
            $stock = (int)($body['stock'] ?? -1);
            if ($id < 1 || $stock < 0) jsonResponse(['status' => 'error', 'message' => 'Tồn kho không hợp lệ'], 400);
            $conn->prepare("UPDATE products SET stock = ? WHERE product_id = ?")->execute([$stock, $id]);
            jsonResponse(['status' => 'success']);
            break;
        
        case 'save_product':
            $body = getJsonBody();
            $id = (int)($body['product_id'] ?? 0);
            $name = trim($body['name'] ?? '');
            $price = (float)($body['price'] ?? 0);
            $stock = max(0, (int)($body['stock'] ?? 0));
            $image = trim($body['image_url'] ?? '');
            $desc = trim($body['description'] ?? '');
            $catId = categoryIdByKey($conn, (string)($body['category'] ?? ''));
            if ($name === '' || $price < 1000) {
                jsonResponse(['status' => 'error', 'message' => 'Tên hoặc giá chưa hợp lệ'], 400);
            }
            if ($catId < 1) {
                jsonResponse(['status' => 'error', 'message' => 'Danh mục không tồn tại'], 400);
            }
            if ($id > 0) {
                $conn->prepare("UPDATE products SET product_name=?, category_id=?, price=?, stock=?, image_url=?, alt_text=?, description=?, is_active=1 WHERE product_id=?")
                    ->execute([$name, $catId, $price, $stock, $image !== '' ? $image : null, $name, $desc, $id]);
            } else {
                $slug = slugifyName($name);
                if ($slug === '') $slug = 'sp';
                $slug .= '-' . time();
                $conn->prepare("INSERT INTO products (product_name, slug, category_id, price, old_price, stock, image_url, alt_text, description, is_active) VALUES (?,?,?,?,?,?,?,?,?,1)")
                    ->execute([$name, $slug, $catId, $price, round($price * 1.2, 2), $stock, $image !== '' ? $image : null, $name, $desc]);
                $id = (int)$conn->lastInsertId();
            }
            if (tableExists($conn, 'product_tags')) {
                $conn->prepare("DELETE FROM product_tags WHERE product_id=?")->execute([$id]);
                $conn->prepare("INSERT INTO product_tags (product_id, category_id) VALUES (?,?)")->execute([$id, $catId]);
            }
            jsonResponse(['status' => 'success', 'product_id' => $id]);
            break;

        case 'delete_product':
            $id = (int)(getJsonBody()['product_id'] ?? 0);
            if ($id < 1) jsonResponse(['status' => 'error', 'message' => 'Thiếu mã sản phẩm'], 400);
            $conn->prepare("UPDATE products SET is_active = 0 WHERE product_id = ?")->execute([$id]);
            jsonResponse(['status' => 'success']);
            break;

        case 'save_category':
            $body = getJsonBody();
            $old = trim($body['old_slug'] ?? '');
            $name = trim($body['name'] ?? '');
            $desc = trim($body['description'] ?? '');
            if ($name === '') jsonResponse(['status' => 'error', 'message' => 'Nhập tên danh mục'], 400);
            if ($old !== '') {
                $conn->prepare("UPDATE categories SET category_name=?, description=?, is_active=1 WHERE slug=?")
                    ->execute([$name, $desc, $old]);
                jsonResponse(['status' => 'success']);
            }
            $slug = slugifyName($name);
            if ($slug === '') $slug = 'cat' . time();
            $dup = $conn->prepare("SELECT category_id FROM categories WHERE slug=?");
            $dup->execute([$slug]);
            if ($dup->fetch()) jsonResponse(['status' => 'error', 'message' => 'Danh mục này đã tồn tại'], 409);
            $conn->prepare("INSERT INTO categories (slug, category_name, description, is_active) VALUES (?,?,?,1)")
                ->execute([$slug, $name, $desc]);
            jsonResponse(['status' => 'success', 'id' => $slug]);
            break;

        case 'delete_category':
            $slug = trim(getJsonBody()['slug'] ?? '');
            $catId = categoryIdByKey($conn, $slug);
            if ($catId < 1) jsonResponse(['status' => 'error', 'message' => 'Không tìm thấy danh mục'], 404);
            $used = $conn->prepare("SELECT COUNT(*) FROM products WHERE category_id=? AND (is_active=1 OR is_active IS NULL)");
            $used->execute([$catId]);
            if ((int)$used->fetchColumn() > 0) {
                jsonResponse(['status' => 'error', 'message' => 'Danh mục còn sản phẩm, hãy chuyển hoặc ẩn sản phẩm trước'], 400);
            }
            $conn->prepare("UPDATE categories SET is_active=0 WHERE category_id=?")->execute([$catId]);
            jsonResponse(['status' => 'success']);
            break;

        case 'favs':
            $uid = (int)($_GET['user_id'] ?? 0);
            if ($uid < 1) jsonResponse(['status' => 'success', 'data' => []]);
            $st = $conn->prepare("SELECT product_id FROM favorites WHERE user_id=?");
            $st->execute([$uid]);
            jsonResponse(['status' => 'success', 'data' => array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN))]);
            break;

        case 'fav_toggle':
            $body = getJsonBody();
            $uid = (int)($body['user_id'] ?? 0);
            $pid = (int)($body['product_id'] ?? 0);
            if ($uid < 1 || $pid < 1) jsonResponse(['status' => 'error', 'message' => 'Thiếu dữ liệu'], 400);
            $has = $conn->prepare("SELECT 1 FROM favorites WHERE user_id=? AND product_id=?");
            $has->execute([$uid, $pid]);
            if ($has->fetch()) {
                $conn->prepare("DELETE FROM favorites WHERE user_id=? AND product_id=?")->execute([$uid, $pid]);
                jsonResponse(['status' => 'success', 'on' => false]);
            }
            $conn->prepare("INSERT INTO favorites (user_id, product_id) VALUES (?,?)")->execute([$uid, $pid]);
            jsonResponse(['status' => 'success', 'on' => true]);
            break;

        default:
            jsonResponse(['status' => 'error', 'message' => 'Action không hợp lệ'], 400);
    }
} catch (Throwable $e) {
    jsonResponse(['status' => 'error', 'message' => $e->getMessage()], 500);
}