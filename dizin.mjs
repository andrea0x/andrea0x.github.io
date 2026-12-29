/** Listeler yenilendikten sonra aramanın kullandığı dizini kurar: node dizin.mjs [--veri klasör] */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { slug, single, unpack, NOISE } from './motor.js';
import { SHAPES } from './ag.mjs';

const i = process.argv.indexOf('--veri'), OUT = i < 0 ? 'veri' : process.argv[i + 1];
const read = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or);
const konular = read('konular.json'), sites = read('siteler.json');
const load = (path) => Object.fromEntries(Object.entries(read(path, {})).map(([s, g]) => [s, unpack(s, g)]));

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
for (const id of Object.keys(sites).filter((x) => sites[x].depo)) for (const shape of Object.keys(SHAPES)) for (const o of load(`${OUT}/depo/${shape}/${id}.json`)[id] ?? []) unique.add(o.f);
writeFileSync(`${OUT}/kelimeler.json`, JSON.stringify(index));
writeFileSync(`${OUT}/zaman.json`, JSON.stringify({ zaman: new Date().toISOString(), resim: unique.size }));
console.log(`toplam ${total} kayıt, ${unique.size} ayrı resim`);
