/** Gece işlerinin ağ kuralları: aynı sunucuya sırayla ve aralıklı gidilir, robots.txt'nin kapattığı adreslere girilmez. */
import { execFile } from 'node:child_process';
import { Target } from './motor.js';

export const AGENT = 'WallpaperReader/1.4';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const hosts = new Map();
/** Aynı sunucuya giden istekleri sıraya koyar, aralarında bekler. */
export function polite(host, gap, job) {
  const h = hosts.get(host) ?? { last: Promise.resolve(), gap };
  hosts.set(host, h);
  const run = h.last.then(async () => { const at = Date.now(); try { return await job(); } finally { await sleep(Math.max(50, h.gap - (Date.now() - at))); } });
  h.last = run.catch(() => {});
  return run;
}

export class Refused extends Error {}
/** Sayfayı curl ile getirir: { code, type, body } */
export const request = (url, follow = true) => new Promise((ok, no) => execFile('curl',
  ['-sS', '--compressed', '--max-time', '20', '--max-filesize', '12000000', '-A', AGENT, ...(follow ? ['-L'] : []), '-w', '\n%{http_code} %{content_type}', url],
  { encoding: 'buffer', maxBuffer: 5e7 }, (error, out) => {
    if (error) return no(new Error(error.killed ? 'zaman aşımı' : 'curl ' + error.code));
    const at = out.lastIndexOf(10), [code, type = ''] = out.subarray(at + 1).toString().split(/ (.*)/);
    ok({ code: +code, type, body: out.subarray(0, at) });
  }));

const robots = new Map();
export function rules(origin) {
  if (!robots.has(origin)) robots.set(origin, (async () => {
    let body = '';
    try { const r = await request(origin + '/robots.txt'); if (r.code === 200) body = r.body.toString(); } catch { /* yoksa serbest */ }
    if (body.trimStart().startsWith('<')) body = '';
    const groups = new Map();
    const maps = [];
    let agents = [], open = false, delay = 0;
    for (const raw of body.split('\n')) {
      const line = raw.split('#')[0].trim(), at = line.indexOf(':');
      if (at < 0) continue;
      const key = line.slice(0, at).trim().toLowerCase(), value = line.slice(at + 1).trim();
      if (key === 'user-agent') {
        if (!open) agents = [];
        open = true;
        agents.push(value.toLowerCase());
        if (!groups.has(value.toLowerCase())) groups.set(value.toLowerCase(), []);
      } else if (key === 'allow' || key === 'disallow') {
        open = false;
        if (value) for (const a of agents) groups.get(a).push([value, key === 'allow']);
      } else if (key === 'sitemap') maps.push(value);
      else if (key === 'crawl-delay' && agents.includes('*')) delay = Math.min(+value || 0, 10);
    }
    const mine = groups.get(AGENT.split('/')[0].toLowerCase()) ?? groups.get('*') ?? [];
    return { delay, maps, list: mine.map(([p, ok]) => ({ ok, size: p.length, re: new RegExp('^' + p.replace(/\$$/, '').split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (p.endsWith('$') ? '$' : '')) })) };
  })());
  return robots.get(origin);
}
export async function allowed(url) {
  const u = new URL(url), { list } = await rules(u.origin), path = u.pathname + u.search;
  const hit = list.filter((r) => r.re.test(path)).sort((a, b) => b.size - a.size || b.ok - a.ok)[0];
  return !hit || hit.ok;
}

/** Dosyanın yalnızca başını okuyup gerçek boyutunu öğrenir. */
export async function measure(url, gap = 120, lane = '') {
  if (!(await allowed(url))) return null;
  return polite(lane || new URL(url).host, gap, async () => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
    try {
      const r = await fetch(url, { signal: stop.signal, headers: { 'User-Agent': AGENT, Range: 'bytes=0-131071' } });
      if (!r.ok) return null;
      let head = new Uint8Array(0);
      for await (const part of r.body) {
        const next = new Uint8Array(head.length + part.length);
        next.set(head); next.set(part, head.length);
        head = next;
        const size = dimensions(head);
        if (size || head.length > 400000) return size;
      }
      return dimensions(head);
    } catch { return null; } finally { clearTimeout(timer); stop.abort(); }
  });
}
function dimensions(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  if (b.length < 32) return null;
  if (b[0] === 0x89 && b[1] === 0x50) return [v.getUint32(16), v.getUint32(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [v.getUint16(i + 7), v.getUint16(i + 5)];
      i += 2 + (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) ? 0 : v.getUint16(i + 2));
    }
    return null;
  }
  const tag = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    if (tag(12) === 'VP8X') return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))];
    if (tag(12) === 'VP8 ') return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
    if (tag(12) === 'VP8L') { const n = v.getUint32(21, true); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  }
  return null;
}

/** Listelerin iki biçimi: yatay ve dik */
export const SHAPES = {
  y: new Target(3840, 2160, [1900, 1000], [1.3, 2.25]),
  d: new Target(1290, 2796, [1600, 900], [0.38, 0.78]),
};
