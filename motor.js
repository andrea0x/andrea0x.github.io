/**
 * Duvar'ın okuyucusu: duvar kâğıdı sitelerinin sayfalarından resimleri çıkarır.
 * Aynı dosya hem tarayıcıda (canlı arama) hem günlük taramada (tara.mjs) çalışır; sayfayı getiren ve
 * resmin boyutunu ölçen işlevler dışarıdan verilir.
 *
 * Resim: { s: site, n: ad, t: kapak ('' ise f küçültülür), f: dosya, r: orijinal ('' ise f), w, h, p: sayfası,
 *          z: sitenin hazır boyutlarından hangileri var (SIZES listesindeki sıraya göre bitler; adreste {S}),
 *          c: öne çıkan renkleri (renk.js'deki harfler; '-' belli bir rengi yok, '' henüz bakılmadı) }
 */

const list = (s) => s.split(' ').map((x) => x.split('x').map(Number));

/** Sitelerin hazır sunduğu boyutlar; ekrana en uygunu resim gösterilirken seçilir. */
export const SIZES = {
  CRAFT: list('3840x2400 3840x2160 2560x1600 2560x1440 1920x1200 1920x1080 1600x1200 2160x3840 1440x2560 1350x2400 1080x1920'),
  FOURK: list('3840x2160 2880x1800 2560x1600 2560x1440 1920x1200 1920x1080 2160x3840 1440x2560 1080x1920 1320x2868 1290x2796 1284x2778 1206x2622 1179x2556 1170x2532 1080x2400 1080x2340'),
  HDQ: list('3840x2400 3840x2160 2880x1800 2560x1600 2560x1440 1600x1200 2160x3840 1440x2560 1080x1920'),
  WIDE: list('3840x2400 3840x2160 3200x2000 2880x1800 2560x1600 2560x1440 1920x1200 1920x1080'),
};

/** Resmin aranacağı ekran. [floor]: kabul edilen en küçük uzun × kısa kenar, [range]: taramada kabul edilen en-boy aralığı. */
export class Target {
  constructor(w, h, floor = [1600, 1000], range = null) { Object.assign(this, { w, h, floor, range, wide: w >= h }); }
  off(w, h) { return Math.abs(Math.log(w / h / (this.w / this.h))); }
  /** Ekranla aynı oran (en çok %5 fark, gözle görülmez). */
  same(w, h) { return this.off(w, h) <= 0.05; }
  /** Ekrana oturunca kenarından az bir şey kesilecek kadar yakın oran. */
  near(w, h) { return this.range ? w / h >= this.range[0] && w / h <= this.range[1] : this.off(w, h) <= 0.2; }
  sharp(w, h) { return Math.max(w, h) >= this.floor[0] && Math.min(w, h) >= this.floor[1]; }
  /** Önce en yakın oran, sonra ekrana yeten en küçük boyut (yoksa en büyüğü). */
  best(sizes) {
    const ok = sizes.filter(([w, h]) => this.sharp(w, h) && this.near(w, h));
    if (!ok.length) return null;
    const closest = Math.min(...ok.map(([w, h]) => this.off(w, h)));
    const group = ok.filter(([w, h]) => this.off(w, h) <= closest + 0.01).sort((a, b) => a[0] - b[0]);
    return group.find(([w, h]) => w >= this.w && h >= this.h) ?? group.at(-1);
  }
}

// ── Metin araçları ──

/** Her duvar kâğıdı adında geçen, resmi anlatmayan kelimeler. */
export const NOISE = new Set(`wallpaper wallpapers background backgrounds desktop full the for and with from free download image images
  photo photos picture pictures ipad iphone phone telephone ios android mobile laptop tablet computer best cool ultra high resolution quality
  definition widescreen screen wide macbook windows samsung htc uhd live new top hdr retina stock original your you our this that are all how
  set more size version page`.split(/\s+/));

export const single = (w) => (w.length > 3 ? w.replace(/s$/, '') : w);
export const keywords = (title) => [...new Set(title.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2 && !NOISE.has(w)))];
const tokens = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(single);

/** Aranan her kelime adda geçiyor mu? (tekil/çoğul fark etmez) */
export function matches(name, query) {
  const have = new Set(tokens(name));
  return tokens(query).filter((w) => !NOISE.has(w)).every((w) => have.has(w));
}

const ENDINGS = '(?:lar|ler)?(?:i|u|si|su|in|un|nin|nun|a|e|ya|ye|na|ne|yi|yu|ni|nu|da|de|ta|te|dan|den|tan|ten|nda|nde|ndan|nden|li|lu|la|le|yla|yle|daki|deki|taki|teki|ndaki|ndeki|ari|eri|lari|leri|larin|lerin|larda|lerde)?';
/** Türkçe kelime, ekleriyle: "kurt" → kurt, kurtlar, kurdun; adres harfleriyle yazılmış ada bakılır. */
export function rooted(word) {
  const w = slug(word), soft = { t: 'd', k: 'g', p: 'b', c: 'c' }[w.at(-1)];
  return new RegExp(w.length < 3 ? `^${w}(?:l[ae]r[iu]?)?$` : `^(?:${w}${ENDINGS}${soft && w.length > 3 ? `|${w.slice(0, -1)}${soft}(?:i|u|in|un|a|e)` : ''})$`);
}
/** Aramanın resmi anlatan kelimeleri: "beşiktaş duvar kağıdı" → besiktas */
export function plainWords(query) {
  const all = slug(query).split('-').filter((w) => w && !NOISE.has(w)), own = all.filter((w) => !EXTRA.has(w));
  return own.length ? own : all;
}
/** Türkçe aramanın her kelimesi (ekli de olsa) adda geçiyor mu? */
export function says(name, query) {
  // "Samsung Galaxy A50" telefonun adı, galaksi resmi değil.
  const have = slug(name).replace(/(?:samsung-)?galaxy-\w*\d\w*|samsung-galaxy/g, '').split('-'), want = plainWords(query);
  return want.length > 0 && want.every((w) => { const re = rooted(w); return have.some((x) => re.test(x)); });
}

const UNSAFE = new RegExp('\\b(nude|naked|bikinis?|lingerie|sexy?|sexiest|hentai|ecchi|porn\\w*|xxx|nsfw|boobs?|busty|topless|playboy|erotic|butts?|ass|underwear|thongs?|swimsuits?' +
  '|(hot|hottest|car|bike|fitness) (girls?|babes?|women|models?)|babes?)\\b', 'i');
/** Adı sakıncalı olan resimler hiçbir siteden alınmaz. */
export const unsafe = (title) => UNSAFE.test(title.replace(/[-_]/g, ' '));

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', times: '×' };
/** &amp; gibi yazılmış harfleri düzeltir. */
export const plain = (s) => (s.includes('&') ? s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|quot|apos|lt|gt|nbsp|times));/gi, (_, d, x, name) => {
  if (name) return ENTITIES[name.toLowerCase()];
  const code = d ? +d : parseInt(x, 16);
  return code <= 0x10ffff ? String.fromCodePoint(code) : '';
}) : s);

