import { auth, db, ADMIN, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDocs, onSnapshot, query, where, orderBy, serverTimestamp } from './firebase.js';
const $ = id => document.getElementById(id), app = $('app');
const say = m => $('msg').textContent = m || '';
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props || {}); e.append(...kids); return e; };
const btn = (t, fn) => el('button', { type: 'button', textContent: t, onclick: async () => { try { say(); await fn(); } catch (e) { say(e.message); } } });
const a = (t, href, className = '') => el('a', { textContent: t, href, className });
const h = t => el('h2', { textContent: t }), p = t => el('p', { textContent: t });
const card = (...k) => el('div', { className: 'card' }, ...k), grid = (...k) => el('div', { className: 'grid' }, ...k);
const input = (placeholder, value = '', type = 'text') => el('input', { placeholder, value, type, ariaLabel: placeholder });
const area = (placeholder, value = '') => el('textarea', { placeholder, value, rows: 4, maxLength: 3000, ariaLabel: placeholder });
const select = (...o) => el('select', {}, ...o.map(t => el('option', { textContent: t })));
const pic = src => src ? el('img', { src, className: 'pic', alt: '' }) : el('div', { className: 'pic', textContent: 'Picture coming soon' });
const money = n => typeof n === 'number' ? 'A$' + n.toFixed(2) : 'Price to be confirmed';

let user = null, admin = false, site = {}, stops = [];
const listen = (ref, fn) => stops.push(onSnapshot(ref, fn, e => say(e.message)));
const login = () => signInWithPopup(auth, new GoogleAuthProvider());
const cart = () => JSON.parse(localStorage.getItem('cart') || '[]');
const setCart = c => localStorage.setItem('cart', JSON.stringify(c));
const products = fn => listen(admin ? collection(db, 'products') : query(collection(db, 'products'), where('visible', '==', true)),
  s => fn(s.docs.map(d => ({ id: d.id, ...d.data() }))));
async function thumb(file) {
  if (!file) return '';
  const b = await createImageBitmap(file), s = Math.min(1, 400 / Math.max(b.width, b.height));
  const c = el('canvas', { width: b.width * s, height: b.height * s }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .7);
}
const productCard = x => card(pic(x.img), el('strong', { textContent: x.name }), p(x.category + ' · ' + money(x.price)), a('View', '#product/' + x.id, 'btn'));
async function placeOrder(data) {
  const r = await addDoc(collection(db, 'orders'), { uid: user.uid, email: user.email, items: [], img: '', ...data,
    status: 'Awaiting Quote', price: null, created: serverTimestamp() });
  location.hash = 'order/' + r.id;
}

