/** Duvar: keşfet sayfası, listeler ve sayfanın iskeleti */
import { $, h, icon, say, cover, firstOf, sized, title, badge, siteName, heart, cuttable, depth } from './arac.js';
import { S, SELF, DEVICES, SCREENS, ACCENTS, target, near, restore, moving } from './durum.js';
import { Feed, FIRST, see, start, sites, siteTitle, konular, keep, id } from './arama.js';
import { slug } from './motor.js';
import { COLORS } from './renk.js';
import { backdrop } from './sahne.js';
import { openWall } from './onizleme.js';
import { KINDS, DISCORD, HOME, usable } from './discord.js';
import { welcome, settings, chooseSite, chooseColor } from './ayarlar.js';

/** Türkçe ad, aranacak İngilizcesi, simge */
const CATEGORIES = [
  ['Öne çıkan', '', 'yildiz'], ['Doğa', 'nature', 'doga'], ['Dağ', 'mountain', 'dag'], ['Deniz', 'ocean', 'deniz'],
  ['Orman', 'forest', 'orman'], ['Uzay', 'space', 'uzay'], ['Şehir', 'city', 'sehir'], ['Gece', 'night', 'gece'],
  ['Hayvan', 'animals', 'hayvan'], ['Araba', 'car', 'araba'], ['Oyun', 'game', 'oyun'], ['Anime', 'anime', 'anime'],
  ['Minimal', 'minimalist', 'minimal'], ['Soyut', 'abstract', 'soyut'], ['Siyah', 'black', 'siyah'],
  ['Çiçek', 'flowers', 'cicek'], ['Futbol', 'football', 'futbol'], ['Kış', 'winter', 'kis'],
];
const TOP = CATEGORIES[0];
const cats = () => (S.discord ? DISCORD : CATEGORIES), top = () => cats()[0];
/** Birkaç arama varken sonuçlar bu kadarlık bölümler hâlinde sırayla dizilir. */
const CHUNK = 12;
const MOST = 6;
const phone = () => innerWidth < 720;

// ── Kutuları kendi oranlarında dizen liste; yalnız ekrana yakın olanlar sayfada durur ──

const grids = [];
class Grid {
  /** [kind]: resimler Discord için mi kesilecek? */
  constructor(box, onEnd = () => {}, kind = () => null) {
    Object.assign(this, { box, onEnd, kind, blocks: [], items: [], alive: new Map(), width: 0, height: 0, blank: 0 });
    new ResizeObserver(() => { if (box.clientWidth && box.clientWidth !== this.width) this.layout(); }).observe(box);
    grids.push(this);
  }

  /** [blocks]: { key, head (başlık elemanını kuran işlev), walls } · [blank]: resimler beklenirken gösterilecek boş kutu sayısı */
  set(blocks, blank = 0) { this.blocks = blocks; this.blank = blank; this.layout(); }
  order = () => this.blocks.flatMap((b) => b.walls);

  layout() {
    const W = (this.width = this.box.clientWidth), t = target(this.kind()), small = phone(), gap = small ? 10 : 14, tall = !(t.kes ? t.kes[0] >= t.kes[1] : t.wide), shape = t.kes ?? [t.w, t.h];
    this.y = t.y;
    if (!W) return;
    const min = t.kes?.[0] === t.kes?.[1] && t.kes ? (small ? 104 : 150) : !tall ? (t.kes?.[1] === 480 ? 300 : 260) : small ? 150 : W > 1100 ? 205 : 172, n = Math.max(!tall && t.kes?.[0] !== t.kes?.[1] ? 1 : !tall && !t.kes ? 1 : 2, Math.floor((W + gap) / (min + gap))), w = (W - gap * (n - 1)) / n;
    const cols = Array(n).fill(0);
    /** Kapak için istenecek genişlik; birkaç sabit değer, hazır küçültülmüşler tekrar kullanılsın diye */
    this.cover = [400, 640, 900].find((x) => x >= w * Math.min(devicePixelRatio || 1, 2.5) * 0.9) ?? 900;
    this.items = [];
    const put = (key, make, x, y, width, height) => this.items.push({ key, make, x, y, w: width, h: height });
    for (const b of this.blocks) {
      if (b.head) {
        const y = Math.max(...cols);
        put(b.key, b.head, 0, y, W, 52);
        cols.fill(y + 56);
      }
      for (const o of b.walls) {
        const c = cols.indexOf(Math.min(...cols)), height = Math.round(t.kes ? (w * shape[1]) / shape[0] : (w * o.h) / o.w);
        put(o, () => this.tile(o), c * (w + gap), cols[c], w, height);
        cols[c] += height + gap;
      }
    }
    for (let i = 0; i < this.blank; i++) {
      const c = cols.indexOf(Math.min(...cols)), height = Math.round((w * shape[1]) / shape[0] * (i % 3 === 1 && !t.kes ? 0.86 : 1));
      put(i, () => h('div.iskelet'), c * (w + gap), cols[c], w, height);
      cols[c] += height + gap;
    }
    this.height = Math.max(0, ...cols);
    this.box.style.height = `${this.height}px`;
    this.paint(true);
  }

