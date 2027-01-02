// What the coach's server allows. Each number here is part of the worst day's cost (server/coach/CONTEXT.md), so change the two together.

/** Dollars for a million tokens, which is millionths of a dollar for one. Anthropic's price page, read 2027-01-02. write: put in the cache; read: taken from it.
 * @typedef {{ write: number, read: number, input: number, output: number }} Price */
/** @type {Readonly<Record<string, Price>>} */
export const PRICES = {
  'claude-sonnet-5-6': { input: 2, write: 2.5, read: 0.1, output: 10 },
  'claude-opus-5-6': { input: 4, write: 5, read: 0.2, output: 20 },
};

/** model, effort and maxTokens: what is asked for, thinking included in the length; images: the most one request may carry; turns: of the talk, the question among them; rounds: of tools after it.
 * @typedef {{ model: string, effort: 'low' | 'medium' | 'high', maxTokens: number, images: number, turns: number, rounds: number }} Kind */
/** The three things a page may ask for. The coach is on the model Kim picked (2026-12-31); photos and plays on the stronger one, as in claude.ai (src/app/CONTEXT.md). */
export const KINDS = /** @type {const} */ ({
  coach: { model: 'claude-sonnet-5-6', effort: 'medium', maxTokens: 6000, images: 4, turns: 17, rounds: 5 },
  plays: { model: 'claude-opus-5-6', effort: 'medium', maxTokens: 6000, images: 0, turns: 20, rounds: 0 },
  photo: { model: 'claude-opus-5-6', effort: 'medium', maxTokens: 10000, images: 2, turns: 0, rounds: 0 },
});

/** The whole request, its words without pictures, and one picture, in bytes. A picture of 1.15 megapixels, the most the page sends, is well under its limit. */
export const MOST = { body: 6*1024*1024, words: 64*1024, picture: 2*1024*1024 };
/** The most tokens one picture costs, whatever its size (Anthropic's vision page, read 2027-01-02). */
export const PICTURE_TOKENS = 4784;
/** Tokens the API adds by itself, for tools among others: above what it says it adds. */
export const ADDED_TOKENS = 1000;
/** What a call costs its visitor when Anthropic says it was malformed, in millionths of a dollar. Anthropic bills nothing for one, but it uses up the key's calls a minute: free, a script could
 * keep every other visitor out for ever. The page itself makes none. */
export const MALFORMED = 20000;
