// node pages/art/acceptance.mjs <gallery-url> [screenshot-directory]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-chromium';
import { works } from '../../static/art/catalog.js';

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

const permanent = new Map(works.map(w => [w.id, w.code]));
// Published geometry IDs for suffixes 000001, 000002 and the edges of the walk.
const firstRound = ['discover-435201', 'discover-435202', 'discover-435203', 'discover-435204'];
const secondRound = ['discover-108293', 'discover-108294', 'discover-108295', 'discover-108296'];
const [firstKnot, firstLoom, firstShell, firstSaddle] = firstRound;
const thirdKnot = 'discover-781385';
const lastSaddle = 'discover-762112';

function codeOf(id) {
  if (id.startsWith('discover-')) {
    const i = Number(id.slice(9)) - 1;
    const rank = (134400 + Math.floor(i / 4) * 154337) % 250000;
    return ['TORUSKNOT', 'RULED', 'SHELL', 'ENNEPER'][i % 4] + '-' + String(rank + 1).padStart(6, '0');
  }
  assert(permanent.has(id), id);
  return permanent.get(id);
}

async function frame(page, renderer, id) {
  await page.locator(`html[data-renderer="${renderer}"][data-work="${id}"] canvas#stage`).waitFor();
  try {
    await page.waitForFunction(key => window.artProbe.frame === key, renderer + '/' + id);
  } catch (e) {
    throw Error(`No nonblank ${renderer} frame for ${id}: ${e.message}`);
  }
  assert.equal(new URL(page.url()).hash, '#' + codeOf(id));
  assert.equal(await page.locator('#count').innerText(), 'Nº ' + codeOf(id));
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
  assert.equal(await text('#number'), 'Nº ' + codeOf(id));
  await text('#description');
  await page.keyboard.press('Escape');
  await label.waitFor({ state: 'hidden' });
  return structure;
}

