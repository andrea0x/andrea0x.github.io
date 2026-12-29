/** Discord bölümü: banner ve avatar ölçüleri, Discord'daki gibi önizleme, yerini ayarlayıp kesme */
import { h, title, cover, cuttable } from './arac.js';
import { sites, keep } from './arama.js';
import { slug, Target, shrink, moves } from './motor.js';

/**
 * boy: kaydedilen dosya (Discord'un istediğinin iki katına kadar; küçültünce net kalır) · resmi: Discord'un önerdiği ölçü
 * y: kesilen parçanın başlangıç yeri (0 üst, 1 alt) · gif: hareketlisinin denenecek boyutları (dosya sınırı aşılırsa küçüğü); yoksa Discord hareketli kabul etmiyor
 */
export const KINDS = {
  profil: { ad: 'Profil banner’ı', kisa: 'Profil', boy: [1360, 480], resmi: '680×240', not: 'Nitro gerekir', y: 0.4, gif: { not: 'Nitro gerekir', boy: [[680, 240], [510, 180]] } },
  avatar: { ad: 'Avatar', kisa: 'Avatar', boy: [1024, 1024], resmi: 'Kare', not: 'Herkes kullanabilir', y: 0.14, gif: { not: 'Hareketlisi Nitro ister', boy: [[480, 480], [320, 320], [256, 256]] } },
  sunucu: { ad: 'Sunucu banner’ı', kisa: 'Sunucu', boy: [1920, 1080], resmi: '960×540', not: 'Sunucu takviyesi: seviye 2', y: 0.5, gif: { not: 'Hareketlisi: takviye seviye 3', boy: [[960, 540], [640, 360], [480, 270]] } },
  davet: { ad: 'Davet arka planı', kisa: 'Davet', boy: [1920, 1080], resmi: '1920×1080', not: 'Sunucu takviyesi: seviye 1', y: 0.5 },
};
const PLACE = {
  profil: 'Discord’da: Ayarlar → Profil → Banner’ı değiştir', avatar: 'Discord’da: Ayarlar → Profil → Avatarı değiştir. Sunucu simgesi de yapabilirsin.',
  sunucu: 'Discord’da: Sunucu ayarları → sunucu banner’ı', davet: 'Discord’da: Sunucu ayarları → davet arka planı',
};
export const placeOf = (kind) => PLACE[kind];

/** Resimlerin aranacağı oran geniş tutulur: nasıl olsa seçilen parça kesiliyor. */
export function frameOf(kind, gif = false) {
  const moving = gif && KINDS[kind].gif;
  const t = moving ? (kind === 'avatar' ? new Target(480, 480, [280, 200], [0.55, 1.85]) : new Target(...moving.boy[0], [440, kind === 'profil' ? 150 : 240], [1.25, kind === 'profil' ? 6 : 2.6])) : kind === 'avatar' ? new Target(1080, 1920, [1000, 900], [0.4, 1]) : kind === 'profil' ? new Target(1920, 1080, [1360, 700], [1.25, 4]) : new Target(1920, 1080, [1600, 900], [1.4, 2.4]);
  return Object.assign(t, { kes: moving ? moving.boy[0] : KINDS[kind].boy, y: KINDS[kind].y });
}
/** Tarayıcıda kesilebilen resimler */
export const usable = (o) => cuttable(o) || !!sites[o.s]?.dosya;

export const DISCORD = [
  ['Öne çıkan', '', 'yildiz'], ['Anime', 'anime', 'anime'], ['Estetik', 'aesthetic', 'cicek'], ['Karanlık', 'dark', 'gece'], ['Neon', 'neon', 'renk'],
  ['Cyberpunk', 'cyberpunk', 'sehir'], ['Oyun', 'game', 'oyun'], ['Lofi', 'lofi', 'saat'], ['Piksel', 'pixel art', 'resim'], ['Vaporwave', 'vaporwave', 'sahne'],
  ['Galaksi', 'galaxy', 'uzay'], ['Samuray', 'samurai', 'yildiz'], ['Kurt', 'wolf', 'hayvan'], ['Ejderha', 'dragon', 'hayvan'], ['Sakura', 'sakura', 'cicek'],
  ['Araba', 'car', 'araba'], ['Mor', 'purple', 'renk'], ['Siyah', 'black', 'siyah'], ['Kurukafa', 'skull', 'soyut'], ['Tatlı', 'cute', 'kalpbos'], ['Doğa', 'nature', 'doga'], ['Futbol', 'football', 'futbol'],
];
/** Öne çıkanların toplandığı konular */
export const HOME = DISCORD.slice(1, -3).map((c) => c[1]).concat(['manga', 'ninja', 'japan', 'night', 'abstract', 'space', 'demon', 'fantasy', 'sunset', 'gradient']);