  /** Ekranın biraz altı ve üstündekileri sayfaya koyar, uzaktakileri kaldırır; bellek şişmez. */
  paint(moved = false) {
    if (!this.box.clientWidth) return;
    const top = this.box.getBoundingClientRect().top, H = innerHeight, from = -top - H, to = -top + 2.4 * H, alive = new Map();
    for (const it of this.items) {
      if (it.y + it.h < from || it.y > to) continue;
      const old = this.alive.get(it.key), el = old ?? it.make();
      if (!old || moved) Object.assign(el.style, { width: `${it.w}px`, height: `${it.h}px`, transform: `translate(${it.x}px, ${it.y}px)` });
      if (!old) this.box.append(el);
      alive.set(it.key, el);
      this.alive.delete(it.key);
    }
    for (const el of this.alive.values()) {
      const img = el.querySelector('img');
      if (img && !img.complete) { img.onerror = null; img.removeAttribute('src'); }
      el.remove();
    }
    this.alive = alive;
    if (this.items.length && !this.blank && this.height + top < 2.6 * H) this.onEnd();
  }

  tile(o) {
    const img = cover(h('img', { alt: '', draggable: false }), o, this.cover, () => this.lose(o)), name = title(o);
    if (this.y !== undefined) img.style.objectPosition = `50% ${this.y * 100}%`;
    return h('article.kare', null, h('button.ac', { 'aria-label': `${name || 'Duvar kâğıdı'}, ${siteName(o)}`, onclick: () => openWall(o, this.order, this.kind()) }, img),
      name && h('span.ad', null, name), h('span.rozet', null, badge(o)), heart(o));
  }

  /** Açılmayan resim: ekranda görünmüyorsa listeden çıkar, görünüyorsa yeri kaymasın diye boş kutu kalır. */
  lose(o) {
    o.bad = true;
    const el = this.alive.get(o), box = el?.getBoundingClientRect();
    if (box && box.bottom > 0 && box.top < innerHeight) return el.querySelector('.ac').replaceChildren(h('span.bos', null, icon('uzgun', 34)));
    refresh();
  }
}
let framed = false;
addEventListener('scroll', () => {
  if (framed) return;
  framed = true;
  requestAnimationFrame(() => {
    framed = false;
    document.body.classList.toggle('kaydi', scrollY > 24);
    for (const g of grids) g.paint();
  });
}, { passive: true });

// ── Aramalar ──

const visible = () => (S.focus ? [S.focus] : S.feeds);

/** Listeyi baştan kurar. [category]: seçili kategori; arama yapılıyorsa null */
let serial = 0;
function show(feeds, category = null) {
  serial++;
  S.feeds = feeds.map((f) => Object.assign(new Feed(f.label, f.term), S.discord && { home: HOME, usable, gif: S.gif }).begin(target(S.discord), !!S.discord || near(), moving() ? '' : S.site, moving() ? '' : S.color, !!category));
  S.category = category;
  S.focus = null;
  scrollTo(0, 0);
  draw();
  load();
}
export const restart = () => show(S.feeds.length ? S.feeds : [new Feed(top()[0], top()[1])], S.feeds.length ? S.category : top());

