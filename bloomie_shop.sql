-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Jan 02, 2027 at 08:33 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `bloomie_shop`
--

-- --------------------------------------------------------

--
-- Table structure for table `categories`
--

CREATE TABLE `categories` (
  `category_id` int(11) NOT NULL,
  `slug` varchar(50) NOT NULL,
  `category_name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `bg_color` varchar(20) DEFAULT '#f5f5f5',
  `sort_order` int(11) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `categories`
--

INSERT INTO `categories` (`category_id`, `slug`, `category_name`, `description`, `bg_color`, `sort_order`, `is_active`) VALUES
(1, 'hong', 'Hoa hồng', 'Bộ sưu tập hoa hồng tươi mới mỗi ngày', '#fbe4e4', 1, 1),
(2, 'huongduong', 'Hoa hướng dương', 'Năng lượng tích cực, khai trương', '#f4efd6', 2, 1),
(3, 'ly', 'Hoa ly', 'Thanh khiết, trang nhã', '#eef3e4', 3, 1),
(4, 'tulip', 'Hoa tulip', 'Hoa của mùa xuân', '#fbe6ea', 4, 1),
(5, 'khaitruong', 'Hoa khai trương', 'Chúc mừng cửa hàng mới', '#f3ece4', 5, 1),
(6, 'sinhnhat', 'Hoa sinh nhật', 'Rạng rỡ cho ngày đặc biệt', '#eef2e6', 6, 1),
(7, 'tinhyeu', 'Hoa tình yêu', 'Thể hiện tình cảm', '#fbe2ea', 7, 1),
(8, 'chiabuon', 'Hoa chia buồn', 'Gửi lời chia sẻ chân thành', '#f3ece6', 8, 1),
(9, 'mua', 'Hoa theo mùa', 'Theo mùa trong năm', '#ece8f6', 9, 1);

-- --------------------------------------------------------

--
-- Table structure for table `coupons`
--

CREATE TABLE `coupons` (
  `coupon_code` varchar(30) NOT NULL,
  `description` varchar(200) DEFAULT NULL,
  `discount_type` enum('percent','fixed','freeship') NOT NULL,
  `discount_value` decimal(10,2) DEFAULT 0.00,
  `min_order` decimal(12,2) DEFAULT 0.00,
  `max_uses` int(11) DEFAULT NULL,
  `used_count` int(11) DEFAULT 0,
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `coupons`
--

INSERT INTO `coupons` (`coupon_code`, `description`, `discount_type`, `discount_value`, `min_order`, `max_uses`, `used_count`, `start_date`, `end_date`, `is_active`) VALUES
('BLOOM10', 'Giảm 10% tổng đơn', 'percent', 10.00, 0.00, NULL, 0, NULL, NULL, 1),
('FREESHIP', 'Miễn phí giao hàng', 'freeship', 0.00, 0.00, NULL, 0, NULL, NULL, 1);

-- --------------------------------------------------------

--
-- Table structure for table `delivery_slots`
--

CREATE TABLE `delivery_slots` (
  `slot_id` int(11) NOT NULL,
  `slot_label` varchar(30) NOT NULL,
  `sort_order` int(11) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `delivery_slots`
--

INSERT INTO `delivery_slots` (`slot_id`, `slot_label`, `sort_order`, `is_active`) VALUES
(1, '8:00 - 10:00', 1, 1),
(2, '10:00 - 12:00', 2, 1),
(3, '12:00 - 15:00', 3, 1),
(4, '15:00 - 18:00', 4, 1),
(5, '18:00 - 21:00', 5, 1);

-- --------------------------------------------------------

--
-- Table structure for table `favorites`
--

CREATE TABLE `favorites` (
  `user_id` int(11) NOT NULL,
  `product_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `favorites`
--

INSERT INTO `favorites` (`user_id`, `product_id`, `created_at`) VALUES
(4, 2, '2027-01-01 15:12:44');

-- --------------------------------------------------------

--
-- Table structure for table `orders`
--

CREATE TABLE `orders` (
  `order_id` int(11) NOT NULL,
  `order_code` varchar(20) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `customer_name` varchar(120) NOT NULL,
  `customer_phone` varchar(20) NOT NULL,
  `customer_email` varchar(120) DEFAULT NULL,
  `shipping_address` text NOT NULL,
  `recipient_name` varchar(120) DEFAULT NULL,
  `recipient_phone` varchar(20) DEFAULT NULL,
  `delivery_date` date DEFAULT NULL,
  `delivery_slot` varchar(30) DEFAULT NULL,
  `is_express` tinyint(1) DEFAULT 0,
  `message_card` text DEFAULT NULL,
  `note` text DEFAULT NULL,
  `coupon_code` varchar(30) DEFAULT NULL,
  `subtotal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `shipping_fee` decimal(12,2) NOT NULL DEFAULT 0.00,
  `express_fee` decimal(12,2) NOT NULL DEFAULT 0.00,
  `total_amount` decimal(12,2) NOT NULL,
  `payment_method` varchar(30) DEFAULT 'cod',
  `payment_proof` varchar(255) DEFAULT NULL,
  `status` enum('pending','confirmed','preparing','shipping','delivered','cancelled','refunded') DEFAULT 'pending',
  `cancelled_reason` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `payment_confirmed` tinyint(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`order_id`, `order_code`, `user_id`, `customer_name`, `customer_phone`, `customer_email`, `shipping_address`, `recipient_name`, `recipient_phone`, `delivery_date`, `delivery_slot`, `is_express`, `message_card`, `note`, `coupon_code`, `subtotal`, `discount_amount`, `shipping_fee`, `express_fee`, `total_amount`, `payment_method`, `payment_proof`, `status`, `cancelled_reason`, `created_at`, `updated_at`, `payment_confirmed`) VALUES
(1, 'BLM-20261227-BF9A', 4, 'Vân Khánh', '0814862458', 'khanhkid78@gmail.com', '52 nguyễn thị minh khai', 'Vân Khánh', '0814862458', '2026-12-27', '18:00 - 21:00', 1, '', NULL, NULL, 700000.00, 0.00, 0.00, 20000.00, 720000.00, 'bank', 'uploads/proofs/1.jpg', 'delivered', NULL, '2026-12-27 07:23:03', '2026-12-30 16:00:57', 1),
(2, 'BLM-20261227-1949', 4, 'Vân Khánh', '0814862458', 'khanhkid78@gmail.com', 'habdahndiqw', 'Vân Khánh', '0814862458', '2026-12-28', '8:00 - 10:00', 1, '', NULL, NULL, 760000.00, 0.00, 0.00, 20000.00, 780000.00, 'bank', 'uploads/proofs/2.jpg', 'preparing', NULL, '2026-12-27 07:24:01', '2026-12-30 14:54:46', 0),
(3, 'BLM-20261227-A55A', 4, 'Vân Khánh', '0814862458', 'khanhkid78@gmail.com', '52 Nguyễn Thị Minh Khai', 'Vân Khánh', '0814862458', '2026-12-27', '8:00 - 10:00', 0, '', NULL, NULL, 520000.00, 0.00, 0.00, 0.00, 520000.00, 'bank', 'uploads/proofs/3.jpg', 'shipping', NULL, '2026-12-27 07:28:21', '2026-12-30 14:49:05', 0);

-- --------------------------------------------------------

--
-- Table structure for table `order_items`
--

CREATE TABLE `order_items` (
  `order_item_id` int(11) NOT NULL,
  `order_id` int(11) NOT NULL,
  `product_id` int(11) DEFAULT NULL,
  `product_name` varchar(200) NOT NULL,
  `size_code` varchar(5) NOT NULL DEFAULT 'M',
  `quantity` int(11) NOT NULL,
  `unit_price` decimal(12,2) NOT NULL,
  `line_total` decimal(12,2) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `order_items`
--

INSERT INTO `order_items` (`order_item_id`, `order_id`, `product_id`, `product_name`, `size_code`, `quantity`, `unit_price`, `line_total`) VALUES
(1, 1, 5, 'Bó tulip hồng xuân', 'M', 2, 350000.00, 700000.00),
(2, 2, 2, 'Bó hoa hồng pastel ngọt ngào', 'M', 2, 380000.00, 760000.00),
(3, 3, 10, 'Bó hoa sinh nhật rạng rỡ', 'M', 1, 520000.00, 520000.00);

-- --------------------------------------------------------

--
-- Table structure for table `order_status_history`
--

CREATE TABLE `order_status_history` (
  `history_id` int(11) NOT NULL,
  `order_id` int(11) NOT NULL,
  `old_status` varchar(30) DEFAULT NULL,
  `new_status` varchar(30) NOT NULL,
  `note` text DEFAULT NULL,
  `changed_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `order_status_history`
--

INSERT INTO `order_status_history` (`history_id`, `order_id`, `old_status`, `new_status`, `note`, `changed_by`, `created_at`) VALUES
(1, 1, NULL, 'pending', 'Đơn hàng được tạo', NULL, '2026-12-27 07:23:03'),
(2, 2, NULL, 'pending', 'Đơn hàng được tạo', NULL, '2026-12-27 07:24:01'),
(3, 3, NULL, 'pending', 'Đơn hàng được tạo', NULL, '2026-12-27 07:28:21'),
(4, 3, 'pending', 'shipping', 'Cập nhật từ nhân viên', NULL, '2026-12-30 14:49:05'),
(5, 2, 'pending', 'preparing', 'Cập nhật từ nhân viên', NULL, '2026-12-30 14:54:46'),
(6, 1, 'shipping', 'delivered', 'Cập nhật từ nhân viên', NULL, '2026-12-30 14:55:29');

-- --------------------------------------------------------

--
-- Table structure for table `products`
--

CREATE TABLE `products` (
  `product_id` int(11) NOT NULL,
  `product_name` varchar(200) NOT NULL,
  `slug` varchar(220) DEFAULT NULL,
  `category_id` int(11) DEFAULT NULL,
  `price` decimal(12,2) NOT NULL,
  `old_price` decimal(12,2) DEFAULT NULL,
  `stock` int(11) NOT NULL DEFAULT 0,
  `rating` decimal(2,1) DEFAULT 4.8,
  `image_url` varchar(500) DEFAULT NULL,
  `alt_text` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `care_tips` text DEFAULT NULL,
  `style_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`style_json`)),
  `is_featured` tinyint(1) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `rating_count` int(11) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `products`
--

INSERT INTO `products` (`product_id`, `product_name`, `slug`, `category_id`, `price`, `old_price`, `stock`, `rating`, `image_url`, `alt_text`, `description`, `care_tips`, `style_json`, `is_featured`, `is_active`, `created_at`, `updated_at`, `rating_count`) VALUES
(1, 'Bó hoa hồng đỏ lãng mạn', 'bo-hoa-hong-do-lang-man', 1, 450000.00, 600000.00, 18, 4.9, 'https://t4.ftcdn.net/jpg/22/82/70/69/360_F_2282706987_EV18wjisrmcNrpNHNUOlOltmWsWcUb7C.jpg', 'Bó hoa hồng đỏ lãng mạn', 'Những đóa hồng đỏ nhung được chọn từng bông, gói giấy đen sang trọng và thắt nơ đỏ. Món quà hợp cho kỷ niệm, tỏ tình hoặc sinh nhật người thương.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"black\", \"ribbon\": \"#b3182b\", \"bg\": [\"#efe4dc\", \"#dccabc\"], \"fl\": [{\"t\": \"rose\", \"p\": \"red\", \"n\": 13, \"r\": 17}], \"alt\": \"Bó hồng đỏ gói giấy đen\"}', 1, 1, '2026-12-03 08:26:02', '2027-01-01 15:10:57', 8),
(2, 'Bó hoa hồng pastel ngọt ngào', 'bo-hoa-hong-pastel-ngot-ngao', 1, 380000.00, 500000.00, 13, 4.4, 'https://images.unsplash.com/photo-1718223733463-2c3b08ad93ae?w=800&q=80', 'Bó hồng pastel gói giấy hồng', 'Hồng pastel hồng phấn và kem điểm thêm baby trắng, gói giấy hồng dịu dàng. Hợp tặng bạn gái, mẹ và đồng nghiệp nữ.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"pink\", \"ribbon\": \"#e07b95\", \"bg\": [\"#f6e6e6\", \"#ead3d3\"], \"fl\": [{\"t\": \"rose\", \"p\": \"pink\", \"n\": 8, \"r\": 17}, {\"t\": \"rose\", \"p\": \"cream\", \"n\": 3, \"r\": 15}, {\"t\": \"rose\", \"p\": \"hot\", \"n\": 2, \"r\": 13}, {\"t\": \"baby\", \"n\": 5, \"r\": 13}], \"alt\": \"Bó hồng pastel gói giấy hồng\"}', 1, 1, '2026-12-03 08:26:02', '2026-12-28 16:20:38', 9),
(3, 'Bó hoa hướng dương rực rỡ', 'bo-hoa-huong-duong-ruc-ro', 2, 320000.00, 420000.00, 20, 4.8, 'https://images.pexels.com/photos/9168326/pexels-photo-9168326.jpeg?auto=compress&cs=tinysrgb&w=800', 'Bó hướng dương gói giấy kraft', 'Hướng dương vàng rực kết hợp baby trắng, gói giấy kraft mộc mạc. Mang năng lượng tích cực cho ngày khai trương và những khởi đầu mới.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"kraft\", \"ribbon\": \"#8a5a3a\", \"bg\": [\"#f1e2c8\", \"#e3cca6\"], \"fl\": [{\"t\": \"sun\", \"n\": 7, \"r\": 23}, {\"t\": \"baby\", \"n\": 3, \"r\": 12}], \"alt\": \"Bó hướng dương gói giấy kraft\"}', 1, 1, '2026-12-03 08:26:02', '2026-12-28 15:57:00', 9),
(4, 'Bó hoa ly thanh khiết', 'bo-hoa-ly-thanh-khiet', 3, 420000.00, 550000.00, 12, 4.8, 'https://images.unsplash.com/photo-1710058359837-1389380041db?w=800&q=80', 'Bó hoa ly trắng', 'Ly trắng tinh khôi, thơm nhẹ, kèm cúc họa mi và baby. Phù hợp sinh nhật, thăm hỏi hoặc trang trí phòng khách.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"cream\", \"ribbon\": \"#7aa1b8\", \"bg\": [\"#ece6dc\", \"#dcd2c4\"], \"fl\": [{\"t\": \"lily\", \"n\": 5, \"r\": 29}, {\"t\": \"daisy\", \"n\": 3, \"r\": 9}, {\"t\": \"baby\", \"n\": 4, \"r\": 12}], \"alt\": \"Bó hoa ly trắng\"}', 0, 1, '2026-12-03 08:26:02', '2026-12-28 15:52:32', 8),
(5, 'Bó tulip hồng xuân', 'bo-tulip-hong-xuan', 4, 350000.00, 460000.00, 12, 4.7, 'https://images.unsplash.com/photo-1741439432848-ae1301dca116?w=800&q=80', 'Bó tulip hồng', 'Tulip hồng nhiều sắc độ, cắm gọn và gói giấy blush. Loại hoa của mùa xuân, đẹp nhất trong 5 - 7 ngày đầu.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"blush\", \"ribbon\": \"#d97a92\", \"bg\": [\"#f7e8e6\", \"#ecd5d3\"], \"fl\": [{\"t\": \"tulip\", \"p\": \"hot\", \"n\": 5, \"r\": 22}, {\"t\": \"tulip\", \"p\": \"pink\", \"n\": 4, \"r\": 22}, {\"t\": \"baby\", \"n\": 3, \"r\": 12}], \"alt\": \"Bó tulip hồng\"}', 1, 1, '2026-12-03 08:26:02', '2026-12-28 15:52:32', 8),
(6, 'Bó hoa khai trương rực rỡ', 'bo-hoa-khai-truong-ruc-ro', 5, 890000.00, 1100000.00, 8, 4.8, 'https://images.pexels.com/photos/30264863/pexels-photo-30264863.jpeg?auto=compress&cs=tinysrgb&w=800', 'Bó hoa khai trương nhiều màu', 'Bó hoa nhiều màu gồm hướng dương, hồng, ly và cúc, tạo cảm giác phát lộc. Thích hợp tặng cửa hàng mới khai trương.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"sage\", \"ribbon\": \"#e0a62f\", \"bg\": [\"#f1e8d6\", \"#e2d3b6\"], \"fl\": [{\"t\": \"sun\", \"n\": 3, \"r\": 21}, {\"t\": \"rose\", \"p\": \"hot\", \"n\": 4, \"r\": 17}, {\"t\": \"lily\", \"n\": 2, \"r\": 25}, {\"t\": \"daisy\", \"n\": 5, \"r\": 10}, {\"t\": \"baby\", \"n\": 3, \"r\": 12}], \"alt\": \"Bó hoa khai trương nhiều màu\"}', 1, 1, '2026-12-03 08:26:02', '2026-12-28 15:52:32', 8),
(7, 'Bó oải hương Provence', 'bo-oai-huong-provence', 9, 290000.00, 380000.00, 22, 4.9, 'https://images.unsplash.com/photo-1726308474837-326913bd9845?w=800&q=80', 'Bó oải hương tím', 'Oải hương tím thơm dịu, có thể để khô làm trang trí sau khi hoa tàn. Hợp tặng người thích sự yên bình.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"cream\", \"ribbon\": \"#7b5db0\", \"bg\": [\"#ebe6f2\", \"#d9d2e6\"], \"leaf\": 60, \"fl\": [{\"t\": \"lav\", \"n\": 12, \"r\": 1}, {\"t\": \"baby\", \"n\": 4, \"r\": 12}], \"alt\": \"Bó oải hương tím\"}', 0, 1, '2026-12-03 08:26:02', '2026-12-28 15:52:32', 8),
(8, 'Bó cúc họa mi mùa thu', 'bo-cuc-hoa-mi-mua-thu', 6, 250000.00, 320000.00, 25, 4.6, 'https://images.unsplash.com/photo-1773212666192-1c834656bcba?w=800&q=80', 'Bó cúc họa mi trắng', 'Cúc họa mi trắng nhỏ xinh, gói giấy xanh sage. Giản dị, trong trẻo và dễ chọn cho mọi dịp.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"sage\", \"ribbon\": \"#d9b84a\", \"bg\": [\"#eef0e2\", \"#dde3cb\"], \"fl\": [{\"t\": \"daisy\", \"n\": 15, \"r\": 13}, {\"t\": \"baby\", \"n\": 4, \"r\": 12}], \"alt\": \"Bó cúc họa mi trắng\"}', 0, 1, '2026-12-03 08:26:02', '2026-12-28 15:52:32', 8),
(9, 'Bó hoa trắng chia sẻ nỗi buồn', 'bo-hoa-trang-chia-se-noi-buon', 8, 480000.00, 600000.00, 10, 4.8, 'https://images.unsplash.com/photo-1544813545-4827b64fcacb?w=800&q=80', 'Bó hoa trắng nhẹ nhàng', 'Bó hoa trắng nhẹ nhàng để gửi lời chia sẻ và tưởng nhớ. Màu sắc trang nhã, không cầu kỳ.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"cream\", \"ribbon\": \"#8d9aa5\", \"bg\": [\"#eceae6\", \"#dcd9d3\"], \"fl\": [{\"t\": \"lily\", \"n\": 4, \"r\": 27}, {\"t\": \"daisy\", \"n\": 8, \"r\": 11}, {\"t\": \"baby\", \"n\": 5, \"r\": 12}], \"alt\": \"Bó hoa trắng nhẹ nhàng\"}', 0, 1, '2026-12-03 08:26:02', '2026-12-28 15:52:32', 8),
(10, 'Bó hoa sinh nhật rạng rỡ', 'bo-hoa-sinh-nhat-rang-ro', 6, 520000.00, 680000.00, 15, 4.8, 'https://images.pexels.com/photos/30264861/pexels-photo-30264861.jpeg?auto=compress&cs=tinysrgb&w=800', 'Bó hoa sinh nhật nhiều màu', 'Hồng, hướng dương và cúc phối nhiều màu tươi tắn, gói giấy hồng. Bó hoa sinh nhật rạng rỡ cho người bạn yêu quý.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"pink\", \"ribbon\": \"#e2a233\", \"bg\": [\"#f7ebdc\", \"#ecd8c0\"], \"fl\": [{\"t\": \"rose\", \"p\": \"hot\", \"n\": 3, \"r\": 17}, {\"t\": \"sun\", \"n\": 3, \"r\": 19}, {\"t\": \"daisy\", \"n\": 7, \"r\": 10}, {\"t\": \"baby\", \"n\": 3, \"r\": 12}], \"alt\": \"Bó hoa sinh nhật nhiều màu\"}', 1, 1, '2026-12-03 08:26:02', '2026-12-28 15:57:08', 9),
(11, 'Bó hồng kem Juliet', 'bo-hong-kem-juliet', 1, 480000.00, 640000.00, 15, 4.7, 'https://images.unsplash.com/photo-1551296762-ce190333ce66?w=800&q=80', 'Bó hồng kem Juliet', 'Hồng kem Juliet mềm mại màu be, gói giấy kem. Phong cách nhẹ nhàng, hợp tặng cô giáo, mẹ hoặc người lớn tuổi.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"cream\", \"ribbon\": \"#c9a27a\", \"bg\": [\"#f4ebe2\", \"#e6d6c8\"], \"fl\": [{\"t\": \"rose\", \"p\": \"cream\", \"n\": 10, \"r\": 17}, {\"t\": \"rose\", \"p\": \"pink\", \"n\": 3, \"r\": 15}, {\"t\": \"baby\", \"n\": 3, \"r\": 11}], \"alt\": \"Bó hồng kem\"}', 0, 1, '2026-12-03 08:26:02', '2027-01-01 15:08:52', 8),
(12, 'Bó hướng dương mini ấm áp', 'bo-huong-duong-mini-am-ap', 2, 220000.00, 290000.00, 30, 4.8, 'https://images.pexels.com/photos/18057631/pexels-photo-18057631.jpeg?auto=compress&cs=tinysrgb&w=800', 'Bó hướng dương nhỏ', 'Bó hướng dương nhỏ gọn, giá dễ chịu. Hợp để bàn làm việc hoặc tặng nhanh trong ngày.', '[\"Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.\", \"Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.\", \"Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.\"]', '{\"paper\": \"kraft\", \"ribbon\": \"#7a8f4d\", \"bg\": [\"#f3e6cf\", \"#e6d2b0\"], \"fl\": [{\"t\": \"sun\", \"n\": 5, \"r\": 21}, {\"t\": \"baby\", \"n\": 3, \"r\": 12}], \"alt\": \"Bó hướng dương nhỏ\"}', 0, 1, '2026-12-03 08:26:02', '2026-12-28 15:52:32', 8);

-- --------------------------------------------------------

--
-- Table structure for table `product_ratings`
--

CREATE TABLE `product_ratings` (
  `product_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `stars` tinyint(4) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `product_ratings`
--

INSERT INTO `product_ratings` (`product_id`, `user_id`, `stars`, `created_at`) VALUES
(2, 4, 1, '2026-12-28 16:20:28'),
(3, 4, 4, '2026-12-28 15:56:12'),
(10, 4, 4, '2026-12-28 15:57:08');

-- --------------------------------------------------------

--
-- Table structure for table `product_tags`
--

CREATE TABLE `product_tags` (
  `product_id` int(11) NOT NULL,
  `category_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `product_tags`
--

INSERT INTO `product_tags` (`product_id`, `category_id`) VALUES
(1, 1),
(2, 1),
(2, 6),
(2, 7),
(3, 2),
(3, 5),
(3, 9),
(4, 3),
(4, 6),
(4, 8),
(5, 4),
(5, 7),
(5, 9),
(6, 5),
(7, 9),
(8, 6),
(8, 9),
(9, 3),
(9, 8),
(10, 2),
(10, 6),
(12, 2),
(12, 9);

-- --------------------------------------------------------

--
-- Table structure for table `roles`
--

CREATE TABLE `roles` (
  `role_id` int(11) NOT NULL,
  `role_name` varchar(50) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `roles`
--

INSERT INTO `roles` (`role_id`, `role_name`, `description`) VALUES
(1, 'admin', 'Quản trị viên toàn hệ thống'),
(2, 'clerk', 'Nhân viên xử lý đơn hàng'),
(3, 'customer', 'Khách hàng');

-- --------------------------------------------------------

--
-- Table structure for table `sizes`
--

CREATE TABLE `sizes` (
  `size_code` varchar(5) NOT NULL,
  `size_name` varchar(30) NOT NULL,
  `multiplier` decimal(4,2) NOT NULL,
  `note` varchar(100) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `sizes`
--

INSERT INTO `sizes` (`size_code`, `size_name`, `multiplier`, `note`) VALUES
('L', 'Lớn', 1.40, 'khoảng 17 bông'),
('M', 'Vừa', 1.00, 'khoảng 11 bông'),
('S', 'Nhỏ', 0.80, 'khoảng 7 bông');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` int(11) NOT NULL,
  `username` varchar(80) NOT NULL,
  `email` varchar(120) NOT NULL,
  `password` varchar(255) NOT NULL,
  `full_name` varchar(120) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `role_id` int(11) NOT NULL DEFAULT 3,
  `avatar_url` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `password_plain` varchar(120) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`user_id`, `username`, `email`, `password`, `full_name`, `phone`, `address`, `role_id`, `avatar_url`, `is_active`, `created_at`, `updated_at`, `password_plain`) VALUES
(1, 'admin@bloomie.vn', 'admin@bloomie.vn', '$2y$10$ZVmUpBBUGS/D8R7AZcEnz.X8MP4lMo4tLj.sZUFtLnWldWOtgIS5G', 'Admin Bloomie', '0901000001', NULL, 1, NULL, 1, '2026-12-03 07:59:40', '2027-01-01 14:14:22', '123456'),
(2, 'clerk@bloomie.vn', 'clerk@bloomie.vn', '$2y$10$zvzYLc.7kC3.Us02S4sIcuGOH0K8oKcWUu9m.MRqxplrSWvUVw4my', 'Nhân viên Hoa', '0901000002', NULL, 2, NULL, 1, '2026-12-03 07:59:40', '2027-01-01 14:14:28', '123456'),
(3, 'khachhang', 'khach@gmail.com', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nguyễn Văn A', '0901234567', NULL, 3, NULL, 1, '2026-12-03 07:59:40', '2026-12-03 07:59:40', NULL),
(4, 'khanhkid78@gmail.com', 'khanhkid78@gmail.com', '$2y$10$XHJAqwGFTM4pJblRSWChOu5m5W3YhEvzo6stt2xj/XUTTAMQJWnpq', 'Vân Khánh', '0814862458', '52 Nguyễn Thị Minh Khai', 3, NULL, 1, '2026-12-27 07:15:47', '2026-12-27 07:46:21', NULL);

--
-- Indexes for dumped tables
--

--
-- Indexes for table `categories`
--
ALTER TABLE `categories`
  ADD PRIMARY KEY (`category_id`),
  ADD UNIQUE KEY `slug` (`slug`);

--
-- Indexes for table `coupons`
--
ALTER TABLE `coupons`
  ADD PRIMARY KEY (`coupon_code`);

--
-- Indexes for table `delivery_slots`
--
ALTER TABLE `delivery_slots`
  ADD PRIMARY KEY (`slot_id`);

--
-- Indexes for table `favorites`
--
ALTER TABLE `favorites`
  ADD PRIMARY KEY (`user_id`,`product_id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`order_id`),
  ADD UNIQUE KEY `order_code` (`order_code`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `order_items`
--
ALTER TABLE `order_items`
  ADD PRIMARY KEY (`order_item_id`),
  ADD KEY `order_id` (`order_id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `order_status_history`
--
ALTER TABLE `order_status_history`
  ADD PRIMARY KEY (`history_id`),
  ADD KEY `order_id` (`order_id`);

--
-- Indexes for table `products`
--
ALTER TABLE `products`
  ADD PRIMARY KEY (`product_id`),
  ADD KEY `category_id` (`category_id`);

--
-- Indexes for table `product_ratings`
--
ALTER TABLE `product_ratings`
  ADD PRIMARY KEY (`product_id`,`user_id`);

--
-- Indexes for table `product_tags`
--
ALTER TABLE `product_tags`
  ADD PRIMARY KEY (`product_id`,`category_id`),
  ADD KEY `category_id` (`category_id`);

--
-- Indexes for table `roles`
--
ALTER TABLE `roles`
  ADD PRIMARY KEY (`role_id`),
  ADD UNIQUE KEY `role_name` (`role_name`);

--
-- Indexes for table `sizes`
--
ALTER TABLE `sizes`
  ADD PRIMARY KEY (`size_code`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `role_id` (`role_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `categories`
--
ALTER TABLE `categories`
  MODIFY `category_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `delivery_slots`
--
ALTER TABLE `delivery_slots`
  MODIFY `slot_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `orders`
--
ALTER TABLE `orders`
  MODIFY `order_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `order_items`
--
ALTER TABLE `order_items`
  MODIFY `order_item_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `order_status_history`
--
ALTER TABLE `order_status_history`
  MODIFY `history_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `products`
--
ALTER TABLE `products`
  MODIFY `product_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `roles`
--
ALTER TABLE `roles`
  MODIFY `role_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `favorites`
--
ALTER TABLE `favorites`
  ADD CONSTRAINT `favorites_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `favorites_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE;

--
-- Constraints for table `orders`
--
ALTER TABLE `orders`
  ADD CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL;

--
-- Constraints for table `order_items`
--
ALTER TABLE `order_items`
  ADD CONSTRAINT `order_items_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `order_items_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE SET NULL;

--
-- Constraints for table `order_status_history`
--
ALTER TABLE `order_status_history`
  ADD CONSTRAINT `order_status_history_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE;

--
-- Constraints for table `products`
--
ALTER TABLE `products`
  ADD CONSTRAINT `products_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `categories` (`category_id`) ON DELETE SET NULL;

--
-- Constraints for table `product_tags`
--
ALTER TABLE `product_tags`
  ADD CONSTRAINT `product_tags_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `product_tags_ibfk_2` FOREIGN KEY (`category_id`) REFERENCES `categories` (`category_id`) ON DELETE CASCADE;

--
-- Constraints for table `users`
--
ALTER TABLE `users`
  ADD CONSTRAINT `users_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `roles` (`role_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
