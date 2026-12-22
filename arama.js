/** Aramanın beyni: hazır listeler (veri/) + tarayıcıdan canlı okunabilen siteler. */
import { reader, Target, expand, keywords, matches, single, slug, unpack, plain, unsafe, enc, shrink, NOISE, rooted, says, plainWords } from './motor.js';
import { SIDE, colors } from './renk.js';

const json = async (url, more) => { const r = await fetch(url, more); if (!r.ok) throw new Error(r.status); return r.json(); };
export const keep = {
  get(k, or) { try { return JSON.parse(localStorage.getItem('duvar.' + k)) ?? or; } catch { return or; } },
  set(k, v) { try { localStorage.setItem('duvar.' + k, JSON.stringify(v)); } catch { /* özel gezinme: bu oturumluk */ } },
};

export const sites = {}, konular = [];
let dictionary = {}, table = null, base = 'veri/', index = null, turk = null;
export const info = { zaman: '', resim: 0 };
/** Site seçiminde bütün Türk siteleri birden */
export const TURK = 'TURK';
export const isTurk = (s) => !!sites[s]?.turk;
export const siteTitle = (s) => (s === TURK ? 'Türk siteleri' : sites[s]?.ad);
const from = (site, s) => !site || site === s || (site === TURK && isTurk(s));

/** Her gün yenilenen liste GitHub'daki "veri" dalında durur; ulaşılamayan dosyanın siteyle gelen eskisi kullanılır. */
async function newest() {
  const local = await json('veri/zaman.json').catch(() => null);
  Object.assign(info, local ?? {});
  const [owner, , io] = location.hostname.split('.');
  if (io !== 'io') return;
  const repo = location.pathname.split('/')[1] || location.hostname;
  base = `https://raw.githubusercontent.com/${owner}/${repo}/veri/`;
  // Tarih yalnızca Ayarlar'da yazar; geç gelirse site onu beklemeden açılır.
  const date = json(base + 'zaman.json').then((fresh) => { if (fresh.zaman > (local?.zaman ?? '')) Object.assign(info, fresh); else base = 'veri/'; }).catch(() => {});
  await Promise.race([date, new Promise((r) => setTimeout(r, 1500))]);
}

export async function start() {
  const [s, k, d] = await Promise.all([json('siteler.json'), json('konular.json'), json('sozluk.json'), newest()]);
  Object.assign(sites, s);
  for (const o of keep.get('siteler', [])) sites[o.id] = o;
  konular.push(...k);
  dictionary = d;
}

// ── Türkçe → İngilizce ──

const tr = (s) => s.trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ');
const SUFFIX = /(lar|ler|ları|leri|lı|li|lu|lü|sı|si|su|sü|ı|i|u|ü)$/;
const lookup = (w) => dictionary[w] ?? (w.replace(SUFFIX, '').length >= 3 ? dictionary[w.replace(SUFFIX, '')] : undefined);

/** Bütün kelimeler sözlükte varsa çeviri: "kırmızı araba" → "red car", "arabalar" → "car" */
function fromDictionary(text) {
  const words = text.split(' '), out = [];
  for (let i = 0; i < words.length;) {
    const n = [3, 2, 1].find((k) => i + k <= words.length && lookup(words.slice(i, i + k).join(' ')));
    if (!n) return null;
    out.push(lookup(words.slice(i, i + n).join(' ')));
    i += n;
  }
  return out.join(' ');
}

/** Adı ya da ek kelimelerinden biri ("bjk", "cr7") yazılan konu */
const known = (text) => { const k = slug(text); return k && (konular.find(([en, t]) => en && (slug(en) === k || slug(t) === k || slug(single(en)) === slug(single(text)))) ?? konular.find((x) => x[2]?.some((w) => slug(w) === k))); };

