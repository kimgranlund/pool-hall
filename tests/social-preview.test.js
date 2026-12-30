// The link preview: the image index.html names as og:image and twitter:image exists in the repo, is the size the
// page declares, stays under the 1 MB the crawlers take, and is one of the files the Pages workflow copies to the site.
// The image itself is drawn by tools/social-preview.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ p) => readFileSync(new URL(p, root), 'utf8');
const SITE = 'https://kimgranlund.github.io/pool-hall/';

test('og:image and twitter:image name one image on the site, sized as declared, and Pages publishes it', () => {
  const html = read('index.html');
  const meta = (/** @type {string} */ key) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`))?.[1];
  const og = meta('og:image'), tw = meta('twitter:image');
  assert.ok(og, 'index.html: og:image'); assert.equal(tw, og, 'twitter:image is the og:image');
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.ok(og.startsWith(SITE), `og:image is on the site (${SITE})`);
  const file = og.slice(SITE.length);
  assert.match(file, /^[\w.-]+\.png$/, 'a PNG at the site root');
  assert.equal(meta('og:image:type'), 'image/png');

  const png = readFileSync(new URL(file, root));
  assert.ok(png.subarray(1, 4).toString() === 'PNG' && png.subarray(12, 16).toString() === 'IHDR', `${file} is a PNG`);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [Number(meta('og:image:width')), Number(meta('og:image:height'))], 'size matches og:image:width and height');
  assert.ok(statSync(new URL(file, root)).size < 1_000_000, `${file} under 1 MB`);

  const cp = read('.github/workflows/pages.yml').match(/^\s*cp -R (.*) _site\/$/m);
  assert.ok(cp, 'pages.yml: the cp line'); assert.ok(cp[1].split(/\s+/).includes(file), `pages.yml copies ${file}`);
});

test('the claude.ai thumbnail is a JPEG beside the page, named where claude.ai looks, inside its limits', () => {
  // claude.ai reads the link from the first 8 KB of index.html, and takes at most 2048 px a side and 1 MB
  const file = read('index.html').slice(0, 8000).match(/<link rel="artifact-thumbnail" href="([\w.-]+\.jpg)">/)?.[1];
  assert.ok(file, 'index.html: artifact-thumbnail in the first 8 KB');
  const jpg = readFileSync(new URL(file, root));
  assert.equal(jpg.readUInt16BE(0), 0xffd8, `${file} is a JPEG`);
  assert.ok(jpg.length < 1_000_000, `${file} under 1 MB`);
  let i = 2; while (![0xc0, 0xc1, 0xc2].includes(jpg[i + 1])) i += 2 + jpg.readUInt16BE(i + 2);   // to the frame header, which holds the size
  const h = jpg.readUInt16BE(i + 5), w = jpg.readUInt16BE(i + 7);
  assert.ok(Math.max(w, h) <= 2048, `${w} by ${h}: at most 2048 a side`);
  assert.ok(Math.abs(w/h - 1200/630) < .02, `${w} by ${h}: about 1200 by 630`);
});