/** Keşfet ile Discord ayrı sayfalar gibi durur: her biri kendi aramasını ve yerini hatırlar. */
const pages = {};
function turn(kind) {
  const now = () => JSON.stringify([S.site, S.color, S.device, near(), S.gif]), name = (k) => (k ? 'discord' : 'kesfet');
  if (kind === S.discord) return;
  const other = !kind !== !S.discord;
  if (other) pages[name(S.discord)] = { feeds: S.feeds, category: S.category, focus: S.focus, kind: S.discord, y: scrollY, key: now() };
  S.discord = kind;
  if (kind && S.gif && !KINDS[kind].gif) kind = S.discord = 'profil';
  if (kind) { S.kind = kind; keep.set('discord', kind); }
  frame();
  if (!other) return restart();
  const old = pages[name(kind)];
  if (!old || !old.feeds.length) return show([new Feed(top()[0], top()[1])], top());
  Object.assign(S, { feeds: old.feeds, category: old.category, focus: old.focus });
  if (old.key !== now() || old.kind !== kind) return restart();
  draw();
  scrollTo(0, old.y);
  load();
}

/** Resim ile GIF arasında geçer. */
function motion(on) {
  S.gif = on;
  keep.set('gif', on);
  if (on && !KINDS[S.discord].gif) return turn('profil');
  restart();
}

/** Görünen her aramaya bir bölüm daha ekler. */
function load(ask = false) {
  const feeds = visible();
  // Duran arama kendiliğinden baştan başlamaz; düğmeye basılınca ya da bu arada resim geldiyse sürer.
  for (const f of feeds) if (!f.done && !f.busy && (!f.paused || ask || f.queue.length)) f.more(feeds.length > 1 ? CHUNK : 36, () => { if (S.feeds.includes(f)) refresh(); }).catch(() => {});
}

const lower = (s) => s.toLocaleLowerCase('tr');
function search(text, term) {
  const label = text.trim().replace(/\s+/g, ' ').slice(0, 60), feeds = S.category ? [] : S.feeds;
  if (!label) return;
  $('ara').value = '';
  $('ara').blur();
  suggest();
  const same = feeds.find((f) => lower(f.label) === lower(label));
  if (same) { S.focus = feeds.length > 1 ? same : null; scrollTo(0, 0); return draw(); }
  if (feeds.length >= MOST) return say(`En çok ${MOST} arama yan yana durabilir; önce birini sil.`);
  show([...feeds, new Feed(label, term)]);
}

let ready = false;
/** Cihaz, yön ya da çözünürlük seçildi. */
export function aim(device) {
  S.device = device;
  keep.set('cihaz', device);
  if (!ready) return;
  frame();
  if (S.tab === 'ayarlar') settings();
  restart();
}

/** araba 1-12, dağ 1-12, araba 13-24… Eksik bölümün altı beklenir ki resimler yer değiştirmesin. */
function blocks() {
  const feeds = visible(), all = (f) => f.walls.filter((o) => !o.bad && !f.stars?.includes(o)), out = [];
  if (feeds.length === 1) return [{ key: 'tek', walls: all(feeds[0]) }];
  for (let round = 0; ; round++) {
    let any = false;
    for (const f of feeds) {
      const walls = all(f).slice(round * CHUNK, (round + 1) * CHUNK);
      if (walls.length) {
        any = true;
        out.push({ key: `${f.label}#${round}`, walls, head: () => h('div.baslik', null, h('h2', null, f.label[0].toLocaleUpperCase('tr') + f.label.slice(1)), h('button.yazi', { onclick: () => { S.focus = f; scrollTo(0, 0); draw(); } }, 'Yalnız bunu göster')) });
      }
      if (walls.length < CHUNK - 3 && !f.done) return out;
    }
    if (!any) return out;
  }
}

let waiting = false;
function refresh() {
  if (waiting) return;
  waiting = true;
  setTimeout(() => { waiting = false; draw(); }, 60);
}

