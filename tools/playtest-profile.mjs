import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const url = process.env.ASHEN_TEST_URL ?? 'http://127.0.0.1:4173/';
const directory = resolve(process.env.ASHEN_TEST_OUT ?? 'docs/playtest/profile');
const viewport = { width: 390, height: 844 };
const key = 'ashen-front-profile-v1';
const gear = { id: 'old-helmet', gem: false, slot: 'head', quality: 2, level: 3, affixes: [{ stat: 'crit', value: .03 }] };
const gem = { id: 'old-gem', gem: true, slot: 'head', quality: 0, level: 0, affixes: [{ stat: 'power', value: .09 }] };
const fixture = {
  muted: false, wins: 1, unlocked: 15, cleared: { 1: 3, 15: 2 },
  equipped: { head: gear.id }, gear: [{ ...gear, socket: gem.id }], gems: [gem],
  claimed: ['first-win'], supplyClaimed: true,
  shop: {
    coins: 640, diamonds: 125, standardKeys: 3, brilliantKeys: 7, materials: { stamina: 36 },
    levelPackBought: true, levelPacks: { 1: true }, diamondBonuses: { 'diamonds-60': true },
    daily: { day: '2026-12-04', purchases: { 'daily-stamina-6': 2 } },
  },
};

await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
const log = { url, viewport, input: 'touch', browser: browser.version(), fixture: 'synthetic historical format', states: {}, screenshots: [], errors: [], resources: [] };
try {
  const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  page.on('pageerror', (error) => log.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') log.errors.push(message.text()); });
  page.on('response', (response) => { if (response.status() >= 400) log.resources.push(`${response.status()} ${response.url()}`); });
  page.on('requestfailed', (request) => {
    const error = request.failure()?.errorText;
    if (error !== 'net::ERR_ABORTED') log.resources.push(`${error} ${request.url()}`);
  });
  await page.addInitScript(({ key, fixture }) => {
    const marker = 'profile-playtest-seeded';
    if (sessionStorage.getItem(marker)) return;
    localStorage.setItem(key, JSON.stringify(fixture));
    sessionStorage.setItem(marker, '1');
  }, { key, fixture });
  const action = (name) => page.locator(`[data-action="${name}"]`).filter({ visible: true });
  const sound = page.getByRole('switch', { name: '战斗音效' });
  const snapshot = async (name, muted) => {
    const { shop, gear: items, gems, equipped, claimed, supplyClaimed, muted: savedMuted } = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    const { coins, diamonds, standardKeys, brilliantKeys, materials, levelPacks, levelPackBought, daily, diamondBonuses } = shop;
    log.states[name] = { coins, diamonds, standardKeys, brilliantKeys, stamina: materials.stamina, equipped,
      sockets: items[0]?.sockets, claimed, supplyClaimed, levelPacks, levelPackBought, diamondBonuses, daily, muted: savedMuted };
    assert.deepEqual(items, [{ ...gear, sockets: [gem.id] }]);
    assert.deepEqual(gems, [gem]);
    assert.deepEqual({ equipped, claimed, supplyClaimed }, { equipped: fixture.equipped, claimed: fixture.claimed, supplyClaimed: true });
    assert.deepEqual([coins, diamonds, standardKeys, brilliantKeys, materials.stamina], [640, 125, 3, 7, 36]);
    assert.deepEqual([levelPacks, levelPackBought, diamondBonuses, daily, savedMuted], [
      fixture.shop.levelPacks, true, fixture.shop.diamondBonuses, { ...fixture.shop.daily, draws: {} }, muted,
    ]);
  };
  const captureArmory = async (name) => {
    await page.locator('.navigation [data-action="equipment"]').tap();
    await page.locator('[data-action="bag-tab"][data-id="parts"]').tap();
    const helmet = action('equipped-item');
    assert.match(await helmet.getAttribute('aria-label'), /已镶嵌 1 枚宝石/);
    const stamina = page.locator('.bag-shop-materials [data-id="stamina"]');
    assert.match(await stamina.textContent(), /体力 ×36/);
    await page.screenshot({ path: join(directory, name) });
    log.screenshots.push(name);
    return stamina;
  };

  await page.goto(url);
  await action('settings').tap();
  assert.equal(await sound.getAttribute('aria-checked'), 'true');
  await snapshot('loaded', false);
  await sound.tap();
  await sound.and(page.locator('[aria-checked="false"]')).waitFor();
  assert.equal(await sound.getAttribute('aria-checked'), 'false');
  await snapshot('savedViaSoundToggle', true);
  await action('close').tap();
  await captureArmory('before-reload.png');
  await page.reload();
  await action('settings').tap();
  assert.equal(await sound.getAttribute('aria-checked'), 'false');
  await snapshot('reloaded', true);
  await action('close').tap();
  const stamina = await captureArmory('after-reload.png');
  await stamina.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(directory, 'stamina-after-reload.png') });
  log.screenshots.push('stamina-after-reload.png');
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.resources, []);
  console.log('生产构建旧档通过触控保存与刷新验证：普通钥匙 3 把、璀璨钥匙 7 把、体力 36、镶嵌 1 枚宝石。');
} catch (error) {
  log.failure = error.message;
  throw error;
} finally {
  await writeFile(join(directory, 'run.json'), JSON.stringify(log, null, 2));
  await browser.close();
}
