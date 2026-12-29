/**
 * Hareketli resimler: Discord bölümündeki GIF banner ve avatarlar.
 *   node gif.mjs [--dakika 12] [--veri klasör] [--site TENOR,PFPS]   → veri/gif.json
 * { s: siteler (dosya, kapak ve sayfa adresinin kalıbı), k: konular, l: [[site, adresin değişen parçası, en, boy, ad, konular]] }
 * Yalnızca adres, ad ve ölçü yazılır. robots.txt'ye uyulur, her sunucuya sırayla ve aralıklı gidilir. Eski sonuçlar korunur.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { plain, unsafe, matches, slug } from './motor.js';
import { AGENT, sleep, polite, request, rules, allowed } from './ag.mjs';

const arg = (name, value) => { const i = process.argv.indexOf('--' + name); return i < 0 ? value : process.argv[i + 1]; };
const OUT = arg('veri', 'veri'), ONLY = arg('site', ''), deadline = Date.now() + arg('dakika', 12) * 6e4, late = () => Date.now() > deadline;

/** {0}, {1}: listede "/" ile ayrılmış parçalar. Kapağı olmayanlarınki tarayıcıda küçültülür. */
const SITES = {
  PFPS: { ad: 'pfps.gg', url: 'https://pfps.gg', f: 'https://cdn.pfps.gg/{0}s/{1}.gif', p: 'https://pfps.gg/{0}/{1}' },
  TENOR: { ad: 'Tenor', url: 'https://tenor.com', f: 'https://media1.tenor.com/m/{0}AAAAC/{1}.gif', t: 'https://media.tenor.com/{0}AAAAx/{1}.webp' },
  GIPHY: { ad: 'GIPHY', url: 'https://giphy.com', f: 'https://media.giphy.com/media/{0}/giphy.gif', t: 'https://media.giphy.com/media/{0}/giphy.webp', p: 'https://giphy.com/gifs/{0}' },
  GIFDB: { ad: 'GIFDB', url: 'https://gifdb.com', f: 'https://gifdb.com/images/{0}.gif', p: 'https://gifdb.com/gif/{1}.html' },
  GIFIMAGE: { ad: 'GIFimage', url: 'https://gifimage.net', f: 'https://gifimage.net/gifs/{0}.gif', p: 'https://gifimage.net/gif/{0}.html' },
};
/** Bir siteden en çok bu kadar resim saklanır. */
const MOST = 7000;

/** Discord bölümünün konuları: banner ve avatar olarak ayrı ayrı aranır */
const MAIN = 'anime,aesthetic,dark,neon,cyberpunk,game,lofi,pixel art,vaporwave,galaxy,samurai,wolf,dragon,sakura,car,purple,black,skull,cute,nature,football'.split(',');
const MORE = ('naruto,one piece,luffy,zoro,goku,dragon ball,demon slayer,jujutsu kaisen,gojo,sukuna,itachi,sasuke,kakashi,attack on titan,levi,tokyo ghoul,kaneki,bleach,ichigo,chainsaw man,makima,berserk,guts,death note,hunter x hunter,killua,solo leveling,blue lock,spy x family,zero two,rem,hatsune miku,evangelion,' +
  'valorant,league of legends,arcane,jinx,minecraft,genshin impact,counter strike,gta,roblox,fortnite,hollow knight,undertale,sonic,pokemon,kirby,mario,zelda,cyberpunk edgerunners,honkai star rail,overwatch,among us,' +
  'spiderman,batman,joker,deadpool,iron man,star wars,darth vader,rick and morty,moon knight,venom,naruto rain,' +
  'space,stars,moon,night sky,rain,city night,sunset,ocean,waves,clouds,snow,forest,fire,blue fire,lightning,flowers,rose,butterfly,cat,black cat,dog,panda,fox,lion,tiger,snake,crow,shark,' +
  'glitch,matrix,abstract,smoke,gradient,red aesthetic,blue aesthetic,pink aesthetic,green aesthetic,white,gold,heart,angel,demon,ninja,katana,knight,robot,astronaut,ghost,halloween,christmas,gothic,emo,vampire,horror,fantasy,magic,manga,boy,girl,couple,matching,music,headphones,dj,sad,love,meme,money,gun,hacker,typing,drift,jdm,bmw,motorcycle,football messi,ronaldo,basketball,turkey flag,' +
  'galatasaray,fenerbahce,besiktas,trabzonspor,icardi,osimhen,arda guler,turkey,ataturk,istanbul,kurtlar vadisi,cute couple,heart,crown,king,angel,demon,ghost,alone,sad,sword,knight,mask,eyes,smoke').split(',');

