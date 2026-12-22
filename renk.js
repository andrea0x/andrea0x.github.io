/** Resmin öne çıkan renkleri. Aynı dosya hem gece taramasında (renk.mjs) hem tarayıcıda çalışır. */

/** harf: [ad, düğmedeki renk]. Harfler listelere yazılır; değiştirilmez. */
export const COLORS = {
  k: ['Siyah', '#15171c'], w: ['Beyaz', '#f4f5f7'], g: ['Gri', '#8d939c'], r: ['Kırmızı', '#e2343b'], o: ['Turuncu', '#f5862b'], y: ['Sarı', '#f7cf3a'],
  e: ['Yeşil', '#3fa856'], t: ['Turkuaz', '#25b8b4'], b: ['Mavi', '#2f6fe4'], p: ['Mor', '#8447dd'], m: ['Pembe', '#f27db1'], n: ['Kahverengi', '#7b4f31'],
};
/** Bu boyuta küçültülmüş resme bakılır. */
export const SIDE = 40;

const linear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
/** Gözün gördüğüne yakın ölçü (OKLCH): açıklık, canlılık, ton */
function seen(R, G, B) {
  const r = linear[R], g = linear[G], b = linear[B];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), (Math.atan2(y, x) * 180 / Math.PI + 360) % 360];
}
function name(L, C, H) {
  if (L < 0.24 || (L < 0.34 && C < 0.045)) return 'k';
  if (C < 0.042) return L > 0.87 ? 'w' : 'g';
  if (H < 15 || H >= 338) return L > 0.62 || H < 350 && H >= 338 ? 'm' : 'r';
  if (H < 40) return L > 0.76 ? 'm' : L < 0.45 && C < 0.09 ? 'n' : C < 0.075 ? 'n' : 'r';
  if (H < 80) return L < 0.6 && C < 0.13 || C < 0.075 ? 'n' : 'o';
  if (H < 112) return L < 0.55 ? 'n' : 'y';
  if (H < 165) return 'e';
  if (H < 215) return 't';
  if (H < 283) return 'b';
  return H < 318 ? 'p' : L > 0.7 ? 'm' : 'p';
}

/** [data]: piksel başına [n] sayı. Dönen: en baskını önde en çok üç harf, örneğin "kr"; hiçbiri öne çıkmıyorsa '' */
export function colors(data, n = 4) {
  const area = {}, all = data.length / n;
  for (let i = 0; i < data.length; i += n) {
    const c = name(...seen(data[i], data[i + 1], data[i + 2]));
    area[c] = (area[c] ?? 0) + 1 / all;
  }
  const plain = (area.k ?? 0) + (area.w ?? 0) + (area.g ?? 0), vivid = 1 - plain;
  // Siyah, beyaz, gri ancak resmin yarısını kaplıyorsa; canlı renk daha azıyla da göze çarpar.
  const score = Object.entries(area).map(([c, a]) => ('kwg'.includes(c) ? (a >= (c === 'w' ? 0.48 : 0.56) ? a : 0) : a >= 0.3 || (a >= 0.12 && a >= 0.65 * vivid) ? a * (c === 'n' ? 1.1 : 1.6) : 0));
  return Object.keys(area).map((c, i) => [c, score[i]]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]).join('');
}
