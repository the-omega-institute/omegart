// node pages/art/acceptance.mjs <gallery-url> [screenshot-directory]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-chromium';

const [, , url, shots] = process.argv;
assert(/^https?:\/\//.test(url), 'Expected a gallery URL');

function observeFrames() {
  const raf = window.requestAnimationFrame.bind(window);
  const probe = window.artProbe = { times: [], frame: '', ready: 0 };
  const sample = new OffscreenCanvas(96, 96).getContext('2d', { willReadFrequently: true });
  window.requestAnimationFrame = callback => raf(time => {
    callback.call(window, time);
    if (probe.times.at(-1) !== time) probe.times.push(time);
    const { work, renderer } = document.documentElement.dataset;
    if (probe.record) probe.pixels = document.querySelector('#stage').toDataURL();
    const key = renderer + '/' + work;
    if (!work || !renderer || key === probe.frame) return;
    // Read WebGL before compositing discards the drawing buffer.
    const canvas = document.querySelector('#stage');
    if (!canvas?.width || !canvas.height) return;
    sample.clearRect(0, 0, 96, 96);
    sample.drawImage(canvas, 0, 0, 96, 96);
    const { data } = sample.getImageData(0, 0, 96, 96);
    let low = 255, high = 0;
    for (let i = 0; i < data.length; i += 4) {
      const value = Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3] / 255;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    if (high - low > 16) {
      probe.frame = key;
      probe.ready = performance.now();
    }
  });
}

async function frame(page, renderer, id, deepLink = true) {
  await page.locator(`html[data-renderer="${renderer}"][data-work="${id}"] canvas#stage`).waitFor();
  try {
    await page.waitForFunction(key => window.artProbe.frame === key, renderer + '/' + id);
  } catch (e) {
    throw Error(`No nonblank ${renderer} frame for ${id}: ${e.message}`);
  }
  if (deepLink) assert.equal(new URL(page.url()).hash, '#' + id);
}

async function readLabel(page, id) {
  await page.locator('#info').click();
  const label = page.locator('dialog#label[open]');
  const text = async selector => {
    const field = label.locator(selector);
    await field.waitFor();
    const value = (await field.innerText()).trim();
    assert(value, `${id}: empty ${selector}`);
    return value;
  };
  const structure = await text('#structure');
  await text('#description');
  await page.keyboard.press('Escape');
  await label.waitFor({ state: 'hidden' });
  return structure;
}

async function tour(page, name, renderer) {
  const click = selector => page.locator(selector).click();
  const ids = ['hopf', 'arc-cell', 'discover-1', 'klein', 'golden-breath', 'discover-2',
    'direction', 'research', 'discover-3', 'books', 'studio', 'discover-4',
    'verification', 'outreach', 'discover-5', 'publication', 'review', 'discover-6',
    'form-mobius', 'form-plane', 'discover-7', 'form-klein', 'form-hopf', 'discover-8'];
  assert.equal(await page.title(), '相生 · Omegart');
  await click('#index');
  const links = page.locator('#collection[open] #list a');
  assert.deepEqual(await links.evaluateAll(items => items.map(a => a.hash.slice(1))), ids);
  await click('#forward');
  assert.equal(await links.first().getAttribute('href'), '#discover-9');
  await click('#back');
  await click('#list a[href="#form-hopf"]');
  await frame(page, renderer, 'form-hopf');
  await click('#prev');
  await frame(page, renderer, 'form-klein');
  await click('#next');
  await frame(page, renderer, 'form-hopf');
  await page.reload({ waitUntil: 'networkidle' });
  await frame(page, renderer, 'form-hopf');
  await readLabel(page, 'form-hopf');

  const language = page.locator('html');
  const original = await language.getAttribute('lang');
  const title = await page.locator('#title').innerText();
  assert.match(original, /^zh/i);
  await click('#lang');
  assert.equal(await language.getAttribute('lang'), 'en');
  assert.equal(await page.title(), 'Nested Tides · Omegart');
  assert.notEqual(await page.locator('#title').innerText(), title);
  await click('#lang');
  assert.equal(await language.getAttribute('lang'), original);
  assert.equal(await page.locator('#title').innerText(), title);
  if (name !== 'desktop') return ids;
  await page.keyboard.press('ArrowLeft');
  await frame(page, renderer, 'form-klein');
  await page.keyboard.press('ArrowRight');
  await frame(page, renderer, 'form-hopf');
  for (const id of ids) {
    await click('#index');
    await click('#list a[href="#' + id + '"]');
    await frame(page, renderer, id);
    await readLabel(page, id);
  }
  console.log('Verified', ids.length, 'interleaved works and labels');
  return ids;
}

// Run inside the page. Reset schedules a real, paused render. Read only the
// artwork, before Chromium discards the WebGL buffer at the end of the frame.
async function sampleLighting(canvas, checkThreads) {
  const { Scene } = await import('./three/three.module.min.js');
  const { width, height } = canvas;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = getComputedStyle(document.documentElement).backgroundColor;
  const levels = new Map();
  const lines = new Map();
  const before = Scene.prototype.onBeforeRender;
  let dark, count;
  Scene.prototype.onBeforeRender = function (...args) {
    before.apply(this, args);
    count = 0;
    this.traverse(part => {
      if (part.isLight) {
        if (!levels.has(part)) levels.set(part, part.intensity);
        part.intensity = dark ? 0 : levels.get(part);
        count++;
      }
      if (checkThreads && part.isLineSegments && part.geometry.userData.paths && !lines.has(part))
        lines.set(part, part.visible);
    });
  };
  async function capture(off) {
    dark = off;
    count = 0;
    document.querySelector('#reset').click();
    await new Promise(requestAnimationFrame);
    if (count !== 2 || levels.size !== 2 || ![...levels.values()].every(v => v > 0))
      throw Error('Expected a render with two active gallery lights');
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(canvas, 0, 0);
    return ctx.getImageData(0, 0, width, height).data;
  }
  function compare(lit, off, restored, background) {
    let changed = 0, drift = 0, visible = 0, gone = 0;
    const foreground = (pixels, i) => Math.abs(pixels[i] - background[0]) > 16 ||
      Math.abs(pixels[i + 1] - background[1]) > 16 || Math.abs(pixels[i + 2] - background[2]) > 16;
    for (let i = 0; i < lit.length; i += 4) {
      // Use the same contrast floor as the nonblank frame check.
      if (Math.abs(lit[i] - off[i]) > 16 || Math.abs(lit[i + 1] - off[i + 1]) > 16 ||
          Math.abs(lit[i + 2] - off[i + 2]) > 16) changed++;
      if (lit[i] !== restored[i] || lit[i + 1] !== restored[i + 1] || lit[i + 2] !== restored[i + 2]) drift++;
      if (background && foreground(lit, i)) {
        visible++;
        if (!foreground(off, i)) gone++;
      }
    }
    return { changed, drift, visible, gone };
  }
  try {
    const lit = await capture(false);
    const off = await capture(true);
    const restored = await capture(false);
    const lighting = compare(lit, off, restored);
    if (checkThreads) {
      // Keep both lights on. Hiding only the auxiliary circles also changes
      // pixels, so measure how much of the visible sculpture disappears.
      ctx.fillRect(0, 0, 1, 1);
      const background = ctx.getImageData(0, 0, 1, 1).data;
      for (const part of lines.keys()) part.visible = false;
      let hidden;
      try {
        hidden = await capture(false);
      } finally {
        for (const [part, visible] of lines) part.visible = visible;
      }
      lighting.threads = compare(restored, hidden, await capture(false), background);
    }
    return lighting;
  } finally {
    for (const [light, intensity] of levels) light.intensity = intensity;
    Scene.prototype.onBeforeRender = before;
  }
}

async function lighting(page, ids) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await checkIdle(page, false);
  const failures = [];
  const permanent = ids.filter(id => !id.startsWith('discover-'));
  assert.equal(permanent.length, 16);
  for (const id of [...permanent, 'discover-1', 'discover-2', 'discover-3', 'discover-4']) {
    await page.goto(new URL('#' + id, page.url()).href);
    await frame(page, 'webgl', id);
    const { changed, drift, threads } = await page.locator('#stage').evaluate(sampleLighting, id === 'hopf');
    console.log('Lighting', id, `changed=${changed}px restoreDiff=${drift}px`);
    if (!changed || drift) failures.push(id);
    if (id === 'hopf') {
      console.log('Threads', id, `gone=${threads.gone}/${threads.visible}px restoreDiff=${threads.drift}px`);
      if (threads.gone <= threads.visible / 2 || threads.drift) failures.push('hopf threads');
    }
  }
  return failures;
}

