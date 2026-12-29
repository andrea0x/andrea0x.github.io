/** Açılan resim: bu ekrana göre kırpılmış önizleme, kaydetme, benzer resimler */
import { $, h, icon, say, layer, back, title, badge, siteName, cuttable, bytes, sized, cover, firstOf, heart, link } from './arac.js';
import { S, SELF, IOS, target } from './durum.js';
import { sites, similar } from './arama.js';
import { slug } from './motor.js';
import { wear } from './uygulama.js';
import { KINDS, mock, placeOf, frameOf } from './discord.js';

/** Üst üste açılanlar: { o, order }. [order]: yana kaydırınca gezilecek liste · [kind]: Discord için kesilecekse türü */
const stack = [];
let turn = 0, frame = null, plain = false, hinted = false, trash = null;

export function openWall(o, order = () => [], kind = null) {
  // GIF her zaman Discord için açılır; davet arka planı hareketli olamıyor.
  if (o.gif) kind = KINDS[kind ?? S.kind].gif ? kind ?? S.kind : 'profil';
  stack.push({ o, order, kind });
  layer(() => { stack.pop(); draw(); });
  draw();
}
/** Listede bir sonraki ya da önceki resme geçer. */
function step(d) {
  const top = stack.at(-1), list = top.order().filter((x) => !x.bad && !!x.gif === !!top.o.gif), next = list[list.indexOf(top.o) + d];
  if (!next || list.indexOf(top.o) < 0) return;
  top.o = next;
  draw();
}

/** Kesilecek boyut: ekranın kendisi; resim küçükse aynı oranda küçüğü (büyütmek yalnızca bulanıklaştırır). */
function cut(o, t) {
  const k = Math.min(1, o.w / t.w, o.h / t.h);
  return [Math.round(t.w * k), Math.round(t.h * k)];
}

/** Resmi [img] içinde açar ve kaydedilecek dosyayı hazırlar. Dosyası okunamayan sitelerde null: resim sitesinden açılır. */
async function prepare(o, t, img) {
  const [w, hh] = cut(o, t), name = `duvar-${slug(title(o)) || 'resim'}-${w}x${hh}.jpg`;
  const file = (blob) => new File([blob], name, { type: 'image/jpeg' });
  const opened = (src, cors) => new Promise((ok, no) => {
    img.referrerPolicy = 'no-referrer';
    img.crossOrigin = cors ? 'anonymous' : null;
    img.onload = ok;
    img.onerror = no;
    img.src = src;
  });
  try {
    if (cuttable(o)) {
      const url = `https://wsrv.nl/?w=${w}&h=${hh}&fit=cover&output=jpg&q=92&url=${encodeURIComponent(o.f)}`;
      await opened(url, true);
      img.classList.add('geldi');
      const r = await fetch(url, { cache: 'force-cache', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error(r.status);
      return file(await r.blob());
    }
    const own = await bytes(o);
    if (own) {
      const picture = await createImageBitmap(own), canvas = h('canvas', { width: w, height: hh });
      const k = Math.max(w / picture.width, hh / picture.height), sw = w / k, sh = hh / k;
      canvas.getContext('2d').drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) / 2, sw, sh, 0, 0, w, hh);
      picture.close();
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.93));
      trash = URL.createObjectURL(blob);
      await opened(trash);
      img.classList.add('geldi');
      return file(blob);
    }
  } catch { /* aşağıda dosyanın kendisi açılır */ }
  img.classList.remove('geldi');
  await opened(o.f).then(() => img.classList.add('geldi'), () => {});
  return null;
}

