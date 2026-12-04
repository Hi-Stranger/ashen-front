import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';

const key = 'ashen-front-profile-v1';
const directory = resolve(process.env.ASHEN_TEST_OUT ?? 'docs/playtest/battle-recovery');
const buildDir = await mkdtemp(join(tmpdir(), 'ashen-lifecycle-'));
const log = { build: 'Vite production build', pass: false, cases: {}, frames: [], errors: [], resources: [] };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const dialog = (page) => page.locator('dialog[open]');
const heading = (page, name) => dialog(page).getByRole('heading', { name, exact: true });
const recovery = (page, action) => dialog(page).locator(`[data-action="${action}-battle"]`);
const save = (page) => page.evaluate((name) => JSON.parse(localStorage.getItem(name)), key);
const storage = (page) => page.evaluate((name) => localStorage.getItem(name), key);
let server;
let browser;

async function shot(page, name) {
  const file = name + '.jpg';
  await page.screenshot({ path: join(directory, file), type: 'jpeg', quality: 88 });
  log.frames.push({ file, viewport: page.viewportSize() });
}

async function nextSeed(page, seed) {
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
}

async function playing(page, seed) {
  const arena = page.locator('#arena[data-renderer]');
  await arena.waitFor();
  assert.equal(await arena.getAttribute('data-renderer'), 'webgl');
  assert.equal(await arena.getAttribute('data-seed'), String(seed));
  assert.equal(await page.locator('.battle-heading strong').textContent(), '1. 边境检查站');
  assert.equal(await page.locator('#wave').textContent(), '波次 1 / 20');
  assert.equal(await page.getByRole('progressbar', { name: '当前波刷怪进度' }).getAttribute('max'), '16');
}

function observe(page, label) {
  page.on('pageerror', (error) => log.errors.push({ label, error: error.message }));
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) log.errors.push({ label, type: msg.type(), message: msg.text() });
  });
  page.on('requestfailed', (request) => {
    log.resources.push({ label, url: request.url(), error: request.failure().errorText });
  });
  page.on('response', (response) => {
    if (response.status() >= 400) log.resources.push({ label, url: response.url(), status: response.status() });
  });
}

async function setup(label, viewport, seed, mobile) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  const run = log.cases[label] = { viewport, seed, renderer: 'webgl', inputs: [], checks: [] };
  const test = { context, page, run, mobile };
  observe(page, label);
  const url = server.resolvedUrls.local[0];
  const started = performance.now();
  await page.goto(url);
  await button(page, '开始战斗').waitFor();
  run.startupMs = Math.round(performance.now() - started);
  const initial = await save(page);
  assert.equal(initial.unlocked, 1);
  assert.equal(initial.attempts, 0);
  assert.equal(initial.wins, 0);
  assert.equal(initial.stamina, 30);
  assert.equal(initial.gear.length, 6);
  const difficulty = page.getByRole('group', { name: '主线难度' });
  const elite = difficulty.getByText('精英', { exact: true });
  const milestones = page.getByRole('list', { name: '本关达成记录' });
  assert.equal((await difficulty.locator('[aria-current="true"]').textContent()).trim(), '普通');
  assert.equal(await difficulty.locator('svg').count(), 2);
  assert.deepEqual(await milestones.locator('li > span').allTextContents(), ['成功通关', '50% 血量通关', '完美通关']);
  assert.match(await milestones.innerText(), /生命 ≥ 50%/);
  assert.match(await milestones.innerText(), /生命 ≥ 85%/);
  assert.equal(await milestones.locator('.achieved').count(), 0);
  run.inputs.push('精英', '成功通关', '50% 血量通关', '完美通关');
  for (const entry of [elite, ...await milestones.locator('li').all()]) {
    await (mobile ? entry.tap() : entry.click());
    assert.equal(await dialog(page).count(), 0);
    assert.equal(await page.locator('#arena').count(), 0);
    assert.deepEqual(await save(page), initial);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  run.checks.push('普通标记保持选中，点精英和三档达成记录后没有弹窗、出战或存档变化');
  await shot(page, mobile ? 'lobby-mobile' : 'lobby-desktop');
  test.tap = async (name) => {
    run.inputs.push(name);
    const locator = button(test.page, name);
    await (mobile ? locator.tap() : locator.click());
  };
  await test.tap('游戏设置');
  await test.tap('2×');
  await test.tap('关闭');
  test.baseline = await save(page);
  assert.equal(test.baseline.speed, 2);
  await nextSeed(page, seed);
  const deploy = performance.now();
  await test.tap('开始战斗');
  await playing(page, seed);
  run.deploymentMs = Math.round(performance.now() - deploy);
  return test;
}