async function tour(page, name, renderer) {
  const click = selector => page.locator(selector).click();
  const ids = ['hopf', 'arc-cell', firstKnot, 'klein', 'golden-breath', firstLoom,
    'pascal-sail', 'fibonacci-bloom', firstShell, 'chebyshev-weave', 'direction', firstSaddle,
    'research', 'books', secondRound[0], 'studio', 'form-hopf', secondRound[1],
    'outreach', 'publication', secondRound[2], 'review', 'form-mobius', secondRound[3],
    'form-plane', 'form-klein', thirdKnot, 'verification'];
  assert.equal(await page.title(), '相生 · Omegart');
  await click('#index');
  const links = page.locator('#collection[open] #list a');
  const numbers = () => links.evaluateAll(items => items.map(a => a.hash.slice(1)));
  assert.deepEqual(await numbers(), ids.slice(0, 24).map(codeOf));
  await click('#forward');
  assert.deepEqual((await numbers()).slice(0, 4), ids.slice(24).map(codeOf));
  await click('#back');
  assert.equal(await links.first().getAttribute('href'), '#HOPF-000001');
  await click('#forward');
  await click('#list a[href="#HOPF-000003"]');
  await frame(page, renderer, 'verification');
  await click('#prev');
  await frame(page, renderer, thirdKnot);
  await click('#next');
  await frame(page, renderer, 'verification');
  await page.reload({ waitUntil: 'networkidle' });
  await frame(page, renderer, 'verification');
  await readLabel(page, 'verification');

  const language = page.locator('html');
  const original = await language.getAttribute('lang');
  const title = await page.locator('#title').innerText();
  assert.match(original, /^zh/i);
  await click('#lang');
  assert.equal(await language.getAttribute('lang'), 'en');
  assert.equal(await page.title(), 'Three Orbits · Omegart');
  assert.notEqual(await page.locator('#title').innerText(), title);
  await click('#lang');
  assert.equal(await language.getAttribute('lang'), original);
  assert.equal(await page.locator('#title').innerText(), title);
  if (name !== 'desktop') return;
  await page.keyboard.press('ArrowLeft');
  await frame(page, renderer, thirdKnot);
  await page.keyboard.press('ArrowRight');
  await frame(page, renderer, 'verification');
  for (const id of ids) {
    await click('#index');
    if (id === 'hopf') await click('#back');
    if (id === 'form-plane') await click('#forward');
    await click('#list a[href="#' + codeOf(id) + '"]');
    await frame(page, renderer, id);
    await readLabel(page, id);
  }
  console.log('Verified', ids.length, 'interleaved works and labels');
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

async function lighting(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await checkIdle(page, false);
  const failures = [];
  for (const id of [...permanent.keys(), 'discover-1', 'discover-2', 'discover-3', 'discover-4', ...firstRound]) {
    await page.goto(new URL('#' + codeOf(id), page.url()).href);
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

async function catalogue(page, renderer, name) {
  const field = page.locator('#position');
  await page.locator('#index').click();
  await field.fill('999999');
  await page.locator('#locate').click();
  assert(await field.evaluate(el => el.validity.customError));
  for (const id of ['pascal-sail', 'fibonacci-bloom', 'chebyshev-weave', 'discover-9', 'discover-999999']) {
    if (id !== 'pascal-sail') await page.locator('#index').click();
    await field.fill(codeOf(id).toLowerCase());
    await page.locator('#locate').click();
    await frame(page, renderer, id);
    if (id.startsWith('discover-')) continue;
    const zh = await readLabel(page, id);
    await page.locator('#lang').click();
    assert.notEqual(await readLabel(page, id), zh);
    await page.locator('#lang').click();
    await page.keyboard.press('0');
    if (shots) {
      await page.locator('#scene').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      await page.screenshot({ path: join(shots, name + '-' + id + '.png') });
    }
  }
  // After SHELL-230064, skip the unpublished Enneper entry in both directions.
  await page.locator('#next').click();
  await frame(page, renderer, 'discover-673089');
  await page.locator('#prev').click();
  await frame(page, renderer, 'discover-999999');
  if (name !== 'desktop') return;
  await page.evaluate(() => localStorage.setItem('omegart', JSON.stringify({
    last: 'TORUSKNOT-193075', ids: ['KLEIN-000001', 'TORUSKNOT-193075'],
  })));
  await page.reload({ waitUntil: 'networkidle' });
  await frame(page, renderer, 'discover-999999');
  await page.locator('#index').click();
  assert.equal(await field.inputValue(), 'TORUSKNOT-193075');
  await page.keyboard.press('Escape');
  await page.locator('#more').click();
  await page.locator('#favorites').click();
  assert.deepEqual(await page.locator('#list a').evaluateAll(items => items.map(a => a.hash)), ['#TORUSKNOT-193075', '#KLEIN-000001']);
  await page.locator('#list a[href="#KLEIN-000001"]').click();
  await frame(page, renderer, 'klein');
}

async function discoveries(page, renderer, name) {
  const click = selector => page.locator(selector).click();
  await click('#index');
  await page.locator('#position').fill('TORUSKNOT-000001');
  await click('#locate');
  await frame(page, renderer, firstKnot);
  const first = await readLabel(page, firstKnot);
  await click('#save');
  await page.locator('#save[aria-pressed=true]').waitFor();
  await click('#next');
  await frame(page, renderer, 'klein');
  await click('#prev');
  await frame(page, renderer, firstKnot);
  await click('#near');
  await click('#strip a[href="#SPHERICAL-000001"]');
  await frame(page, renderer, 'arc-cell');
  if (name !== 'phone') await page.reload({ waitUntil: 'networkidle' });
  await click('#more');
  await click('#favorites');
  await click('#list a[href="#TORUSKNOT-000001"]');
  await frame(page, renderer, firstKnot);
  assert.equal(await readLabel(page, firstKnot), first);
  await click('#more');
  await click('#discover');
  await page.waitForFunction(id => document.documentElement.dataset.work !== id, firstKnot);
  const random = await page.locator('html').getAttribute('data-work');
  await page.reload({ waitUntil: 'networkidle' });
  await frame(page, renderer, random);
  if (name === 'phone') {
    // Storage is blocked. The bookmark survived navigation but must not survive reload.
    await click('#more');
    await click('#favorites');
    await page.locator('#collection[open] #list').waitFor();
    assert.equal(await page.locator('#list a').count(), 0);
    await page.keyboard.press('Escape');
  }
  for (const id of [firstLoom, firstShell, firstSaddle]) {
    await page.goto(new URL('#' + codeOf(id), page.url()).href);
    await frame(page, renderer, id);
    assert.notEqual(await readLabel(page, id), first);
  }
}

async function loseContext(page) {
  await page.locator('#stage').evaluate(canvas => {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    gl.getExtension('WEBGL_lose_context').loseContext();
  });
  await frame(page, 'canvas', firstSaddle);
  for (const id of ['research', 'books', secondRound[0]]) {
    await page.locator('#next').click();
    await frame(page, 'canvas', id);
  }
  await page.goto(new URL('#ENNEPER-250000', page.url()).href);
  await frame(page, 'canvas', lastSaddle);
  await page.locator('#next').click();
  await frame(page, 'canvas', 'hopf');
  await page.locator('#prev').click();
  await frame(page, 'canvas', lastSaddle);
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

async function viewportGestures(page) {
  const session = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const scale = () => page.evaluate(() => visualViewport.scale);
  const tap = selector => page.locator(selector).tap();
  await page.evaluate(() => {
    document.addEventListener('touchstart', event => {
      if (event.touches.length > 1) window.artProbe.pinchCanceled = event.defaultPrevented;
    }, { passive: true });
  });
  async function keepsScale(selector, doubleTap = true) {
    const box = await page.locator(selector).boundingBox();
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    if (doubleTap) {
      await page.touchscreen.tap(x, y);
      await page.touchscreen.tap(x, y);
      // Give the browser's double-tap animation time to change the visual viewport.
      await page.waitForTimeout(400);
      assert.equal(await scale(), 1, `Double tap on ${selector} changed viewport scale`);
    }

    const fingers = radius => [{ x: x - radius, y, id: 0 }, { x: x + radius, y, id: 1 }];
    await page.evaluate(() => { window.artProbe.pinchCanceled = false; });
    await touch('touchStart', fingers(10));
    for (const radius of [19, 28, 37, 46, 55, 64, 73]) {
      await touch('touchMove', fingers(radius));
    }
    await touch('touchEnd', []);
    await page.waitForTimeout(200);
    assert(await page.evaluate(() => window.artProbe.pinchCanceled), 'Multitouch start was not canceled');
    assert.equal(await scale(), 1, `Pinch on ${selector} changed viewport scale`);
  }

  try {
    await keepsScale('.exhibition');
    await tap('#more');
    await keepsScale('#gesture');
    await tap('#more');
    await tap('#info');
    await keepsScale('#label-title');
    await tap('#label .close');
    await tap('#index');
    await keepsScale('#index-title');
    // A tap on a thumbnail opens the work. Test the pinch on the scrollable list.
    await keepsScale('#list', false);
    // Check the WebKit event handler. Chromium does not emit these events natively.
    const canceled = await page.locator('#list').evaluate(list =>
      ['gesturestart', 'gesturechange'].every(type =>
        !list.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }))));
    assert(canceled, 'WebKit gesture events were not canceled');

    const position = page.locator('#position');
    await position.tap();
    assert(await position.evaluate(el => el === document.activeElement && parseFloat(getComputedStyle(el).fontSize) >= 16),
      'Touch could not focus the position field, or its text is smaller than 16px');
    assert.equal(await scale(), 1, 'Focus changed viewport scale');

    const list = page.locator('#list');
    const { x, y, width, height } = await list.boundingBox();
    const start = { x: Math.round(x + width / 2), y: Math.round(y + height * 0.75) };
    const previous = await list.evaluate(el => el.scrollTop);
    await touch('touchStart', [start]);
    for (const fraction of [0.1, 0.2, 0.3, 0.4]) {
      await touch('touchMove', [{ x: start.x, y: Math.round(start.y - height * fraction) }]);
    }
    await touch('touchEnd', []);
    await page.waitForFunction(before => document.querySelector('#list').scrollTop > before, previous);
    await page.keyboard.press('Escape');
  } finally {
    await session.detach();
  }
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

async function autoTour(browser, name, viewport, errors) {
  // The clock applies to the whole context. Keep it separate from frame measurements.
  const mobile = name !== 'desktop';
  const reduced = name === 'phone';
  const page = await browser.newPage({ locale: 'zh-CN', viewport, isMobile: mobile, hasTouch: mobile,
    reducedMotion: reduced ? 'reduce' : 'no-preference' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(`${r.url()} ${r.failure().errorText}`));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.url()} ${r.status()}`); });
  const click = selector => page.locator(selector).click();
  const button = page.locator('#tour');
  const toggle = async (on = true) => {
    if (mobile) await button.tap();
    else await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), String(on));
  };
  const tick = ms => page.clock.fastForward(ms);
  const at = async (id, running) => {
    assert.deepEqual(await page.evaluate(() => ({
      work: document.documentElement.dataset.work, hash: location.hash, tour: document.querySelector('#tour').ariaPressed,
    })), { work: id, hash: '#' + codeOf(id), tour: String(running) });
  };
  const manual = async id => {
    await page.locator(`html[data-work="${id}"]`).waitFor();
    await at(id, false);
    await tick(12000);
    await at(id, false);
  };
  const advance = async (from, to) => {
    const length = await page.evaluate(() => history.length);
    await tick(11999);
    await at(from, true);
    await tick(1);
    await at(to, true);
    assert.equal(await page.evaluate(() => history.length), length, 'Tour added a history entry');
  };

  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await page.goto(new URL('#HOPF-000001', url).href, { waitUntil: 'networkidle' });
  await manual('hopf');
  assert.equal(await button.innerText(), '自动巡展');
  assert.equal(await button.getAttribute('aria-keyshortcuts'), 'A');
  await button.press('Tab');
  await page.keyboard.press('Shift+Tab');
  assert(await button.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'));
  await toggle();
  assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), String(reduced));
  await click('#pause');
  await at('hopf', true);
  await tick(6000);
  await page.keyboard.press('a');
  await manual('hopf');
  await click('#lang');
  assert.equal(await button.innerText(), 'Auto tour');
  await toggle();
  await tick(6000);
  await toggle(false);
  await page.keyboard.down('a');
  await page.keyboard.down('a'); // Key repeat must not toggle the tour off.
  await page.keyboard.up('a');
  await advance('hopf', 'arc-cell');
  assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), String(!reduced));
  await advance('arc-cell', firstKnot);
  await click('#save');
  await advance(firstKnot, 'klein');
  await click('#index');
  await page.locator('#position').fill('ENNEPER-250000');
  await click('#locate');
  await manual(lastSaddle);
  await toggle();
  await advance(lastSaddle, 'hopf');
  await page.goto(new URL('#ENNEPER-250000', page.url()).href, { waitUntil: 'networkidle' });
  await manual(lastSaddle);

  // Dialog and popover toggle events arrive asynchronously, after the click.
  await page.evaluate(() => document.addEventListener('toggle', e => {
    window.lastToggle = e.target.id + '/' + e.newState;
  }, true));
  const toggled = state => page.waitForFunction(s => window.lastToggle === s, state);
  await toggle();
  for (const [opener, panel, from, to] of [
    ['#info', 'label', lastSaddle, 'hopf'],
    ['#more', 'options', 'hopf', 'arc-cell'],
    ['#index', 'collection', 'arc-cell', firstKnot],
    ['#near', 'strip', firstKnot, 'klein'],
  ]) {
    await tick(6000);
    await click(opener);
    await toggled(panel + '/open');
    await tick(24000);
    await at(from, true);
    await page.keyboard.press('Escape');
    await toggled(panel + '/closed');
    await advance(from, to);
  }

  // Headless Chromium keeps background tabs visible. Exercise the real event handler.
  const hide = hidden => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await tick(6000);
  await hide(true);
  await tick(24000);
  await at('klein', true);
  await hide(false);
  await advance('klein', 'golden-breath');
  await click('#more');
  await click('#favorites');
  await click('#list a[href="#TORUSKNOT-000001"]');
  await manual(firstKnot);
  await toggle();
  await click('#next');
  await manual('klein');
  await toggle();
  await page.keyboard.press('ArrowLeft');
  await manual(firstKnot);
  await toggle();
  await click('#near');
  await click('#strip a[href="#SPHERICAL-000001"]');
  await manual('arc-cell');
  await toggle();
  const stage = page.locator('#stage');
  const { x, y, width, height } = await stage.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.7, y + height * 0.6, { steps: 5 });
  await page.mouse.up();
  await manual('arc-cell');
  await toggle();
  await page.reload({ waitUntil: 'networkidle' });
  await manual('arc-cell');
  await page.close();
  console.log('Verified automatic tour, reading pauses and manual takeover');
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
  await page.goto(reduced ? new URL('#017', url).href : url, { waitUntil: 'networkidle' });
  await frame(page, renderer, 'hopf');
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
  if (name === 'phone') await viewportGestures(page);
  await orbit(page, name !== 'desktop');
  await checkIdle(page);
  await tour(page, name, renderer);
  await catalogue(page, renderer, name);
  await discoveries(page, renderer, name);
  const failures = renderer === 'webgl' ? await lighting(page) : [];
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
    await autoTour(browser, name, page.viewportSize(), errors);
    assert.deepEqual(errors, []);
    console.log('PASS', name);
  } catch (e) {
    console.error('FAIL', name, e.message, errors);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
