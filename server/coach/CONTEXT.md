# server/coach: why it is so, and how to run it

**Status (2027-01-02): live at `coach.pool-hall.xyz`,** and the `coach-server` line in `index.html` names it, so the public page shows the coach.

## Decisions

- Inside claude.ai the game asks on the player's own account. The public page has no account to ask on, so this Worker holds a key (Kim, 2027-01-02). `src/app/coachserver.js` is the page's side.
- The page names a kind (`coach`, `plays`, `photo`) and fills in blanks. Models, lengths, instructions and tools are the server's, from the same `src/app/claudewords.js` the page uses. Change that file and both change, so **deploy the server before the page** when it accepts more. Nothing does that by itself: the page publishes from `main` on its own and the server only by hand. A change to what the page sends, or to that file, needs the workflow run right after it merges, or the public coach fails or answers by the old words until then.
- Limits are in dollars, not questions: one question can take six calls, and a photo costs several times what an answer does. A call is counted at its worst before it is made and put right when it ends. A call whose end is not seen (the player pressed Stop, the line dropped) stays counted in full, since Anthropic may have billed it. So a script that hangs up on every question can use up the day's limit and close the coach until midnight UTC without much being billed: it costs availability, never money beyond the limit. A call Anthropic calls malformed costs its visitor two cents (`MALFORMED`), so those run out too.
- An empty or malformed limit, a missing key or a count that does not answer refuses every question. Never give a limit a default.
- No other model takes over when one refuses: it would be billed again at its own price.
- Nothing a visitor writes or shows is stored or logged: only a status. The counts hold a keyed hash of the address, gone within two days. Anthropic handles what it is sent under its own terms, and the page says it goes there.
- This folder and its test merge only with Kim's approval (`docs/merging.md`): a limit raised here is money, and the deploy holds the keys.
- The origin check keeps other sites out, not scripts. What holds the cost is these limits and the workspace's own limit at Anthropic.

## Cost

Anthropic's prices read 2027-01-02 are in `config.js`. **The worst day is `DOLLARS_A_DAY` and the worst month `DOLLARS_A_MONTH`,** as far as these prices hold and a token is at least a byte. Cloudflare's own charges are apart.

| One call | Counted at the start, at most |
|---|---|
| Coach (Sonnet 5.6) | $0.27: 64 KB of words, 4 pictures, 6,000 tokens of answer |
| Plays chat (Opus 5.6) | $0.45: 64 KB of words, 6,000 tokens of answer |
| Photo (Opus 5.6) | $0.58 by the same rule; its prompt is under 5 KB, so about $0.28 |

A call is refused when this would pass a limit, so `VISITOR_DOLLARS_A_DAY` under about 0.50 can turn a first photo or a long talk away.

Measured live on 2027-01-02, one of each: a short coach question cost $0.002 and took 2 s; a photo took two calls, $0.05 and 13 s, and every ball was named right (a picture of the game's own table with grain added, not a phone photo).

**A photo is over Cloudflare's free plan.** Its two requests took 39 and 38 ms of CPU where the plan allows 10. Both went through, but Cloudflare may stop such a request, and the photo then fails for the player. The paid plan ($5 a month) allows far more. A faster check of the picture's characters would not fix it: a picture refused before any call took 7 ms to receive and read, and the check added 1 to 6 (live, two of each). The rest is spent sending it on and passing the answer back.

## Setting it up

1. A GitHub environment `cloudflare`, its deployment branch `main` alone and Kim as its required reviewer, with `CLOUDFLARE_ACCOUNT_ID`.
2. Kim: an Anthropic key in a workspace of its own **with a monthly spend limit**, and a Cloudflare account token from the template "Edit Cloudflare Workers", for this account and the zone `pool-hall.xyz`. Each goes in with `gh secret set NAME --env cloudflare`, as `ANTHROPIC_API_KEY` and `CLOUDFLARE_API_TOKEN`.
3. Kim picks the three limits in `wrangler.toml` (2027-01-02: $5 a visitor a day, $20 a day, $100 a month, so five full days use up a month).
4. Run the workflow `Coach server` from `main`. Cloudflare makes `coach.pool-hall.xyz` and its certificate. A first deploy can stop at "This Worker does not exist" (code 10007) though the Worker is there: run the failed job again.
5. Check: a GET with the page's origin says `"ready":true`, another origin gets 403, a made-up field gets 400, and one real question is answered. Look at the Worker's CPU time with a photo: the free plan allows 10 ms a request, and a photo is the heaviest.
6. Put the address in the `coach-server` line of `index.html`.

To turn it off: empty a limit and deploy, or at once remove the custom domain in Cloudflare. The page then shows no coach by itself. If the key may have leaked, delete it at Anthropic.

`npm run check` reads these files through `tests/coachserver.test.js`. `npm run lint` does not cover this folder; `npx oxlint server` does.