async function battleHud(page) {
  return page.evaluate(() => {
    const read = (selector) => document.querySelector(selector).textContent;
    return {
      stage: read('.battle-heading strong'),
      timer: read('#timer'),
      wave: read('#wave'),
      hp: read('#hp-value'),
      level: read('#lv-value'),
      xp: read('#xp-value'),
      kills: read('#side-kills'),
      spawnIndex: document.querySelector('#wave-bar').value,
      loadout: [...document.querySelectorAll('#run-skills button')].map((slot) => slot.ariaLabel),
    };
  });
}

async function reopen(test, label) {
  const url = test.page.url();
  await test.page.close();
  test.page = await test.context.newPage();
  observe(test.page, label);
  await test.page.goto(url);
}

async function recoveryPrompt(page) {
  await heading(page, '继续上一次挑战？').waitFor();
  assert.equal(await page.locator('#arena').count(), 0);
  assert.equal(await dialog(page).locator('[data-action="close"]').count(), 0);
  assert.equal(await recovery(page, 'resume').evaluate((node) => document.activeElement === node), true);
  const stored = await storage(page);
  await page.keyboard.press('Escape');
  assert.equal(await heading(page, '继续上一次挑战？').isVisible(), true);
  assert.equal(await storage(page), stored);
}

async function returnToBattle(test) {
  const { page, run, mobile } = test;
  run.inputs.push('继续上一次挑战');
  const started = performance.now();
  const resume = recovery(page, 'resume');
  await (mobile ? resume.tap() : resume.click());
  const arena = page.locator('#arena[data-renderer]');
  await arena.waitFor();
  assert.equal(await arena.getAttribute('data-renderer'), 'webgl');
  assert.equal(await arena.getAttribute('data-seed'), String(run.seed));
  return Math.round(performance.now() - started);
}

async function lobbyWithoutRecovery(page) {
  await button(page, '开始战斗').waitFor();
  assert.equal(await dialog(page).count(), 0);
  assert.equal(await page.locator('#arena').count(), 0);
  assert.equal(Boolean((await save(page)).activeBattle), false);
}

async function restorePlaying(test) {
  const { page, run } = test;
  const before = await battleHud(page);
  assert.notEqual(before.timer, '00:00');
  run.inputs.push('实战中刷新', 'Escape（继续挑战提示）');
  await page.reload();
  await recoveryPrompt(page);
  assert.equal((await save(page)).activeBattle.snapshot.state, 'playing');
  await shot(page, 'recovery-prompt-desktop');
  const restoreMs = await returnToBattle(test);
  const after = await battleHud(page);
  const seconds = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  assert.ok(Math.abs(seconds(after.timer) - seconds(before.timer)) <= 1);
  for (const id of ['stage', 'wave', 'hp', 'level', 'loadout']) assert.deepEqual(after[id], before[id]);
  assert.equal(await dialog(page).count(), 0);
  run.recovery = { playing: { before, after, restoreMs } };
  run.checks.push('战斗中刷新后在大厅恢复原关卡，保留种子、计时、波次、生命和技能');
  await shot(page, 'recovery-playing-desktop');
}

