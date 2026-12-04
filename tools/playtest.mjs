import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const url = process.env.ASHEN_TEST_URL ?? 'http://127.0.0.1:4173/';
const directory = resolve(process.env.ASHEN_TEST_OUT ?? 'docs/playtest');
const key = 'ashen-front-profile-v1';
const browser = await chromium.launch({
  channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'],
});
await mkdir(directory, { recursive: true });
const log = { url, browser: browser.version(), actions: [], frames: [], errors: [], resources: [] };

function track(page, label) {
  page.on('pageerror', (error) => log.errors.push({ label, error: error.message }));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') log.errors.push({ label, error: message.text() });
  });
  page.on('requestfailed', (request) => log.resources.push({ request: request.url(), reason: request.failure().errorText }));
  page.on('response', (response) => {
    if (response.status() >= 400) log.resources.push({ request: response.url(), reason: response.status() });
  });
}

async function shot(page, name, fullPage = false) {
  await page.locator('img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
  await page.screenshot({ path: join(directory, name + '.jpg'), type: 'jpeg', quality: 89, fullPage });
  log.frames.push({ file: name + '.jpg', viewport: page.viewportSize(), ...(fullPage && { fullPage }) });
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const readSave = (page) => page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)), key);
const opened = (page) => page.locator('dialog[open]');

async function checkCombatControls(page, mobile = false) {
  const action = (locator) => mobile ? locator.tap() : locator.click();
  const battlefield = await page.locator('.battlefield').boundingBox();
  if (mobile) {
    assert.deepEqual(battlefield, { x: 0, y: 0, ...page.viewportSize() });
    assert.deepEqual(await page.locator('#arena canvas').boundingBox(), battlefield);
  }
  const speed = button(page, '切换战斗速度');
  const damage = button(page, '伤害统计');
  const enemies = button(page, '丧尸情报');
  const rifle = button(page, '哨戒步枪 Lv.1');
  assert.equal(await rifle.locator('b').textContent(), '哨戒步枪');
  assert.match(await rifle.locator('.skill-portrait').getAttribute('src'), /skills\/rifle\.webp$/);
  const [speedBox, damageBox, enemiesBox, rifleBox] = await Promise.all([speed, damage, enemies, rifle].map((node) => node.boundingBox()));
  assert.ok(speedBox.x < battlefield.x + battlefield.width / 4);
  assert.ok(speedBox.y < damageBox.y && damageBox.y < enemiesBox.y);
  assert.ok(rifleBox.x > battlefield.x + battlefield.width * .75);
  assert.equal(await page.locator('#run-skills .empty-slot').count(), 5);
  await action(speed);
  assert.equal(await speed.textContent(), '1×');
  await action(speed);
  assert.equal(await speed.textContent(), '1.5×');
  await action(speed);
  assert.equal(await speed.textContent(), '2×');
  await action(damage);
  assert.equal(await damage.getAttribute('aria-expanded'), 'true');
  await page.waitForFunction(() => Number(document.querySelector('#damage-values .damage-total strong')?.textContent) > 0);
  if (mobile) await shot(page, 'damage-mobile');
  await action(button(page, '首领'));
  assert.equal(await page.locator('#damage-values .damage-total strong').textContent(), '0');
  await action(button(page, '其他'));
  assert.ok(Number(await page.locator('#damage-values .damage-total strong').textContent()) > 0);
  await action(button(page, '关闭伤害统计'));
  assert.equal(await damage.getAttribute('aria-expanded'), 'false');
  await action(enemies);
  const overview = opened(page);
  await overview.getByRole('heading', { name: '战场情报' }).waitFor();
  const time = await page.locator('#timer').textContent();
  assert.ok(await overview.locator('.overview-card img').count() > 0);
  if (mobile) await shot(page, 'enemy-overview-mobile');
  await action(overview.getByRole('button', { name: '技能详情' }));
  assert.equal(await overview.locator('.overview-card').count(), 1);
  await page.waitForTimeout(600);
  assert.equal(await page.locator('#timer').textContent(), time);
  await action(overview.getByRole('button', { name: '继续防守' }));
  await action(rifle);
  const rangePreview = page.locator('#range-preview');
  await rangePreview.waitFor();
  assert.match(await rangePreview.locator('strong').textContent(), /有效范围/);
  await action(rangePreview.getByRole('button', { name: '技能详情' }));
  assert.equal(await overview.locator('.overview-card.inspected').getAttribute('data-skill'), 'rifle');
  assert.match(await overview.locator('.overview-card.inspected .skill-trigger').textContent(), /画面下方 90%/);
  await page.keyboard.press('Escape');
  await overview.waitFor({ state: 'hidden' });
  await action(rifle);
  await rangePreview.waitFor({ state: 'hidden' });
  log.actions.push({ label: mobile ? 'mobile' : 'desktop', verified: '倍率循环、开局五个空槽、实时伤害和筛选、丧尸与技能详情、暂停与恢复' });
}