const list = new Map(), old = existsSync(`${OUT}/gif.json`) ? JSON.parse(readFileSync(`${OUT}/gif.json`, 'utf8')) : { k: [], l: [], s: {} };
const names = new Map(), key = (s, x) => `${s} ${x}`, ids = Object.keys(SITES);
const tidy = (s) => plain(plain((s ?? '').replace(/\\u([0-9a-f]{4})/gi, (_, c) => String.fromCharCode(parseInt(c, 16))))).replace(/ ?'s\b/g, '').replace(/<[^>]*>/g, ' ').replace(/\b(?:animated )?(?:gifs?|stickers?|pfps?|icons?|profile (?:picture|banner)|discord)\b/gi, ' ').replace(/[_+-]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter((w, i, all) => all.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === i).join(' ').slice(0, 90);
/** Siteler süzse de adı uygunsuz olanlar alınmaz. */
const BAD = /\b(?:sex\w*|hot girl|bikini|thigh\w*|boob\w*|butt|ass|kiss\w*|strip\w*|lingerie|twerk\w*|fuck\w*|shit|bitch|nigg\w*|dick|cum|horny|weed|smok(?:e|ing) weed|cocaine|suicid\w*|gore|blood\w* face|nazi\w*|hitler|middle finger|flip(?:ping)? off|love lean|blunt|belle delphine|mommy|tight waist|come to school|thong|topless|naked|nude\w*|panties|underwear)\b/i;

/** Adından anlaşılmayan, gözle bakılıp çıkarılan uygunsuzlar (pfps.gg numaraları) */
const OUT_OF = new Set('50553-51563 41368-cat 5117-banner 8729-holdingknifes 5762-body 2739-i 6676-stuck 6170-belle 66798-251051 6723-tattoo 52596-tight 62352-ketchup 38092-dont 35327-asian 10640-mommy 19753-bolsonaro 76557-old 8236-cat 1256-hardegger 5714-blunt 2667-e 5449-idk'.split(' '));
function add(s, x, w, h, name, topic = '', more = '', bytes = 0) {
  if (OUT_OF.has(x.replace(/^\w+\/(\w+-\w+).*/, '$1'))) return false;
  const n = tidy(name);
  if (!(w >= 200 && h >= 120 && Math.max(w, h) >= 280 && w / h > 0.5 && w / h < 6) || unsafe(`${n} ${more}`) || BAD.test(`${n} ${more}`)) return false;
  const k = key(s, x), had = list.get(k);
  if (had) { if (topic) had.k.add(topic); return false; }
  // Aynı hareketli resim birkaç sitede de olabiliyor.
  const same = `${slug(n)} ${w}x${h}`, twin = bytes > 99 && `${bytes} ${w}x${h}`, first = (twin && names.get(twin)) || (n.length > 6 && names.get(same));
  if (first) { if (topic) list.get(first)?.k.add(topic); return false; }
  names.set(same, k);
  if (twin) names.set(twin, k);
  list.set(k, { s, x, w, h, n, b: twin ? bytes : 0, k: new Set(topic ? [topic] : []) });
  return true;
}
for (const [i, x, w, h, n, k, b] of old.l) { const s = Object.keys(old.s)[i]; if (SITES[s]) { add(s, x, w, h, n, '', '', parseInt(b ?? '0', 36)); for (const t of k ? k.split(',') : []) list.get(key(s, x))?.k.add(old.k[parseInt(t, 36)]); } }
const before = new Set(list.keys());

async function page(url) {
  if (late() || !(await allowed(url))) return '';
  const { origin, host } = new URL(url), { delay } = await rules(origin);
  return polite(host, Math.max(1100, delay * 1000), async () => {
    const r = await request(url);
    if ([401, 403, 429, 503].includes(r.code)) throw new Error(String(r.code));
    return r.code === 200 ? r.body.toString() : '';
  });
}
let turn = 0;
/** Gerçekten hareketli resim mi, ölçüsü ne? Dosyanın yalnızca başına bakılır. */
async function gifSize(url) {
  if (!(await allowed(url))) return null;
  // Sunucu başına dört sıra; süre dolduysa bekleyenler boşa sorulmaz.
  return polite(`${new URL(url).host}#${turn++ % 4}`, 250, async () => {
    if (late()) return null;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await fetch(url, { signal: stop.signal, headers: { 'User-Agent': AGENT, Range: 'bytes=0-63' } });
      if (!r.ok) return null;
      const { value: b } = await r.body.getReader().read();
      return b?.length > 9 && String.fromCharCode(...b.subarray(0, 4)) === 'GIF8' ? [b[6] | (b[7] << 8), b[8] | (b[9] << 8), +(r.headers.get('content-range')?.split('/')[1] ?? r.headers.get('content-length') ?? 0)] : null;
    } catch { return null; } finally { clearTimeout(timer); stop.abort(); }
  });
}
/** Her gece başka yerden başlar; süre bitince kalanlar ertesi güne kalır. */
const day = Math.floor(Date.now() / 864e5), turned = (a) => { const at = (day * 37) % a.length; return old.l.length ? [...a.slice(at), ...a.slice(0, at)] : a; };
const SOME = arg('konu', '').split(',').filter(Boolean);
const asks = (tails) => SOME.length ? SOME.flatMap((t) => tails.map((x) => [t, x])) : turned([...tails.flatMap((x) => MAIN.map((t) => [t, x])), ...MORE.map((t) => [t, '']), ...MORE.map((t) => [t, 'banner'])]);

