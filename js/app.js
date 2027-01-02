/* Bloomie: Logic giao diện & Phân quyền 3 Role (Customer, Clerk, Admin) */

(function () {
    'use strict';

    /* ---------- tiện ích ---------- */
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];

    const money = n =>
        String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';

    const norm = s =>
        String(s || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .toLowerCase();

    const esc = s =>
        String(s ?? '').replace(/[&<>"']/g, c => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[c]));

    const ic = n => `<svg class="i"><use href="#i-${n}"/></svg>`;

    const LS = {
        get(k, d) {
            try {
                const v = localStorage.getItem(k);
                return v ? JSON.parse(v) : d;
            } catch (e) {
                return d;
            }
        },
        set(k, v) {
            try {
                localStorage.setItem(k, JSON.stringify(v));
            } catch (e) {}
        }
    };

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    async function sha(s) {
        try {
            const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
            return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
        } catch (e) {
            let h = 0;
            for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
            return 'x' + h;
        }
    }

    /* ---------- API helper (Backend PHP) ---------- */
    const API = {
        async get(url) {
            const r = await fetch(url);
            const text = await r.text();
            let data;
            try { data = JSON.parse(text); }
            catch (e) {
                throw new Error('API không trả JSON. Mở ' + url + ' trên trình duyệt. ' + text.slice(0, 160));
            }
            if (!r.ok || data.status === 'error') {
                throw new Error(data.message || ('Network error ' + r.status));
            }
            return data;
        },
        async post(url, body) {
            const r = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            return r.json();
        }
    };

    /* ---------- Products / Categories từ Database (có fallback local) ---------- */
    let PRODUCTS_CACHE = null;
    let CATEGORIES_CACHE = null;

    async function loadProducts() {
        if (PRODUCTS_CACHE) return PRODUCTS_CACHE;
        try {
            const res = await API.get('api_products.php?action=list');
            if (res.status === 'success' && Array.isArray(res.data)) {
                PRODUCTS_CACHE = res.data.map(p => ({
                    ...p,
                    // API trả 'image', frontend dùng 'image_url'
                    image_url: p.image_url || p.image || '',
                    image: p.image_url || p.image || '',
                    sp: p.sp ? { ...p.sp, alt: p.alt || (p.sp && p.sp.alt) || p.name } : null
                }));
                // tương thích code cũ dùng biến toàn cục P
                if (typeof window !== 'undefined') window.P = PRODUCTS_CACHE;
                return PRODUCTS_CACHE;
            }
        } catch (e) {
            console.warn('[Bloomie] API products lỗi, dùng data local', e);
        }
        // Fallback: dùng P từ data.js
        PRODUCTS_CACHE = (typeof P !== 'undefined' ? P.map((p, idx) => ({
            ...p,
            stock: p.stock !== undefined ? p.stock : (idx % 4 === 0 ? 4 : 18),
            desc: (typeof DESC !== 'undefined' && DESC[p.id]) ? DESC[p.id] : '',
            image_url: p.image_url || ''
        })) : []);
        return PRODUCTS_CACHE;
    }

    async function loadCategories() {
        if (CATEGORIES_CACHE) return CATEGORIES_CACHE;
        try {
            const res = await API.get('api_products.php?action=categories');
            if (res.status === 'success' && Array.isArray(res.data)) {
                CATEGORIES_CACHE = res.data;
                return CATEGORIES_CACHE;
            }
        } catch (e) {}
        // Fallback từ TAGS
        CATEGORIES_CACHE = (typeof TAGS !== 'undefined')
            ? Object.entries(TAGS).map(([id, name]) => ({
                id, name, desc: 'Bộ sưu tập ' + name.toLowerCase() + ' tươi mới mỗi ngày'
            }))
            : [];
        return CATEGORIES_CACHE;
    }

    const getProducts = () => PRODUCTS_CACHE || (typeof P !== 'undefined' ? P : []);
    const setProducts = list => { PRODUCTS_CACHE = list; LS.set('bl_products', list); };
    const getCategories = () => CATEGORIES_CACHE || [];
    const setCategories = list => { CATEGORIES_CACHE = list; LS.set('bl_categories', list); };

    async function reloadCatalog() {
        PRODUCTS_CACHE = null;
        CATEGORIES_CACHE = null;
        await Promise.all([loadProducts(), loadCategories()]);
    }

    async function refreshFavs() {
        const uid = S.user && (S.user.id || S.user.user_id);
        if (!uid) return;
        const res = await API.get('api_products.php?action=favs&user_id=' + encodeURIComponent(uid));
        S.favs = (res.data || []).map(Number);
        save();
        counts();
    }

    
    const users = () => LS.get('bl_users', {});
    const orders = () => LS.get('bl_orders', []);

    let myOrders = null;

    let staffOrders = null;
    let staffUsers = null;

    let remoteHit = null;
    let liveTimer = null;
    let liveToken = 0;

    function takeRemote(kind, list, pick) {
        if (!remoteHit || remoteHit.kind !== kind) return list || [];
        return (list || []).filter(item => remoteHit.ids.has(String(pick(item))));
    }

    function pageKind(seg) {
        if (!seg || !seg[0]) return '';
        if (seg[0] === 'san-pham') return 'products';
        if (seg[0] === 'theo-doi-don') return 'orders';
        if (seg[0] === 'clerk' && seg[1] === 'products') return 'products';
        if (seg[0] === 'clerk' && seg[1] === 'orders') return 'orders';
        if (seg[0] === 'admin' && seg[1] === 'products') return 'products';
        if (seg[0] === 'admin' && seg[1] === 'categories') return 'categories';
        if (seg[0] === 'admin' && seg[1] === 'users') return 'users';
        if (seg[0] === 'admin' && seg[1] === 'orders') return 'orders';
        return '';
    }

    function liveHash(hash) {
        const el = document.activeElement;
        const form = el && el.closest && el.closest('form.track-find');
        const focusId = el && el.id;
        const isField = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
        const pos = isField && typeof el.selectionStart === 'number' ? el.selectionStart : null;
        const raw = isField ? el.value : null;
        if (form) document.body.appendChild(form);
        const y = window.scrollY;
        route._silent = true;
        if (location.hash !== hash) location.hash = hash;
        route._silent = false;
        route({ keepScroll: true, scrollY: y });
        if (form) {
            const fresh = document.querySelector('#view form.track-find');
            if (fresh) {
                const oldClear = form.querySelector('a.btn.o');
                const newClear = fresh.querySelector('a.btn.o');
                if (newClear && !oldClear) form.appendChild(newClear);
                if (!newClear && oldClear) oldClear.remove();
                fresh.replaceWith(form);
            }
            if (isField && raw != null && el.value !== raw) el.value = raw;
            if (isField && document.activeElement !== el) {
                el.focus();
                if (pos != null) {
                    const n = Math.min(pos, el.value.length);
                    try { el.setSelectionRange(n, n); } catch (e) {}
                }
            }
            return;
        }
        if (!focusId) return;
        const again = document.getElementById(focusId);
        if (!again) return;
        if (again === el) return;
        if (raw != null && again.value !== raw) again.value = raw;
        again.focus();
        if (pos != null) {
            const n = Math.min(pos, again.value.length);
            try { again.setSelectionRange(n, n); } catch (e) {}
        }
    }

    function runLiveSearch(el) {
        if (!window.jQuery) return;
        if (el.id === 'q') {
            if (S.user && (S.user.role === 'clerk' || S.user.role === 'admin')) return;
            const keyword = el.value.trim();
            const hash = '#/san-pham' + (keyword ? '?q=' + encodeURIComponent(keyword) : '');
            const stillTyping = () => el.isConnected && String(el.value || '').trim() === keyword;
            if (!keyword) { remoteHit = null; liveHash(hash); return; }
            const token = ++liveToken;
            jQuery.ajax({
                url: 'api_search.php',
                method: 'GET',
                dataType: 'json',
                data: { action: 'products', q: keyword }
            }).done(res => {
                if (token !== liveToken || !stillTyping() || !res || res.status !== 'success') return;
                remoteHit = { kind: 'products', ids: new Set((res.ids || []).map(String)) };
                liveHash(hash);
            }).fail(() => {
                if (token !== liveToken || !stillTyping()) return;
                remoteHit = null;
                liveHash(hash);
            });
            return;
        }

        const form = el.closest('form[data-form]');
        if (!form) return;
        const base = {
            'track-find': '#/theo-doi-don',
            'clerk-find': '#/clerk/orders',
            'admin-find': '#/admin/orders',
            'clerk-stock': '#/clerk/products',
            'admin-prod-find': '#/admin/products',
            'admin-cat-find': '#/admin/categories',
            'admin-user-find': '#/admin/users'
        }[form.dataset.form];
        const action = {
            'track-find': 'orders', 'clerk-find': 'orders', 'admin-find': 'orders',
            'clerk-stock': 'products', 'admin-prod-find': 'products',
            'admin-cat-find': 'categories', 'admin-user-find': 'users'
        }[form.dataset.form];
        if (!base) return;

        const f = form.elements;
        const keyword = String((f.q && f.q.value) || (f.oid && f.oid.value) || '').trim();
        const field = (f.q && document.activeElement === f.q) ? f.q : ((f.oid && document.activeElement === f.oid) ? f.oid : null);
        const stillTyping = () => !field || (field.isConnected && String(field.value || '').trim() === keyword);
        const isOrder = action === 'orders';
        const u = new URLSearchParams();
        if (keyword) u.set(isOrder ? 'id' : 'q', keyword);
        ['cat', 'stock', 'sort', 'role', 'range', 'step', 'payf'].forEach(k => {
            if (f[k] && String(f[k].value || '').trim()) u.set(k, String(f[k].value).trim());
        });
        const qs = u.toString();
        const hash = base + (qs ? '?' + qs : '');
        if (!keyword && !u.get('cat') && !u.get('stock') && !u.get('role')) {
            remoteHit = null;
            liveHash(hash);
            return;
        }
        const token = ++liveToken;
        jQuery.ajax({
            url: 'api_search.php',
            method: 'GET',
            dataType: 'json',
            data: { action, q: keyword, cat: u.get('cat') || '', stock: u.get('stock') || '', role: u.get('role') || '' }
        }).done(res => {
            if (token !== liveToken || !stillTyping() || !res || res.status !== 'success') return;
            remoteHit = { kind: action, ids: new Set((res.ids || []).map(String)) };
            liveHash(hash);
        }).fail(() => {
            if (token !== liveToken || !stillTyping()) return;
            remoteHit = null;
            liveHash(hash);
        });
    }

    async function refreshStaffOrders() {
        const res = await API.get('api_orders.php?action=all');
        staffOrders = (res.data || []).map(normalizeDbOrder);
    }
    async function refreshStaffUsers() {
        const res = await API.get('api_admin.php?action=users');
        staffUsers = Array.isArray(res.data) ? res.data : [];
    }

    let proofDraft = null;
    let proofTicket = 0;

    function fileToJpeg(file) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
                const maxW = 960, maxH = 1280;
                let w = img.naturalWidth || img.width;
                let h = img.naturalHeight || img.height;
                const s = Math.min(1, maxW / w, maxH / h);
                w = Math.max(1, Math.round(w * s));
                h = Math.max(1, Math.round(h * s));
                const c = document.createElement('canvas');
                c.width = w;
                c.height = h;
                const ctx = c.getContext('2d');
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                URL.revokeObjectURL(url);
                resolve(c.toDataURL('image/jpeg', 0.8));
            };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Ảnh không đọc được')); };
            img.src = url;
        });
    }

    function payBox(o) {
        if (o.pay !== 'bank') return '';
        const draft = proofDraft && String(proofDraft.id) === String(o.id) ? proofDraft.url : '';
        const src = draft || o.proof || '';
        const canEdit = !o.cancelled && o.status !== 'Cancelled';
        return `
        <aside class="box paybox">
            <h2>Chuyển khoản</h2>
            <p class="hint" style="margin-top:0">Quét mã QR. Nội dung chuyển khoản ghi mã đơn <b>${esc(o.id)}</b>.</p>
            <div class="qr-slot" data-zoom style="position:relative;width:100%;height:220px;max-height:220px;overflow:hidden">
                <img src="images/payment-qr.png" alt="Mã QR thanh toán" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;object-position:center">
            </div>
            <h2 style="margin-top:16px">Minh chứng thanh toán</h2>
            ${src
                ? `<div class="proof-frame" data-zoom style="position:relative;width:100%;height:220px;max-height:220px;overflow:hidden"><img src="${esc(src)}" alt="Ảnh minh chứng chuyển khoản" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;object-position:center">${canEdit ? `<button type="button" class="proof-x" data-proof-del="${esc(o.id)}" aria-label="Xóa minh chứng">${ic('x')}</button>` : ''}</div>`
                : `<p class="hint">Chưa có ảnh minh chứng.</p>`}
            ${canEdit ? `<label class="btn o proof-up">Tải ảnh minh chứng<input type="file" accept="image/png,image/jpeg,image/webp" data-proof-file="${esc(o.id)}"></label>` : ''}
        </aside>`;
    }

    const DB_STATUS = {
        pending: 'Pending', confirmed: 'Processing', preparing: 'Processing',
        shipping: 'Shipping', delivered: 'Completed',
        cancel_requested: 'CancelRequested',
        cancelled: 'Cancelled', refunded: 'Cancelled'
    };

    function normalizeDbOrder(o) {
        const raw = String(o.status || '').toLowerCase();
        const st = DB_STATUS[raw] || 'Pending';
        const items = Array.isArray(o.items) ? o.items.map(i => ({
            id: i.id || i.product_id || 0,
            name: i.name || i.product_name || '',
            size: i.size || i.size_code || 'M',
            q: Number(i.q != null ? i.q : (i.qty != null ? i.qty : i.quantity)) || 0,
            u: Number(i.u != null ? i.u : (i.price != null ? i.price : i.unit_price)) || 0
        })) : [];
        const created = o.created_at ? new Date(String(o.created_at).replace(' ', 'T')).getTime() : (Number(o.created) || Date.now());
        return {
            id: String(o.order_code || o.id || o.order_id),
            order_id: Number(o.order_id) || 0,
            name: o.customer_name || o.recipient_name || o.name || '',
            phone: o.customer_phone || o.phone || '',
            email: o.customer_email || o.email || '',
            address: o.shipping_address || o.address || '',
            date: (o.delivery_date || o.date || '').toString().slice(0, 10),
            slot: o.delivery_slot || o.slot || '',
            express: !!(Number(o.is_express) || o.express),
            pay: o.payment_method || o.pay || 'cod',
            proof: o.payment_proof || o.proof || '',
            paid: (o.payment_method || o.pay || 'cod') !== 'bank' || Number(o.payment_confirmed) === 1 || o.paid === true,
            msg: o.message_card || o.msg || '',
            note: o.note || '',
            created,
            status: st,
            cancelled: st === 'Cancelled',
            items,
            totals: {
                sub: Number(o.subtotal) || 0,
                disc: Number(o.discount_amount) || 0,
                ship: Number(o.shipping_fee) || 0,
                fast: Number(o.express_fee) || 0,
                total: Number(o.total_amount) || 0
            }
        };
    }

    async function refreshMyOrders() {
        if (!S.user) { myOrders = []; return; }
        const uid = S.user.id || S.user.user_id || 0;
        const email = S.user.email || '';
        const res = await API.get('api_orders.php?action=by_user&user_id=' + encodeURIComponent(uid) + '&email=' + encodeURIComponent(email));
        myOrders = (res.data || []).map(normalizeDbOrder);
    }

    function findOrder(id) {
        const pools = [];
        if (Array.isArray(myOrders)) pools.push(myOrders);
        pools.push(orders());
        for (const list of pools) {
            const hit = list.find(x => String(x.id) === String(id) || String(x.order_id) === String(id));
            if (hit) return hit;
        }
        return null;
    }

    const catMap = () => {
        const m = {};
        getCategories().forEach(c => { m[c.id] = c.name; });
        return m;
    };

    const productTags = p => {
        const t = Array.isArray(p.tags) ? p.tags.slice() : (p.tags ? String(p.tags).split(',') : []);
        [p.category_slug, p.category].forEach(x => {
            if (x && !t.includes(String(x))) t.push(String(x));
        });
        return t.map(s => String(s).trim()).filter(Boolean);
    };

    const byId = id => getProducts().find(p => p.id == id);
    const pct = p => (p.old && p.old > p.price) ? Math.round((1 - p.price / p.old) * 100) : 0;
    const stars = r => `<span class="stars" style="--p:${(r || 5) / 5 * 100}%" aria-hidden="true">★★★★★</span>`;

    // Hiển thị ảnh sản phẩm (hỗ trợ cả SVG mặc định lẫn image_url do Admin nhập)
    function prodVisual(p, opts = {}) {
        const img = p.image_url || p.image || '';
        if (img) {
            return `<img src="${esc(img)}" alt="${esc(p.name || p.alt || '')}" style="width:100%;height:100%;object-fit:cover;display:block" loading="lazy">`;
        }
        const sp = p.sp || {
            paper: 'pink',
            ribbon: '#e07b95',
            bg: ['#f6e6e6', '#ead3d3'],
            alt: p.name,
            fl: [{ t: 'rose', p: 'pink', n: 9, r: 17 }, { t: 'baby', n: 4, r: 12 }]
        };
        return bouquet(sp, p.id || 1, opts);
    }

    /* ---------- trạng thái phiên ---------- */
    const S = {
        cart: LS.get('bl_cart', {}),
        favs: LS.get('bl_favs', []),
        coupon: LS.get('bl_coupon', ''),
        user: LS.get('bl_session', null)
    };

    if (S.user && !S.user.role) S.user.role = 'customer';

    const save = () => {
        LS.set('bl_cart', S.cart);
        LS.set('bl_favs', S.favs);
        LS.set('bl_coupon', S.coupon);
        LS.set('bl_session', S.user);
    };

    /* ---------- giá và giỏ hàng ---------- */
    const unit = (p, s) => Math.round(p.price * SIZES[s].m / 10000) * 10000;
    const unitOld = (p, s) => Math.round((p.old || p.price) * SIZES[s].m / 10000) * 10000;

    const cartLines = () =>
        Object.entries(S.cart)
            .filter(([k]) => byId(k.split('|')[0]))
            .map(([k, q]) => {
                const [id, s] = k.split('|'), p = byId(id);
                return { k, p, s, q, u: unit(p, s) };
            });

    function totals(express) {
        const L = cartLines(),
            sub = L.reduce((a, l) => a + l.u * l.q, 0),
            count = L.reduce((a, l) => a + l.q, 0);
        const disc = S.coupon === 'BLOOM10' ? Math.round(sub * 0.1) : 0;
        const after = sub - disc;
        const free = after >= 500000 || S.coupon === 'FREESHIP';
        const ship = !sub ? 0 : free ? 0 : 30000;
        const fast = express && sub ? 20000 : 0;
        return {
            sub, disc, after, ship, fast,
            total: after + ship + fast,
            count,
            left: Math.max(0, 500000 - after)
        };
    }

    let toastT;
    function toast(m) {
        const t = $('#toast');
        t.textContent = m;
        t.classList.add('on');
        clearTimeout(toastT);
        toastT = setTimeout(() => t.classList.remove('on'), 2600);
    }

    function bump(el) {
        if (!el) return;
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
    }

    function counts() {
        $('#cartN').textContent = totals().count;
        $('#favN').textContent = S.favs.length;
        const role = S.user ? (S.user.role || 'customer') : 'guest';
        const accHref = role === 'clerk' ? '#/clerk/dashboard' : role === 'admin' ? '#/admin/dashboard' : '#/tai-khoan';
        const accIcon = $('#btnAcc').querySelector('use');
        if (S.user) {
            $('#btnAcc').setAttribute('href', '#');
            if (accIcon) accIcon.setAttribute('href', '#i-out');
            $('#accTxt').textContent = 'Đăng xuất';
        } else {
            $('#btnAcc').setAttribute('href', accHref);
            if (accIcon) accIcon.setAttribute('href', '#i-user');
            $('#accTxt').innerHTML = 'Đăng nhập<br>Đăng ký';
        }
    }

    function addToCart(id, size, qty) {
        const p = byId(id);
        if (!p) return;
        const stock = Number(p.stock ?? 0);
        if (stock <= 0) {
            toast('Sản phẩm này hiện đã hết hàng');
            return;
        }
        const k = id + '|' + size;
        const nextQ = (S.cart[k] || 0) + qty;
        if (nextQ > stock) {
            toast(`Chỉ còn ${stock} sản phẩm trong kho`);
            S.cart[k] = stock;
        } else {
            S.cart[k] = Math.min(20, nextQ);
            toast('Đã thêm “' + p.name + '” vào giỏ hàng');
        }
        save();
        renderDrawer();
        bump($('#cartN'));
    }

    function changeQty(k, d) {
        const [id] = k.split('|');
        const p = byId(id);
        const maxStock = p ? Number(p.stock ?? 20) : 20;
        S.cart[k] = (S.cart[k] || 0) + d;
        if (S.cart[k] <= 0) delete S.cart[k];
        else if (S.cart[k] > maxStock) {
            S.cart[k] = maxStock;
            toast(`Kho chỉ còn ${maxStock} sản phẩm`);
        }
        save();
        renderDrawer();
    }

    /* ---------- cập nhật thanh điều hướng theo Role ---------- */
    const CUSTOMER_NAV_HTML = $('#mainNav').innerHTML;

    function syncRoleChrome() {
        const role = S.user ? (S.user.role || 'customer') : 'customer';
        const navEl = $('#mainNav');
        const logoEl = $('.logo');

        if (role === 'clerk') {
            document.body.classList.add('role-staff');
            logoEl.setAttribute('href', '#/clerk/dashboard');
            navEl.innerHTML = `
                <div class="wrap">
                    <ul>
                        <li><a class="n home" href="#/clerk/dashboard" data-nav="clerk-dashboard">${ic('home')}Tổng quan</a></li>
                        <li><a class="n" href="#/clerk/orders" data-nav="clerk-orders">Quản lý đơn hàng</a></li>
                        <li><a class="n" href="#/clerk/products" data-nav="clerk-products">Kho &amp; Sản phẩm</a></li>
                        
                    </ul>
                </div>`;
        } else if (role === 'admin') {
            document.body.classList.add('role-staff');
            logoEl.setAttribute('href', '#/admin/dashboard');
            navEl.innerHTML = `
                <div class="wrap">
                    <ul>
                        <li><a class="n home" href="#/admin/dashboard" data-nav="admin-dashboard">${ic('home')}Tổng quan</a></li>
                        <li><a class="n" href="#/admin/products" data-nav="admin-products">Sản phẩm</a></li>
                        <li><a class="n" href="#/admin/categories" data-nav="admin-categories">Danh mục</a></li>
                        <li><a class="n" href="#/admin/users" data-nav="admin-users">Người dùng</a></li>
                        <li><a class="n" href="#/admin/orders" data-nav="admin-orders">Đơn hàng</a></li>
                        
                    </ul>
                </div>`;
        } else {
            document.body.classList.remove('role-staff');
            logoEl.setAttribute('href', '#/');
            navEl.innerHTML = CUSTOMER_NAV_HTML;
        }
    }

    /* ---------- giỏ hàng nhanh (ngăn kéo) ---------- */
    function renderDrawer() {
        const L = cartLines(), T = totals();
        counts();

        if (!L.length) {
            $('#lines').innerHTML = `
                <div class="empty">
                    Giỏ hàng đang trống.<br>
                    <a class="cta" href="#/san-pham" data-close>Chọn hoa ngay</a>
                </div>`;
            $('#df').innerHTML = S.coupon
                ? `<div class="coupon"><span>Mã <b>${S.coupon}</b> đã sẵn sàng</span></div>`
                : '';
            return;
        }

        $('#lines').innerHTML = L.map(l => `
            <div class="ln">
                <div class="th">${prodVisual(l.p)}</div>
                <div>
                    <h4>${esc(l.p.name)}</h4>
                    <small class="hint">Cỡ ${SIZES[l.s].n}</small><br>
                    <b>${money(l.u)}</b>
                    <div class="row">
                        <div class="qty">
                            <button data-dec="${l.k}" aria-label="Giảm số lượng">${ic('minus')}</button>
                            <span>${l.q}</span>
                            <button data-inc="${l.k}" aria-label="Tăng số lượng">${ic('plus')}</button>
                        </div>
                        <button class="rm" data-rm="${l.k}">Xóa</button>
                    </div>
                </div>
            </div>`).join('');

        $('#df').innerHTML = `
            <div class="ship">
                ${T.left && S.coupon !== 'FREESHIP'
                    ? `Mua thêm ${money(T.left)} để được miễn phí giao hàng`
                    : 'Bạn được miễn phí giao hàng'}
                <div class="bar"><i style="width:${Math.min(100, T.after / 5000)}%"></i></div>
            </div>
            <div class="sum"><span>Tạm tính</span><span>${money(T.sub)}</span></div>
            ${T.disc ? `<div class="sum"><span>Giảm 10%</span><span>-${money(T.disc)}</span></div>` : ''}
            <button class="pay" data-checkout>Thanh toán</button>`;
    }

    function openDrawer() {
        closeAuth();
        $('#ov').classList.add('on');
        $('#drawer').classList.add('on');
        $('#drawer').setAttribute('aria-hidden', 'false');
    }

    function closeAll() {
        $('#drawer').classList.remove('on');
        $('#drawer').setAttribute('aria-hidden', 'true');
        closeAuth();
        $('#ov').classList.remove('on');
    }

    let authPending = null;

    function setAuthTab(kind) {
        const isLogin = kind !== 'register';
        $$('#authModal [data-auth-tab]').forEach(b => {
            const on = (b.dataset.authTab === 'login') === isLogin;
            b.classList.toggle('on', on);
            if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', on);
        });
        $$('#authModal [data-auth-pane]').forEach(p => {
            p.classList.toggle('on', p.dataset.authPane === (isLogin ? 'login' : 'register'));
        });
    }

    function openAuth(kind = 'login', pending = null) {
        authPending = pending;
        setAuthTab(kind);
        $('#drawer').classList.remove('on');
        $('#drawer').setAttribute('aria-hidden', 'true');
        $('#ov').classList.add('on');
        $('#authModal').classList.add('on');
        $('#authModal').setAttribute('aria-hidden', 'false');
        const first = $('#authModal .auth-pane.on input');
        if (first) setTimeout(() => first.focus(), 50);
    }

    function closeAuth() {
        $('#authModal').classList.remove('on');
        $('#authModal').setAttribute('aria-hidden', 'true');
        authPending = null;
    }

    function requireUser(pending) {
        if (S.user) return true;
        openAuth('login', pending);
        toast('Vui lòng đăng nhập để tiếp tục');
        return false;
    }

    /* ---------- thành phần dùng chung ---------- */
    const favBtn = id => `
        <button class="fav${S.favs.includes(id) ? ' on' : ''}" data-fav="${id}" aria-pressed="${S.favs.includes(id)}" aria-label="Yêu thích">
            ${ic('heart')}
        </button>`;

    const card = p => {
        const out = Number(p.stock ?? 0) <= 0;
        return `
        <article class="card">
            <div class="pic">
                <a href="#/hoa/${p.id}" aria-label="${esc(p.name)}">${prodVisual(p)}</a>
                ${favBtn(p.id)}
            </div>
            <div class="info">
                <h3><a href="#/hoa/${p.id}">${esc(p.name)}</a></h3>
                <div class="pr">
                    <b>${money(p.price)}</b>
                    ${p.old > p.price ? `<s>${money(p.old)}</s><span class="off">-${pct(p)}%</span>` : ''}
                </div>
                <div class="rt">${stars(p.rate)}(${(p.rate || 5).toFixed(1)}) · Còn ${Number(p.stock ?? 0)}</div>
                <button class="btn-add" data-add="${p.id}" ${out ? 'disabled style="opacity:.5;cursor:not-allowed"' : ''}>
                    ${ic('cart')}${out ? 'Hết hàng' : 'Thêm vào giỏ'}
                </button>
            </div>
        </article>`;
    };

    const crumb = a => `
        <nav class="crumb" aria-label="Điều hướng">
            ${a.map((x, i) => i < a.length - 1 ? `<a href="${x[1]}">${x[0]}</a>${ic('right')}` : `<span aria-current="page">${x[0]}</span>`).join('')}
        </nav>`;

    const page = h => `<div class="wrap sec">${h}</div>`;
    const empty = (msg, btn) => `<div class="empty big2">${msg}<br>${btn || '<a class="cta" href="#/san-pham">Xem tất cả hoa</a>'}</div>`;

    const fld = (id, label, o = {}) => `
        <div class="fld ${o.full ? 'full' : ''}" data-f="${id}">
            <label for="${id}">${label}${o.req ? ' *' : ''}</label>
            ${o.tag === 'textarea'
                ? `<textarea id="${id}" name="${id}" ${o.attr || ''}>${esc(o.val || '')}</textarea>`
                : `<input id="${id}" name="${id}" type="${o.type || 'text'}" value="${esc(o.val || '')}" ${o.attr || ''}>`}
            <span class="err" aria-live="polite"></span>
        </div>`;

    function setErr(form, id, m) {
        const w = $(`[data-f="${id}"]`, form);
        if (!w) return;
        w.classList.toggle('bad', !!m);
        $('.err', w).textContent = m || '';
    }

    function validate(form, rules) {
        let first = null;
        for (const id in rules) {
            const m = rules[id](form.elements[id].value.trim());
            setErr(form, id, m);
            if (m && !first) first = id;
        }
        if (first) form.elements[first].focus();
        return !first;
    }

    const rPhone = v => /^(0|\+84)\d{9}$/.test(v.replace(/[\s.-]/g, '')) ? '' : 'Số điện thoại gồm 10 số, bắt đầu bằng 0';
    const rMail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Email chưa đúng định dạng';
    const rLen = (n, m) => v => v.length >= n ? '' : m;

    /* ---------- trang chủ Customer ---------- */
    function stripArt() {
        const R = rng(5);
        let s = `<svg viewBox="0 0 210 92" preserveAspectRatio="xMaxYMid meet">
            ${leaf(70, 92, 60, -30, G.d)}${leaf(110, 92, 64, 10, G.b)}${leaf(160, 92, 60, 40, G.d)}`;
        [[40, 60, 17], [78, 40, 19], [120, 56, 20], [160, 36, 17], [190, 62, 15], [100, 22, 13]]
            .forEach(([x, y, r], i) => { s += i % 2 ? daisy(x, y, r, i * 20) : lily(x, y, r + 4, i * 30); });
        return s + baby(60, 22, 12, R) + baby(145, 70, 12, R) + '</svg>';
    }

    function vHome() {
        const prods = getProducts();
        const catsList = getCategories();
        const slides = SLIDES.map((s, i) => `
            <article class="slide${i ? '' : ' on'}" aria-hidden="${i ? 'true' : 'false'}" aria-roledescription="slide" aria-label="${i + 1} trên ${SLIDES.length}">
                <div class="copy">
                    <p class="kicker">${s.k}</p>
                    <h2>${s.a}<em>${s.b}${ic('heart')}</em></h2>
                    <p class="d">${s.d}</p>
                    <a class="cta" href="#/san-pham?tag=${s.tag}" ${i ? 'tabindex="-1"' : ''}>Mua ngay${ic('arrow')}</a>
                </div>
                <div class="art">${bouquet(s.sp, i + 3, { hero: true, tag: i === 0 })}</div>
            </article>`).join('');

        const cats = catsList.map(c => `
            <a class="cat" role="listitem" href="#/san-pham?tag=${esc(c.id)}">
                <span class="c" style="background:${CATBG[c.id] || '#eef2e6'}">${ico(CATBG[c.id] ? c.id : 'sinhnhat')}</span>
                <span>${esc(c.name)}</span>
            </a>`).join('');

        const svc = [
            ['truck', 'Giao hoa nhanh', 'Giao trong 2 - 4 giờ tại Đà Nẵng.'],
            ['shield', 'Hoa tươi mỗi ngày', 'Hoa được cắm trong ngày.'],
            ['gift', 'Thanh toán an toàn', 'Thanh toán khi nhận hoa, chuyển khoản hoặc ví điện tử.'],
            ['phone', 'Hỗ trợ 24/7', 'Gửi lời nhắn ở trang liên hệ bất cứ lúc nào.']
        ].map(r => `<div class="svc-item"><span class="ic">${ic(r[0])}</span><span><b>${r[1]}</b><small>${r[2]}</small></span></div>`).join('');

        return `
        <div class="wrap">
            <section class="hero" aria-roledescription="carousel" aria-label="Hoa nổi bật">
                <svg class="leafart" viewBox="0 0 130 150" aria-hidden="true">
                    <path d="M20 140C20 90 50 45 100 20"/><path d="M42 98C28 90 24 74 30 62c14 4 22 18 12 36z"/>
                    <path d="M60 72C48 62 48 46 58 36c12 8 14 24 2 36z"/><path d="M82 48C74 36 78 22 90 16c8 10 6 24-8 32z"/>
                    <path d="M36 118C50 112 62 96 62 84"/><path d="M52 40l22 14"/>
                </svg>
                <div class="slides">${slides}</div>
                <button class="arrow prev" id="prev" aria-label="Slide trước">${ic('left')}</button>
                <button class="arrow next" id="next" aria-label="Slide sau">${ic('right')}</button>
                <div class="dots" id="dots">${SLIDES.map((_, i) => `<button class="${i ? '' : 'on'}" aria-label="Chuyển đến slide ${i + 1}" data-i="${i}"></button>`).join('')}</div>
            </section>
            <div class="cats" role="list" aria-label="Danh mục hoa">${cats}</div>
            <div class="layout">
                <div>
                    <section class="panel">
                        <div class="ph">${ic('flower')}<h2>Sản phẩm nổi bật</h2><a class="all" href="#/san-pham">Xem tất cả ${ic('arrow')}</a></div>
                        <div class="grid">${prods.slice(0, 4).map(card).join('')}</div>
                    </section>
                    <section class="strip" aria-label="Cam kết của Bloomie">
                        <div class="l">
                            <div class="tag">Hoa không chỉ là món quà, mà còn là cảm xúc…</div>
                            <ul>
                                <li>${ic('leaf')}Hoa tươi<br>chất lượng</li>
                                <li>${ic('heart')}Thiết kế<br>độc đáo</li>
                                <li>${ic('truck')}Giao hàng<br>đúng hẹn</li>
                                <li>${ic('shield')}Hỗ trợ<br>nhiệt tình</li>
                            </ul>
                        </div>
                        <div class="r" aria-hidden="true">${stripArt()}</div>
                    </section>
                </div>
                <aside class="aside">
                    <div class="panel svc">${svc}</div>
                    <div class="promo">
                        <h3>${ic('gift')}Ưu đãi đặc biệt</h3>
                        <p>Giảm ngay 10% cho đơn hàng đầu tiên</p>
                        <button class="cta" data-coupon="BLOOM10">Nhận ngay${ic('arrow')}</button>
                        <div class="art2" aria-hidden="true">${ico('tulip')}</div>
                    </div>
                </aside>
            </div>
        </div>`;
    }

    let heroT, cur = 0;
    function initHero() {
        const sl = $$('.slide');
        if (!sl.length) return;
        cur = 0;
        const go = i => {
            cur = (i + sl.length) % sl.length;
            sl.forEach((el, k) => {
                el.classList.toggle('on', k === cur);
                el.setAttribute('aria-hidden', k !== cur);
                $('.cta', el).tabIndex = k === cur ? 0 : -1;
            });
            $$('#dots button').forEach((b, k) => b.classList.toggle('on', k === cur));
        };
        const auto = () => {
            clearInterval(heroT);
            if (!reduce) heroT = setInterval(() => go(cur + 1), 6000);
        };
        $('#prev').onclick = () => { go(cur - 1); auto(); };
        $('#next').onclick = () => { go(cur + 1); auto(); };
        $('#dots').onclick = e => {
            const b = e.target.closest('button');
            if (b) { go(+b.dataset.i); auto(); }
        };
        const h = $('.hero');
        h.addEventListener('mouseenter', () => clearInterval(heroT));
        h.addEventListener('mouseleave', auto);
        auto();
    }

    /* ---------- danh sách sản phẩm ---------- */
    const PRICES = { '': 'Mọi mức giá', lt300: 'Dưới 300.000đ', m300: '300.000đ - 500.000đ', gt500: 'Trên 500.000đ' };
    const priceOk = (p, r) => !r || (r === 'lt300' && p.price < 300000) || (r === 'm300' && p.price >= 300000 && p.price <= 500000) || (r === 'gt500' && p.price > 500000);
    const SORTS = { '': 'Nổi bật', 'gia-tang': 'Giá tăng dần', 'gia-giam': 'Giá giảm dần', 'giam-gia': 'Giảm giá nhiều', 'danh-gia': 'Đánh giá cao' };

    function vList(q) {
        const prods = getProducts();
        const cats = catMap();
        const tag = cats[q.tag] ? q.tag : '',
            price = q.price || '',
            sort = q.sort || '',
            kw = (q.q || '').trim();

        let l = takeRemote('products', prods, p => p.id).filter(p =>
            (!tag || productTags(p).includes(tag)) &&
            priceOk(p, price) &&
            (!kw || norm(p.name + ' ' + productTags(p).map(t => cats[t] || '').join(' ')).includes(norm(kw)))
        );

        const cmp = {
            'gia-tang': (a, b) => a.price - b.price,
            'gia-giam': (a, b) => b.price - a.price,
            'giam-gia': (a, b) => pct(b) - pct(a),
            'danh-gia': (a, b) => (b.rate || 5) - (a.rate || 5)
        }[sort];
        if (cmp) l.sort(cmp);

        const href = o => {
            const m = { tag, price, sort, q: kw, ...o };
            const u = new URLSearchParams();
            for (const k in m) if (m[k]) u.set(k, m[k]);
            const s = u.toString();
            return '#/san-pham' + (s ? '?' + s : '');
        };

        const title = kw ? 'Kết quả cho “' + esc(kw) + '”' : tag ? cats[tag] : 'Tất cả sản phẩm';

        return page(`
            ${crumb(tag || kw ? [['Trang chủ', '#/'], ['Sản phẩm', '#/san-pham'], [title]] : [['Trang chủ', '#/'], ['Sản phẩm']])}
            <h1 class="page-t">${title}</h1>
            <div class="shop">
                <aside class="filters" aria-label="Bộ lọc">
                    <div class="grp">
                        <h3>Danh mục</h3>
                        <a href="${href({ tag: '' })}" class="${tag ? '' : 'on'}">Tất cả<small>${prods.length}</small></a>
                        ${Object.keys(cats).map(k => `
                            <a href="${href({ tag: k })}" class="${tag === k ? 'on' : ''}">
                                ${esc(cats[k])}<small>${prods.filter(p => productTags(p).includes(k)).length}</small>
                            </a>`).join('')}
                    </div>
                    <div class="grp">
                        <h3>Mức giá</h3>
                        ${Object.keys(PRICES).map(k => `<a href="${href({ price: k })}" class="${price === k ? 'on' : ''}">${PRICES[k]}</a>`).join('')}
                    </div>
                </aside>
                <div>
                    <div class="toolbar">
                        <span class="cnt">${l.length} sản phẩm</span>
                        <label>Sắp xếp
                            <select id="sortSel">${Object.keys(SORTS).map(k => `<option value="${k}" ${sort === k ? 'selected' : ''}>${SORTS[k]}</option>`).join('')}</select>
                        </label>
                    </div>
                    ${l.length ? `<div class="grid">${l.map(card).join('')}</div>` : empty('Không tìm thấy hoa phù hợp với bộ lọc.')}
                </div>
            </div>`);
    }

    /* ---------- chi tiết sản phẩm ---------- */
    let D = { id: 0, size: 'M', qty: 1 };

    function vDetail(id) {
        const p = byId(id);
        if (!p) return vNotFound();
        const cats = catMap();
        D = { id: p.id, size: 'M', qty: 1 };
        const rel = getProducts().filter(x => x.id !== p.id && (x.tags || []).some(t => (p.tags || []).includes(t))).slice(0, 4);
        const out = Number(p.stock ?? 0) <= 0;

        return page(`
            ${crumb([['Trang chủ', '#/'], ['Sản phẩm', '#/san-pham'], [p.name]])}
            <div class="detail">
                <div class="big">${prodVisual(p)}${favBtn(p.id)}</div>
                <div class="dinfo">
                    <h1>${esc(p.name)}</h1>
                    <div class="rt" id="rateBox">${S.user ? `<span class="rate-pick" role="group" aria-label="Đánh giá">${[5,4,3,2,1].map(n => `<button type="button" data-rate="${n}" class="${n <= Math.round(p.rate || 5) ? 'on' : ''}" aria-label="${n} sao">★</button>`).join('')}</span>` : stars(p.rate)}<span id="rateTxt">${(p.rate || 5).toFixed(1)} / 5${p.rate_count ? ` · ${p.rate_count} đánh giá` : ''} · Tồn kho: <b>${Number(p.stock ?? 0)}</b></span></div>
                    <div class="pr" style="margin-top:10px">
                        <b id="dpr">${money(p.price)}</b>
                        ${p.old > p.price ? `<s id="dold">${money(p.old)}</s><span class="off">-${pct(p)}%</span>` : '<s id="dold"></s>'}
                    </div>
                    <p class="desc">${esc(p.desc || DESC[p.id] || '')}</p>
                    <div>${(p.tags || []).map(t => `<a class="chip" href="#/san-pham?tag=${t}" style="margin:0 6px 6px 0;padding:3px 12px">${esc(cats[t] || t)}</a>`).join('')}</div>
                    <h4>Chọn kích cỡ</h4>
                    <div class="opt" id="sizes">
                        ${Object.keys(SIZES).map(k => `<button type="button" data-size="${k}" aria-pressed="${k === 'M'}">${SIZES[k].n}<small>${SIZES[k].note}</small></button>`).join('')}
                    </div>
                    <h4>Số lượng</h4>
                    <div class="qty lg">
                        <button data-dq="-1" aria-label="Giảm">${ic('minus')}</button>
                        <span id="dq">1</span>
                        <button data-dq="1" aria-label="Tăng">${ic('plus')}</button>
                    </div>
                    <div class="buy">
                        <button class="btn" data-addd ${out ? 'disabled style="opacity:.5"' : ''}>${ic('cart')}${out ? 'Hết hàng' : 'Thêm vào giỏ'}</button>
                        <button class="btn o" data-buy ${out ? 'disabled style="opacity:.5"' : ''}>Mua ngay</button>
                    </div>
                    <div class="facts">
                        <details open><summary>Giao hàng</summary><p>Giao trong 2 - 4 giờ tại Đà Nẵng, hoặc hẹn khung giờ bạn muốn. Miễn phí giao hàng cho đơn từ 500.000đ.</p></details>
                        <details><summary>Cách bảo quản</summary><ul>${CARE.map(c => `<li>${c}</li>`).join('')}</ul></details>
                    </div>
                </div>
            </div>
            ${rel.length ? `<section class="panel"><div class="ph">${ic('flower')}<h2>Có thể bạn cũng thích</h2></div><div class="grid">${rel.map(card).join('')}</div></section>` : ''}`);
    }

    function updateDetail() {
        const p = byId(D.id);
        if (!p) return;
        $('#dpr').textContent = money(unit(p, D.size));
        $('#dold').textContent = p.old > p.price ? money(unitOld(p, D.size)) : '';
        $('#dq').textContent = D.qty;
        $$('[data-size]').forEach(b => b.setAttribute('aria-pressed', b.dataset.size === D.size));
    }

    /* ---------- thanh toán ---------- */
    function sumHTML(express) {
        const L = cartLines(), T = totals(express);
        return L.map(l => `
            <div class="sl">
                <div class="th">${prodVisual(l.p)}</div>
                <div>
                    <h4>${esc(l.p.name)}</h4>
                    <small>Cỡ ${SIZES[l.s].n}</small>
                    <div class="qty">
                        <button type="button" data-cdec="${l.k}" aria-label="Giảm">${ic('minus')}</button>
                        <span>${l.q}</span>
                        <button type="button" data-cinc="${l.k}" aria-label="Tăng">${ic('plus')}</button>
                    </div>
                </div>
                <div style="text-align:right">
                    <b style="color:var(--price)">${money(l.u * l.q)}</b><br>
                    <button type="button" class="rm" data-crm="${l.k}">Xóa</button>
                </div>
            </div>`).join('')
            + (S.coupon
                ? `<div class="coupon" style="margin-top:12px"><span>Mã <b>${S.coupon}</b>: ${COUPONS[S.coupon]}</span><button type="button" class="rm" data-coff>Bỏ mã</button></div>`
                : `<div class="cp"><input id="cin" placeholder="Mã giảm giá (thử BLOOM10)" aria-label="Mã giảm giá"><button type="button" class="btn o" data-capply>Áp dụng</button></div>`)
            + `<div class="sum"><span>Tạm tính</span><span>${money(T.sub)}</span></div>
               ${T.disc ? `<div class="sum"><span>Giảm 10%</span><span>-${money(T.disc)}</span></div>` : ''}
               <div class="sum"><span>Phí giao hàng</span><span>${T.ship ? money(T.ship) : 'Miễn phí'}</span></div>
               ${T.fast ? `<div class="sum"><span>Giao nhanh 2 - 4 giờ</span><span>${money(T.fast)}</span></div>` : ''}
               <div class="sum t"><span>Tổng cộng</span><b>${money(T.total)}</b></div>
               <p class="hint">${T.left && S.coupon !== 'FREESHIP' ? `Mua thêm ${money(T.left)} để được miễn phí giao hàng.` : ''}</p>`;
    }

    function vCheckout() {
        if (!cartLines().length) {
            return page(crumb([['Trang chủ', '#/'], ['Thanh toán']]) + empty('Giỏ hàng của bạn đang trống.'));
        }
        const u = S.user || {}, today = new Date().toLocaleDateString('sv-SE');
        return page(`
            ${crumb([['Trang chủ', '#/'], ['Thanh toán']])}
            <h1 class="page-t">Thanh toán</h1>
            <div class="co">
                <form id="coForm" data-form="checkout" novalidate>
                    <div class="box">
                        <h2>Thông tin người nhận</h2>
                        <div class="g2">
                            ${fld('name', 'Họ và tên', { req: 1, val: u.name, attr: 'autocomplete="name"' })}
                            ${fld('phone', 'Số điện thoại', { req: 1, type: 'tel', val: u.phone, attr: 'autocomplete="tel"' })}
                            ${fld('email', 'Email (không bắt buộc)', { type: 'email', val: u.email, full: 1 })}
                            ${fld('address', 'Địa chỉ giao hoa', { req: 1, val: u.address, attr: 'placeholder="Số nhà, đường, phường, quận"', full: 1 })}
                        </div>
                    </div>
                    <div class="box">
                        <h2>Thời gian giao</h2>
                        <div class="g2">
                            ${fld('date', 'Ngày giao', { req: 1, type: 'date', val: today, attr: `min="${today}"` })}
                            <div class="fld" data-f="slot">
                                <label for="slot">Khung giờ</label>
                                <select id="slot" name="slot">${SLOTS.map(s => `<option>${s}</option>`).join('')}</select>
                                <span class="err"></span>
                            </div>
                        </div>
                        <label class="chk"><input type="checkbox" id="express" name="express"><span>Giao nhanh trong 2 - 4 giờ <small class="hint">(+20.000đ)</small></span></label>
                    </div>
                    <div class="box">
                        <h2>Lời nhắn</h2>
                        ${fld('msg', 'Nội dung thiệp kèm hoa', { tag: 'textarea', attr: 'maxlength="160" placeholder="Ví dụ: Chúc mẹ luôn khỏe và vui nhé!"' })}
                        ${fld('note', 'Ghi chú cho người giao', { tag: 'textarea', attr: 'maxlength="200"' })}
                    </div>
                    <div class="box">
                        <h2>Hình thức thanh toán</h2>
                        <div class="pick">
                            <label><input type="radio" name="pay" value="cod" checked><span>Thanh toán khi nhận hoa<small>Trả tiền mặt cho người giao hàng</small></span></label>
                            <label><input type="radio" name="pay" value="bank"><span>Chuyển khoản ngân hàng<small>Thông tin chuyển khoản sẽ gửi sau khi đặt hàng</small></span></label>
                            <label><input type="radio" name="pay" value="wallet"><span>Ví điện tử<small>Bản demo, chưa kết nối cổng thanh toán</small></span></label>
                        </div>
                    </div>
                </form>
                <aside class="box summary">
                    <h2>Đơn hàng của bạn</h2>
                    <div id="sumBox">${sumHTML(false)}</div>
                    <button class="pay" type="submit" form="coForm" style="width:100%">Đặt hàng</button>
                </aside>
            </div>`);
    }

    async function placeOrder(form) {
        const ok = validate(form, {
            name: rLen(2, 'Vui lòng nhập họ tên'),
            phone: rPhone,
            address: rLen(8, 'Vui lòng nhập địa chỉ đầy đủ'),
            date: v => !v ? 'Chọn ngày giao' : v < new Date().toLocaleDateString('sv-SE') ? 'Ngày giao không được ở quá khứ' : ''
        });
        const mail = form.elements.email ? form.elements.email.value.trim() : '';
        if (mail && rMail(mail)) {
            setErr(form, 'email', rMail(mail));
            form.elements.email.focus();
            return;
        }
        if (!ok) return;

        const L = cartLines();
        if (!L.length) {
            toast('Giỏ hàng trống');
            return;
        }

        const f = form.elements;
        const express = f.express ? f.express.checked : false;

        // Gửi lên backend – backend tự tính giá, trừ stock, tạo order
        const payload = {
            items: L.map(l => ({
                id: l.p.id,
                size: l.s,
                qty: l.q
            })),
            customer_name: f.name.value.trim(),
            customer_phone: f.phone.value.trim(),
            customer_email: mail || (S.user && S.user.email) || '',
            shipping_address: f.address.value.trim(),
            recipient_name: f.name.value.trim(),
            recipient_phone: f.phone.value.trim(),
            delivery_date: f.date.value || null,
            delivery_slot: f.slot ? f.slot.value : null,
            is_express: express ? 1 : 0,
            message_card: f.msg ? f.msg.value.trim() : '',
            note: f.note ? f.note.value.trim() : '',
            coupon_code: S.coupon || '',
            user_id: S.user ? (S.user.id || null) : null,
            payment_method: f.pay ? f.pay.value : 'cod'
        };

        try {
            const res = await API.post('api_checkout.php?action=place', payload);
            if (res.status === 'success') {
                const T = totals(express);
                const code = res.order.order_code || res.order.order_id;
                const saved = orders();
                saved.unshift({
                    id: String(code),
                    order_id: res.order.order_id,
                    name: payload.customer_name,
                    phone: payload.customer_phone,
                    email: payload.customer_email,
                    address: payload.shipping_address,
                    date: payload.delivery_date,
                    slot: payload.delivery_slot,
                    express: express,
                    pay: payload.payment_method,
                    msg: payload.message_card,
                    note: f.note ? f.note.value.trim() : '',
                    created: Date.now(),
                    status: 'Pending',
                    cancelled: false,
                    items: L.map(l => ({ id: l.p.id, name: l.p.name, size: l.s, q: l.q, u: l.u })),
                    totals: T
                });
                LS.set('bl_orders', saved);

                S.cart = {};
                S.coupon = '';
                save();
                counts();
                renderDrawer();

                if (PRODUCTS_CACHE) {
                    L.forEach(l => {
                        const p = PRODUCTS_CACHE.find(x => x.id == l.p.id);
                        if (p) p.stock = Math.max(0, Number(p.stock || 0) - l.q);
                    });
                }
                
                myOrders = null;
                location.hash = '#/don-hang/' + code;
                toast('Đặt hàng thành công!');
            } else {
                toast(res.message || 'Đặt hàng thất bại');
            }
        } catch (e) {
            console.error(e);
            toast(e.message || 'Không kết nối được server. Vui lòng thử lại.');
        }
    }

    /* ---------- đơn hàng ---------- */
    const STATUS_LABELS = {
        Pending: ['Chờ xử lý', ''],
        Processing: ['Đang cắm hoa', ''],
        Shipping: ['Đang giao', ''],
        Completed: ['Hoàn tất', 'ok2'],
        CancelRequested: ['Chờ xác nhận hủy', 'no'],
        Cancelled: ['Đã hủy', 'no']
    };

    const STATUS_STEP = { Pending: 0, Processing: 1, Shipping: 2, Completed: 3 };
    const STEPS = ['Chờ xử lý', 'Đang cắm hoa', 'Đang giao', 'Hoàn tất'];
    const PAYS = { cod: 'Thanh toán khi nhận hoa', bank: 'Chuyển khoản ngân hàng', wallet: 'Ví điện tử' };
    const payStatusOf = o => (o.paid)
        ? ['Đã xác nhận', 'ok2']
        : ['Chưa xác nhận', 'no'];

    function filterOrders(list, q) {
        list = takeRemote('orders', list || [], o => o.id);
        const keyword = (q.id || '').trim().toLowerCase();
        const sort = q.sort || '';
        const range = q.range || '';
        const days = Number(range) || 0;
        const step = q.step || '';
        const payf = q.payf || '';
        const now = Date.now();
        let filtered = (list || []).filter(o => {
            if (days > 0 && (now - (o.created || 0)) > days * 86400000) return false;
            const st = o.status === 'CancelRequested' ? 'CancelRequested' : (o.cancelled ? 'Cancelled' : (o.status || 'Pending'));
            if (step && st !== step) return false;
            if (payf === 'yes' && !o.paid) return false;
            if (payf === 'no' && o.paid) return false;
            if (!keyword) return true;
            const total = o.totals && o.totals.total != null ? String(o.totals.total) : '';
            const digits = keyword.replace(/[^\d]/g, '');
            const blob = [o.id, o.name, ...(o.items || []).map(i => i.name)].join(' ').toLowerCase();
            if (blob.includes(keyword)) return true;
            return !!(digits && total.includes(digits));
        });
        if (sort === 'price-asc') filtered = filtered.slice().sort((a, b) => (a.totals?.total || 0) - (b.totals?.total || 0));
        else if (sort === 'price-desc') filtered = filtered.slice().sort((a, b) => (b.totals?.total || 0) - (a.totals?.total || 0));
        return filtered;
    }

    function matchKeyword(keyword, parts) {
        if (!keyword) return true;
        const blob = parts.filter(v => v != null && v !== '').join(' ').toLowerCase();
        if (blob.includes(keyword)) return true;
        const digits = keyword.replace(/[^\d]/g, '');
        return !!(digits && parts.some(p => String(p == null ? '' : p).replace(/[^\d]/g, '').includes(digits)));
    }

    function filterProducts(list, q) {
        list = takeRemote('products', list, p => p.id);
        const keyword = (q.q || '').trim().toLowerCase();
        const cat = q.cat || '';
        const stock = q.stock || '';
        const sort = q.sort || '';
        let rows = (list || []).filter(p => {
            const st = Number(p.stock ?? 0);
            if (cat && !(p.tags || []).includes(cat) && p.category_slug !== cat) return false;
            if (stock === 'low' && !(st > 0 && st <= 5)) return false;
            if (stock === 'ok' && st <= 5) return false;
            if (stock === 'out' && st > 0) return false;
            return matchKeyword(keyword, [p.name, p.id, p.price]);
        });
        if (sort === 'price-asc') rows = rows.slice().sort((a, b) => Number(a.price) - Number(b.price));
        else if (sort === 'price-desc') rows = rows.slice().sort((a, b) => Number(b.price) - Number(a.price));
        else if (sort === 'stock-asc') rows = rows.slice().sort((a, b) => Number(a.stock ?? 0) - Number(b.stock ?? 0));
        else if (sort === 'stock-desc') rows = rows.slice().sort((a, b) => Number(b.stock ?? 0) - Number(a.stock ?? 0));
        else if (sort === 'name-asc') rows = rows.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'));
        else if (sort === 'name-desc') rows = rows.slice().sort((a, b) => String(b.name).localeCompare(String(a.name), 'vi'));
        return rows;
    }

    function staffFind(formName, clearHref, q, placeholder, fields) {
        const on = !!(q.q || fields.some(f => q[f.key]));
        return `
            <div class="box">
                <form class="track-find" data-form="${formName}" novalidate>
                    <div class="f">
                        <label for="${formName}-q">Tìm kiếm</label>
                        <input id="${formName}-q" name="q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${placeholder}" value="${esc(q.q || '')}">
                    </div>
                    ${fields.map(f => `
                        <div class="f">
                            <label for="${formName}-${f.key}">${f.label}</label>
                            <select id="${formName}-${f.key}" name="${f.key}">
                                ${f.options.map(([v, n]) => `<option value="${esc(v)}" ${String(q[f.key] || '') === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}
                            </select>
                        </div>`).join('')}
                    <button class="btn" type="submit">Tìm</button>
                    ${on ? `<a class="btn o" href="${clearHref}">Xóa lọc</a>` : ''}
                </form>
            </div>`;
    }

    function productFindFields() {
        const cats = getCategories();
        return [
            { key: 'cat', label: 'Danh mục', options: [['', 'Tất cả'], ...cats.map(c => [c.id, c.name])] },
            { key: 'stock', label: 'Tồn kho', options: [['', 'Tất cả'], ['low', 'Sắp hết (≤ 5)'], ['ok', 'Còn nhiều'], ['out', 'Hết hàng']] },
            { key: 'sort', label: 'Sắp xếp', options: [['', 'Mặc định'], ['name-asc', 'Tên A → Z'], ['name-desc', 'Tên Z → A'], ['price-asc', 'Giá tăng dần'], ['price-desc', 'Giá giảm dần'], ['stock-asc', 'Tồn tăng dần'], ['stock-desc', 'Tồn giảm dần']] }
        ];
    }

    const statusOf = o => {
        if (o.status === 'CancelRequested') return ['Chờ xác nhận hủy', 'no'];
        if (o.cancelled || o.status === 'Cancelled') return ['Đã hủy', 'no'];
        if (o.status && STATUS_LABELS[o.status]) return STATUS_LABELS[o.status];
        return ['Chờ xử lý', ''];
    };

    const dt = ts => new Date(ts).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    const fdate = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : '';

    function vOrder(id) {
        const o = findOrder(id);
        if (!o) {
            if (S.user && myOrders === null) {
                return page(crumb([['Trang chủ', '#/'], ['Đơn hàng']]) + empty('Đang tải đơn hàng...'));
            }
            return page(crumb([['Trang chủ', '#/'], ['Đơn hàng']]) + empty('Không tìm thấy đơn hàng ' + esc(id) + '.', '<a class="cta" href="#/tai-khoan">Tra cứu đơn hàng</a>'));
        }

        const [st, cls] = statusOf(o), T = o.totals, fresh = Date.now() - o.created < 30000;
        const curStep = STATUS_STEP[o.status] ?? 0;

        return page(`
            ${crumb([['Trang chủ', '#/'], ['Tài khoản', '#/tai-khoan'], ['Đơn ' + o.id]])}
            ${fresh && !o.cancelled ? `<div class="done"><div class="tick">${ic('shield')}</div><h1 class="page-t" style="margin-bottom:6px">Đặt hàng thành công</h1><p class="lead" style="margin:0 auto 10px">Bloomie đã nhận đơn <b>${o.id}</b> và sẽ liên hệ xác nhận qua số ${esc(o.phone)}.</p></div>` : `<h1 class="page-t">Đơn hàng ${o.id}</h1>`}
            <div class="co">
                <div>
                    <div class="box">
                        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
                            <h2 style="margin:0">Tiến độ</h2><span class="st ${cls}">${st}</span>
                        </div>
                            ${o.status === 'CancelRequested'
                            ? `<p class="hint">Đơn đang chờ cửa hàng xác nhận hủy.</p>`
                            : (o.cancelled || o.status === 'Cancelled')
                            ? `<p class="hint">Đơn hàng này đã được hủy.</p>`
                            : `<ol class="tl">${STEPS.map((s, i) => `<li class="${i <= curStep ? 'on' : ''}">${s}</li>`).join('')}</ol>`}
                    </div>
                    <div class="box">
                        <h2>Thông tin giao hàng</h2>
                        <dl class="kv">
                            <dt>Người nhận</dt><dd>${esc(o.name)}</dd>
                            <dt>Điện thoại</dt><dd>${esc(o.phone)}</dd>
                            <dt>Địa chỉ</dt><dd>${esc(o.address)}</dd>
                            <dt>Thời gian</dt><dd>${fdate(o.date)}, ${o.express ? 'giao nhanh 2 - 4 giờ' : o.slot}</dd>
                            <dt>Thanh toán</dt><dd>${PAYS[o.pay]}</dd>
                            <dt>Xác nhận TT</dt><dd><span class="st ${payStatusOf(o)[1]}">${payStatusOf(o)[0]}</span></dd>
                            ${o.msg ? `<dt>Lời nhắn</dt><dd>${esc(o.msg)}</dd>` : ''}
                            ${o.note ? `<dt>Ghi chú</dt><dd>${esc(o.note)}</dd>` : ''}
                            <dt>Đặt lúc</dt><dd>${dt(o.created)}</dd>
                        </dl>
                    </div>
                </div>

                <div class="co-side">
                <aside class="box summary">
                    <h2>Sản phẩm</h2>
                    ${o.items.map(i => {
                        const p = byId(i.id);
                        return `<div class="sl"><div class="th">${p ? prodVisual(p) : ''}</div><div><h4>${esc(i.name)}</h4><small>Cỡ ${SIZES[i.size].n} · SL ${i.q}</small></div><b style="color:var(--price)">${money(i.u * i.q)}</b></div>`;
                    }).join('')}
                    <div class="sum" style="margin-top:10px"><span>Tạm tính</span><span>${money(T.sub)}</span></div>
                    ${T.disc ? `<div class="sum"><span>Giảm giá</span><span>-${money(T.disc)}</span></div>` : ''}
                    <div class="sum"><span>Phí giao hàng</span><span>${T.ship + T.fast ? money(T.ship + T.fast) : 'Miễn phí'}</span></div>
                    <div class="sum t"><span>Tổng cộng</span><b>${money(T.total)}</b></div>
                    ${o.status !== 'CancelRequested' && !o.cancelled && o.status !== 'Cancelled' && curStep < 2 ? `<button class="btn o" style="width:100%;margin-top:12px" data-cancel="${o.id}">Hủy đơn hàng</button>` : ''}
                </aside>
                ${payBox(o)}
                </div>
            </div>`);
    }

    /* ---------- tài khoản ---------- */
    function vAccount() {
        if (!S.user) {
            return page(`
                ${crumb([['Trang chủ', '#/']])}
                <h1 class="page-t">Tài khoản</h1>
                <p class="lead">Đăng nhập để quản lý thông tin, theo dõi đơn hàng hoặc truy cập khu vực nhân viên/quản trị.</p>
                <div class="box" style="max-width:420px">
                    <button class="btn" type="button" data-open-auth="login" style="width:100%;margin-bottom:10px">Đăng nhập</button>
                    <button class="btn o" type="button" data-open-auth="register" style="width:100%">Đăng ký tài khoản</button>
                </div>`);
        }

        const u = S.user, role = u.role || 'customer';
        const roleLabel = role === 'admin' ? 'Quản trị viên' : role === 'clerk' ? 'Nhân viên' : 'Khách hàng';
        return page(`
            ${crumb([['Trang chủ', '#/'], ['Tài khoản']])}
                <form class="box acc-form" data-form="profile" novalidate>
                    <h2>Thông tin cá nhân</h2>
                    ${fld('pname', 'Họ và tên', { req: 1, val: u.name })}
                    ${fld('pemail', 'Email đăng nhập', { req: 1, type: 'email', val: u.email })}
                    ${fld('pphone', 'Số điện thoại', { type: 'tel', val: u.phone })}
                    ${fld('paddr', 'Địa chỉ giao hoa', { val: u.address })}
                    <div class="f">
                        <label>Vai trò</label>
                        <input type="text" value="${esc(roleLabel)}" readonly>
                        <span class="hint">Bạn không thể tự thay đổi vai trò tài khoản.</span>
                    </div>
                    <h2 style="margin-top:18px">Đổi mật khẩu</h2>
                    <p class="hint" style="margin-top:0">Để trống nếu không muốn đổi mật khẩu.</p>
                    ${fld('pold', 'Mật khẩu hiện tại', { type: 'password' })}
                    ${fld('pnew', 'Mật khẩu mới (ít nhất 6 ký tự)', { type: 'password' })}
                    ${fld('pnew2', 'Nhập lại mật khẩu mới', { type: 'password' })}
                    <div class="buy" style="margin-top:4px">
                        <button class="btn" type="submit">Lưu thay đổi</button>
                        <button class="btn o" type="button" data-logout>Đăng xuất</button>
                    </div>
                    <button class="btn btn-danger" type="button" data-del-account style="width:100%;margin-top:14px">Xóa tài khoản</button>
                </form>`);
    }

    function vTrackOrders(q = {}) {
        if (!S.user) {
            return page(`
                ${crumb([['Trang chủ', '#/'], ['Theo dõi đơn hàng']])}
                <h1 class="page-t">Theo dõi đơn hàng</h1>
                <p class="lead">Đăng nhập để xem lịch sử và tình trạng đơn hàng của bạn.</p>
                <div class="box" style="max-width:420px">
                    <button class="btn" type="button" data-open-auth="login" style="width:100%">Đăng nhập để xem đơn</button>
                </div>`);
        }

        if (myOrders === null) {
            return page(`
                ${crumb([['Trang chủ', '#/'], ['Theo dõi đơn hàng']])}
                <h1 class="page-t">Theo dõi đơn hàng</h1>
                <p class="lead">Xem đơn đã đặt, lịch sử và tình trạng xử lý.</p>
                <div class="box"><p class="hint" style="margin:0">Đang tải đơn hàng...</p></div>`);
        }

        const mine = myOrders;
        const keyword = (q.id || '').trim().toLowerCase();
        const sort = q.sort || '';
        const range = q.range || '';
        const days = Number(range) || 0;
        const step = q.step || '';
        const payf = q.payf || '';
        const filtered = filterOrders(mine, q);
        const hasFilter = !!(keyword || sort || days || step || payf);

        return page(`
            ${crumb([['Trang chủ', '#/'], ['Theo dõi đơn hàng']])}
            <h1 class="page-t">Theo dõi đơn hàng</h1>
            <p class="lead">Xem đơn đã đặt, lịch sử và tình trạng xử lý.</p>
            <div class="box">
                <form class="track-find" data-form="track-find" novalidate>
                    <div class="f" style="margin:0;flex:1;min-width:200px">
                        <label for="oid">Tìm đơn</label>
                        <input id="oid" name="oid" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Mã đơn, tên hoặc số tiền" value="${esc(q.id || '')}">
                    </div>
                    <div class="f" style="margin:0;min-width:150px">
                        <label for="sortPrice">Giá</label>
                        <select id="sortPrice" name="sort">
                            <option value="" ${sort === '' ? 'selected' : ''}>Mặc định</option>
                            <option value="price-asc" ${sort === 'price-asc' ? 'selected' : ''}>Giá tăng dần</option>
                            <option value="price-desc" ${sort === 'price-desc' ? 'selected' : ''}>Giá giảm dần</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:160px">
                        <label for="dateRange">Thời gian đặt</label>
                        <select id="dateRange" name="range">
                            <option value="" ${days === 0 ? 'selected' : ''}>Tất cả</option>
                            <option value="7" ${range === '7' ? 'selected' : ''}>7 ngày</option>
                            <option value="30" ${range === '30' ? 'selected' : ''}>30 ngày</option>
                            <option value="90" ${range === '90' ? 'selected' : ''}>90 ngày</option>
                        </select>
                    </div>

                    <div class="f" style="margin:0;min-width:150px">
                        <label for="stepSel">Tiến độ</label>
                        <select id="stepSel" name="step">
                            <option value="" ${step === '' ? 'selected' : ''}>Tất cả</option>
                            <option value="Pending" ${step === 'Pending' ? 'selected' : ''}>Chờ xử lý</option>
                            <option value="Processing" ${step === 'Processing' ? 'selected' : ''}>Đang cắm hoa</option>
                            <option value="Shipping" ${step === 'Shipping' ? 'selected' : ''}>Đang giao</option>
                            <option value="Completed" ${step === 'Completed' ? 'selected' : ''}>Hoàn tất</option>
                            <option value="CancelRequested" ${step === 'CancelRequested' ? 'selected' : ''}>Chờ xác nhận hủy</option>
                            <option value="Cancelled" ${step === 'Cancelled' ? 'selected' : ''}>Đã hủy</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:170px">
                        <label for="payfSel">Xác nhận TT</label>
                        <select id="payfSel" name="payf">
                            <option value="" ${payf === '' ? 'selected' : ''}>Tất cả</option>
                            <option value="no" ${payf === 'no' ? 'selected' : ''}>Chưa xác nhận</option>
                            <option value="yes" ${payf === 'yes' ? 'selected' : ''}>Đã xác nhận</option>
                        </select>
                    </div>

                    <div class="find-actions">
                        <button class="btn" type="submit">Tìm đơn</button>
                        ${hasFilter ? `<a class="btn o" href="#/theo-doi-don">Xóa lọc</a>` : ''}
                    </div>
                </form>
            </div>
            <div class="box">
                <h2>Lịch sử đơn hàng (${filtered.length})</h2>
                ${filtered.length
                    ? filtered.map(o => {
                        const [st, cls] = statusOf(o);
                        const [paySt, payCls] = payStatusOf(o);
                        const curStep = STATUS_STEP[o.status] ?? 0;
                        return `
                        <div class="ord-track">
                            <div class="ord-track-h">
                                <div>
                                    <a href="#/don-hang/${o.id}"><b>${o.id}</b></a>
                                    <small>${dt(o.created)} · ${o.items.reduce((a, i) => a + i.q, 0)} sản phẩm · ${money(o.totals.total)}</small>
                                </div>

                                <span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                                    <span class="st ${payCls}">${paySt}</span>
                                    <span class="st ${cls}">${st}</span>
                                </span>
                            </div>
                                ${o.status === 'CancelRequested'
                                ? `<p class="hint" style="margin:8px 0 0">Đơn đang chờ cửa hàng xác nhận hủy.</p>`
                                : (o.cancelled || o.status === 'Cancelled')
                                ? `<p class="hint" style="margin:8px 0 0">Đơn hàng này đã được hủy.</p>`
                                : `<ol class="tl compact">${STEPS.map((s, i) => `<li class="${i <= curStep ? 'on' : ''}">${s}</li>`).join('')}</ol>`}
                            
                        </div>`;
                    }).join('')
                    : `<p class="hint">${keyword ? 'Không tìm thấy đơn hàng khớp từ khóa đã nhập.' : 'Bạn chưa có đơn hàng nào.'}</p>
                        ${keyword ? '' : '<a class="cta" href="#/san-pham">Chọn hoa ngay</a>'}`
                }
            </div>`);
    }

    const ordRow = o => {
        const [st, cls] = statusOf(o);
        return `
        <div class="ord">
            <div>
                <a href="#/don-hang/${o.id}">${o.id}</a>
                <small>${dt(o.created)} · ${o.items.reduce((a, i) => a + i.q, 0)} sản phẩm</small>
            </div>
            <div style="text-align:right">
                <b>${money(o.totals.total)}</b><br>
                <span class="st ${cls}">${st}</span>
            </div>
        </div>`;
    };

    async function doAuth(form, kind) {
        const f = form.elements;

        if (kind === 'register') {
            if (!validate(form, {
                rname: rLen(2, 'Vui lòng nhập họ tên'),
                remail: rMail,
                rpass: rLen(6, 'Mật khẩu ít nhất 6 ký tự')
            })) return;

            const name = f.rname.value.trim();
            const email = f.remail.value.trim().toLowerCase();
            const password = f.rpass.value;

            try {
                const res = await API.post('api_auth.php?action=register', {
                    name, email, password, phone: ''
                });
                if (res.status === 'success') {
                    toast('Tạo tài khoản thành công! Đang đăng nhập...');
                    // Tự đăng nhập sau khi đăng ký
                    const loginRes = await API.post('api_auth.php?action=login', { email, password });
                    if (loginRes.status === 'success') {
                        S.user = loginRes.user;
                        // Chuẩn hóa field name cho UI cũ
                        if (!S.user.name && S.user.full_name) S.user.name = S.user.full_name;
                        save();
                        counts();
                        syncRoleChrome();
                        const pending = authPending;
                        closeAuth();
                        $('#ov').classList.remove('on');
                        if (pending && typeof pending === 'function') { pending(); return; }
                        route();
                    }
                } else {
                    setErr(form, 'remail', res.message || 'Đăng ký thất bại');
                }
            } catch (e) {
                toast('Không kết nối được server');
            }
            return;
        }

        // Login
        if (!validate(form, { lemail: rMail, lpass: rLen(1, 'Nhập mật khẩu') })) return;
        const email = f.lemail.value.trim().toLowerCase();
        const password = f.lpass.value;

        try {
            const res = await API.post('api_auth.php?action=login', { email, password });
            if (res.status === 'success') {
                S.user = res.user;
                if (!S.user.name && S.user.full_name) S.user.name = S.user.full_name;
                if (!S.user.role) S.user.role = 'customer';
                toast('Đăng nhập thành công');
                save();
                refreshFavs().catch(() => {});
                counts();
                syncRoleChrome();
                const pending = authPending;
                closeAuth();
                $('#ov').classList.remove('on');

                if (pending && typeof pending === 'function') {
                    pending();
                    return;
                }
                if (S.user.role === 'clerk') location.hash = '#/clerk/dashboard';
                else if (S.user.role === 'admin') location.hash = '#/admin/dashboard';
                else route();
            } else {
                setErr(form, 'lpass', res.message || 'Email hoặc mật khẩu chưa đúng');
            }
        } catch (e) {
            console.error(e);
            toast('Không kết nối được server');
        }
    }

    /* ---------- các trang phụ Customer ---------- */
    function vFav() {
        const l = S.favs.map(byId).filter(Boolean);
        return page(`${crumb([['Trang chủ', '#/'], ['Yêu thích']])}<h1 class="page-t">Sản phẩm yêu thích</h1>${l.length ? `<div class="grid fav4">${l.map(card).join('')}</div>` : empty('Bạn chưa chọn sản phẩm nào.')}`);
    }

    function vContact() {
        return page(`
            ${crumb([['Trang chủ', '#/'], ['Liên hệ']])}
            <h1 class="page-t">Liên hệ Bloomie</h1>
            <div class="contact-layout">
                <div class="box contact-info">
                    <h2>Thông tin liên lạc</h2>
                    <ul class="contact-list">
                        <li>
                            <span class="ic">${ic('phone')}</span>
                            <span><b>Hotline</b><a href="tel:0905123456">0905 123 456</a><small>Hỗ trợ 24/7</small></span>
                        </li>
                        <li>
                            <span class="ic">${ic('pin')}</span>
                            <span><b>Địa chỉ</b><span>123 Nguyễn Văn Linh, Đà Nẵng</span></span>
                        </li>
                        <li>
                            <span class="ic">${ic('heart')}</span>
                            <span><b>Facebook</b><a href="https://facebook.com/bloomie.vn" target="_blank" rel="noopener">facebook.com/bloomie.vn</a></span>
                        </li>
                        <li>
                            <span class="ic">${ic('phone')}</span>
                            <span><b>Zalo</b><a href="https://zalo.me/0905123456" target="_blank" rel="noopener">0905 123 456</a></span>
                        </li>
                    </ul>
                </div>
                <form class="box" data-form="contact" novalidate>
                    <h2>Gửi lời nhắn</h2>
                    ${fld('cname', 'Họ và tên', { req: 1, val: S.user && S.user.name })}
                    ${fld('cmail', 'Email', { req: 1, type: 'email', val: S.user && S.user.email })}
                    ${fld('cmsg', 'Nội dung', { req: 1, tag: 'textarea', attr: 'rows="4"' })}
                    <button class="btn" type="submit">Gửi lời nhắn</button>
                </form>
            </div>`);
    }

    function vService() {
        const r = [
            ['truck', 'Giao hoa nhanh', 'Giao trong 2 - 4 giờ tại Đà Nẵng.'],
            ['shield', 'Hoa tươi mỗi ngày', 'Hoa được cắm trong ngày.'],
            ['gift', 'Thanh toán an toàn', 'Thanh toán khi nhận hoa, chuyển khoản hoặc ví điện tử.'],
            ['phone', 'Hỗ trợ 24/7', 'Gửi lời nhắn ở trang liên hệ bất cứ lúc nào.']
        ];
        return page(`${crumb([['Trang chủ', '#/'], ['Dịch vụ']])}<h1 class="page-t">Dịch vụ của Bloomie</h1><div class="svc-page">${r.map(x => `<div class="box"><div class="ic">${ic(x[0])}</div><h2>${x[1]}</h2><p>${x[2]}</p></div>`).join('')}</div>`);
    }

    function vNotFound() {
        return page(crumb([['Trang chủ', '#/'], ['Không tìm thấy']]) + empty('Trang bạn tìm không tồn tại.', '<a class="cta" href="#/">Về trang chủ</a>'));
    }

    /* ==========================================================================
       GIAO DIỆN 2: CLERK (NHÂN VIÊN VẬN HÀNH)
       ========================================================================== */
    function vClerkDashboard() {
        const allOrders = staffOrders || [];
        const todayStr = new Date().toLocaleDateString('sv-SE');
        const pending = allOrders.filter(o => !o.cancelled && (o.status === 'Pending' || o.status === 'Processing'));
        const todayOrders = allOrders.filter(o => new Date(o.created).toLocaleDateString('sv-SE') === todayStr);
        const lowStock = getProducts().filter(p => Number(p.stock ?? 0) <= 5);

        return page(`
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin:16px 0">
                <div>
                    <span class="role-pill">Nhân viên (Clerk)</span>
                    <h1 class="page-t" style="margin:6px 0 0">Bảng điều khiển vận hành</h1>
                </div>
                <div style="display:flex;gap:10px">
                    <a class="btn" href="#/clerk/orders">Xử lý đơn hàng</a>
                    <a class="btn o" href="#/clerk/products">Kiểm tra kho</a>
                </div>
            </div>

            <div class="kpi-grid">
                <div class="kpi-card warn"><span>Đơn chờ xử lý</span><b>${pending.length}</b></div>
                <div class="kpi-card"><span>Đơn hàng hôm nay</span><b>${todayOrders.length}</b></div>
                <div class="kpi-card warn"><span>Sản phẩm sắp hết hàng (≤ 5)</span><b>${lowStock.length}</b></div>
                <div class="kpi-card"><span>Tổng đơn hệ thống</span><b>${allOrders.length}</b></div>
            </div>

            <div class="box">
                <h2>Cảnh báo sản phẩm sắp hết hàng</h2>
                ${lowStock.length ? `
                <div class="tbl-wrap">
                    <table class="tbl">
                        <tr><th>Mã SP</th><th>Tên hoa</th><th>Tồn kho</th><th>Thao tác</th></tr>
                        ${lowStock.map(p => `
                            <tr>
                                <td>#${p.id}</td>
                                <td><b>${esc(p.name)}</b></td>
                                <td><span class="st no" style="color:var(--price)">Còn ${Number(p.stock ?? 0)}</span></td>
                                <td><a class="btn btn-sm" href="#/clerk/products">Nhập thêm kho</a></td>
                            </tr>`).join('')}
                    </table>
                </div>` : '<p class="hint">Tất cả sản phẩm đều còn đủ số lượng tồn kho.</p>'}
            </div>`);
    }

    function vClerkOrders(q = {}) {
        const keyword = (q.id || '').trim().toLowerCase();
        const sort = q.sort || '';
        const range = q.range || '';
        const days = Number(range) || 0;
        const step = q.step || '';
        const payf = q.payf || '';
        const list = filterOrders(staffOrders || [], q);
        const hasFilter = !!(keyword || sort || days || step || payf);

        return page(`
            <div style="margin:16px 0">
                <span class="role-pill">Nhân viên</span>
                <h1 class="page-t" style="margin:6px 0 0">Quản lý &amp; tiếp nhận đơn hàng</h1>
            </div>
            <div class="box">
                <form class="track-find" data-form="clerk-find" novalidate>
                    <div class="f" style="margin:0;flex:1;min-width:200px">
                        <label for="oid">Tìm đơn</label>
                        <input id="oid" name="oid" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Mã đơn, tên hoặc số tiền" value="${esc(q.id || '')}">
                    </div>
                    <div class="f" style="margin:0;min-width:150px">
                        <label for="sortPrice">Giá</label>
                        <select id="sortPrice" name="sort">
                            <option value="" ${sort === '' ? 'selected' : ''}>Mặc định</option>
                            <option value="price-asc" ${sort === 'price-asc' ? 'selected' : ''}>Giá tăng dần</option>
                            <option value="price-desc" ${sort === 'price-desc' ? 'selected' : ''}>Giá giảm dần</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:160px">
                        <label for="dateRange">Thời gian đặt</label>
                        <select id="dateRange" name="range">
                            <option value="" ${days === 0 ? 'selected' : ''}>Tất cả</option>
                            <option value="7" ${range === '7' ? 'selected' : ''}>7 ngày</option>
                            <option value="30" ${range === '30' ? 'selected' : ''}>30 ngày</option>
                            <option value="90" ${range === '90' ? 'selected' : ''}>90 ngày</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:150px">
                        <label for="stepSel">Tiến độ</label>
                        <select id="stepSel" name="step">
                            <option value="" ${step === '' ? 'selected' : ''}>Tất cả</option>
                            <option value="Pending" ${step === 'Pending' ? 'selected' : ''}>Chờ xử lý</option>
                            <option value="Processing" ${step === 'Processing' ? 'selected' : ''}>Đang cắm hoa</option>
                            <option value="Shipping" ${step === 'Shipping' ? 'selected' : ''}>Đang giao</option>
                            <option value="Completed" ${step === 'Completed' ? 'selected' : ''}>Hoàn tất</option>
                            <option value="CancelRequested" ${step === 'CancelRequested' ? 'selected' : ''}>Chờ xác nhận hủy</option>
                            <option value="Cancelled" ${step === 'Cancelled' ? 'selected' : ''}>Đã hủy</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:170px">
                        <label for="payfSel">Xác nhận TT</label>
                        <select id="payfSel" name="payf">
                            <option value="" ${payf === '' ? 'selected' : ''}>Tất cả</option>
                            <option value="no" ${payf === 'no' ? 'selected' : ''}>Chưa xác nhận</option>
                            <option value="yes" ${payf === 'yes' ? 'selected' : ''}>Đã xác nhận</option>
                        </select>
                    </div>
                    <button class="btn" type="submit">Tìm đơn</button>
                    ${hasFilter ? `<a class="btn o" href="#/clerk/orders">Xóa lọc</a>` : ''}
                </form>
            </div>

            <div class="tbl-wrap">
                <table class="tbl">
                    <tr>
                        <th>Mã đơn</th>
                        <th>Khách nhận &amp; Giao hàng</th>
                        <th>Chi tiết bó hoa cần gói</th>
                        <th>Tổng tiền</th>
                        <th>Trạng thái</th>
                        <th>Cập nhật tiến độ</th>
                    </tr>
                    ${list.length ? list.map(o => {
                        const curSt = o.status === 'CancelRequested' ? 'CancelRequested' : (o.cancelled ? 'Cancelled' : (o.status || 'Pending'));
                        const [stTxt, stCls] = statusOf(o);
                        return `
                        <tr ${(o.pay === 'bank' || o.status === 'CancelRequested') ? `data-clerk-order="${esc(o.id)}" style="cursor:pointer"` : ''}>
                            <td><b>${esc(o.id)}</b><br><small class="hint">${dt(o.created)}</small></td>
                            <td>
                                <b>${esc(o.name)}</b> - ${esc(o.phone)}<br>
                                <small>${esc(o.address)}</small><br>
                                <small class="ok">Giao: ${fdate(o.date)} (${o.express ? 'Nhanh 2-4h' : o.slot})</small><br>
                                <small>${esc(PAYS[o.pay] || o.pay || '')}</small>
                                ${o.msg ? `<div class="ord-detail-box"><b>Thiệp:</b> ${esc(o.msg)}</div>` : ''}
                            </td>
                            <td>
                                ${o.items.map(i => `<div>• <b>${esc(i.name)}</b> (Cỡ ${SIZES[i.size]?.n || i.size}) × <b>${i.q}</b></div>`).join('')}
                            </td>
                            <td><b style="color:var(--price)">${money(o.totals.total)}</b></td>
                            <td>
                                <span class="st ${stCls}">${stTxt}</span>
                                ${o.pay === 'bank' ? `<br><span class="st ${o.paid ? 'ok2' : 'no'}" style="margin-top:6px">${o.paid ? 'Đã xác nhận TT' : 'Chưa xác nhận TT'}</span>` : ''}
                            </td>
                            <td>
                                <select data-order-status="${esc(o.id)}">
                                    <option value="Pending" ${curSt === 'Pending' ? 'selected' : ''}>Chờ xử lý</option>
                                    <option value="Processing" ${curSt === 'Processing' ? 'selected' : ''}>Đang cắm hoa</option>
                                    <option value="Shipping" ${curSt === 'Shipping' ? 'selected' : ''}>Đang giao</option>
                                    <option value="Completed" ${curSt === 'Completed' ? 'selected' : ''}>Hoàn tất</option>
                                    <option value="CancelRequested" ${curSt === 'CancelRequested' ? 'selected' : ''}>Chờ xác nhận hủy</option>
                                    <option value="Cancelled" ${curSt === 'Cancelled' ? 'selected' : ''}>Đã hủy</option>
                                </select>
                            </td>
                        </tr>`;
                    }).join('') : `<tr><td colspan="6" style="text-align:center;padding:24px">Không có đơn hàng nào ở trạng thái này.</td></tr>`}
                </table>
            </div>`);
    }

    function vClerkProducts(q = {}) {
        const cats = catMap();
        const rows = filterProducts(getProducts(), q);
        return page(`
            <div style="margin:16px 0">
                <span class="role-pill">Nhân viên</span>
                <h1 class="page-t" style="margin:6px 0 0">Quản lý tồn kho sản phẩm</h1>
            </div>
            ${staffFind('clerk-stock', '#/clerk/products', q, 'Tên, mã hoặc giá', productFindFields())}
            <div class="tbl-wrap">
                <table class="tbl">
                    <tr>
                        <th>Mã</th>
                        <th>Sản phẩm</th>
                        <th>Danh mục</th>
                        <th>Giá bán</th>
                        <th>Tình trạng kho</th>
                        <th>Cập nhật số lượng nhập</th>
                    </tr>
                    ${rows.length ? rows.map(p => {
                        const st = Number(p.stock ?? 0);
                        return `
                        <tr>
                            <td>#${p.id}</td>
                            <td><b>${esc(p.name)}</b></td>
                            <td>${(p.tags || []).map(t => cats[t] || t).join(', ')}</td>
                            <td>${money(p.price)}</td>
                            <td>
                                ${st <= 0
                                    ? `<span class="st no" style="color:var(--price)">Hết hàng</span>`
                                    : st <= 5
                                        ? `<span class="st no" style="color:var(--price)">Sắp hết (${st})</span>`
                                        : `<span class="st ok2">Còn hàng (${st})</span>`}
                            </td>
                            <td style="white-space:nowrap">
                                <input type="number" min="0" value="${st}" data-stock="${p.id}" style="width:84px;padding:7px 10px;border:1px solid var(--line);border-radius:8px">
                                <button class="btn btn-sm" data-save-stock="${p.id}">Cập nhật</button>
                            </td>
                        </tr>`;
                    }).join('') : `<tr><td colspan="6" style="text-align:center;padding:24px">Không tìm thấy sản phẩm.</td></tr>`}
                </table>
            </div>`);
    }

    /* ==========================================================================
       GIAO DIỆN 3: ADMIN (QUẢN TRỊ VIÊN TOÀN QUYỀN)
       ========================================================================== */
    function vAdminDashboard() {
        const allOrders = staffOrders || [];
        const validOrders = allOrders.filter(o => !o.cancelled && o.status !== 'Cancelled');
        const revenue = validOrders.reduce((s, o) => s + Number(o.totals.total || 0), 0);
        const db = users();

        // Thống kê doanh thu theo ngày (7 ngày gần nhất có dữ liệu)
        const byDay = {};
        validOrders.forEach(o => {
            const d = new Date(o.created).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
            byDay[d] = (byDay[d] || 0) + Number(o.totals.total || 0);
        });
        const entries = Object.entries(byDay).slice(-7);
        const maxVal = Math.max(1, ...entries.map(e => e[1]));

        return page(`
            <div style="margin:16px 0">
                <span class="role-pill">Quản trị viên (Admin)</span>
                <h1 class="page-t" style="margin:6px 0 0">Thống kê tổng quan hệ thống</h1>
            </div>

            <div class="kpi-grid">
                <div class="kpi-card"><span>Tổng doanh thu (SUM total_amount)</span><b>${money(revenue)}</b></div>
                <div class="kpi-card"><span>Tổng đơn hàng</span><b>${allOrders.length}</b></div>
                <div class="kpi-card"><span>Tổng sản phẩm</span><b>${getProducts().length}</b></div>
                <div class="kpi-card"><span>Tổng tài khoản (Users)</span><b>${(staffUsers || []).length}</b></div>
            </div>

            <div class="box">
                <h2>Biểu đồ doanh thu theo ngày</h2>
                ${entries.length ? `
                    <div class="chart-bars">
                        ${entries.map(([day, val]) => `
                            <div class="chart-col">
                                <span>${money(val)}</span>
                                <div class="bar-v" style="height:${Math.max(8, Math.round(val / maxVal * 130))}px"></div>
                                <small>${day}</small>
                            </div>`).join('')}
                    </div>` : '<p class="hint">Chưa có dữ liệu đơn hàng hoàn tất để vẽ biểu đồ.</p>'}
            </div>`);
    }

    let editProdId = null;
    function vAdminProducts(q = {}) {
        const prods = getProducts();
        const cats = getCategories();
        const rows = filterProducts(prods, q);
        const editing = editProdId ? prods.find(p => p.id == editProdId) : null;

        return page(`
            <div style="margin:16px 0">
                <span class="role-pill">Quản trị viên</span>
                <h1 class="page-t" style="margin:6px 0 0">Quản lý Sản phẩm (CRUD)</h1>
            </div>
            ${staffFind('admin-prod-find', '#/admin/products', q, 'Tên, mã hoặc giá', productFindFields())}
            <div class="co">
                <div class="tbl-wrap">
                    <table class="tbl">
                        <tr><th>ID</th><th>Tên sản phẩm</th><th>Danh mục</th><th>Giá</th><th>Kho</th><th>Thao tác</th></tr>
                        ${rows.length ? rows.map(p => `
                            <tr>
                                <td>#${p.id}</td>
                                <td><b>${esc(p.name)}</b></td>
                                <td>${(p.tags || []).map(t => catMap()[t] || t).join(', ')}</td>
                                <td>${money(p.price)}</td>
                                <td>${Number(p.stock ?? 0)}</td>
                                <td style="white-space:nowrap">
                                    <button class="btn btn-sm o" data-edit-prod="${p.id}">Sửa</button>
                                    <button class="btn btn-sm btn-danger" data-del-prod="${p.id}">Xóa</button>
                                </td>
                            </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;padding:24px">Không tìm thấy sản phẩm.</td></tr>`}
                    </table>
                </div>

                <form class="box summary" data-form="admin-prod" novalidate>
                    <h2>${editing ? 'Sửa sản phẩm #' + editing.id : 'Thêm sản phẩm mới'}</h2>
                    <input type="hidden" name="pid" value="${editing ? editing.id : ''}">
                    ${fld('pname', 'Tên sản phẩm', { req: 1, val: editing?.name })}
                    <div class="fld">
                        <label for="pcat">Danh mục (category_id) *</label>
                        <select id="pcat" name="pcat">
                            ${cats.map(c => `<option value="${esc(c.id)}" ${(editing?.tags || [])[0] === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="g2">
                        ${fld('pprice', 'Giá bán (VNĐ)', { req: 1, type: 'number', val: editing?.price || 350000 })}
                        ${fld('pstock', 'Tồn kho (stock)', { req: 1, type: 'number', val: editing?.stock ?? 15 })}
                    </div>
                    ${fld('pimg', 'Đường dẫn hình ảnh (image_url - để trống dùng hoa SVG)', { val: editing?.image_url || '' })}
                    ${fld('pdesc', 'Mô tả sản phẩm (description)', { tag: 'textarea', val: editing?.desc || DESC[editing?.id] || '' })}
                    <div class="buy" style="margin-top:8px">
                        <button class="btn" type="submit">${editing ? 'Cập nhật' : 'Thêm mới'}</button>
                        ${editing ? '<button class="btn o" type="button" data-cancel-edit-prod>Hủy sửa</button>' : ''}
                    </div>
                </form>
            </div>`);
    }

    let editCatId = null;
    function vAdminCategories(q = {}) {
        const keyword = (q.q || '').trim().toLowerCase();
        const sort = q.sort || '';
        let cats = takeRemote('categories', getCategories(), c => c.id).filter(c => matchKeyword(keyword, [c.id, c.name, c.desc]));
        if (sort === 'name-desc') cats = cats.slice().sort((a, b) => String(b.name).localeCompare(String(a.name), 'vi'));
        else if (sort === 'name-asc') cats = cats.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'));
        const editing = editCatId ? getCategories().find(c => c.id === editCatId) : null;

        return page(`
            <div style="margin:16px 0">
                <span class="role-pill">Quản trị viên</span>
                <h1 class="page-t" style="margin:6px 0 0">Quản lý Danh mục hoa</h1>
            </div>
            ${staffFind('admin-cat-find', '#/admin/categories', q, 'Tên hoặc mã danh mục', [
                { key: 'sort', label: 'Sắp xếp', options: [['', 'Mặc định'], ['name-asc', 'Tên A → Z'], ['name-desc', 'Tên Z → A']] }
            ])}
            <div class="co">
                <div class="tbl-wrap">
                    <table class="tbl">
                        <tr><th>Mã danh mục</th><th>Tên danh mục</th><th>Mô tả</th><th>Thao tác</th></tr>
                        ${cats.length ? cats.map(c => `
                            <tr>
                                <td><code>${esc(c.id)}</code></td>
                                <td><b>${esc(c.name)}</b></td>
                                <td>${esc(c.desc || '')}</td>
                                <td style="white-space:nowrap">
                                    <button class="btn btn-sm o" data-edit-cat="${esc(c.id)}">Sửa</button>
                                    <button class="btn btn-sm btn-danger" data-del-cat="${esc(c.id)}">Xóa</button>
                                </td>
                            </tr>`).join('') : `<tr><td colspan="4" style="text-align:center;padding:24px">Không tìm thấy danh mục.</td></tr>`}
                    </table>
                </div>

                <form class="box summary" data-form="admin-cat" novalidate>
                    <h2>${editing ? 'Sửa danh mục' : 'Thêm danh mục mới'}</h2>
                    <input type="hidden" name="oldId" value="${editing ? esc(editing.id) : ''}">
                    ${fld('cname', 'Tên danh mục', { req: 1, val: editing?.name })}
                    ${fld('cdesc', 'Mô tả danh mục', { tag: 'textarea', val: editing?.desc || '' })}
                    <div class="buy" style="margin-top:8px">
                        <button class="btn" type="submit">${editing ? 'Lưu thay đổi' : 'Thêm danh mục'}</button>
                        ${editing ? '<button class="btn o" type="button" data-cancel-edit-cat>Hủy</button>' : ''}
                    </div>
                </form>
            </div>`);
    }

    function vAdminUsers(q = {}) {
        const keyword = (q.q || '').trim().toLowerCase();
        const role = q.role || '';
        const db = takeRemote('users', staffUsers || [], u => u.email).filter(u => {
            if (role && u.role !== role) return false;
            return matchKeyword(keyword, [u.full_name || u.name, u.email, u.phone]);
        });
        return page(`
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:16px 0">
                <div>
                    <span class="role-pill">Quản trị viên</span>
                    <h1 class="page-t" style="margin:6px 0 0">Quản lý người dùng</h1>
                </div>
                <button class="btn" type="button" data-user-new>Thêm người dùng</button>
            </div>
            ${staffFind('admin-user-find', '#/admin/users', q, 'Tên, email hoặc số điện thoại', [
                { key: 'role', label: 'Vai trò', options: [['', 'Tất cả'], ['customer', 'Khách hàng'], ['clerk', 'Nhân viên'], ['admin', 'Quản trị viên']] }
            ])}
            <div class="tbl-wrap">
                <table class="tbl">
                    <tr><th>Họ tên</th><th>Email</th><th>SĐT</th><th>Vai trò</th><th>Mật khẩu</th></tr>
                    ${db.map(u => `
                        <tr data-admin-user="${esc(u.email)}" style="cursor:pointer">
                            <td><b>${esc(u.full_name || u.name || '')}</b></td>
                            <td>${esc(u.email)}</td>
                            <td>${esc(u.phone || '—')}</td>
                            <td>${esc(u.role || '')}</td>
                            <td><small style="word-break:break-all">${(u.role === 'clerk' || u.role === 'admin') ? esc(u.password_plain || 'Chưa lưu, hãy đặt lại') : '—'}</small></td>
                        </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;padding:24px">Không tìm thấy tài khoản.</td></tr>'}
                </table>
            </div>`);
    }

    function openUserForm(u) {
        const creating = !u;
        let box = document.getElementById('userPop');
        if (!box) {
            box = document.createElement('div');
            box.id = 'userPop';
            box.className = 'img-preview';
            document.body.appendChild(box);
        }
        const role = u ? (u.role || 'customer') : 'clerk';
        const roleOpts = creating
            ? `<option value="clerk" selected>Nhân viên</option><option value="admin">Quản trị viên</option>`
            : [['customer', 'Khách hàng'], ['clerk', 'Nhân viên'], ['admin', 'Quản trị viên']]
                .map(([v, n]) => `<option value="${v}" ${role === v ? 'selected' : ''}>${n}</option>`).join('');
        box.innerHTML = `
            <form class="user-card" data-user-form novalidate>
                <button type="button" class="x user-x" data-user-close aria-label="Đóng">${ic('x')}</button>
                <h2>${creating ? 'Thêm người dùng' : 'Sửa người dùng'}</h2>
                <p>${creating ? 'Tạo tài khoản nhân viên hoặc quản trị. Khách hàng vẫn tự đăng ký.' : 'Sửa thông tin. Để trống mật khẩu nếu không đổi.'}</p>
                <input type="hidden" name="mode" value="${creating ? 'create' : 'edit'}">
                <input type="hidden" name="old_email" value="${creating ? '' : esc(u.email)}">
                <div class="g2">
                    ${fld('full_name', 'Họ và tên', { req: 1, val: creating ? '' : (u.full_name || u.name || '') })}
                    ${fld('phone', 'Số điện thoại', { type: 'tel', val: creating ? '' : (u.phone || '') })}
                    ${fld('email', 'Email đăng nhập', { req: 1, type: 'email', val: creating ? '' : u.email, full: 1 })}
                    ${fld('address', 'Địa chỉ', { val: creating ? '' : (u.address || ''), full: 1 })}
                    <div class="fld">
                        <label for="role">Vai trò${creating ? ' *' : ''}</label>
                        <select id="role" name="role">${roleOpts}</select>
                        <span class="err"></span>
                    </div>
                    ${fld('password', creating ? 'Mật khẩu' : 'Mật khẩu mới', {
                        req: creating ? 1 : 0,
                        type: 'password',
                        attr: `autocomplete="new-password" placeholder="${creating ? 'Ít nhất 6 ký tự' : 'Để trống nếu không đổi'}"`
                    })}
                </div>
                ${!creating && (u.role === 'clerk' || u.role === 'admin')
                    ? `<p class="hint" style="word-break:break-all">Mật khẩu đang lưu: ${esc(u.password_plain || 'Chưa lưu, hãy đặt lại')}</p>`
                    : ''}
                <div class="buy" style="margin-top:4px">
                    <button class="btn" type="submit">Lưu</button>
                </div>
            </form>`;
        box.classList.add('on');
    }

    function closeUserForm() {
        const box = document.getElementById('userPop');
        if (box) box.classList.remove('on');
    }

    function vAdminOrders(q = {}) {
        const keyword = (q.id || '').trim().toLowerCase();
        const sort = q.sort || '';
        const range = q.range || '';
        const days = Number(range) || 0;
        const step = q.step || '';
        const payf = q.payf || '';
        const list = filterOrders(staffOrders || [], q);
        const hasFilter = !!(keyword || sort || days || step || payf);

        return page(`
            <div style="margin:16px 0">
                <span class="role-pill">Quản trị viên</span>
                <h1 class="page-t" style="margin:6px 0 0">Quản lý toàn bộ đơn hàng</h1>
            </div>
            <div class="box">
                <form class="track-find" data-form="admin-find" novalidate>
                    <div class="f" style="margin:0;flex:1;min-width:200px">
                        <label for="aoid">Tìm đơn</label>
                        <input id="aoid" name="oid" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Mã đơn, tên hoặc số tiền" value="${esc(q.id || '')}">
                    </div>
                    <div class="f" style="margin:0;min-width:150px">
                        <label for="asortPrice">Giá</label>
                        <select id="asortPrice" name="sort">
                            <option value="" ${sort === '' ? 'selected' : ''}>Mặc định</option>
                            <option value="price-asc" ${sort === 'price-asc' ? 'selected' : ''}>Giá tăng dần</option>
                            <option value="price-desc" ${sort === 'price-desc' ? 'selected' : ''}>Giá giảm dần</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:160px">
                        <label for="adateRange">Thời gian đặt</label>
                        <select id="adateRange" name="range">
                            <option value="" ${days === 0 ? 'selected' : ''}>Tất cả</option>
                            <option value="7" ${range === '7' ? 'selected' : ''}>7 ngày</option>
                            <option value="30" ${range === '30' ? 'selected' : ''}>30 ngày</option>
                            <option value="90" ${range === '90' ? 'selected' : ''}>90 ngày</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:150px">
                        <label for="astepSel">Tiến độ</label>
                        <select id="astepSel" name="step">
                            <option value="" ${step === '' ? 'selected' : ''}>Tất cả</option>
                            <option value="Pending" ${step === 'Pending' ? 'selected' : ''}>Chờ xử lý</option>
                            <option value="Processing" ${step === 'Processing' ? 'selected' : ''}>Đang cắm hoa</option>
                            <option value="Shipping" ${step === 'Shipping' ? 'selected' : ''}>Đang giao</option>
                            <option value="Completed" ${step === 'Completed' ? 'selected' : ''}>Hoàn tất</option>
                            <option value="CancelRequested" ${step === 'CancelRequested' ? 'selected' : ''}>Chờ xác nhận hủy</option>
                            <option value="Cancelled" ${step === 'Cancelled' ? 'selected' : ''}>Đã hủy</option>
                        </select>
                    </div>
                    <div class="f" style="margin:0;min-width:170px">
                        <label for="apayfSel">Xác nhận TT</label>
                        <select id="apayfSel" name="payf">
                            <option value="" ${payf === '' ? 'selected' : ''}>Tất cả</option>
                            <option value="no" ${payf === 'no' ? 'selected' : ''}>Chưa xác nhận</option>
                            <option value="yes" ${payf === 'yes' ? 'selected' : ''}>Đã xác nhận</option>
                        </select>
                    </div>
                    <button class="btn" type="submit">Tìm đơn</button>
                    ${hasFilter ? `<a class="btn o" href="#/admin/orders">Xóa lọc</a>` : ''}
                </form>
            </div>
            <div class="tbl-wrap">
                <table class="tbl">
                    <tr>
                        <th>Mã đơn</th>
                        <th>Khách nhận &amp; Giao hàng</th>
                        <th>Chi tiết bó hoa cần gói</th>
                        <th>Tổng tiền</th>
                        <th>Trạng thái</th>
                        <th>Cập nhật tiến độ</th>
                    </tr>
                    ${list.length ? list.map(o => {
                        const curSt = o.status === 'CancelRequested' ? 'CancelRequested' : (o.cancelled ? 'Cancelled' : (o.status || 'Pending'));
                        const [stTxt, stCls] = statusOf(o);
                        return `
                        <tr ${(o.pay === 'bank' || o.status === 'CancelRequested') ? `data-clerk-order="${esc(o.id)}" style="cursor:pointer"` : ''}>
                            <td><b>${esc(o.id)}</b><br><small class="hint">${dt(o.created)}</small></td>
                            <td>
                                <b>${esc(o.name)}</b> - ${esc(o.phone)}<br>
                                <small>${esc(o.address)}</small><br>
                                <small class="ok">Giao: ${fdate(o.date)} (${o.express ? 'Nhanh 2-4h' : o.slot})</small><br>
                                <small>${esc(PAYS[o.pay] || o.pay || '')}</small>
                                ${o.msg ? `<div class="ord-detail-box"><b>Thiệp:</b> ${esc(o.msg)}</div>` : ''}
                            </td>
                            <td>
                                ${o.items.map(i => `<div>• <b>${esc(i.name)}</b> (Cỡ ${SIZES[i.size]?.n || i.size}) × <b>${i.q}</b></div>`).join('')}
                            </td>
                            <td><b style="color:var(--price)">${money(o.totals.total)}</b></td>
                            <td>
                                <span class="st ${stCls}">${stTxt}</span>
                                ${o.pay === 'bank' ? `<br><span class="st ${o.paid ? 'ok2' : 'no'}" style="margin-top:6px">${o.paid ? 'Đã xác nhận TT' : 'Chưa xác nhận TT'}</span>` : ''}
                            </td>
                            <td>
                                <select data-order-status="${esc(o.id)}">
                                    <option value="Pending" ${curSt === 'Pending' ? 'selected' : ''}>Chờ xử lý</option>
                                    <option value="Processing" ${curSt === 'Processing' ? 'selected' : ''}>Đang cắm hoa</option>
                                    <option value="Shipping" ${curSt === 'Shipping' ? 'selected' : ''}>Đang giao</option>
                                    <option value="Completed" ${curSt === 'Completed' ? 'selected' : ''}>Hoàn tất</option>
                                    <option value="CancelRequested" ${curSt === 'CancelRequested' ? 'selected' : ''}>Chờ xác nhận hủy</option>
                                    <option value="Cancelled" ${curSt === 'Cancelled' ? 'selected' : ''}>Đã hủy</option>
                                </select>
                            </td>
                        </tr>`;
                    }).join('') : `<tr><td colspan="6" style="text-align:center;padding:24px">Không có đơn hàng nào ở trạng thái này.</td></tr>`}
                </table>
            </div>`);
    }

    function openClerkPay(o) {
        let box = document.getElementById('clerkPay');
        if (!box) {
            box = document.createElement('div');
            box.id = 'clerkPay';
            box.className = 'img-preview';
            document.body.appendChild(box);
        }
        const src = o.proof || '';
        box.innerHTML = `
            <div class="box paybox" style="width:min(420px,100%);max-height:calc(100vh - 48px);overflow:auto">
                <h2>Chuyển khoản</h2>
                <p class="hint" style="margin-top:0">Mã đơn <b>${esc(o.id)}</b>. ${o.pay === 'bank' ? 'Khách chuyển khoản.' : 'Không phải chuyển khoản.'}</p>
                <div class="qr-slot" data-zoom style="position:relative;width:100%;height:220px;max-height:220px;overflow:hidden">
                    <img src="images/payment-qr.png" alt="Mã QR thanh toán" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;object-position:center">
                </div>
                <h2 style="margin-top:16px">Minh chứng thanh toán</h2>
                ${src
                    ? `<div class="proof-frame" data-zoom style="position:relative;width:100%;height:220px;max-height:220px;overflow:hidden"><img src="${esc(src)}" alt="Ảnh minh chứng chuyển khoản" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;object-position:center"></div>`
                    : `<p class="hint">Chưa có ảnh minh chứng.</p>`}
                    ${(o.pay === 'bank' && !o.paid) || o.status === 'CancelRequested' ? `<div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:12px">${o.status === 'CancelRequested' ? `<button type="button" class="btn o" data-confirm-cancel="${esc(o.id)}">Xác nhận hủy đơn</button>` : ''}${o.pay === 'bank' && !o.paid ? `<button type="button" class="btn" data-clerk-paid="${esc(o.id)}">Xác nhận thanh toán</button>` : ''}</div>` : ''}
            </div>`;
        box.classList.add('on');
    }

    function closeClerkPay() {
        const box = document.getElementById('clerkPay');
        if (box) box.classList.remove('on');
    }

    function openImgPreview(src, alt) {
        let box = document.getElementById('imgPreview');
        if (!box) {
            box = document.createElement('div');
            box.id = 'imgPreview';
            box.className = 'img-preview';
            box.innerHTML = `<button type="button" class="img-preview-x" data-preview-close aria-label="Đóng">${ic('x')}</button><img alt="">`;
            document.body.appendChild(box);
        }
        const img = box.querySelector('img');
        img.src = src;
        img.alt = alt || '';
        box.classList.add('on');
    }
    function closeImgPreview() {
        const box = document.getElementById('imgPreview');
        if (box) box.classList.remove('on');
    }

    function paintView(html) {
        const view = $('#view');
        const active = document.activeElement;
        const form = active && active.closest && active.closest('form.track-find');
        const box = form && view.contains(form) ? (form.closest('.box') || form) : null;
        if (!box) {
            view.innerHTML = html;
            return;
        }
        const shell = document.createElement('div');
        shell.innerHTML = html;
        const freshForm = shell.querySelector('form.track-find');
        const freshBox = freshForm && freshForm.closest('.box');
        if (!freshForm || freshForm.dataset.form !== form.dataset.form || !freshBox) {
            view.innerHTML = html;
            return;
        }
        const pos = (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') ? active.selectionStart : null;
        const newClear = freshForm.querySelector('a.btn.o');
        const oldClear = form.querySelector('a.btn.o');
        if (newClear && !oldClear) form.appendChild(newClear);
        if (!newClear && oldClear) oldClear.remove();
        const marker = document.createComment('bloomie-form');
        freshBox.replaceWith(marker);
        view.appendChild(shell);
        marker.replaceWith(box);
        [...view.childNodes].forEach(n => { if (n !== shell) n.remove(); });
        const kids = [...shell.childNodes];
        shell.replaceWith(...kids);
        if (document.activeElement !== active && form.contains(active)) {
            active.focus({ preventScroll: true });
            if (typeof pos === 'number') {
                try { active.setSelectionRange(pos, pos); } catch (e) {}
            }
        }
    }

    /* ---------- router ---------- */
    function route(opts) {
        clearInterval(heroT);
        closeAll();
        

        syncRoleChrome();
        

        const raw = location.hash.slice(1) || '/',
            [path, qs] = raw.split('?'),
            q = Object.fromEntries(new URLSearchParams(qs || '')),
            seg = path.split('/').filter(Boolean);

        const kindNow = pageKind(seg);
        if (remoteHit && remoteHit.kind !== kindNow) remoteHit = null;

        const isClerk = path.startsWith('/clerk');
        const isAdmin = path.startsWith('/admin');

        if (!S.user && (isClerk || isAdmin)) {
            toast('Vui lòng đăng nhập để tiếp tục');
            location.hash = '#/tai-khoan';
            return;
        }

        if (S.user) {
            const role = S.user.role || 'customer';
            if (role === 'clerk' && !isClerk) {
                location.hash = '#/clerk/dashboard';
                return;
            }
            if (role === 'admin' && !isAdmin) {
                location.hash = '#/admin/dashboard';
                return;
            }
            if (role === 'customer' && (isClerk || isAdmin)) {
                location.hash = '#/';
                return;
            }
        }

        let html, title = 'Bloomie - Hoa tươi, gửi yêu thương', nav = '';

        switch (seg[0]) {
            case undefined:
                html = vHome();
                nav = 'home';
                break;
            case 'san-pham':
                html = vList(q);
                title = 'Sản phẩm | Bloomie';
                nav = 'san-pham';
                if ($('#q') && document.activeElement !== $('#q')) $('#q').value = q.q || '';
                break;
            case 'hoa': {
                const p = byId(seg[1]);
                html = vDetail(seg[1]);
                if (p) title = p.name + ' | Bloomie';
                nav = 'san-pham';
                break;
            }
            case 'thanh-toan':
                html = vCheckout();
                title = 'Thanh toán | Bloomie';
                break;
            case 'don-hang':
                html = vOrder(seg[1]);
                title = 'Đơn hàng | Bloomie';
                break;
            case 'tai-khoan':
                html = vAccount();
                title = 'Tài khoản | Bloomie';
                nav = 'tai-khoan';
                break;
            case 'theo-doi-don':
                html = vTrackOrders(q);
                title = 'Theo dõi đơn hàng | Bloomie';
                nav = 'theo-doi-don';
                break;
            case 'yeu-thich':
                html = vFav();
                title = 'Yêu thích | Bloomie';
                break;
            case 'lien-he':
                html = vContact();
                title = 'Liên hệ | Bloomie';
                nav = 'lien-he';
                break;
            case 'dich-vu':
                html = vService();
                title = 'Dịch vụ | Bloomie';
                break;
            case 'clerk':
                if (seg[1] === 'orders') { html = vClerkOrders(q); nav = 'clerk-orders'; }
                else if (seg[1] === 'products') { html = vClerkProducts(q); nav = 'clerk-products'; }
                else { html = vClerkDashboard(); nav = 'clerk-dashboard'; }
                title = 'Nhân viên | Bloomie';
                break;
            case 'admin':
                if (seg[1] === 'products') { html = vAdminProducts(q); nav = 'admin-products'; }
                else if (seg[1] === 'categories') { html = vAdminCategories(q); nav = 'admin-categories'; }
                else if (seg[1] === 'users') { html = vAdminUsers(q); nav = 'admin-users'; }
                else if (seg[1] === 'orders') { html = vAdminOrders(q); nav = 'admin-orders'; }
                else { html = vAdminDashboard(); nav = 'admin-dashboard'; }
                title = 'Quản trị | Bloomie';
                break;
            default:
                html = vNotFound();
        }

        if (seg[0] !== 'san-pham' && $('#q') && document.activeElement !== $('#q')) $('#q').value = '';

        paintView(html);
        document.title = title;

        $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === nav));

        if (opts && opts.keepScroll) {
            const y = opts.scrollY || 0;
            requestAnimationFrame(() => window.scrollTo(0, y));
        } else {
            window.scrollTo({ top: 0 });
        }

        if (!seg[0]) initHero();
        counts();

        if ((seg[0] === 'theo-doi-don' || seg[0] === 'don-hang') && S.user && myOrders === null && !route._loadingOrders) {
            route._loadingOrders = true;
            refreshMyOrders().catch(() => { myOrders = []; }).finally(() => {
                route._loadingOrders = false;
                route();
            });
        }

        if ((seg[0] === 'clerk' || seg[0] === 'admin') && S.user && !route._loadingStaff &&
            (staffOrders === null || (seg[0] === 'admin' && staffUsers === null))) {
            route._loadingStaff = true;
            const jobs = [];
            if (staffOrders === null) jobs.push(refreshStaffOrders().catch(() => { staffOrders = []; }));
            if (seg[0] === 'admin' && staffUsers === null) jobs.push(refreshStaffUsers().catch(() => { staffUsers = []; }));
            Promise.all(jobs).finally(() => {
                route._loadingStaff = false;
                route();
            });
        }
    }

    window.addEventListener('hashchange', () => {
        if (route._silent) return;
        route();
    });

    /* ---------- sự kiện ---------- */
    $('#searchForm').onsubmit = e => {
        e.preventDefault();
        const v = $('#q').value.trim();
        location.hash = '#/san-pham' + (v ? '?q=' + encodeURIComponent(v) : '');
    };

    $('#ov').onclick = closeAll;
    $('#authModal').addEventListener('click', e => {
        if (e.target === $('#authModal')) closeAll();
    });
    $('#btnCart').onclick = () => {
        if (!requireUser(() => openDrawer())) return;
        openDrawer();
    };
    $('#btnAcc').addEventListener('click', e => {
    e.preventDefault();
        if (S.user) {
            S.user = null;
            myOrders = null;
            save();
            counts();
            toast('Đã đăng xuất');
            location.hash = '#/';
            return;
        }
        openAuth('login');
    });

    document.addEventListener('change', e => {

        if (e.target.matches('[data-proof-file]')) {
            const id = e.target.dataset.proofFile;
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (!file) return;
            if (!file.type.startsWith('image/')) { toast('Chỉ nhận file ảnh'); return; }
            const cur = findOrder(id);
            if (!cur) { toast('Không tìm thấy đơn hàng'); return; }
            const ticket = ++proofTicket;
            const scrollY = window.scrollY; // giữ vị trí cuộn
            (async () => {
                try {
                    const dataUrl = await fileToJpeg(file);
                    if (ticket !== proofTicket) return;
                    proofDraft = { id, url: dataUrl };
                    route({ keepScroll: true, scrollY });
                    const res = await API.post('api_orders.php?action=upload_proof', {
                        order_id: cur.order_id || 0,
                        order_code: cur.id,
                        image: dataUrl
                    });
                    if (ticket !== proofTicket) return;
                    if (!res || res.status !== 'success') {
                        proofDraft = null;
                        toast((res && res.message) || 'Không lưu được minh chứng');
                        route({ keepScroll: true, scrollY });
                        return;
                    }
                    if (Array.isArray(myOrders)) {
                        myOrders = myOrders.map(o => String(o.id) === String(cur.id) ? { ...o, proof: res.proof } : o);
                    }
                    // cập nhật luôn object local nếu có
                    if (cur) cur.proof = res.proof;
                    proofDraft = null;
                    toast('Đã lưu minh chứng');
                    route({ keepScroll: true, scrollY });
                } catch (err) {
                    if (ticket !== proofTicket) return;
                    proofDraft = null;
                    toast(err.message || 'Không lưu được minh chứng');
                    route({ keepScroll: true, scrollY });
                }
            })();
            return;
        }

        if (e.target.id === 'sortSel') {
            const [pa, qs] = location.hash.slice(1).split('?'), u = new URLSearchParams(qs || '');
            e.target.value ? u.set('sort', e.target.value) : u.delete('sort');
            const r = u.toString();
            location.hash = pa + (r ? '?' + r : '');
        }
        if (e.target.id === 'express') {
            $('#sumBox').innerHTML = sumHTML(e.target.checked);
        }
        // Clerk & Admin đổi trạng thái đơn hàng
        if (e.target.matches('[data-order-status]')) {
            const id = e.target.dataset.orderStatus;
            const cur = (staffOrders || []).find(o => String(o.id) === String(id));
            const status = e.target.value;
            if (!cur || !cur.order_id) { toast('Không tìm thấy đơn trên database'); return; }
            API.post('api_orders.php?action=update_status', { order_id: cur.order_id, status })
                .then(res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không cập nhật được'); return; }
                    staffOrders = null;
                    toast('Đã cập nhật trạng thái đơn ' + id);
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
        }
    });

    function refreshSummary() {
        const x = $('#express');
        if (!cartLines().length) { route(); return; }
        $('#sumBox').innerHTML = sumHTML(x && x.checked);
    }

    document.addEventListener('click', e => {
        const t = e.target, c = s => t.closest(s);
        const clearBtn = t.closest && t.closest('form.track-find a.btn.o');
        if (clearBtn) {
            const form = clearBtn.closest('form');
            form.querySelectorAll('input[name="q"], input[name="oid"]').forEach(i => { i.value = ''; });
            form.querySelectorAll('select').forEach(s => { s.value = ''; });
            remoteHit = null;
        }
        let el;

        if (e.target.id === 'clerkPay') { closeClerkPay(); return; }
        if (el = c('[data-clerk-paid]')) {
            const id = el.dataset.clerkPaid;
            const cur = (staffOrders || []).find(o => String(o.id) === String(id));
            if (!cur || !cur.order_id) { toast('Không tìm thấy đơn'); return; }
            API.post('api_orders.php?action=confirm_payment', { order_id: cur.order_id })
                .then(res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không xác nhận được'); return; }
                    cur.paid = true;
                    closeClerkPay();
                    toast('Đã xác nhận thanh toán');
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        if (el = c('[data-confirm-cancel]')) {
            const id = el.dataset.confirmCancel;
            const cur = (staffOrders || []).find(o => String(o.id) === String(id));
            if (!cur || !cur.order_id) { toast('Không tìm thấy đơn'); return; }
            API.post('api_orders.php?action=confirm_cancel', { order_id: cur.order_id, order_code: cur.id })
                .then(res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không xác nhận hủy được'); return; }
                    closeClerkPay();
                    staffOrders = null;
                    toast('Đã hủy đơn ' + id);
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        if (e.target.id === 'userPop' || c('[data-user-close]')) { closeUserForm(); return; }
        if (c('[data-user-new]')) { openUserForm(null); return; }
        if (el = c('[data-admin-user]')) {
            const email = el.dataset.adminUser;
            const u = (staffUsers || []).find(x => x.email === email);
            if (u) openUserForm(u);
            return;
        }

        if (el = c('[data-clerk-order]')) {
            const tag = e.target.tagName;
            if (tag === 'SELECT' || tag === 'OPTION' || e.target.closest('select')) return;
            const cur = (staffOrders || []).find(o => String(o.id) === String(el.dataset.clerkOrder));
            if (cur) openClerkPay(cur);
            return;
        }

        if (el = c('[data-rate]')) {
            if (!S.user) { openAuth('login'); return; }
            const starsN = Number(el.dataset.rate);
            const p = byId(D.id);
            if (!p || starsN < 1) return;
            el.classList.remove('pop');
            void el.offsetWidth;
            el.classList.add('pop');
            (async () => {
                try {
                    const res = await API.post('api_products.php?action=rate', {
                        product_id: p.id,
                        user_id: S.user.id,
                        stars: starsN
                    });
                    if (!res || res.status !== 'success') {
                        toast((res && res.message) || 'Không lưu được đánh giá');
                        return;
                    }
                    p.rate = res.rate;
                    p.rate_count = res.rate_count;
                    const box = $('#rateBox');
                    if (box) {
                        box.querySelectorAll('[data-rate]').forEach(b => b.classList.toggle('on', Number(b.dataset.rate) <= Math.round(Number(res.rate) || 0)));
                        const txt = $('#rateTxt');
                        if (txt) txt.innerHTML = `${Number(res.rate).toFixed(1)} / 5 · ${res.rate_count} đánh giá · Tồn kho: <b>${Number(p.stock ?? 0)}</b>`;
                    }
                } catch (err) {
                    toast('Không lưu được đánh giá');
                }
            })();
            return;
        }

        if (el = c('[data-preview-close]') || e.target.id === 'imgPreview') {
            closeImgPreview();
            return;
        }
        if (el = c('[data-zoom]')) {
            if (c('[data-proof-del]')) { /* nút X xóa minh chứng, không mở preview */ }
            else {
                const img = el.querySelector('img');
                if (img && img.src) { openImgPreview(img.src, img.alt); return; }
            }
        }

        // Clerk cập nhật tồn kho
        if (el = c('[data-save-stock]')) {
            const id = el.dataset.saveStock;
            const inp = $(`[data-stock="${id}"]`);
            const val = Number(inp?.value);
            if (!inp || inp.value === '' || val < 0) {
                toast('Số lượng tồn kho không hợp lệ');
                return;
            }
            API.post('api_products.php?action=update_stock', { product_id: Number(id), stock: val })
                .then(async res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không lưu được kho'); return; }
                    PRODUCTS_CACHE = null;
                    await loadProducts();
                    toast('Đã cập nhật tồn kho');
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        // Admin phân quyền User
        if (el = c('[data-save-role]')) {
            const email = el.dataset.saveRole;
            const sel = $(`[data-user-role="${email}"]`);
            if (!email || !sel) return;
            API.post('api_admin.php?action=set_role', { email, role: sel.value })
                .then(res => {
                    if (!res || res.status !== 'success') {
                        toast((res && res.message) || 'Không lưu được quyền');
                        return;
                    }
                    staffUsers = null;
                    if (S.user && S.user.email === email) {
                        S.user.role = sel.value;
                        save();
                    }
                    toast('Đã cập nhật vai trò');
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        // Admin xóa User
        if (el = c('[data-del-user]')) {
            const email = el.dataset.delUser;
            API.post('api_admin.php?action=delete_user', { email })
                .then(res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không xóa được'); return; }
                    staffUsers = null;
                    toast('Đã khóa tài khoản ' + email);
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        // Admin sửa / xóa sản phẩm
        if (el = c('[data-edit-prod]')) {
            editProdId = el.dataset.editProd;
            route();
            return;
        }
        if (c('[data-cancel-edit-prod]')) {
            editProdId = null;
            route();
            return;
        }

        if (el = c('[data-del-prod]')) {
            const id = el.dataset.delProd;
            API.post('api_products.php?action=delete_product', { product_id: Number(id) })
                .then(async res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không xóa được'); return; }
                    if (String(editProdId) === String(id)) editProdId = null;
                    await reloadCatalog();
                    toast('Đã ẩn sản phẩm');
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        // Admin sửa / xóa danh mục
        if (el = c('[data-edit-cat]')) {
            editCatId = el.dataset.editCat;
            route();
            return;
        }
        if (c('[data-cancel-edit-cat]')) {
            editCatId = null;
            route();
            return;
        }

        if (el = c('[data-del-cat]')) {
            const id = el.dataset.delCat;
            API.post('api_products.php?action=delete_category', { slug: id })
                .then(async res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không xóa được'); return; }
                    if (editCatId === id) editCatId = null;
                    await reloadCatalog();
                    toast('Đã ẩn danh mục');
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        // Admin xóa đơn hàng lỗi
        if (el = c('[data-del-order]')) {
            const id = el.dataset.delOrder;
            const cur = (staffOrders || []).find(o => String(o.id) === String(id)) || findOrder(id);
            if (!cur) { toast('Không tìm thấy đơn'); return; }
            API.post('api_orders.php?action=delete', { order_id: cur.order_id || 0, order_code: cur.id })
                .then(res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không xóa được'); return; }
                    staffOrders = null;
                    myOrders = null;
                    toast('Đã xóa đơn hàng ' + id);
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        // Menu dropdown bên Customer
        if (el = c('.has-menu>.n')) {
            const li = el.parentElement, was = li.classList.contains('open');
            $$('.has-menu.open').forEach(m => m.classList.remove('open'));
            if (!was) { li.classList.add('open'); el.setAttribute('aria-expanded', 'true'); }
            return;
        }
        $$('.has-menu.open').forEach(m => m.classList.remove('open'));

        if (c('[data-close]') || c('[data-auth-close]')) { closeAll(); return; }
        if (el = c('[data-auth-tab]')) { setAuthTab(el.dataset.authTab); return; }
        if (el = c('[data-open-auth]')) { openAuth(el.dataset.openAuth || 'login'); return; }
        if (c('[data-checkout]')) {
            if (!requireUser(() => { closeAll(); location.hash = '#/thanh-toan'; })) return;
            closeAll(); location.hash = '#/thanh-toan'; return;
        }
        if (el = c('[data-add]')) {
            const id = +el.dataset.add;
            if (!requireUser(() => addToCart(id, 'M', 1))) return;
            addToCart(id, 'M', 1); return;
        }

        if (el = c('[data-fav]')) {
            const id = +el.dataset.fav;
            const toggle = () => {
                const i = S.favs.indexOf(id);
                if (i < 0) { S.favs.push(id); toast('Đã thêm vào yêu thích'); }
                else S.favs.splice(i, 1);
                save(); counts(); bump($('#favN'));
                if (location.hash.startsWith('#/yeu-thich')) route();
                else $$(`[data-fav="${id}"]`).forEach(b => {
                    const on = S.favs.includes(id);
                    b.classList.toggle('on', on);
                    b.setAttribute('aria-pressed', on);
                });
                const uid = S.user && (S.user.id || S.user.user_id);
                if (uid) {
                    API.post('api_products.php?action=fav_toggle', { user_id: uid, product_id: id })
                        .then(res => { if (!res || res.status !== 'success') toast((res && res.message) || 'Không lưu được yêu thích'); })
                        .catch(() => toast('Không lưu được yêu thích'));
                }
            };
            if (!requireUser(toggle)) return;
            toggle();
            return;
        }

        if (el = c('[data-size]')) { D.size = el.dataset.size; updateDetail(); return; }
        if (el = c('[data-dq]')) {
            const p = byId(D.id);
            const maxS = p ? Number(p.stock ?? 20) : 20;
            D.qty = Math.max(1, Math.min(maxS, D.qty + +el.dataset.dq));
            updateDetail();
            return;
        }
        if (c('[data-addd]')) {
            if (!requireUser(() => addToCart(D.id, D.size, D.qty))) return;
            addToCart(D.id, D.size, D.qty); return;
        }
        if (c('[data-buy]')) {
            if (!requireUser(() => { addToCart(D.id, D.size, D.qty); location.hash = '#/thanh-toan'; })) return;
            addToCart(D.id, D.size, D.qty); location.hash = '#/thanh-toan'; return;
        }

        if (c('[data-del-account]')) {
            if (!S.user) return;
            if (!confirm('Bạn chắc chắn muốn xóa tài khoản? Thao tác này không hoàn tác.')) return;
            const uid = S.user.id || S.user.user_id || 0;
            API.post('api_auth.php?action=delete_account', { user_id: uid })
                .then(res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không xóa được'); return; }
                    S.user = null;
                    S.favs = [];
                    myOrders = null;
                    save();
                    counts();
                    syncRoleChrome();
                    toast('Đã xóa tài khoản');
                    location.hash = '#/';
                    route();
                })
                .catch(() => toast('Không kết nối được server'));
            return;
        }

        if (el = c('[data-inc]')) { changeQty(el.dataset.inc, 1); return; }
        if (el = c('[data-dec]')) { changeQty(el.dataset.dec, -1); return; }
        if (el = c('[data-rm]')) { delete S.cart[el.dataset.rm]; save(); renderDrawer(); return; }
        if (el = c('[data-cinc]')) { changeQty(el.dataset.cinc, 1); refreshSummary(); return; }
        if (el = c('[data-cdec]')) { changeQty(el.dataset.cdec, -1); refreshSummary(); return; }
        if (el = c('[data-crm]')) { delete S.cart[el.dataset.crm]; save(); renderDrawer(); refreshSummary(); return; }

        if (c('[data-capply]')) {
            const v = $('#cin').value.trim().toUpperCase();
            if (COUPONS[v]) { S.coupon = v; save(); refreshSummary(); toast('Đã áp dụng mã ' + v); }
            else toast('Mã giảm giá không hợp lệ');
            return;
        }
        if (c('[data-coff]')) { S.coupon = ''; save(); refreshSummary(); return; }
        if (el = c('[data-coupon]')) { S.coupon = el.dataset.coupon; save(); renderDrawer(); toast('Đã nhận mã ' + S.coupon); return; }

        if (el = c('[data-cancel]')) {
            const id = el.dataset.cancel;
            const cur = findOrder(id);
            if (!cur) { toast('Không tìm thấy đơn hàng'); return; }
            (async () => {
                try {
                    const res = await API.post('api_orders.php?action=cancel', {
                        order_id: cur.order_id || 0,
                        order_code: cur.id,
                        reason: 'Khách hủy'
                    });
                    if (!res || res.status !== 'success') {
                        toast((res && res.message) || 'Không hủy được đơn');
                        return;
                    }
                    const mark = o => String(o.id) === String(cur.id) ? { ...o, cancelled: false, status: 'CancelRequested' } : o;
                    if (Array.isArray(myOrders)) myOrders = myOrders.map(mark);
                    LS.set('bl_orders', orders().map(mark));
                    toast('Đơn chuyển sang chờ xác nhận hủy');
                    route();
                } catch (err) {
                    toast(err.message || 'Không hủy được đơn');
                }
            })();
            return;
        }

        if (el = c('[data-proof-del]')) {
            const id = el.dataset.proofDel;
            const cur = findOrder(id);
            const ticket = ++proofTicket;
            const scrollY = window.scrollY;
            proofDraft = null;
            (async () => {
                try {
                    if (cur && cur.proof) {
                        const res = await API.post('api_orders.php?action=delete_proof', {
                            order_id: cur.order_id || 0,
                            order_code: cur.id
                        });
                        if (!res || res.status !== 'success') {
                            toast((res && res.message) || 'Không xóa được minh chứng');
                            return;
                        }
                        if (Array.isArray(myOrders)) {
                            myOrders = myOrders.map(o => String(o.id) === String(cur.id) ? { ...o, proof: '' } : o);
                        }
                        toast('Đã xóa minh chứng');
                    }

                    if (ticket === proofTicket) route({ keepScroll: true, scrollY });

                } catch (err) {
                    toast(err.message || 'Không xóa được minh chứng');
                }
            })();
            return;
        }

        if (c('[data-logout]')) {
            S.user = null;
            myOrders = null;
            save();
            counts();
            toast('Đã đăng xuất');
            location.hash = '#/tai-khoan';
            route();
            return;
        }
    });

    function pushStaffFind(hashBase, form) {
        const f = form.elements;
        const u = new URLSearchParams();
        ['q', 'cat', 'stock', 'sort', 'role'].forEach(k => {
            if (f[k] && String(f[k].value || '').trim()) u.set(k, String(f[k].value).trim());
        });
        const qs = u.toString();
        location.hash = hashBase + (qs ? '?' + qs : '');
    }

    document.addEventListener('submit', e => {
        const userForm = e.target.closest('form[data-user-form]');
        if (userForm) {
            e.preventDefault();
            const f = userForm.elements;
            const mode = f.mode.value;
            const body = {
                old_email: f.old_email.value,
                email: f.email.value.trim(),
                full_name: f.full_name.value.trim(),
                phone: f.phone.value.trim(),
                address: f.address.value.trim(),
                role: f.role.value,
                password: f.password.value
            };
            const url = mode === 'create' ? 'api_admin.php?action=create_staff' : 'api_admin.php?action=save_user';
            API.post(url, body).then(res => {
                if (!res || res.status !== 'success') { toast((res && res.message) || 'Không lưu được'); return; }
                staffUsers = null;
                closeUserForm();
                toast(mode === 'create' ? 'Đã thêm người dùng' : 'Đã lưu người dùng');
                route();
            }).catch(() => toast('Không kết nối được server'));
            return;
        }
        const form = e.target.closest('form[data-form]');
        if (!form) return;
        e.preventDefault();

        switch (form.dataset.form) {
            case 'checkout': placeOrder(form); break;
            case 'login': doAuth(form, 'login'); break;
            case 'register': doAuth(form, 'register'); break;
            case 'profile': {
                (async () => {
                    if (!validate(form, {
                        pname: rLen(2, 'Vui lòng nhập họ tên'),
                        pemail: rMail
                    })) return;

                    const f = form.elements;
                    const oldEmail = S.user.email;
                    const newEmail = f.pemail.value.trim().toLowerCase();
                    const name = f.pname.value.trim();
                    const phone = f.pphone.value.trim();
                    const address = f.paddr.value.trim();
                    const oldPass = (f.pold.value || '').trim();
                    const newPass = (f.pnew.value || '').trim();
                    const newPass2 = (f.pnew2.value || '').trim();

                    if (newPass || newPass2 || oldPass) {
                        if (!oldPass) { setErr(form, 'pold', 'Nhập mật khẩu hiện tại để đổi mật khẩu'); return; }
                        if (newPass.length < 6) { setErr(form, 'pnew', 'Mật khẩu mới ít nhất 6 ký tự'); return; }
                        if (newPass !== newPass2) { setErr(form, 'pnew2', 'Mật khẩu nhập lại chưa khớp'); return; }
                    }

                    try {
                        const res = await API.post('api_auth.php?action=update_profile', {
                            user_id: S.user.id || S.user.user_id || 0,
                            email_login: oldEmail,
                            full_name: name,
                            phone,
                            address,
                            email: newEmail,
                            old_password: oldPass,
                            new_password: newPass
                        });
                        if (!res || res.status !== 'success') {
                            const msg = (res && res.message) || 'Cập nhật thất bại';
                            if (msg.indexOf('Mật khẩu') >= 0) setErr(form, 'pold', msg);
                            else if (msg.indexOf('Email') >= 0) setErr(form, 'pemail', msg);
                            else toast(msg);
                            return;
                        }
                        const u = res.user || {};
                        S.user = {
                            ...S.user,
                            id: u.id || S.user.id,
                            email: u.email || newEmail,
                            name: u.name || name,
                            full_name: u.full_name || name,
                            phone: u.phone != null ? u.phone : phone,
                            address: u.address != null ? u.address : address,
                            role: u.role || S.user.role || 'customer'
                        };
                        save();
                        toast(newPass ? 'Đã cập nhật tài khoản và mật khẩu' : 'Đã lưu thông tin tài khoản');
                        route();
                    } catch (err) {
                        toast(err.message || 'Không kết nối được server');
                    }
                })();
                break;
            }

            case undefined: break;

            case 'contact': {
                if (!validate(form, { cname: rLen(2, 'Vui lòng nhập họ tên'), cmail: rMail, cmsg: rLen(5, 'Vui lòng nhập nội dung') })) return;
                form.reset();
                toast('Đã gửi lời nhắn. Bloomie sẽ phản hồi sớm.');
                break;
            }
            case 'track-find': {
                const f = form.elements;
                const id = (f.oid.value || '').trim();
                const sort = f.sort ? f.sort.value : '';
                const range = f.range ? f.range.value : '';
                const step = f.step ? f.step.value : '';
                const payf = f.payf ? f.payf.value : '';
                const u = new URLSearchParams();
                if (id) u.set('id', id);
                if (sort) u.set('sort', sort);
                if (range) u.set('range', range);
                if (step) u.set('step', step);
                if (payf) u.set('payf', payf);
                const qs = u.toString();
                location.hash = '#/theo-doi-don' + (qs ? '?' + qs : '');
                break;
            }

            case 'clerk-find': {
                const f = form.elements;
                const u = new URLSearchParams();
                const id = (f.oid.value || '').trim();
                if (id) u.set('id', id);
                if (f.sort && f.sort.value) u.set('sort', f.sort.value);
                if (f.range && f.range.value) u.set('range', f.range.value);
                if (f.step && f.step.value) u.set('step', f.step.value);
                if (f.payf && f.payf.value) u.set('payf', f.payf.value);
                const qs = u.toString();
                location.hash = '#/clerk/orders' + (qs ? '?' + qs : '');
                break;
            }

            case 'admin-find': {
                const f = form.elements;
                const u = new URLSearchParams();
                const id = (f.oid.value || '').trim();
                if (id) u.set('id', id);
                if (f.sort && f.sort.value) u.set('sort', f.sort.value);
                if (f.range && f.range.value) u.set('range', f.range.value);
                if (f.step && f.step.value) u.set('step', f.step.value);
                if (f.payf && f.payf.value) u.set('payf', f.payf.value);
                const qs = u.toString();
                location.hash = '#/admin/orders' + (qs ? '?' + qs : '');
                break;
            }

            case 'clerk-stock':
                pushStaffFind('#/clerk/products', form);
                break;
            case 'admin-prod-find':
                pushStaffFind('#/admin/products', form);
                break;
            case 'admin-cat-find':
                pushStaffFind('#/admin/categories', form);
                break;
            case 'admin-user-find':
                pushStaffFind('#/admin/users', form);
                break;

            case 'admin-prod': {
                if (!validate(form, { pname: rLen(2, 'Nhập tên sản phẩm') })) return;
                const f = form.elements;
                const price = Math.max(10000, Number(f.pprice.value) || 0);
                const stock = Math.max(0, Number(f.pstock.value) || 0);
                API.post('api_products.php?action=save_product', {
                    product_id: Number(f.pid.value) || 0,
                    name: f.pname.value.trim(),
                    category: f.pcat.value,
                    price,
                    stock,
                    image_url: f.pimg.value.trim(),
                    description: f.pdesc.value.trim()
                }).then(async res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không lưu được sản phẩm'); return; }
                    editProdId = null;
                    await reloadCatalog();
                    toast(f.pid.value ? 'Đã cập nhật sản phẩm' : 'Đã thêm sản phẩm mới');
                    route();
                }).catch(() => toast('Không kết nối được server'));
                break;
            }

            case 'admin-cat': {
                if (!validate(form, { cname: rLen(2, 'Nhập tên danh mục') })) return;
                const f = form.elements;
                API.post('api_products.php?action=save_category', {
                    old_slug: f.oldId.value,
                    name: f.cname.value.trim(),
                    description: f.cdesc.value.trim()
                }).then(async res => {
                    if (!res || res.status !== 'success') { toast((res && res.message) || 'Không lưu được danh mục'); return; }
                    editCatId = null;
                    await reloadCatalog();
                    toast(f.oldId.value ? 'Đã cập nhật danh mục' : 'Đã thêm danh mục mới');
                    route();
                }).catch(() => toast('Không kết nối được server'));
                break;
            }
        }
    });

    if (window.jQuery) {
        const box = '#q, .track-find input[name="q"], .track-find input[name="oid"]';
        jQuery(document).on('compositionstart', box, function () {
            this._composing = true;
            clearTimeout(liveTimer);
        });
        jQuery(document).on('compositionend', box, function () {
            this._composing = false;
            const el = this;
            clearTimeout(liveTimer);
            liveTimer = setTimeout(() => runLiveSearch(el), 280);
        });
        jQuery(document).on('input', box, function (e) {
            if (this._composing || (e.originalEvent && e.originalEvent.isComposing)) return;
            const el = this;
            clearTimeout(liveTimer);
            liveTimer = setTimeout(() => runLiveSearch(el), 280);
        });
        jQuery(document).on('change', '.track-find select', function () {
            runLiveSearch(this);
        });
    }

    /* ---------- khởi động ---------- */
    // Load products + categories từ backend trước, rồi mới render
    Promise.all([loadProducts(), loadCategories(), S.user ? refreshFavs() : Promise.resolve()])
        .then(() => {
            renderDrawer();
            route();
        })
        .catch(() => {
            renderDrawer();
            route();
        });
})();