/** Önce adı birebir tutan konu, sonra sözlük ve öteki konular, sonra daha önce çevrilenler, en son MyMemory; çevrilemezse yazılan aynen aranır. */
export async function translate(text) {
  const key = tr(text), own = konular.find(([en, t]) => en && tr(t) === key)?.[0] ?? fromDictionary(key) ?? known(key)?.[0];
  if (own) return own;
  const cache = keep.get('ceviri', {});
  if (cache[key]) return cache[key];
  try {
    const r = await json(`https://api.mymemory.translated.net/get?langpair=tr%7Cen&q=${enc(key)}`, { signal: AbortSignal.timeout(5000) });
    const word = plain(r.responseData?.translatedText ?? '').replace(/<[^>]*>/g, '').toLowerCase().replace(/^(the|an?) /, '').replace(/^[\s."',!?]+|[\s."',!?]+$/g, '');
    if (+r.responseStatus === 200 && word && word.length <= 60 && !word.includes('mymemory')) { keep.set('ceviri', { ...cache, [key]: word }); return word; }
  } catch { /* çevrimdışı ya da kota dolu */ }
  return key;
}

// ── Hazır listeler ──

const files = new Map();
/** Bir konunun listesi: siteye göre ayrılmış resimler */
function topicFile(shape, topic) {
  const path = `${shape}/${slug(topic) || 'one-cikan'}.json`;
  if (!files.has(path)) files.set(path, list(path).then((all) => Object.entries(all).flatMap(([s, g]) => (sites[s] ? unpack(s, g) : [])), () => { files.delete(path); return []; }));
  return files.get(path);
}
/** Güncel liste okunamazsa siteyle gelen. Ağ bir an koptuysa bir kez daha denenir; dosya yoksa (404) ya da internet hiç yoksa beklenmez. */
let slow = 0;
async function list(path) {
  for (const wait of [0, 900]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try { const all = await json(base + path, { signal: AbortSignal.timeout(15000) }); slow = 0; return all; } catch (e) {
      if (e.name === 'TimeoutError' && ++slow > 1) base = 'veri/';
      if (e.message === '404' || !navigator.onLine) break;
    }
  }
  return json('veri/' + path);
}
async function wordIndex(shape) { index ??= list('kelimeler.json').catch(() => { index = null; return {}; }); return (await index)?.[shape] ?? {}; }

/** Konu olmayan aramalar: kelimelerin en çok geçtiği konulara bakılıp adı tutan resimler seçilir. */
async function byWords(shape, term, some = 6) {
  const words = [...new Set(term.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).map(single))];
  if (!words.length) return [];
  const all = await wordIndex(shape), votes = new Map();
  const vote = (i, n) => votes.set(i, (votes.get(i) ?? 0) + n);
  for (const w of words) {
    const at = konular.findIndex(([en]) => single(en) === w);
    if (at > 0) vote(at, 3);
    (Object.hasOwn(all, w) ? all[w] : []).forEach((i, k) => vote(i, 2 / (k + 1)));
  }
  const best = [...votes].sort((a, b) => b[1] - a[1]).slice(0, some).map(([i]) => konular[i]?.[0]);
  return (await Promise.all(best.filter((x) => x !== undefined).map((t) => topicFile(shape, t)))).flat();
}

/** Türk siteleri arşivi (arsiv.mjs): konusu ya da resim adları aramaya uyan kutular; en çok uyan önde. */
async function boxes(shape, query, some = 5) {
  turk ??= list('turk.json').catch(() => { turk = null; return {}; });
  const all = (await turk)[shape], words = plainWords(query);
  if (!all || !words.length) return [];
  const votes = new Map(), vote = (i, n) => votes.set(i, (votes.get(i) ?? 0) + n), sure = new Set();
  all.kutu.forEach((k, i) => {
    const [own, english = ''] = k.split('|').map((x) => x.replaceAll('-', ' '));
    if (says(own, query) || (english && matches(english, query))) { sure.add(i); vote(i, 4 + 2 / own.split(' ').length); }
  });
  for (const w of words) { const re = rooted(w); for (const [k, at] of Object.entries(all.kelime)) if (re.test(k)) at.forEach((i, n) => vote(i, 1 / (n + 1))); }
  return [...votes].sort((a, b) => b[1] - a[1]).slice(0, some).map(([i]) => ({ name: all.kutu[i].split('|')[0], sure: sure.has(i) }));
}
const boxNames = async (shape) => { await boxes(shape, ''); return (await turk)?.[shape]?.kutu.map((k) => k.split('|')[0]); };
const box = (shape, name) => topicFile(shape, 'tr ' + name);
/** Türk sitelerinden aramaya uyan resimler; [sure]: adı tutmasa da konusu tutanların adresleri buraya yazılır */
async function turkish(shape, queries, sure) {
  const out = new Map(), seen = new Set();
  await Promise.all(queries.map(async (q) => Promise.all((await boxes(shape, q)).map(async (b) => {
    if (seen.has(b.name + b.sure)) return;
    seen.add(b.name + b.sure);
    for (const o of await box(shape, b.name)) {
      if (!b.sure && !queries.some((x) => says(o.n, x))) continue;
      out.set(o.f, o);
      if (b.sure) sure.add(o.f);
    }
  }))));
  return [...out.values()];
}

// ── Canlı siteler ──

async function text(url) {
  const r = await fetch(url, { referrerPolicy: 'no-referrer', credentials: 'omit', signal: AbortSignal.timeout(10000) });
  if ([400, 404, 410].includes(r.status)) return null;
  if (!r.ok) throw new Error(r.status);
  return r.text();
}
/** Boyutu yazmayan resimlerin boyutunu wsrv.nl söyler; dosyayı telefona indirmek gerekmez. */
async function measure(url) {
  const o = await json(`https://wsrv.nl/?output=json&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(10000) });
  return o.width && o.height ? [o.width, o.height] : null;
}
/** Listede rengi yazmayan resmin rengini tarayıcı ölçer: wsrv.nl'nin küçücük kopyasına bakılır. */
async function paint(raw, o) {
  if (sites[raw.s]?.kesme === 0) return (raw.c = '-');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  img.src = shrink(o.t || o.f, 64);
  try {
    await Promise.race([img.decode(), late(9000)]);
    const pen = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }).getContext('2d', { willReadFrequently: true });
    pen.drawImage(img, 0, 0, SIDE, SIDE);
    raw.c = colors(pen.getImageData(0, 0, SIDE, SIDE).data) || '-';
  } catch { raw.c = '-'; }
}
/** Renge göre ararken bakılacak İngilizce kelime */
const ENGLISH = { k: 'black', w: 'white', g: 'grey', r: 'red', o: 'orange', y: 'yellow', e: 'green', t: 'teal', b: 'blue', p: 'purple', m: 'pink', n: 'brown' };
/** Dik ekranda bundan az resim çıkan aramaya yatay resimlerin ortasından kesilenler eklenir. */
const FEW = 30;
const LAND = new Target(3840, 2160, [1900, 1600], [1.3, 2.4]);
/** Bir aramada en çok bu kadar resmin rengi tarayıcıda ölçülür. */
const MEASURED = 160;
const LANGS = ['', 'de', 'es', 'fr', 'pl'];
async function words(lang, q) {
  if (lang === 'tr') return konular.find(([en]) => en === q)?.[1] ?? q;
  table ??= fetch('diller.txt').then((r) => r.text()).then((s) => s.split('\n').map((l) => l.split('|')));
  const rows = await table, col = LANGS.indexOf(lang), of = (w) => (rows.find((r) => r[0] === w) ?? rows.find((r) => r[0] === w.replace(/s$/, '')))?.[col];
  return of(q) ?? q.split(' ').map((w) => of(w) ?? w).join(' ');
}
const late = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('geç')), ms));
const live = reader({ text, measure, words, details: 8 });
const tired = new Map();

/** Tarayıcıdan okunabilen siteler: kuralı "canli" alanında ya da kendi kuralında */
const liveRule = (s) => (typeof s.canli === 'object' ? s.canli : s.kural);
const readable = () => Object.keys(sites).filter((id) => sites[id].canli && (tired.get(id) ?? 0) < 2);

// ── Akış ──

const day = Math.floor(Date.now() / 864e5);
const luck = (s) => { let h = day; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); return (h >>> 0) / 4294967296; };
/** Her ekranda en çok ve en iyi resmi verenler biraz önde başlar, gerisi her gün başka sırada. */
export const FIRST = {
  y: new Set('WALLHAVEN CRAFT FOURK HDQ WIDE SPIC HUB BESTHQ SETW GROUND PEAPIX SPOTLIGHT DOG ALCHEMY'.split(' ')),
  d: new Set('FOURK CRAFT SPSTUDIO SPIC CAT ALCHEMY HUB MORDEO WPCOM HDQ GAP ONE4 PEACE'.split(' ')),
};

/** Türk sitelerine ağırlık: onların bir resminden sonra ötekilerden iki resim gelir. */
function shuffle(walls, shape) {
  const own = shuffleBySite(walls.filter((o) => isTurk(o.s)), shape), rest = shuffleBySite(walls.filter((o) => !isTurk(o.s)), shape), out = [];
  if (!own.length || !rest.length) return own.length ? own : rest;
  for (let i = 0; i < own.length || i * 2 < rest.length; i++) { if (own[i]) out.push(own[i]); out.push(...rest.slice(i * 2, i * 2 + 2)); }
  return out;
}

/** Sitelerden sırayla birer resim alarak karıştırır. */
function shuffleBySite(walls, shape) {
  const by = Map.groupBy ? Map.groupBy(walls, (o) => o.s) : walls.reduce((m, o) => m.set(o.s, [...(m.get(o.s) ?? []), o]), new Map());
  const rows = [...by].sort((a, b) => luck(a[0]) - (FIRST[shape].has(a[0]) ? 0.6 : 0) - luck(b[0]) + (FIRST[shape].has(b[0]) ? 0.6 : 0)).map((x) => x[1]), out = [];
  for (let i = 0; rows.some((r) => r.length > i); i++) for (const r of rows) if (r[i]) out.push(r[i]);
  return out;
}

/** Aramanın resmi anlatan kelimeleri; "the", "and", "4k" gibiler her ada uyduğu için sayılmaz. */
const telling = (term) => term.split(' ').filter((w) => w.length > 2 && !NOISE.has(w));
/** Resmin ekrandan bağımsız kimliği */
export const id = (o) => (o.raw ?? o).f || o.p;

/** Bir aramanın (veya kategorinin) sonuçları. [term]: İngilizcesi biliniyorsa; '' öne çıkanlar */
export class Feed {
  constructor(label, term) { Object.assign(this, { label, term, walls: [], done: false, busy: null, widened: false }); }

  /** [t]: ekran, [near]: yakın oranlar da olsun mu, [site]: yalnız bir site, [color]: yalnız bir renk (renk.js'deki harf) */
  begin(t, near, site, color = '') {
    return Object.assign(this, { t, near, site, color, blank: [], measured: 0, shape: t.wide ? 'y' : 'd', cut: false, queue: [], spare: [], ids: new Set(), sure: new Set(), names: new Map(), steps: null, asked: new Set() });
  }

  /** Aynı resim iki sitede de varsa (adı aynıysa) bir kez gösterilir. */
  twin(o) {
    const w = keywords(o.n);
    if (w.length < 3 || w.length > 12) return false;
    const key = w.sort().join(' '), first = this.names.get(key) ?? o.s;
    this.names.set(key, first);
    return first !== o.s;
  }

  /** Gelen resimleri eler, sıraya koyar. */
  take(found) {
    const { t, term, site, color } = this, groups = [[], [], []];
    const names = [term, ...(this.also ?? [])], fits = (o) => names.some((q) => matches(o.n, q)) || this.sure.has(o.f) || (isTurk(o.s) && this.own.some((q) => says(o.n, q)));
    for (const raw of found) {
      if (!from(site, raw.s)) continue;
      const o = expand(raw, t);
      if (!o?.w || !t.sharp(o.w, o.h) || !t.near(o.w, o.h) || this.ids.has(o.f) || unsafe(o.n)) continue;
      if (color && !(raw.c ?? '').includes(color)) { if (!raw.c && this.measured + this.blank.length < MEASURED) { this.ids.add(o.f); this.blank.push([raw, o]); } continue; }
      if (this.twin(o)) continue;
      this.ids.add(o.f);
      if (o !== raw) o.raw = raw;
      // Adında aranan kelime geçenler önce, adı olmayanlar sonra; ötekiler ve kapağı bulanık duracaklar en sonda.
      groups[!t.wide && !site && sites[o.s].bulanik ? 2 : !term || fits(o) ? 0 : keywords(o.n).length ? 2 : 1].push(o);
    }
    // Her sitenin ekrana tam oturan resimleri, kenarından kesileceklerden önce gelir.
    const exact = (o) => +t.same(o.w, o.h), strong = (o) => (color ? (o.raw ?? o).c.indexOf(color) : 0);
    for (const g of groups) for (const o of shuffle(g.sort((a, b) => exact(b) - exact(a) || strong(a) - strong(b)), this.shape)) (this.near || exact(o) ? this.queue : this.spare).push(o);
  }

  /** Rengi bilinmeyenlerden bir bölümünü arkada ölçer, tutanları listeye alır; öteki listeler beklemez. */
  measure() {
    const some = this.blank.splice(0, 16);
    this.measured += some.length;
    const all = Promise.all(some.map(([raw, o]) => paint(raw, o))).then(() => {
      for (const [, o] of some) this.ids.delete(o.f);
      this.take(some.map((x) => x[0]));
      this.asked.delete(all);
    });
    this.asked.add(all);
  }

  /** Dik resmi az olan arama: net yatay resimlerin ortası bu ekrana göre kesilir. En netleri önce. */
  async cutOut() {
    this.cut = true;
    const { t, term, site, color } = this, names = [term, ...(this.also ?? [])], topic = known(term) ?? known(this.label), seen = new Set(), out = [];
    const sure = new Set(), all = [...(await turkish('y', this.own, sure)), ...(topic ? await topicFile('y', topic[0]) : []), ...(await byWords('y', term))];
    for (const raw of all) {
      if (!from(site, raw.s) || sites[raw.s].kesme === 0 || (color && !(raw.c ?? '').includes(color)) || !(sure.has(raw.f) || names.some((q) => matches(raw.n, q))) || unsafe(raw.n)) continue;
      const o = expand(raw, LAND);
      if (!o || o.h < 1600 || o.w < o.h || seen.has(o.f) || this.twin(o)) continue;
      seen.add(o.f);
      out.push({ ...o, w: Math.round((o.h * t.w) / t.h), kesik: true, raw });
    }
    this.queue.push(...out.sort((a, b) => b.h - a.h).slice(0, 60));
  }

  /** Resimlerin sırayla aranacağı yerler: konunun listesi → adı tutanlar → canlı siteler. */
  async plan() {
    this.term ??= await translate(this.label);
    const { term, shape, site, color } = this, topic = term === '' ? [''] : known(term) ?? known(this.label), steps = [];
    this.also = topic?.[2] ?? [];
    // Türk sitelerinde hem yazılan kelimeyle hem Türkçesi ve İngilizcesiyle aranır.
    this.own = term ? [...new Set([this.label, topic?.[1], term, ...this.also].filter(Boolean).map((x) => slug(x).replaceAll('-', ' ')))].slice(0, 6) : [];
    if (topic || term) steps.push(async () => {
      const [own, all] = await Promise.all([term ? turkish(shape, this.own, this.sure) : [], topic ? topicFile(shape, topic[0]) : []]);
      this.take([...own, ...all]);
    });
    // Renk seçiliyken: "siyah" + "araba" → adında black car geçenler
    if (color) steps.push(async () => this.take(term ? (await byWords(shape, `${ENGLISH[color]} ${term}`)).filter((o) => matches(o.n, term)) : await topicFile(shape, ENGLISH[color])));
    if (term) steps.push(async () => {
      const more = await byWords(shape, term), words = telling(term);
      this.take(more.filter((o) => matches(o.n, term)));
      // Hiçbiri tam tutmuyorsa en az bir kelimesi tutanlar
      if (!topic && !this.ids.size && words.length > 1) this.take(more.filter((o) => words.some((w) => matches(o.n, w))));
    });
    const few = () => !this.t.wide && !this.cut && this.walls.length + this.queue.length + this.spare.length < FEW;
    if (term) steps.push(async () => { if (few()) await this.cutOut(); });
    // Tek site ya da tek renk gezilirken öteki konulardaki resimler de gelir.
    if (site && (site === TURK || sites[site]?.arsiv) && !term) {
      const all = ((await boxNames(shape)) ?? []).filter((n) => site === TURK || (sites[site].arsiv.tur ? n.startsWith(site.toLowerCase() + '-') : true));
      for (const n of all.sort((a, b) => luck(a) - luck(b)).slice(0, 400)) steps.push(async () => this.take(await box(shape, n)));
    } else if ((site || color) && !term) for (const [t] of konular.slice(1, 120)) steps.push(async () => this.take(await topicFile(shape, t)));
    const open = readable().filter((s) => from(site, s)).map((s) => [s, 1]);
    while (open.length) steps.push(this.ask(open.splice(0, 11)));
    return steps;
  }

  /** Bazı siteler aramayı bulamayınca rastgele resim gösteriyor: adların hiçbirinde aranan kelime yoksa o yanıt atılır. */
  trusted(walls) {
    const words = telling(this.term);
    return !words.length || walls.some((o) => words.some((w) => matches(o.n, w))) ? walls : [];
  }

  /** Canlı okunan birkaç siteye sıradaki sayfasını sorar. Hızlı yanıt verenin resimleri hemen gelir, yavaş olan ötekileri bekletmez. */
  ask(jobs) {
    return async (give) => {
      const next = [], all = Promise.all(jobs.map(async ([s, page]) => {
        try {
          const r = await Promise.race([live.search(s, liveRule(sites[s]), this.term, page, this.t), late(12000)]);
          if (r.next) next.push([s, r.next]);
          this.take(this.trusted(r.walls.filter((o) => o.f)));
          tired.delete(s);
          give();
        } catch { tired.set(s, (tired.get(s) ?? 0) + 1); }
      })).then(() => { if (next.length) this.steps.push(this.ask(next)); this.asked.delete(all); });
      this.asked.add(all);
      await Promise.race([all, late(3000).catch(() => {})]);
    };
  }

  /** Listeye [count] resim daha ekler; her yeni gelişte [show] çağrılır. */
  more(count, show = () => {}) {
    return (this.busy ??= (async () => {
      const want = this.walls.length + count;
      const give = () => {
        const out = this.queue.splice(0, Math.max(0, want - this.walls.length));
        if (out.length) { this.walls.push(...out); show(); }
      };
      this.steps ??= await this.plan();
      give();
      while (this.walls.length < want && (this.steps.length || this.asked.size || this.blank.length)) {
        if (this.blank.length >= 16 || (this.blank.length && !this.steps.length)) this.measure();
        await (this.steps.length ? this.steps.shift()(give) : Promise.race(this.asked));
        give();
      }
      // Ekranla aynı oranda az resim çıktıysa yakın oranlılar da gösterilir.
      if (this.walls.length < want && this.spare.length) {
        this.widened ||= this.walls.length < 12;
        this.queue.push(...this.spare.splice(0));
        give();
      }
      if (this.walls.length < Math.min(want, FEW) && this.term && !this.t.wide && !this.cut) { await this.cutOut(); give(); }
      this.done = !this.queue.length && !this.spare.length && !this.steps.length && !this.asked.size && !this.blank.length;
    })().finally(() => { this.busy = null; show(); }));
  }
}

/** Adındaki kelimelerle bulunan, en çok benzeyeni önde sıralanmış öneriler */
export async function similar(wall, term, seen, t) {
  const shape = t.wide ? 'y' : 'd', words = keywords(wall.n).map(single).slice(0, 6), want = new Set(words.length ? words : keywords(term ?? '').map(single));
  if (!want.size) return [];
  const pool = [...seen, ...(await byWords(shape, [...want].join(' '), 5)), ...(isTurk(wall.s) ? (await Promise.all((await boxes(shape, wall.n, 4)).map((b) => box(shape, b.name)))).flat() : [])], done = new Set([id(wall)]), out = [];
  for (const raw of pool) {
    const o = expand(raw, t);
    if (!o?.w || !t.sharp(o.w, o.h) || !t.near(o.w, o.h) || unsafe(o.n)) continue;
    if (o !== raw) o.raw = raw;
    if (done.has(id(o))) continue;
    done.add(id(o));
    const score = keywords(o.n).filter((w) => want.has(single(w))).length;
    if (score) out.push([score, o]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 48).map((x) => x[1]);
}

/** Kullanıcının yazdığı WordPress ya da Blogger sitesini dener; tarayıcı ancak bunları doğrudan okuyabiliyor. */
export async function inspect(address, t) {
  let host;
  try { host = new URL(/^https?:/.test(address) ? address : 'https://' + address).origin; } catch { throw new Error('Adres anlaşılamadı.'); }
  if (Object.values(sites).some((s) => new URL(s.url).host.replace(/^www\./, '') === new URL(host).host.replace(/^www\./, ''))) throw new Error('Bu site zaten listede.');
  for (const kind of ['wp', 'blog']) {
    const rule = { kind, host };
    try {
      const r = await live.search('YENI', rule, '', 1, new Target(t.w, t.h, [1200, 700], [0.3, 3]));
      if (r.walls.length) {
        const name = new URL(host).host.replace(/^www\./, ''), site = { id: 'KENDI:' + name, ad: name, url: host, canli: 1, kural: rule };
        keep.set('siteler', [...keep.get('siteler', []).filter((x) => x.id !== site.id), site]);
        sites[site.id] = site;
        return { site, count: r.walls.length };
      }
    } catch { /* öteki türü dene */ }
  }
  throw new Error('Bu siteyi tarayıcı doğrudan okuyamıyor. Tabletteki uygulamada eklemeyi deneyebilirsin.');
}
export function drop(key) {
  keep.set('siteler', keep.get('siteler', []).filter((x) => x.id !== key));
  delete sites[key];
}
