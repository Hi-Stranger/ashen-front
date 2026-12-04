import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';

const key = 'ashen-front-profile-v1';
const directory = resolve(process.env.ASHEN_TEST_OUT ?? 'docs/playtest/shared-save-20261204');
const viewport = { width: 1440, height: 900 };
const log = { build: 'Vite production build', pass: false, viewport, inputs: [], checks: [], results: {}, screenshots: [], errors: [], resources: [] };
const dialog = (page) => page.locator('dialog[open]');
const action = (page, name) => page.locator(`[data-action="${name}"]`);
const shopOffer = (page, id) => page.locator(`[data-action="shop-offer"][data-id="${id}"]`);
const save = (page) => page.evaluate((name) => JSON.parse(localStorage.getItem(name)), key);
const arena = (page) => page.locator('#arena[data-renderer="webgl"]');
let buildDir;
let server;
let browser;

async function openTab(context, label, size) {
  const page = await context.newPage();
  if (size) await page.setViewportSize(size);
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error) => log.errors.push({ label, error: error.message }));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) log.errors.push({ label, type: message.type(), message: message.text() });
  });
  page.on('requestfailed', (request) => log.resources.push({ label, url: request.url(), error: request.failure().errorText }));
  page.on('response', (response) => {
    if (response.status() >= 400) log.resources.push({ label, url: response.url(), status: response.status() });
  });
  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
  await page.goto(server.resolvedUrls.local[0]);
  await action(page, 'launch').waitFor();
  return page;
}

async function screenshot(page, name) {
  const file = name + '.jpg';
  await page.screenshot({ path: join(directory, file), type: 'jpeg', quality: 88 });
  log.screenshots.push({ file, viewport: page.viewportSize() });
}

async function shopTab(page, tab) {
  await page.locator('.navigation [data-action="store"]').click();
  await page.locator(`[data-action="shop-tab"][data-id="${tab}"]`).click();
}

async function exitBattle(page) {
  await action(page, 'abandon').click();
  await action(page, 'confirm-exit').click();
}

async function checkSequentialClaims(first, second) {
  await shopTab(first, 'diamonds');
  await shopTab(second, 'special');
  log.inputs.push('A 免费领取 60 钻石档', 'B 免费领取日礼包 200 金币');
  await shopOffer(first, 'diamonds-60').click();
  await first.waitForFunction((name) => JSON.parse(localStorage.getItem(name)).shop.diamonds === 120, key);
  await shopOffer(second, 'daily-coins-200').click();
  await second.waitForFunction((name) => JSON.parse(localStorage.getItem(name)).shop.coins === 200, key);
  const { shop } = await save(second);
  assert.deepEqual([shop.diamonds, shop.coins, shop.daily.purchases['daily-coins-200']], [120, 200, 1]);
  return { diamonds: shop.diamonds, coins: shop.coins };
}