const JOBS = {
  async TENOR() {
    for (const [t, tail] of asks(['banner', 'pfp', 'aesthetic', ''])) {
      const html = await page(`https://tenor.com/search/${slug(`${t} ${tail}`)}-gifs`), at = html.indexOf('"universal":{');
      if (late()) return;
      const state = /<script id="store-cache"[^>]*>(.*?)<\/script>/s.exec(html)?.[1];
      if (at < 0 || !state) continue;
      for (const r of Object.values(JSON.parse(state).universal?.search ?? {}).flatMap((x) => x.results ?? [])) {
        const g = r.media_formats?.gif, m = /\/m\/([\w-]+)AAAAC\/([^/]+)\.gif$/.exec(g?.url ?? '');
        if (m && r.media_formats.webp) add('TENOR', `${m[1]}/${m[2]}`, ...g.dims, r.h1_title || r.content_description, t, `${r.content_description} ${(r.tags ?? []).join(' ')}`);
      }
    }
  },
  async GIPHY() {
    for (const [t, tail] of asks(['banner', 'aesthetic', ''])) {
      const html = (await page(`https://giphy.com/search/${slug(`${t} ${tail}`)}`)).replaceAll('\\"', '"');
      if (late()) return;
      for (const part of html.split('"type":"gif","id":"').slice(1)) {
        const id = /^\w+/.exec(part)?.[0], size = /"original":\{"height":"(\d+)","width":"(\d+)"/.exec(part), name = /"title":"([^"]*)"/.exec(part)?.[1] ?? '';
        if (id && size && /"rating":"(?:g|pg)"/.test(part)) add('GIPHY', id, +size[2], +size[1], name.replace(/ GIF.*$/i, '').replace(/ by .*$/, '') || t, t, name);
      }
    }
  },
  async GIFDB() {
    for (const t of turned([...MAIN, 'discord pfp', 'discord banner', ...MORE])) for (let n = 1; n <= (MAIN.includes(t) ? 3 : 1); n++) {
      const html = await page(`https://gifdb.com/${slug(t)}${n > 1 ? '?page=' + n : ''}`);
      if (late()) return;
      const found = [...html.matchAll(/"name": "([^"]*)",\s*"image": "https:\/\/gifdb\.com\/images\/([\w/-]+)\.gif"/g)];
      await Promise.all(found.map(async ([, name, x]) => {
        if (list.has(key('GIFDB', x))) return add('GIFDB', x, 400, 400, name, t);
        const size = await gifSize(`https://gifdb.com/images/${x}.gif`);
        if (size) add('GIFDB', x, size[0], size[1], name, t, '', size[2]);
      }));
      if (!found.length) break;
    }
  },
  async GIFIMAGE() {
    for (const t of turned([...MAIN, 'discord banner', ...MORE])) for (let n = 1; n <= (MAIN.includes(t) ? 3 : 1); n++) {
      const html = await page(`https://gifimage.net/${slug(t)}${n > 1 ? '/page/' + n : ''}`), found = [...html.matchAll(/"name": "([^"]*)",[^{}]*?"contentUrl": "https:\/\/gifimage\.net\/gifs\/([^"]+)\.gif",[^{}]*?"width": (\d+),\s*"height": (\d+)/g)];
      if (late()) return;
      for (const [, name, x, w, h] of found) add('GIFIMAGE', x, +w, +h, name, t);
      if (!found.length) break;
    }
  },
  /** Burada resimler zaten Discord için; site haritasındaki bütün GIF'ler alınır, banner'lar önce. */
  async PFPS() {
    const maps = [...(await page('https://pfps.gg/sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => plain(m[1])).filter((u) => /type=(?:pfps|banners)/.test(u)).sort((a, b) => /banners/.test(b) - /banners/.test(a));
    for (const map of maps) {
      const all = [...(await page(map)).matchAll(/<image:loc>https:\/\/cdn\.pfps\.gg\/(pfp|banner)s\/([^<]+)\.gif<\/image:loc>/g)];
      await Promise.all(all.map(async ([, kind, file]) => {
        const x = `${kind}/${plain(file)}`;
        if (late() || list.has(key('PFPS', x))) return;
        const size = await gifSize(`https://cdn.pfps.gg/${kind}s/${plain(file)}.gif`);
        if (size) add('PFPS', x, size[0], size[1], plain(file).replace(/^[\d-]+/, ''), '', '', size[2]);
      }));
    }
  },
};

await Promise.all(Object.entries(JOBS).filter(([s]) => !ONLY || ONLY.split(',').includes(s)).map(async ([s, job]) => {
  const t0 = Date.now();
  let why = 'bitti';
  try { await job(); if (late()) why = 'süre doldu'; } catch (e) { why = e.message; }
  console.log(s.padEnd(9), [...list.values()].filter((o) => o.s === s).length, 'resim,', [...list].filter(([k, o]) => o.s === s && !before.has(k)).length, 'yeni,', Math.round((Date.now() - t0) / 1000), 'sn,', why);
}));

const topics = [...MAIN, ...MORE], all = [], count = {};
// En yeni bulunanlar başta; çoğalınca en eskiler düşer.
for (const o of [...[...list].filter(([k]) => !before.has(k)), ...[...list].filter(([k]) => before.has(k))].map((x) => x[1])) {
  if ((count[o.s] = (count[o.s] ?? 0) + 1) > MOST) continue;
  for (const t of MAIN) if (matches(o.n, t)) o.k.add(t);
  all.push([ids.indexOf(o.s), o.x, o.w, o.h, o.n, [...o.k].map((t) => topics.indexOf(t)).filter((i) => i >= 0).sort((a, b) => a - b).map((i) => i.toString(36)).join(','), ...(o.b ? [o.b.toString(36)] : [])]);
}
if (all.length < old.l.length * 0.7) throw new Error(`Liste küçüldü (${old.l.length} → ${all.length}), eskisi kalsın.`);
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/gif.json`, JSON.stringify({ s: SITES, k: topics, l: all }));
console.log('toplam', all.length, 'hareketli resim', Math.round(JSON.stringify(all).length / 1024), 'KB');
process.exit(0);
