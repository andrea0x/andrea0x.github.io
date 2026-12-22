/**
 * Günlük tarama: tarayıcının doğrudan okuyamadığı sitelerdeki resimleri konu konu listeler, veri/ klasörüne yazar.
 *   node tara.mjs [--dakika 20] [--konu 40] [--site CRAFT,FOURK] [--veri klasör]
 * Her siteye aynı anda tek istek gider, aralarda beklenir, robots.txt'nin kapattığı sayfalara hiç girilmez.
 * Daha önce bakılmış resimler yeniden sorulmaz; o gün yanıt vermeyen sitenin eski resimleri durur.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { reader, Target, keywords, matches, single, slug, pack, unpack, NOISE } from './motor.js';
import { AGENT, sleep, hosts, polite, Refused, request, rules, allowed } from './ag.mjs';

const arg = (name, value) => { const i = process.argv.indexOf('--' + name); return i < 0 ? value : process.argv[i + 1]; };
const MINUTES = +arg('dakika', 20), TOPICS = +arg('konu', 1e9), ONLY = arg('site', ''), OUT = arg('veri', 'veri');
/** Bir sitenin bir konudaki en çok bu kadar resmi listeye girer. */
const EACH = 12, FRONT = 16;
/** Az resim çıkan konuların konular.json'da ek kelimeleri vardır; onlardan daha çok resim alınır. */
const MORE = 24;
/** Boş çıkan konu bu kadar gün sorulmaz. */
const REST = 45;

const read = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or);
const sites = read('siteler.json'), konular = read('konular.json');
const today = Math.floor(Date.now() / 864e5), started = Date.now(), deadline = started + MINUTES * 6e4;

// ── Sayfa getirme ──

const closed = new Set(), pages = new Map();
const GAP = { 'wallhaven.cc': 1600 };
async function text(url, { follow = true } = {}) {
  if (pages.has(url)) return pages.get(url);
  const u = new URL(url);
  if (!(await allowed(url))) { closed.add(u.host + u.pathname.split('/').slice(0, 2).join('/')); return null; }
  const { delay } = await rules(u.origin);
  const job = polite(u.host, Math.max(GAP[u.host] ?? 1000, delay * 1000), async () => {
    const r = await request(url, follow);
    if ([301, 302, 400, 404, 410].includes(r.code)) return null;
    // "Çok hızlısın" diyen siteye bundan sonra iki kat seyrek gidilir.
    if (r.code === 429) hosts.get(u.host).gap = Math.min(hosts.get(u.host).gap * 2, 12000);
    if (r.code !== 200) throw new Refused(r.code);
    const name = /charset="?([\w-]+)/i.exec(r.type)?.[1] ?? 'utf-8';
    let decoder;
    try { decoder = new TextDecoder(name); } catch { decoder = new TextDecoder(); }
    return decoder.decode(r.body);
  });
  // Yatay ve dikey aynı sayfaya bakabiliyor; son sayfalar saklanır.
  pages.set(url, job);
  if (pages.size > 260) pages.delete(pages.keys().next().value);
  job.catch(() => pages.delete(url));
  return job;
}

/** Dosyanın yalnızca başını okuyup gerçek boyutunu öğrenir. */
async function measure(url) {
  if (!(await allowed(url))) return null;
  return polite(new URL(url).host, 120, async () => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
    try {
      const r = await fetch(url, { signal: stop.signal, headers: { 'User-Agent': AGENT, Range: 'bytes=0-131071' } });
      if (!r.ok) return null;
      let head = new Uint8Array(0);
      for await (const part of r.body) {
        const next = new Uint8Array(head.length + part.length);
        next.set(head); next.set(part, head.length);
        head = next;
        const size = dimensions(head);
        if (size || head.length > 400000) return size;
      }
      return dimensions(head);
    } catch { return null; } finally { clearTimeout(timer); stop.abort(); }
  });
}
function dimensions(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  if (b.length < 32) return null;
  if (b[0] === 0x89 && b[1] === 0x50) return [v.getUint32(16), v.getUint32(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [v.getUint16(i + 7), v.getUint16(i + 5)];
      i += 2 + (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) ? 0 : v.getUint16(i + 2));
    }
    return null;
  }
  const tag = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    if (tag(12) === 'VP8X') return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))];
    if (tag(12) === 'VP8 ') return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
    if (tag(12) === 'VP8L') { const n = v.getUint32(21, true); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  }
  return null;
}