async function restoreChoice(test) {
  const { page, run, mobile } = test;
  const choices = () => dialog(page).locator('.choice').allTextContents();
  const before = { hud: await battleHud(page), choices: await choices() };
  assert.ok(before.hud.loadout.length > 1);
  assert.notEqual(before.hud.wave, '波次 1 / 20');
  if (mobile) {
    const [hp, maxHP] = before.hud.hp.split(' / ').map(Number);
    assert.ok(hp > 0 && hp < maxHP);
  }
  assert.equal(before.choices.length, 3);
  run.inputs.push('待选强化时刷新', 'Escape（继续挑战提示）');
  await page.reload();
  await recoveryPrompt(page);
  assert.equal((await save(page)).activeBattle.snapshot.state, 'selecting');
  const restoreMs = await returnToBattle(test);
  await heading(page, '选择战术强化').waitFor();
  const after = { hud: await battleHud(page), choices: await choices() };
  assert.deepEqual(after, before);
  run.recovery ??= {};
  run.recovery.selecting = { ...after, restoreMs };
  run.checks.push('待选强化刷新后恢复完整 HUD、已学技能与原选项顺序');
  await shot(page, mobile ? 'recovery-damaged-choices-mobile' : 'recovery-choices-desktop');
}

async function playThroughChoices(test, choices = [], reloadChoice) {
  const { page, run } = test;
  const deadline = performance.now() + 170_000;
  const heading = dialog(page).locator('h2');
  let count = 0;
  while (performance.now() < deadline) {
    await heading.waitFor({ timeout: Math.min(30_000, Math.max(1, deadline - performance.now())) });
    const title = await heading.textContent();
    if (title !== '选择战术强化') return title;
    assert.equal(await dialog(page).locator('.choice').count(), 3);
    run.firstUpgrade ??= await page.locator('#timer').textContent();
    if (count + 1 === reloadChoice) await restoreChoice(test);
    const index = choices[count] ?? 0;
    const choice = dialog(page).locator('.choice').nth(index);
    const label = (await choice.innerText()).replace(/\s+/g, ' ').trim();
    run.inputs.push({ choice: ++count, position: index + 1, label });
    await (run.viewport.width < 400 ? choice.tap() : choice.click());
    await heading.waitFor({ state: 'hidden' });
  }
  throw new Error('战斗超过测试时限');
}

async function recordResult(test, title) {
  const { page, run } = test;
  await heading(page, title).waitFor();
  run.result = title;
  run.timer = await page.locator('#timer').textContent();
  run.stars = await dialog(page).locator('.result-stars .lit').count();
  run.resultNote = await dialog(page).locator('.result-note').textContent();
  run.rewards = (await dialog(page).locator('.result-rewards span').allTextContents()).map((line) => line.trim());
}

async function failFirstVictoryWrite(page) {
  await page.addInitScript((profileKey) => {
    const failed = 'lifecycle-settlement-write-failed';
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === profileKey && !sessionStorage.getItem(failed)) {
        const next = JSON.parse(value);
        if (next.wins === 1 && !next.activeBattle) {
          original.call(sessionStorage, failed, '1');
          throw new DOMException('Test: settlement write failed', 'QuotaExceededError');
        }
      }
      return original.call(this, name, value);
    };
  }, key);
}

async function restoreFailedVictory(test) {
  const { page, run, baseline } = test;
  await heading(page, '战斗尚未结算').waitFor();
  const { activeBattle, ...unsettled } = await save(page);
  assert.equal(activeBattle.snapshot.state, 'won');
  assert.equal(activeBattle.snapshot.kills, 556);
  assert.deepEqual(unsettled, baseline);
  await shot(page, 'recovery-settlement-error-desktop');
  run.inputs.push('结算写入失败后刷新', 'Escape（继续挑战提示）');
  await page.reload();
  await recoveryPrompt(page);
  assert.match(await dialog(page).locator('.modal-note').textContent(), /待结算/);
  run.recovery.pendingSettlement = { restoreMs: await returnToBattle(test), kills: activeBattle.snapshot.kills };
  await heading(page, '防线守住了').waitFor();
  run.checks.push('首次胜利结算写入失败时保留最终快照，刷新继续后仅结算一次');
}