async function save(o, ready, button, done) {
  const kids = [...button.childNodes];
  button.disabled = true;
  button.replaceChildren('Hazırlanıyor…');
  const file = await ready;
  button.disabled = false;
  button.replaceChildren(...kids);
  if (!file) return done && say('Hazırlanamadı. Biraz sonra yeniden dene ya da “Orijinali aç”.', 5000);
  if (IOS && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      say(done ?? 'Kaydettiysen: Fotoğraflar → Paylaş → Duvar Kâğıdı Olarak Kullan', 6000);
    } catch (e) {
      // Hazırlık uzun sürdüyse Safari yeni bir dokunuş ister.
      if (e.name === 'NotAllowedError') say('Hazır! Bir kez daha dokun.');
      else if (e.name !== 'AbortError') say('Kaydedilemedi. Resme basılı tutup “Fotoğraflara Kaydet”i dene.');
    }
    return;
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  if (done) say(`İndirildi. ${done}`, 7000);
  else say(SELF === 'masaustu' ? 'İndirildi. İndirilenler klasöründe.' : 'İndirildi. Galeride ve İndirilenler’de.');
}

function fit() {
  if (!frame || stack.at(-1)?.kind) return;
  const t = target(), W = innerWidth, H = innerHeight, full = Math.abs(Math.log(W / H / (t.w / t.h))) < 0.08;
  const k = Math.min(W / t.w, H / t.h) * (W < 720 ? 1 : 0.95);
  frame.classList.toggle('ayri', !full);
  frame.style.width = `${full ? W : Math.round(t.w * k)}px`;
  frame.style.height = `${full ? H : Math.round(t.h * k)}px`;
}
addEventListener('resize', fit);

