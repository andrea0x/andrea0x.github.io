/** Kullanıcının seçimleri ve resimlerin aranacağı ekran */
import { Target, expand } from './motor.js';
import { keep, id, sites } from './arama.js';
import { KINDS, frameOf } from './discord.js';

const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height);
/** Sitenin şu an açık olduğu cihaz */
export const SELF = !matchMedia('(pointer: coarse)').matches ? 'masaustu' : short < 600 ? 'telefon' : 'tablet';
export const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const DEVICES = {
  tablet: { ad: 'Tablet', not: 'Yatay ya da dikey', simge: 'tablet' },
  telefon: { ad: 'Telefon', not: 'Uzun ekrana göre', simge: 'telefon' },
  masaustu: { ad: 'Masaüstü', not: '1080p, 2K, 4K', simge: 'masaustu' },
};
/** Bilgisayar ekranları; [en] altındaki resimler gösterilmez. */
export const SCREENS = {
  '1080p': { not: '1920×1080', w: 1920, h: 1080, en: [1900, 1000] },
  '2K': { not: '2560×1440', w: 2560, h: 1440, en: [2500, 1400] },
  '4K': { not: '3840×2160', w: 3840, h: 2160, en: [3800, 2100] },
};
/** Vurgu renkleri: ad, ana, ikinci, koyu, kap, açık */
export const ACCENTS = {
  nane: ['Nane', '#74e3d3', '#5b93ff', '#00342e', '#173b4a', '#d8f7f4'],
  gokyuzu: ['Gökyüzü', '#8cbbff', '#b79cff', '#06264f', '#1e3e6e', '#dce8ff'],
  menekse: ['Menekşe', '#c6a9ff', '#ff8fb8', '#2a1160', '#47347e', '#ede0ff'],
  gunbatimi: ['Gün batımı', '#ffab7d', '#ff6f91', '#4a1a08', '#6e3623', '#ffdfd0'],
  altin: ['Altın', '#f3cf72', '#ff9e7a', '#3d2e00', '#5b4715', '#ffeec2'],
};

export const S = {
  /** { tur: 'telefon' } · { tur: 'tablet', dikey } · { tur: 'masaustu', boy: '2K' }; null: henüz sorulmadı */
  device: keep.get('cihaz', null),
  accent: keep.get('renk', 'nane'),
  scene: keep.get('sahne', 'canli'),
  picture: keep.get('resim', null),
  favorites: keep.get('favoriler', []),
  site: '', color: '', feeds: [], focus: null, category: null, tab: 'kesfet', live: null,
  /** Keşfet sayfası Discord için mi: KINDS'taki türlerden biri ya da null */
  discord: null, kind: keep.get('discord', 'profil'),
  /** Discord sayfasında hareketli resimler mi gösterilsin? */
  gif: keep.get('gif', false),
};
if (!DEVICES[S.device?.tur]) S.device = null;
if (!KINDS[S.kind]) S.kind = 'profil';
/** Şu an GIF'lere mi bakılıyor? */
export const moving = () => !!S.discord && S.gif;

/** Resimlerin aranacağı ekran: bu cihazsa kendi ekranı, değilse o türün en yaygın ekranı. [kind]: Discord'daki yeri */
export function target(kind = null) {
  if (kind) return frameOf(kind, S.gif);
  const { tur, dikey, boy } = S.device ?? { tur: SELF, boy: '1080p' };
  if (tur === 'masaustu') { const x = SCREENS[boy] ?? SCREENS['1080p']; return new Target(x.w, x.h, x.en); }
  const k = devicePixelRatio || 1;
  const [a, b] = tur === SELF ? [Math.round(long * k), Math.round(short * k)] : tur === 'telefon' ? [2796, 1290] : [2560, 1600];
  return tur === 'telefon' || dikey ? new Target(b, a) : new Target(a, b);
}

/** Kenarından biraz kesilen resimler de gösterilsin mi? Telefonda evet: tam oranda resim az. */
export const near = (value) => {
  const key = 'yakin.' + (S.device?.tur ?? SELF);
  if (value !== undefined) keep.set(key, value);
  return keep.get(key, key === 'yakin.telefon');
};

export const isFavorite = (o) => S.favorites.some((x) => id(x) === id(o));
export function toggleFavorite(o) {
  const { s, n, t, f, r, w, h, p, z, gif, k } = o.raw ?? o, at = S.favorites.findIndex((x) => id(x) === id(o));
  if (at >= 0) S.favorites.splice(at, 1);
  else S.favorites.unshift({ s, n, t, f, r, w, h, p, z, ad: sites[s]?.ad ?? o.ad ?? s, ...(gif && { gif, k }) });
  keep.set('favoriler', S.favorites);
  // Tarayıcı favorileri uzun süre girilmeyince silmesin.
  navigator.storage?.persist?.().catch(() => {});
}
/** Kaydedilmiş resim: bu ekrana uygun boyutu yoksa en uygun başka boyutu */
export function restore(raw) {
  for (const t of [target(), new Target(3840, 2160, [0, 0], [0, 9]), new Target(1290, 2796, [0, 0], [0, 9])]) {
    const o = expand(raw, t);
    if (o) return o === raw ? { ...raw, raw } : { ...o, raw };
  }
  return { ...raw, raw };
}