export const enc = (s) => encodeURIComponent(s).replace(/%20/g, '+').replace(/[!'()~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
export const slug = (s) => s.toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/\p{Mn}+/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Sayfadaki adresi tam adrese çevirir. */
export function join(base, path) {
  let p = plain(path.trim());
  try {
    if (/^https?%3A/i.test(p)) p = decodeURIComponent(p);
    return new URL(p, base).href;
  } catch { return ''; }
}

/** Küçük resmi olmayan sitelerin kapağını, indirirken de resmin tam ekran boyutunu ücretsiz wsrv.nl hazırlar. */
export const shrink = (url, w = 640) => `https://wsrv.nl/?w=${w}&output=webp&q=75&url=${encodeURIComponent(url)}`;

/** Hareketli resmin hafif, yine hareketli kopyası */
export const moves = (url, w = 360) => `https://wsrv.nl/?n=-1&w=${w}&output=webp&q=60&url=${encodeURIComponent(url)}`;
/** Resmin ortasından tam [w]×[h] kesilmiş hali */
export const crop = (url, w, h) => `https://wsrv.nl/?w=${w}&h=${h}&fit=cover&output=webp&q=75&url=${encodeURIComponent(url)}`;

/** Site kapağı [cut] oranına kırpıyorsa ve resmin oranı farklıysa kapak resmin kendisinden küçültülür. */
const cover = (thumb, cut, w, h) => (Math.abs(Math.log(w / h / cut)) <= 0.03 ? thumb : '');

/** Hazır boyutlardan ekrana en uygun olanını seçip adresleri tamamlar. */
export function expand(o, t) {
  if (!o.z) return o;
  const size = t.best(SIZES[o.s].filter((_, i) => (o.z >> i) & 1));
  if (!size) return null;
  const S = size.join('x');
  // WallpapersCraft'ın her biçim için ayrı önizlemesi var.
  const T = size[0] < size[1] ? '540x960' : size[0] * 3 === size[1] * 4 ? '800x600' : size[0] * 9 === size[1] * 16 ? '1280x720' : '1280x800';
  return { ...o, z: 0, w: size[0], h: size[1], f: o.f.replaceAll('{S}', S), t: o.t.replaceAll('{T}', T) };
}
const mask = (site, test) => SIZES[site].reduce((m, [w, h], i) => (test(w, h) ? m | (1 << i) : m), 0);

const EMPTY = { walls: [], next: 0 };
/** Tek tek bakılması gereken resimlerden bir seferde en çok bu kadarı sorulur. */
const CHUNK = 16;
/** Sayfa numarası = PART × (listenin kaçıncı parçası) + sitenin sayfası. */
const PART = 10000;

/**
 * text(adres, {follow}): sayfanın metni; bulunamayan sayfada null · measure(adres): [en, boy]
 * known(site, anahtar, yatay mı): daha önce bakılmış resim (yeniden sorulmaz) · topics(ad): sitenin konu listesi
 * words(dil, ingilizce): o dildeki karşılığı
 */
export function reader({ text, measure, known = () => null, topics = async () => [], words = async (_, q) => q, details = CHUNK }) {
  const json = async (url) => JSON.parse((await text(url)) ?? 'null');
  const find = (re, html) => [...(html ?? '').matchAll(re)];
  const each = async (items, read) => (await Promise.all(items.map(async (x) => { try { return await read(x); } catch { return null; } }))).filter(Boolean);
  const more = (page, html, mark) => ((html ?? '').includes(mark) ? page + 1 : 0);
  const make = (s, o) => ({ s, n: '', t: '', r: '', p: '', ...o, w: +o.w, h: +o.h });

  /** Konu tekil veya çoğul adla açılmış olabilir. */
  async function topic(q, t, load) {
    let spare = null;
    for (const word of q ? [q, q.endsWith('s') ? q.slice(0, -1) : q + 's'] : ['']) {
      const r = await load(word);
      if (!r) continue;
      if (r.walls.some((x) => x.z || (t.sharp(x.w, x.h) && t.near(x.w, x.h)))) return r;
      if (!spare || r.walls.length > spare.walls.length) spare = r;
    }
    return spare ?? EMPTY;
  }

  /** Sayfa numarası olmayan ama aynı konuya birkaç sayfa açan siteler: her biri sıradaki sayfa sayılır. */
  const paged = (names, front, load) => async (q, page, t) => {
    const all = names.split(' ');
    if (page > all.length) return EMPTY;
    const r = await topic(q, t, async (w) => ({ walls: await load(all[page - 1].replace('%', slug(w || front))) }));
    return { walls: r.walls, next: page < all.length ? page + 1 : 0 };
  };
  const topical = (load) => (q, page, t) => topic(q, t, (w) => load(w, page, t));

  // ── Okuyucusu ayrı yazılmış siteler ──

  const RATIOS = list('16x9 16x10 3x2 4x3 5x4 9x16 10x16 2x3 3x4 9x18');
  const sites = {
    async WALLHAVEN(q, page, t) {
      const ratios = RATIOS.filter(([w, h]) => t.near(w, h)).map((r) => r.join('x'));
      // Ön sayfa: en beğenilenler, insan resimleri olmadan
      const sort = q ? `sorting=favorites&q=${enc(q)}` : `sorting=toplist&topRange=${t.wide ? '3M' : '1y'}&q=${enc('-women -girl -ass -"fantasy girl"')}`;
      const [a, b] = t.floor;
      // purity=100: yalnızca güvenli içerik; kişiler bölümü kapalı
      const root = await json(`https://wallhaven.cc/api/v1/search?${sort}&categories=${q.includes('anime') ? '110' : '100'}&purity=100&atleast=${t.wide ? `${a}x${b}` : `${b}x${a}`}&ratios=${ratios.join('%2C')}&page=${page}`);
      if (!root) return EMPTY;
      return {
        walls: root.data.map((o) => make('WALLHAVEN', { f: o.path, w: o.dimension_x, h: o.dimension_y, p: o.url, t: cover(o.thumbs.large, 16 / 9, o.dimension_x, o.dimension_y) || o.thumbs.original })),
        next: page < root.meta.last_page ? page + 1 : 0,
      };
    },

    CRAFT: topical(async (q, page, t) => {
      const day = q ? 0 : Math.floor(Date.now() / 864e5) % 60;
      const size = t.wide ? '3840x2400' : q ? '1350x2400' : '2160x3840';
      const html = await text(`https://wallpaperscraft.com/${q ? 'tag/' + enc(q).replace(/\+/g, '%20') : 'all/ratings'}/${size}${page + day > 1 ? `/page${page + day}` : ''}`);
      const z = t.wide ? mask('CRAFT', (w, h) => w > h) : mask('CRAFT', (w, h) => w < h && (size === '2160x3840' || h <= 2400 && w !== 1440));
      const names = [...new Set(find(/href="\/download\/([a-z0-9_-]+)\/\d+x\d+/g, html).map((m) => m[1]))];
      return {
        walls: names.map((n) => make('CRAFT', { n: n.replace(/_\d+$/, '').replace(/_/g, ' '), t: `https://images.wallpaperscraft.com/image/single/${n}_{T}.jpg`, f: `https://images.wallpaperscraft.com/image/single/${n}_{S}.jpg`, w: 0, h: 0, z, p: `https://wallpaperscraft.com/wallpaper/${n}` })),
        next: more(page, html, `/page${page + day + 1}"`),
      };
    }),

    FOURK: topical(async (q, page) => {
      const html = await text(`https://4kwallpapers.com/${q ? slug(q) : 'most-popular-4k-wallpapers/'}${page > 1 ? `?page=${page}` : ''}`);
      return {
        walls: find(/contentUrl" href="(\/images\/walls\/thumbs_2t\/(\d+)\.\w+)".*?href="(?:https:\/\/4kwallpapers\.com)?(\/[a-z0-9-]+\/([a-z0-9-]+)-\2\.html)"/gs, html)
          .map(([, thumb, , path, n]) => make('FOURK', { n: n.replace(/-/g, ' '), t: 'https://4kwallpapers.com' + thumb, f: '', w: 0, h: 0, p: 'https://4kwallpapers.com' + path })),
        next: more(page, html, `?page=${page + 1}`),
      };
    }),

    async HDQ(q, page, t) {
      const html = await text(q ? `https://hdqwalls.com/search?q=${enc(q)}&page=${page}` : `https://hdqwalls.com/latest-wallpapers/page/${page}`);
      const z = mask('HDQ', (w, h) => (t.wide ? w > h : w < h));
      const walls = find(/<a href='([^']+)'[^>]*>\s*<img[^>]*src='(https:\/\/images\.hdqwalls\.com\/wallpapers\/bthumb\/([^']+)\.jpg)'/g, html).map(([, p, thumb, n]) => make('HDQ', {
        // Dikey dosyalar yatay resmin ortasından kesiliyor; kapak da ondan küçültülür.
        n: n.replace(/-/g, ' '), t: t.wide ? thumb : '', f: `https://images.hdqwalls.com/download/${n}-{S}.jpg`, r: `https://images.hdqwalls.com/wallpapers/${n}.jpg`, w: 0, h: 0, z, p,
      }));
      return { walls, next: walls.length ? page + 1 : 0 };
    },

    WIDE: topical(async (q, page) => {
      const base = q ? slug(q).replace(/-/g, '_') + '-desktop-wallpapers' : 'latest_wallpapers';
      // Olmayan konular başka sayfaya yönlendiriliyor; yönlendirmeyi izleme, "bulunamadı" say.
      const html = await text(`https://wallpaperswide.com/${base}${page > 1 ? `/page/${page}` : '.html'}`, { follow: false });
      const names = [...new Set(find(/hd\.wallpaperswide\.com\/thumbs\/([^"]+)-t1\.jpg/g, html).map((m) => m[1]))];
      return {
        walls: names.map((n) => make('WIDE', { n: n.replace(/_/g, ' '), t: `https://hd.wallpaperswide.com/thumbs/${n}-t2.jpg`, f: '', w: 0, h: 0, p: `https://wallpaperswide.com/${n}-wallpapers.html` })),
        next: more(page, html, `/page/${page + 1}"`),
      };
    }),

    CAVE: paged('%-wallpapers %-4k-wallpapers %-wallpaper %-hd-wallpapers %-desktop-wallpapers', '4k', async (n) =>
      find(/src="\/wp\/([^"]+)" width="(\d+)" height="(\d+)"/g, await text('https://wallpapercave.com/' + n)).map(([, file, w, h]) =>
        make('CAVE', { t: 'https://wallpapercave.com/mwp/' + file, f: 'https://wallpapercave.com/wp/' + file, w, h, p: 'https://wallpapercave.com/w/' + file.replace(/\.\w+$/, '') }))),

    ACCESS: paged('% 4k-% %-desktop hd-% %-4k', '4k', async (n) => {
      const p = 'https://wallpaperaccess.com/' + n;
      return find(/alt="(\d{3,5})x(\d{3,5})([^"]*)"\s+data-src="\/full\/(\d+\.\w+)"/g, await text(p)).map(([, w, h, title, file]) =>
        make('ACCESS', { n: title, t: cover('https://wallpaperaccess.com/thumb/' + file, 1.5, w, h), f: 'https://wallpaperaccess.com/full/' + file, w, h, p }));
    }),

    TAG: paged('%-wallpaper %-background %-wallpapers', '4k', async (n) => {
      const p = 'https://wallpapertag.com/' + n;
      return find(/wallpaper\/full\/((?:\w\/)+)(\d+)-([a-z0-9-]*?(\d{3,5})x(\d{3,5})[a-z0-9-]*)\.(\w+)/g, await text(p)).map(([, dir, id, name, w, h, ext]) =>
        make('TAG', { n: name.replace(/-/g, ' '), t: cover(`https://wallpapertag.com/wallpaper/middle/${dir}${id}-${name}.${ext}`, 1.5, w, h), f: `https://wallpapertag.com/wallpaper/full/${dir}${id}-${name}.${ext}`, w, h, p }));
    }),

    BAT: paged('%-wallpapers %-desktop-wallpapers 4k-%-wallpapers %-4k-wallpapers', '4k', async (n) => {
      const p = 'https://wallpaperbat.com/' + n;
      return find(/alt="(\d{3,5})x(\d{3,5})([^">]*)[^>]*data-src="\/img\/(\d+[^"]*)"/g, await text(p)).map(([, w, h, title, file]) =>
        make('BAT', { n: title, t: cover('https://wallpaperbat.com/thumb/' + file, 1.75, w, h), f: 'https://wallpaperbat.com/img/' + file, w, h, p }));
    }),

    SAFARI: paged('%-wallpaper %-wallpapers', '4k', async (n) => {
      const p = `https://wallpapersafari.com/${n}/`;
      return find(/data-path="([^"]+\/\w+\.\w+)"[^>]*data-width="(\d+)" data-height="(\d+)"/g, await text(p)).map(([, path, w, h]) =>
        make('SAFARI', { t: 'https://mcdn.wallpapersafari.com/medium/' + path, f: 'https://cdn.wallpapersafari.com/' + path, w, h, p }));
    }),

    DOG: paged('%-wallpapers %-desktop-wallpapers 4k-%-wallpapers', '4k', async (n) => {
      const p = 'https://wallpaper.dog/' + n;
      return find(/href="\/large\/(\d+\.\w+)"[^>]*>\s*<img[^>]*alt="(\d+)x(\d+) ([^"]*)"/g, await text(p)).map(([, file, w, h, title]) =>
        make('DOG', { n: title, t: cover('https://wallpaper.dog/small/' + file, 1.75, w, h), f: 'https://wallpaper.dog/large/' + file, w, h, p }));
    }),

    CAT: paged('%-wallpapers', '4k', async (n) => {
      const p = 'https://wallpapercat.com/' + n;
      return find(/data-fullimg="\/w\/full\/([^"]+)"\s+data-or="(\d+)x(\d+)".*?itemprop="name" content="([^"]*)"/gs, await text(p)).map(([, file, w, h, title]) =>
        make('CAT', { n: title, t: `https://wallpapercat.com/w/${+w < +h ? 'middle-vertical-retina' : 'middle-retina'}/${file}`, f: 'https://wallpapercat.com/w/full/' + file, w, h, p }));
    }),

    GETW: paged('%-wallpaper %-desktop-wallpaper hd-%-wallpaper %-wallpapers', 'nature', async (n) => {
      const p = 'https://getwallpapers.com/collection/' + n;
      return find(/data-fullimg="\/wallpaper\/full\/([^"]*?\/\d+-([^"/]*?)\.\w+)"\s+data-or="(\d+)x(\d+)"/g, await text(p)).map(([, file, title, w, h]) =>
        make('GETW', { n: title.replace(/-/g, ' '), t: cover('https://getwallpapers.com/wallpaper/small-retina/' + file, 1.5, w, h), f: 'https://getwallpapers.com/wallpaper/full/' + file, w, h, p }));
    }),

    async BING(q, page) {
      if (q || page > 1) return EMPTY;
      const root = await json('https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&uhd=1&mkt=en-US');
      return { walls: (root?.images ?? []).map((o) => {
        const f = `https://www.bing.com${o.urlbase}_UHD.jpg`;
        return make('BING', { n: o.copyright.split('(')[0].trim(), t: f + '&w=640&h=360&c=4', f, w: 3840, h: 2160, p: o.copyrightlink });
      }), next: 0 };
    },

    async HERE(q, page, t) {
      const html = await text(`https://wallhere.com/en/wallpapers?${q ? `q=${enc(q)}&` : ''}NSFW=off&page=${page}`);
      // Site sakıncalı bulduklarını "item-sketchy" ile işaretliyor; tam "item" araması onları dışarıda bırakır.
      const items = find(/class="item"\s+data-w=(\d+)\s+data-h=(\d+).*?href="\/en\/wallpaper\/(\d+)".*?alt="([^"]*)".*?data-src="([^"]+)"/gs, html)
        .filter(([, w, h]) => t.near(+w, +h)).slice(0, details);
      const walls = await each(items, async ([, , , id, tags, thumb]) => {
        const p = 'https://wallhere.com/en/wallpaper/' + id;
        const old = known('HERE', p, t.wide);
        if (old) return old;
        const page = await text(p);
        const size = /<title>[^<]*?(\d{3,5})x(\d{3,5})[^<]*<\/title>/.exec(page), file = /https:\/\/get\.wallhere\.com\/photo\/[^"]+/.exec(page);
        return size && file && make('HERE', { n: tags.replace(/,/g, ' '), t: thumb, f: file[0], w: size[1], h: size[2], p });
      });
      return { walls, next: more(page, html, `page=${page + 1}"`) };
    },

    SPIC: topical(async (q, page) => {
      const html = await text((q ? 'https://wallspic.com/tag/' + slug(q).replace(/-/g, '_') : 'https://wallspic.com/album/nature') + (page > 1 ? `?page=${page}` : ''));
      return {
        walls: find(/"contentUrl":"((https:\/\/img\d\.wallspic\.com)\/crops\/([^"]*?\/(\d+)-([^"/]*?))-(\d+)x(\d+)\.\w+)"/g, html).map(([, f, host, path, id, n, w, h]) =>
          make('SPIC', { n: n.replace(/[-_]/g, ' '), t: `${host}/previews/${path}-500x.jpg`, f, w, h, p: `https://wallspic.com/image/${id}-${n}` })),
        next: more(page, html, `page=${page + 1}"`),
      };
    }),

    async HUB(q, page, t) {
      const root = await json(`https://wallpaperhub.app/api/v1/wallpapers?limit=20${q ? `&query=${enc(q)}` : ''}&page=${page}`);
      if (!root) return EMPTY;
      const walls = root.entities.map(({ entity: e }) => {
        const files = e.variations[0]?.resolutions ?? [];
        const size = t.best(files.map((o) => [o.width, o.height]));
        if (!size) return null;
        const at = files.find((o) => o.width === size[0] && o.height === size[1]), raw = files.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
        return make('HUB', { n: e.title, t: cover(e.thumbnail, 16 / 9, ...size), f: at.url, r: raw.url === at.url ? '' : raw.url, w: size[0], h: size[1], p: 'https://www.wallpaperhub.app/wallpapers/' + e.id });
      }).filter(Boolean);
      return { walls, next: page < root.totalPages ? page + 1 : 0 };
    },

    SU: topical(async (q, page) => {
      const html = await text(`https://suwalls.com${q ? '/' + slug(q) : ''}${page > 1 ? `/page/${page}` : ''}`);
      return {
        walls: find(/href="(\/[^"]+)" title="([^"]*?) wallpaper (\d+)x(\d+)"[^>]*><img src="(https:\/\/cdn\.suwalls\.com\/[^"]+-\d+)-200x125\.jpg"/g, html).map(([, link, n, w, h, file]) =>
          make('SU', { n, t: cover(`${file}-400x250.jpg`, 1.6, w, h), f: `${file}-${w}x${h}.jpg`, w, h, p: 'https://suwalls.com' + link })),
        next: more(page, html, `/page/${page + 1}"`),
      };
    }),

    /** Arama sonucu görsel değil koleksiyon; her sayfada üçünün içini açar. */
    async CG(q, page) {
      const host = 'https://wallpapercg.com';
      const all = [...new Set(find(/class="wallpapers__canvas_image"\s+href="(\/([^"]+)-wallpapers)"/g, await text(q ? `${host}/search/${encodeURIComponent(q)}` : host + '/'))
        .filter((m) => !q || matches(m[2], q)).map((m) => host + m[1]))];
      const walls = await each(all.slice(page * 3 - 3, page * 3), async (p) =>
        find(/href="\/download\/([a-z0-9-]+?)-(\d{3,5})x(\d{3,5})-(\d+)\.(\w+)"/g, await text(p)).map(([, n, w, h, id, ext]) =>
          make('CG', { n: n.replace(/-/g, ' '), t: `${host}/media/ts_orig/${id}.webp`, f: `${host}/download/${n}-${w}x${h}-${id}.${ext}`, w, h, p })));
      return { walls: walls.flat(), next: page * 3 < all.length ? page + 1 : 0 };
    },

    /** Yazıların içindeki görseller; boyut yazmadığı için dosyanın başından okunur. */
    async PIXELS(q, page, t) {
      const host = 'https://www.pixelstalk.net', at = Math.floor((page - 1) / 3) + 1;
      const html = await text(host + (at > 1 ? `/page/${at}/` : '/') + (q ? '?s=' + enc(q) : ''));
      const posts = [...new Set(find(/td-module-title"><a href="(https:\/\/www\.pixelstalk\.net\/([^"/]+)\/)"/g, html).filter((m) => !q || matches(m[2], q)).map((m) => m[1]))];
      const images = (await each(posts.slice(((page - 1) % 3) * 3).slice(0, 3), async (p) =>
        find(/<img[^>]*src="(https:\/\/www\.pixelstalk\.net\/wp-content\/uploads\/[^"]+?)-(\d{3,4})x(\d{3,4})\.(\w+)" alt="([^"]*)"/g, await text(p))
          .filter(([, , w, h]) => t.near(+w, +h)).slice(0, details / 2).map((m) => [p, ...m.slice(1)]))).flat();
      const walls = await each(images, async ([p, file, w, h, ext, n]) => {
        const f = `${file}.${ext}`, old = known('PIXELS', f, t.wide);
        if (old) return old;
        const size = await measure(f);
        return size && make('PIXELS', { n, t: `${file}-${w}x${h}.${ext}`, f, w: size[0], h: size[1], p });
      });
      return { walls, next: posts.length > page * 3 || html?.includes(`/page/${at + 1}/`) ? page + 1 : 0 };
    },

    /** Dosyayı istenen boyuta sitenin kendisi hazırlıyor. Çoğu geniş; dikeye kırpılınca bulanıklaşıyor. */
    async FUSION(q, page, t) {
      if (!q || page > 1 || !t.wide) return EMPTY;
      return { walls: find(/WPF\/Images\/(\d+)\/WallpaperFusion-([a-z0-9-]+)-330x140/g, await text('https://www.wallpaperfusion.com/Search/?Text=' + enc(q))).map(([, id, n]) => {
        const f = `https://www.wallpaperfusion.com/Download/${id}/`;
        return make('FUSION', { n: n.replace(/-/g, ' '), t: `${f}?W=960&H=540`, f: `${f}?W=3840&H=2160`, r: `${f}?W=-1&H=-1`, w: 3840, h: 2160, p: `https://www.wallpaperfusion.com/Image/${n}/${id}/` });
      }), next: 0 };
    },

    async GROUND(q, page) {
      if (page > 1) return EMPTY;
      const html = await text(q ? 'https://www.pixground.com/search?q=' + enc(q) : 'https://www.pixground.com/latest');
      return { walls: find(/\\"publicId\\":\\"(\w+)\\".*?\\"title\\":\\"(.*?)\\",\\"imageUrl\\":\\"(https:\/\/[^\\]+)\\".*?\\"width\\":(\d+),\\"height\\":(\d+)/g, html).map(([, id, n, f, w, h]) =>
        make('GROUND', { n, t: f.replace('/object/public/', '/render/image/public/') + '?width=800&quality=80', f, w, h, p: `https://www.pixground.com/wallpapers/${id}/${slug(n)}` })), next: 0 };
    },

    GOD: topical(async (q, page) => {
      if (page > 1) return EMPTY;
      const p = 'https://wallpapergod.com/' + slug(q || 'nature');
      return { walls: find(/\/images\/hd\/(([a-z0-9-]+)-(\d{3,5})X(\d{3,5})-wallpaper-\w+)\.(\w+)/g, await text(p)).map(([, file, n, w, h, ext]) => {
        // Ad orijinal boyutu söylüyor; sitedeki dosyanın uzun kenarı en çok 1920.
        const k = Math.min(1, 1920 / Math.max(w, h));
        return make('GOD', { n: n.replace(/-/g, ' '), t: `https://wallpapergod.com/images/high/${file}.webp`, f: `https://wallpapergod.com/images/hd/${file}.${ext}`, w: Math.floor(w * k), h: Math.floor(h * k), p });
      }), next: 0 };
    }),

    PEAPIX: topical((q, page) => peapix('PEAPIX', 'bing', q, page)),
    SPOTLIGHT: topical((q, page) => peapix('SPOTLIGHT', 'spotlight', q, page)),

    /** Boyutu listede yazmıyor, dosyaların başından okunuyor; sitenin bir sayfası parça parça sorulur. */
    WPCOM: topical(async (q, page, t) => {
      const at = page % PART, part = Math.floor(page / PART);
      const html = await text(`https://wallpapers.com/${slug(q || 'nature')}?p=${at}`);
      const cards = find(/data-key="([a-z0-9-]+)"\s+data-title="([^"]*)".*?width="(\d+)"\s+height="(\d+)"/gs, html).filter(([, , , w, h]) => t.near(+w, +h));
      const walls = await each(cards.slice(part * details, (part + 1) * details), async ([, key, n]) => {
        const f = `https://wallpapers.com/images/hd/${key}.jpg`, old = known('WPCOM', f, t.wide);
        if (old) return old;
        const size = await measure(f);
        return size && make('WPCOM', { n, t: `https://wallpapers.com/images/high/${key}.webp`, f, w: size[0], h: size[1], p: `https://wallpapers.com/wallpapers/${key}.html` });
      });
      return { walls, next: cards.length > (part + 1) * details ? page + PART : more(at, html, `?p=${at + 1}"`) };
    }),

    /** Sitenin arama kutusu yok; bütün fotoğraflarının listesi alınıp burada aranır. */
    async WEBSHOTS(q, page) {
      const all = find(/<loc>(https:\/\/webshots\.com\/photos\/[^<]+)<\/loc>(?:(?!<\/url>).)*?<image:loc>(https:\/\/[^<]+\/\w{13,})\/1024x576\.jpg<\/image:loc>\s*<image:title>([^<]*)</gs, await text('https://webshots.com/sitemap.xml'))
        .filter(([, link, , n]) => !q || matches(n + ' ' + link.split('/photos/')[1].split('/')[0], q));
      return {
        walls: all.slice(page * 40 - 40, page * 40).map(([, p, image, n]) => make('WEBSHOTS', { n, t: image + '/640x360.jpg', f: image + '/1920x1080.jpg', w: 1920, h: 1080, p })),
        next: all.length > page * 40 ? page + 1 : 0,
      };
    },

    ALCHEMY: topical(async (q, page) => {
      const html = await text(`https://www.wallpaperalchemy.com/${slug(q || 'landscape')}/wallpapers?page=${page}`);
      const walls = find(/"contentUrl":"(https:\/\/server\.wallpaperalchemy\.com\/storage\/wallpapers\/\d+\/([^"]+?)\.\w+)","url":"([^"]*)","thumbnailUrl":"([^"]*)","width":(\d+),"height":(\d+)/g, html)
        .map(([, f, n, p, t, w, h]) => make('ALCHEMY', { n: n.replace(/-/g, ' '), t, f, w, h, p }));
      return { walls, next: walls.length ? page + 1 : 0 };
    }),

    PIC2: topical(async (q, page) => {
      const name = slug(q || 'nature');
      const html = await text(`https://pic2.me/en/bytag/${name}${page > 1 ? `/${page}` : ''}`);
      return {
        walls: find(/href="\/en\/wallpaper\/(\d+)\.html"[^>]*>\s*<img alt="([^"]*)"[^>]*src="https:\/\/storge\.pic2\.me\/w\/(\d+)x(\d+)\/(\d+\/[\w.]+)\.webp".*?pic_res">\s*(\d+)x(\d+)\s*</gs, html).map(([, id, n, tw, th, file, w, h]) =>
          make('PIC2', { n, t: `https://storge.pic2.me/w/${tw}x${th}/${file}.webp`, f: `https://storge.pic2.me/upload/${file}.jpg`, w, h, p: `https://pic2.me/en/wallpaper/${id}.html` })),
        next: more(page, html, `/bytag/${name}/${page + 1}"`),
      };
    }),

    /** Her görselin yatay ve dikey sürümü ayrı ayrı var. */
    XTRA: topical(async (q, page, t) => {
      const html = await text(`https://www.xtrafondos.com/${q ? `tags/${slug(q)}/${page}` : `ordenar/top/${page}`}`);
      // Olmayan etikette site ilgisiz öneriler gösteriyor.
      if (q && !/rel="canonical" href="([^"]*)"/.exec(html)?.[1].includes('/tags/')) return EMPTY;
      const walls = find(/href="(https:\/\/www\.xtrafondos\.com\/wallpaper\/\w+\/(\d+)-([^"/]*)\.html)"(?:(?!<\/article>).)*?w-vertical">(\d+)x(\d+)<.*?w-horizontal">(\d+)x(\d+)</gs, html).map(([, p, id, name, vw, vh, w, h]) => {
        const path = `${t.wide ? '' : 'vertical/'}${name}-${id}.jpg`;
        return make('XTRA', { t: `https://www.xtrafondos.com/wallpapers/resized/${path}?s=large`, f: 'https://www.xtrafondos.com/wallpapers/' + path, w: t.wide ? w : vw, h: t.wide ? h : vh, p });
      });
      return { walls, next: walls.length ? page + 1 : 0 };
    }),

    /** Etiketleri boş, kategorileri dolu: konu önce kategori adlarında, sonra otomobil markalarında aranır. */
    async ZASTAVKI(q, page) {
      const host = 'https://www.zastavki.com', word = q.toLowerCase().replace(/s$/, '');
      const brand = word.split(' ').map((w) => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join('_');
      const path = q ? ZASTAVKI[word] ?? PARTS.find((x) => x.split('/').at(-1).toLowerCase().replace(/_/g, ' ').replace(/s$/, '') === word) ?? 'Auto/' + brand : 'Nature/Mountains';
      const html = await text(`${host}/eng/${path}/${page > 1 ? `${page}/` : ''}`);
      const walls = find(/img-thumb" href="\/\w+(\/[^"]*?wallpaper-\d+\.htm)" ?>.*?<img src="(\/pictures\/\d+x\d+\/[^"]+)" alt="([^"]*)".*?data-o="(pictures\/originals\/[^"]+)".*?additional">[^<]*?(\d+)x(\d+)</gs, html)
        // Daha büyükleri 15 MB'a varan ham fotoğraflar.
        .filter(([, , , n, , w, h]) => !n.includes('Girls') && w * h <= 15e6)
        .map(([, link, thumb, n, file, w, h]) => make('ZASTAVKI', { n, t: cover(host + thumb.replace('/286x180/', '/600x382/').replace(/_32(\.\w+)$/, '_33$1'), 600 / 382, w, h), f: `${host}/${file}`, w, h, p: `${host}/eng${link}` }));
      return { walls, next: more(page, html, `/${path}/${page + 1}/`) };
    },

    /** Hepsi 16:9; 4K dosyanın adresi görselin sayfasında. */
    async UHD(q, page, t) {
      if (page > 1 || !t.wide) return EMPTY;
      return { walls: find(/class="p-flink" href="([^"]+)" title="([^"]*)">\s*<img[^>]*src="([^"]*-768x432\.\w+)"/g, await text('https://uhdwalls.com/' + (q ? '?s=' + enc(q) : '')))
        .map(([, p, n, thumb]) => make('UHD', { n, t: thumb, f: '', w: 0, h: 0, p })), next: 0 };
    },

    /** Arama sonucu görsel değil koleksiyon; her sayfada üçünün içini açar. */
    async GAP(q, page) {
      const host = 'https://www.wallpapergap.com', at = Math.floor((page - 1) / 3) + 1, part = (page - 1) % 3;
      const all = [...new Set(find(/<h[23][^>]*>\s*<a[^>]*href="(https:\/\/www\.wallpapergap\.com\/([^"/]+)\/)"/g, await text(host + (at > 1 ? `/page/${at}/` : '/') + (q ? '?s=' + enc(q) : '')))
        .filter((m) => !q || matches(m[2], q)).map((m) => m[1]))];
      const walls = await each(all.slice(part * 3, part * 3 + 3), async (p) =>
        find(/"contentUrl":"(https:\/\/www\.wallpapergap\.com\/cdn\/[^"]+?\.\w+)","name":"([^"]*?)(?: \d+x\d+)?"(?:(?!contentUrl).)*?"width":(\d+),"height":(\d+)/gs, await text(p))
          .map(([, f, n, w, h]) => make('GAP', { n, f, w, h, p })));
      return { walls: walls.flat(), next: all.length > (part + 1) * 3 ? page + 1 : 0 };
    },

    /** Yalnızca otomobil. Her fotoğrafın 16:9, 16:10, 3:2 ve 4:3 dosyası ayrı hazırlanmış. */
    async CARS(q, page, t) {
      const host = 'https://www.wsupercars.com';
      const words = q.toLowerCase().split(' ').filter((w) => w && !CAR_WORDS.has(w));
      if (!words.length) {
        const p = `${host}/${t.wide ? 'regular' : 'phone'}-wallpapers/`, html = await text(p + (page > 1 ? `page/${page}/` : ''));
        return { walls: carFiles(html, p, t), next: more(page, html, `/page/${page + 1}`) };
      }
      // "aston martin", "ferrari f40": önce iki kelimelik marka, sonra tek kelimelik denenir.
      let html = null;
      for (const name of new Set([words.slice(0, 2).join(' '), words[0]])) if (!html) html = await text(`${host}/wallpapers/${slug(name)}/`);
      const links = [...new Set(find(/href="?(https:\/\/www\.wsupercars\.com\/wallpapers\/[a-z0-9-]+\/([a-z0-9-]+)\/)/g, html).filter((m) => words.every((w) => m[2].includes(w))).map((m) => m[1]))];
      const walls = await each(links.slice(page * 5 - 5, page * 5), async (p) => carFiles(await text(p), p, t));
      return { walls: walls.flat(), next: links.length > page * 5 ? page + 1 : 0 };
    },

    /** Bir konuda 72 görsel, hepsi tek sayfada. Boyutları yazmıyor, dosyaların başından okunuyor. */
    MOB: topical(async (q, page, t) => {
      const host = 'https://wallpaper.mob.org';
      const html = await text(`${host}${t.wide ? '/pc' : ''}/gallery/tag=${slug(q || 'nature').replace(/-/g, '_')}/`);
      const items = [...new Map(find(/itemprop="url" href="\/\/wallpaper\.mob\.org([^"]*?-(\d+)\.html)">\s*<img[^>]*src="(https:\/\/wallpaper\.forfun\.com\/fetch\/[^"?]+)"/g, html).map((m) => [m[2], m])).values()];
      const walls = await each(items.slice((page - 1) * details, page * details), async ([, link, , f]) => {
        const old = known('MOB', f, t.wide);
        if (old) return old;
        const size = await measure(f);
        return size && make('MOB', { t: f + '?w=800&f=webp', f, w: size[0], h: size[1], p: host + link });
      });
      return { walls, next: items.length > page * details ? page + 1 : 0 };
    }),

    async KOL(q, page) {
      const html = await text(`https://www.kolpaper.com${page > 1 ? `/page/${page}/` : '/'}${q ? '?s=' + enc(q) : ''}`);
      const walls = find(/<img width="(\d+)" height="(\d+)" src="[^"]*" class="attachment-paintable[^>]*?title="([^"]*)"[^>]*?srcset="([^"]*)"/g, html).filter((m) => !q || matches(m[3], q)).map(([, w, h, n, set]) => {
        const files = set.split(', ').map((x) => x.trim().split(' ')).filter((x) => x.length === 2).map(([u, s]) => [parseInt(s, 10), u]).sort((a, b) => a[0] - b[0]);
        if (!files.length) return null;
        const [wide, f] = files.at(-1);
        return make('KOL', { n, t: files.find((x) => x[0] >= 700)?.[1] ?? '', f, w: wide, h: Math.round((wide * h) / w), p: f });
      }).filter(Boolean);
      return { walls, next: more(page, html, `/page/${page + 1}/`) };
    },
  };

  /** Bing'in ve Windows kilit ekranının bütün geçmiş fotoğrafları */
  async function peapix(s, kind, q, page) {
    const html = await text(`https://peapix.com/${kind}/tags/${slug(q || 'landscape')}?page=${page}`);
    const names = new Map(find(new RegExp(`text-truncate" href="/${kind}/(\\d+)">([^<]*)<`, 'g'), html).map((m) => [m[1], m[2]]));
    return {
      walls: find(new RegExp(`href="/${kind}/(\\d+)">\\s*<img[^>]*data-src="(https://img\\.peapix\\.com/\\w+)_640\\.jpg"`, 'g'), html).map(([, id, image]) =>
        make(s, { n: names.get(id) ?? '', t: image + '_640.jpg', f: image + '_UHD.jpg', w: 3840, h: 2160, p: `https://peapix.com/${kind}/${id}` })),
      next: more(page, html, `page=${page + 1}"`),
    };
  }

  function carFiles(html, p, t) {
    const host = 'https://www.wsupercars.com', groups = new Map();
    for (const m of find(/pic=https:\/\/www\.wsupercars\.com\/wallpapers-(regular|phone)\/([^"\s]+?\/([^"\s/]+))-(\d+p?\.jpg)"?[^>]*>\s*(\d+) x (\d+)/g, html)) {
      const key = m[1] + m[2];
      groups.set(key, [...(groups.get(key) ?? []), m]);
    }
    return [...groups.values()].map((files) => {
      const size = t.best(files.map((m) => [+m[5], +m[6]]));
      if (!size) return null;
      const [, kind, path, name] = files[0], url = (m) => `${host}/wallpapers-${kind}/${path}-${m[4]}`;
      const at = files.find((m) => +m[5] === size[0] && +m[6] === size[1]), raw = files.reduce((a, b) => (b[5] * b[6] > a[5] * a[6] ? b : a));
      return make('CARS', { n: name.replace(/-/g, ' '), t: cover(`${host}/thumbnails/${path}.jpg`, 1.6, ...size), f: url(at), r: raw === at ? '' : url(raw), w: size[0], h: size[1], p });
    }).filter(Boolean);
  }

  // ── sites.json'daki kurallarla okunan siteler ──

  const page = async (r, url) => {
    let html = await text(url);
    if (html && r.unescape) html = html.replaceAll('\\/', '/').replaceAll('\\"', '"');
    return html?.replace(/\s+/g, ' ') ?? '';
  };
  const swap = (pair, s) => (pair && new RegExp(pair[0]).test(s) ? s.replace(new RegExp(pair[0]), pair[1]) : '');

  function place(r, q) {
    const hits = new Map(Object.entries(r.map).flatMap(([to, names]) => names.split(' ').map((n) => [n, to])));
    const parts = q.split(' ');
    for (const w of [q, ...parts]) {
      const to = hits.get(w) ?? hits.get(w.replace(/s$/, ''));
      if (to) return [to.replace(/^~/, ''), !to.startsWith('~') && parts.length === 1];
    }
    return null;
  }

  async function rule(id, r, query, pageNo, t) {
    if (r.kind === 'wp') return wordpress(id, r, query, pageNo);
    if (r.kind === 'blog') return blogger(id, r, query, pageNo);
    const at = pageNo % PART, part = Math.floor(pageNo / PART);
    const q = !query || !r.lang ? query : await words(r.lang, query);
    let path = q ? r.search : r.front, strict = r.strict;
    if (!path) return EMPTY;
    let further = path.includes('{p}');
    if (q && r.map) {
      const to = place(r, q);
      if (!to) return EMPTY;
      path = path.replace('{m}', to[0]);
      if (!to[1]) strict = true;
    }
    if (q && r.topics) {
      const names = pick(await topics(r.topics), q);
      if (!names[at - 1]) return EMPTY;
      path = path.replace('{t}', names[at - 1]);
      further = at < names.length;
    }
    path = path.replace(/\[([^\]]*)\]/g, (_, x) => (at > 1 ? x : '')).replace('{q}', enc(q)).replace('{s}', slug(q)).replace('{l}', encodeURIComponent(q.toLowerCase())).replace('{p}', at);
    const url = path.startsWith('http') ? path : r.host + path;
    const cards = [...new Map(find(new RegExp(r.card, 'gs'), await page(r, url)).map(({ groups: g }) => {
      const full = (k) => (g[k] ? join(url, g[k]) : '');
      const c = { link: full('link'), thumb: full('thumb'), file: full('file'), n: plain(g.title ?? '').trim(), w: +g.w || 0, h: +g.h || 0 };
      return [c.link || c.file || c.thumb, c];
    })).values()];
    const fit = cards.filter((c) => {
      const name = `${c.n} ${c.link.replace(/\/$/, '').split('/').at(-1).replace(/[-_]/g, ' ')}`;
      return (!strict || !q || matches(name, q)) && !unsafe(name) && (!c.w || t.near(c.w, c.h));
    });
    // Boyutu listede yazan siteler tek istekte biter; ötekilerde her resme ayrıca bakılır.
    const light = !r.detail && !r.measure && fit.every((c) => c.w);
    const walls = await each(light ? fit : fit.slice(part * details, (part + 1) * details), (c) => ruled(id, r, c, t));
    return { walls, next: !light && fit.length > (part + 1) * details ? pageNo + PART : further && cards.length ? at + 1 : 0 };
  }

  async function ruled(id, r, c, t) {
    let { w, h } = c, f = c.file || swap(r.file, c.thumb) || swap(r.file, c.link), raw = '';
    const n = c.n || c.link.replace(/\/$/, '').split('/').at(-1).replace(/\.\w+$/, '').replace(/[-_]/g, ' ');
    const old = (r.detail || r.measure || !w) && known(id, r.detail ? c.link : f, t.wide);
    if (old) return { ...old, n: old.n || n };
    if (r.detail) {
      const files = find(new RegExp(r.detail, 'gs'), await page(r, c.link)).map(({ groups: g }) => {
        const url = join(c.link, g.file ?? '');
        return { url: swap(r.file, url) || url, size: [+g.w || 0, +g.h || 0] };
      }).filter((x) => x.url);
      if (!files.length) return null;
      const biggest = files.reduce((a, b) => (b.size[0] * b.size[1] > a.size[0] * a.size[1] ? b : a));
      const best = t.best(files.map((x) => x.size));
      const fits = best ? files.find((x) => x.size === best) : biggest;
      f = fits.url;
      raw = biggest.url === f ? '' : biggest.url;
      if (fits.size[0]) [w, h] = fits.size;
    }
    if (!f) return null;
    if (!w || r.measure) {
      const size = r.fixed?.[t.wide ? 0 : 1] ?? (await measure(f));
      if (!size) return null;
      [w, h] = size;
    }
    const thumb = r.proxy ? '' : swap(r.small, c.thumb || f) || c.thumb;
    return make(id, { n, t: thumb === f ? '' : thumb, f, r: raw, w, h, p: c.link || f });
  }

  async function wordpress(id, r, q, pageNo) {
    const all = (await json(`${r.host}/wp-json/wp/v2/media?media_type=image&per_page=${r.per ?? 40}&page=${pageNo}&search=${enc(q || 'nature')}&_fields=id,title,source_url,link,media_details`)) ?? [];
    const walls = all.map((o) => {
      const f = join(r.host, o.source_url ?? ''), n = plain(o.title?.rendered ?? ''), { width: w, height: h, sizes } = o.media_details ?? {};
      if (!f || !w || !h) return null;
      // Kırpılmamış küçük resimlerin en küçüğü
      const small = Object.values(sizes ?? {}).filter((x) => x.width >= 500 && x.width < w && x.height > 0 && Math.abs(Math.log(x.width / x.height / (w / h))) < 0.012).sort((a, b) => a.width - b.width)[0];
      return make(id, { n, t: r.proxy || !small ? '' : join(r.host, small.source_url), f, w, h, p: o.link || f });
    }).filter((x) => x && !unsafe(`${x.n} ${x.f}`));
    return { walls, next: all.length === (r.per ?? 40) ? pageNo + 1 : 0 };
  }

  async function blogger(id, r, q, pageNo) {
    const root = await json(`${r.host}/feeds/posts/default?alt=json&max-results=20&start-index=${pageNo * 20 - 19}${q ? '&q=' + enc(q) : ''}`);
    const entries = root?.feed.entry ?? [];
    const images = entries.flatMap((e) => {
      const n = plain(e.title.$t), p = e.link.find((x) => x.rel === 'alternate')?.href ?? '';
      return unsafe(n) ? [] : [...(e.content?.$t ?? '').matchAll(/<img[^>]*>/g)].map(([tag]) => {
        const at = (k) => plain(new RegExp(`${k}="([^"]*)"`).exec(tag)?.[1] ?? '');
        const src = join(r.host, at(' src'));
        return { n, p, f: src.replace(/\/(?:s|w)\d+[^/]*\/(?=[^/]+$)|=(?:s|w)\d+[^=/]*$/, (x) => (x[0] === '=' ? '=s0' : '/s0/')), w: +at('data-original-width'), h: +at('data-original-height') };
      }).filter((x) => x.f);
    });
    const walls = await each(images, async (c) => {
      const size = c.w && c.h ? [c.w, c.h] : await measure(c.f);
      return size && make(id, { ...c, w: size[0], h: size[1], p: c.p || c.f });
    });
    return { walls, next: entries.length === 20 ? pageNo + 1 : 0 };
  }

  /** Dosyası kendi sayfasında yazan resimler: hazır boyutların hangileri varsa işaretlenir. */
  async function resolve(o, t) {
    if (o.f) return o;
    const old = known(o.s, o.p, t.wide);
    if (old) return { ...old, n: old.n || o.n };
    const html = await text(o.p);
    if (!html) return null;
    if (o.s === 'UHD') {
      const files = find(/"https:\/\/uhdwalls\.com(\/download\.php\?file=[^"]*-(\d+)x(\d+)\.\w+)"/g, html).map(([, path, w, h]) => ({ f: 'https://uhdwalls.com' + path, w: +w, h: +h }));
      if (!files.length) return null;
      const big = files.reduce((a, b) => (b.w > a.w ? b : a)), raw = big.f.replace(/-\d+x\d+\./, '.');
      return { ...o, ...big, r: html.includes(raw) ? raw : '' };
    }
    const pattern = { FOURK: /href="(\/images\/wallpapers\/[^"]*-(\d+)x(\d+)-\d+\.\w+)"/g, WIDE: /"(\/download\/[^"]*-(\d+)x(\d+)\.\w+)"/g }[o.s];
    const files = new Map(find(pattern, html).map(([, path, w, h]) => [`${w}x${h}`, { path, w: +w, h: +h }]));
    const fits = (w, h) => files.has(`${w}x${h}`) && (t.wide ? w > h : w < h);
    const z = mask(o.s, fits), first = SIZES[o.s].find((s) => fits(...s));
    if (!first) return null;
    const host = new URL(o.p).origin, name = files.get(first.join('x')).path.replaceAll(first.join('x'), '{S}');
    const raw = [...files.values()].filter((x) => t.near(x.w, x.h)).reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), files.get(first.join('x')));
    // Sitenin küçük resmi yatay; dikey dosyanın kapağı en küçük dikey dosyadır.
    const small = ['720x1280', '750x1334', '640x1136', '1080x1920'].find((x) => files.has(x));
    return { ...o, t: t.wide || !small ? o.t : host + files.get(small).path, f: host + name, r: raw.w > first[0] ? host + raw.path : '', z };
  }

  /** Bir siteyi arar. Dönen: { walls, next: sıradaki sayfa (0: bitti) } */
  async function search(id, r, query, pageNo, t) {
    // Dikey ekranda kuralın bazı alanları değişebilir.
    const own = r?.tall && !t.wide ? { ...r, ...r.tall } : r;
    const got = (await (own ? rule(id, own, query, pageNo, t) : sites[id](query, pageNo, t))) ?? EMPTY;
    const seen = new Set();
    const walls = got.walls.filter((o) => {
      const key = o.f || o.p;
      if (seen.has(key) || unsafe(o.n) || (o.w && !(t.sharp(o.w, o.h) && t.near(o.w, o.h)))) return false;
      return seen.add(key);
    }).map((o) => ({ ...o, n: tidy(o.n) }));
    return { walls, next: got.next };
  }

  return { search, resolve };
}