async function discoveries(page, renderer, name) {
  const click = selector => page.locator(selector).click();
  await click('#index');
  await page.locator('#position').fill('3');
  await click('#locate');
  await frame(page, renderer, 'discover-1');
  const first = await readLabel(page, 'discover-1');
  await click('#save');
  await page.locator('#save[aria-pressed=true]').waitFor();
  await click('#next');
  await frame(page, renderer, 'klein');
  assert.equal(await page.locator('#count').innerText(), 'Nº 004');
  await click('#prev');
  await frame(page, renderer, 'discover-1');
  await click('#near');
  await click('#strip a[href="#arc-cell"]');
  await frame(page, renderer, 'arc-cell');
  if (name !== 'phone') await page.reload({ waitUntil: 'networkidle' });
  await click('#more');
  await click('#favorites');
  await click('#list a[href="#discover-1"]');
  await frame(page, renderer, 'discover-1');
  assert.equal(await readLabel(page, 'discover-1'), first);
  await click('#more');
  await click('#discover');
  await page.waitForFunction(() => document.documentElement.dataset.work !== 'discover-1');
  const random = new URL(page.url()).hash;
  await page.reload({ waitUntil: 'networkidle' });
  await frame(page, renderer, random.slice(1));
  if (name === 'phone') {
    // Storage is blocked. The bookmark survived navigation but must not survive reload.
    await click('#more');
    await click('#favorites');
    await page.locator('#collection[open] #list').waitFor();
    assert.equal(await page.locator('#list a').count(), 0);
    await page.keyboard.press('Escape');
  }
  for (const n of [2, 3, 4]) {
    await page.goto(new URL('#discover-' + n, page.url()).href);
    await frame(page, renderer, 'discover-' + n);
    assert.notEqual(await readLabel(page, 'discover-' + n), first);
  }
}