async function waitForResult(page, label, capture) {
  const deadline = Date.now() + (capture ? 155_000 : 80_000);
  let inputs = 0;
  const bossWaves = new Set();
  while (Date.now() < deadline) {
    if (!await opened(page).isVisible()) {
      if (capture && await page.locator('#boss-hud').isVisible()) {
        const wave = Number(await page.locator('#boss-hud').getAttribute('data-wave'));
        assert.ok([10, 15, 20].includes(wave), `首领出现于第 ${wave} 波`);
        if (!bossWaves.has(wave)) {
          bossWaves.add(wave);
          const level = await page.locator('#lv-value').textContent();
          log.actions.push({ label, bossWave: wave, level, timer: await page.locator('#timer').textContent() });
          await shot(page, wave === 10 ? 'boss-desktop' : `boss-${wave}-desktop`);
        }
      }
      await page.waitForTimeout(115);
      continue;
    }
    const title = await opened(page).locator('h2').textContent();
    if (title !== '选择战术强化') {
      if (capture) assert.deepEqual([...bossWaves], [10, 15, 20]);
      log.actions.push({ label, result: title, inputs });
      return title;
    }
    const options = await opened(page).locator('.choice').allTextContents();
    assert.equal(options.length, 3);
    if (!inputs && capture) await shot(page, 'upgrade-desktop');
    const priority = label === 'mobile' ? 0 : options.findIndex((entry) => /烈焰地带|白霜阵列|旋涡炮|磁轨长钉|余烬榴弹/.test(entry));
    const choice = Math.max(0, priority);
    const learning = options[choice].includes('新技能');
    const emptySlots = page.locator('#run-skills .empty-slot');
    const previousSlots = learning ? await emptySlots.count() : 0;
    log.actions.push({ label, upgrade: inputs + 1, selection: options[choice].replace(/\s+/g, ' ').trim() });
    if (label === 'mobile') await page.locator('.choice').nth(choice).tap();
    else await page.keyboard.press(String(choice + 1));
    if (learning) {
      assert.equal(await emptySlots.count(), previousSlots - 1);
      if (capture && previousSlots === 5) await shot(page, 'learned-skill-desktop');
    }
    inputs++;
    await page.waitForTimeout(110);
  }
  throw new Error('战斗没有在测试预算内结束');
}

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  track(desktop, 'desktop');
  const boot = Date.now();
  await desktop.goto(url);
  await button(desktop, '开始战斗').waitFor();
  log.actions.push({ label: 'desktop', startupMs: Date.now() - boot });
  await shot(desktop, 'campaign-desktop');
  await button(desktop, '战役地图').click();
  assert.equal(await desktop.locator('.boss-schedule').textContent(), '10 / 15 / 20 波');
  await button(desktop, '灰港工业带 ASH HARBOR').click();
  assert.equal(await opened(desktop).getByRole('button', { name: '尚未解锁' }).isDisabled(), true);
  await button(desktop, '外围封锁区 OUTER PERIMETER').click();
  await button(desktop, '关闭').click();
  await button(desktop, '基地').click();
  await desktop.locator('[data-action=upgrade][data-id=firepower]').click();
  assert.equal((await readSave(desktop)).upgrades.firepower, 1);
  await shot(desktop, 'facilities-desktop');
  await button(desktop, '战斗').click();
  await button(desktop, '游戏设置').click();
  await shot(desktop, 'settings-desktop');
  await button(desktop, '2×').click();
  await button(desktop, '关闭').click();
  // Match the pre-redesign run and keep its compatible first-clear crystal.
  await desktop.evaluate((seed) => {
    const randomValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array && values.length === 1) {
        crypto.getRandomValues = randomValues;
        values[0] = seed;
        return values;
      }
      return randomValues(values);
    };
  }, 1050923446);
  const deploy = Date.now();
  await button(desktop, '开始战斗').click();
  await desktop.locator('#arena[data-renderer]').waitFor();
  assert.equal(await desktop.locator('#wave').textContent(), '波次 1 / 20');
  assert.equal(await desktop.locator('#arena').getAttribute('data-renderer'), 'webgl');
  log.actions.push({ label: 'desktop', launchMs: Date.now() - deploy, seed: await desktop.locator('#arena').getAttribute('data-seed'), renderer: 'webgl' });
  await desktop.waitForTimeout(600);
  await desktop.keyboard.press('Escape');
  await desktop.getByRole('heading', { name: '战斗已暂停' }).waitFor();
  const frozen = await desktop.locator('#timer').textContent();
  await desktop.waitForTimeout(950);
  assert.equal(await desktop.locator('#timer').textContent(), frozen);
  await desktop.keyboard.press('Escape');
  await opened(desktop).waitFor({ state: 'hidden' });
  await desktop.waitForTimeout(950);
  await shot(desktop, 'battle-desktop');
  await checkCombatControls(desktop);
  const frameStats = await desktop.evaluate(() => new Promise((done) => {
    let previous;
    const samples = [];
    function poll(time) {
      if (previous !== undefined) samples.push(time - previous);
      previous = time;
      if (samples.length < 60) requestAnimationFrame(poll);
      else {
        const sorted = samples.sort((a, b) => a - b);
        done({ p50: sorted[30], p95: sorted[57], samples: sorted.length });
      }
    }
    requestAnimationFrame(poll);
  }));
  log.actions.push({ label: 'desktop', frameStats });
  assert.equal(await waitForResult(desktop, 'desktop', true), '防线守住了');
  assert.equal(await opened(desktop).locator('.result-loot img').count(), 2);
  await shot(desktop, 'victory-desktop');
  await button(desktop, '返回指挥部').click();
  const won = await readSave(desktop);
  assert.equal(won.unlocked, 2);
  assert.equal(won.gear.length, 7);
  assert.equal(won.gems.length, 1);
  const droppedGear = won.gear.at(-1);
  await button(desktop, '角色').click();
  assert.equal(await desktop.locator('.equipment-slots img').count(), 6);
  assert.equal(await desktop.locator('.gems-list .loot-card img').count(), 1);
  await desktop.locator('[data-action="bag-tab"][data-id="gear"]').click();
  await desktop.locator(`.loot-list [data-id="${droppedGear.id}"]`).click();
  await opened(desktop).getByRole('button', { name: '装备', exact: true }).click();
  await button(desktop, '镶嵌').click();
  const equipped = await readSave(desktop);
  assert.equal(equipped.gear.find(({ id }) => id === droppedGear.id).sockets[0], equipped.gems[0].id);
  assert.equal(equipped.equipped[droppedGear.slot], droppedGear.id);
  assert.equal(await opened(desktop).locator('.socket-installed img').count(), 1);
  await shot(desktop, 'item-desktop');
  await button(desktop, '关闭').click();
  await button(desktop, '宝石').click();
  await shot(desktop, 'inventory-desktop');
  await desktop.locator('.gems-list .loot-card').first().click();
  assert.equal(await opened(desktop).locator('.item-head img').count(), 1);
  await button(desktop, '关闭').click();
  await button(desktop, '基地').click();
  await button(desktop, '档案').click();
  await desktop.locator('[data-action=claim][data-id=first]').click();
  await desktop.locator('[data-action=archive-tab][data-id=enemies]').click();
  assert.equal(await desktop.locator('.bestiary img').count(), equipped.seen.length);
  await shot(desktop, 'archive-desktop');
  await desktop.locator('[data-action=archive-tab][data-id=achievements]').click();
  await shot(desktop, 'achievements-desktop');
  await desktop.reload();
  assert.ok((await readSave(desktop)).claimed.includes('first'));
  assert.equal(await desktop.locator('.tabletop-title h1').textContent(), '废弃收费口');
  log.actions.push({ label: 'desktop', verified: '胜利、入库、装备、镶嵌、成就领取、刷新恢复进度' });
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  track(mobile, 'mobile');
  await mobile.goto(url);
  await button(mobile, '开始战斗').waitFor();
  await shot(mobile, 'campaign-mobile');
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await button(mobile, '角色').tap();
  await shot(mobile, 'inventory-mobile');
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await button(mobile, '战斗').tap();
  await mobile.evaluate(({ storageKey }) => {
    localStorage.setItem(storageKey, JSON.stringify({ unlocked: 30, speed: 2 }));
  }, { storageKey: key });
  await mobile.reload();
  await button(mobile, '开始战斗').tap();
  await mobile.locator('#arena[data-renderer]').waitFor();
  log.actions.push({ label: 'mobile', seed: await mobile.locator('#arena').getAttribute('data-seed'), renderer: await mobile.locator('#arena').getAttribute('data-renderer'), precondition: '解锁第 30 关的一阶初始装备存档' });
  await mobile.waitForTimeout(1750);
  await shot(mobile, 'battle-mobile');
  await checkCombatControls(mobile, true);
  assert.equal(await waitForResult(mobile, 'mobile', false), '防线失守');
  await shot(mobile, 'defeat-mobile');
  const lost = await readSave(mobile);
  assert.equal(lost.attempts, 1);
  assert.equal(lost.wins, 0);
  await button(mobile, '再试一次').tap();
  await mobile.locator('#arena[data-renderer]').waitFor();
  await button(mobile, '暂停').tap();
  await button(mobile, '退出行动').tap();
  await button(mobile, '确认退出').tap();
  await button(mobile, '战役地图').waitFor();
  assert.equal((await readSave(mobile)).attempts, 1);
  log.actions.push({ label: 'mobile', verified: '触控进入、失败结算、重试、暂停后退出、未结算行动' });
  await mobile.close();

  const sectors = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  track(sectors, 'sectors');
  await sectors.addInitScript((storageKey) => {
    localStorage.setItem(storageKey, JSON.stringify({ unlocked: 30, speed: 2 }));
  }, key);
  await sectors.goto(url);
  for (let i = 1; i <= 5; i++) {
    const region = String(i).padStart(2, '0');
    await button(sectors, '战役地图').click();
    await sectors.locator(`[data-action="region"][data-id="${region}"]`).click();
    const terrainRequest = sectors.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith(`/art/sector-${i}.webp`));
    await opened(sectors).getByRole('button', { name: '开始战斗', exact: true }).click();
    const terrain = await terrainRequest;
    assert.ok(terrain.ok(), `区域 ${region} 地图加载失败`);
    const arena = sectors.locator('#arena[data-renderer="webgl"]');
    await arena.waitFor();
    await sectors.waitForFunction(() => document.querySelector('#timer')?.textContent === '00:02');
    const file = `sector-${i}.jpg`;
    await arena.screenshot({ path: join(directory, file), type: 'jpeg', quality: 87 });
    log.frames.push({ file, viewport: sectors.viewportSize(), crop: 'arena' });
    log.actions.push({ label: 'sectors', region, terrain: terrain.status(), seed: await arena.getAttribute('data-seed') });
    await sectors.keyboard.press('Escape');
    await button(sectors, '退出行动').click();
    await button(sectors, '确认退出').click();
    await button(sectors, '战役地图').waitFor();
  }
  await sectors.close();

  const inventory = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  track(inventory, 'inventory');
  await inventory.addInitScript((storageKey) => {
    const slots = ['head', 'chest', 'legs', 'arms', 'hands', 'feet'];
    const affixes = [{ stat: 'power', value: .09 }, { stat: 'health', value: .12 }];
    localStorage.setItem(storageKey, JSON.stringify({
      gear: slots.map((slot, i) => ({ id: slot, gem: false, slot, quality: i % 5, level: i, affixes, socket: null })),
      gems: Array.from({ length: 5 }, (_, quality) => ({
        id: 'gem-' + quality, gem: true, slot: quality ? 'head' : null, quality, level: 0, affixes,
      })),
      equipped: Object.fromEntries(slots.map((slot) => [slot, slot])),
    }));
  }, key);
  await inventory.goto(url);
  await button(inventory, '角色').click();
  const crystals = await inventory.locator('.gems-list img').evaluateAll((images) => images.map((image) => image.src));
  assert.equal(new Set(crystals).size, 5);
  await shot(inventory, 'inventory-all-tiers', true);
  const gear = inventory.locator('.equipment-slots [data-id="head"]');
  for (const [width, height] of [[820, 1180], [390, 844], [320, 660]]) {
    await inventory.setViewportSize({ width, height });
    const fits = () => inventory.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    for (const section of ['战斗', '基地', '档案', '商城', '核心', '角色']) {
      await button(inventory, section).click();
      assert.ok(await fits(), `${width}px 宽度下「${section}」出现横向溢出`);
    }
    if (width === 390) await shot(inventory, 'inventory-loaded-mobile', true);
    await gear.click();
    assert.ok(await opened(inventory).locator('.gear-socket-note').isVisible());
    assert.equal(await opened(inventory).locator('.gem-option').count(), 0);
    await button(inventory, '关闭').click();
    assert.ok(await gear.evaluate((node) => node === document.activeElement));
    await inventory.locator('[data-action="bag-tab"][data-id="gear"]').click();
    const bagGear = inventory.locator('.loot-list [data-id="head"]');
    await bagGear.click();
    await inventory.locator('.gem-option[data-id="gem-4"]').click();
    assert.match(await inventory.locator('.gem-option[aria-pressed="true"] img').getAttribute('src'), /gem-4\.webp$/);
    await button(inventory, '镶嵌').click();
    assert.match(await opened(inventory).locator('.socket-installed img').getAttribute('src'), /gem-4\.webp$/);
    assert.ok(await fits());
    if (width === 390) await shot(inventory, 'item-mobile');
    await button(inventory, '拆卸').click();
    assert.equal(await inventory.locator('.gem-option').count(), 5);
    await button(inventory, '关闭').click();
    assert.ok(await bagGear.evaluate((node) => node === document.activeElement));
    await inventory.locator('[data-action="bag-tab"][data-id="gems"]').click();
    log.actions.push({ label: 'inventory', viewport: { width, height }, verified: '五个菜单和档案、五档宝石、预览切换、镶嵌与拆卸、焦点恢复' });
  }
  await inventory.close();

  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.resources, []);
  log.pass = true;
} finally {
  await browser.close();
  await writeFile(join(directory, 'run.json'), JSON.stringify(log, null, 2) + '\n');
  console.log(JSON.stringify(log, null, 2));
}
