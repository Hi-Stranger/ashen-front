import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { enemies, skills } from '../src/config.js';

const directory = resolve(process.env.ASHEN_TEST_OUT ?? await mkdtemp(join(tmpdir(), 'ashen-effects-')));
const buildDirectory = await mkdtemp(join(tmpdir(), 'ashen-effects-build-'));
await mkdir(directory, { recursive: true });
await build({
  configFile: false,
  build: { outDir: buildDirectory, emptyOutDir: false, rollupOptions: { input: 'tools/effects-fixture.html' } },
});
const server = await preview({
  configFile: false,
  build: { outDir: buildDirectory },
  preview: { host: '127.0.0.1', port: 0 },
});
const url = `http://127.0.0.1:${server.httpServer.address().port}/tools/effects-fixture.html`;
const log = { url, frames: [], errors: [], resources: [] };
let browser;

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  log.browser = browser.version();
  const viewport = { width: 390, height: 844 };
  const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => log.errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') log.errors.push(message.text());
  });
  page.on('requestfailed', (request) => log.resources.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400) log.resources.push(response.url());
  });
  await page.goto(url);
  await page.waitForFunction(() => typeof window.startSkill === 'function');
  for (const { id, name, mode } of skills) {
    const setup = await page.evaluate((skillId) => window.startSkill(skillId), id);
    assert.equal(setup.renderer, 'webgl');
    const arena = page.locator('#arena');
    const { x, y } = await arena.boundingBox();
    const corner = { clip: { x: Math.ceil(x) + 1, y: Math.ceil(y) + 1, width: 60, height: 90 } };
    const baseline = await page.screenshot(corner);
    const phases = mode === 'zone' ? ['form', 'impact', 'sustain']
      : ['beam', 'chain'].includes(mode) ? ['impact', 'fade'] : ['travel', 'impact'];
    for (const phase of phases) {
      const snapshot = await page.evaluate((key) => Promise.race([
        window.capture(key),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`未捕获动画阶段 ${key}`)), 6000)),
      ]), phase);
      if (phase === 'travel') {
        assert.equal(snapshot.firstHit, undefined);
        assert.ok(snapshot.projectiles || snapshot.zoneLife > 0);
        if (id === 'crawler') assert.ok(snapshot.projectileAge >= 1);
      } else if (phase === 'form') {
        assert.ok(snapshot.zoneLife > 0);
      } else {
        assert.ok(snapshot.events.includes('hit'));
        assert.ok((snapshot.damage?.other ?? 0) + (snapshot.damage?.boss ?? 0) > 0);
      }
      const file = `${id}-${phase}.png`;
      await arena.screenshot({ path: join(directory, file) });
      assert.ok((await page.screenshot(corner)).equals(baseline), `${name} ${phase} · 战场角落出现异常拖线`);
      log.frames.push({ ...setup, name, phase, file, viewport, ...snapshot });
    }
    console.log(`${name} · ${phases.join(' / ')}`);
  }
  log.airEngagement = [];
  for (const [id, phase] of [['crawler', 'underpass'], ['rifle', 'impact']]) {
    await page.evaluate((skill) => window.startSkill(skill, 'air'), id);
    for (const capture of new Set([phase, 'impact'])) {
      const snapshot = await page.evaluate((key) => Promise.race([
        window.capture(key),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`未捕获空地交战阶段 ${key}`)), 6000)),
      ]), capture);
      if (id === 'crawler') {
        assert.equal(snapshot.hp.airborne, 800);
        if (capture === 'impact') assert.ok(snapshot.hp.ground < log.airEngagement.at(-1).hp.ground);
      } else {
        assert.ok(snapshot.hp.airborne < 800);
        assert.equal(snapshot.hp.ground, log.airEngagement[0].hp.ground);
      }
      const file = `air-${id}-${capture}.png`;
      await page.locator('#arena').screenshot({ path: join(directory, file) });
      log.airEngagement.push({ id, phase: capture, file, viewport, ...snapshot });
    }
  }
  await page.evaluate(() => window.startSkill('arc', 'range'));
  const outside = await page.evaluate(() => window.capture('waiting'));
  assert.ok(outside.targetY < outside.triggerY);
  assert.equal(outside.firstBeamY, undefined);
  await page.locator('#arena').screenshot({ path: join(directory, 'arc-outside.png') });
  const inside = await page.evaluate(() => window.capture('impact'));
  assert.ok(inside.firstBeamY >= inside.triggerY);
  await page.locator('#arena').screenshot({ path: join(directory, 'arc-inside.png') });
  log.arcRange = { outside, inside, viewport };
  const calibration = await page.evaluate(() => window.showCombatCalibration());
  assert.equal(calibration.renderer, 'webgl');
  assert.match(calibration.lance, /从画面上沿开始/);
  assert.match(calibration.crawler, /点燃 1\.5 秒/);
  assert.ok(calibration.support.damage > 0);
  assert.deepEqual(calibration.support.rows, ['破门履带', '哨戒步枪']);
  assert.equal(Number(calibration.support.dps), Math.round(calibration.support.damage / calibration.support.time));
  const rangeFile = 'calibrated-lance-range.png';
  await page.locator('#arena').screenshot({ path: join(directory, rangeFile) });
  log.calibration = { ...calibration, viewport, file: rangeFile };
  const roster = await page.evaluate(() => window.showRoster());
  assert.equal(roster.renderer, 'webgl');
  assert.deepEqual(roster.enemies, enemies.map(({ id }) => id));
  const arena = page.locator('#arena');
  const ready = await arena.screenshot({ path: join(directory, 'enemy-roster.png') });
  const movement = await page.evaluate(() => window.walkRoster());
  assert.ok(movement.travel.runner > movement.travel.bulwark * 2);
  assert.ok(movement.travel.static > movement.travel.spitter * 1.4);
  const walking = await arena.screenshot({ path: join(directory, 'enemy-roster-walking.png') });
  assert.ok(!ready.equals(walking));
  log.roster = { ...roster, viewport, files: ['enemy-roster.png', 'enemy-roster-walking.png'], ...movement };
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.resources, []);
  log.pass = true;
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
  await writeFile(join(directory, 'effects.json'), JSON.stringify(log, null, 2) + '\n');
  console.log(directory);
}