/** Discord'un avatar ve banner dosya sınırı 10 MB; biraz altında kalınır. */
const LIMIT = 9.5e6;

/** Son yerleştirilen avatar ve banner: biri seçilirken öteki de profilde görünür, takım uyumu belli olur. */
let last = null;
const remember = (kind, canvas) => {
  const small = h('canvas', kind === 'avatar' ? { width: 256, height: 256 } : { width: 680, height: 240 });
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  last[kind] = small.toDataURL('image/jpeg', 0.85);
  keep.set('dtakim', last);
};

/** Küçük kutuda gösterilecek son avatar ya da banner: resimse kendisi, GIF'se oynayan hali aynı yerinden */
const kept = (x) => {
  if (typeof x === 'string') return h('img', { src: x, alt: '' });
  const img = h('img.oynar', { src: x.t, alt: '', referrerPolicy: 'no-referrer' });
  place(img, x.yer);
  return h('span.mini', null, img);
};
/** [yer]: sol, üst, en, boy; kutunun yüzdesi olarak */
const place = (img, yer) => ['left', 'top', 'width', 'height'].forEach((k, i) => { img.style[k] = `${yer[i]}%`; });

/** Kesilecek resim: başka siteden okunabilen kopyası. Okunamazsa null */
async function source(o) {
  try {
    if (cuttable(o)) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.src = `https://wsrv.nl/?w=2560&we&output=jpg&q=92&url=${encodeURIComponent(o.f)}`;
      await img.decode();
      return [img, img.naturalWidth, img.naturalHeight];
    }
    if (sites[o.s]?.dosya) {
      const r = await fetch(o.f, { referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error(r.status);
      const img = await createImageBitmap(await r.blob());
      return [img, img.width, img.height];
    }
  } catch { /* aşağıda null */ }
  return null;
}

/**
 * Kesilecek parçanın başlangıç yeri: resmin en ayrıntılı, en renkli bölümü (yüz, karakter, araba) kutuda kalsın.
 * Yalnız taşan yönde aranır; belirgin bir fark yoksa her zamanki yer ([y]) kalır.
 */
function focusOf(img, iw, ih, W, H, y) {
  const w = 96, hh = Math.max(8, Math.round((96 * ih) / iw)), pen = h('canvas', { width: w, height: hh }).getContext('2d', { willReadFrequently: true });
  pen.drawImage(img, 0, 0, w, hh);
  const d = pen.getImageData(0, 0, w, hh).data, tall = iw / ih < W / H, n = tall ? hh : w, lines = new Float64Array(n);
  const light = (i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
  for (let b = 1; b < hh - 1; b++) for (let a = 1; a < w - 1; a++) {
    const i = 4 * (b * w + a), rough = Math.abs(light(i + 4) - light(i - 4)) + Math.abs(light(i + 4 * w) - light(i - 4 * w));
    const color = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]), other = tall ? a / w : b / hh;
    // Kenarlardaki ayrıntı ortadakinden az sayılır.
    lines[tall ? b : a] += (rough + 0.25 * color) * (1 - Math.abs(other - 0.5));
  }
  const size = Math.max(1, Math.round(tall ? (w * H) / W : (hh * W) / H)), room = n - size, usual = tall ? y : 0.5;
  if (room < 1) return { x: 0.5, y };
  const sum = (from) => { let t = 0; for (let i = from; i < from + size; i++) t += lines[i]; return t; };
  const base = sum(Math.round(room * usual));
  let best = base * 1.08, at = usual;
  for (let i = 0; i <= room; i++) { const p = i / room, t = sum(i) * (1 - 0.12 * Math.abs(p - usual)); if (t > best) { best = t; at = p; } }
  return tall ? { x: 0.5, y: at } : { x: at, y };
}

