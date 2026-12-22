/**
 * Listelerdeki resimlerin renklerini bulur: sitenin küçük kapağı indirilir, bakılır, saklanmaz; listeye yalnızca renk harfleri yazılır.
 *   node renk.mjs [--dakika 20] [--veri klasör] [--site CRAFT,FOURK] [--en 100]
 * Bir kez bakılan resme yeniden bakılmaz. Küçük kapağı olmayan resimleri site açıkken tarayıcı kendisi ölçer.
 * Resim çözmek için sharp gerekir: npm i --no-save sharp
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { AGENT, sleep, hosts, polite, allowed } from './ag.mjs';
import { pack, slug, unpack } from './motor.js';
import { colors, SIDE } from './renk.js';

const arg = (name, value) => { const i = process.argv.indexOf('--' + name); return i < 0 ? value : process.argv[i + 1]; };
const OUT = arg('veri', 'veri'), ONLY = arg('site', ''), MOST = +arg('en', 1e9), started = Date.now(), deadline = started + arg('dakika', 20) * 6e4;
// Bu işlerin node_modules'u başka klasörde olabilir (SHARP=klasör).
const sharp = createRequire((process.env.SHARP ?? process.cwd()) + '/')('sharp');
sharp.concurrency(1);
sharp.cache(false);

/** Kapak bilerek boş bırakılmış olabilir (kırpılmış diye); renk için kırpılmışı da yeter. */
const SMALL = {
  BAT: (f) => f.replace('/img/', '/thumb/'), ACCESS: (f) => f.replace('/full/', '/thumb/'), DOG: (f) => f.replace('/large/', '/small/'),
  TAG: (f) => f.replace('/full/', '/middle/'), GETW: (f) => f.replace('/full/', '/small-retina/'), SU: (f) => f.replace(/-\d+x\d+(\.\w+)$/, '-400x250$1'),
};
const small = (o, tall) => (o.s === 'TR' ? o.t.replace('/high/', '/thumbnail/') : o.t.includes('/w640/') ? o.t.replace('/w640/', '/w200/') : usual(o, tall));
const usual = (o, tall) => (o.s === 'CRAFT' ? o.t.replace('{T}', tall ? '168x300' : '300x168') : o.t || SMALL[o.s]?.(o.f) || '');

// Siteye göre bakılacaklar; öndeki konular önce
const order = JSON.parse(readFileSync('konular.json', 'utf8')).map((k) => k[0]);
const names = [...new Set(order.map((t) => (slug(t) || 'one-cikan') + '.json'))], found = new Map(), queue = new Map();
const paths = ['d', 'y'].flatMap((d) => { const have = new Set(readdirSync(`${OUT}/${d}`)); return [...names.filter((n) => have.has(n)), ...[...have].filter((n) => n.startsWith('tr-'))].map((n) => `${OUT}/${d}/${n}`); });
const read = (path) => Object.entries(JSON.parse(readFileSync(path, 'utf8'))).map(([s, g]) => [s, unpack(s, g)]);
const waiting = new Map();
for (const path of paths) for (const [s, walls] of read(path)) for (const o of walls) {
  if (o.c) found.set(o.f, o.c);
  else if (!waiting.has(o.f)) waiting.set(o.f, { s, url: small(o, path.startsWith(`${OUT}/d/`)) });
}
let none = 0;
for (const [f, x] of waiting) {
  if (found.has(f)) continue;
  if (!x.url) { none++; continue; }
  if (ONLY && !ONLY.split(',').includes(x.s)) continue;
  (queue.get(x.s) ?? queue.set(x.s, []).get(x.s)).push([f, x.url]);
}

const report = {};
async function look(id) {
  const r = (report[id] = { bakilan: 0, olmayan: 0, hata: '' });
  let broken = 0;
  const jobs = queue.get(id).slice(0, MOST)[Symbol.iterator]();
  // Bir siteye aynı anda en çok iki istek; art arda on kez olmazsa o site bu gece bırakılır.
  await Promise.all([0, 1].map(async (lane) => {
    for (const [f, url] of jobs) {
      if (Date.now() > deadline || broken >= 10) return;
      try {
        if (!(await allowed(url))) { r.hata = 'robots.txt'; continue; }
        const data = await polite(new URL(url).host + '#' + lane, 250, async () => {
          const a = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': AGENT } });
          if (a.status === 404 || a.status === 410) return null;
          // "Çok hızlısın" diyen siteye bundan sonra seyrek gidilir.
          if (a.status === 429 || a.status === 403) { const h = hosts.get(new URL(url).host + '#' + lane); h.gap = Math.min(h.gap * 3, 8000); await sleep(15000); }
          if (!a.ok) throw new Error(a.status);
          return Buffer.from(await a.arrayBuffer());
        });
        broken = 0;
        const code = data && (await sharp(data).resize(SIDE, SIDE, { fit: 'fill' }).flatten({ background: '#000' }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
          .then((x) => colors(x.data, x.info.channels), () => null));
        found.set(f, code || '-');
        if (code) r.bakilan++; else r.olmayan++;
      } catch (e) { broken++; r.hata = String(e.cause?.code ?? e.message).slice(0, 40); await sleep(1000); }
    }
  }));
}
function save() {
  for (const path of paths) {
    let changed = false;
    const all = read(path);
    for (const [, walls] of all) for (const o of walls) if (!o.c && found.has(o.f)) { o.c = found.get(o.f); changed = true; }
    if (changed) writeFileSync(path, JSON.stringify(Object.fromEntries(all.map(([s, walls]) => [s, pack(walls)]))));
  }
}
const timer = setInterval(save, 300000);
await Promise.race([Promise.all([...queue.keys()].map(look)), sleep(deadline - Date.now() + 40000)]);
clearInterval(timer);
save();
for (const [id, r] of Object.entries(report)) console.log(`${id.padEnd(10)} ${String(r.bakilan).padStart(6)} renk ${String(r.olmayan).padStart(5)} okunamadı ${String(queue.get(id).length - r.bakilan - r.olmayan).padStart(6)} kaldı ${r.hata}`);
console.log(`toplam ${[...found.values()].filter((c) => c !== '-').length} resmin rengi belli, ${none} resmin kapağı yok, ${((Date.now() - started) / 6e4).toFixed(1)} dk`);
process.exit(0);
