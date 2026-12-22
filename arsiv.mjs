/**
 * Türk siteleri arşivi: Türkçe duvar kağıdı sitelerinin bütün resimlerini kendi konularıyla, Türkçe adlarıyla listeler.
 *   node arsiv.mjs [--dakika 10] [--veri klasör] [--site TR,TAM35]
 * Çıkan: veri/{y,d}/tr-*.json (kutular) ve veri/turk.json (kelime → kutular). Her gece kaldığı yerden sürer.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { slug, plain, unsafe, keywords, pack, unpack, NOISE } from './motor.js';
import { sleep, polite, request, allowed, measure, SHAPES } from './ag.mjs';

const arg = (name, value) => { const i = process.argv.indexOf('--' + name); return i < 0 ? value : process.argv[i + 1]; };
const MINUTES = +arg('dakika', 10), OUT = arg('veri', 'veri'), ONLY = arg('site', '');
const read = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or);
const today = Math.floor(Date.now() / 864e5), started = Date.now(), deadline = started + MINUTES * 6e4, late = () => Date.now() > deadline;
const sites = read('siteler.json');

/** konu: sitenin konusu → [İngilizcesi, sıradaki sayfa (0: bitti), son bakılan gün]; kucuk: işe yaramayan resimlerin numaraları; blog: bakılan gün */
const state = { konu: {}, kucuk: [], blog: {}, ...read(`${OUT}/arsiv.json`, {}) };
const small = new Set(state.kucuk);

// ── Kutular ──

const boxes = new Map(), known = new Map(), changed = new Set();
for (const shape of Object.keys(SHAPES)) {
  mkdirSync(`${OUT}/${shape}`, { recursive: true });
  for (const f of readdirSync(`${OUT}/${shape}`).filter((x) => x.startsWith('tr-'))) {
    const all = Object.entries(read(`${OUT}/${shape}/${f}`)).flatMap(([s, g]) => (sites[s] ? unpack(s, g) : []));
    boxes.set(`${shape}/${f.slice(3, -5)}`, new Map(all.map((o) => [o.f, o])));
    for (const o of all) known.set(o.f, o);
  }
}
function put(shape, box, o) {
  const key = `${shape}/${box}`, all = boxes.get(key) ?? boxes.set(key, new Map()).get(key);
  if (all.has(o.f)) return;
  all.set(o.f, known.get(o.f) ?? o);
  known.set(o.f, all.get(o.f));
  changed.add(key);
}
const shapeOf = (w, h, sharp = true) => Object.keys(SHAPES).find((s) => SHAPES[s].near(w, h) && (!sharp || SHAPES[s].sharp(w, h)));

function save() {
  for (const key of changed) {
    const [shape, box] = key.split('/'), by = {};
    for (const o of boxes.get(key).values()) (by[o.s] ??= []).push(o);
    writeFileSync(`${OUT}/${shape}/tr-${box}.json`, JSON.stringify(Object.fromEntries(Object.entries(by).map(([s, walls]) => [s, pack(walls)]))));
  }
  changed.clear();
  state.kucuk = [...small];
  writeFileSync(`${OUT}/arsiv.json`, JSON.stringify(state));
}

async function page(url, gap = 1000) {
  if (!(await allowed(url))) return null;
  return polite(new URL(url).host, gap, async () => { const r = await request(url); if (r.code === 429) await sleep(30000); return r.code === 200 ? r.body.toString() : r.code === 404 ? '' : null; }).catch(() => null);
}

// ── Duvarkağıtları.com: kendi konu sayfaları ──

