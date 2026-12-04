import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { stats } from '../src/profile.js';

const directory = resolve(process.env.ASHEN_TEST_OUT ?? 'docs/playtest/stamina-20261204/cycle');
const buildDir = await mkdtemp(join(tmpdir(), 'ashen-resource-cycle-'));
const key = 'ashen-front-profile-v1';
const fixedTime = new Date('2026-12-04T04:00:00Z');
const viewport = { width: 1440, height: 900 };
const log = { build: 'Vite production build', pass: false, viewport, inputs: [], checks: [], frames: [], errors: [], resources: [] };
let server;
let browser;
let page;

const button = (name) => page.getByRole('button', { name, exact: true });
const dialog = () => page.locator('dialog[open]');
const action = (name, id, method) => page.locator(
  '[data-action="' + name + '"]' + (id ? '[data-id="' + id + '"]' : '') + (method ? '[data-method="' + method + '"]' : ''),
);
const save = () => page.evaluate((name) => JSON.parse(localStorage.getItem(name)), key);

async function click(locator, label) {
  log.inputs.push(label);
  await locator.click();
  await page.evaluate((name) => navigator.locks?.request(name, () => {}), key);
}

async function shot(name) {
  const file = name + '.jpg';
  await page.screenshot({ path: join(directory, file), type: 'jpeg', quality: 88 });
  log.frames.push(file);
}

async function reload() {
  log.inputs.push('重载页面');
  await page.reload();
  await button('开始战斗').waitFor();
}

async function launch(seed, deploy = button('开始战斗')) {
  log.inputs.push({ battleSeed: seed });
  await page.evaluate((value) => {
    const original = crypto.getRandomValues;
    crypto.getRandomValues = function (values) {
      if (values instanceof Uint32Array && values.length === 1) {
        crypto.getRandomValues = original;
        values[0] = value;
        return values;
      }
      return original.call(this, values);
    };
  }, seed);
  const start = performance.now();
  await click(deploy, '开始战斗');
  const arena = page.locator('#arena[data-renderer]');
  await arena.waitFor();
  assert.equal(await arena.getAttribute('data-renderer'), 'webgl');
  assert.equal(await arena.getAttribute('data-seed'), String(seed));
  assert.equal(await page.locator('#wave').textContent(), '波次 1 / 20');
  return Math.round(performance.now() - start);
}

async function waitForBattleResult(expected) {
  const deadline = performance.now() + 180_000;
  while (performance.now() < deadline) {
    const heading = dialog().locator('h2');
    await heading.waitFor({ timeout: Math.min(30_000, Math.max(1, deadline - performance.now())) });
    const title = await heading.textContent();
    if (title !== '选择战术强化') {
      assert.equal(title, expected);
      return;
    }
    const choice = dialog().locator('.choice').first();
    await click(choice, (await choice.innerText()).replace(/\s+/g, ' ').trim());
    await heading.waitFor({ state: 'hidden' });
  }
  throw new Error('首关战斗超出试玩时限');
}

async function markStorageUnavailable({ onlySettlement = false } = {}) {
  await page.evaluate(({ profileKey, onlySettlement }) => {
    const setItem = Storage.prototype.setItem;
    window.restoreTestStorage = setItem;
    Storage.prototype.setItem = function (name, value) {
      if (!onlySettlement || (name === profileKey && JSON.parse(this.getItem(name))?.activeBattle && !JSON.parse(value).activeBattle)) {
        throw new DOMException('test write failure', 'QuotaExceededError');
      }
      return setItem.call(this, name, value);
    };
  }, { profileKey: key, onlySettlement });
}

async function restoreStorage() {
  await page.evaluate(() => { Storage.prototype.setItem = window.restoreTestStorage; });
}