try {
  await mkdir(directory, { recursive: true });
  buildDir = await mkdtemp(join(tmpdir(), 'ashen-shared-save-'));
  await build({ build: { outDir: buildDir, emptyOutDir: true } });
  server = await preview({ build: { outDir: buildDir }, preview: { host: '127.0.0.1', port: 0 } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  log.browser = browser.version();
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, timezoneId: 'UTC' });
  const first = await openTab(context, 'A');
  const second = await openTab(context, 'B');

  log.results.balanceAfterIndependentClaims = await checkSequentialClaims(first, second);
  log.checks.push('两个已打开的标签页分别领取钻石和金币，两笔奖励和限领记录均写入存档');

  await first.locator('[data-action="shop-tab"][data-id="special"]').click();
  const firstClaim = shopOffer(first, 'daily-stamina-30');
  const secondClaim = shopOffer(second, 'daily-stamina-30');
  log.inputs.push('A 和 B 尝试同时领取每日限一次的体力补给 ×30');
  assert.equal(await firstClaim.isEnabled(), true);
  assert.equal(await secondClaim.isEnabled(), true);
  await Promise.all([
    firstClaim.evaluate((button) => button.click()),
    secondClaim.evaluate((button) => button.click()),
  ]);
  const finishedClaim = (page) => page.waitForFunction(() => {
    const offer = document.querySelector('[data-action="shop-offer"][data-id="daily-stamina-30"]');
    const notice = document.querySelector('.gem-replace-prompt[role="status"]')?.textContent;
    return offer?.disabled || /今日领取次数已用完/.test(notice);
  });
  await Promise.all([finishedClaim(first), finishedClaim(second)]);
  await second.waitForFunction((name) => JSON.parse(localStorage.getItem(name)).shop.daily.purchases['daily-stamina-30'] === 1, key);
  await second.reload();
  await shopTab(second, 'special');
  assert.equal(await shopOffer(second, 'daily-stamina-30').isDisabled(), true);
  const { shop: daily } = await save(second);
  assert.deepEqual([daily.materials.stamina, daily.daily.purchases['daily-stamina-30']], [30, 1]);
  log.results.concurrentClaim = { staminaItems: daily.materials.stamina, claims: daily.daily.purchases['daily-stamina-30'] };
  log.checks.push('同一份日礼包只发放一次，重新打开后显示已领完');
  await screenshot(second, 'daily-claim');

  for (const page of [first, second]) {
    await page.locator('.navigation [data-action="equipment"]').click();
    await action(page, 'loadouts').click();
  }
  const reserve = (page) => page.locator('[data-action="switch-loadout"][data-id="1"]');
  log.inputs.push('A 和 B 在各自已打开的方案面板选择方案 2');
  await reserve(first).click();
  await dialog(first).waitFor({ state: 'hidden' });
  assert.equal(await reserve(second).isEnabled(), true);
  await reserve(second).click();
  await dialog(second).waitFor({ state: 'hidden' });
  assert.equal((await save(second)).loadout, 1);
  log.checks.push('两个标签页选择同一装备方案后仍在该方案');

  await shopTab(second, 'diamonds');
  await first.locator('.navigation [data-action="campaign"]').click();
  log.inputs.push('A 出战并暂停', 'B 保持在商城并免费领取 330 钻石档');
  await action(first, 'launch').click();
  await arena(first).waitFor();
  await action(first, 'pause').click();
  await first.waitForFunction((name) => JSON.parse(localStorage.getItem(name)).activeBattle?.snapshot.state === 'paused', key);
  const before = (await save(first)).activeBattle;
  await shopOffer(second, 'diamonds-330').click();
  await second.waitForFunction((name) => JSON.parse(localStorage.getItem(name)).shop.diamonds === 720, key);
  assert.deepEqual((await save(second)).activeBattle, before);
  log.checks.push('对局进行期间，另一标签页可领取商品，原检查点完整保留');

  const staleDiscard = await openTab(context, 'stale-discard', { width: 390, height: 844 });
  const staleResume = await openTab(context, 'stale-resume');
  for (const page of [staleDiscard, staleResume]) {
    await action(page, 'resume-battle').waitFor();
    await page.evaluate((profileKey) => {
      window.addEventListener('storage', (event) => {
        if (event.key === profileKey) window.testBattleOwner = JSON.parse(event.newValue)?.activeBattle?.owner;
      });
    }, key);
  }

  log.inputs.push('B 重载后继续原对局并暂停');
  await second.reload();
  const recoverStarted = performance.now();
  await action(second, 'resume-battle').click();
  await arena(second).waitFor();
  const restoreMs = Math.round(performance.now() - recoverStarted);
  await first.getByRole('status').filter({ hasText: '当前行动已在其他标签页更新' }).waitFor();
  await arena(first).waitFor({ state: 'detached' });
  await screenshot(first, 'previous-owner-lobby');
  await action(second, 'pause').click();
  await second.waitForFunction(({ name, previousOwner }) => {
    const battle = JSON.parse(localStorage.getItem(name)).activeBattle;
    return battle?.owner && battle.owner !== previousOwner && battle.snapshot.state === 'paused';
  }, { name: key, previousOwner: before.owner });
  const after = (await save(second)).activeBattle;
  assert.equal(after.id, before.id);
  assert.ok(after.owner !== undefined && after.owner !== before.owner, '继续挑战应转移同一对局的写入权');
  assert.equal(after.snapshot.state, 'paused');
  log.results.recovery = { stage: after.stageId, wave: after.snapshot.wave + 1, ownerChanged: true, restoreMs };
  await screenshot(second, 'new-owner-paused');

  assert.equal(await action(first, 'abandon').count(), 0);
  assert.deepEqual((await save(first)).activeBattle, after);
  log.checks.push('继续挑战保持对局 ID，原标签页失去更新和放弃该检查点的资格');

  log.inputs.push('另外两个标签页保留接管前的提示，分别点击放弃挑战和继续挑战');
  for (const [page, name] of [[staleDiscard, 'discard-battle'], [staleResume, 'resume-battle']]) {
    await page.waitForFunction((owner) => window.testBattleOwner === owner, after.owner);
    await action(page, name).click();
    await page.getByRole('status').filter({ hasText: '当前行动已在其他标签页更新' }).waitFor({ timeout: 5000 });
    await action(page, 'resume-battle').waitFor();
    assert.equal(await arena(page).count(), 0);
    assert.deepEqual((await save(page)).activeBattle, after);
  }
  assert.equal(await arena(second).count(), 1);
  assert.equal(await dialog(second).getByRole('heading').textContent(), '战斗已暂停');
  log.results.staleRecovery = { discardRejected: true, resumeRejected: true, checkpointPreserved: true };
  await screenshot(staleDiscard, 'stale-recovery-rejected');
  log.checks.push('旧续战提示不能放弃或接管其他页已接管的对局，提示更新后可重新选择');

  log.inputs.push('B 确认退出', '新开同源标签页', 'A 重载');
  const baseline = await save(second);
  delete baseline.activeBattle;
  await exitBattle(second);
  await arena(second).waitFor({ state: 'detached' });
  const fresh = await openTab(context, 'C');
  assert.equal(await dialog(fresh).count(), 0);
  assert.deepEqual(await save(fresh), baseline);
  await first.reload();
  await action(first, 'launch').waitFor();
  assert.equal(await dialog(first).count(), 0);
  assert.deepEqual(await save(first), baseline);
  log.checks.push('当前标签页退出后检查点清除，其他标签页重开无续战且余额和领取记录保持');

  log.inputs.push('在禁用 Web Locks API 的独立浏览器环境依次重复领取');
  const withoutLocks = await browser.newContext({ viewport, timezoneId: 'UTC' });
  await withoutLocks.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  const fallbackFirst = await openTab(withoutLocks, 'fallback-A');
  const fallbackSecond = await openTab(withoutLocks, 'fallback-B');
  assert.equal(await fallbackFirst.evaluate(() => typeof navigator.locks), 'undefined');
  log.results.balanceAfterSequentialClaimsWithoutLocks = await checkSequentialClaims(fallbackFirst, fallbackSecond);
  log.checks.push('禁用 Web Locks 后，两个标签页顺序领取仍保留两笔奖励和限领记录');

  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.resources, []);
  log.pass = true;
} catch (error) {
  log.failure = error.stack;
  throw error;
} finally {
  await browser?.close();
  if (server) await new Promise((done) => server.httpServer.close(done));
  if (buildDir) await rm(buildDir, { recursive: true, force: true });
  await writeFile(join(directory, 'run.json'), JSON.stringify(log, null, 2) + '\n');
  console.log(JSON.stringify(log, null, 2));
}