const pages = {
  home() {
    const list = grid();
    app.append(el('div', { className: 'hero' }, el('h1', { textContent: site.headline || 'Custom designs, digital products and more' }),
      p(site.intro || '2D art, 3D models, prints and custom design requests.'), a('Shop now', '#shop', 'btn'), a('Request custom design', '#custom', 'btn')),
      h('Featured products'), list, h('How it works'), grid(card('1. Browse or request a design'), card('2. Get a quote and approve it'), card('3. We make and deliver it')));
    products(all => { const f = all.filter(x => x.featured); list.replaceChildren(...f.map(productCard)); if (!f.length) list.textContent = 'No featured products yet.'; });
  },
  shop() {
    const search = input('Search products'), cat = select('All', '2D Designs', '3D Designs', 'Physical Prints', 'Digital Products');
    const sort = select('Name', 'Price: low to high', 'Price: high to low'), list = grid(); let all = [];
    const draw = () => {
      const f = all.filter(x => (cat.value === 'All' || x.category === cat.value) && x.name.toLowerCase().includes(search.value.toLowerCase()));
      f.sort((m, n) => sort.selectedIndex === 0 ? m.name.localeCompare(n.name) : (m.price - n.price) * (sort.selectedIndex === 1 ? 1 : -1));
      list.replaceChildren(...f.map(productCard)); if (!f.length) list.textContent = 'No products yet.';
    };
    search.oninput = cat.onchange = sort.onchange = draw;
    app.append(h('Shop'), search, cat, sort, list);
    products(x => { all = x; draw(); });
  },
  product(id) {
    const box = el('div'); app.append(a('Back to shop', '#shop'), box);
    products(all => {
      const x = all.find(y => y.id === id); if (!x) return box.replaceChildren(p('Product not available.'));
      const qty = input('Quantity', 1, 'number');
      box.replaceChildren(grid(pic(x.img), card(h(x.name), p(money(x.price)), p(x.desc), p(x.details || ''), qty,
        btn('Add to cart', () => { setCart([...cart(), { name: x.name, price: x.price, qty: Math.max(1, parseInt(qty.value) || 1) }].slice(0, 20)); say('Added to cart.'); draw(); }),
        a('Request custom design', '#custom', 'btn'))));
    });
  },
  cart() {
    const c = cart(); app.append(h('Your cart'));
    if (!c.length) return app.append(p('Your cart is empty.'), a('Continue shopping', '#shop', 'btn'));
    app.append(...c.map((i, n) => card(i.qty + ' x ' + i.name + ' · ' + money(i.price * i.qty) + ' ', btn('Remove', () => { c.splice(n, 1); setCart(c); route(); }))),
      p('Estimate before shipping: ' + money(c.reduce((t, i) => t + i.price * i.qty, 0))), a('Checkout', '#checkout', 'btn'), btn('Clear cart', () => { setCart([]); route(); }));
  },
  checkout() {
    const c = cart(), name = input('Full name'), address = area('Delivery address, or write "pickup"'), ok = input('', '', 'checkbox');
    if (!c.length) return app.append(p('Your cart is empty.'));
    app.append(h('Checkout'), card('Demo checkout: no real payment is processed.'), name, address, el('label', {}, ok, ' I accept the terms'), el('br'),
      btn('Send order for confirmation', async () => {
        if (!name.value.trim() || !address.value.trim() || !ok.checked) throw new Error('Fill in your name and address, and accept the terms.');
        await placeOrder({ type: 'shop', items: c, desc: (name.value + '\n' + address.value).slice(0, 3000) }); setCart([]);
      }));
  },
  custom() {
    const kind = select('2D design', '3D design'), desc = area('Describe it: size, colours, style, use, budget, timeframe'), file = input('Reference picture', '', 'file');
    file.accept = 'image/*';
    app.append(h('Request a custom design'), kind, desc, p('Reference picture (optional). For 3D files, paste a share link above.'), file,
      btn('Submit request', async () => {
        if (!desc.value.trim()) throw new Error('Describe what you want.');
        await placeOrder({ type: 'custom', desc: (kind.value + ': ' + desc.value).slice(0, 3000), img: await thumb(file.files[0]) });
      }));
  },
  account() { app.append(h('My account'), card(p(user.displayName || ''), p(user.email), a('My orders and requests', '#orders', 'btn'), a('Cart', '#cart', 'btn'), btn('Sign out', () => signOut(auth)))); },
  orders() {
    const filter = select('All', 'Awaiting Quote', 'Awaiting Payment', 'Paid', 'In Production', 'Ready', 'Shipped', 'Delivered', 'Cancelled');
    const stats = grid(), list = el('div'); let docs = [];
    const draw = () => {
      const f = docs.filter(d => filter.value === 'All' || d.data().status === filter.value);
      list.replaceChildren(...f.map(d => { const o = d.data(); return card(el('strong', { textContent: d.id.slice(0, 6) + ' · ' + o.status }),
        p((admin ? o.email + ' · ' : '') + o.type + ' · ' + money(o.price)), a('Open', '#order/' + d.id, 'btn')); }));
      if (!f.length) list.textContent = 'No orders yet.';
      if (admin) stats.replaceChildren(...['Awaiting Quote', 'Awaiting Payment', 'Paid', 'In Production'].map(s => card(s + ': ' + docs.filter(d => d.data().status === s).length)));
    };
    filter.onchange = draw;
    app.append(h(admin ? 'Admin: orders and requests' : 'My orders'), stats, filter, list);
    listen(admin ? collection(db, 'orders') : query(collection(db, 'orders'), where('uid', '==', user.uid)), s => {
      docs = [...s.docs].sort((m, n) => (n.data().created?.seconds || 9e9) - (m.data().created?.seconds || 9e9)); draw(); });
  },
  order(id) {
    const ref = doc(db, 'orders', id), msgs = collection(ref, 'messages'), info = el('div'), chat = el('div'), text = input('Message');
    text.maxLength = 1000;
    const send = btn('Send', async () => { const t = text.value.trim(); if (!t) return; text.value = ''; await addDoc(msgs, { uid: user.uid, text: t, at: serverTimestamp() }); });
    text.onkeydown = e => { if (e.key === 'Enter') send.click(); };
    app.append(a('Back to orders', '#orders'), info, h('Messages'), chat, text, send);
    listen(ref, s => {
      const o = s.data(); if (!o) return info.replaceChildren(p('This order was deleted.'));
      const set = d => updateDoc(ref, d), open = ['Awaiting Quote', 'Awaiting Payment'].includes(o.status);
      const box = card(h(o.status), p(o.email + ' · ' + money(o.price)), ...o.items.map(i => p(i.qty + ' x ' + i.name + ' (' + money(i.price) + ' each)')), p(o.desc), ...(o.img ? [pic(o.img)] : []));
      if (admin) {
        const price = input('Total including shipping', o.price || '', 'number');
        if (open) box.append(price, btn('Send quote', () => set({ status: 'Awaiting Payment', price: Number(price.value) })), btn('Cancel order', () => set({ status: 'Cancelled' })));
        const next = { Paid: 'In Production', 'In Production': 'Ready', Ready: 'Shipped', Shipped: 'Delivered' }[o.status];
        if (next) box.append(btn('Mark ' + next, () => set({ status: next })));
        if (open || o.status === 'Cancelled') box.append(btn('Delete', async () => {
          if (!confirm('Delete this order?')) return;
          await Promise.all((await getDocs(msgs)).docs.map(m => deleteDoc(m.ref))); await deleteDoc(ref); location.hash = 'orders';
        }));
      } else if (open) {
        const change = area('Change your request', o.desc);
        box.append(change, btn('Save change', () => set({ desc: change.value, status: 'Awaiting Quote', price: null })), btn('Cancel order', () => set({ status: 'Cancelled' })));
        if (o.status === 'Awaiting Payment') box.append(card(p('Demo checkout: no real payment is processed.'), btn('Confirm and demo pay', () => set({ status: 'Paid', price: o.price }))));
      }
      info.replaceChildren(box);
    });
    listen(query(msgs, orderBy('at')), s => chat.replaceChildren(...s.docs.map(m => card((m.data().uid === user.uid ? 'You: ' : admin ? 'Customer: ' : 'Yacob Digital: ') + m.data().text))));
  },
  products() {
    if (!admin) return app.append(p('Not allowed.'));
    const name = input('Name'), cat = select('2D Designs', '3D Designs', 'Physical Prints', 'Digital Products'), price = input('Price A$', '', 'number');
    const desc = area('Description'), details = area('Size, materials, colours, production time'), file = input('Picture', '', 'file');
    const vis = input('', '', 'checkbox'), feat = input('', '', 'checkbox'), list = grid(); let edit = null;
    file.accept = 'image/*'; vis.checked = true;
    app.append(h('Admin: products'), card(name, cat, price, desc, details, file, el('label', {}, vis, ' Visible '), el('label', {}, feat, ' Featured'), el('br'),
      btn('Save product', async () => {
        if (!name.value.trim() || !(Number(price.value) >= 0)) throw new Error('Add a name and price.');
        const data = { name: name.value.trim(), category: cat.value, price: Number(price.value), desc: desc.value, details: details.value, visible: vis.checked, featured: feat.checked };
        if (file.files[0]) data.img = await thumb(file.files[0]);
        edit ? await updateDoc(doc(db, 'products', edit), data) : await addDoc(collection(db, 'products'), { img: '', ...data });
        route(); say('Saved.');
      }), btn('New product', route)), list);
    products(all => list.replaceChildren(...all.map(x => card(pic(x.img), p(x.name + (x.visible ? '' : ' (hidden)')),
      btn('Edit', () => { edit = x.id; name.value = x.name; cat.value = x.category; price.value = x.price; desc.value = x.desc; details.value = x.details; vis.checked = x.visible; feat.checked = x.featured; scrollTo(0, 0); }),
      btn('Delete', async () => { if (confirm('Delete ' + x.name + '?')) await deleteDoc(doc(db, 'products', x.id)); })))));
  },
  content() {
    if (!admin) return app.append(p('Not allowed.'));
    const keys = { headline: 'Home headline', intro: 'Home introduction', about: 'About', contact: 'Contact details', faq: 'FAQ', policies: 'Terms, privacy, refunds and shipping' };
    const f = Object.entries(keys).map(([k, label]) => [k, area(label, site[k] || '')]);
    app.append(h('Admin: website text'), ...f.flatMap(([k, t]) => [p(keys[k]), t]),
      btn('Save changes', async () => { await setDoc(doc(db, 'content', 'site'), Object.fromEntries(f.map(([k, t]) => [k, t.value]))); say('Saved.'); }));
  },
};
for (const [key, title] of [['about', 'About'], ['contact', 'Contact'], ['faq', 'FAQ'], ['policies', 'Policies']])
  pages[key] = () => app.append(h(title), el('p', { textContent: site[key] || 'Coming soon.', style: 'white-space:pre-wrap' }));

