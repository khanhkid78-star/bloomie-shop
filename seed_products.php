<?php
require_once 'db.php';

// Dữ liệu lấy từ js/data.js (rút gọn, bạn bổ sung đầy đủ 12 sản phẩm)
$products = [
    [
        'name' => 'Bó hoa hồng đỏ lãng mạn',
        'price' => 450000, 'old' => 600000, 'rate' => 4.9,
        'tags' => ['hong','tinhyeu','sinhnhat'],
        'alt' => 'Bó hồng đỏ gói giấy đen',
        'desc' => 'Những đóa hồng đỏ nhung được chọn từng bông...',
        'stock' => 18,
        'sp' => [
            'paper' => 'black', 'ribbon' => '#b3182b',
            'bg' => ['#efe4dc','#dccabc'],
            'fl' => [['t'=>'rose','p'=>'red','n'=>13,'r'=>17]]
        ]
    ],
    // ... copy tiếp các sản phẩm còn lại từ data.js
];

$care = json_encode([
    'Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.',
    'Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.',
    'Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.'
], JSON_UNESCAPED_UNICODE);

foreach ($products as $p) {
    $stmt = $conn->prepare("
        INSERT INTO products (product_name, price, old_price, stock, rating, alt_text, description, care_tips, style_json, is_featured)
        VALUES (?,?,?,?,?,?,?,?,?,1)
    ");
    $stmt->execute([
        $p['name'], $p['price'], $p['old'], $p['stock'], $p['rate'],
        $p['alt'], $p['desc'], $care, json_encode($p['sp'], JSON_UNESCAPED_UNICODE)
    ]);
    $pid = $conn->lastInsertId();

    // Gắn tags
    foreach ($p['tags'] as $slug) {
        $cid = $conn->query("SELECT category_id FROM categories WHERE slug=".$conn->quote($slug))->fetchColumn();
        if ($cid) {
            $conn->prepare("INSERT IGNORE INTO product_tags (product_id, category_id) VALUES (?,?)")->execute([$pid, $cid]);
        }
    }
}

echo "Seed xong " . count($products) . " sản phẩm";