// ── Liste dosyaları ──

const SHAPES = {
  y: new Target(3840, 2160, [1900, 1000], [1.3, 2.25]),
  d: new Target(1290, 2796, [1600, 900], [0.38, 0.78]),
};
const file = (shape, topic) => `${OUT}/${shape}/${slug(topic) || 'one-cikan'}.json`;
const load = (path) => Object.fromEntries(Object.entries(read(path, {})).map(([s, g]) => [s, unpack(s, g)]));

const memory = new Map(), painted = new Map();
const remember = (o, wide) => { if (o.c) painted.set(o.f, o.c); else if (painted.has(o.f)) o.c = painted.get(o.f); memory.set(`${o.s}|${wide}|${o.p}`, o); memory.set(`${o.s}|${wide}|${o.f}`, o); };
for (const shape of Object.keys(SHAPES)) {
  mkdirSync(`${OUT}/${shape}`, { recursive: true });
  for (const f of readdirSync(`${OUT}/${shape}`)) for (const all of Object.values(load(`${OUT}/${shape}/${f}`))) for (const o of all) remember(o, shape === 'y');
}
/** Site başına, her konunun en son sorulduğu gün; boş çıktıysa eksi. */
const state = read(`${OUT}/durum.json`, { gun: {} });
/** Konunun ek kelimeleri en son hangi hâliyle sorulduysa; değişince konu yeniden sorulur. */
const extras = (state.ek ??= {});
for (const x of [state.gun, extras]) for (const s of Object.keys(x)) if (!sites[s]) delete x[s];

const table = readFileSync('diller.txt', 'utf8').split('\n').filter((l) => l.includes('|')).map((l) => l.split('|'));
const LANGS = ['', 'de', 'es', 'fr', 'pl'];
const turkish = new Map(konular);
function words(lang, q) {
  if (lang === 'tr') return turkish.get(q) ?? q;
  const col = LANGS.indexOf(lang), of = (w) => (table.find((r) => r[0] === w) ?? table.find((r) => r[0] === w.replace(/s$/, '')))?.[col];
  return of(q) ?? q.split(' ').map((w) => of(w) ?? w).join(' ');
}
const topics = (name) => readFileSync(`konu-${name.toLowerCase()}.txt`, 'utf8').split('\n').filter(Boolean);
const known = (s, key, wide) => memory.get(`${s}|${wide}|${key}`);
const { search, resolve } = reader({ text, measure, known, topics, words, details: 8 });

// ── Tarama ──