async function once(test) {
  const { page, run } = test;
  const data = await storage(page);
  await page.waitForTimeout(1800);
  assert.equal(await storage(page), data);
  run.checks.push('结算界面保持 1800ms 后完整存档一致');
  return JSON.parse(data);
}

function delta(before, after) {
  return {
    attempts: after.attempts - before.attempts, wins: after.wins - before.wins,
    kills: after.kills - before.kills, scrap: after.scrap - before.scrap,
    intel: after.intel - before.intel, xp: after.xp - before.xp,
    parts: after.parts - before.parts, chips: after.chips - before.chips,
    diamonds: after.shop.diamonds - before.shop.diamonds,
    blueprints: (after.shop.materials.weapon ?? 0) - (before.shop.materials.weapon ?? 0),
    coins: after.shop.coins - before.shop.coins,
    gear: after.gear.length - before.gear.length, gems: after.gems.length - before.gems.length,
  };
}

try {
  await mkdir(directory, { recursive: true });
  await build({ build: { outDir: buildDir, emptyOutDir: true } });
  server = await preview({ build: { outDir: buildDir }, preview: { host: '127.0.0.1', port: 0 } });
  log.url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  log.browser = browser.version();

  const loss = await setup('defeat', { width: 390, height: 844 }, 6, true);
  assert.equal(await playThroughChoices(loss, [1, 2, 0, 2], 4), '防线失守');
  await recordResult(loss, '防线失守');
  await shot(loss.page, 'defeat-mobile');
  const lost = await once(loss);
  loss.run.delta = delta(loss.baseline, lost);
  const killed = Number(loss.run.resultNote.match(/击败 (\d+) 名敌人/)[1]);
  assert.deepEqual(loss.run.delta, { attempts: 1, wins: 0, kills: killed,
    scrap: Math.floor(killed * 1.3), intel: 0, xp: Math.floor(killed * .65),
    parts: 0, chips: 0, diamonds: 0, blueprints: 0, coins: 0, gear: 0, gems: 0 });
  assert.deepEqual(lost.cleared, {});
  assert.equal(lost.unlocked, 1);
  assert.equal(lost.stamina, 30);
  assert.equal(Boolean(lost.activeBattle), false);
  await nextSeed(loss.page, 7);
  await loss.tap('再试一次');
  await playing(loss.page, 7);
  await loss.page.waitForFunction(() => document.querySelector('#timer')?.textContent !== '00:00');
  const { activeBattle, ...retrying } = await save(loss.page);
  assert.equal(activeBattle.stageId, 1);
  assert.equal(activeBattle.snapshot.seed, 7);
  assert.deepEqual(retrying, lost);
  loss.run.inputs.push('关闭标签页后重新打开', 'Escape（继续挑战提示）');
  await reopen(loss, 'defeat');
  await recoveryPrompt(loss.page);
  await shot(loss.page, 'recovery-prompt-mobile');
  loss.run.inputs.push('放弃上一次挑战');
  await recovery(loss.page, 'discard').tap();
  await lobbyWithoutRecovery(loss.page);
  assert.deepEqual(await save(loss.page), lost);
  loss.run.inputs.push('放弃后刷新');
  await loss.page.reload();
  await lobbyWithoutRecovery(loss.page);
  assert.deepEqual(await save(loss.page), lost);
  loss.run.checks.push('关闭标签页再打开后提示续战，选择放弃后刷新不再提示且没有额外结算');
  await nextSeed(loss.page, 8);
  await loss.tap('开始战斗');
  await playing(loss.page, 8);
  await loss.tap('暂停');
  await loss.tap('退出行动');
  await shot(loss.page, 'confirm-exit-mobile');
  await loss.tap('确认退出');
  await lobbyWithoutRecovery(loss.page);
  await loss.page.reload();
  await lobbyWithoutRecovery(loss.page);
  assert.deepEqual(await save(loss.page), lost);
  loss.run.checks.push('失败进度未解锁第二关，重试启动同一关，退出并重载后存档等于失败结算时');
  await loss.context.close();

  const victory = await setup('victory', { width: 1440, height: 900 }, 1, false);
  await victory.page.waitForFunction(() => document.querySelector('#timer')?.textContent !== '00:00');
  victory.run.inputs.push('Escape');
  await victory.page.keyboard.press('Escape');
  await victory.page.getByRole('heading', { name: '战斗已暂停' }).waitFor();
  const timer = victory.page.locator('#timer');
  const frozen = await timer.textContent();
  await shot(victory.page, 'paused-desktop');
  await victory.page.waitForTimeout(1300);
  assert.equal(await timer.textContent(), frozen);
  victory.run.inputs.push('Escape');
  await victory.page.keyboard.press('Escape');
  await dialog(victory.page).waitFor({ state: 'hidden' });
  await victory.page.waitForFunction((value) => document.querySelector('#timer')?.textContent !== value, frozen);
  victory.run.checks.push('暂停计时冻结，恢复后计时继续');
  await shot(victory.page, 'resumed-desktop');
  await failFirstVictoryWrite(victory.page);
  await restorePlaying(victory);
  victory.run.frameStats = await victory.page.evaluate(() => new Promise((resolveFrameStats) => {
    let previous;
    const samples = [];
    function sample(time) {
      if (previous !== undefined) samples.push(time - previous);
      previous = time;
      if (samples.length < 60) requestAnimationFrame(sample);
      else {
        samples.sort((a, b) => a - b);
        resolveFrameStats({ samples: samples.length, p50Ms: samples[30], p95Ms: samples[57] });
      }
    }
    requestAnimationFrame(sample);
  }));
  assert.equal(await playThroughChoices(victory, [], 2), '战斗尚未结算');
  await restoreFailedVictory(victory);
  await recordResult(victory, '防线守住了');
  await shot(victory.page, 'victory-desktop');
  const won = await once(victory);
  victory.run.delta = delta(victory.baseline, won);
  assert.deepEqual(victory.run.delta, { attempts: 1, wins: 1, kills: 556, scrap: 180,
    intel: 1, xp: 66, parts: 3, chips: 2, diamonds: 100, blueprints: 65, coins: 460, gear: 1, gems: 1 });
  assert.equal(won.cleared[1], 3);
  assert.equal(won.unlocked, 2);
  assert.equal(won.stamina, 25);
  assert.equal(Boolean(won.activeBattle), false);
  const settledPage = await victory.context.newPage();
  observe(settledPage, 'victory');
  victory.run.inputs.push('胜利结算界面打开同源新标签页');
  await settledPage.goto(victory.page.url());
  await lobbyWithoutRecovery(settledPage);
  assert.deepEqual(await save(settledPage), won);
  await settledPage.close();
  await victory.tap('返回指挥部');
  assert.deepEqual(await save(victory.page), won);
  assert.equal(await victory.page.getByRole('list', { name: '本关达成记录' }).locator('.achieved').count(), 3);
  await shot(victory.page, 'milestones-desktop');
  await victory.page.reload();
  await lobbyWithoutRecovery(victory.page);
  assert.deepEqual(await save(victory.page), won);
  await victory.tap('战役地图');
  await victory.page.locator('[data-action="stage"][data-id="2"]').click();
  victory.run.inputs.push('战役地图第 2 关');
  assert.equal(await dialog(victory.page).getByRole('button', { name: '开始战斗', exact: true }).isEnabled(), true);
  await shot(victory.page, 'reload-unlocked-desktop');
  victory.run.checks.push('返回指挥部并重载后完整存档等于胜利结算时，战役地图可选第 2 关');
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