/** { el, slider, ready, file() }: Discord'daki görünümü, yakınlaştırma çubuğu ve kaydedilecek dosya */
export function mock(o, kind) {
  last ??= keep.get('dtakim', {});
  const k = KINDS[kind], [W, H] = o.gif ? k.gif.boy[0] : k.boy, canvas = h('canvas', { width: W, height: H }), pen = canvas.getContext('2d');
  const first = cover(h('img', { alt: '' }), o, 900);
  first.style.objectPosition = `50% ${k.y * 100}%`;
  // GIF çizilmez, kendisi oynar: aynı resim her kutuda yerine göre büyütülüp kaydırılır.
  const light = o.gif && (o.t.startsWith('https://wsrv.nl') ? moves(o.f, Math.min(o.w, 640)) : o.t), play = () => h('img.oynar', { alt: '', src: light, referrerPolicy: 'no-referrer', draggable: false }), big = o.gif && play();
  const hold = h('div.tutmac', { '--oran': `${W} / ${H}` }, first, o.gif ? big : canvas);
  const at = { x: 0.5, y: k.y, zoom: 1 };
  /** Aynı resmin küçük görünümleri (sohbet, üye listesi) */
  const copies = [];
  let img = null, wait = 0, saving = 0;
  const free = () => { const s = Math.max(W / img[1], H / img[2]) * at.zoom; return [W - img[1] * s, H - img[2] * s, s]; };
  const paint = () => {
    wait = 0;
    const [x, y, s] = free();
    if (o.gif) {
      const yer = [x * at.x / W, y * at.y / H, img[1] * s / W, img[2] * s / H].map((v) => +(v * 100).toFixed(2));
      for (const c of [big, ...copies]) place(c, yer);
      clearTimeout(saving);
      if (kind !== 'sunucu') saving = setTimeout(() => { last[kind] = { t: light, yer }; keep.set('dtakim', last); }, 400);
      return;
    }
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(img[0], x * at.x, y * at.y, img[1] * s, img[2] * s);
    for (const c of copies) { const p = c.getContext('2d'); p.imageSmoothingQuality = 'high'; p.drawImage(canvas, 0, 0, c.width, c.height); }
    clearTimeout(saving);
    if (kind === 'avatar' || kind === 'profil') saving = setTimeout(() => remember(kind, canvas), 400);
  };
  const later = () => { if (img) wait ||= requestAnimationFrame(paint); };
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const zoom = (v) => { at.zoom = Math.min(3, Math.max(1, v)); slider.value = at.zoom; later(); };
  const slider = h('input.yakinlik', { type: 'range', min: 1, max: 3, step: 0.01, value: 1, disabled: true, 'aria-label': 'Yakınlaştır', oninput: () => zoom(+slider.value) });

  const line = (w, cls = '') => h('i.cizgi' + cls, { '--en': `${w}%` });
  const letter = () => h('span.harf', null, (keep.get('dad', '') || 'S')[0].toLocaleUpperCase('tr'));
  /** Avatarın küçük hali: seçiliyorsa canlı, değilse son yerleştirilen */
  const face = (px) => {
    if (kind === 'avatar' && o.gif) { const c = play(); copies.push(c); return h('span.mini', null, c); }
    if (kind === 'avatar') { const c = h('canvas', { width: px * 3, height: px * 3 }); copies.push(c); return c; }
    return last.avatar ? kept(last.avatar) : letter();
  };
  const names = [];
  const who = (tag) => { const el = h(tag, null, keep.get('dad', '') || 'Senin adın'); names.push(el); return el; };
  const input = h('input.dad', { type: 'text', maxLength: 32, value: keep.get('dad', ''), placeholder: 'Adını yaz', 'aria-label': 'Önizlemede görünecek adın', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done',
    oninput: () => { keep.set('dad', input.value.trim()); for (const n of names) n.textContent = input.value.trim() || 'Senin adın'; }, onkeydown: (e) => { if (e.key === 'Enter') input.blur(); } });
  // Ölçüler Discord'un profil penceresinden: 300 genişlikte 105 banner, 80 avatar, 6 çerçeve
  const profile = () => h('div.dkart.dprofil', null,
    kind === 'profil' ? hold : h('div.dbos', null, last.profil && kept(last.profil)),
    h('div.yuz', null, kind === 'avatar' ? hold : face(110), h('i.durum')),
    h('div.dyazi', null, input, h('small', null, 'kullanıcı adın'), h('div.dkutu', null, line(38, '.koyu2'), line(92), line(64))));
  const chat = () => h('div.dkart.dsohbet', null, h('div.dyuz', null, face(44)), h('div', null, h('p', null, who('b'), h('small', null, 'bugün 21.04')), h('span', null, kind === 'avatar' ? 'Yeni pp nasıl olmuş?' : 'Yeni banner nasıl olmuş?')));
  const el = h('div.discord.' + kind, null, ...{
    profil: () => [profile(), chat()],
    avatar: () => [profile(), chat()],
    sunucu: () => [h('div.dkart.dsunucu', null, h('div.dsol', null, h('div.dyuz.sec', null, face(48)), h('i'), h('i'), h('i')), h('div', null, h('div.dust', null, hold, h('b', null, 'Sunucunun adı')), h('div.dkanal', null, ...['genel', 'sohbet', 'oyun', 'resimler'].map((x, i) => h('span' + (i === 1 ? '.sec' : ''), null, h('em', null, '#'), x)))))],
    davet: () => [h('div.dkart', null, h('div.dust', null, hold, h('div.ddavet', null, h('div.dyuz', null, face(48)), h('small', null, 'Bir sunucuya davet edildin'), h('b', null, 'Sunucunun adı'), h('span', null, h('i.durum'), '128 çevrim içi'), h('em', null, 'Daveti kabul et'))))],
  }[kind]());

  // Tek parmak ya da fare: kaydır · iki parmak ya da tekerlek: yakınlaştır
  // Avatar küçük durduğu için kartın her yerinden kaydırılabilir.
  const area = kind === 'avatar' ? el.firstChild : hold;
  area.classList.add('kayar');
  const fingers = new Map();
  let gap = 0;
  area.addEventListener('pointerdown', (e) => { if (e.target.closest('input')) return; area.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  area.addEventListener('pointermove', (e) => {
    const old = fingers.get(e.pointerId);
    if (!old || !img) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) zoom(at.zoom * now / gap);
      gap = now;
      return;
    }
    const [x, y] = free(), scale = W / hold.clientWidth;
    if (x < -1) at.x = clamp(at.x + (e.clientX - old[0]) * scale / x);
    if (y < -1) at.y = clamp(at.y + (e.clientY - old[1]) * scale / y);
    later();
  });
  for (const x of ['pointerup', 'pointercancel']) area.addEventListener(x, (e) => { fingers.delete(e.pointerId); gap = 0; });
  area.addEventListener('wheel', (e) => { e.preventDefault(); zoom(at.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });

  /** Hareketli resim: boyutu listede yazar, neresinin görüneceğine ilk karesinden bakılır. */
  const film = async () => {
    const still = h('img', { crossOrigin: 'anonymous', referrerPolicy: 'no-referrer', src: shrink(o.f, 240) }), look = still.decode().then(() => still, () => null);
    img = [big, o.w, o.h];
    paint();
    try { await big.decode(); } catch { big.src = o.f; try { await big.decode(); } catch { img = null; return null; } }
    const frame = await Promise.race([look, new Promise((ok) => setTimeout(ok, 2500, null))]);
    try { if (frame && at.x === 0.5 && at.y === k.y) Object.assign(at, focusOf(frame, o.w, o.h, W, H, k.y)); } catch { /* olağan yerinde kalır */ }
    paint();
    big.classList.add('geldi');
    slider.disabled = false;
    return true;
  };
  /** Son hazırlanan GIF: yeri değişmediyse ikinci dokunuşta beklenmez. */
  let made = { url: '' };
  const cutFilm = async () => {
    const [x, y, s] = free(), cx = Math.max(0, Math.round(-x * at.x / s)), cy = Math.max(0, Math.round(-y * at.y / s)), cw = Math.min(o.w - cx, Math.round(W / s)), ch = Math.min(o.h - cy, Math.round(H / s));
    const sizes = k.gif.boy.filter(([w], i, all) => kind !== 'avatar' || w <= Math.max(cw, all.at(-1)[0]) * 1.35);
    for (const [w, hh] of sizes) {
      const url = `https://wsrv.nl/?n=-1&cx=${cx}&cy=${cy}&cw=${cw}&ch=${ch}&precrop&w=${w}&h=${hh}&fit=fill&output=gif&url=${encodeURIComponent(o.f)}`;
      if (made.url === url) return made.file;
      try {
        const r = await fetch(url, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000) }), blob = r.ok && await r.blob();
        if (!blob || blob.type !== 'image/gif' || blob.size > LIMIT) continue;
        made = { url, file: new File([blob], `duvar-discord-${kind}-${slug(title(o)) || 'gif'}.gif`, { type: 'image/gif' }) };
        return made.file;
      } catch { /* küçüğü denenir */ }
    }
    return null;
  };

  const ready = o.gif ? film() : source(o).then((x) => {
    if (!x) return false;
    img = x;
    try { Object.assign(at, focusOf(x[0], x[1], x[2], W, H, k.y)); } catch { /* olağan yerinde kalır */ }
    paint();
    canvas.classList.add('geldi');
    slider.disabled = false;
    return true;
  });
  const file = async () => {
    if (!(await ready)) return null;
    if (o.gif) return cutFilm();
    paint();
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.94));
    if (!blob) return null;
    return new File([blob], `duvar-discord-${kind}-${slug(title(o)) || 'resim'}.jpg`, { type: 'image/jpeg' });
  };

  return { el, slider, ready, file };
}