async function loseContext(page) {
  await page.locator('#stage').evaluate(canvas => {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    gl.getExtension('WEBGL_lose_context').loseContext();
  });
  await frame(page, 'canvas', 'discover-4');
  for (const id of ['verification', 'outreach', 'discover-5']) {
    await page.locator('#next').click();
    await frame(page, 'canvas', id);
  }
  await page.goto(new URL('#discover-999999', page.url()).href);
  await frame(page, 'canvas', 'discover-999999');
  await page.locator('#next').click();
  await frame(page, 'canvas', 'hopf');
  await page.locator('#prev').click();
  await frame(page, 'canvas', 'discover-999999');
}

async function exhibition(page, name) {
  const click = selector => page.locator(selector).click();
  const settle = () => page.evaluate(() => Promise.all(
    ['.room', '#scene'].flatMap(s => document.querySelector(s).getAnimations().map(a => a.finished))));
  const water = page.locator('#water');
  const stage = page.locator('#stage');
  const top = await water.boundingBox();
  assert(top.y < 1);
  // Compare just the rendered layer. Focus outlines and the room itself
  // are composited separately and need not rasterize the same after a turn.
  const pixels = () => page.evaluate(() => window.artProbe.pixels);
  await page.evaluate(() => {
    window.artProbe.record = true;
    document.querySelector('#reset').click();
  });
  await page.waitForFunction(() => window.artProbe.pixels);
  const origin = await pixels();
  await click('#gravity');
  if (name === 'phone') assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await settle();
  const bottom = await water.boundingBox();
  assert(bottom.y > page.viewportSize().height * 0.7);
  assert((await pixels()) === origin, 'Flip changed the artwork');
  await page.keyboard.press('g');
  await settle();
  assert.deepEqual(await water.boundingBox(), top);
  assert((await pixels()) === origin, 'Two flips changed the opening view');
  if (name === 'desktop') await click('#stage');
  else await stage.tap();
  await settle();
  await page.locator('#threads[aria-pressed=true]').waitFor();
  await page.waitForFunction(before => window.artProbe.pixels !== before, origin);
  await click('#threads');
  await settle();
  await page.waitForFunction(before => window.artProbe.pixels === before, origin);
  await page.evaluate(() => { window.artProbe.record = false; });
  await click('#more');
  await click('#quiet');
  assert(!await page.locator('#index').isVisible());
  await page.keyboard.press('Escape');
  assert(await page.locator('#index').isVisible());
  await click('#next');
  await page.locator('html[data-work="arc-cell"]').waitFor();
  assert(!await page.locator('#threads').isVisible());
  await click('#prev');
  await page.locator('html[data-work="hopf"]').waitFor();
  await settle();
}