function draw() {
  const box = $('onizleme'), top = stack.at(-1), mine = ++turn;
  if (trash) { URL.revokeObjectURL(trash); trash = null; }
  if (!top) { box.hidden = true; box.replaceChildren(); frame = null; plain = false; return; }
  const { o, order, kind } = top, t = kind ? frameOf(kind, o.gif) : target(), now = new Date(), full = h('img.asil', { alt: title(o) || 'Duvar kâğıdı' });
  const list = order().filter((x) => !!x.gif === !!o.gif), at = list.indexOf(o);
  const format = (x) => new Intl.DateTimeFormat('tr', x).format(now);
  const own = kind && mock(o, kind);
  frame = own ? own.el : h('div.cerceve', { onclick: () => { plain = !plain; box.classList.toggle('sade', plain); } },
    cover(h('img', { alt: '' }), o), full,
    S.device.tur !== 'masaustu' && h('div.saatli', { 'aria-hidden': 'true' }, h('small', null, format({ day: 'numeric', month: 'long', weekday: 'long' })), h('b', null, format({ hour: '2-digit', minute: '2-digit' }))));

  const [w, hh] = cut(o, t), ready = own ? own.ready : prepare(o, t, full), again = (k) => { top.kind = k; draw(); };
  const main = h('button.dugme.esas', { onclick: () => (own ? save(o, own.file(), main, placeOf(kind)) : save(o, ready, main)) }, icon('indir', 21), IOS ? 'Fotoğraflara kaydet' : o.gif ? 'GIF olarak indir' : `İndir · ${own ? t.kes.join('×') : `${w}×${hh}`}`);
  const direct = h('a.dugme.esas', { href: link(o.f), target: '_blank', rel: 'noopener noreferrer', onclick: () => say(SELF === 'masaustu' ? 'Açılan resme sağ tıkla → Resmi farklı kaydet' : 'Açılan resme basılı tut → Fotoğraflara Kaydet', 6000) }, icon('ac', 20), 'Resmi aç ve kaydet');
  const known = cuttable(o) || o.own || sites[o.s]?.dosya;
  ready.then((file) => { if (!file && mine === turn) main.replaceWith(direct); });
  const strip = h('div.serit', null, Array.from({ length: 8 }, () => h('button', { disabled: true })));
  strip.childNodes.forEach((x) => { x.style.width = `${Math.round(kind ? 84 * t.kes[0] / t.kes[1] : 104 * t.w / t.h)}px`; });
  const alike = h('div.benzer' + (kind ? '.kisa' : ''), null, h('h3', null, o.gif ? 'Benzer GIF’ler' : 'Benzer resimler'), strip);

  const dark = (name, label, onclick) => h('button.koyu', { 'aria-label': label, onclick }, icon(name, 22));
  box.hidden = false;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title(o) || 'Duvar kâğıdı');
  box.classList.toggle('sade', plain && !kind);
  box.classList.toggle('dbox', !!kind);
  box.replaceChildren(
    firstOf(h('img.bulut', { alt: '' }), sized(o, 64)), frame,
    h('div.yanlar.kumanda', null, at > 0 ? dark('geri', 'Önceki', () => step(-1)) : h('i'), at >= 0 && at < list.length - 1 ? dark('ileri', 'Sonraki', () => step(1)) : h('i')),
    h('div.onust.kumanda', null, dark('geri', 'Geri', () => back()), h('div.itici'), !o.own && heart(o), dark('kapat', 'Listeye dön', () => back(stack.length))),
    h('div.onalt.kumanda', null,
      h('h2', null, title(o) || (o.own ? 'Kendi resmin' : o.gif ? 'Adsız GIF' : 'Adsız duvar kâğıdı')),
      h('p', null, kind ? `${KINDS[kind].ad} · ${(o.gif ? KINDS[kind].gif : KINDS[kind]).not} · ${siteName(o)}` : `${badge(o)} · ${o.w}×${o.h} · ${siteName(o)}`),
      own && h('div.isler.turu', null, h('div.dtur', null, Object.entries(KINDS).filter(([, x]) => !o.gif || x.gif).map(([k, x]) => h('button', { 'aria-pressed': k === kind, onclick: () => { if (k !== kind) again(k); } }, x.kisa))), h('label.dyakin', null, icon('ara', 18), own.slider)),
      h('div.isler', null, known ? main : direct,
        known && !kind && h('button.dugme.saydam', { onclick: () => openWall(o, order, S.kind) }, 'Discord’da kullan'),
        !o.own && h('a.dugme.saydam', { href: link(o.r || o.f), target: '_blank', rel: 'noopener noreferrer' }, 'Orijinali aç'),
        link(o.p) && h('a.dugme.saydam', { href: link(o.p), target: '_blank', rel: 'noopener noreferrer' }, 'Sitede aç'),
        !o.gif && !o.own && h('button.dugme.saydam', { onclick: () => { wear(o); say('Duvar’ın arka planı bu resim oldu.'); } }, 'Arka plan yap')),
      alike));
  fit();
  if (!hinted) { hinted = true; box.append(h('div.ipucu', null, kind ? 'Resmi kaydırarak yerini ayarla' : S.device.tur === 'masaustu' ? 'Düğmeleri gizlemek için resme dokun' : 'Kilit ekranında görmek için resme dokun')); }

  if (o.own) return alike.remove();
  similar(o, S.feeds[0]?.term, list, t).then((found) => {
    const walls = found.filter((x) => !x.bad);
    if (mine !== turn) return;
    if (!walls.length) return alike.remove();
    strip.replaceChildren(...walls.map((x) => {
      const button = h('button', { 'aria-label': title(x) || 'Duvar kâğıdı', onclick: () => openWall(x, () => walls, kind) }, cover(h('img', { alt: '', loading: 'lazy' }), x, 400, () => { x.bad = true; button.remove(); }));
      button.style.width = `${Math.round(kind ? 84 * t.kes[0] / t.kes[1] : 104 * x.w / x.h)}px`;
      if (kind) button.firstChild.style.objectPosition = `50% ${t.y * 100}%`;
      return button;
    }));
  });
}

// ── Dokunma ve klavye ──

let from = null;
$('onizleme').addEventListener('touchstart', (e) => {
  const x = e.touches[0];
  // Ekranın kenarından başlayan hareket telefonun kendi geri hareketidir.
  from = e.touches.length === 1 && !e.target.closest('.onalt .isler, .benzer, .tutmac') && x.clientX > 24 && x.clientX < innerWidth - 24 ? [x.clientX, x.clientY] : null;
}, { passive: true });
$('onizleme').addEventListener('touchend', (e) => {
  if (!from) return;
  const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1];
  from = null;
  if (Math.abs(dx) > 55 && Math.abs(dx) > 1.6 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
  else if (dy > 100 && dy > 1.6 * Math.abs(dx)) back(stack.length);
}, { passive: true });
addEventListener('keydown', (e) => {
  if (!stack.length || e.target.closest?.('input')) return;
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
});
