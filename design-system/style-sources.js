export const gameFile = 'styles/game.css';

// The game and guide link shared.css directly. The source inspector, tests
// and isolated examples need the same import order with the original text.
export function sharedFiles(text) {
  return [...text.matchAll(/^@import "([^"]+\.css)";$/gm)].map(([, path]) => 'styles/' + path);
}

async function source(path) {
  const response = await fetch(new URL('../' + path, import.meta.url));
  if (!response.ok) throw Error('Cannot load ' + path);
  return response.text();
}

let shared;
export function readShared() {
  return shared ??= source('styles/shared.css').then(async entry => {
    const files = sharedFiles(entry);
    return new Map(await Promise.all(files.map(async file => [file, await source(file)])));
  });
}

let local;
export function readGame() {
  return local ??= source(gameFile);
}

export async function gameCss() {
  return [...(await readShared()).values(), await readGame()].join('\n');
}

// Shadow roots need the reset too. Constructed sheets ignore @import.
const sheets = new WeakMap();
export async function gameStyles(game) {
  if (!sheets.has(game)) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(await gameCss());
    sheets.set(game, sheet);
  }
  return sheets.get(game);
}
