/** Gece işlerinin ağ kuralları: aynı sunucuya sırayla ve aralıklı gidilir, robots.txt'nin kapattığı adreslere girilmez. */
import { execFile } from 'node:child_process';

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
      } else if (key === 'crawl-delay' && agents.includes('*')) delay = Math.min(+value || 0, 10);
    }
    const mine = groups.get(AGENT.split('/')[0].toLowerCase()) ?? groups.get('*') ?? [];
    return { delay, list: mine.map(([p, ok]) => ({ ok, size: p.length, re: new RegExp('^' + p.replace(/\$$/, '').split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (p.endsWith('$') ? '$' : '')) })) };
  })());
  return robots.get(origin);
}
export async function allowed(url) {
  const u = new URL(url), { list } = await rules(u.origin), path = u.pathname + u.search;
  const hit = list.filter((r) => r.re.test(path)).sort((a, b) => b.size - a.size || b.ok - a.ok)[0];
  return !hit || hit.ok;
}