try {
  await mkdir(directory, { recursive: true });
  await build({ build: { outDir: buildDir, emptyOutDir: true } });
  server = await preview({ build: { outDir: buildDir }, preview: { host: '127.0.0.1', port: 0 } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  log.browser = browser.version();
  page = await browser.newPage({ viewport });
  page.on('pageerror', (error) => log.errors.push(error.message));
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type())) log.errors.push(message.text());
  });
  page.on('requestfailed', (request) => log.resources.push({ url: request.url(), error: request.failure().errorText }));
  page.on('response', (response) => {
    if (response.status() >= 400) log.resources.push({ url: response.url(), status: response.status() });
  });
  await page.clock.setFixedTime(fixedTime);
  const startup = performance.now();
  await page.goto(server.resolvedUrls.local[0]);
  await button('开始战斗').waitFor();
  log.startupMs = Math.round(performance.now() - startup);
  const fresh = await save();
  await page.evaluate((name) => {
    const profile = JSON.parse(localStorage.getItem(name));
    profile.shop.materials.recruit = 2;
    localStorage.setItem(name, JSON.stringify(profile));
  }, key);
  await reload();
  const prepared = await save();
  assert.equal(prepared.shop.materials.recruit, 2);
  assert.deepEqual([fresh.attempts, fresh.wins, fresh.parts, fresh.shop.standardKeys, fresh.stamina], [0, 0, 0, 0, 30]);
  assert.equal(await page.locator('[data-stamina-status]').getAttribute('title'), '体力 30 / 30');
  await click(action('store'), '商城');
  assert.equal(await action('shop-pack', '1').isEnabled(), false);
  await click(action('campaign'), '战斗');
  await click(button('游戏设置'), '游戏设置');
  await click(button('2×'), '2×');
  await click(button('关闭'), '关闭设置');
  const beforeBattle = await save();
  log.firstDeploymentMs = await launch(1);
  assert.equal(await page.locator('.battle-heading strong').textContent(), '1. 边境检查站');
  const initialHP = Number((await page.locator('#hp-value').textContent()).split('/')[1]);
  await markStorageUnavailable({ onlySettlement: true });
  await waitForBattleResult('战斗尚未结算');
  const { activeBattle, ...unsettledProfile } = await save();
  assert.deepEqual(unsettledProfile, beforeBattle);
  assert.equal(activeBattle.snapshot.state, 'won');
  assert.equal(activeBattle.snapshot.kills, 556);
  await shot('00-settlement-storage-error');
  await restoreStorage();
  await click(button('重试结算'), '恢复写入后重试结算');
  await dialog().getByRole('heading', { name: '防线守住了' }).waitFor();
  log.victory = {
    summary: await dialog().locator('.result-note').textContent(),
    rewards: (await dialog().locator('.result-rewards span').allTextContents()).map((reward) => reward.trim()),
  };
  const won = await save();
  assert.equal(won.activeBattle, undefined);
  assert.deepEqual([won.attempts, won.wins, won.parts, won.scrap - fresh.scrap, won.unlocked, won.stamina], [1, 1, 3, 180, 2, 25]);
  assert.equal(won.shop.materials.recruit, prepared.shop.materials.recruit + 1);
  assert.ok(log.victory.rewards.some((reward) => /招募令/.test(reward)));
  assert.match(await dialog().locator('.stamina-status').textContent(), /本次消耗 5 点/);
  await shot('01-victory');
  await page.waitForTimeout(1800);
  assert.deepEqual(await save(), won);
  await click(button('返回指挥部'), '返回指挥部');
  await reload();
  assert.deepEqual(await save(), won);
  log.checks.push('首关结果仅结算一次，返回并重载后完整存档一致');
  log.checks.push('首关存档失败保留全部资源，恢复存储后仅结算一次，体力从 30 扣到 25');
  log.checks.push('原有招募令库存与其他资源一并保留；首胜新增 1 张招募令并显示在结算奖励中');

  const gearId = won.equipped.chest;
  const gear = (profile) => profile.gear.find((item) => item.id === gearId);
  await click(button('角色'), '角色');
  await click(page.locator('.scout-equipment [data-id="' + gearId + '"]'), '已装备的胸甲');
  await click(dialog().getByRole('button', { name: '装备锻造', exact: true }), '装备锻造');
  await click(action('enhance', gearId), '强化胸甲一次');
  const enhanced = await save();
  assert.deepEqual([gear(won).level, gear(enhanced).level, won.scrap - enhanced.scrap, won.parts - enhanced.parts,
    enhanced.shop.coins - won.shop.coins], [0, 1, 30, 1, 0]);
  const maxHP = (profile) => Math.round(580 * (1 + stats(profile).health) + 100 * (stats(profile).gemTraits['wall-armor'] ?? 0));
  assert.equal(initialHP, maxHP(fresh));
  assert.ok(maxHP(enhanced) > maxHP(won));
  await shot('02-enhanced-equipment');
  log.enhancement = { gearId, level: gear(enhanced).level, scrapSpent: 30, partsSpent: 1, beforeHP: initialHP, enhancedHP: maxHP(enhanced) };
  await reload();
  assert.deepEqual(await save(), enhanced);

  await click(action('store'), '商城');
  const firstPack = action('shop-pack', '1');
  await firstPack.scrollIntoViewIfNeeded();
  await shot('03-first-pack-available');
  await click(firstPack, '领取第1关礼包');
  const packed = await save();
  assert.deepEqual([packed.shop.levelPacks[1], packed.shop.standardKeys, packed.parts - enhanced.parts,
    packed.shop.coins - enhanced.shop.coins], [true, 3, 5, 500]);
  assert.equal(await firstPack.count(), 0);
  const nextPack = action('shop-pack', '5');
  assert.equal(await nextPack.isEnabled(), false);
  await reload();
  await click(action('store'), '重载后打开商城');
  assert.equal(await firstPack.count(), 0);
  assert.equal(await nextPack.isEnabled(), false);
  assert.deepEqual(await save(), packed);
  log.checks.push('首关礼包记录与资源重载保留，同一礼包入口不再出现，下一礼包仍锁定');

  await click(action('shop-draw', 'standard', 'single'), '使用普通宝箱钥匙单抽');
  await page.locator('.chest-room').waitFor();
  await page.locator('.shop-results:not([inert]) .chest-gem').waitFor();
  const drawn = await save();
  assert.deepEqual([packed.shop.standardKeys - drawn.shop.standardKeys, packed.shop.diamonds - drawn.shop.diamonds,
    drawn.gems.length - packed.gems.length], [1, 0, 1]);
  const gem = drawn.gems.find((entry) => !packed.gems.some(({ id }) => id === entry.id));
  assert.ok(gem);
  assert.equal(await action('shop-reward-gem', gem.id).count(), 1);
  await shot('04-standard-chest');
  await click(action('shop-back'), '返回商城');
  await click(button('角色'), '角色');
  await click(action('bag-tab', 'gems'), '宝石背包');
  await click(action('gem', gem.id), '打开本次单抽所得宝石');
  await click(action('gem-inlay', gem.id), '镶嵌本次单抽所得宝石');
  const inlaid = await save();
  const destination = inlaid.gear.find((item) => item.sockets.includes(gem.id));
  assert.ok(destination);
  assert.equal(inlaid.equipped[destination.slot], destination.id);
  assert.deepEqual(inlaid.gems, drawn.gems);
  log.chest = { keySpent: 1, gemId: gem.id, gemQuality: gem.quality, socketedOn: destination.id };
  await shot('05-socketed-gem');
  await reload();
  assert.deepEqual(await save(), inlaid);

  await click(button('战役地图'), '战役地图');
  await click(action('stage', '2'), '选择第2关');
  log.secondDeploymentMs = await launch(2, dialog().getByRole('button', { name: '开始战斗', exact: true }));
  assert.match(await page.locator('.battle-heading strong').textContent(), /^2\. /);
  const deployedHP = Number((await page.locator('#hp-value').textContent()).split('/')[1]);
  assert.equal(deployedHP, maxHP(inlaid));
  assert.ok(deployedHP > initialHP);
  log.secondRun = { stage: await page.locator('.battle-heading strong').textContent(), renderer: 'webgl', maxHP: deployedHP };
  await page.waitForFunction(() => document.querySelector('#timer')?.textContent !== '00:00');
  log.secondRun.frameStats = await page.evaluate(() => new Promise((resolveStats) => {
    const samples = [];
    let last;
    function sample(now) {
      if (last !== undefined) samples.push(now - last);
      last = now;
      if (samples.length < 60) requestAnimationFrame(sample);
      else {
        samples.sort((a, b) => a - b);
        resolveStats({ samples: samples.length, p50Ms: samples[30], p95Ms: samples[57] });
      }
    }
    requestAnimationFrame(sample);
  }));
  await shot('06-enhanced-deployment');
  await click(button('暂停'), '暂停');
  await click(button('退出行动'), '退出行动');
  await click(button('确认退出'), '确认退出');
  await button('开始战斗').waitFor();
  assert.equal((await save()).shop.materials.recruit, inlaid.shop.materials.recruit);
  await reload();
  assert.deepEqual(await save(), inlaid);
  log.checks.push('装备强化和宝石镶嵌重载保留，第2关实机应用增强后的生命上限，主动退出未产生额外结算');

  log.mobileViewport = { width: 320, height: 740 };
  await page.setViewportSize(log.mobileViewport);
  await page.evaluate((key) => {
    const profile = JSON.parse(localStorage.getItem(key));
    profile.stamina = 4;
    profile.staminaUpdatedAt = Date.now();
    localStorage.setItem(key, JSON.stringify(profile));
  }, key);
  await reload();
  const depleted = await save();
  const campaignStatus = page.locator('[data-stamina-status]');
  assert.equal(await campaignStatus.getAttribute('title'), '体力 4 / 30 · 下一点 10:00');
  await click(button('开始战斗'), '体力不足时尝试出战');
  await page.getByText('体力不足，需要 5 点体力', { exact: true }).waitFor();
  assert.equal(await page.locator('#arena').count(), 0);
  assert.deepEqual(await save(), depleted);
  await shot('07-stamina-shortage-mobile');

  await page.clock.setFixedTime(new Date(fixedTime.getTime() + 10 * 60_000));
  await page.locator('[data-stamina-status][title="体力 5 / 30 · 下一点 10:00"]').waitFor();
  await click(button('战役地图'), '恢复到 5 点后打开战役地图');
  await click(action('stage', '1'), '选择已通关的第1关');
  await launch(3, dialog().getByRole('button', { name: '开始战斗', exact: true }));
  await click(button('暂停'), '暂停');
  await click(button('退出行动'), '退出行动');
  await click(button('确认退出'), '确认退出');
  await reload();
  assert.deepEqual(await save(), depleted);
  assert.equal(await campaignStatus.getAttribute('title'), '体力 5 / 30 · 下一点 10:00');
  log.checks.push('4 点时阻止出战，10 分钟后恢复到 5 点并能进入战斗，主动退出不消耗');

  await page.clock.setFixedTime(new Date(fixedTime.getTime() + 60 * 60_000 * 5));
  await page.getByText('30/30', { exact: true }).waitFor();
  await click(action('store'), '商城');
  await click(action('shop-tab', 'special'), '特惠礼包');
  await click(action('shop-offer', 'daily-stamina-6'), '领取 6 份体力材料');
  const promo = page.locator('dialog.rewarded-ad');
  await promo.waitFor({ state: 'visible' });
  await promo.waitFor({ state: 'detached', timeout: 45000 });
  await click(button('角色'), '角色');
  await click(action('bag-tab', 'parts'), '材料背包');
  await click(action('shop-item', 'stamina'), '体力材料');
  const beforeUse = await save();
  assert.equal(beforeUse.shop.materials.stamina, 6);
  await markStorageUnavailable();
  await click(button('使用 1 份'), '存档不可写时尝试使用材料');
  await page.getByText('无法写入存档，请恢复存储权限后重试。', { exact: true }).waitFor();
  assert.deepEqual(await save(), beforeUse);
  await restoreStorage();
  await click(button('使用 1 份'), '使用 1 份体力材料');
  const overcap = await save();
  assert.deepEqual([overcap.stamina, overcap.shop.materials.stamina], [31, 5]);
  await reload();
  assert.deepEqual(await save(), overcap);
  assert.equal(await campaignStatus.getAttribute('title'), '体力 31 / 30');
  await shot('08-stamina-overcap-mobile');
  log.checks.push('礼包体力材料写入异常时保留库存和体力，恢复后使用 1 份可超过自然恢复上限，重载保留');
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.resources, []);
  log.pass = true;
} catch (error) {
  log.failure = error.stack;
  throw error;
} finally {
  await browser?.close();
  if (server) await new Promise((done) => server.httpServer.close(done));
  await rm(buildDir, { recursive: true, force: true });
  await writeFile(join(directory, 'run.json'), JSON.stringify(log, null, 2) + '\n');
  console.log(JSON.stringify(log, null, 2));
}
