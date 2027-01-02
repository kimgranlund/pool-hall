// The coach's server: a Cloudflare Worker that holds the key for the public page, which can hold none (CONTEXT.md).
//   GET  /v1/messages: { ready, pictures }    whether the key and every limit are set; it asks nothing of Claude
//   POST /v1/messages, one of ask.js's kinds: Claude's answer as it comes, in Anthropic's own event stream; the page runs the tools
// The origin check stops other sites in a browser and no script: a script sends any Origin. So the limits bound the spend (usage.js). They are
// counted before the call, and a limit, a key or a store that is missing or wrong refuses the request.

import { bodyFor, faultIn } from './ask.js';
import { ADDED_TOKENS, KINDS, MALFORMED, MOST, PICTURE_TOKENS, PRICES } from './config.js';
export { Usage } from './usage.js';

export const UPSTREAM = 'https://api.anthropic.com/v1/messages';
const PATH = '/v1/messages', enc = new TextEncoder();

/** @typedef {{ ALLOWED_ORIGINS?: string, ANTHROPIC_API_KEY?: string, VISITOR_DOLLARS_A_DAY?: string, DOLLARS_A_DAY?: string, DOLLARS_A_MONTH?: string, USAGE?: { idFromName(n: string): any, get(id: any): { fetch(url: string, init: RequestInit): Promise<Response> } } }} Env */
/** @typedef {{ input_tokens?: number, cache_creation_input_tokens?: number, cache_read_input_tokens?: number, output_tokens?: number }} Used */

/** A call's cost in millionths of a dollar. @param {string} model @param {Used} u */
export const costOf = (model, u) => { const p = PRICES[model]; return Math.ceil((u.input_tokens ?? 0)*p.input + (u.cache_creation_input_tokens ?? 0)*p.write + (u.cache_read_input_tokens ?? 0)*p.read + (u.output_tokens ?? 0)*p.output); };
/** The most a call can cost: a token for each byte of its words, its pictures at their dearest, all of it put in the cache, and the longest answer. @param {keyof typeof KINDS} kind @param {number} words bytes @param {number} pictures */
export const worstOf = (kind, words, pictures) => costOf(KINDS[kind].model, { cache_creation_input_tokens: words + pictures*PICTURE_TOKENS + ADDED_TOKENS, output_tokens: KINDS[kind].maxTokens });

/** The caller's address as Cloudflare gives it; no header the caller writes is read. An IPv6 host can hold a whole /64, so that is what counts. @param {Request} request */
export function addressOf(request) {
  const ip = request.headers.get('cf-connecting-ip'); if (!ip) return 'unknown'; if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map(h => h.replace(/^0+(?=.)/, '')).join(':');
}
/** A visitor's name in the counts: their address keyed with the API key, so the store holds no address and none can be worked back from it. @param {Request} request @param {string} secret */
async function visitorOf(request, secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`visitor:${addressOf(request)}`)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}
/** The body as text, or null once it is over the limit, before the rest is read. @param {Request} request @param {number} most */
async function textOf(request, most) {
  if (!request.body) return '';
  const reader = request.body.getReader(), /** @type {Uint8Array<ArrayBuffer>[]} */ parts = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength; if (size > most) { await reader.cancel(); return null; }
    parts.push(value);
  }
  return new Blob(parts).text();
}
/** A limit from the settings, in millionths of a dollar. Anything but a plain amount is null, which refuses every request. @param {string | undefined} v */
const dollars = v => /^\d{1,5}(?:\.\d{1,2})?$/.test(v ?? '') ? Math.round(Number(v)*1e6) : null;

/** Passes an answer on as it comes, and tells what it used once it has ended as it should. @param {(used: Used) => Promise<void>} ended */
function metered(ended) {
  /** @type {Used} */ const used = {};
  const dec = new TextDecoder(); let rest = '', over = false;
  const line = (/** @type {string} */ s) => {
    if (!/^data:.*"type":\s*"message_(?:start|delta|stop)"/.test(s)) return;   // the words themselves are not read
    try {
      const e = JSON.parse(s.slice(5)); if (e.type === 'message_stop') over = true;
      for (const [k, v] of Object.entries(e.message?.usage ?? e.usage ?? {})) if (typeof v === 'number') used[/** @type {keyof Used} */ (k)] = v;
    } catch { /* not one of ours: the call stays counted in full */ }
  };
  return new TransformStream({
    transform(chunk, out) { out.enqueue(chunk); const lines = (rest + dec.decode(chunk, { stream: true })).split('\n'); rest = lines.pop() ?? ''; lines.forEach(line); },
    async flush() { line(rest); if (over && used.input_tokens !== undefined && used.output_tokens !== undefined) await ended(used); },
  });
}

