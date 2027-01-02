// Claude on the public site, where there is no claude.ai to ask through: the coach's server (server/coach/) holds the key. It is offered with the shape of
// claude.ai's `window.claude`, so the coach, the plays chat and the photo reader ask the same way in both places. The page carries out Claude's tools.

/** @typedef {import('./agent.js').Tool} Tool */
/** @typedef {{ signal: AbortSignal, onText?: (t: { text: string }) => void, tools?: Tool[], images?: Blob[], brief?: import('./claudewords.js').Brief, known?: string, look?: import('./photoread.js').Look }} Opts */
/** @typedef {((ask: string | import('./agent.js').Turn[], opts: Opts) => Promise<{ text: string, truncated: boolean, modelApplied: string }>) & { limits(): Promise<object>, server: true }} ServerSample */

/** Rounds of tools for one question; the server takes no more. */
const ROUNDS = 5;
const failed = (/** @type {string} */ code) => Object.assign(new Error(`coach server: ${code}`), { code });
/** What the server says, in the codes the screens have words for. @type {Readonly<Record<string, string>>} */
const CODES = { limit_visitor: 'limit_visitor', limit_day: 'limit_day', limit_month: 'limit_month', busy: 'busy', size: 'prompt_too_large' };

/** The server's address, as the page's `coach-server` line gives it, or '' where this page may not use it: a copy of the game on another address is refused anyway. @param {string} given @param {string} host */
export function coachAddress(given, host) {
  try { const u = new URL(given); return u.protocol === 'https:' && host.includes('.') && u.hostname.endsWith(`.${host}`) ? u.href : ''; } catch { return ''; }
}

/** @param {Blob} b @returns {Promise<string>} */
async function base64(b) {
  const bytes = new Uint8Array(await b.arrayBuffer()); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** One answer from its event stream: the blocks as they must be sent back, and why it ended. @param {ReadableStream<Uint8Array>} body @param {(text: string) => void} onText what has been written so far */
async function answerOf(body, onText) {
  /** @type {any[]} */ const blocks = [];
  /** @type {string[]} */ const inputs = [];
  let stop = '', over = false, rest = '', text = '';
  const take = (/** @type {any} */ e) => {
    const b = blocks[e.index], d = e.delta;
    if (e.type === 'error') throw failed(e.error?.type === 'overloaded_error' ? 'busy' : 'other');
    if (e.type === 'content_block_start') {
      const { type, id, name, data } = e.content_block; inputs[e.index] = '';
      blocks[e.index] = type === 'text' ? { type, text: '' } : type === 'tool_use' ? { type, id, name, input: {} } : type === 'thinking' ? { type, thinking: '', signature: '' } : { type, data };
    } else if (e.type === 'content_block_delta') {
      if (d.type === 'text_delta') { b.text += d.text; text += d.text; onText(text); }
      else if (d.type === 'thinking_delta') b.thinking += d.thinking;
      else if (d.type === 'signature_delta') b.signature += d.signature;
      else if (d.type === 'input_json_delta') inputs[e.index] += d.partial_json;
    } else if (e.type === 'content_block_stop') { if (b.type === 'tool_use' && inputs[e.index]) try { b.input = JSON.parse(inputs[e.index]); } catch { if (stop !== 'max_tokens') b.input = {}; } }
    else if (e.type === 'message_delta') stop = d.stop_reason ?? stop;
    else if (e.type === 'message_stop') over = true;
  };
  const reader = body.getReader(), dec = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read(); rest += done ? dec.decode() : dec.decode(value, { stream: true });
    const lines = rest.split('\n'); rest = lines.pop() ?? '';
    for (const l of lines) if (l.startsWith('data:')) take(JSON.parse(l.slice(5)));
    if (done) break;
  }
  if (!over) throw failed('other');   // cut off on the way
  return { blocks: blocks.filter(b => b && (b.type !== 'text' || b.text.trim())), stop, text };
}

/** A tool's result in words for Claude. @param {Tool | undefined} tool @param {any} call @param {AbortSignal} signal */
async function resultOf(tool, call, signal) {
  const base = { type: 'tool_result', tool_use_id: call.id };
  try { const r = await tool?.execute(call.input, { signal }); signal.throwIfAborted(); return tool ? { ...base, content: typeof r === 'string' ? r : JSON.stringify(r ?? null) } : { ...base, content: 'There is no such tool now.', is_error: true }; }
  catch (e) { signal.throwIfAborted(); return { ...base, content: e instanceof Error && e.message ? e.message : 'That did not work.', is_error: true }; }
}

/**
 * The stand-in for `window.claude`. Nothing is offered until the server says it is ready, so a page without one, or one whose server is off, shows no coach.
 * @param {string} address @param {typeof fetch} [get] @returns {{ use: (name: string) => Promise<any> } | undefined}
 */
export function coachServer(address, get = (...a) => fetch(...a)) {
  if (!address) return undefined;
  /** @param {object} body @param {AbortSignal} signal @param {(text: string) => void} [onText] */
  async function post(body, signal, onText = () => {}) {
    const res = await get(address, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
    if (!res.ok || !res.body) { const said = await res.json().catch(() => null); throw failed(CODES[said?.error?.type] ?? 'other'); }
    const a = await answerOf(res.body, onText); if (a.stop === 'refusal') throw failed('refused'); return a;
  }
  /** @type {ServerSample} */
  const sample = Object.assign(async (/** @type {string | import('./agent.js').Turn[]} */ ask, /** @type {Opts} */ { signal, onText = () => {}, tools = [], images = [], brief, known, look }) => {
    const sent = await Promise.all(images.map(base64)), whole = (/** @type {string} */ text, /** @type {string} */ stop) => ({ text, truncated: stop === 'max_tokens', modelApplied: 'server' });
    if (look) { const a = await post({ kind: 'photo', look, images: sent }, signal); return whole(a.text, a.stop); }
    const turns = typeof ask === 'string' ? [] : ask.slice(1);   // the first turn holds the instructions, which the server writes itself
    if (known !== undefined) { const a = await post({ kind: 'plays', messages: [{ role: 'user', content: known }, ...turns] }, signal); return whole(a.text, a.stop); }
    /** @type {{ role: string, content: unknown }[]} */ const messages = [...turns]; let before = '';
    for (let round = 0; ; round++) {
      const a = await post({ kind: 'coach', brief, messages, ...(sent.length ? { images: sent } : {}) }, signal, t => onText({ text: before + t }));
      const calls = a.blocks.filter(b => b.type === 'tool_use'), text = before + a.text;
      if (a.stop !== 'tool_use' || !calls.length || round === ROUNDS) return whole(text.trim(), a.stop);
      const content = []; for (const c of calls) content.push(await resultOf(tools.find(t => t.name === c.name), c, signal));
      messages.push({ role: 'assistant', content: a.blocks }, { role: 'user', content }); before = text.trim() ? `${text.trim()}\n\n` : '';
    }
  }, { server: /** @type {const} */ (true), limits: async () => ({ images: { maxCount: (await ready)?.pictures ?? 0 }, tools: {} }) });
  const ready = get(address).then(async r => { const s = r.ok ? await r.json() : null; return s?.ready === true ? /** @type {{ pictures: number }} */ (s) : null; }).catch(() => null);
  return { use: async name => name === 'sample' && await ready ? sample : null };
}
