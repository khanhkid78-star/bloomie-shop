-- =====================================================
-- Bloomie Shop - Database Schema đầy đủ (2026)
-- Charset: utf8mb4
-- =====================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";
SET NAMES utf8mb4;

DROP DATABASE IF EXISTS bloomie_shop;
CREATE DATABASE bloomie_shop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bloomie_shop;

-- -----------------------------------------------------
-- 1. Roles
-- -----------------------------------------------------
CREATE TABLE roles (
  role_id     INT AUTO_INCREMENT PRIMARY KEY,
  role_name   VARCHAR(50) NOT NULL UNIQUE,          -- customer | clerk | admin
  description TEXT
) ENGINE=InnoDB;

INSERT INTO roles (role_id, role_name, description) VALUES
(1, 'admin',   'Quản trị viên toàn hệ thống'),
(2, 'clerk',   'Nhân viên xử lý đơn hàng'),
(3, 'customer','Khách hàng');

-- -----------------------------------------------------
-- 2. Users
-- -----------------------------------------------------
CREATE TABLE users (
  user_id     INT AUTO_INCREMENT PRIMARY KEY,
  username    VARCHAR(80)  NOT NULL UNIQUE,
  email       VARCHAR(120) NOT NULL UNIQUE,
  password    VARCHAR(255) NOT NULL,                 -- password_hash()
  full_name   VARCHAR(120) NOT NULL,
  phone       VARCHAR(20)  DEFAULT NULL,
  address     TEXT         DEFAULT NULL,
  role_id     INT          NOT NULL DEFAULT 3,
  avatar_url  VARCHAR(255) DEFAULT NULL,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (role_id) REFERENCES roles(role_id)
) ENGINE=InnoDB;

-- Tài khoản mẫu (mật khẩu: 123456)
INSERT INTO users (username, email, password, full_name, phone, role_id) VALUES
('admin',   'admin@bloomie.vn',   '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Admin Bloomie', '0901000001', 1),
('clerk',   'clerk@bloomie.vn',   '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nhân viên Hoa', '0901000002', 2),
('khachhang','khach@gmail.com',   '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nguyễn Văn A', '0901234567', 3);

-- -----------------------------------------------------
-- 3. Categories
-- -----------------------------------------------------
CREATE TABLE categories (
  category_id   INT AUTO_INCREMENT PRIMARY KEY,
  slug          VARCHAR(50)  NOT NULL UNIQUE,        -- hong, tulip, ...
  category_name VARCHAR(100) NOT NULL,
  description   TEXT,
  bg_color      VARCHAR(20)  DEFAULT '#f5f5f5',
  sort_order    INT          DEFAULT 0,
  is_active     TINYINT(1)   DEFAULT 1
) ENGINE=InnoDB;

INSERT INTO categories (slug, category_name, description, bg_color, sort_order) VALUES
('hong',       'Hoa hồng',       'Bộ sưu tập hoa hồng tươi mới mỗi ngày', '#fbe4e4', 1),
('huongduong', 'Hoa hướng dương','Năng lượng tích cực, khai trương',       '#f4efd6', 2),
('ly',         'Hoa ly',         'Thanh khiết, trang nhã',                '#eef3e4', 3),
('tulip',      'Hoa tulip',      'Hoa của mùa xuân',                      '#fbe6ea', 4),
('khaitruong', 'Hoa khai trương','Chúc mừng cửa hàng mới',                '#f3ece4', 5),
('sinhnhat',   'Hoa sinh nhật',  'Rạng rỡ cho ngày đặc biệt',             '#eef2e6', 6),
('tinhyeu',    'Hoa tình yêu',   'Thể hiện tình cảm',                     '#fbe2ea', 7),
('chiabuon',   'Hoa chia buồn',  'Gửi lời chia sẻ chân thành',            '#f3ece6', 8),
('mua',        'Hoa theo mùa',   'Theo mùa trong năm',                    '#ece8f6', 9);

