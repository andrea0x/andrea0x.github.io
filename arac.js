/** Arayüzün küçük araçları */
import { ICONS } from './ikonlar.js';
import { keywords, shrink, crop, moves } from './motor.js';
import { sites } from './arama.js';
import { isFavorite, toggleFavorite } from './durum.js';

export const $ = (x) => document.getElementById(x);

/** h('button.cip', { onclick }, 'Doğa') → eleman. Metinler hep düz yazı olarak eklenir; sitelerden gelen adlar kod olarak çalışamaz. */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.'), el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k.startsWith('aria-') || k === 'role') el.setAttribute(k, v);
    else if (k.startsWith('--')) el.style.setProperty(k, v);
    else el[k] = v;
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
export function icon(name, size = 24) {
  const svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

let timer = 0;
/** Ekranın üstünde kısa bir mesaj gösterir. */
export function say(text, ms = 3600) {
  const box = $('mesaj');
  box.textContent = text;
  box.classList.add('var');
  clearTimeout(timer);
  timer = setTimeout(() => box.classList.remove('var'), ms);
}

// ── Üst üste açılan pencereler: telefonun geri hareketi en üsttekini kapatır ──

const layers = [];
const lock = () => {
  document.documentElement.classList.toggle('kilitli', layers.length > 0);
  for (const x of ['icerik', 'sekmeler']) $(x).inert = layers.length > 0;
};
export function layer(close) {
  layers.push(close);
  history.pushState({ kat: layers.length }, '');
  lock();
}
export const back = (count = 1) => history.go(-count);
export const depth = () => layers.length;
history.replaceState({ kat: 0 }, '');
addEventListener('popstate', (e) => {
  const n = e.state?.kat ?? 0;
  while (layers.length > n) layers.pop()();
  lock();
});

/** Ortada (telefonda altta) açılan pencere */
export function dialog(title, ...kids) {
  const box = h('div.pencere', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: (e) => e.target === box && back() },
    h('div', null, h('header', null, h('h2', null, title), h('button.yuvar', { 'aria-label': 'Kapat', onclick: () => back() }, icon('kapat'))), ...kids));
  document.body.append(box);
  layer(() => box.remove());
  return box;
}

// ── Resimlerle ilgili ortak parçalar ──

/** Resmin sitedeki adından okunur bir başlık; ad yoksa '' */
export function title(o) {
  const site = (sites[o.s]?.ad ?? o.ad ?? '').toLowerCase().replace(/ /g, '');
  return keywords(o.n).filter((w) => w !== 'tag' && !site.includes(w.replace(/s$/, ''))).slice(0, 6).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}
export function badge(o) {
  if (o.gif) return 'GIF';
  const x = Math.max(o.w, o.h);
  return x >= 7000 ? '8K' : x >= 3800 ? '4K' : x >= 2400 ? '2K' : 'Full HD';
}
export const siteName = (o) => sites[o.s]?.ad ?? o.ad ?? o.s;
/** wsrv.nl bu sitenin resimlerini küçültüp kırpabiliyor mu? */
export const cuttable = (o) => !o.own && sites[o.s]?.kesme !== 0;
/** Dosyası okunabilen resmin içeriği: kullanıcının kendi resmi ya da izin veren sitenin dosyası; yoksa null */
export async function bytes(o) {
  if (o.own) return o.own;
  if (!sites[o.s]?.dosya) return null;
  const r = await fetch(o.f, { referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(r.status);
  return r.blob();
}
/** Sitenin kendi küçük resmi; başka sayfada açılmıyorsa '' */
const thumb = (o) => (sites[o.s]?.kapak === 0 ? '' : o.t);
/** Dosyanın kendisinden küçültülmüş hali; yatay resimden kesilenlerde yalnız kesilen parça */
const small = (o, w) => (o.kesik ? crop(o.f, w, Math.round((w * o.h) / o.w)) : shrink(o.f, w));
/** Resmin [w] piksel genişliğindeki hali için denenecek adresler */
export const sized = (o, w) => (o.kesik ? [small(o, w)] : cuttable(o) ? [shrink(o.f, w), thumb(o)] : [thumb(o), o.f]).filter(Boolean);

/** Kapağı yükler. Sitenin küçük resmi açılmazsa ya da bu ekranda bulanık kalacaksa dosyanın kendisinden küçültülür. */
export function cover(img, o, w = 640, fail = () => {}) {
  const own = o.kesik ? '' : thumb(o), big = o.gif ? moves(o.f) : cuttable(o) ? small(o, w) : '', tries = (o.sharp ? [big, own] : [own, big || o.f]).filter(Boolean).slice(o.failed ?? 0);
  // WallpapersWide küçük resmin çevresine çerçeve ekliyor; o dışarıda kalsın.
  const open = (url) => { img.classList.toggle('WIDE', o.s === 'WIDE' && url === own); img.src = url; };
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';
  img.onload = () => {
    img.classList.add('geldi');
    if (img.src !== own || !big || o.gif || o.sharp || img.naturalWidth >= w * 0.62) return;
    const sharp = new Image();
    sharp.referrerPolicy = 'no-referrer';
    sharp.onload = () => { o.sharp = true; open(big); };
    sharp.src = big;
  };
  img.onerror = () => {
    o.failed = (o.failed ?? 0) + 1;
    tries.shift();
    if (tries.length) open(tries[0]); else fail();
  };
  // Çağıran, elemanını kurmayı bitirsin diye bir an sonra haber verilir.
  if (tries.length) open(tries[0]); else queueMicrotask(fail);
  return img;
}

/** Sırayla dener: ilk açılan adres kalır. */
export function firstOf(img, urls, fail = () => {}) {
  const left = [...urls];
  img.referrerPolicy = 'no-referrer';
  img.onload = () => img.classList.add('geldi');
  img.onerror = () => { left.shift(); if (left.length) img.src = left[0]; else fail(); };
  img.src = left[0];
  return img;
}

export function heart(o, extra = '') {
  const paint = (el) => {
    const on = isFavorite(el.wall);
    el.setAttribute('aria-pressed', on);
    el.setAttribute('aria-label', on ? 'Favorilerden çıkar' : 'Favorilere ekle');
    el.replaceChildren(icon(on ? 'kalp' : 'kalpbos', 21));
  };
  const el = h('button.kalp.koyu' + extra, { onclick: (e) => {
    e.stopPropagation();
    toggleFavorite(o);
    document.querySelectorAll('.kalp').forEach(paint);
    dispatchEvent(new Event('favoriler'));
  } });
  el.wall = o;
  paint(el);
  return el;
}
export const link = (url) => (/^https?:\/\//.test(url) ? url : '');