/** The Worker over a `fetch` that reaches Anthropic and a clock; a test gives its own. @param {{ fetch?: typeof fetch, now?: () => number }} [ports] */
export const worker = ({ fetch: up = (...a) => fetch(...a), now = Date.now } = {}) => ({
  /** @param {Request} request @param {Env} env @returns {Promise<Response>} */
  async fetch(request, env) {
    const say = (/** @type {number} */ status, /** @type {object} */ json, /** @type {Record<string, string>} */ headers = {}) => new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin', ...headers } });
    const origin = request.headers.get('origin'), allowed = String(env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
    if (!origin || !allowed.includes(origin)) return say(403, { error: { type: 'origin', message: 'this page may not use the coach' } });
    const cors = { 'access-control-allow-origin': origin }, no = (/** @type {number} */ status, /** @type {string} */ type, /** @type {string} */ message) => say(status, { error: { type, message } }, cors);
    if (new URL(request.url).pathname !== PATH) return no(404, 'path', `the path is ${PATH}`);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, vary: 'origin', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
    const key = env.ANTHROPIC_API_KEY, store = env.USAGE, visitorMost = dollars(env.VISITOR_DOLLARS_A_DAY), dayMost = dollars(env.DOLLARS_A_DAY), monthMost = dollars(env.DOLLARS_A_MONTH);
    const set = key && store && visitorMost !== null && dayMost !== null && monthMost !== null ? { key, store, limits: { visitor: visitorMost, day: dayMost, month: monthMost } } : null;
    if (request.method === 'GET') return say(200, { ready: !!set, pictures: KINDS.coach.images }, cors);
    if (request.method !== 'POST') return no(405, 'method', 'GET or POST only');
    if (!set) return no(503, 'setup', 'the coach is not set up');

    const raw = await textOf(request, MOST.body); if (raw === null) return no(413, 'size', `the request is over ${MOST.body/1024/1024} MB`);
    /** @type {any} */ let input; try { input = JSON.parse(raw); } catch { return no(400, 'body', 'the body is not JSON'); }
    const fault = faultIn(input); if (fault) return no(400, 'body', fault);
    const asked = /** @type {import('./ask.js').Asked} */ (input), images = 'images' in asked ? asked.images ?? [] : [], body = enc.encode(JSON.stringify(bodyFor(asked)));
    const words = body.byteLength - images.reduce((n, s) => n + s.length, 0); if (words > MOST.words) return no(413, 'size', `the words are over ${MOST.words/1024} KB`);

    const { model } = KINDS[asked.kind], cost = worstOf(asked.kind, words, images.length);
    const count = async (/** @type {object} */ what) => {
      const res = await set.store.get(set.store.idFromName('all')).fetch('https://usage/', { method: 'POST', body: JSON.stringify(what) }), { over } = await res.json();
      if (!res.ok || over === undefined) throw new Error('no count'); return over;
    };
    /** @type {import('./usage.js').Who} */ let who; /** @type {import('./usage.js').Whose | null} */ let over;
    try { who = { day: new Date(now()).toISOString().slice(0, 10), visitor: await visitorOf(request, set.key) }; over = await count({ ...who, cost, limits: set.limits }); }
    catch { return no(503, 'count', 'the coach could not count this request'); }
    if (over) return no(429, `limit_${over}`, 'the coach has reached a limit');
    /** Puts the count right. A failure leaves the call counted in full. */
    const settle = async (/** @type {number} */ real) => { try { await count({ ...who, by: real - cost }); } catch { console.error('a call was not settled'); } };

    // Nothing of a failure is passed on or logged but its status: its text can hold the visitor's words.
    try {
      const res = await up(UPSTREAM, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json', 'x-api-key': set.key, 'anthropic-version': '2023-06-01' }, body });
      if (res.ok && res.body) return new Response(res.body.pipeThrough(metered(used => settle(costOf(model, used)))), { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', vary: 'origin', ...cors } });
      console.error(`upstream ${res.status}`);
      // the workspace's own monthly limit, the last one behind these, or no credit left: no fault of the visitor's
      const spent = (res.status === 400 || res.status === 429) && /reached your specified .*usage limits|enforced_spend_limit_reached|credit balance is too low/.test(await res.text());
      await settle(res.status === 400 && !spent ? MALFORMED : 0);
      if (spent) return no(429, 'limit_month', 'the coach has reached a limit');
      return res.status === 429 || res.status === 529 ? no(429, 'busy', 'Claude is busy') : no(502, 'upstream', 'Claude could not answer');
    } catch { console.error('upstream unreachable'); return no(502, 'upstream', 'Claude could not be reached'); }
  },
});
export default worker();
