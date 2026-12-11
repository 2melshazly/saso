/* Saso Store — reads products/areas/settings from the Google Sheet (via Apps Script), runs the cart, deposit and WhatsApp checkout. */
(function () {
  'use strict';
  const C = window.SASO_CONFIG || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- category icons (brand's 8 sections) ---------- */
  const ICONS = {
    phone: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8.5h14V12M12 8v12.5"/><path d="M12 8C10 4 6.5 4.5 7.5 7c.4 1 2.5 1 4.5 1zM12 8c2-4 5.5-3.5 4.5-1-.4 1-2.5 1-4.5 1z"/></svg>',
    shirt: '<svg viewBox="0 0 24 24"><path d="M8 3 3.5 6l2 4 2-1V21h9V9l2 1 2-4L16 3a4 4 0 0 1-8 0z"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/></svg>',
    wallet: '<svg viewBox="0 0 24 24"><path d="M4 7.5V18a2 2 0 0 0 2 2h14V8H6a2 2 0 0 1-2-2 2 2 0 0 1 2-2h11v4"/><circle cx="16" cy="14" r="1.2"/></svg>',
    key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16.5 6.5l2.5 2.5M14 9l2 2"/></svg>',
    ring: '<svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="6"/><path d="m9.5 6 2.5 3 2.5-3-1.2-2.5h-2.6z"/></svg>',
    makeup: '<svg viewBox="0 0 24 24"><path d="M8 21h5v-9H8zM9 12V7l3-3v8"/><rect x="15.5" y="13" width="4" height="8" rx="1"/><path d="M16.5 13v-2.5h2V13"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-4.4-9.3-9A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 9.3 6c-2.3 4.6-9.3 9-9.3 9z"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24"><path d="M12 3c.6 4.5 2.5 6.4 7 7-4.5.6-6.4 2.5-7 7-.6-4.5-2.5-6.4-7-7 4.5-.6 6.4-2.5 7-7zM19 16c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5z"/></svg>'
  };
  const BRAND_CATS = [
    { name: 'جرابات', icon: 'phone', alias: ['جرابات موبايل', 'جراب'] },
    { name: 'هدايا', icon: 'gift', alias: ['هديه', 'هدية'] },
    { name: 'لبس', icon: 'shirt', alias: ['ملابس'] },
    { name: 'أدوات منزلية', icon: 'home', alias: ['ادوات منزليه', 'ادوات منزلية', 'أدوات منزليه'] },
    { name: 'محافظ', icon: 'wallet', alias: ['محفظة', 'شنط'] },
    { name: 'ميداليات', icon: 'key', alias: ['ماديات', 'ميدالية'] },
    { name: 'مستلزمات العروسة', icon: 'ring', alias: ['مستلزمات العروسه', 'العروسة'] },
    { name: 'مكياج', icon: 'makeup', alias: ['ميكب', 'ميكاب'] }
  ];
  const normCat = (c) => {
    const t = String(c || '').trim();
    if (S.categories.some((x) => x.name === t)) return t;
    const hit = BRAND_CATS.find((b) => b.name === t || b.alias.includes(t));
    return hit ? hit.name : t || 'أخرى';
  };
  const catIcon = (c) => {
    const sc = S.categories.find((x) => x.name === c);
    const key = sc && ICONS[sc.icon] ? sc.icon : ((BRAND_CATS.find((b) => b.name === c) || {}).icon || 'bag');
    return ICONS[key] || ICONS.bag;
  };

  /* ---------- helpers ---------- */
  const num = (v) => {
    const s = String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.]/g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  };
  const yes = (v) => /^(نعم|اه|آه|ايوه|yes|y|true|1|✓|x)$/i.test(String(v || '').trim());
  const no = (v) => /^(لا|لأ|no|n|false|0|خلصان|نفذ|نفذت)$/i.test(String(v || '').trim());
  const money = (n) => Math.round(n).toLocaleString('en-US') + ' ' + (C.CURRENCY || 'ج.م');
  const imgUrl = (u) => {
    u = String(u || '').trim();
    if (!u) return '';
    const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);
    if (m) return 'https://lh3.googleusercontent.com/d/' + m[1] + '=w1000';
    if (/^https?:\/\//i.test(u)) return u;
    return 'images/' + u.replace(/^\/+/, '');
  };
  const pick = (row, keys) => { for (const k of keys) { if (row[k] != null && String(row[k]).trim() !== '') return String(row[k]).trim(); } return ''; };
  const splitList = (s) => String(s || '').split(/[،,]/).map((x) => x.trim()).filter(Boolean);

  async function fetchCatalog() {
    const url = C.API_URL + (C.API_URL.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 60000);
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error('catalog ' + res.status);
    const data = await res.json();
    if (!data || data.ok === false) throw new Error('catalog error');
    return data;
  }

  /* ---------- state ---------- */
  const S = { products: [], categories: [], areas: [], settings: {}, demo: !C.API_URL, cat: 'all', q: '', sort: 'default', cart: [] };
  const CART_KEY = 'saso-cart-v1';
  try { S.cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch (e) { S.cart = []; }
  const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(S.cart)); } catch (e) {} };

  function toProduct(r, i) {
    const price = num(pick(r, ['السعر', 'السعر بعد الخصم', 'price']));
    const old = num(pick(r, ['السعر قبل الخصم', 'السعر القديم', 'old_price']));
    const main = pick(r, ['الصورة', 'صورة', 'image']);
    const extra = splitList(pick(r, ['صور إضافية', 'صور اضافية', 'images']));
    const optsRaw = pick(r, ['الاختيارات', 'اختيارات', 'options']);
    const options = optsRaw ? optsRaw.split('|').map((g) => {
      const idx = g.indexOf(':') > -1 ? g.indexOf(':') : g.indexOf('：');
      const label = idx > -1 ? g.slice(0, idx).trim() : 'الاختيار';
      const vals = splitList(idx > -1 ? g.slice(idx + 1) : g);
      return { label, vals };
    }).filter((o) => o.vals.length) : [];
    const avail = pick(r, ['متاح', 'available']);
    return {
      id: pick(r, ['كود', 'الكود', 'id']) || String(i + 1),
      name: pick(r, ['الاسم', 'اسم المنتج', 'name']),
      cat: normCat(pick(r, ['القسم', 'category'])),
      price, old: old > price ? old : 0,
      images: [main, ...extra].map(imgUrl).filter(Boolean),
      desc: pick(r, ['الوصف', 'description']),
      available: !no(avail),
      featured: yes(pick(r, ['مميز', 'featured'])),
      badge: pick(r, ['شارة', 'badge']),
      free: yes(pick(r, ['توصيل مجاني', 'free'])),
      hidden: yes(pick(r, ['إخفاء', 'اخفاء', 'hide'])),
      options, order: i
    };
  }

  async function load() {
    let raw;
    try {
      raw = S.demo ? window.SASO_DEMO : await fetchCatalog();
    } catch (e) {
      console.error(e);
      $('#status').textContent = 'مقدرناش نحمّل المنتجات دلوقتي. اتأكدي من النت وجربي تاني، أو كلمينا واتساب.';
      return;
    }
    S.categories = (raw.categories || []).map((c) => ({ name: String(c.name || '').trim(), icon: String(c.icon || '').trim() })).filter((c) => c.name);
    S.products = (raw.products || []).map(toProduct).filter((p) => p.name && p.price > 0 && !p.hidden);
    S.settings = {};
    (raw.settings || []).forEach((r) => { const k = pick(r, ['الإعداد', 'الاعداد', 'key']); if (k) S.settings[k] = pick(r, ['القيمة', 'value']); });
    // area fee = its own cell, else the default "سعر التوصيل" from settings; neither = no delivery there
    const defFee = String(setting('سعر التوصيل', '')).trim();
    S.areas = (raw.areas || []).map((r) => { const own = String(pick(r, ['سعر التوصيل', 'سعر الشحن', 'fee'])).trim(); const f = own !== '' ? own : defFee; return { area: pick(r, ['المنطقة', 'area']), fee: num(f), set: f !== '' }; }).filter((x) => x.area && x.set);
    // refresh cart from the current sheet so old prices or sold-out items never stick
    S.cart = S.cart.filter((l) => S.products.some((p) => p.id === l.id && p.available)).map((l) => {
      const p = S.products.find((x) => x.id === l.id); return Object.assign(l, { free: p.free, name: p.name, price: p.price, img: p.images[0] || '', cat: p.cat });
    });
    saveCart();
    applySettings();
    renderCats(); renderChips(); renderOffers(); renderGrid(); renderCart(); renderFaq();
  }

  /* ---------- settings ---------- */
  const setting = (k, fallback) => (S.settings[k] != null && S.settings[k] !== '' ? S.settings[k] : fallback);
  function waNumber() {
    let n = String(setting('رقم الواتساب', C.WHATSAPP || '')).replace(/\D/g, '');
    if (n.startsWith('0')) n = '2' + n;
    return n;
  }
  function applySettings() {
    const a = setting('شريط الإعلان', '');
    const bar = $('#announce'); bar.textContent = a; bar.hidden = !a;
    const ht = setting('عنوان الواجهة', ''), hl = setting('نص الواجهة', '');
    if (ht) { const h1 = $('.hero-text h1'); h1.textContent = ''; ht.split(/\n|\|/).map((x) => x.trim()).filter(Boolean).forEach((t, i) => { if (i) h1.append(document.createElement('br')); h1.append(t); }); }
    if (hl) $('.hero-text .lead').textContent = hl;
    const display = setting('رقم الواتساب', C.PHONE_DISPLAY || '');
    $('#phoneBig').textContent = display;
    $('#waFloat').href = 'https://wa.me/' + waNumber();
    const fb = setting('فيسبوك', C.FACEBOOK), ig = setting('انستجرام', C.INSTAGRAM), tt = setting('تيك توك', '');
    const s = $('#socials'); s.textContent = '';
    const add = (href, label, svg) => { if (!href || !/^https:\/\//.test(href)) return; const a = document.createElement('a'); a.className = 'social'; a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = svg; a.append(label); s.append(a); };
    add('https://wa.me/' + waNumber(), 'واتساب', '<svg viewBox="0 0 24 24"><path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3L3 21z"/></svg>');
    add(fb, 'فيسبوك', '<svg viewBox="0 0 24 24"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8z"/></svg>');
    add(ig, 'انستجرام', '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/></svg>');
    add(tt, 'تيك توك', '<svg viewBox="0 0 24 24"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.5 2.5 2.3 4.2 5 4.5"/></svg>');
  }

  function renderFaq() {
    const dep = String(setting('العربون', '')).trim(), lead = setting('مدة التنفيذ', ''), fo = freeOver();
    const qa = [
      ['إزاي بدفع؟', dep ? 'بتدفعي عربون ' + dep + ' مقدماً على ' + (payMethods().map((m) => m.v).join(' أو ') || 'الواتساب') + '، والباقي كاش عند الاستلام.' : 'الدفع كاش عند الاستلام.'],
      ['التوصيل لحد فين وبكام؟', 'بنوصّل لمناطق إسكندرية، والسعر بيظهرلك أول ما تختاري منطقتك.' + (fo ? ' والتوصيل مجاني للطلبات فوق ' + money(fo) + '.' : '')],
      ['الطلب بياخد قد إيه؟', lead || 'بنأكد معاكي مدة التنفيذ على الواتساب بعد العربون.'],
      ['سياسة الاستبدال والاسترجاع', setting('سياسة الاستبدال', '')],
      ['مواعيد الشغل', setting('مواعيد الشغل', '')]
    ].filter((x) => x[1]);
    $('#faqList').innerHTML = qa.map((x) => '<details><summary>' + esc(x[0]) + '</summary><p>' + esc(x[1]) + '</p></details>').join('');
    if (lead) $('#leadStep').textContent = lead + '، ويوصلك لحد البيت والباقي عند الاستلام.';
  }

  /* ---------- rendering ---------- */
  const catsInUse = () => {
    const used = new Set(S.products.map((p) => p.cat));
    const base = S.categories.length ? S.categories.map((c) => c.name) : BRAND_CATS.map((b) => b.name);
    const list = base.filter((n) => used.has(n));
    used.forEach((n) => { if (!list.includes(n)) list.push(n); });
    return list;
  };

  function renderCats() {
    const box = $('#cats'); box.textContent = '';
    catsInUse().forEach((c) => {
      const n = S.products.filter((p) => p.cat === c).length;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cat';
      b.innerHTML = '<span class="ic">' + catIcon(c) + '</span><span>' + esc(c) + '<small>' + n + ' منتج</small></span>';
      b.addEventListener('click', () => { setCat(c); $('#products').scrollIntoView(); });
      box.append(b);
    });
  }

  function renderChips() {
    const box = $('#chips'); box.textContent = '';
    ['all', ...catsInUse()].forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.cat = c;
      b.textContent = c === 'all' ? 'الكل' : c;
      b.setAttribute('aria-pressed', String(S.cat === c));
      b.addEventListener('click', () => setCat(c));
      box.append(b);
    });
  }
  function setCat(c) { S.cat = c; $$('#chips .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === c))); renderGrid(); }

  const pct = (p) => (p.old ? Math.round((1 - p.price / p.old) * 100) : 0);

  function card(p) {
    const el = document.createElement('article');
    el.className = 'card';
    const media = p.images[0]
      ? '<img src="' + esc(p.images[0]) + '" alt="' + esc(p.name) + '" loading="lazy" onerror="this.outerHTML=\'<div class=ph>' + catIcon(p.cat).replace(/"/g, '&quot;') + '</div>\'">'
      : '<div class="ph">' + catIcon(p.cat) + '</div>';
    let badges = '';
    if (p.old) badges += '<span class="badge">خصم <bdi>' + pct(p) + '%</bdi></span>';
    if (p.free) badges += '<span class="badge free">توصيل مجاني</span>';
    if (p.badge) badges += '<span class="badge alt' + (p.old ? ' second' : '') + '">' + esc(p.badge) + '</span>';
    el.innerHTML =
      '<button class="card-media" type="button" aria-label="تفاصيل ' + esc(p.name) + '">' + media + badges +
      (p.available ? '' : '<div class="soldout"><span>خلصت</span></div>') + '</button>' +
      '<div class="card-body"><span class="card-cat">' + esc(p.cat) + '</span><h3 class="card-name">' + esc(p.name) + '</h3>' +
      '<div class="price"><span class="now">' + money(p.price) + '</span>' + (p.old ? '<span class="was">' + money(p.old) + '</span>' : '') + '</div>' +
      '<button class="btn add" type="button"' + (p.available ? '' : ' disabled') + '>' + (p.available ? 'أضيفي للسلة' : 'غير متاح حالياً') + '</button></div>';
    $('.card-media', el).addEventListener('click', () => openProduct(p));
    $('.add', el).addEventListener('click', () => (p.options.length ? openProduct(p) : addToCart(p, {}, 1)));
    return el;
  }

  function renderOffers() {
    const list = S.products.filter((p) => p.old && p.available).sort((a, b) => pct(b) - pct(a)).slice(0, 8);
    $('#offers').hidden = !list.length;
    const g = $('#offersGrid'); g.textContent = '';
    list.forEach((p) => g.append(card(p)));
  }

  function renderGrid() {
    const q = S.q.trim().toLowerCase();
    let list = S.products.filter((p) => (S.cat === 'all' || p.cat === S.cat) && (!q || (p.name + ' ' + p.desc + ' ' + p.cat + ' ' + p.id).toLowerCase().includes(q)));
    const avail = (a, b) => (b.available - a.available);
    if (S.sort === 'low') list.sort((a, b) => avail(a, b) || a.price - b.price);
    else if (S.sort === 'high') list.sort((a, b) => avail(a, b) || b.price - a.price);
    else if (S.sort === 'offers') list.sort((a, b) => avail(a, b) || pct(b) - pct(a));
    else list.sort((a, b) => avail(a, b) || (b.featured - a.featured) || a.order - b.order);
    const g = $('#grid'); g.textContent = '';
    list.forEach((p) => g.append(card(p)));
    $('#status').textContent = list.length ? list.length + ' منتج' : (S.products.length ? 'مفيش منتجات مطابقة. جربي كلمة تانية أو قسم تاني.' : 'مفيش منتجات لسه.');
  }

  /* ---------- product modal ---------- */
  function openProduct(p) {
    const sel = {}; let qty = 1; let imgI = 0;
    const body = $('#pmBody');
    const draw = () => {
      const img = p.images[imgI];
      body.innerHTML =
        '<div class="pm-media"><div class="pm-main">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '">' : '<div class="ph">' + catIcon(p.cat) + '</div>') +
        (p.old ? '<span class="badge">خصم <bdi>' + pct(p) + '%</bdi></span>' : '') + '</div>' +
        (p.images.length > 1 ? '<div class="pm-thumbs">' + p.images.map((u, i) => '<button type="button" data-i="' + i + '" aria-pressed="' + (i === imgI) + '" aria-label="صورة ' + (i + 1) + '"><img src="' + esc(u) + '" alt=""></button>').join('') + '</div>' : '') +
        '</div>' +
        '<div class="pm-info"><span class="card-cat">' + esc(p.cat) + ' · كود ' + esc(p.id) + '</span><h2 id="pmTitle">' + esc(p.name) + '</h2>' +
        '<div class="price"><span class="now">' + money(p.price) + '</span>' + (p.old ? '<span class="was">' + money(p.old) + '</span><span class="save">وفّري ' + money(p.old - p.price) + '</span>' : '') + '</div>' +
        (p.desc ? '<p class="pm-desc">' + esc(p.desc) + '</p>' : '') +
        p.options.map((o, oi) => '<div class="opt"><b>' + esc(o.label) + '</b><div class="opt-vals">' + o.vals.map((v) => '<button type="button" data-o="' + oi + '" data-v="' + esc(v) + '" aria-pressed="' + (sel[o.label] === v) + '">' + esc(v) + '</button>').join('') + '</div></div>').join('') +
        '<p class="opt-error" id="optErr"></p>' +
        '<div class="pm-actions"><div class="qty"><button type="button" data-q="1" aria-label="زيادة">+</button><span>' + qty + '</span><button type="button" data-q="-1" aria-label="تقليل">−</button></div>' +
        '<button class="btn" type="button" id="pmAdd"' + (p.available ? '' : ' disabled') + '>' + (p.available ? 'أضيفي للسلة · ' + money(p.price * qty) : 'غير متاح حالياً') + '</button></div>' +
        '<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/' + waNumber() + '?text=' + encodeURIComponent('عايزة أسأل عن: ' + p.name + ' (كود ' + p.id + ')') + '">اسألي عن المنتج واتساب</a></div>';
      $$('[data-i]', body).forEach((b) => b.addEventListener('click', () => { imgI = +b.dataset.i; draw(); }));
      $$('[data-o]', body).forEach((b) => b.addEventListener('click', () => { sel[p.options[+b.dataset.o].label] = b.dataset.v; draw(); }));
      $$('[data-q]', body).forEach((b) => b.addEventListener('click', () => { qty = Math.max(1, Math.min(99, qty + +b.dataset.q)); draw(); }));
      const add = $('#pmAdd');
      if (add) add.addEventListener('click', () => {
        const missing = p.options.filter((o) => !sel[o.label]).map((o) => o.label);
        if (missing.length) { $('#optErr').textContent = 'اختاري ' + missing.join(' و') + ' الأول'; return; }
        addToCart(p, sel, qty); $('#productModal').close();
      });
    };
    draw();
    $('#productModal').showModal();
  }

  /* ---------- cart ---------- */
  const optText = (o) => Object.entries(o || {}).map(([k, v]) => k + ': ' + v).join(' · ');
  const lineKey = (id, o) => id + '|' + optText(o);
  const subtotal = () => S.cart.reduce((s, l) => s + l.price * l.qty, 0);
  const count = () => S.cart.reduce((s, l) => s + l.qty, 0);

  function addToCart(p, opts, qty) {
    const key = lineKey(p.id, opts);
    const ex = S.cart.find((l) => l.key === key);
    if (ex) ex.qty = Math.min(99, ex.qty + qty);
    else S.cart.push({ key, id: p.id, name: p.name, price: p.price, img: p.images[0] || '', cat: p.cat, free: p.free, opts: Object.assign({}, opts), qty });
    saveCart(); renderCart(); toast('اتضاف للسلة: ' + p.name);
    const c = $('#cartCount'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
  }

  function freeOver() { return num(setting('توصيل مجاني فوق', setting('شحن مجاني فوق', ''))); }
  function depositFor(sub) {
    const rule = String(setting('العربون', '')).trim();
    const n = num(rule);
    if (!rule || !(n > 0)) return 0;
    return /[%٪]/.test(rule) ? Math.min(sub, Math.ceil(sub * n / 100)) : Math.min(sub, n);
  }
  function depositLabel() { const r = String(setting('العربون', '')).trim(); return /[%٪]/.test(r) ? 'العربون (' + num(r) + '%)' : 'العربون'; }

  function renderCart() {
    $('#cartCount').textContent = count();
    const body = $('#cartBody'), foot = $('#cartFoot');
    body.textContent = '';
    if (!S.cart.length) {
      body.innerHTML = '<div class="empty"><p>السلة فاضية</p></div>';
      foot.innerHTML = '<button class="btn ghost block" type="button" data-close>كملي تسوق</button>';
      return;
    }
    S.cart.forEach((l) => {
      const row = document.createElement('div'); row.className = 'line';
      row.innerHTML = '<div class="line-img">' + (l.img ? '<img src="' + esc(l.img) + '" alt="">' : '<div class="ph">' + catIcon(l.cat) + '</div>') + '</div>' +
        '<div><div class="line-name">' + esc(l.name) + '</div>' + (optText(l.opts) ? '<div class="line-opt">' + esc(optText(l.opts)) + '</div>' : '') + '<div class="line-opt">' + money(l.price) + '</div></div>' +
        '<div class="line-end"><div class="qty"><button type="button" data-d="1" aria-label="زيادة">+</button><span>' + l.qty + '</span><button type="button" data-d="-1" aria-label="تقليل">−</button></div><button class="remove" type="button">حذف</button></div>';
      $$('[data-d]', row).forEach((b) => b.addEventListener('click', () => { l.qty = Math.max(1, Math.min(99, l.qty + +b.dataset.d)); saveCart(); renderCart(); }));
      $('.remove', row).addEventListener('click', () => { S.cart = S.cart.filter((x) => x !== l); saveCart(); renderCart(); });
      body.append(row);
    });
    const fo = freeOver(), sub = subtotal(), dep = depositFor(sub);
    foot.innerHTML = '<div class="totals"><div class="grand"><span>المجموع</span><span>' + money(sub) + '</span></div>' +
      (dep ? '<div class="dep"><span>' + depositLabel() + ' مقدماً</span><span>' + money(dep) + '</span></div>' : '') + '</div>' +
      (S.cart.some((l) => l.free) ? '<p class="free-note">في طلبك منتج عليه توصيل مجاني</p>' : fo ? '<p class="free-note">' + (sub >= fo ? 'طلبك عليه توصيل مجاني' : 'فاضلك ' + money(fo - sub) + ' وتاخدي توصيل مجاني') + '</p>' : '<p class="free-note" style="color:var(--muted)">التوصيل لكل مناطق إسكندرية</p>') +
      '<button class="btn block" type="button" id="toCheckout">إتمام الطلب</button>';
    $('#toCheckout').addEventListener('click', openCheckout);
  }

  /* ---------- checkout ---------- */
  function payMethods() {
    const list = [];
    const vc = setting('فودافون كاش', ''), ip = setting('انستاباي', '');
    if (vc) list.push({ v: 'فودافون كاش', to: vc });
    if (ip) list.push({ v: 'انستاباي', to: ip });
    return list;
  }
  function deliveryFee() {
    const row = S.areas.find((x) => x.area === $('#coArea').value);
    if (!row) return null;
    const fo = freeOver();
    return S.cart.some((l) => l.free) || (fo && subtotal() >= fo) ? 0 : row.fee;
  }
  function renderSummary() {
    const sub = subtotal(), fee = deliveryFee(), dep = depositFor(sub);
    const total = sub + (fee || 0);
    const lead = setting('مدة التنفيذ', '');
    $('#coSummary').innerHTML = '<div class="totals">' +
      S.cart.map((l) => '<div><span>' + esc(l.name) + (optText(l.opts) ? ' (' + esc(optText(l.opts)) + ')' : '') + ' × ' + l.qty + '</span><span>' + money(l.price * l.qty) + '</span></div>').join('') +
      '<div><span>التوصيل</span><span>' + (fee == null ? 'اختاري المنطقة' : fee ? money(fee) : 'مجاني') + '</span></div>' +
      '<div class="grand"><span>الإجمالي</span><span>' + money(total) + '</span></div>' +
      (dep ? '<div class="dep"><span>' + depositLabel() + ' — يتدفع دلوقتي</span><span>' + money(dep) + '</span></div>' +
        '<div class="rest"><span>الباقي عند الاستلام</span><span>' + (fee == null ? '—' : money(total - dep)) + '</span></div>' : '<div class="rest"><span>الدفع</span><span>كاش عند الاستلام</span></div>') +
      '</div>' + (lead ? '<p class="lead-time">مدة التنفيذ: ' + esc(lead) + '</p>' : '');
    $('#payBox').hidden = !dep || !payMethods().length;
    $('#coHint').textContent = dep ? 'الشغل بيبدأ بعد ما العربون يوصل. بعد التأكيد هتلاقي رقم التحويل وزرار تبعتي بيه الطلب واتساب.' : 'بعد التأكيد هتبعتي الطلب واتساب ونأكد معاكي.';
  }
  function openCheckout() {
    if (!S.cart.length) return;
    $('#cartDrawer').close();
    const sel = $('#coArea'); const prev = sel.value;
    sel.innerHTML = '<option value="">اختاري منطقتك</option>' + S.areas.map((a) => '<option value="' + esc(a.area) + '"' + (a.area === prev ? ' selected' : '') + '>' + esc(a.area) + ' — ' + (a.fee ? money(a.fee) : 'توصيل مجاني') + '</option>').join('');
    const box = $('#payBox'); const cur = (box.querySelector('input:checked') || {}).value;
    box.innerHTML = '<legend>ادفعي العربون عن طريق</legend>' + payMethods().map((m, i) => '<label><input type="radio" name="pay" value="' + esc(m.v) + '"' + ((cur ? cur === m.v : i === 0) ? ' checked' : '') + '>' + esc(m.v) + '</label>').join('');
    try {
      const saved = JSON.parse(localStorage.getItem('saso-customer') || '{}');
      ['name', 'phone', 'address'].forEach((k) => { const el = $('#coForm [name=' + k + ']'); if (saved[k] && !el.value) el.value = saved[k]; });
      if (saved.area && !sel.value && S.areas.some((a) => a.area === saved.area)) sel.value = saved.area;
    } catch (e) {}
    $('#coError').textContent = '';
    renderCoAcct();
    renderSummary();
    $('#checkout').showModal();
  }

  function localOrder(p) {
    const sub = subtotal(), fee = deliveryFee() || 0, dep = depositFor(sub), m = payMethods().find((x) => x.v === p.pay) || payMethods()[0];
    return { id: (S.demo ? 'DEMO-' : 'W-') + Date.now().toString().slice(-5), name: p.name, phone: p.phone, area: p.area, address: p.address, notes: p.notes,
      items: S.cart.map((l) => ({ id: l.id, name: l.name, opts: optText(l.opts), qty: l.qty, price: l.price })),
      subtotal: sub, delivery: fee, total: sub + fee, deposit: dep, remaining: sub + fee - dep, method: dep ? (m ? m.v : 'يتم الاتفاق على الواتساب') : '', to: dep && m ? m.to : '' };
  }

  function waMessage(o) {
    const lines = o.items.map((it, i) => (i + 1) + ') ' + it.name + ' (كود ' + it.id + ')' + (it.opts ? ' — ' + it.opts : '') + '\n   ' + it.qty + ' × ' + money(it.price) + ' = ' + money(it.qty * it.price));
    return ['طلب جديد من الموقع', 'رقم الطلب: ' + o.id, '',
      'الاسم: ' + o.name, 'الموبايل: ' + o.phone, 'العنوان: ' + (C.CITY || 'الإسكندرية') + ' - ' + o.area + ' - ' + o.address, '',
      ...lines, '',
      'المنتجات: ' + money(o.subtotal), 'التوصيل: ' + (o.delivery ? money(o.delivery) : 'مجاني'), 'الإجمالي: ' + money(o.total),
      ...(o.deposit ? ['العربون: ' + money(o.deposit) + ' (' + o.method + ')', 'الباقي عند الاستلام: ' + money(o.remaining), '', 'هبعت صورة تحويل العربون هنا.'] : ['الدفع: كاش عند الاستلام']),
      o.notes ? 'ملاحظات: ' + o.notes : ''].join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  const ERRORS = {
    phone: 'رقم الموبايل مش مظبوط. اكتبيه 11 رقم زي 01xxxxxxxxx',
    area: 'المنطقة دي مش متاحة للتوصيل دلوقتي. اختاري منطقة تانية أو كلمينا واتساب.',
    missing: 'كمّلي البيانات المطلوبة',
    empty: 'السلة فاضية'
  };

  $('#coArea').addEventListener('change', renderSummary);
  $('#coForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
    $$('.invalid', f).forEach((x) => x.classList.remove('invalid'));
    $('#coError').textContent = '';
    const bad = [];
    if (!v('name')) bad.push('name');
    if (!/^(\+?20|0)?1[0125]\d{8}$/.test(v('phone').replace(/[\s-]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) bad.push('phone');
    if (!v('area')) bad.push('area');
    if (!v('address')) bad.push('address');
    if (bad.length) {
      bad.forEach((n) => f.elements[n].classList.add('invalid'));
      $('#coError').textContent = bad.includes('phone') && bad.length === 1 ? ERRORS.phone : 'كمّلي البيانات اللي متعلم عليها بالأحمر';
      f.elements[bad[0]].focus(); return;
    }
    const payload = { name: v('name'), phone: v('phone'), area: v('area'), address: v('address'), notes: v('notes'),
      pay: (f.querySelector('input[name=pay]:checked') || {}).value || '', token: A.token || '',
      items: S.cart.map((l) => ({ id: l.id, name: l.name, opts: optText(l.opts), qty: l.qty })) };
    try { localStorage.setItem('saso-customer', JSON.stringify({ name: payload.name, phone: payload.phone, area: payload.area, address: payload.address })); } catch (e2) {}

    const btn = $('#coSubmit'); btn.disabled = true; btn.textContent = 'بيتسجل…';
    let order = null, warn = '';
    if (!S.demo) {
      let res = null;
      try {
        const r = await fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), redirect: 'follow' });
        res = await r.json();
      } catch (err) { console.warn('order save failed', err); }
      if (res && res.ok) order = res.order;
      else if (res && !res.ok && res.error !== 'server') {
        btn.disabled = false; btn.textContent = 'تأكيد الطلب';
        if (res.error === 'item_unavailable' || res.error === 'item_missing') {
          $('#coError').textContent = 'للأسف «' + (res.name || 'منتج') + '» مبقاش متاح. شيليه من السلة وكمّلي.';
          load();
        } else {
          $('#coError').textContent = ERRORS[res.error] || 'حصلت مشكلة. جربي تاني أو كلمينا واتساب.';
          if (res.error === 'phone') f.elements.phone.classList.add('invalid');
          if (res.error === 'area') f.elements.area.classList.add('invalid');
        }
        return;
      } else warn = 'الطلب متسجلش في السيستم بسبب مشكلة في النت، بس هيوصلنا عادي لما تبعتيه واتساب.';
    }
    if (!order) order = localOrder(payload);
    btn.disabled = false; btn.textContent = 'تأكيد الطلب';

    S.cart = []; saveCart(); renderCart();
    $('#checkout').close();
    $('#doneId').textContent = order.id;
    const box = $('#doneDeposit'); box.textContent = '';
    if (order.deposit) {
      box.innerHTML = '<span>ادفعي العربون عشان نبدأ:</span><span class="amount">' + money(order.deposit) + '</span>' +
        (order.to ? '<span>' + esc(order.method) + ' على:</span><div class="copy-row"><b>' + esc(order.to) + '</b><button type="button" id="copyTo">نسخ</button></div>' : '<span>هنتفق على طريقة الدفع على الواتساب.</span>') +
        '<span>والباقي ' + money(order.remaining) + ' عند الاستلام.</span>';
      const cb = $('#copyTo');
      if (cb) cb.addEventListener('click', async () => { try { await navigator.clipboard.writeText(order.to); cb.textContent = 'اتنسخ'; } catch (err) { const r = document.createRange(); r.selectNodeContents(cb.previousElementSibling); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } });
      $('#doneStep').textContent = 'بعد التحويل، ابعتي الطلب على الواتساب ومعاه صورة التحويل.';
    } else {
      $('#doneStep').textContent = 'آخر خطوة: ابعتي الطلب على الواتساب عشان نأكده معاكي.';
    }
    $('#doneWa').href = 'https://wa.me/' + waNumber() + '?text=' + encodeURIComponent(waMessage(order));
    $('#doneWarn').textContent = warn; $('#doneWarn').hidden = !warn;
    $('#doneModal').showModal();
  });

  /* ---------- misc UI ---------- */
  let tt; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 2200); }
  document.addEventListener('click', (e) => { const c = e.target.closest('[data-close]'); if (c) c.closest('dialog').close(); });
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('#openCart').addEventListener('click', () => { renderCart(); $('#cartDrawer').showModal(); });
  let st; $('#search').addEventListener('input', (e) => { clearTimeout(st); st = setTimeout(() => { S.q = e.target.value; renderGrid(); }, 150); });
  $('#sort').addEventListener('change', (e) => { S.sort = e.target.value; renderGrid(); });
  $('#year').textContent = new Date().getFullYear();
  $('#waFloat').href = 'https://wa.me/' + waNumber();

  /* ---------- customer account (name + phone + password) ---------- */
  const AK = 'saso-session', A = { token: '', name: '', phone: '' };
  try { Object.assign(A, JSON.parse(localStorage.getItem(AK) || '{}')); } catch (e) {}
  const saveA = () => { try { if (A.token) localStorage.setItem(AK, JSON.stringify(A)); else localStorage.removeItem(AK); } catch (e) {} };
  const AERR = { name: 'اكتبي اسمك.', phone: 'رقم الموبايل مش صحيح (مثلاً 01012345678).', pw_short: 'كلمة السر لازم تكون 6 حروف أو أرقام على الأقل.', consent: 'لازم توافقي على التواصل عشان نعمل الحساب.',
    exists: 'الرقم ده عنده حساب بالفعل. سجلي دخول.', auth: 'الرقم أو كلمة السر غلط.', locked: 'محاولات كتير غلط. جربي بعد 15 دقيقة.', server: 'حصلت مشكلة. جربي تاني.' };
  const post = async (body) => {
    try { const r = await fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' }); return await r.json(); }
    catch (e) { return { ok: false, error: 'server' }; }
  };
  const syncAcct = () => { $('#openAcct').hidden = !C.API_URL; $('#acctDot').hidden = !A.token; };
  let acMode = 'login';

  function renderAcct() {
    const b = $('#acBody');
    if (A.token) {
      b.innerHTML = '<h2 id="acTitle">أهلاً ' + esc(A.name) + '</h2><p class="hint" dir="ltr" style="text-align:start">' + esc(A.phone) + '</p>' +
        '<h3 class="ac-h">طلباتي</h3><div class="ac-orders" id="acOrders"><p class="hint">بيحمّل…</p></div>' +
        '<details class="ac-pw"><summary>تغيير كلمة السر</summary><form class="ac-form" id="acPw" novalidate>' +
        '<label>كلمة السر الحالية<input type="password" name="old" autocomplete="current-password"></label>' +
        '<label>كلمة السر الجديدة<input type="password" name="new" autocomplete="new-password"></label>' +
        '<button class="btn block" type="submit">حفظ</button></form></details>' +
        '<p class="form-error" id="acErr" role="alert"></p><button class="btn ghost block" id="acOut" type="button">تسجيل خروج</button>';
      loadMyOrders(); return;
    }
    const reg = acMode === 'register';
    b.innerHTML = '<h2 id="acTitle">حسابي</h2><div class="ac-tabs"><button type="button" data-tab="login" aria-pressed="' + !reg + '">دخول</button><button type="button" data-tab="register" aria-pressed="' + reg + '">حساب جديد</button></div>' +
      '<form class="ac-form" id="' + (reg ? 'acReg' : 'acLogin') + '" novalidate>' +
      (reg ? '<label>الاسم<input name="name" autocomplete="name"></label>' : '') +
      '<label>رقم الموبايل<input name="phone" inputmode="tel" dir="ltr" autocomplete="tel" placeholder="01xxxxxxxxx"></label>' +
      '<label>كلمة السر' + (reg ? ' (6 على الأقل)' : '') + '<input type="password" name="password" autocomplete="' + (reg ? 'new-password' : 'current-password') + '"></label>' +
      (reg ? '<label class="ck"><input type="checkbox" name="consent">بوافق إن Saso Store تتواصل معايا على رقمي بخصوص طلباتي وعروضها.</label>' : '') +
      '<p class="form-error" id="acErr" role="alert"></p><button class="btn block" type="submit">' + (reg ? 'إنشاء الحساب' : 'دخول') + '</button></form>';
  }
  async function loadMyOrders() {
    const box = $('#acOrders'); const r = await post({ action: 'myOrders', token: A.token });
    if (!box) return;
    if (!r.ok) { if (r.error === 'auth') { A.token = ''; saveA(); syncAcct(); renderAcct(); } else box.innerHTML = '<p class="hint">' + AERR.server + '</p>'; return; }
    box.innerHTML = r.orders.length ? r.orders.map((o) => '<div class="ac-order"><div class="top"><span dir="ltr">' + esc(o.id) + '</span><span class="st">' + esc(o.status) + '</span></div><pre>' + esc(o.items) + '</pre><div>الإجمالي ' + money(Number(o.total) || 0) + ' · الباقي عند الاستلام ' + money(Number(o.remaining) || 0) + '</div></div>').join('')
      : '<p class="hint">مفيش طلبات على حسابك لسه. الطلبات اللي بتعمليها وإنتي داخلة بحسابك بتظهر هنا.</p>';
  }
  function afterAuth(r) {
    A.token = r.token; A.name = r.profile.name; A.phone = r.profile.phone; saveA(); syncAcct(); toast('أهلاً ' + A.name);
    if ($('#checkout').open) { $('#acctModal').close(); renderCoAcct(); } else renderAcct();
  }
  function renderCoAcct() {
    const n = $('#coAcct'); n.hidden = !C.API_URL; if (!C.API_URL) return;
    if (A.token) {
      n.innerHTML = 'داخلة بحساب <b>' + esc(A.name) + '</b> ✓';
      $('#coForm [name=name]').value = A.name; $('#coForm [name=phone]').value = A.phone;
    } else n.innerHTML = 'عندك حساب؟ <button type="button" data-open-acct>سجلي دخول</button> وبياناتك تتملى لوحدها وتتابعي طلباتك.';
  }
  const openAcct = (mode) => { if (mode) acMode = mode; renderAcct(); $('#acctModal').showModal(); };
  $('#openAcct').addEventListener('click', () => openAcct());
  document.addEventListener('click', (e) => { if (e.target.closest('[data-open-acct]')) openAcct('login'); });
  $('#acBody').addEventListener('click', async (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { acMode = t.dataset.tab; renderAcct(); return; }
    if (e.target.closest('#acOut')) { const tk = A.token; A.token = ''; A.name = ''; A.phone = ''; acMode = 'login'; saveA(); syncAcct(); post({ action: 'logout', token: tk }); renderAcct(); renderCoAcct(); toast('اتسجل خروجك'); }
  });
  $('#acBody').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, err = $('#acErr'), btn = f.querySelector('button[type=submit]'); err.textContent = '';
    const val = (n) => (f.elements[n] ? f.elements[n].value : '');
    btn.disabled = true;
    let r;
    if (f.id === 'acLogin') r = await post({ action: 'login', phone: val('phone').trim(), password: val('password') });
    else if (f.id === 'acReg') r = await post({ action: 'register', name: val('name').trim(), phone: val('phone').trim(), password: val('password'), consent: f.elements.consent.checked });
    else if (f.id === 'acPw') { r = await post({ action: 'changePassword', token: A.token, oldPassword: val('old'), newPassword: val('new') }); btn.disabled = false; if (r.ok) { f.reset(); toast('اتغيّرت كلمة السر'); } else err.textContent = AERR[r.error] || AERR.server; return; }
    btn.disabled = false;
    if (r && r.ok) afterAuth(r); else err.textContent = AERR[(r || {}).error] || AERR.server;
  });
  syncAcct();
  if (A.token && C.API_URL) post({ action: 'me', token: A.token }).then((r) => { if (r.ok) { A.name = r.profile.name; A.phone = r.profile.phone; saveA(); } else if (r.error === 'auth') { A.token = ''; saveA(); } syncAcct(); });

  load();
})();
