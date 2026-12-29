/** Karşılama sorusu, ayarlar sayfası ve site seçimi */
import { $, h, icon, say, layer, back, dialog, firstOf, sized } from './arac.js';
import { S, SELF, IOS, DEVICES, SCREENS, ACCENTS } from './durum.js';
import { SCENES, sketch } from './sahne.js';
import { sites, info, keep, inspect, drop, isTurk, TURK } from './arama.js';
import { slug } from './motor.js';
import { COLORS } from './renk.js';
import { aim, restart, paint } from './uygulama.js';

// ── "Ne için arayalım?" ──

let serial = 0;
/** Cihaz çizimi: içinde küçük bir manzara olan çerçeve. 'dikey': dik tutulan tablet */
function drawing(kind, detail = 0) {
  const H = 116, W = 150, [w, hh] = { tablet: [H * 1.22, H * 0.78], telefon: [H * 0.47, H * 0.98], masaustu: [H * 1.26, H * 0.74], dikey: [H * 0.64, H] }[kind];
  const pc = kind === 'masaustu', x = (W - w) / 2, y = pc ? 2 : (H - hh) / 2, r = pc ? 6 : 11, n = ++serial;
  const hill = (color, p) => `<path fill="${color}" d="M${x} ${y + hh} ${p.map(([a, b]) => `L${x + w * a} ${y + hh * b}`).join(' ')} L${x + w} ${y + hh}z"/>`;
  const box = h('div');
  box.innerHTML = `<svg viewBox="-2 -2 154 120" aria-hidden="true"><defs>
    <linearGradient id="gok${n}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#5b7cff"/><stop offset=".5" stop-color="#b06be8"/><stop offset="1" stop-color="#ff9a76"/></linearGradient>
    <clipPath id="cam${n}"><rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${r}"/></clipPath></defs>
    ${pc ? `<path fill="#e9edf7" d="M${W / 2 - 7} ${y + hh}h14v17h-14z"/><rect x="${W / 2 - 28}" y="${H * 0.88}" width="56" height="6" rx="3" fill="#e9edf7"/>` : ''}
    <g clip-path="url(#cam${n})"><rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="url(#gok${n})"/>
    <circle cx="${x + w * 0.72}" cy="${y + hh * 0.3}" r="${hh * 0.09}" fill="#fff1cf"/>
    ${hill('#4b4c9e', [[0, 0.72], [0.22, 0.5], [0.42, 0.7], [0.64, 0.46], [1, 0.74]])}${hill('#26295e', [[0, 0.84], [0.3, 0.66], [0.55, 0.82], [0.8, 0.64], [1, 0.8]])}
    ${Array.from({ length: detail }, (_, i) => `<circle cx="${x + w / 2 + (i - (detail - 1) / 2) * 13}" cy="${y + hh * 0.15}" r="3.4" fill="#fff"/>`).join('')}
    ${kind === 'telefon' ? `<rect x="${x + w * 0.3}" y="${y + hh * 0.045}" width="${w * 0.4}" height="${hh * 0.04}" rx="3" fill="#e9edf7"/>` : ''}</g>
    <rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${r}" fill="none" stroke="#e9edf7" stroke-width="3.2"/></svg>`;
  return box.firstChild;
}

/** İlk girişte (ve cihaz düğmesine basınca) sorulur. Tablette yön, bilgisayarda çözünürlük de sorulur. */
export function welcome(first = false) {
  const box = $('karsilama');
  let step = null;
  const done = (device) => { if (first) box.hidden = true; else back(); aim(device); };
  const card = (label, note, art, pick, here) => h('button.kart.cam', { onclick: pick }, art, h('div', null, h('strong', null, label), note && h('span.soluk', null, note)), here && h('em', null, here));
  const paintStep = () => {
    const title = { tablet: 'Tabletini nasıl tutuyorsun?', masaustu: 'Ekranının çözünürlüğü ne?' }[step] ?? 'Duvar kâğıtlarını ne için arayalım?';
    const text = { tablet: 'Resimler ekranının oranında aranır.', masaustu: 'Bundan küçük resimler gösterilmez. Emin değilsen 1080p’yi seç.' }[step] ?? 'Seçtiğin ekranın oranında ve netliğinde olanlar gelsin. Sonra istediğin an değiştirirsin.';
    const own = Math.max(screen.width, screen.height) * devicePixelRatio, best = SELF !== 'masaustu' ? '' : own >= 3400 ? '4K' : own >= 2400 ? '2K' : '1080p';
    const cards = step === 'tablet' ? [card('Yatay', null, drawing('tablet'), () => done({ tur: 'tablet', dikey: false })), card('Dikey', null, drawing('dikey'), () => done({ tur: 'tablet', dikey: true }))]
      : step === 'masaustu' ? Object.entries(SCREENS).map(([k, x], i) => card(k, x.not, drawing('masaustu', i + 1), () => done({ tur: 'masaustu', boy: k }), k === best && 'Bu ekran'))
      : Object.entries(DEVICES).sort((a, b) => (b[0] === SELF) - (a[0] === SELF)).map(([k, x]) => card(x.ad, x.not, drawing(k), () => { if (k === 'telefon') done({ tur: k }); else { step = k; paintStep(); } }, k === SELF && 'Bu cihaz'));
    box.replaceChildren(h('div.karsi', null, h('img.logo', { src: 'dosya/logo.svg', alt: '' }), h('h1', null, title), h('p', null, text), h('div.kartlar', null, cards),
      step ? h('button.yazi', { onclick: () => { step = null; paintStep(); } }, icon('geri', 18), 'Geri') : !first && h('button.yazi', { onclick: () => back() }, 'Vazgeç')));
  };
  box.classList.toggle('ustte', !first);
  box.hidden = false;
  paintStep();
  if (!first) layer(() => { box.hidden = true; });
}

