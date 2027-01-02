# server/coach: the coach's server for the public page

The why, the costs and the steps to set it up are in `CONTEXT.md` beside this file.

- `worker.js`: the Worker: who is answered, the limits, the call to Anthropic and the answer passed on as it comes.
- `ask.js`: what a page may ask, checked field by field, and the request made of it.
- `usage.js`: what has been spent by day, month and visitor, in one Durable Object.
- `config.js`: the models, lengths, sizes and prices.
- `entry.js`: what Cloudflare loads: the Worker and its Durable Object, nothing else.
- `package.json`: Wrangler alone, for the deploy.
- `package-lock.json`: every package Wrangler brings, locked.
- `wrangler.toml`: the name, the address, the allowed page and the three limits.
