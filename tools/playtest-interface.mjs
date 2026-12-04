import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const url = process.env.ASHEN_TEST_URL ?? 'http://127.0.0.1:4173/';
const output = resolve(process.env.ASHEN_TEST_OUT ?? 'docs/playtest/interface-layout');
const saveKey = 'ashen-front-profile-v1';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
const log = { browser: browser.version(), screenshots: [], inputs: [], resources: [], errors: [] };
await mkdir(output, { recursive: true });

async function newPage(width, height, mobile) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => log.errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) log.resources.push({ url: response.url(), status: response.status() });
  });
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') log.resources.push({ url: request.url(), error: request.failure()?.errorText });
  });
  await page.goto(url);
  return page;
}

async function shot(page, name) {
  const viewport = page.viewportSize();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} 有横向溢出`);
  await page.locator('img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
  const file = `${name}-${viewport.width}.jpg`;
  await page.screenshot({ path: join(output, file), type: 'jpeg', quality: 90 });
  log.screenshots.push({ file, viewport });
}

function action(page, name) {
  return page.locator(`[data-action="${name}"]`);
}

async function press(page, locator, name) {
  if (page.viewportSize().width <= 390) await locator.tap();
  else await locator.click();
  log.inputs.push({ name, viewport: page.viewportSize() });
}

async function lobby(page) {
  const dock = page.locator('.navigation');
  assert.deepEqual((await dock.locator('button').allTextContents()).map((text) => text.trim()), ['商城', '角色', '战斗', '核心', '基地']);
  const passive = page.locator('.lobby-shortcuts .lobby-entry, .lobby-rail span.lobby-entry, .tabletop-deploy span.lobby-entry');
  assert.deepEqual((await passive.allTextContents()).map((text) => text.trim()), ['排行榜', '好友邀请', '小游戏', '公告', '密藏之匣', '影映观礼', '里程碑', '月卡', '首充', '巡逻车']);
  for (const entry of await passive.all()) {
    const box = await entry.boundingBox();
    assert.ok(box && box.y + box.height <= page.viewportSize().height && box.x >= 0 && box.x + box.width <= page.viewportSize().width);
    await press(page, entry, `展示入口 ${await entry.textContent()}`);
    assert.equal(await page.locator('dialog[open]').count(), 0);
  }
  await shot(page, 'lobby');
}

try {
  const compact = await newPage(320, 700, true);
  await lobby(compact);
  await press(compact, compact.locator('.navigation [data-action="research"]'), '窄屏基地');
  const compactDock = await compact.locator('.navigation').boundingBox();
  for (const entry of await compact.locator('.base-building strong').all()) {
    const box = await entry.boundingBox();
    assert.ok(box && box.y + box.height <= compactDock.y, '基地入口遮挡于窄屏主导航');
  }
  await shot(compact, 'base');
  const page = await newPage(390, 844, true);
  await lobby(page);
  const desktop = await newPage(1440, 900, false);
  await lobby(desktop);
  await compact.close();
  await desktop.close();

  const nav = (id) => press(page, page.locator(`.navigation [data-action="${id}"]`), id);
  await nav('equipment');
  assert.equal(await page.locator('.scout-equipment > button').count(), 6);
  await shot(page, 'character');
  await press(page, action(page, 'rifle-info'), '枪械研发');
  await shot(page, 'rifle');
  await press(page, action(page, 'rifle-back'), '返回角色');
  await press(page, action(page, 'workbench-open'), '装备锻造');
  await shot(page, 'workbench');
  await press(page, action(page, 'workbench-back'), '返回角色');
  await nav('core');
  assert.equal(await page.locator('.core-skills button').count(), 11);
  await shot(page, 'core');
  await nav('research');
  assert.deepEqual(await page.locator('.base-building strong').allTextContents(), ['研究所', '防线', '历练大厅', '食堂', '排行榜', '酒馆']);
  await shot(page, 'base');
  await press(page, action(page, 'base-lab'), '研究所');
  await page.getByRole('heading', { name: '前线档案' }).waitFor();
  assert.equal(await page.locator('[data-action="archive-tab"][data-id="enemies"]').getAttribute('aria-pressed'), 'true');
  await nav('store');
  const dailyDeals = page.locator('.shop-tabs').getByRole('button', { name: '每日特惠' });
  await shot(page, 'store');
  await press(page, dailyDeals, '每日特惠');
  assert.equal(await page.locator('.shop-deal').count(), 4);
  assert.equal(await page.locator('.shop-deal .shop-video').getAttribute('aria-disabled'), 'true');
  await shot(page, 'daily-deals');
  await nav('campaign');
  await press(page, action(page, 'route'), '战役地图');
  await press(page, page.locator('dialog[open] [data-action="close"]'), '关闭地图');

  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00'));
  await press(page, action(page, 'ad-treasure'), '观影宝藏');
  await press(page, action(page, 'ad-treasure-watch'), '尝试观看视频');
  const promo = page.locator('dialog.rewarded-ad');
  await promo.waitFor();
  await page.waitForFunction(() => document.querySelector('.rewarded-ad video')?.currentTime > 0.6);
  await shot(page, 'rewarded-video');
  await press(page, promo.getByRole('button', { name: '关闭视频' }), '提前关闭视频');
  const chances = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).shop.daily.draws['viewing-treasure'] ?? 0, saveKey);
  assert.equal(await chances(), 0);
  await press(page, action(page, 'ad-treasure-watch'), '完整观看视频');
  await promo.waitFor({ state: 'detached', timeout: 28000 });
  await page.getByText('今日已获得 1 / 5 次', { exact: true }).waitFor();
  assert.equal(await chances(), 1);
  await page.reload();
  await press(page, action(page, 'ad-treasure'), '重载后查看次数');
  await page.getByText('今日已获得 1 / 5 次', { exact: true }).waitFor();
  await shot(page, 'viewing-treasure');
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.shop.daily.draws['viewing-treasure'] = 5;
    localStorage.setItem(key, JSON.stringify(data));
  }, saveKey);
  await page.reload();
  await press(page, action(page, 'ad-treasure'), '检查当日上限');
  assert.ok(await action(page, 'ad-treasure-watch').isDisabled());
  await page.clock.setFixedTime(new Date('2026-12-05T12:00:00'));
  await page.reload();
  await press(page, action(page, 'ad-treasure'), '检查次日恢复');
  await page.getByText('今日已获得 0 / 5 次', { exact: true }).waitFor();
  await press(page, page.locator('dialog[open] [data-action="close"]'), '关闭观影宝藏');

  await press(page, action(page, 'launch'), '开始战斗');
  await page.locator('#arena[data-renderer]').waitFor();
  log.combat = await page.evaluate(async () => {
    const start = performance.now();
    let frames = 0;
    await new Promise((done) => {
      function frame(now) {
        frames++;
        if (now - start >= 1400) done();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    return { renderer: document.querySelector('#arena').dataset.renderer, frameRate: Math.round(frames / (performance.now() - start) * 1000) };
  });
  await shot(page, 'combat');
  assert.match(await page.locator('#battle-fps').textContent(), /^\d+ FPS$/);
  await press(page, action(page, 'pause'), '暂停');
  await page.getByRole('heading', { name: '战斗已暂停' }).waitFor();
  await press(page, action(page, 'resume'), '继续战斗');
  await page.locator('#timer').waitFor();
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.resources, []);
} finally {
  await writeFile(join(output, 'run.json'), JSON.stringify(log, null, 2));
  await browser.close();
}
