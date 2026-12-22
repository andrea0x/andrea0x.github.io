/** Sitenin arka planı: çizilen gece manzaraları ve öne çıkan resmin renklerini alan canlı gökyüzü. */
export const SCENES = {
  canli: ['Canlı', 'Gökyüzü öne çıkan resmin renklerini alır'],
  dag: ['Gece dağları', 'Yıldızlar, ay ve sisli dağlar'],
  kuzey: ['Kuzey ışıkları', 'Göl üstünde yeşil ve mor ışıklar'],
  resim: ['Kendi resmim', 'Beğendiğin duvar kâğıdı'],
};

/** Hep aynı diziyi veren rastgele sayı; dağlar her açılışta aynı yerde durur. */
function dice(seed) {
  let a = seed * 0x9e3779b1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gradient(c, y0, y1, stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

function stars(c, w, h, count, seed) {
  const r = dice(seed);
  for (let i = 0; i < count; i++) {
    const y = r() ** 1.4 * h, big = r() > 0.94, x = r() * w;
    c.fillStyle = `rgba(${225 + r() * 30}, 232, 255, ${(big ? 0.92 : 0.24 + r() * 0.5) * (1 - (0.7 * y) / h)})`;
    c.beginPath();
    c.arc(x, y, big ? 1.5 : 0.5 + r() * 0.5, 0, 7);
    c.fill();
  }
}

/** Birkaç dalganın toplamından dağ sırtı; 0..1 */
function ridge(seed, rough) {
  const r = dice(seed), points = Array.from({ length: 6 }, (_, o) => Array.from({ length: (4 << o) + 3 }, r));
  return (t) => {
    let sum = 0, weight = 1, total = 0;
    points.forEach((v, o) => {
      const x = t * (4 << o), i = Math.floor(x), f = x - i;
      // Alt katmanlar yuvarlak, üst katmanlar sivri: uzaktan dağ, yakından kaya.
      const s = o < 2 ? f * f * (3 - 2 * f) : f;
      sum += (v[i] + (v[i + 1] - v[i]) * s) * weight;
      total += weight;
      weight *= rough;
    });
    return sum / total;
  };
}

function mountains(c, w, h, seed, base, height, rough, top, bottom, trees = false) {
  // Dar ekranda dağlar sıkışıp dikleşmesin diye manzaranın yalnızca ortası çizilir.
  const span = Math.max(w, h * 1.25), from = (span - w) / 2, at = ridge(seed, rough);
  const y = (x) => h * (base - height * at((x + from) / span) ** 1.25);
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w + 2; x += 2) c.lineTo(x, y(x));
  c.lineTo(w, h);
  c.fillStyle = gradient(c, h * (base - height * 0.85), h * (base + 0.1), [[0, top], [1, bottom]]);
  c.fill();
  if (!trees) return;
  const r = dice(seed);
  c.fillStyle = top;
  for (let x = 0; x < w;) {
    const tall = h * (0.022 + r() * 0.045), foot = y(x) + 5, half = tall * 0.21;
    // Çam: üst üste binen üç üçgen
    for (let k = 0; k < 3; k++) {
      const tip = foot - tall * (1 - k * 0.24), side = half * (0.55 + k * 0.25);
      c.beginPath();
      c.moveTo(x, tip);
      c.lineTo(x + side, tip + tall * 0.46);
      c.lineTo(x - side, tip + tall * 0.46);
      c.fill();
    }
    c.fillRect(x - 1, foot - tall * 0.15, 2, tall * 0.15 + 6);
    x += tall * (0.22 + r() * 0.5);
  }
}

function moon(c, x, y, r) {
  const halo = c.createRadialGradient(x, y, 0, x, y, r * 9);
  for (let i = 0; i < 9; i++) halo.addColorStop(i / 8, `rgba(201, 212, 255, ${0.4 * (1 - i / 8) ** 2.6})`);
  c.fillStyle = halo;
  c.fillRect(x - r * 9, y - r * 9, r * 18, r * 18);
  const face = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x - r * 0.3, y - r * 0.3, r * 1.6);
  face.addColorStop(0, '#fffdf4');
  face.addColorStop(1, '#d9dceb');
  c.fillStyle = face;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}