// ── Siteler ──

const host = (s) => new URL(s.url).host.replace(/^www\./, '').replace(/^xn--.*/, 'duvarkağıtları.com');

export function chooseColor() {
  const pick = (c) => { S.color = c; back(); restart(); };
  dialog('Hangi renk?', h('div.ic', null, h('div.palet', null, Object.entries(COLORS).map(([c, [name, tint]]) => h('button', { '--nokta': tint, 'aria-pressed': S.color === c, onclick: () => pick(S.color === c ? '' : c) }, h('i.nokta'), name))),
    h('button.dugme.saydam.renksiz', { onclick: () => pick('') }, 'Bütün renkler')));
}

export function chooseSite() {
  const list = h('div.ic.siteler'), input = h('input', { type: 'search', placeholder: 'Site ara', 'aria-label': 'Site ara', autocomplete: 'off', oninput: () => fill() });
  const pick = (id) => { S.site = id; back(); restart(); };
  const row = (id, name, note) => h('button.satir', { 'aria-pressed': S.site === id, onclick: () => pick(id) }, h('div', null, name, h('small', null, note)), S.site === id && icon('tamam'));
  const fill = () => {
    const q = slug(input.value), all = Object.entries(sites).filter(([, s]) => slug(s.ad + host(s)).includes(q)).sort((a, b) => a[1].ad.localeCompare(b[1].ad, 'tr')).sort((a, b) => isTurk(b[0]) - isTurk(a[0]));
    list.replaceChildren(...(q ? [] : [row('', 'Bütün siteler', `${Object.keys(sites).length} site birden`), row(TURK, 'Türk siteleri', `${all.filter(([id]) => isTurk(id)).length} site birden`)]),
      ...all.map(([id, s]) => row(id, s.ad, host(s))));
    if (!list.childNodes.length) list.append(h('p.soluk', null, 'Böyle bir site yok.'));
  };
  fill();
  dialog('Site seç', h('div.ara', null, h('span.yuvar', null, icon('ara')), input), list);
}

function addSite() {
  const input = h('input', { type: 'text', inputMode: 'url', placeholder: 'ornek.com', 'aria-label': 'Sitenin adresi', autocapitalize: 'none', autocomplete: 'off', spellcheck: false }), note = h('p.soluk', null, 'WordPress ya da Blogger ile yapılmış duvar kâğıdı siteleri eklenebiliyor. Eklediğin site yalnızca bu tarayıcıda durur.');
  const button = h('button.dugme.esas', { type: 'submit' }, 'Dene ve ekle');
  dialog('Site ekle', h('form.ekle', { onsubmit: async (e) => {
    e.preventDefault();
    if (!input.value.trim()) return input.focus();
    button.disabled = true;
    button.textContent = 'Siteye bakılıyor…';
    try {
      const { site, count } = await inspect(input.value.trim(), { w: 2560, h: 1600 });
      back();
      say(`${site.ad} eklendi: ilk sayfasında ${count} resim var.`);
      settings();
    } catch (error) { note.textContent = error.message; }
    button.disabled = false;
    button.textContent = 'Dene ve ekle';
  } }, h('div.ara', null, input), note, button));
  if (SELF === 'masaustu') input.focus();
}

// ── Ayarlar ──

let install = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install = e; if (S.tab === 'ayarlar') settings(); });
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

const panel = (name, head, text, action, ...more) => h('div.panel', null, h('div', null, icon(name), h('div', null, h('h2', null, head), text && h('p', null, text)), action), ...more);
const steps = (...lines) => h('ol', null, lines.map((x) => h('li', null, x)));
const chip = (on, label, onclick, name) => h('button.cip', { 'aria-pressed': on, onclick }, name && icon(name, 19), label);