function draw() {
  const links = admin ? [['Orders', 'orders'], ['Products', 'products'], ['Content', 'content'], ['View shop', 'shop']]
    : [['Home', 'home'], ['Shop', 'shop'], ['Custom design', 'custom'], ['Cart (' + cart().length + ')', 'cart'], ['My orders', 'orders']];
  $('nav').replaceChildren(el('b', { textContent: 'Yacob Digital' }), ...links.map(([t, x]) => a(t, '#' + x)), user ? a('Account', '#account') : btn('Sign in with Google', login));
}
function route() {
  stops.forEach(s => s()); stops = []; say(); app.replaceChildren(); draw();
  const [name, id] = (location.hash.slice(1) || (admin ? 'orders' : 'home')).split('/');
  if (!user && ['custom', 'checkout', 'account', 'orders', 'order'].includes(name)) return app.append(p('Sign in to continue.'), btn('Sign in with Google', login));
  (pages[name] || pages.home)(id);
}
$('foot').append(...['about', 'contact', 'faq', 'policies'].map(k => a(k === 'faq' ? 'FAQ' : k[0].toUpperCase() + k.slice(1), '#' + k)));
let ready = false;
onSnapshot(doc(db, 'content', 'site'), s => { site = s.data() || {}; if (ready && ['', '#home', '#about', '#contact', '#faq', '#policies'].includes(location.hash)) route(); });
onAuthStateChanged(auth, u => { user = u; admin = !!u && u.email === ADMIN && u.emailVerified; ready = true; route(); });
addEventListener('hashchange', route);