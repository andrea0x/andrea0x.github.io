/**
 * Depolar: elle kural yazılmamış duvar kâğıdı sitelerinin resimlerini toplar.
 *   node depo.mjs [--dakika 20] [--veri klasör] [--site HATTER,QING] [--sayfa 40]   siteleri gezer → veri/depo/{y,d}/site.json
 *   node depo.mjs --dagit [--veri klasör]                                            toplananları konu listelerine dağıtır
 * siteler.json'daki "depo" alanı: { tur: 'wp' (WordPress resim listesi) | 'blog' (Blogger yazıları) | 'harita' (site haritası) | 'git' (GitHub koleksiyonu), host }
 * 'git' türü: GitHub'daki duvar kâğıdı koleksiyonu; dosyaların listesi depodan, boyutları dosyaların başından okunur. "yok": alınmayacak yollar.
 * "harita" türünde resim sayfalarındaki asıl dosya, en büyük resmi verenin sayfanın neresinde durduğu öğrenilerek bulunur.
 * Aynı siteye sırayla ve aralıklı gidilir, robots.txt'nin kapattığı sayfalara girilmez. Her gece kaldığı yerden sürer.
 */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { slug, plain, unsafe, keywords, matches, pack, unpack, join, NOISE } from './motor.js';
import { sleep, polite, request, rules, allowed, measure, SHAPES } from './ag.mjs';

const arg = (name, value) => { const i = process.argv.indexOf('--' + name); return i < 0 ? value : process.argv[i + 1]; };
const MINUTES = +arg('dakika', 20), OUT = arg('veri', 'veri'), ONLY = arg('site', ''), PAGES = +arg('sayfa', 1e9);
const read = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or);
const today = Math.floor(Date.now() / 864e5), started = Date.now(), deadline = started + MINUTES * 6e4, late = () => Date.now() > deadline;
const sites = read(arg('liste', 'siteler.json'));
/** Bir siteden en çok bu kadar resim saklanır. */
const MOST = 6000;
const state = read(`${OUT}/depo/durum.json`, {});
for (const id of Object.keys(state)) if (!sites[id]?.depo) delete state[id];
for (const s of Object.keys(SHAPES)) mkdirSync(`${OUT}/depo/${s}`, { recursive: true });

const file = (shape, id) => `${OUT}/depo/${shape}/${id}.json`;
const stored = (shape, id) => { const g = read(file(shape, id)); return g ? unpack(id, g[id]) : []; };
const shapeOf = (w, h) => Object.keys(SHAPES).find((s) => SHAPES[s].near(w, h) && SHAPES[s].sharp(w, h));
const hash = (s) => { let h = 7; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); return h >>> 0; };

async function body(url) {
  if (!(await allowed(url))) return null;
  const { origin, host } = new URL(url), { delay } = await rules(origin);
  return polite(host, Math.max(1000, delay * 1000), async () => {
    // Yavaş sunucuya bir kez daha sorulur.
    const r = await request(url).catch(async () => { await sleep(3000); return request(url); });
    if (r.code === 429) { await sleep(20000); throw new Error('429'); }
    if ([403, 401, 503].includes(r.code)) throw new Error(String(r.code));
    return r.code === 200 ? r.body : null;
  });
}
const text = async (url) => {
  const b = await body(url);
  if (!b) return '';
  return (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b, { maxOutputLength: 6e7 }) : b).toString();
};

// ── Adlar ──