/** Boşlukları ve HTML harflerini düzeltilmiş ad */
const tidy = (n) => plain(n).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

const EXTRA = new Set('hd 4k 8k duvar kagidi kagitlari resim resmi resimleri arka plan'.split(' '));
/** Sitenin konu listesinden aranan bütün kelimeleri taşıyanlar; en sade olanı önde. */
export function pick(names, query) {
  const words = slug(query).split('-').filter(Boolean).map((w) => new RegExp(`(?:^|-)${single(w)}(?:s|es|lar|ler|lari|leri|i|u|si|su|li|lu)?(?:-|$)`));
  if (!words.length) return [];
  const weight = (l) => { const p = l.split('-'); return p.filter((x) => !EXTRA.has(x) && !NOISE.has(x)).length * 100 + p.length; };
  return names.filter((l) => l && words.every((w) => w.test(l))).sort((a, b) => weight(a) - weight(b));
}

const CAR_WORDS = new Set('car cars supercar supercars sport sports auto automobile vehicle'.split(' '));
const PARTS = `Animals Animals/Bears Animals/Birds Animals/Cats Animals/Dinosaurs Animals/Dogs Animals/Elephants Animals/Horses Animals/Insects Animals/Monkeys
  Animals/Reptiles Animals/Wild_cats Animals/Wolves_and_Foxes Anime Auto Aviation Cartoons Cities Fantasy Food Games Holidays Love Movies Music Nature Nature/Beach
  Nature/Clouds Nature/Desert Nature/Fields Nature/Flowers Nature/Forest Nature/Islands Nature/Mountains Nature/Plants Nature/Rivers_and_lakes Nature/Sea
  Nature/Seasons/Winter Nature/Sundown Nature/Volcanoes Nature/Waterfalls Ships Space Sport`.split(/\s+/);