const found = new Map(), report = {};
async function scan(id) {
  const days = (state.gun[id] ??= []), asked = (extras[id] ??= {});
  konular.forEach((k, i) => { if (days[i] && (asked[i] ?? '') !== (k[2] ?? []).join()) days[i] = 0; });
  const stats = (report[id] = { konu: 0, resim: 0, hata: '' });
  const queue = konular.map((k, i) => [k[0], i, k[2] ?? []]).filter(([, i]) => !(days[i] < 0 && today + days[i] < REST) && days[i] !== today)
    .sort((a, b) => (Math.abs(days[a[1]] ?? 0) - Math.abs(days[b[1]] ?? 0)) || a[1] - b[1]).slice(0, TOPICS);
  let broken = 0;
  for (const [topic, i, more] of queue) {
    if (Date.now() > deadline || broken >= 3) break;
    const max = more.length ? MORE : topic ? EACH : FRONT, all = [topic, ...more], fits = (o) => all.some((q) => matches(o.n, q));
    let count = 0;
    try {
      for (const [shape, target] of Object.entries(SHAPES)) {
        let page = 1, walls = [];
        const seen = new Set(), add = (r) => { for (const o of r.walls) if (!seen.has(o.f || o.p)) { seen.add(o.f || o.p); walls.push(o); } };
        // Ön sayfada yeterince resim çıkana kadar birkaç sayfa
        for (let k = 0; page && walls.length < max && k < (topic ? 1 : 3); k++) {
          const r = await search(id, sites[id].kural, topic, page, target);
          add(r);
          page = r.next;
        }
        // Ek kelimeler, konuya uyan yeterince resim çıkana kadar
        for (const q of more) {
          if (walls.filter(fits).length >= max) break;
          const r = await search(id, sites[id].kural, q, 1, target);
          add({ walls: r.walls.filter((o) => fits(o) || !keywords(o.n).length) });
        }
        // Adında konu geçenler önce, adı olmayanlar sonra
        const rank = (o) => (!topic || fits(o) ? 0 : keywords(o.n).length ? 2 : 1);
        walls = walls.map((o, k) => [o, rank(o), k]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]).slice(0, max);
        const ready = [];
        for (const o of walls) { const r = await resolve(o, target).catch(() => null); if (r?.f) ready.push(r); }
        for (const o of ready) remember(o, shape === 'y');
        if (ready.length) {
          const key = `${shape}|${topic}`;
          found.set(key, { ...found.get(key), [id]: ready });
          count += ready.length;
        }
      }
      days[i] = count ? today : -today;
      if (more.length) asked[i] = more.join(); else delete asked[i];
      broken = 0;
    } catch (e) {
      stats.hata = String(e.message || e).slice(0, 60);
      broken++;
      await sleep(e instanceof Refused && +e.message === 429 ? 30000 : 3000);
    }
    stats.konu++;
    stats.resim += count;
  }
}

/** Yeni bulunanları dosyalara ekler. Yanıt vermeyen sitenin eski resimleri durur. */
function save() {
  for (const [key, fresh] of found) {
    const [shape, topic] = key.split('|');
    const all = Object.entries({ ...load(file(shape, topic)), ...fresh }).filter(([s]) => sites[s]);
    writeFileSync(file(shape, topic), JSON.stringify(Object.fromEntries(all.map(([s, walls]) => [s, pack(walls)]))));
  }
  found.clear();
  writeFileSync(`${OUT}/durum.json`, JSON.stringify(state));
}

const ids = ONLY ? ONLY.split(',') : Object.keys(sites);
const timer = setInterval(save, 240000);
await Promise.race([Promise.all(ids.map((id) => scan(id))), sleep(deadline - Date.now() + 60000)]);
clearInterval(timer);
save();

/** Konu olmayan kelimeler için: kelime → adında o kelime geçen resimlerin en çok bulunduğu konular */
const names = konular.map((k) => slug(k[0]) || 'one-cikan'), index = {};
let total = 0;
const unique = new Set();
for (const shape of Object.keys(SHAPES)) {
  const counts = new Map();
  names.forEach((name, i) => {
    for (const all of Object.values(load(`${OUT}/${shape}/${name}.json`))) for (const o of all) {
      total++;
      unique.add(o.f);
      for (const w of new Set(o.n.toLowerCase().split(/[^\p{L}\p{N}]+/u).map(single))) {
        if (w.length < 2 || NOISE.has(w) || /^\d+$/.test(w)) continue;
        const c = counts.get(w) ?? counts.set(w, new Map()).get(w);
        c.set(i, (c.get(i) ?? 0) + 1);
      }
    }
  });
  index[shape] = Object.fromEntries([...counts].filter(([, c]) => [...c.values()].reduce((a, b) => a + b, 0) >= 2)
    .map(([w, c]) => [w, [...c].sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0])]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}
writeFileSync(`${OUT}/kelimeler.json`, JSON.stringify(index));
writeFileSync(`${OUT}/zaman.json`, JSON.stringify({ zaman: new Date().toISOString(), resim: unique.size }));
writeFileSync(`${OUT}/durum.json`, JSON.stringify(state));

for (const id of ids) { const r = report[id]; console.log(`${id.padEnd(10)} ${String(r.konu).padStart(4)} konu ${String(r.resim).padStart(6)} resim ${r.hata}`); }
console.log(`toplam ${total} kayıt, ${unique.size} ayrı resim, ${((Date.now() - started) / 6e4).toFixed(1)} dk`);
if (closed.size) console.log('robots.txt kapalı:', [...closed].join(' '));
process.exit(0);
