// End-to-end smoke test in a real Chromium, against the production builds.
//
//   npm run build && npm run build:single && npm run e2e
//   npm run e2e -- --shots      also writes the screenshots in docs/screenshots/
//
// Serves dist/ on a local port and plays the first minutes: speed choice, manual operations, first
// upgrade, reload, offline progress, settings and save export, the service worker's offline start,
// the narrow layout, and the single-file build from file://. CHROMIUM_PATH overrides the browser.

import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BOTS, run } from '../balance/bots.ts';
import { SAVE_KEY, serialize } from '../../src/core/game/save.ts';
import { configure, loadFixture, PLANS, prepare } from '../balance/mission.ts';
import { acceptMission } from '../../src/core/game/mission.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'dist');
const SINGLE = join(ROOT, 'dist-single', 'index.html');
const SHOTS = join(ROOT, 'docs', 'screenshots');
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const withShots = process.argv.includes('--shots');

for (const f of [join(DIST, 'index.html'), join(DIST, 'sw.js'), SINGLE]) {
  if (!existsSync(f)) {
    console.error(`Missing ${f}. Build first: npm run build && npm run build:single`);
    process.exit(1);
  }
}
if (!existsSync(CHROMIUM)) {
  console.error(`No browser at ${CHROMIUM}. Set CHROMIUM_PATH to a Chromium or Chrome executable.`);
  process.exit(1);
}

// ---------------------------------------------------------------- static server
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};

function serve(dir: string): Promise<{ close: () => void; url: string }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    let file = normalize(join(dir, path));
    if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    const { port } = server.address() as AddressInfo;
    ok({ close: () => server.close(), url: `http://127.0.0.1:${port}/` });
  }));
}

// ---------------------------------------------------------------- harness
let failures = 0;
const errors: string[] = [];