const ZASTAVKI = {
  car: 'Auto', ocean: 'Nature/Sea', sunset: 'Nature/Sundown', river: 'Nature/Rivers_and_lakes', lake: 'Nature/Rivers_and_lakes', wolf: 'Animals/Wolves_and_Foxes',
  fox: 'Animals/Wolves_and_Foxes', plane: 'Aviation', aircraft: 'Aviation', airplane: 'Aviation', motorcycle: 'Motocycles', city: 'Cities', 'big cat': 'Animals/Wild_cats',
  snow: 'Nature/Seasons/Winter', galaxy: 'Space', butterfly: 'Animals/Insects',
};

// ── Liste dosyaları ──

const COLUMNS = ['t', 'f', 'r', 'p'];
/**
 * Bir sitenin resimlerini az yer kaplayacak biçimde yazar: { o: adreslerin ortak başları, l: satırlar }
 * Satır: [ad, kapak, dosya, orijinal, sayfa, en, boy, hazır boyutlar, renkler]
 */
export function pack(walls) {
  const o = COLUMNS.map((k) => {
    const all = walls.map((x) => (k === 'p' && x.p === x.f ? '' : x[k])).filter(Boolean);
    let n = all.length ? Math.min(...all.map((x) => x.length)) - 1 : 0;
    while (n > 0 && all.some((x) => x.slice(0, n) !== all[0].slice(0, n))) n--;
    return n > 0 ? all[0].slice(0, n) : '';
  });
  const short = (x, i) => { const v = x[COLUMNS[i]]; return !v || (i === 3 && v === x.f) ? '' : v.slice(o[i].length); };
  return { o, l: walls.map((x) => {
    const row = [x.n, short(x, 0), short(x, 1), short(x, 2), short(x, 3), x.w, x.h, x.z ?? 0, x.c ?? ''];
    while (!row.at(-1)) row.pop();
    return row;
  }) };
}
export function unpack(s, { o, l }) {
  const full = (v, i) => (v ? o[i] + v : '');
  return l.map(([n = '', t, f, r, p, w = 0, h = 0, z = 0, c = '']) => ({ s, n, t: full(t, 0), f: full(f, 1), r: full(r, 2), p: full(p, 3) || full(f, 1), w, h, z, c }));
}