let grid, liked;
function draw() {
  const feeds = visible(), busy = feeds.some((f) => f.busy || (!f.steps && !f.paused));
  if (S.discord) kinds(); else hero(S.category === TOP ? S.feeds[0] : null);
  const list = blocks(), empty = !list.some((b) => b.walls.length);
  grid.set(empty ? [] : list, empty && busy ? (target(S.discord).wide ? 9 : 12) : 0);
  tags();
  chips();
  foot(feeds, busy, empty);
  if (S.category !== top() && feeds[0]?.walls[0]) live(feeds[0].walls[0]);
}

function foot(feeds, busy, empty) {
  const none = feeds.filter((f) => f.done && !f.walls.length), offline = none.length && !navigator.onLine;
  const notes = [
    feeds.some((f) => f.walls.some((o) => o.kesik)) && 'Dik resim az olduğu için bazıları yatay resimlerin ortasından ekranına göre kesildi.',
    !S.discord && feeds.some((f) => f.widened) && 'Tam oranda az sonuç olduğu için yakın oranlılar da eklendi; ekranda kenarlarından biraz kesilir.',
    !S.discord && !near() && feeds.some((f) => f.done && !f.widened && f.walls.length) && 'Daha fazlası için yukarıdan “Yakın oranlar”ı aç; o resimler kenarlarından biraz kesilir.',
  ].filter(Boolean);
  $('son').replaceChildren(...[
    busy && !empty && h('div.donen', { role: 'progressbar', 'aria-label': 'Yükleniyor' }),
    ...(offline ? [h('p', null, 'İnternet bağlantısı yok.')] : none.map((f) => h('p', null, S.color && !moving() ? `“${f.label}” için ${lower(COLORS[S.color][0])} resim bulunamadı.` : moving() ? `“${f.label}” için hareketli resim bulunamadı. Başka bir kelime dene ya da “Resim”e geç.` : S.site ? `“${f.label}” ${siteTitle(S.site) ?? 'bu site'} listesinde yok. Bütün sitelerde aramayı dene.` : `“${f.label}” için bu ekrana uygun sonuç yok. Başka bir kelime dene.`))),
    none.length ? (moving() ? null : S.color && !offline ? h('button.dugme', { onclick: () => { S.color = ''; restart(); } }, 'Bütün renklerde ara') : S.site && !offline ? h('button.dugme', { onclick: () => { S.site = ''; restart(); } }, 'Bütün sitelerde ara') : h('button.dugme', { onclick: restart }, 'Tekrar dene')) : null,
    !busy && !offline && feeds.some((f) => f.paused) && h('p', null, empty ? 'Bağlantı yavaş, resimler gelmedi.' : 'Yeni resimler biraz geç geliyor.'),
    !busy && !offline && feeds.some((f) => f.paused) && h('button.dugme', { onclick: () => { load(true); draw(); } }, icon('asagi', 20), 'Daha fazla yükle'),
    !busy && !empty && feeds.every((f) => f.done) && [h('p', null, `Hepsi bu kadar: ${feeds.reduce((n, f) => n + f.walls.length, 0)} resim.`), h('button.dugme', { onclick: () => scrollTo({ top: 0, behavior: 'smooth' }) }, 'Yukarı çık')],
    notes.length && !busy && h('p.soluk', null, notes.join(' ')),
  ].flat().filter(Boolean));
}

// ── Üst çubuk, etiketler ──

const pressed = (on) => ({ 'aria-pressed': !!on });

function suggest() {
  const q = slug($('ara').value), box = $('oneri');
  const hits = q.length < 2 ? [] : konular.filter(([en, t]) => en && (slug(t).startsWith(q) || slug(en).startsWith(q))).slice(0, phone() ? 5 : 7);
  box.hidden = !hits.length;
  box.replaceChildren(...hits.map(([en, t]) => h('button', { type: 'button', onclick: () => search(t, en) }, icon('ara', 19), t, lower(en) !== lower(t) && h('small', null, en))));
}

