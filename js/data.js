/* Bloomie - constants (products load from DB via api_products.php) */

const TAGS = {
    hong: 'Hoa hồng',
    huongduong: 'Hoa hướng dương',
    ly: 'Hoa ly',
    tulip: 'Hoa tulip',
    khaitruong: 'Hoa khai trương',
    sinhnhat: 'Hoa sinh nhật',
    tinhyeu: 'Hoa tình yêu',
    chiabuon: 'Hoa chia buồn',
    mua: 'Hoa theo mùa'
};

const CATBG = {
    hong: '#fbe4e4',
    huongduong: '#f4efd6',
    ly: '#eef3e4',
    tulip: '#fbe6ea',
    khaitruong: '#f3ece4',
    sinhnhat: '#eef2e6',
    tinhyeu: '#fbe2ea',
    chiabuon: '#f3ece6',
    mua: '#ece8f6'
};

/* P rỗng - sản phẩm load từ DB (api_products.php). Giữ biến để code cũ không lỗi. */
const P = [];

const DESC = {};
const CARE = [
    'Cắt chéo 2 - 3 cm cuống hoa và cắm vào bình nước sạch ngay khi nhận.',
    'Thay nước mỗi ngày, tránh ánh nắng trực tiếp và gió điều hòa thổi thẳng.',
    'Bỏ lá ngập trong nước để nước không bị đục và hoa bền hơn.'
];

const SIZES = {
    S: { n: 'Nhỏ', m: 0.8, note: 'khoảng 7 bông' },
    M: { n: 'Vừa', m: 1, note: 'khoảng 11 bông' },
    L: { n: 'Lớn', m: 1.4, note: 'khoảng 17 bông' }
};

const COUPONS = {
    BLOOM10: 'Giảm 10% tổng đơn',
    FREESHIP: 'Miễn phí giao hàng'
};

const SLOTS = [
    '8:00 - 10:00',
    '10:00 - 12:00',
    '12:00 - 15:00',
    '15:00 - 18:00',
    '18:00 - 21:00'
];

const SLIDES = [
    {
        k: 'Hoa tươi mỗi ngày',
        a: 'Trao hoa',
        b: 'trao yêu thương',
        d: 'Những đóa hoa tươi thắm, thay lời muốn nói cho những người bạn yêu thương.',
        tag: 'tinhyeu',
        sp: {
            paper: 'pink',
            ribbon: '#e48ba0',
            leaf: 80,
            fl: [
                { t: 'rose', p: 'pink', n: 5, r: 21 },
                { t: 'rose', p: 'hot', n: 1, r: 19 },
                { t: 'rose', p: 'cream', n: 2, r: 17 },
                { t: 'daisy', n: 13, r: 10 },
                { t: 'baby', n: 4, r: 13 }
            ]
        }
    },
    {
        k: 'Hoa hướng dương',
        a: 'Nắng rực rỡ',
        b: 'cho ngày mới',
        d: 'Sắc vàng ấm áp cho ngày khai trương, sinh nhật và mọi khởi đầu mới.',
        tag: 'huongduong',
        sp: {
            paper: 'kraft',
            ribbon: '#8a5a3a',
            leaf: 80,
            fl: [
                { t: 'sun', n: 7, r: 24 },
                { t: 'daisy', n: 6, r: 9 },
                { t: 'baby', n: 4, r: 13 }
            ]
        }
    },
    {
        k: 'Hoa ly thơm ngát',
        a: 'Tinh khôi',
        b: 'như một lời chúc',
        d: 'Hương thơm nhẹ nhàng, dành cho người bạn trân trọng nhất.',
        tag: 'ly',
        sp: {
            paper: 'cream',
            ribbon: '#7aa1b8',
            leaf: 80,
            fl: [
                { t: 'lily', n: 6, r: 30 },
                { t: 'daisy', n: 5, r: 9 },
                { t: 'baby', n: 5, r: 13 }
            ]
        }
    },
    {
        k: 'Hoa theo mùa',
        a: 'Sắc xuân',
        b: 'ngọt ngào',
        d: 'Tulip và oải hương theo mùa, cắm gói thủ công ngay trong ngày.',
        tag: 'tulip',
        sp: {
            paper: 'blush',
            ribbon: '#d97a92',
            leaf: 80,
            fl: [
                { t: 'tulip', p: 'hot', n: 5, r: 23 },
                { t: 'tulip', p: 'pink', n: 4, r: 23 },
                { t: 'tulip', p: 'cream', n: 2, r: 21 },
                { t: 'baby', n: 3, r: 13 }
            ]
        }
    }
];