-- -----------------------------------------------------
-- 4. Products (hỗ trợ cả ảnh thật + style SVG)
-- -----------------------------------------------------
CREATE TABLE products (
  product_id    INT AUTO_INCREMENT PRIMARY KEY,
  product_name  VARCHAR(200) NOT NULL,
  slug          VARCHAR(220) DEFAULT NULL,
  category_id   INT          DEFAULT NULL,           -- category chính (có thể dùng bảng trung gian)
  price         DECIMAL(12,2) NOT NULL,               -- giá cỡ Vừa (M)
  old_price     DECIMAL(12,2) DEFAULT NULL,           -- giá gốc để tính % giảm
  stock         INT          NOT NULL DEFAULT 0,
  rating        DECIMAL(2,1) DEFAULT 4.8,
  image_url     VARCHAR(500) DEFAULT NULL,           -- ảnh thật (nếu có)
  alt_text      VARCHAR(255) DEFAULT NULL,
  description   TEXT,
  care_tips     TEXT,                                -- JSON array hoặc text
  style_json    JSON,                                -- toàn bộ object "sp" của art.js
  is_featured   TINYINT(1)   DEFAULT 0,
  is_active     TINYINT(1)   DEFAULT 1,
  created_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 5. Product Tags (nhiều tag / 1 sản phẩm)
-- -----------------------------------------------------
CREATE TABLE product_tags (
  product_id INT NOT NULL,
  category_id INT NOT NULL,
  PRIMARY KEY (product_id, category_id),
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 6. Sizes (hệ số nhân giá)
-- -----------------------------------------------------
CREATE TABLE sizes (
  size_code VARCHAR(5)  PRIMARY KEY,                 -- S | M | L
  size_name VARCHAR(30) NOT NULL,
  multiplier DECIMAL(4,2) NOT NULL,                   -- 0.80 | 1.00 | 1.40
  note      VARCHAR(100)
) ENGINE=InnoDB;

INSERT INTO sizes VALUES
('S', 'Nhỏ', 0.80, 'khoảng 7 bông'),
('M', 'Vừa', 1.00, 'khoảng 11 bông'),
('L', 'Lớn', 1.40, 'khoảng 17 bông');

-- -----------------------------------------------------
-- 7. Coupons
-- -----------------------------------------------------
CREATE TABLE coupons (
  coupon_code   VARCHAR(30) PRIMARY KEY,
  description   VARCHAR(200),
  discount_type ENUM('percent','fixed','freeship') NOT NULL,
  discount_value DECIMAL(10,2) DEFAULT 0,            -- 10 = 10% hoặc số tiền
  min_order     DECIMAL(12,2) DEFAULT 0,
  max_uses      INT DEFAULT NULL,
  used_count    INT DEFAULT 0,
  start_date    DATE DEFAULT NULL,
  end_date      DATE DEFAULT NULL,
  is_active     TINYINT(1) DEFAULT 1
) ENGINE=InnoDB;

INSERT INTO coupons (coupon_code, description, discount_type, discount_value, min_order) VALUES
('BLOOM10',  'Giảm 10% tổng đơn', 'percent', 10, 0),
('FREESHIP', 'Miễn phí giao hàng', 'freeship', 0, 0);

-- -----------------------------------------------------
-- 8. Delivery slots
-- -----------------------------------------------------
CREATE TABLE delivery_slots (
  slot_id    INT AUTO_INCREMENT PRIMARY KEY,
  slot_label VARCHAR(30) NOT NULL,                   -- 8:00 - 10:00
  sort_order INT DEFAULT 0,
  is_active  TINYINT(1) DEFAULT 1
) ENGINE=InnoDB;

INSERT INTO delivery_slots (slot_label, sort_order) VALUES
('8:00 - 10:00', 1),
('10:00 - 12:00', 2),
('12:00 - 15:00', 3),
('15:00 - 18:00', 4),
('18:00 - 21:00', 5);

-- -----------------------------------------------------
-- 9. Orders
-- -----------------------------------------------------
CREATE TABLE orders (
  order_id          INT AUTO_INCREMENT PRIMARY KEY,
  order_code        VARCHAR(20)  NOT NULL UNIQUE,     -- BLM-20261203-XXXX
  user_id           INT          DEFAULT NULL,
  customer_name     VARCHAR(120) NOT NULL,
  customer_phone    VARCHAR(20)  NOT NULL,
  customer_email    VARCHAR(120) DEFAULT NULL,
  shipping_address  TEXT         NOT NULL,
  recipient_name    VARCHAR(120) DEFAULT NULL,        -- người nhận (có thể khác người đặt)
  recipient_phone   VARCHAR(20)  DEFAULT NULL,
  delivery_date     DATE         DEFAULT NULL,
  delivery_slot     VARCHAR(30)  DEFAULT NULL,
  is_express        TINYINT(1)   DEFAULT 0,
  message_card      TEXT,                             -- lời nhắn trên thiệp
  note              TEXT,                             -- ghi chú nội bộ
  coupon_code       VARCHAR(30)  DEFAULT NULL,
  subtotal          DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount_amount   DECIMAL(12,2) NOT NULL DEFAULT 0,
  shipping_fee      DECIMAL(12,2) NOT NULL DEFAULT 0,
  express_fee       DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_amount      DECIMAL(12,2) NOT NULL,
  payment_method    VARCHAR(30)  DEFAULT 'cod',       -- cod | bank | ...
  status            ENUM('pending','confirmed','preparing','shipping','delivered','cancelled','refunded') 
                    DEFAULT 'pending',
  cancelled_reason  TEXT,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 10. Order items
-- -----------------------------------------------------
CREATE TABLE order_items (
  order_item_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id      INT NOT NULL,
  product_id    INT DEFAULT NULL,
  product_name  VARCHAR(200) NOT NULL,               -- lưu tên lúc mua (tránh đổi sau này)
  size_code     VARCHAR(5)  NOT NULL DEFAULT 'M',
  quantity      INT         NOT NULL,
  unit_price    DECIMAL(12,2) NOT NULL,               -- giá đã nhân size
  line_total    DECIMAL(12,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 11. Favorites
-- -----------------------------------------------------
CREATE TABLE favorites (
  user_id    INT NOT NULL,
  product_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 12. Order status history (tùy chọn, chuyên nghiệp)
-- -----------------------------------------------------
CREATE TABLE order_status_history (
  history_id  INT AUTO_INCREMENT PRIMARY KEY,
  order_id    INT NOT NULL,
  old_status  VARCHAR(30),
  new_status  VARCHAR(30) NOT NULL,
  note        TEXT,
  changed_by  INT DEFAULT NULL,                      -- user_id của clerk/admin
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
) ENGINE=InnoDB;

COMMIT;