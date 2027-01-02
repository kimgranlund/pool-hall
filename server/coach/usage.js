// What the coach has spent: per UTC day, per month and per visitor and day, in millionths of a dollar, in one Durable Object. A call's worst cost is
// taken before it is made and put right after it, so calls sent together cannot pass a limit, and a call whose end is never seen stays counted in full.

/** @typedef {{ get(k: string): Promise<any>, put(all: Record<string, number>): Promise<any>, delete(ks: string[]): Promise<any>, list(): Promise<Map<string, any>>, getAlarm(): Promise<number | null>, setAlarm(at: number): Promise<any> }} Storage */
/** day: 2027-01-02. @typedef {{ day: string, visitor: string }} Who */
/** @typedef {{ visitor: number, day: number, month: number }} Limits */
/** @typedef {'visitor' | 'day' | 'month'} Whose */

const keysOf = (/** @type {Who} */ { day, visitor }) => ({ visitor: `v:${day}:${visitor}`, day: `d:${day}`, month: `m:${day.slice(0, 7)}` });

/** Counts a call for the visitor, the day and the month, all or none. Returns null, or whose limit it would pass. @param {Storage} storage @param {Who & { cost: number, limits: Limits }} ask @returns {Promise<Whose | null>} */
export async function take(storage, { cost, limits, ...who }) {
  const keys = keysOf(who), now = { visitor: await storage.get(keys.visitor) ?? 0, day: await storage.get(keys.day) ?? 0, month: await storage.get(keys.month) ?? 0 };
  for (const k of /** @type {Whose[]} */ (['month', 'day', 'visitor'])) if (!(now[k] + cost <= limits[k])) return k;
  await storage.put({ [keys.visitor]: now.visitor + cost, [keys.day]: now.day + cost, [keys.month]: now.month + cost });
  return null;
}

/** Puts a counted call right once its cost is known. by: what to add, below zero as a rule. It goes to the day the call was counted on. @param {Storage} storage @param {Who & { by: number }} ask */
export async function settle(storage, { by, ...who }) {
  /** @type {Record<string, number>} */ const next = {};
  for (const k of Object.values(keysOf(who))) { const v = await storage.get(k); if (v !== undefined) next[k] = Math.max(0, v + by); }
  if (Object.keys(next).length) await storage.put(next);
}

/** Forgets the days and months that are over. True while anything is still held, this month's count included. @param {Storage} storage @param {string} today */
export async function tidy(storage, today) {
  const keys = [...(await storage.list()).keys()], old = keys.filter(k => k.startsWith('m:') ? k.slice(2) < today.slice(0, 7) : k.split(':')[1] < today);
  for (let i = 0; i < old.length; i += 128) await storage.delete(old.slice(i, i + 128));
  return old.length < keys.length;
}

const DAY = 86400000, dayOf = (/** @type {number} */ t) => new Date(t).toISOString().slice(0, 10);
/** One for the whole server, one request at a time. */
export class Usage {
  /** @param {{ storage: Storage, blockConcurrencyWhile<T>(f: () => Promise<T>): Promise<T> }} state */
  constructor(state) { this.state = state; }
  /** @param {Request} request */
  async fetch(request) {
    const ask = await request.json(), { storage } = this.state;
    return this.state.blockConcurrencyWhile(async () => {
      if ('by' in ask) { await settle(storage, ask); return Response.json({ over: null }); }
      const over = await take(storage, ask);
      if (await storage.getAlarm() === null) await storage.setAlarm(Date.now() + DAY);
      return Response.json({ over });
    });
  }
  async alarm() { if (await tidy(this.state.storage, dayOf(Date.now()))) await this.state.storage.setAlarm(Date.now() + DAY); }
}
