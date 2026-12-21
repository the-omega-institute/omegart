/* Render the web jackets at the published cover URLs, including social previews. */
import { createHash } from 'node:crypto';
import { readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-chromium';

const [out, stylesheet] = process.argv.slice(2);
const manifest = JSON.parse(await readFile(join(out, 'manifest.json'), 'utf8'));
const covers = manifest.books.flatMap(book => book.editions.map(edition => ({
  path: join(out, book.slug, `cover-${edition.lang}.png`),
  lang: edition.bcp47,
  title: book.title[edition.lang],
  code: book.code,
  version: book.version,
  // A book retains its jacket design when the catalogue changes order.
  folded: (createHash('sha256').update(book.code).digest()[0] & 1) === 0,
})));
if (!covers.length) process.exit(0);

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 1024 }, deviceScaleFactor: 1 });
  // A local file origin lets the browser load the theme's own relative imports and fonts.
  await page.goto(pathToFileURL(join(out, stylesheet)).href);
  await page.setContent(`<!doctype html><meta charset="utf-8">
    <article class="chrono-jacket"><header><i aria-hidden="true"></i><span></span></header>
    <h1></h1><div class="jacket-art"></div><footer><span></span><span></span></footer></article>`);
  await page.addStyleTag({ url: pathToFileURL(join(out, stylesheet)).href });
  await page.addStyleTag({ path: fileURLToPath(new URL('./jacket.css', import.meta.url)) });
  for (const cover of covers) {
    await page.evaluate(async ({ lang, title, code, version, folded }) => {
      document.documentElement.lang = lang;
      const jacket = document.querySelector('.chrono-jacket');
      jacket.classList.toggle('folded', folded);
      jacket.querySelector('header span').textContent = code;
      const heading = jacket.querySelector('h1');
      heading.textContent = title;
      heading.style.fontSize = '';
      jacket.querySelector('footer span').textContent = lang;
      jacket.querySelector('footer span:last-child').textContent = 'v' + version;
      await document.fonts.ready;
      // Fit translated titles within the upper field before taking the cover image.
      let size = parseFloat(getComputedStyle(heading).fontSize);
      while (heading.scrollHeight > heading.clientHeight && size > 16) {
        heading.style.fontSize = --size + 'px';
      }
    }, cover);
    const temp = cover.path + '.tmp';
    try {
      await page.screenshot({ path: temp, type: 'png' });
      await rename(temp, cover.path);
    } finally {
      await rm(temp, { force: true });
    }
  }
} finally {
  await browser.close();
}