export function settings() {
  const d = S.device, own = keep.get('siteler', []);
  const scenes = Object.entries(SCENES).map(([k, [label]]) => {
    const box = h('span.kutu' + (k === 'canli' ? '.canli' : ''));
    if (k !== 'resim') { const canvas = h('canvas'); sketch(canvas, k, 160, 100); box.append(canvas); }
    else box.append(S.picture ? firstOf(h('img', { alt: '' }), sized(S.picture, 400)) : icon('resimekle', 28));
    return h('button', { 'aria-pressed': S.scene === k, onclick: () => {
      if (k === 'resim' && !S.picture) return say('Beğendiğin resmi aç, “Arka plan yap”a dokun.');
      S.scene = k;
      keep.set('sahne', k);
      paint();
      settings();
    } }, box, label);
  });
  const date = info.zaman ? new Intl.DateTimeFormat('tr', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(info.zaman)) : '';

  $('ayarlar').replaceChildren(h('h1', null, 'Ayarlar'), h('div.paneller', null,
    panel(DEVICES[d.tur].simge, 'Hangi ekran için?', 'Resimler seçtiğin ekranın oranında ve netliğinde aranır.', null,
      h('div.sira', null, Object.entries(DEVICES).map(([k, x]) => chip(d.tur === k, x.ad, () => { if (d.tur !== k) aim(k === 'masaustu' ? { tur: k, boy: '1080p' } : k === 'tablet' ? { tur: k, dikey: false } : { tur: k }); }, x.simge))),
      d.tur === 'tablet' && h('div.sira', null, [[false, 'Yatay'], [true, 'Dikey']].map(([v, label]) => chip(!!d.dikey === v, label, () => aim({ ...d, dikey: v }), v ? 'dikey' : 'yatay'))),
      d.tur === 'masaustu' && h('div.sira', null, Object.entries(SCREENS).map(([k, x]) => chip(d.boy === k, `${k} · ${x.not}`, () => aim({ ...d, boy: k }))))),
    panel('sahne', 'Sitenin arka planı', SCENES[S.scene][1], null, h('div.sahneler', null, scenes),
      h('div.renkler', { role: 'group', 'aria-label': 'Renk' }, Object.entries(ACCENTS).map(([k, x]) => h('button', { 'aria-label': x[0], title: x[0], 'aria-pressed': S.accent === k, '--bir': x[1], '--diger': x[2], onclick: () => { S.accent = k; keep.set('renk', k); paint(); settings(); } }, S.accent === k && icon('tamam', 22))))),
    IOS ? panel('resim', 'iPhone’a duvar kâğıdı yapmak', 'Sitelerin duvar kâğıdını kendisi değiştirmesine iPhone izin vermiyor; iki dokunuş daha gerekiyor.', null,
      steps('Resmi aç, “Fotoğraflara kaydet”e dokun, çıkan listeden “Görüntüyü Kaydet”i seç.', 'Fotoğraflar’da resmi aç, sol alttaki paylaş simgesine dokun.', 'Listeyi aşağı kaydır, “Duvar Kâğıdı Olarak Kullan”ı seç.'))
      : SELF === 'masaustu' ? panel('resim', 'Masaüstüne koymak', 'İnen resme sağ tıkla → “Masaüstü arka planı olarak ayarla” (Mac’te “Masaüstü Resmini Ayarla”).')
      : panel('resim', 'Duvar kâğıdı yapmak', 'İnen resmi Galeri’de aç → menüden “Duvar kâğıdı olarak ayarla”.'),
    !installed && (IOS ? panel('evekle', 'Ana ekrana ekle', 'Duvar uygulama gibi tam ekran açılır; favorilerin de Safari temizliğinde silinmez.', null, steps('Safari’de paylaş simgesine dokun (görünmüyorsa önce ••• düğmesine).', '“Ana Ekrana Ekle”yi seç, “Ekle”ye dokun.', 'Bundan sonra Duvar’ı ana ekrandaki simgesinden aç.'))
      : install && panel('evekle', 'Uygulama gibi kur', 'Duvar kendi penceresinde, tam ekran açılsın.', h('button.dugme', { onclick: async () => { install.prompt(); await install.userChoice; install = null; settings(); } }, 'Kur'))),
    panel('site', `${Object.keys(sites).length} duvar kâğıdı sitesi`, `Hepsinde birden aranır.${date ? ` Liste en son ${date} yenilendi${info.resim ? `: ${info.resim.toLocaleString('tr')} resim` : ''}.` : ''}`, null,
      h('div.sira', null, h('button.dugme', { onclick: () => addSite() }, icon('ekle', 20), 'Site ekle')),
      ...own.map((s) => h('div.satir', null, h('div', null, s.ad, h('small', null, 'Senin eklediğin')), h('button.yuvar', { 'aria-label': `${s.ad} sitesini sil`, onclick: () => { drop(s.id); if (S.site === s.id) S.site = ''; restart(); settings(); say(`${s.ad} silindi.`); } }, icon('sil', 21))))),
    panel('bilgi', 'Resimler kimin?', 'Resimler kendi sitelerinden gelir, hakları sahiplerinindir; “Sitede aç” her birinin sayfasını açar. Kendi ekranın için kullan.')));
}