/** Resmi anlatmayan dosya adları: IMG_1234, wp9328568, cropped-logo… */
const DULL = /^(?:img|image|images?|photo|pic|picture|dsc[nf]?|wp|wallpaper|screenshot|untitled|unnamed|download|file|original|full|large|[a-f0-9-]{12,}|av[vx]\w*|\w{24,}|[\d\W_]+|\w{0,3}\d{3,}\w*)$/i;
const JUNK = /logo|favicon|avatar|banner|sprite|placeholder|gravatar|screenshot|cropped-|emoji|app-?store|google-?play|default[-_]?(?:image|og|share)|og[-_]?(?:image|default)|social|advert|\bads?\b/i;
const tidy = (s) => plain(plain(s ?? '')).replace(/<[^>]*>/g, ' ').replace(/[_+]+/g, ' ').replace(/\.(?:jpe?g|png|webp|avif)$/i, '').replace(/\s+/g, ' ').trim();
const EMPTY = new Set('img image dsc dscn pxl scaled edited copy final attachment menu default thumb preview collage untitled part post article min webp jpg jpeg png pexels unsplash pixabay shutterstock istock adobestock freepik'.split(' '));
const useful = (s) => (/\bAVvX|[\w-]{45,}/.test(s) ? 0 : keywords(s).filter((w) => !DULL.test(w) && !EMPTY.has(w)).length);
/** Verilenlerden resmi anlatan ilk ad */
const best = (...names) => { const all = names.map(tidy).filter((n) => n && !/https?:/.test(n)); return (all.find((n) => useful(n) > 0) ?? '').replace(/(?<=\w)-(?=\w)/g, ' ').slice(0, 110); };
const tail = (url) => { let s = url.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop(); try { s = decodeURIComponent(s); } catch { /* olduğu gibi kalsın */ } return s.replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').replace(/\b\d+x\d+\b/g, ' '); };

// ── Siteler ──

/** Bir sitenin bulunanları; [add] yeni ve ekrana uygunsa ekler. */
function shelf(id) {
  // Imgur kapakları küçülten servise kapalı: oradaki dosyaların kapağı açılmıyor.
  const closed = (o) => o.f.startsWith('https://i.imgur.com/'), all = { y: stored('y', id).filter((o) => !closed(o)), d: stored('d', id).filter((o) => !closed(o)) }, have = new Set([...all.y, ...all.d].map((o) => o.f)), pages = new Set([...all.y, ...all.d].map((o) => o.p));
  let fresh = 0;
  return {
    all, have, pages, get size() { return have.size; }, get fresh() { return fresh; },
    add(o) {
      const shape = shapeOf(o.w, o.h);
      if (!shape || closed(o) || have.has(o.f) || unsafe(`${o.n} ${tail(o.f)} ${tail(o.p)}`)) return false;
      have.add(o.f); pages.add(o.p); all[shape].push({ s: id, t: '', r: '', z: 0, ...o }); fresh++;
      return true;
    },
    save() { for (const s of Object.keys(all)) if (all[s].length) writeFileSync(file(s, id), JSON.stringify({ [id]: pack(all[s]) })); },
  };
}

/** WordPress: ortam listesinin tamamı, sayfa sayfa. Önce yeni yüklenenler, sonra geçen sefer kalınan yer. */
async function wp(id, rule, st, box) {
  const one = async (page) => {
    const raw = await text(`${rule.host}/wp-json/wp/v2/media?media_type=image&per_page=${rule.per ?? 100}&page=${page}&_fields=id,title,alt_text,source_url,link,media_details`);
    let all;
    try { all = JSON.parse(raw.slice(raw.search(/[[{]/))); } catch { return 0; }
    if (!Array.isArray(all) || !all.length) return 0;
    let known = 0;
    for (const o of all) {
      const { width: w, height: h, sizes } = o.media_details ?? {}, f = join(rule.host, o.source_url ?? '');
      if (!f || !w || !h || JUNK.test(tail(f)) || /\.(?:gif|svg|avif)$/i.test(f)) continue;
      if (box.have.has(f)) { known++; continue; }
      const parts = new URL(o.link || f).pathname.split('/').filter(Boolean);
      const small = Object.values(sizes ?? {}).filter((x) => x.width >= 400 && x.width < w && x.height > 0 && Math.abs(Math.log(x.width / x.height / (w / h))) < 0.012).sort((a, b) => a.width - b.width)[0];
      const n = best(o.title?.rendered, o.alt_text, tail(f), parts.length > 1 ? tail(parts.at(-2)) : '');
      if (n) box.add({ n, t: small ? join(rule.host, small.source_url) : '', f, w: +w, h: +h, p: o.link || f });
    }
    return known === all.length ? -1 : 1;
  };
  let n = 0;
  for (let p = 1; n < PAGES && !late(); p++) { n++; const r = await one(p); if (r <= 0 || !st.derin) break; if (p >= st.derin) break; }
  for (let p = st.derin ?? 2; n < PAGES && !late() && box.size < MOST; p++) { n++; if (!(await one(p))) { st.derin = 1e6; break; } st.derin = p + 1; }
  if (st.derin === 1e6) st.bitti = today;
  return n;
}

/** Blogger: bütün yazılardaki, Blogger'ın kendi deposunda duran resimler. */
async function blog(id, rule, st, box) {
  let n = 0;
  for (let at = st.derin ?? 1; n < PAGES && !late() && box.size < MOST; at += 50) {
    let all = [];
    try { all = JSON.parse(await text(`${rule.host}/feeds/posts/default?alt=json&max-results=50&start-index=${at}`)).feed.entry ?? []; } catch (e) { if (/^\d+$/.test(e.message)) throw e; }
    n++;
    if (!all.length) { delete st.derin; st.bitti = today; break; }
    const found = all.flatMap((e) => {
      const title = tidy(e.title.$t), p = e.link.find((x) => x.rel === 'alternate')?.href ?? '';
      return unsafe(title) ? [] : [...(e.content?.$t ?? '').matchAll(/<img[^>]*>/g)].flatMap(([tag]) => {
        const get = (k) => plain(new RegExp(`\\s${k}="([^"]*)"`).exec(tag)?.[1] ?? ''), src = get('src').replace(/^(?:http:)?\/\//, 'https://');
        const f = src.replace(/\/(?:s|w)\d+[^/]*\/(?=[^/]+$)|=(?:s|w)\d+[^=/]*$/, (x) => (x[0] === '=' ? '=s0' : '/s0/'));
        if (!/^https:\/\/(?:blogger\.googleusercontent|[1-4]\.bp\.blogspot)\.com\//.test(f) || !/\/s0\/|=s0$/.test(f) || /\.gif$/i.test(f) || box.have.has(f)) return [];
        return [{ f, n: best(title, get('alt'), get('title'), tail(f)), t: f.replace('/s0/', '/w640/').replace(/=s0$/, '=w640'), p: p || f, w: +get('data-original-width'), h: +get('data-original-height') }];
      });
    });
    await Promise.all(found.filter((x) => x.n).map(async (x) => { const s = x.w && x.h ? [x.w, x.h] : await measure(x.f, 60, 'blog:' + id); if (s) box.add({ ...x, w: s[0], h: s[1] }); }));
    st.derin = at + 50;
  }
  return n;
}

/** Depolarda resim olmayan ya da küçük kopyaların durduğu yerler ile alınmayacak klasörler */
/** Etiketlerle adlandırılmış dosyalarda uygunsuz olabilecek insan ve anime çizimleri baştan atlanır. */
const PEOPLE = /(?:^|[-_ .])(?:barefoot|feet|foot|legs?|thighs?|skirts?|stockings?|cleavage|breasts?|chest|swimwear|swimming|midriff|navel|belly|bare|maid|bed|blush\w*|bondage|panties|leotard|bunny_?girl|1girls?|\d?girls?|waifus?|wom[ae]n|shorts?|tail_?girl|lying|miniskirt|bodysuit|catgirl|cosplay|model)(?=[-_ .]|$)/i;
const SKIP = /(?:^|\/)(?:[^/]*(?:thumb|preview|compress|optimi[sz]ed|screenshot|\.themes|low.?res|xcassets|favicon|nsfw|ecchi|hentai|waifu|lewd|girls?\b)[^/]*|icons?|logos?|assets\/icons?|src|docs?|test\w*|memes?|small|android|tiles?)\//i;
/** Dosya adında resmi anlatmayan parçalar: sıra numarası, sitelerin verdiği kod, çekenin adı */
const CODES = /\b(?:wallpaperflare(?: com)?|uhdpaper(?: com)?|pxfuel|imgur|\w*unsplash|\w*wallhaven|\w*pexels|ign|upscaled?|thumbnail|wallpapers?|walls?|desktop|mobile|phone|fhd|hd|uhd|\dk|\d+p|\d{3,5} ?x ?\d{3,5}|\d+)\b/gi;
const git = (...a) => new Promise((ok, no) => execFile('git', a, { maxBuffer: 1e8, timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (e, out) => (e ? no(new Error('depo okunamadı')) : ok(out))));
const treeOf = async (rule) => {
  const dir = mkdtempSync(tmpdir() + '/depo-');
  try {
    await git('clone', '-q', '--depth', '1', '--filter=blob:none', '--no-checkout', rule.host, dir);
    const no = rule.yok && new RegExp(rule.yok, 'i');
    return (await git('-C', dir, 'ls-tree', '-r', '-z', 'HEAD')).split('\0').map((l) => /^100\d+ blob (\w+)\t([\s\S]+)$/.exec(l)).filter((m) => m && /\.(?:jpe?g|png|webp)$/i.test(m[2]) && !SKIP.test(m[2]) && !PEOPLE.test(m[2].split('/').pop()) && !no?.test(m[2])).map((m) => ({ sha: m[1], path: m[2] }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
/** Bütün koleksiyonların listesi bir kez okunur; birden çok depoda duran dosya yalnız ilkine yazılır. */
let trees;
const collections = () => (trees ??= (async () => {
  const ids = Object.keys(sites).filter((id) => sites[id].depo?.tur === 'git'), out = {}, seen = new Set();
  for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(async (id) => { out[id] = await treeOf(sites[id].depo).catch(() => null); }));
  for (const id of ids) if (out[id]) out[id] = out[id].filter(({ sha }) => !seen.has(sha) && seen.add(sha));
  return out;
})());
/** Klasör ve dosya adından resmin adı; ikisi de bir şey anlatmıyorsa boş */
function titled(path) {
  const parts = path.replace(/\.\w+$/, '').split('/').map((x) => x.replace(/[-_.()[\]&+]+/g, ' ').replace(/(?<=\p{Ll})(?=\p{Lu}\p{Ll})/gu, ' ')), file = parts.pop();
  const say = (x) => tidy(x.replace(CODES, ' ').replace(/\b(?=\w*\d)(?=\w*[a-z])\w{6,}\b/gi, ' ').replace(/(?<!\p{L})\p{L}(?!\p{L})/gu, ' '));
  // Unsplash dosyalarının adı resmi değil çekeni söyler.
  const own = /unsplash|pexels/i.test(file) ? '' : say(file), folder = parts.map(say).filter((x) => useful(x) && !/^(?:images?|misc|others?|all|random|uncategorized|unsorted|unthemed|favou?rites|backgrounds?|main|data|files|imgur|general|cool)$/i.test(x)).at(-1) ?? '';
  const name = useful(own) ? own : '';
  return (name && folder && !name.toLowerCase().includes(folder.toLowerCase()) ? `${name} · ${folder}` : name || folder).slice(0, 110);
}
async function gitRepo(id, rule, st, box) {
  const files = (await collections())[id], repo = new URL(rule.host).pathname, no = new Set(st.yok ?? []);
  if (!files) throw new Error('depo okunamadı');
  const at = (path) => path.split('/').map(encodeURIComponent).join('/'), raw = (path) => `https://raw.githubusercontent.com${repo}/HEAD/${at(path)}`;
  // Depodan silinmiş resimler listeden de çıkar.
  const live = new Set(files.map((x) => raw(x.path)));
  for (const s of Object.keys(box.all)) box.all[s] = box.all[s].filter((o) => live.has(o.f));
  const todo = files.map((x) => ({ ...x, f: raw(x.path), n: titled(x.path), k: hash(x.path) })).filter((x) => x.n && !box.have.has(x.f) && !no.has(x.k.toString(36))).sort((a, b) => a.k - b.k);
  let n = 0, fails = 0;
  await Promise.all([0, 1, 2].map(async (lane) => {
    for (let x; (x = todo.pop()) && !late() && n < PAGES * 20 && box.size < MOST;) {
      n++;
      const s = await measure(x.f, 80, 'git:' + lane + (hash(id) % 3));
      // Art arda okunamayan dosyalar GitHub'ın yavaşlattığını gösterir; kalanı sonraki geceye bırakılır.
      if (!s) { if (++fails > 25) break; continue; }
      fails = 0;
      if (!box.add({ n: x.n, f: x.f, w: s[0], h: s[1], p: `${rule.host}/blob/HEAD/${at(x.path)}` })) no.add(x.k.toString(36));
    }
  }));
  st.yok = [...no];
  if (fails > 25) throw new Error('dosyalar okunamıyor');
  if (!todo.length) st.bitti = today;
  return n;
}

const LISTY = /\/(?:tags?|categor(?:y|ies)|kategori\w*|etiket\w*|authors?|users?|page|search|collections?|feed|blog|about|contact|privacy|terms|dmca|faq|login|topics?)(?:\/|$|-)/i;
const PICTURE = /\.(?:jpe?g|png|webp)(?:$|[?#])/i;
const decode = (s) => plain(s.replace(/<!\[CDATA\[|\]\]>/g, '').trim());

/** Site haritasındaki resim sayfaları: { p: sayfa, i: haritada yazan resimler [adres, ad] } */
async function pagesOf(rule, st) {
  const { maps } = await rules(rule.host), start = rule.harita ? [rule.harita].flat() : [...new Set([...maps.map((m) => join(rule.host, m)), ...['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml'].map((x) => rule.host + x)])];
  const leaves = [], entries = new Map(), seen = new Set();
  const take = (xml) => {
    for (const [, b] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const p = decode(/<loc>([\s\S]*?)<\/loc>/.exec(b)?.[1] ?? '');
      if (!p.startsWith('http') || PICTURE.test(p)) continue;
      entries.set(p, [...b.matchAll(/<image:image>([\s\S]*?)<\/image:image>/g)].slice(0, 20).map(([, x]) => [decode(/<image:loc>([\s\S]*?)<\/image:loc>/.exec(x)?.[1] ?? ''), decode(/<image:(?:title|caption)>([\s\S]*?)<\/image:(?:title|caption)>/.exec(x)?.[1] ?? '')]).filter((x) => x[0]));
    }
  };
  const inner = (xml) => [...xml.matchAll(/<sitemap>[\s\S]*?<loc>([\s\S]*?)<\/loc>/g)].map((x) => decode(x[1])).filter((u) => u.startsWith('http'));
  for (const u of start) {
    if (seen.has(u) || leaves.length || entries.size > 30) break;
    seen.add(u);
    const xml = await text(u).catch(() => '');
    const more = inner(xml);
    if (more.length) leaves.push(...more); else take(xml);
  }
  if (leaves.length) {
    const good = leaves.filter((u) => !/categor|kategori|tag|author|user|page-sitemap|pages|static|news|video/i.test(u.split('/').pop()));
    const list = (good.length ? good : leaves).sort((a, b) => hash(a) - hash(b)), from = (st.harita ?? 0) % list.length;
    st.haritalar = list.length;
    for (const u of [...list, ...list].slice(from, from + Math.min(4, list.length))) {
      const xml = await text(u).catch(() => ''), more = inner(xml);
      if (more.length) for (const v of more.slice(0, 2)) take(await text(v).catch(() => '')); else take(xml);
    }
  }
  let all = [...entries].map(([p, i]) => ({ p, i })).filter(({ p }) => new URL(p).pathname.length > 2 && !LISTY.test(new URL(p).pathname));
  // Aynı sayfanın öteki dillerdeki kopyaları
  const lang = (p) => /^\/[a-z]{2}(?:-[a-z]{2})?\//i.test(new URL(p).pathname), plainOnes = all.filter(({ p }) => !lang(p));
  if (plainOnes.length > all.length / 20) all = plainOnes;
  return all.map((x) => ({ ...x, k: hash(x.p) })).sort((a, b) => a.k - b.k);
}

/** Site haritası olmayan sitede liste sayfalarındaki resimli bağlantılar; her seferinde birkaç sayfa daha derine inilir. */
async function listed(rule, st) {
  const out = new Map(), from = st.on ?? 1;
  let empty = 0;
  for (let n = from; n < from + 8 && empty < 2; n++) {
    let found = 0;
    for (const u of n === 1 ? ['/'] : st.bicim ? [st.bicim.replace('#', n)] : ['/page/#/', '/?page=#'].map((x) => x.replace('#', n))) {
      const html = await text(rule.host + u).catch(() => '');
      for (const [, a, inner] of html.matchAll(/<a\s([^>]*)>((?:(?!<\/a>)[\s\S]){0,3000})/gi)) {
        const p = join(rule.host, attrs(a).href ?? '');
        if (!/<img|background-image/i.test(inner) || !p.startsWith(new URL(rule.host).origin) || PICTURE.test(p) || p.includes('#') || new URL(p).pathname.length < 3 || LISTY.test(new URL(p).pathname) || out.has(p)) continue;
        out.set(p, []); found++;
      }
      if (n > 1 && found) { st.bicim ??= u.replace(String(n), '#'); break; }
    }
    if (!found) empty++;
    st.on = n + 1;
  }
  if (empty) st.on = 1;
  return [...out].map(([p, i]) => ({ p, i, k: hash(p) })).sort((a, b) => a.k - b.k);
}

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:@.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map((m) => [m[1].toLowerCase(), plain(m[2] ?? m[3] ?? m[4] ?? '')]));
/** Resim sayfasında asıl dosya olabilecek adresler: adres → { yer, ad } */
function candidates(html, page, listed) {
  const out = new Map(), body = html.replace(/<(script|style)\b(?![^>]*ld\+json)[\s\S]*?<\/\1>/gi, ' ');
  const put = (url, where, name = '') => {
    const f = join(page, url ?? '');
    if (!f.startsWith('http') || !PICTURE.test(f) && !/download/i.test(where) || JUNK.test(tail(f)) || /wsrv\.nl|gravatar|doubleclick/.test(f)) return;
    if (!out.has(f)) out.set(f, { where, name });
    // WordPress'in küçülttüğü resmin aslı, sondaki ölçüsüz addır.
    const whole = f.replace(/-(?:\d{2,4}x\d{2,4}|scaled)(?=\.\w+(?:$|\?))/, '');
    if (whole !== f && !out.has(whole)) out.set(whole, { where: where + '+', name });
  };
  for (const [tag] of body.matchAll(/<a\s[^>]*>/gi)) { const a = attrs(tag); if (a.href && (PICTURE.test(a.href) || 'download' in a || /\sdownload[\s>]/i.test(tag))) put(a.href, /download/i.test(tag) ? 'a-download' : 'a', a.title || a.download); }
  for (const [tag] of body.matchAll(/<meta\s[^>]*>/gi)) { const a = attrs(tag); if (/^(?:og:image(?::secure_url)?|twitter:image)$/i.test(a.property ?? a.name ?? '') && a.content) put(a.content, 'og'); }
  for (const [, u] of body.matchAll(/"(?:contentUrl|image|url)"\s*:\s*"([^"]+)"/g)) put(u.replaceAll('\\/', '/'), 'json');
  for (const [tag] of body.matchAll(/<(?:img|source)\s[^>]*>/gi)) {
    const a = attrs(tag), sets = [a.srcset, a['data-srcset'], a['data-lazy-srcset']].filter(Boolean).flatMap((s) => s.split(/,\s+/)).map((x) => x.trim().split(/\s+/)).sort((x, y) => parseInt(y[1] ?? 0) - parseInt(x[1] ?? 0));
    for (const k of ['data-full', 'data-original', 'data-large', 'data-src', 'data-lazy-src', 'src']) if (a[k] && !a[k].startsWith('data:')) put(a[k], 'img', a.alt);
    if (sets[0]) put(sets[0][0], 'set', a.alt);
  }
  for (const [u, name] of listed) put(u, 'harita', name);
  return out;
}

/** Site haritasındaki sayfalar tek tek açılır. Büyük resmin sayfanın neresinden çıktığı öğrenilir; sonra önce oraya bakılır. */
async function sitemap(id, rule, st, box) {
  const wins = (st.yer ??= {}), often = new Map();
  let all = await pagesOf(rule, st), n = 0, wrong = 0;
  const free = !all.length;
  if (free) { all = await listed(rule, st); st.son = -1; }
  if (!all.length) throw new Error('site haritası yok');
  st.sayfa = all.length;
  let at = all.findIndex((x) => x.k > (st.son ?? -1));
  if (at < 0) { at = 0; if ((st.haritalar ?? 0) > 4) { st.harita = (st.harita ?? 0) + 4; st.son = -1; all = await pagesOf(rule, st); } else st.bitti = today; }
  for (const { p, k, i } of all.slice(at)) {
    if (late() || n >= PAGES || box.size >= MOST) return n;
    st.son = k;
    if (box.pages.has(p)) continue;
    n++;
    let html = '';
    try { html = await text(p); wrong = 0; } catch (e) { if (++wrong >= 3) throw e; }
    if (!html) continue;
    const meta = (k2) => { for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) { const a = attrs(tag); if ((a.property ?? a.name) === k2) return a.content; } return ''; };
    const title = (meta('og:title') || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '').split(/\s+[|–—•»]\s+|\s+-\s+(?=[^-]*$)/)[0], h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? '';
    if (unsafe(`${title} ${tail(p)}`)) continue;
    // Aynı resmin boy boy dosyaları varsa en büyüğü önce denenir, gerisi atlanır.
    const area = (f) => { const m = /(\d{3,4})x(\d{3,4})/.exec(f); return m ? m[1] * m[2] : 0; };
    const found = [...candidates(html, p, i)].filter(([f]) => !box.have.has(f)).sort((a, b) => (wins[b[1].where] ?? 0) - (wins[a[1].where] ?? 0) || area(b[0]) - area(a[0]));
    let tries = 0, got = 0;
    const used = new Set();
    for (const [f, { where, name }] of found) {
      // Hiç resim vermemiş yerler, birkaç sayfadan sonra yalnız başka bir şey bulunamayınca denenir.
      if (tries >= (got ? 14 : 8) || got >= 12 || (n > 8 && got && !wins[where])) break;
      const base = tail(f).toLowerCase().trim();
      if (used.has(base)) continue;
      tries++;
      const size = await measure(f, 120), shape = size && shapeOf(...size);
      if (!shape) continue;
      const c = (often.get(f) ?? 0) + 1;
      often.set(f, c);
      const label = got ? best(name, tail(f), h1, title, tail(p)) : best(h1, title, name, tail(p), tail(f));
      if (label && box.add({ n: label, f, w: size[0], h: size[1], p })) { used.add(base); got++; wins[where] = (wins[where] ?? 0) + 1; }
    }
    if (n === 25 && !box.size) throw new Error('uygun resim çıkmadı');
  }
  st.son = -1;
  return n;
}

const KINDS = { wp, blog, harita: sitemap, git: gitRepo };

async function crawl() {
  const ids = Object.keys(sites).filter((id) => sites[id].depo && (!ONLY || ONLY.split(',').includes(id))), report = [];
  const shelves = new Map();
  const timer = setInterval(() => { for (const [, b] of shelves) b.save(); writeFileSync(`${OUT}/depo/durum.json`, JSON.stringify(state)); }, 180000);
  const work = ids.map(async (id) => {
    const st = (state[id] ??= {}), rule = sites[id].depo, before = Date.now();
    // Bitmiş ya da dolmuş siteye birkaç günde bir bakılır.
    if (st.bitti && today - st.bitti < 5 && PAGES === 1e9) return;
    const box = shelf(id);
    shelves.set(id, box);
    let n = 0, wrong = '';
    try { n = await KINDS[rule.tur](id, rule, st, box); } catch (e) { wrong = e.message.slice(0, 50); }
    box.save();
    shelves.delete(id);
    st.gun = today;
    report.push({ id, n, yeni: box.fresh, y: box.all.y.length, d: box.all.d.length, wrong, sn: Math.round((Date.now() - before) / 1000) });
  });
  await Promise.race([Promise.all(work), sleep(deadline - Date.now() + 60000)]);
  clearInterval(timer);
  for (const [, b] of shelves) b.save();
  writeFileSync(`${OUT}/depo/durum.json`, JSON.stringify(state));
  for (const r of report.sort((a, b) => b.yeni - a.yeni)) console.log(`${r.id.padEnd(12)} ${String(r.n).padStart(5)} sayfa  +${String(r.yeni).padStart(5)}  yatay ${String(r.y).padStart(5)}  dik ${String(r.d).padStart(5)}  ${r.sn} sn ${r.wrong}`);
  console.log(`${report.length} site, +${report.reduce((a, r) => a + r.yeni, 0)} resim, ${((Date.now() - started) / 6e4).toFixed(1)} dk`);
}

// ── Dağıtma ──

/** Bir depodan bir konuya en çok bu kadar, bütün depolardan bir konuya en çok bu kadar resim girer. */
const EACH = 8, WHOLE = 700, FRONT = 4;
const table = readFileSync('diller.txt', 'utf8').split('\n').filter((l) => l.includes('|')).map((l) => l.split('|'));
const LANGS = ['', 'de', 'es', 'fr', 'pl'];

/** Depolardaki resimler, adlarında geçen konulara dağıtılır. Her gece başkaları seçilir ki listeler tazelensin. */
function spread() {
  const konular = read('konular.json'), ids = Object.keys(sites).filter((id) => sites[id].depo), depots = new Set(ids), report = {};
  const luck = (o) => hash(o.f + today);
  for (const shape of Object.keys(SHAPES)) {
    const files = readdirSync(`${OUT}/${shape}`).filter((x) => !x.startsWith('tr-')), painted = new Map(), old = new Map();
    // Eski listelerde bulunmuş renkler depoya geri yazılır.
    for (const f of files) {
      const all = read(`${OUT}/${shape}/${f}`);
      for (const [s, g] of Object.entries(all)) if (depots.has(s)) for (const o of unpack(s, g)) if (o.c) painted.set(o.f, o.c);
      old.set(f, Object.fromEntries(Object.entries(all).filter(([s]) => sites[s] && !depots.has(s))));
    }
    const picks = konular.map(() => []);
    for (const id of ids) {
      const all = stored(shape, id).sort((a, b) => luck(a) - luck(b));
      if (!all.length) continue;
      let paint = 0;
      for (const o of all) if (!o.c && painted.has(o.f)) { o.c = painted.get(o.f); paint++; }
      if (paint) writeFileSync(file(shape, id), JSON.stringify({ [id]: pack(all) }));
      report[id] = (report[id] ?? 0) + all.length;
      // kelime → adında geçenler
      const index = new Map(), single = (w) => (w.length > 3 ? w.replace(/s$/, '') : w);
      all.forEach((o, i) => { for (const w of new Set(o.n.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(single))) (index.get(w) ?? index.set(w, []).get(w)).push(i); });
      const col = LANGS.indexOf(sites[id].dil ?? '');
      konular.forEach(([en, turkish, more = []], k) => {
        if (!en) { picks[k].push(all.slice(0, FRONT)); return; }
        const own = col > 0 ? table.find((r) => r[0] === en)?.[col] : sites[id].dil === 'tr' ? turkish : '', got = new Set();
        for (const q of [en, own, ...more]) {
          if (!q) continue;
          const words = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !NOISE.has(w)).map(single);
          if (!words.length) continue;
          const lists = words.map((w) => index.get(w) ?? []).sort((a, b) => a.length - b.length), rest = lists.slice(1).map((l) => new Set(l));
          for (const i of lists[0]) { if (got.size >= EACH) break; if (rest.every((r) => r.has(i))) got.add(i); }
        }
        // Konuyu yalnız kendi dilinde anan resmin adına İngilizcesi de eklenir; arama onu da bulsun.
        if (got.size) picks[k].push([...got].map((i) => (own && own !== en && !matches(all[i].n, en) && matches(all[i].n, own) ? { ...all[i], n: `${all[i].n} · ${en}` } : all[i])));
      });
    }
    konular.forEach(([en], k) => {
      const name = `${slug(en) || 'one-cikan'}.json`, by = {};
      // Çok site uyuyorsa sitelerden sırayla birer tane
      const groups = picks[k].sort((a, b) => luck(a[0]) - luck(b[0]));
      let n = 0;
      for (let i = 0; i < EACH && n < WHOLE; i++) for (const g of groups) if (g[i] && n < WHOLE) { (by[g[i].s] ??= []).push(g[i]); n++; }
      const all = { ...old.get(name), ...Object.fromEntries(Object.entries(by).map(([s, walls]) => [s, pack(walls)])) };
      if (Object.keys(all).length) writeFileSync(`${OUT}/${shape}/${name}`, JSON.stringify(all));
    });
  }
  // Uygulama sonradan eklenen siteleri buradan öğrenir.
  writeFileSync(`${OUT}/depolar.json`, JSON.stringify(ids.filter((id) => report[id]).map((id) => [id, sites[id].ad, ...(sites[id].turk ? [1] : [])])));
  // Sitesi kaldırılmış depolar silinir.
  for (const s of Object.keys(SHAPES)) for (const f of readdirSync(`${OUT}/depo/${s}`)) if (!depots.has(f.slice(0, -5))) unlinkSync(`${OUT}/depo/${s}/${f}`);
  console.log(`${Object.keys(report).length} depo, ${Object.values(report).reduce((a, b) => a + b, 0)} resim konulara dağıtıldı`);
}

if (process.argv.includes('--dagit')) spread(); else await crawl();
process.exit(0);