async function big(id) {
  const host = sites[id].url, map = (await page(host + '/sitemap.xml')) ?? '';
  for (const [, url] of map.matchAll(/<loc>([^<]*keywords-wallpapers[^<]*)/g)) {
    for (const [, name] of ((await page(url)) ?? '').matchAll(/<url><loc>https:\/\/[^/<]+\/([^/<]+)<\/loc>/g)) state.konu[name] ??= ['', 1, 0];
  }
  // Hiç bakılmamış konular önce, sonra derindeki sayfalar, hepsi bitince en eskiler baştan
  const next = () => {
    let best = null, score = Infinity;
    for (const [name, [, at, day]] of Object.entries(state.konu)) {
      if (at < 0) continue;
      const n = at ? at : day < today - 20 ? 1000 + day / 1e5 : Infinity;
      if (n < score) [best, score] = [name, n];
    }
    return best;
  };
  const jobs = new Set();
  let lane = 0, pages = 0, broken = 0;
  for (let name; !late() && broken < 5 && (name = next());) {
    const at = state.konu[name][1] || 1, html = await page(`${host}/${name}${at > 1 ? '?p=' + at : ''}`);
    if (html === null) { broken++; await sleep(5000); continue; }
    broken = 0; pages++;
    let parent = state.konu[name][0], count = 0;
    for (const card of html.split('<li class="content-card').slice(1)) {
      const get = (re) => re.exec(card)?.[1] ?? '', n = plain(get(/data-title="([^"]*)"/)), key = get(/data-key="([^"]+)"/), no = +get(/data-id="(\d+)"/);
      if (!key || !no || !/data-type="wallpaper"/.test(card)) continue;
      count++;
      parent ||= plain(get(/data-parent="([^"]*)"/));
      const shape = shapeOf(+get(/width="(\d+)"/), +get(/height="(\d+)"/), false), f = `${host}/images/hd/${key}.jpg`;
      if (!shape || small.has(no) || unsafe(`${n} ${key}`)) continue;
      if (known.has(f)) { put(shape, slug(name), known.get(f)); continue; }
      const job = measure(f, 90, `${id}:${lane++ % 3}`).then((size) => {
        if (!size) return;
        if (shapeOf(...size) !== shape) { small.add(no); return; }
        put(shape, slug(name), { s: id, n, t: `${host}/images/high/${key}.webp`, f, r: '', p: `${host}${encodeURI(get(/<a href="([^"]+\.html)"/))}`, w: size[0], h: size[1], z: 0 });
      }).finally(() => jobs.delete(job));
      jobs.add(job);
    }
    state.konu[name] = [parent, count && /<link rel="next"/.test(html) && at < 40 ? at + 1 : 0, today];
    while (jobs.size > 300) await Promise.race(jobs);
  }
  await Promise.race([Promise.all(jobs), sleep(20000)]);
  return `${pages} sayfa`;
}

// ── Bloglar: bütün yazılar ──

/** Yazının adı resmi anlatmıyorsa dosyanın adı kullanılır. */
const VAGUE = new Set('hd resimler resim resimleri resmi duvar kagidi kagitlari kagit masaustu mobil telefon yuksek cozunurluklu yeni guzel harika super 1080p galeri icin en iyi ve ile arka plan arkaplan indir bedava ucretsiz cep serisi wallpaperlar tane adet genis ekran fotograf fotograflar ipad wallpapers'.split(' '));
const says = (s) => slug(s).split('-').filter((w) => w.length > 2 && !VAGUE.has(w) && !NOISE.has(w) && !/\d/.test(w));
function nameOf(title, url, rule) {
  let file = '';
  try { file = decodeURIComponent(decodeURIComponent(url.split('/').pop())); } catch { file = url.split('/').pop(); }
  file = file.replace(/\.\w+$/, '').replace(/[+_-]+/g, ' ').replace(/\(?\b\d+\b\)?|\d{3,4}x\d{3,4}/g, ' ').replace(rule.sil ? new RegExp(rule.sil, 'gi') : /$^/, ' ').replace(/\s+/g, ' ').trim();
  const clear = title.replace(/#\s*\d+/g, '').trim(), best = says(clear).length ? clear : says(file).length ? file : clear;
  const more = says(clear).length && rule.dosya && says(file).length > 1 ? ` · ${file}` : '';
  return `${rule.ek && !slug(best + more).includes(slug(rule.ek)) ? rule.ek + ' ' : ''}${best}${more}`.slice(0, 110);
}
async function posts(rule) {
  const out = new Map();
  for (const label of rule.etiket ?? ['']) for (let at = 1; at < 4000; at += 50) {
    const url = rule.tur === 'wp' ? `${rule.host}/wp-json/wp/v2/posts?per_page=50&page=${(at + 49) / 50}&_fields=link,title,content` : `${rule.host}/feeds/posts/default${label && '/-/' + encodeURIComponent(label)}?alt=json&max-results=50&start-index=${at}`;
    let all;
    try { all = JSON.parse(await page(url)); } catch { break; }
    all = rule.tur === 'wp' ? all : all?.feed.entry;
    if (!Array.isArray(all) || !all.length) break;
    for (const e of all) {
      const link = rule.tur === 'wp' ? e.link : e.link.find((x) => x.rel === 'alternate')?.href ?? '';
      out.set(link, { link, title: plain(e.title.rendered ?? e.title.$t), html: e.content?.rendered ?? e.content?.$t ?? '' });
    }
    if (all.length < 50) break;
  }
  return [...out.values()];
}
async function blog(id) {
  const rule = sites[id].arsiv;
  if (state.blog[id] && today - state.blog[id] < 6) return 'yeni bakıldı';
  const all = await posts(rule);
  let n = 0, box = 1, inside = 0;
  // Bloglar küçük; yarım kalırsa bir dahaki sefere bulunanlar yeniden ölçülmeden sürer.
  for (const { title, link, html } of all) {
    if (late()) return `${n} resim, yarım kaldı`;
    if (rule.atla && new RegExp(rule.atla, 'i').test(title)) continue;
    const seen = new Set(), found = [];
    for (const [tag] of html.matchAll(/<img[^>]*>/g)) {
      const at = (k) => plain(new RegExp(`\\s${k}="([^"]*)"`).exec(tag)?.[1] ?? ''), src = at('src').replace(/^http:/, 'https:').replace(/^\/\//, 'https://');
      // Yalnız Blogger'ın kendi deposundakiler: başka sitelerden alınmış resimlerin çoğu artık açılmıyor.
      if (!/^https:\/\/(blogger\.googleusercontent|[1-4]\.bp\.blogspot)\.com\//.test(src)) continue;
      const f = src.replace(/\/(?:s|w)\d+[^/]*\/(?=[^/]+$)/, '/s0/');
      if (!f.includes('/s0/') || /\.gif$/i.test(f) || seen.has(f)) continue;
      seen.add(f);
      const name = nameOf(title, f, rule);
      if (!unsafe(`${name} ${title}`)) found.push([f, name]);
    }
    await Promise.all(found.map(async ([f, name]) => {
      const old = known.get(f), size = old ? [old.w, old.h] : await measure(f, 60, `blog:${id}`), shape = size && shapeOf(...size);
      if (!shape) return;
      put(shape, `${id.toLowerCase()}-${box}`, { s: id, n: name, t: f.replace('/s0/', '/w640/'), f, r: '', p: link || f, w: size[0], h: size[1], z: 0 });
      n++; inside++;
    }));
    if (inside >= 100) { box++; inside = 0; }
  }
  if (all.length) state.blog[id] = today;
  return `${all.length} yazı, ${n} resim`;
}

// ── Kelime listesi ──

function words() {
  const index = {};
  for (const shape of Object.keys(SHAPES)) {
    const names = [...boxes.keys()].filter((k) => k.startsWith(shape + '/') && boxes.get(k).size).map((k) => k.slice(2)).sort(), counts = new Map();
    names.forEach((name, i) => {
      for (const o of boxes.get(`${shape}/${name}`).values()) for (const w of new Set(slug(o.n).split('-'))) {
        if (w.length < 3 || NOISE.has(w) || VAGUE.has(w) || /^\d+$/.test(w)) continue;
        const c = counts.get(w) ?? counts.set(w, new Map()).get(w);
        c.set(i, (c.get(i) ?? 0) + 1);
      }
    });
    index[shape] = {
      kutu: names.map((n) => { const en = slug(state.konu[n]?.[0] ?? ''); return en && en !== n ? `${n}|${en}` : n; }),
      kelime: Object.fromEntries([...counts].map(([w, c]) => [w, [...c].sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0])]).sort((a, b) => (a[0] < b[0] ? -1 : 1))),
    };
  }
  writeFileSync(`${OUT}/turk.json`, JSON.stringify(index));
}

const timer = setInterval(save, 120000);
const ids = Object.keys(sites).filter((id) => sites[id].arsiv && (!ONLY || ONLY.split(',').includes(id)));
await Promise.all(ids.map(async (id) => console.log(id.padEnd(10), await (sites[id].arsiv.tur ? blog(id) : big(id)).catch((e) => 'olmadı: ' + e.message))));
clearInterval(timer);
save();
words();
const count = (s) => new Set([...boxes].filter(([k]) => k.startsWith(s + '/')).flatMap(([, m]) => [...m.keys()])).size, left = Object.values(state.konu).filter((k) => k[1] > 0).length;
const z = read(`${OUT}/zaman.json`, {}), own = count('y') + count('d');
if (z.zaman) writeFileSync(`${OUT}/zaman.json`, JSON.stringify({ ...z, zaman: new Date().toISOString(), liste: z.liste ?? z.resim, resim: (z.liste ?? z.resim) + own }));
console.log(`Türk arşivi: ${count('y')} yatay, ${count('d')} dik resim; sırada ${left} konu sayfası, ${((Date.now() - started) / 6e4).toFixed(1)} dk`);
process.exit(0);