/** Arama kutusu, cihaz düğmesi ve sekmeler: cihaz değişince yeniden kurulur. */
function frame() {
  const d = S.device, x = DEVICES[d.tur], old = $('ara')?.value ?? '';
  const input = h('input', { id: 'ara', type: 'search', enterKeyHint: 'search', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': 'Ara', oninput: suggest, onfocus: suggest, value: old });
  const part = (on, pick, ...kids) => h('button.bolum', { ...pressed(on), onclick: () => { if (!on) aim({ ...d, ...pick }); } }, ...kids);
  const shape = (tall) => { const i = h('i.ekran'); Object.assign(i.style, { width: tall ? '12px' : '19px', height: tall ? '19px' : '12px' }); return i; };
  $('ust').replaceChildren(...[
    h('form', { role: 'search', onsubmit: (e) => { e.preventDefault(); search(input.value); } },
      h('div.ara.cam', null, h('button.yuvar', { type: 'submit', 'aria-label': 'Ara' }, icon('ara')), input, h('button.yuvar', { id: 'sil', type: 'button', 'aria-label': 'Temizle', onclick: () => { input.value = ''; suggest(); input.focus(); } }, icon('kapat', 20))),
      h('div.oneri', { id: 'oneri', hidden: true })),
    !S.discord && h('div.hedef.cam', null,
      h('button', { 'aria-label': `Cihaz: ${x.ad}. Değiştir`, onclick: () => welcome() }, icon(x.simge, 21), h('span.uzun', null, x.ad), icon('asagi', 18)),
      d.tur === 'tablet' && [part(!d.dikey, { dikey: false }, shape(false), 'Yatay'), part(d.dikey, { dikey: true }, shape(true), 'Dikey')],
      d.tur === 'masaustu' && Object.keys(SCREENS).map((k) => part(d.boy === k, { boy: k }, k)))].filter(Boolean));
  $('sekmeler').hidden = false;
  $('sekmeler').replaceChildren(h('img.logo', { src: 'dosya/logo.svg', alt: 'Duvar' }), ...[['kesfet', 'Keşfet', 'kesfet'], ['discord', 'Discord', 'discord'], ['favoriler', 'Favoriler', 'kalp'], ['ayarlar', 'Ayarlar', 'ayar']].map(([k, label, name]) => {
    const b = h('button', { onclick: () => go(k) }, h('span', null, icon(name, 23)), label);
    b.dataset.sekme = k;
    return b;
  }));
  mark();
}
function mark() {
  const now = S.tab === 'kesfet' && S.discord ? 'discord' : S.tab;
  for (const b of $('sekmeler').querySelectorAll('button')) if (b.dataset.sekme === now) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
}

/** Yüklenirken sayfa sık sık çizilir; içeriği değişmeyen sıraya dokunulmaz ki o an basılan düğme boşa gitmesin. */
const fresh = (box, ...now) => { const key = JSON.stringify(now); return box.drawn !== key && !!(box.drawn = key); };

/** Süren aramalar: “araba + car ×” */
function tags() {
  const box = $('etiketler');
  box.hidden = !!S.category;
  if (S.category) return;
  $('ara').placeholder = 'Bir arama daha ekle: dağ, uzay…';
  if (!fresh(box, S.feeds.map((f) => [f.label, f.term]), S.feeds.indexOf(S.focus), serial)) return;
  const words = (S.focus ?? S.feeds.at(-1)).label;
  box.replaceChildren(...S.feeds.map((f) => h('span.cip.arama', pressed(!S.focus || S.focus === f),
    h('button', { onclick: () => { if (S.feeds.length > 1) { S.focus = S.focus === f ? null : f; scrollTo(0, 0); draw(); load(); } } }, h('b', null, f.label), f.term && lower(f.term) !== lower(f.label) && h('span.ing', null, ` + ${f.term}`)),
    h('button.sil', { 'aria-label': `${f.label} aramasını sil`, onclick: () => { const rest = S.feeds.filter((x) => x !== f); if (rest.length) show(rest); else pick(top()); } }, icon('kapat', 18)))),
  h('a.yazi', { href: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(words + ' wallpaper')}`, target: '_blank', rel: 'noopener noreferrer' }, icon('ac', 17), 'Pinterest’te aç'),
    h('button.yazi', { onclick: () => chooser.click() }, icon('resimekle', 17), 'Pinterest’ten kaydettiğini aç'));
}

function pick(c) { show([new Feed(c[0], c[1])], c); }
function chips() {
  const box = $('konular'), at = box.scrollLeft;
  if (S.category) $('ara').placeholder = 'Ara: araba, dağ, uzay…';
  if (!fresh(box, !!S.discord, S.site, S.color, near(), cats().indexOf(S.category), Object.keys(sites).length, moving())) return;
  const names = Object.fromEntries(cats().map((c) => [c[0], 1]));
  const chip = (on, label, name, onclick, ...more) => h('button.cip' + (label in names ? '' : '.ayar'), { ...pressed(on), onclick }, icon(name, 19), label, ...more);
  box.replaceChildren(...(moving() ? [] : [
    chip(S.site, siteTitle(S.site) ?? `${Object.keys(sites).length} site`, 'site', chooseSite, icon('asagi', 18)),
    S.discord ? '' : chip(near(), 'Yakın oranlar', near() ? 'tamam' : 'oran', () => { near(!near()); restart(); }), 
    chip(S.color, S.color ? COLORS[S.color][0] : 'Renk', 'renk', chooseColor, S.color ? h('i.nokta', { '--nokta': COLORS[S.color][1] }) : icon('asagi', 18)),
    chip(false, 'Kendi resmin', 'resimekle', () => chooser.click()), h('i.ayrac')]),
    ...cats().map((c) => chip(S.category === c, c[0], c[2], () => pick(c))));
  box.scrollLeft = at;
}

// ── Kendi resmin ──

/** Telefondaki ya da bilgisayardaki bir resmi (Pinterest'ten kaydedilen de olur) öteki resimler gibi açar. Resim hiçbir yere gönderilmez. */
let mine = '';
async function openOwn(file) {
  if (!file) return;
  try {
    const p = await createImageBitmap(file), w = p.width, hh = p.height;
    p.close();
    URL.revokeObjectURL(mine);
    mine = URL.createObjectURL(file);
    openWall({ s: 'KENDI', ad: SELF === 'masaustu' ? 'Bilgisayarından' : 'Fotoğraflarından', n: '', t: mine, f: mine, r: '', p: '', w, h: hh, own: file }, () => [], S.discord || null);
  } catch { say('Bu dosya açılamadı. JPG, PNG ya da WebP bir resim seç.', 5000); }
}
const chooser = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { openOwn(chooser.files[0]); chooser.value = ''; } });
document.body.append(chooser);
// Bilgisayarda kopyalanan resim yapıştırılabilir, sürüklenip bırakılabilir.
const pictureOf = (list) => [...(list ?? [])].find((x) => x.type.startsWith('image/'));
addEventListener('paste', (e) => { const f = pictureOf(e.clipboardData?.files); if (f && !depth()) { e.preventDefault(); openOwn(f); } });
addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types ?? [])].includes('Files')) e.preventDefault(); });
addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); if (!depth()) openOwn(pictureOf(e.dataTransfer.files)); });

// ── Öne çıkanların başındaki büyük resimler ──

/** Discord sayfasının başı: neyi değiştirecek? */
function kinds() {
  const box = $('vitrin');
  shown = undefined;
  clearInterval(ticking);
  const now = S.discord + S.gif;
  if (box.kind === now && box.querySelector('.turler')) return;
  box.kind = now;
  const mode = (on, name, label) => h('button', { 'aria-pressed': S.gif === on, onclick: () => { if (S.gif !== on) motion(on); } }, icon(name, 19), label);
  box.replaceChildren(h('div.hareket', null, h('div.dtur', { role: 'group', 'aria-label': 'Resim türü' }, mode(false, 'resim', 'Resim'), mode(true, 'gif', 'GIF')), S.gif && h('small', null, 'Hareketli avatar ve banner’ı Discord yalnızca Nitro ile kullandırıyor.')),
    h('div.turler' + (S.gif ? '.uc' : ''), { role: 'group', 'aria-label': 'Discord’da nerede kullanacaksın?' }, Object.entries(KINDS).filter(([, x]) => !S.gif || x.gif).map(([k, x]) =>
    h('button.tur.cam', { ...pressed(S.discord === k), onclick: () => turn(k) }, h('i.sekil.' + k, { 'aria-hidden': 'true' }), h('span', null, h('b', null, x.ad), h('small', null, `${x.resmi} · ${S.gif ? x.gif.not : x.not}`))))));
}

let shown = null, ticking = 0;
function stars(feed) {
  const ok = (least) => (o) => cuttable(o) && Math.max(o.w, o.h) >= least && !o.bad && title(o), first = FIRST[feed.shape], found = [...feed.walls, ...feed.queue];
  const sharp = found.filter(ok(2400)), all = new Set(sharp.map((o) => o.s)).size > 3 ? sharp : found.filter(ok(1900)), best = all.filter((o) => first.has(o.s)), by = new Map();
  for (const o of best.length >= 12 ? best : all) { const g = by.get(o.s) ?? by.set(o.s, []).get(o.s); if (g.length < 2) g.push(o); }
  // Birkaç siteden karışık, her girişte başka resimler
  const pool = [...by.values()].flat().map((o) => [Math.random(), o]).sort((a, b) => a[0] - b[0]).slice(0, 7).map((x) => x[1]);
  see(pool);
  return pool.length >= 5 ? pool : null;
}
function hero(feed) {
  const box = $('vitrin');
  if (feed && !feed.stars && feed.queue?.length + feed.walls.length > 24) feed.stars = stars(feed);
  const walls = feed?.stars ?? null;
  if (walls === shown) return;
  shown = walls;
  clearInterval(ticking);
  if (!walls) return box.replaceChildren();
  const t = target(), wide = t.wide, dots = h('div.noktalar', { 'aria-hidden': 'true' }, walls.map(() => h('i')));
  const row = h('div.vitrin' + (wide ? '.genis' : ''), null, walls.map((o) => {
    const b = h('button', { 'aria-label': `Öne çıkan: ${title(o)}`, onclick: () => openWall(o, () => walls) },
      firstOf(h('img', { alt: '' }), sized(o, wide ? 1600 : 640), () => { o.bad = true; b.remove(); }),
      h('div.yer', null, wide && h('small', null, 'ÖNE ÇIKAN'), h('strong', null, title(o)), h('span', null, `${badge(o)} · ${siteName(o)}`)));
    if (!wide) b.style.width = `${Math.round((340 * t.w) / t.h)}px`;
    return b;
  }));
  box.replaceChildren(row, wide ? dots : '');
  let at = -1, touched = 0;
  const settle = () => {
    const step = row.children[1] ? row.children[1].offsetLeft - row.children[0].offsetLeft : 1, i = Math.min(walls.length - 1, Math.round(row.scrollLeft / step));
    if (i === at) return;
    at = i;
    [...dots.children].forEach((x, k) => x.classList.toggle('on', k === i));
    if (S.tab === 'kesfet') live(walls[i]);
  };
  row.addEventListener('scroll', () => { clearTimeout(row.later); row.later = setTimeout(settle, 120); }, { passive: true });
  row.addEventListener('pointerdown', () => { touched = Date.now(); });
  settle();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) ticking = setInterval(() => {
    if (document.hidden || depth() || S.tab !== 'kesfet' || scrollY > row.offsetHeight || Date.now() - touched < 12000) return;
    const step = row.children[1]?.offsetLeft - row.children[0]?.offsetLeft, end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 8;
    if (step) row.scrollTo({ left: end ? 0 : (at + 1) * step, behavior: 'smooth' });
  }, 7000);
}

// ── Arka plan ve renk ──

function live(o) { if (S.live !== o) { S.live = o; paint(); } }
export function paint() {
  const [, ...colors] = ACCENTS[S.accent] ?? ACCENTS.nane, style = document.documentElement.style;
  ['--ana', '--iki', '--derin', '--kap', '--acik'].forEach((k, i) => style.setProperty(k, colors[i]));
  document.body.classList.toggle('derin', S.tab !== 'kesfet' || S.scene === 'resim');
  const picture = S.scene === 'resim' ? S.picture && restore(S.picture) : S.live;
  // Canlı gökyüzü için resmin çok küçük hali yeter.
  const wide = picture && Math.min(2560, Math.round(Math.max(innerWidth, (innerHeight * picture.w) / picture.h) * Math.min(devicePixelRatio || 1, 2)));
  backdrop(S.scene, !picture ? [] : S.scene === 'resim' ? (cuttable(picture) ? sized(picture, wide) : [picture.f, picture.t]) : cuttable(picture) ? sized({ ...picture, f: picture.t || picture.f }, 64) : [picture.t || picture.f]);
}
/** Açılan resmi sitenin arka planı yapar. */
export function wear(o) {
  const { s, n, t, f, r, w, h: height, p, z } = o.raw ?? o;
  S.picture = { s, n, t, f, r, w, h: height, p, z, ad: siteName(o) };
  S.scene = 'resim';
  keep.set('resim', S.picture);
  keep.set('sahne', 'resim');
  paint();
  if (S.tab === 'ayarlar') settings();
}
let resized = 0;
addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(() => { paint(); for (const g of grids) g.layout(); }, 200); });

// ── Sekmeler ──

function favorites() {
  const box = $('favoriler');
  if (!S.favorites.length) return box.replaceChildren(h('h1', null, 'Favoriler'), h('div.bosluk.cam', null, icon('kalpbos', 48), h('h2', null, 'Henüz favorin yok'), h('p.soluk', null, 'Beğendiğin resimlerde kalbe dokun, burada toplansın.')));
  if (!liked?.box.isConnected) {
    const list = h('div.liste');
    box.replaceChildren(h('h1', null, 'Favoriler'), list);
    if (liked) grids.splice(grids.indexOf(liked), 1);
    liked = new Grid(list);
  }
  const old = new Map(liked.order().map((o) => [id(o), o]));
  liked.set([{ key: 'favoriler', walls: S.favorites.map((raw) => old.get(id(raw)) ?? restore(raw)) }]);
}
addEventListener('favoriler', () => { if (S.tab === 'favoriler') favorites(); });

const places = {};
function go(name) {
  const tab = name === 'discord' ? 'kesfet' : name, kind = name === 'discord' ? S.kind : null;
  if (tab === S.tab && (tab !== 'kesfet' || !kind === !S.discord)) {
    // Çok aşağıdan dönerken yolun çoğu atlanır, yalnız son kısmı kayarak gelir.
    if (scrollY > 2 * innerHeight) scrollTo(0, 1.5 * innerHeight);
    return scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (tab !== S.tab) {
    places[S.tab] = scrollY;
    S.tab = tab;
    for (const x of ['kesfet', 'favoriler', 'ayarlar']) $(x).hidden = x !== tab;
    if (tab === 'favoriler') { liked?.box.remove(); favorites(); }
    if (tab === 'ayarlar') settings();
    scrollTo(0, tab === 'ayarlar' ? 0 : places[tab] ?? 0);
  }
  if (tab === 'kesfet' && !kind !== !S.discord) turn(kind);
  mark();
  paint();
  for (const g of grids) g.paint();
}

// ── Açılış ──

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && depth()) history.back();
  else if (e.key === '/' && !depth() && S.tab === 'kesfet' && !e.target.closest?.('input')) { e.preventDefault(); $('ara').focus(); }
});
addEventListener('pointerdown', (e) => { const box = $('oneri'); if (box && !box.hidden && !e.target.closest('#ust form')) box.hidden = true; });
// Ana ekrana eklenmiş site kapatılmadan arkada bekler; bir süre sonra dönülünce de yeni resimler gelsin.
const AWAY = 10 * 60000;
let left = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { left = Date.now(); return; }
  if (left && Date.now() - left > AWAY && navigator.onLine && ready && S.category === top() && S.tab === 'kesfet' && !depth() && scrollY < innerHeight) restart();
});
addEventListener('online', () => { if (visible().some((f) => f.done && !f.walls.length)) restart(); });

paint();
if (!S.device) welcome(true);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

async function boot() {
  try {
    await start();
    grid = new Grid($('liste'), load, () => S.discord);
    ready = true;
    // Soru henüz yanıtlanmadıysa aramayı yanıt başlatır.
    if (S.device) { frame(); restart(); }
  } catch {
    $('son').replaceChildren(h('p', null, 'Site listesine ulaşılamadı. İnternetini kontrol edip yeniden dene.'), h('button.dugme', { onclick: () => location.reload() }, 'Yeniden dene'));
  }
}
boot();