async function orbit(page, touch) {
  const stage = page.locator('#stage');
  const snapshot = () => stage.screenshot();
  await page.locator('#more').click();
  await page.locator('#reset').click();
  await page.keyboard.press('Escape');
  const start = await snapshot();
  const { x, y, width, height } = await stage.boundingBox();
  if (touch) {
    const session = await page.context().newCDPSession(page);
    const drag = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    await drag('touchStart', [{ x: x + width / 2, y: y + height / 2 }]);
    await drag('touchMove', [{ x: x + width * 0.7, y: y + height * 0.6 }]);
    await drag('touchEnd', []);
    await session.detach();
  } else {
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.7, y + height * 0.6, { steps: 5 });
    await page.mouse.up();
  }
  const rotated = await snapshot();
  assert(!start.equals(rotated), 'Drag did not rotate the paused sculpture');
  assert.equal(await page.locator('#threads').getAttribute('aria-pressed'), 'false');
  await page.locator('#more').click();
  await page.locator('#in').click();
  await page.keyboard.press('Escape');
  assert(!rotated.equals(await snapshot()), 'Zoom had no effect');
  await page.locator('#more').click();
  await page.locator('#reset').click();
  await page.keyboard.press('Escape');
  assert(start.equals(await snapshot()), 'Reset did not restore the opening view');
}

async function checkIdle(page, resume = true) {
  await page.locator('#pause[aria-pressed=true]').waitFor();
  // Let the final requested paint finish, then measure a fixed idle window.
  await page.waitForTimeout(200);
  const stopped = await page.evaluate(() => window.artProbe.times.length);
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.artProbe.times.length), stopped, 'Animation continued during pause');
  if (!resume) return;
  await page.locator('#pause').click();
  await page.waitForFunction(n => window.artProbe.times.length > n + 1, stopped);
}

async function visit(page, name, renderer) {
  page.setDefaultTimeout(10000);
  await page.addInitScript(observeFrames);
  const reduced = name === 'phone';
  if (reduced) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      for (const key of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, key, {
          get() { throw new DOMException('Storage blocked', 'SecurityError'); },
        });
      }
    });
  }
  await page.goto(reduced ? new URL('#discover-1bad', url).href : url, { waitUntil: 'networkidle' });
  await frame(page, renderer, 'hopf', reduced);
  const ready = await page.evaluate(() => window.artProbe.ready);
  assert(ready < 5000, `First nonblank Hopf frame took ${ready} ms`);
  const device = await page.locator('#stage').evaluate((canvas, mode) => {
    if (document.documentElement.scrollWidth > innerWidth) throw Error('Horizontal overflow');
    if (mode === 'canvas') {
      const test = document.createElement('canvas');
      if (test.getContext('webgl') || test.getContext('webgl2') || !canvas.getContext('2d'))
        throw Error('Expected Canvas 2D with WebGL unavailable');
      return 'Canvas 2D';
    }
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  }, renderer);
  await page.screenshot({ path: shots && join(shots, name + '.png') });
  if (reduced) await checkIdle(page);
  await page.evaluate(() => { window.artProbe.times = []; });
  await page.waitForFunction(() => window.artProbe.times.length >= 31);
  const times = await page.evaluate(() => window.artProbe.times.slice(0, 31));
  const ms = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
  console.log(name, device, `ready=${ready.toFixed(1)}ms median=${((ms[14] + ms[15]) / 2).toFixed(1)}ms p95=${ms[28].toFixed(1)}ms`);

  await page.locator('#pause').click();
  await exhibition(page, name);
  await orbit(page, name !== 'desktop');
  await checkIdle(page);
  const ids = await tour(page, name, renderer);
  await discoveries(page, renderer, name);
  const failures = renderer === 'webgl' ? await lighting(page, ids) : [];
  if (name === 'desktop') await loseContext(page);
  assert.equal(failures.length, 0, `Lighting, thread visibility or restoration failed for ${failures.join(', ')}`);
}

for (const [name, width, height, mode] of [
  ['desktop', 1280, 800, 'webgl'], ['phone', 390, 844, 'webgl'], ['fallback', 390, 844, 'canvas'],
]) {
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH,
    args: mode === 'canvas' ? ['--disable-gpu', '--disable-webgl'] : ['--enable-unsafe-swiftshader'],
  });
  const errors = [];
  try {
    console.log(name, process.platform, 'Chromium', browser.version(), width, height);
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390 });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', r => errors.push(`${r.url()} ${r.failure().errorText}`));
    page.on('response', r => { if (r.status() >= 400) errors.push(`${r.url()} ${r.status()}`); });
    await visit(page, name, mode);
    assert.deepEqual(errors, []);
    console.log('PASS', name);
  } catch (e) {
    console.error('FAIL', name, e.message, errors);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