const DRAW = {
  dag(c, w, h) {
    c.fillStyle = gradient(c, 0, h, [[0, '#060919'], [0.22, '#0d1533'], [0.42, '#1f2a5e'], [0.58, '#52427f'], [0.7, '#a2607f'], [0.8, '#e59a7d']]);
    c.fillRect(0, 0, w, h);
    stars(c, w, h * 0.55, Math.round((w * h) / 4000), 11);
    moon(c, w * 0.77, h * 0.17, Math.min(w, h) * 0.034);
    mountains(c, w, h, 5, 0.74, 0.3, 0.5, '#5b4c82', '#b87b8e');
    mountains(c, w, h, 23, 0.8, 0.3, 0.52, '#3a3a6b', '#7c5f86');
    mountains(c, w, h, 8, 0.87, 0.28, 0.5, '#232a52', '#4a4673');
    mountains(c, w, h, 41, 0.95, 0.24, 0.48, '#121a38', '#252c54');
    mountains(c, w, h, 77, 1.02, 0.17, 0.42, '#070b1a', '#0b1024', true);
  },
  /** Zemini saydam: arkasındaki gökyüzü hangi renkse dağlar da onun koyusu olur, uzaktakiler sisli kalır. */
  canli(c, w, h) {
    stars(c, w, h * 0.5, Math.round((w * h) / 5000), 11);
    mountains(c, w, h, 5, 0.74, 0.3, 0.5, 'rgba(8,12,30,.25)', 'rgba(8,12,30,.06)');
    mountains(c, w, h, 23, 0.8, 0.3, 0.52, 'rgba(8,12,30,.4)', 'rgba(8,12,30,.13)');
    mountains(c, w, h, 8, 0.87, 0.28, 0.5, 'rgba(8,12,30,.55)', 'rgba(8,12,30,.25)');
    mountains(c, w, h, 41, 0.95, 0.24, 0.48, 'rgba(7,10,25,.72)', 'rgba(7,10,25,.5)');
    mountains(c, w, h, 77, 1.02, 0.17, 0.42, 'rgba(5,8,19,.95)', '#050813', true);
  },
  kuzey(c, w, h) {
    const shore = Math.round(h * 0.7);
    c.fillStyle = gradient(c, 0, shore, [[0, '#03060f'], [0.35, '#061225'], [0.7, '#0a2238'], [1, '#12394a']]);
    c.fillRect(0, 0, w, h);
    stars(c, w, shore * 0.9, Math.round((w * h) / 4200), 3);
    curtain(c, w, shore, 0.62, 0.5, '59,232,168', 1, 1);
    curtain(c, w, shore, 0.48, 0.42, '47,199,216', 0.7, 2);
    curtain(c, w, shore, 0.36, 0.4, '154,107,255', 0.75, 3);
    mountains(c, w, shore, 15, 0.97, 0.3, 0.5, '#0b1b2c', '#123044');
    mountains(c, w, shore, 52, 1.03, 0.2, 0.45, '#050b14', '#081420', true);
    // Göl: gökyüzünün basık, koyulaşan yansıması
    const k = c.canvas.width / w, squash = ((h - shore) / shore) * 1.25;
    c.save();
    c.beginPath();
    c.rect(0, shore, w, h - shore);
    c.clip();
    c.save();
    c.translate(0, shore + shore * squash);
    c.scale(1, -squash);
    c.drawImage(c.canvas, 0, 0, c.canvas.width, shore * k, 0, 0, w, shore);
    c.restore();
    c.fillStyle = gradient(c, shore, h, [[0, 'rgba(3,8,18,.33)'], [1, 'rgba(4,9,20,.85)']]);
    c.fillRect(0, shore, w, h - shore);
    const r = dice(9);
    c.fillStyle = 'rgba(191,255,240,.08)';
    for (let i = 0; i < 70; i++) c.fillRect(r() * w, shore + (h - shore) * r() ** 1.5, 40 + r() * 180, 1);
    c.restore();
  },
};

/** Işık perdesi: aşağıdan parlak başlayıp yukarı doğru sönen ince şeritler. */
function curtain(c, w, h, base, tall, rgb, power, seed) {
  const r = dice(seed + 20), a = r() * 6, b = r() * 6, d = r() * 6, step = 5;
  c.globalCompositeOperation = 'screen';
  for (let x = -20; x < w + 20; x += step) {
    const t = x / Math.max(w, h * 0.9);
    const y = h * (base + 0.1 * Math.sin(t * 5 + a) + 0.045 * Math.sin(t * 13 + b));
    const fold = (0.55 + 0.45 * Math.sin(t * 31 + d + 2 * Math.sin(t * 9 + a))) * (0.7 + 0.3 * Math.sin(t * 83 + b));
    const edge = Math.exp(-((x / w - 0.5 - 0.22 * Math.sin(seed * 2)) ** 2) * 5);
    const alpha = Math.max(0, fold * edge * power * 0.44), length = h * tall * (0.65 + 0.35 * Math.sin(t * 7 + d));
    c.fillStyle = gradient(c, y + h * 0.03, y - length, [[0, `rgba(${rgb},0)`], [0.1, `rgba(${rgb},${alpha})`], [0.42, `rgba(${rgb},${alpha * 0.45})`], [1, `rgba(${rgb},0)`]]);
    // Birbirine binen şeritler kenarları yumuşatır.
    c.fillRect(x - step, y - length, step * 3, length + h * 0.03);
  }
  c.globalCompositeOperation = 'source-over';
}

/** Küçük örnek kartı için sahneyi verilen tuvale çizer. */
export function sketch(canvas, scene, w, h) {
  const k = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const c = canvas.getContext('2d');
  c.scale(k, k);
  DRAW[scene](c, w, h);
}

const box = () => document.getElementById('sahne');
let now = '', size = '';

/** Arka planı kurar. [pictures]: canlı gökyüzünün ya da kendi resminin adresi ve açılmazsa denenecek yedekleri */
export function backdrop(scene, pictures = []) {
  const w = innerWidth, h = innerHeight, urls = (scene === 'canli' || scene === 'resim' ? pictures : []).filter(Boolean);
  // Resim yokken gece dağları durur.
  const draw = urls.length || !['canli', 'resim'].includes(scene) ? scene : 'dag';
  const key = `${draw}|${urls[0] ?? ''}`, dims = `${w}x${Math.round(h / 120)}`;
  if (key === now && dims === size) return;
  now = key;
  size = dims;
  const layer = document.createElement('div');
  layer.className = 'kat ' + draw;
  const show = () => {
    if (now !== key) return;
    const old = [...box().children];
    box().append(layer);
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('acik')));
    setTimeout(() => old.forEach((x) => x.remove()), 1100);
  };
  if (draw !== 'resim') {
    const canvas = document.createElement('canvas');
    sketch(canvas, draw, w, h);
    layer.append(canvas);
  }
  if (!urls.length) return show();
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.alt = '';
  img.onload = () => { layer.prepend(img); show(); };
  img.onerror = () => { if (now !== key) return; urls.shift(); if (urls.length) img.src = urls[0]; else { now = ''; backdrop('dag'); } };
  img.src = urls[0];
}