async function step(name: string, fn: () => Promise<void>): Promise<void> {
  const t0 = performance.now();
  try {
    await fn();
    console.log(`  ok    ${name}  (${Math.round(performance.now() - t0)} ms)`);
  } catch (e) {
    failures++;
    console.log(`  FAIL  ${name}\n        ${String((e as Error).message ?? e).split('\n')[0]}`);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function watch(page: Page, label: string): Page {
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`); });
  return page;
}

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
async function credits(page: Page): Promise<number> {
  const t = (await page.locator('.credits-value').innerText()).trim();
  const m = /^(-?[\d.]+)([A-Za-z]*)$/.exec(t);
  assert(m, `unreadable credits "${t}"`);
  return Number(m[1]) * 1000 ** Math.max(0, SUFFIXES.indexOf(m[2]));
}

/** A save from the balance bot after `minutes` of play, with the clock set so no offline report opens. */
function saveAt(minutes: number): string {
  return serialize(run(BOTS[0], minutes * 60, 1).final);
}

/** `legacy`: as saved before systems had names, so the game asks for one. */
async function openWithSave(browser: Browser, url: string, save: string, viewport: { width: number; height: number }, mobile = false, legacy = false): Promise<Page> {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), `shot ${viewport.width}`);
  await page.addInitScript(([key, data, legacy]) => {
    if (sessionStorage.getItem('fa-e2e-inject')) return;
    sessionStorage.setItem('fa-e2e-inject', '1');
    const s = JSON.parse(data);
    s.time.lastSaved = Date.now();
    if (legacy) delete s.name; else s.name ??= '';
    localStorage.setItem(key, JSON.stringify(s));
  }, [SAVE_KEY, save, legacy] as const);
  await page.goto(url);
  await page.locator('.manual').waitFor();
  await page.waitForTimeout(1600);
  return page;
}

// ---------------------------------------------------------------- the run
const browser = await chromium.launch({ executablePath: CHROMIUM });
const server = await serve(DIST);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let page = watch(await ctx.newPage(), 'main');
if (withShots) mkdirSync(SHOTS, { recursive: true });
console.log(`Smoke test against ${server.url}`);

await step('start screen offers three speeds and shows the board', async () => {
  await page.goto(server.url);
  await page.getByRole('button', { name: 'Power on' }).waitFor();
  assert((await page.locator('.speed-card').count()) === 3, 'expected three speed cards');
  await page.waitForTimeout(800);
  if (withShots) await page.screenshot({ path: join(SHOTS, 'start.png') });
});

await step('power on at ×10', async () => {
  await page.locator('.speed-card', { hasText: '×10' }).click();
  await page.getByRole('button', { name: 'Suggest' }).click();
  assert((await page.getByLabel('Project name').inputValue()).length > 2, 'no name suggested');
  await page.getByLabel('Project name').fill('  İlk   deneme ');
  await page.getByRole('button', { name: 'Power on' }).click();
  await page.locator('.manual').waitFor();
  const pressed = (await page.locator('.speed button[aria-pressed="true"]').innerText()).trim();
  assert(pressed === '×10', `top bar shows ${pressed}`);
  assert((await page.locator('.platform').innerText()).startsWith('İlk deneme ·'), 'the bench misses the name');
});

await step('manual operations earn credits', async () => {
  const before = await credits(page);
  for (let i = 0; i < 15; i++) await page.locator('.manual').click();
  const after = await credits(page);
  assert(after > before, `credits ${before} → ${after}`);
});

await step('install the first upgrade', async () => {
  const install = page.locator('.card .btn-primary:not([disabled])').first();
  for (let i = 0; i < 300 && !(await install.isVisible()); i++) await page.locator('.manual').click();
  await install.click();
  const confirm = page.getByRole('button', { name: 'Install anyway' });
  if (await confirm.isVisible()) await confirm.click();
  await page.locator('.log', { hasText: 'Installed' }).waitFor({ timeout: 5000 });
});

await step('the board canvas draws the system', async () => {
  const colours = await page.evaluate(() => {
    const c = document.querySelector('.board-frame canvas') as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return seen.size;
  });
  assert(colours > 12, `only ${colours} colours on the board`);
});

await step('progress survives a reload', async () => {
  await page.reload();
  await page.locator('.manual').waitFor();
  assert(!(await page.getByRole('button', { name: 'Power on' }).isVisible()), 'start screen after reload');
  assert((await page.locator('.log').innerText()).includes('Installed'), 'system log lost the installation');
});

await step('time away is reported as offline progress', async () => {
  await page.close();                       // pagehide saves and releases the tab lock
  page = watch(await ctx.newPage(), 'main');
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('fa-e2e-away')) return;
    sessionStorage.setItem('fa-e2e-away', '1');
    const s = JSON.parse(localStorage.getItem(key)!);
    s.time.lastSaved -= 2 * 3600 * 1000;
    localStorage.setItem(key, JSON.stringify(s));
  }, SAVE_KEY);
  await page.goto(server.url);
  const dialog = page.getByRole('dialog', { name: 'The system kept running' });
  await dialog.waitFor();
  const text = await dialog.innerText();
  assert(/away for 2h/.test(text), `report says: ${text.split('\n').slice(0, 2).join(' ')}`);
  assert(/At ×10 that is 20h/.test(text), 'speed not applied to offline time');
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await dialog.waitFor({ state: 'detached' });
});

await step('speed changes from the top bar', async () => {
  await page.locator('.speed button:not(.pause-btn)').first().click();
  const pressed = (await page.locator('.speed button[aria-pressed="true"]').innerText()).trim();
  assert(pressed === '×1', `top bar shows ${pressed}`);
});

await step('pause freezes the game and resume continues it', async () => {
  await page.keyboard.press('p');
  await page.locator('.paused-overlay').waitFor();
  assert(await page.locator('.manual').isDisabled(), 'manual button works while paused');
  assert((await page.locator('.speed button[aria-pressed="true"]').getAttribute('aria-label')) === 'Resume (P)', 'pause button not pressed');
  const before = await credits(page);
  const gameTime = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).stats.gameTime as number, SAVE_KEY);
  await page.waitForTimeout(1500);
  assert((await credits(page)) === before, 'credits changed while paused');
  await page.locator('.paused-overlay').getByRole('button', { name: 'Resume' }).click();
  await page.locator('.paused-overlay').waitFor({ state: 'detached' });
  await page.locator('.log', { hasText: 'Game resumed.' }).waitFor({ timeout: 3000 });
  await page.waitForTimeout(1200);
  await page.keyboard.press('p');           // pausing saves: the game clock moved only while running
  await page.locator('.paused-overlay').waitFor();
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).stats.gameTime as number, SAVE_KEY);
  assert(after > gameTime + 0.5 && after < gameTime + 4, `game time ${gameTime} → ${after}`);
  await page.locator('.speed button:not(.pause-btn)').first().click();   // picking a speed resumes
  await page.locator('.paused-overlay').waitFor({ state: 'detached' });
});

await step('the music of a loaded game starts with the first click, wherever it lands', async () => {
  const st = loadFixture();
  st.settings.music = true;
  const p = await openWithSave(browser, server.url, serialize(st), { width: 1440, height: 900 });
  await p.evaluate(() => {
    const w = window as unknown as { AudioContext: typeof AudioContext; made: AudioContext[] };
    w.made = [];
    w.AudioContext = class extends w.AudioContext { constructor() { super(); w.made.push(this); } };
  });
  await p.mouse.click(5, 450);             // the bare background
  await p.waitForFunction(() => (window as unknown as { made: AudioContext[] }).made.some((c) => c.state === 'running'));
  await p.context().close();
});

await step('settings export the save as a code', async () => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Export or import' }).click();
  const code = await page.getByLabel('Save code', { exact: true }).inputValue();
  assert(code.startsWith('FA1:') && code.length > 100, 'no export code');
  await page.keyboard.press('Escape');
  await page.locator('.modal').waitFor({ state: 'detached' });
});

await step('a card about the system can be copied, saved and filmed', async () => {
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Share your system' }).click();
  const canvas = page.locator('.share-preview canvas');
  await canvas.waitFor();
  assert(await page.locator('.share-kind').count() === 6, 'the mission card is offered before the mission');
  const sizes = new Set<string>();
  for (const f of ['Wide', 'Portrait', 'Story']) {
    await page.locator('.share-formats').getByRole('button', { name: f }).click();
    sizes.add(await canvas.evaluate((c: HTMLCanvasElement) => `${c.width}x${c.height}`));
  }
  assert(sizes.size === 3, 'the shapes are the same size');
  await page.locator('.share-kind', { hasText: 'Parts' }).click();
  assert(await page.getByLabel('Project name').inputValue() === 'İlk deneme', 'the share dialog does not know the name');
  await page.getByLabel('Project name').fill('Deneme ğşı');
  const file = async (name: RegExp): Promise<string> => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.getByRole('button', { name }).click()]);
    const bytes = readFileSync(await d.path());
    assert(bytes.length > 10_000, `${d.suggestedFilename()} is nearly empty`);
    return d.suggestedFilename();
  };
  assert(await file(/Download image/) === 'firmware-architect-parts.png', 'wrong file name');
  await page.getByRole('button', { name: 'Copy image' }).click();
  await page.locator('.share-status', { hasText: 'Image copied' }).waitFor();
  const types = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((x) => x.types));
  assert(types.includes('image/png'), 'no image on the clipboard');
  await page.getByRole('button', { name: 'Copy text' }).click();
  await page.locator('.share-status', { hasText: 'Text copied' }).waitFor();
  assert((await page.evaluate(() => navigator.clipboard.readText())).startsWith('Deneme ğşı'), 'the text misses the name');
  await page.locator('.share-formats').getByRole('button', { name: 'Wide' }).click();
  assert(/\.(webm|mp4)$/.test(await file(/Record video/)), 'no video');
  await page.keyboard.press('Escape');
  await page.locator('.modal').waitFor({ state: 'detached' });
});

await step('a game from before names asks for one, once', async () => {
  for (const answer of ['Pathfinder', '']) {
    const p = await openWithSave(browser, server.url, saveAt(50), { width: 390, height: 844 }, true, true);
    const dlg = p.getByRole('dialog', { name: 'Name your project' });
    await dlg.waitFor();
    const earned = await credits(p);
    if (answer) {
      await dlg.getByLabel('Project name').fill(answer);
      await p.keyboard.press('Enter');
    } else await dlg.getByRole('button', { name: 'Not now' }).click();
    await dlg.waitFor({ state: 'detached' });
    assert((await p.locator('.platform').innerText()).startsWith(answer || '32'), 'wrong name on the bench');
    await p.reload();
    await p.locator('.manual').waitFor();
    await p.waitForTimeout(800);
    assert(await p.getByRole('dialog').count() === 0, 'asked again');
    assert((await p.locator('.platform').innerText()).startsWith(answer || '32'), 'the name is not saved');
    assert(await credits(p) >= earned * 0.9, 'progress lost');
    await p.context().close();
  }
});

await step('seven logo taps open the hidden developer mode', async () => {
  const dev = page.getByRole('button', { name: 'Developer mode' });
  assert(await dev.count() === 0, 'developer mode visible before the taps');
  for (let i = 0; i < 7; i++) await page.locator('.brand').click();
  await dev.click();
  const own = await page.locator('.era-chip .era-num').innerText();
  await page.locator('.dev-row', { hasText: 'Era 4' }).getByRole('button', { name: 'Middle' }).click();
  await page.locator('.modal').waitFor({ state: 'detached' });
  assert((await page.locator('.era-chip .era-num').innerText()).includes('4'), 'stage jump did not reach era 4');
  await dev.click();
  await page.getByRole('button', { name: 'Return to my game' }).click();
  assert(await page.locator('.era-chip .era-num').innerText() === own, 'own game not restored');
  await dev.click();
  await page.getByRole('button', { name: 'Turn developer mode off' }).click();
  await dev.waitFor({ state: 'detached' });
});

await step('the service worker starts the game without a network', async () => {
  const active = await page.evaluate(async () => !!(await navigator.serviceWorker.ready).active);
  assert(active, 'no active service worker');
  await ctx.setOffline(true);
  try {
    await page.reload();
    await page.locator('.manual').waitFor({ timeout: 10_000 });
    const fonts = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px "IBM Plex Sans"'); });
    assert(fonts, 'fonts missing offline');
  } finally {
    await ctx.setOffline(false);
  }
});

await step('narrow screens get tabs and no sideways scrolling', async () => {
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = watch(await m.newPage(), 'mobile');
  await p.goto(server.url);
  await p.getByRole('button', { name: 'Power on' }).click();
  await p.locator('.mobile-tabs').waitFor();
  await p.getByRole('tab', { name: 'Store' }).click();
  await p.locator('.card').first().waitFor();
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `page is ${overflow}px wider than the screen`);
  await m.close();
});

await step('a finished system puts the mission offer in front of the player', async () => {
  const p = await openWithSave(browser, server.url, serialize(loadFixture()), { width: 1440, height: 900 });
  const dlg = p.getByRole('dialog');
  await dlg.waitFor();
  assert((await dlg.innerText()).includes('A mission for your system'), 'mission offer dialog missing');
  await dlg.getByRole('button', { name: 'Accept the mission' }).click();
  await p.locator('.ms-summary').waitFor();
  assert(await p.getByRole('dialog').count() === 0, 'offer dialog still open after accepting');
  await p.context().close();
});

await step('final mission: prepare, launch and watch the probe', async () => {
  // A finished system (tests/fixtures/complete-save.json) with the mission accepted and the deep-space link researched.
  const st = loadFixture();
  acceptMission(st);
  const plan = PLANS.find((x) => x.name === 'unprepared')!;
  prepare(st, plan);
  configure(st, plan.nodes, plan.margin);
  st.settings.speed = 1;
  st.name = 'Pathfinder';
  const p = await openWithSave(browser, server.url, serialize(st), { width: 1440, height: 900 });
  await p.locator('.tab-mission').click();
  await p.locator('.ms-summary').waitFor();
  const launchBtn = p.locator('.ms-launch-btn');
  assert(await launchBtn.isEnabled(), 'launch is not offered for a probe that meets the goal');
  await launchBtn.click();
  await p.getByRole('dialog').getByRole('button', { name: 'Launch' }).click();
  // the launch sequence plays, holds the game clock, and can be skipped
  await p.locator('.cinema.is-on').waitFor();
  await p.locator('.cinema-caption span').waitFor();
  const held = await credits(p);
  await p.waitForTimeout(600);
  assert((await credits(p)) === held, 'the game ran on behind the launch sequence');
  await p.locator('.cinema').getByRole('button', { name: 'Skip' }).click();
  await p.locator('.cinema').waitFor({ state: 'detached' });
  await p.locator('.storm-hud').waitFor();
  assert((await p.locator('.storm-hud').innerText()).includes('Storm in'), 'storm countdown missing');
  assert(await p.locator('.storm-line').isVisible(), 'storm timeline missing');
  assert((await p.locator('.ms-how').innerText()).toLowerCase().includes('how the storm plays'), 'storm explanation missing during cruise');
  assert(await p.locator('.board-canvas').isVisible(), 'probe view missing');
  await p.locator('.view-toggle').getByRole('button', { name: 'Ground' }).click();
  await p.locator('.view-toggle').getByRole('button', { name: 'Probe', exact: true }).click();
  assert((await p.locator('.ms-badge').innerText()).toLowerCase().includes('cruise'), 'not cruising after launch');
  // Mission Control: decline the launch task, take it over after all, miss everything, and the flight goes on
  await p.locator('.mini-card').getByRole('button', { name: 'Not now' }).click();
  await p.locator('.mini-card').waitFor({ state: 'detached' });
  await p.locator('.mini-bar').getByRole('button', { name: /Take over/ }).click();
  // the first time, a demonstration plays first and the game waits for the player
  const lesson = p.locator('.mini-lesson');
  await lesson.waitFor();
  assert(await p.locator('.lesson-steps li').count() === 3, 'the steps of the demonstration are missing');
  const waiting = await credits(p);
  await p.locator('.lesson-steps li:nth-child(2).is-on').waitFor({ timeout: 15000 });
  assert((await credits(p)) === waiting, 'the game ran on behind the demonstration');
  await lesson.getByRole('button', { name: /start/ }).click();
  await lesson.waitFor({ state: 'detached' });
  await p.locator('.mini-pads').waitFor();
  const before = await credits(p);
  for (let i = 0; i < 3; i++) { await p.waitForTimeout(3600); await p.keyboard.press('Space'); }
  assert((await credits(p)) >= before, 'credits fell during a minigame');
  const result = p.locator('.mini-card.is-result');
  for (let i = 0; i < 20 && !(await result.isVisible()); i++) { await p.keyboard.press('1'); await p.waitForTimeout(1500); }
  await result.waitFor();
  await result.getByRole('button', { name: 'Continue' }).click();
  assert(await p.locator('.ms-stars li').count() === 7, 'mission control list missing');
  assert(await p.locator('.storm-hud').isVisible(), 'flight did not go on after the minigame');
  // the developer mode passes the rest of the flight, phase by phase and then all at once
  assert(await p.locator('.dev-flight').count() === 0, 'pass buttons without the developer mode');
  for (let i = 0; i < 7; i++) await p.locator('.brand').click();
  const pass = p.locator('.dev-flight');
  await pass.getByRole('button', { name: 'Pass this phase' }).click();
  await p.locator('.storm-hud-wave', { hasText: 'Alert' }).waitFor();
  await pass.getByRole('button', { name: 'Finish the mission' }).click();
  await p.locator('.ending').waitFor();
  assert((await p.locator('.ending').innerText()).includes('Pathfinder is still running.'), 'the ending misses the name');
  await p.context().close();
});

await step('single-file build runs from file:// without other requests', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = watch(await c.newPage(), 'single');
  const fileUrl = pathToFileURL(SINGLE).href;
  const requests: string[] = [];
  p.on('request', (r) => { if (!r.url().startsWith('data:') && r.url() !== fileUrl) requests.push(r.url()); });
  await p.goto(fileUrl);
  await p.getByRole('button', { name: 'Power on' }).click();
  for (let i = 0; i < 5; i++) await p.locator('.manual').click();
  assert((await credits(p)) > 0, 'no credits in the single-file build');
  assert(requests.length === 0, `extra requests: ${requests.join(', ')}`);
  await c.close();
});

if (withShots) {
  await step('screenshots for the docs', async () => {
    const shots: [string, number, { width: number; height: number }, boolean, (p: Page) => Promise<void>][] = [
      ['era2.png', 50, { width: 1440, height: 900 }, false, async () => {}],
      ['era4-what-if.png', 200, { width: 1440, height: 900 }, false, async (p) => { await p.locator('.card').first().hover(); await p.waitForTimeout(400); }],
      ['era6.png', 420, { width: 1440, height: 900 }, false, async () => {}],
      ['mobile.png', 100, { width: 390, height: 844 }, true, async () => {}],
    ];
    for (const [name, minutes, viewport, mobile, prep] of shots) {
      const p = await openWithSave(browser, server.url, saveAt(minutes), viewport, mobile);
      await prep(p);
      await p.screenshot({ path: join(SHOTS, name) });
      await p.context().close();
      console.log(`        docs/screenshots/${name}`);
    }
  });
}

await step('no errors in the browser console', async () => {
  assert(errors.length === 0, errors.join(' | '));
});

await browser.close();
server.close();
console.log(failures === 0 ? 'All smoke checks passed.' : `${failures} smoke check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
