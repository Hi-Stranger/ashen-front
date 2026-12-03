import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { Battle } from '../src/battle.js';
import { skillById, stages } from '../src/config.js';
import { coreLevelCap } from '../src/core-perks.js';
import { fuseItems, gemAction, tuneCore } from '../src/armory.js';
import { gemAffixKey, gemAffixOptions, gemAffixes } from '../src/gems.js';
import { openProfile, recordBattle, rollItem, stats } from '../src/profile.js';
import { chests, claimLevelPack, claimShopOffer, drawChest, drawsToGuarantee, levelPacks, levelPackStatus, nextLevelPack,
  shopDay, shopQuantity } from '../src/shop.js';

const key = 'ashen-front-profile-v1';
const fresh = () => openProfile({ getItem: () => null }).data;
const skill = { stat: 'power', skill: 'ember' };
const today = new Date(2026, 11, 3, 23, 59);
const tomorrow = new Date(2026, 11, 4);
const lowRoll = () => .01;
const model = fresh();
Object.assign(model.shop, { diamonds: 0, standardKeys: 0, brilliantKeys: 0 });
for (const [id, required] of [['standard', 2], ['brilliant', 3]]) {
  assert.equal(chests[id].odds.reduce((total, drop) => total + drop.weight, 0), 10000);
  assert.equal(drawChest(model, id, 'ten', lowRoll, today).length, 10);
  assert.equal(model.gems.at(-1).quality, required);
  assert.ok(model.gems.slice(-10, -1).every((gem) => gem.quality < required));
  assert.equal(drawsToGuarantee(model, id), 10);
  assert.equal(drawChest(model, id, 'free', lowRoll, today).length, 1);
  assert.equal(drawChest(model, id, 'free', lowRoll, today), '今日额外抽奖次数已用完');
  assert.equal(drawsToGuarantee(model, id), 9);
}
for (const id of ['standard', 'brilliant']) {
  assert.equal(drawChest(model, id, 'free', lowRoll, tomorrow).length, 1);
  assert.equal(drawsToGuarantee(model, id), 8);
}
assert.equal(drawChest(model, 'brilliant', 'single', () => .99, tomorrow).length, 1);
assert.deepEqual([model.gems.at(-1).quality, drawsToGuarantee(model, 'brilliant')], [4, 10]);
assert.equal(drawsToGuarantee(model, 'standard'), 8);
assert.deepEqual([model.shop.diamonds, model.shop.standardKeys, model.shop.brilliantKeys], [0, 0, 0]);
for (let i = 0; i < 10; i += 1) assert.equal(claimShopOffer(model, 'manual', tomorrow), 100);
assert.equal(claimShopOffer(model, 'manual', tomorrow), '今日领取次数已用完');
assert.equal(model.shop.materials.manual, 1000);
assert.equal(shopDay(model.shop, new Date(2026, 11, 5)).purchases.manual, undefined);
const battleResult = { kills: 10, seen: [], state: 'won', hp: 100, maxHP: 100, random: lowRoll };
assert.equal(recordBattle(model, stages[0], battleResult).diamonds, 100);
assert.equal(recordBattle(model, stages[0], battleResult).diamonds, 0);

const free = fresh();
Object.assign(free.shop, { diamonds: 0, coins: 0, standardKeys: 0, brilliantKeys: 0 });
const dailyOffers = [['defense', 1, 20], ['weapon', 10, 2], ['coins-500', 500, 1],
  ['daily-stamina-6', 6, 1], ['daily-brilliantKeys-5', 5, 5], ['daily-forge-30', 30, 10]];
for (const [id, quantity, limit] of dailyOffers) {
  for (let i = 0; i < limit; i += 1) assert.equal(claimShopOffer(free, id, today), quantity);
  assert.equal(claimShopOffer(free, id, today), '今日领取次数已用完');
}
for (const [id, quantity] of dailyOffers) assert.equal(claimShopOffer(free, id, tomorrow), quantity);
assert.equal(claimShopOffer(free, 'diamonds-60', tomorrow), 120);
assert.equal(claimShopOffer(free, 'diamonds-60', tomorrow), 60);
assert.equal(claimShopOffer(free, 'diamonds-330', tomorrow), 600);
assert.equal(free.shop.diamonds, 780);
for (const [stage, rewards] of Object.entries(levelPacks)) {
  assert.match(levelPackStatus(free, stage), /通关/);
  free.cleared[stage] = 1;
  const before = rewards.map(([id]) => shopQuantity(free, id));
  assert.equal(claimLevelPack(free, stage), undefined);
  assert.equal(claimLevelPack(free, stage), '已领取');
  assert.deepEqual(rewards.map(([id], index) => shopQuantity(free, id) - before[index]), rewards.map(([, quantity]) => quantity));
}
assert.equal(free.shop.diamonds, 780);
assert.equal(nextLevelPack(free), undefined);
const legacyPack = fresh();
legacyPack.shop.levelPackBought = true;
legacyPack.cleared = { 1: 1, 5: 1, 10: 1, 15: 1, 20: 1 };
const beforeClaim = structuredClone(legacyPack.shop);
assert.equal(claimLevelPack(legacyPack, 20), '请先领取第1关礼包');
assert.deepEqual(legacyPack.shop, beforeClaim);
assert.equal(claimLevelPack(legacyPack, 15), '已领取');
for (const stage of [1, 5, 10]) assert.equal(claimLevelPack(legacyPack, stage), undefined);
assert.equal(nextLevelPack(legacyPack), '20');

const drops = fresh();
for (const [roll, quality] of [[.9932, 5], [.99385, 6]]) {
  assert.equal(drawChest(drops, 'brilliant', 'single', () => roll, today)[0].item.quality, quality);
}
for (const [roll, id] of [[.995, 'astral'], [.9982, 'crimson'], [.999, 'dusk']]) {
  assert.deepEqual(drawChest(drops, 'brilliant', 'single', () => roll, today), [{ type: 'look', id, duplicate: 0 }]);
  assert.ok(drops.shop.looks[id]);
}
drops.shop.streaks.brilliant = 9;
const guaranteed = drawChest(drops, 'brilliant', 'single', () => .9982, today);
assert.equal(guaranteed[0].duplicate, 1000);
assert.equal(guaranteed[1].item.quality, 3);

const effects = [];
for (const quality of [0, 1, 2, 3, 4, 5, 6]) {
  const p = fresh();
  const normal = rollItem(lowRoll, true, quality, 'head', skill);
  const gear = rollItem(lowRoll, false, 0, 'head');
  p.gear.push(gear);
  p.gems.push(normal);
  gear.sockets.push(normal.id);
  p.equipped.head = gear.id;
  const baseline = fresh();
  baseline.gear.push(gear);
  baseline.equipped.head = gear.id;
  const shot = (profile, id) => {
    const battle = new Battle(stages[0], stats(profile), 1729);
    battle.loadout = { [id]: { level: 1, cooldown: 0, doctrine: '', evolved: false } };
    battle.spawn('drifter', 360, 995);
    let fired;
    battle.fire = (shot) => { fired = shot; };
    battle.step(1 / 60);
    return fired;
  };
  const base = shot(baseline, 'ember');
  const active = shot(p, 'ember');
  const delta = (value, original) => Math.round((value / original - 1) * 100);
  // Gem damage adds percentage points to the same base damage as the gear bonus.
  const damage = Math.round((active.damage - base.damage) / skillById.ember.damage * 100);
  const range = delta(active.radius, base.radius);
  assert.equal(shot(p, 'rime').radius, shot(baseline, 'rime').radius);
  assert.equal(normal.affixes.length, 1);
  effects.push({ quality, damage, range });
}
assert.deepEqual(effects.map(({ damage }) => damage), [4, 8, 12, 16, 20, 24, 28]);
assert.ok(effects.every(({ range }) => range === 0));
const fusion = fresh();
for (let i = 0; i < 3; i += 1) fusion.gems.push(rollItem(lowRoll, true, 3, 'head', skill));
assert.equal(fuseItems(fusion, true, fusion.gems[0].id), undefined);
assert.deepEqual(fusion.gems[0].affixes, gemAffixes(4, skill));
const supreme = fresh();
for (let i = 0; i < 3; i += 1) supreme.gems.push(rollItem(lowRoll, true, 5, 'head', skill));
assert.equal(fuseItems(supreme, true, supreme.gems[0].id), undefined);
assert.deepEqual(supreme.gems[0].affixes, gemAffixes(6, skill));
fusion.shop.materials.reagent = 1;
assert.equal(gemAction(fusion, 'gem-refresh', fusion.gems[0].id), undefined);
assert.notEqual(gemAffixKey(fusion.gems[0].affixes[0]), gemAffixKey(skill));
assert.equal(fusion.shop.materials.reagent, 0);
fusion.shop.coins = 100;
fusion.scrap = 5;
fusion.chips = 1;
assert.equal(tuneCore(fusion, 'ember'), undefined);
assert.deepEqual([fusion.shop.coins, fusion.scrap, fusion.chips], [50, 0, 0]);

const testBattle = (traits = {}, core = {}) => {
  const state = stats(fresh());
  return new Battle(stages[0], { ...state, crit: 0, gemTraits: traits, coreLevels: core }, 1729);
};

const capProfile = fresh();
capProfile.scrap = 2000;
capProfile.coreLevels.ember = 30;
capProfile.coreLevels.arc = 10;
capProfile.chips = 32;
assert.equal(coreLevelCap('ember'), 31);
assert.equal(tuneCore(capProfile, 'ember'), undefined);
assert.equal(capProfile.coreLevels.ember, 31);
assert.equal(tuneCore(capProfile, 'ember'), '已达最高等级');
assert.equal(tuneCore(capProfile, 'arc'), '已达最高等级');
assert.equal(capProfile.chips, 16);

function perkOffer(tier, weapon) {
  const battle = testBattle({}, { ember: tier });
  battle.loadout.ember = { cooldown: 0, ...weapon };
  battle.random = () => 0;
  battle.xp = battle.xpTarget;
  battle.checkLevel();
  return battle;
}
const evolvedEmber = { level: 6, doctrine: '', evolved: true };
const learnedEmber = { level: 1, doctrine: '', evolved: false };
assert.ok(!perkOffer(13, evolvedEmber).offer.some(({ type }) => type === 'overcharge'));
assert.ok(!perkOffer(14, learnedEmber).offer.some(({ type }) => type === 'overcharge'));
assert.ok(!perkOffer(14, { ...evolvedEmber, doctrine: 'wide' }).offer.some(({ type }) => type === 'overcharge'));
assert.ok(perkOffer(14, evolvedEmber).offer.some(({ type }) => type === 'overcharge'));
const freePressure = perkOffer(26, { ...learnedEmber, doctrine: 'wide' });
const beforePressure = freePressure.buildShot(skillById.ember);
freePressure.choose(freePressure.offer.findIndex(({ type }) => type === 'overcharge'));
assert.equal(freePressure.loadout.ember.overcharged, true);
assert.equal(freePressure.loadout.ember.doctrine, 'wide');
const overcharged = freePressure.buildShot(skillById.ember);
assert.equal(overcharged.damage, beforePressure.damage * 1.25);
assert.equal(overcharged.radius, beforePressure.radius * 1.20);
assert.equal(overcharged.directDamage, beforePressure.directDamage);

function emberImpact(tier, roll = .1, immune = false) {
  const battle = testBattle({}, { ember: tier });
  const direct = battle.spawn('drifter', 360, 850);
  const splash = battle.spawn('drifter', 402, 850);
  for (const enemy of [direct, splash]) {
    enemy.hp = enemy.maxHP = 1000;
    if (immune) enemy.spec = { ...enemy.spec, resist: { ...enemy.spec.resist, fire: 0 } };
  }
  battle.random = () => roll;
  battle.blast({ x: direct.x, y: direct.y }, battle.buildShot(skillById.ember), direct.id);
  return { direct, splash };
}
const hitAt17 = emberImpact(17);
assert.ok(hitAt17.direct.hp < hitAt17.splash.hp);
assert.equal(hitAt17.direct.burn, 3);
assert.equal(hitAt17.direct.stun, 0);
assert.equal(emberImpact(18).direct.stun, 1);
assert.equal(emberImpact(18, .25).direct.stun, 0);
assert.equal(emberImpact(18).splash.stun, 0);
assert.equal(emberImpact(21).splash.burn, 0);
assert.equal(emberImpact(22).splash.burn, 2);
const immuneAt30 = emberImpact(30, .1, true);
assert.equal(immuneAt30.direct.hp, 1000);
assert.equal(immuneAt30.splash.burn, 0);
const immuneAt31 = emberImpact(31, .1, true);
assert.ok(immuneAt31.direct.hp < 1000 && immuneAt31.splash.hp < 1000);
assert.equal(immuneAt31.splash.burn, 2);

const legendaryPool = gemAffixOptions(4);
assert.ok(legendaryPool.length > 20);
assert.ok(legendaryPool.some((affix) => affix.trait === 'wall-guard'));
assert.ok(gemAffixOptions(3).every((affix) => !affix.trait));
const fortified = testBattle({ 'wall-armor': 1, 'wall-block': 1, 'wall-guard': 1, 'wall-heal': 1, 'wall-support': 1 });
const threat = fortified.spawn('drifter', 360, 1000);
threat.hp = threat.maxHP = 1000;
threat.damage = 100;
for (let hit = 0; hit < 5; hit += 1) fortified.defenseHit(threat, 1 / 60);
assert.equal(fortified.hp, 680);
assert.ok(threat.hp < 1000);
fortified.hp = 200;
fortified.defenseHit(threat, 1 / 60);
assert.equal(fortified.hp, 110);
assert.ok(fortified.projectiles.some(({ shot }) => shot.skill.id === 'crawler'));
assert.equal(fortified.wallGuardUntil, 4);
fortified.defenseHit(threat, 1 / 60);
assert.equal(fortified.hp, 110);
fortified.hurt(fortified.spawn('alpha', 400, 800), 1e5, skillById.rifle, false);
assert.ok(fortified.hp > 110);

const charged = testBattle({ 'rifle-pierce': 1, 'needle-reset': 1, 'ember-bounce': 1, 'pitch-time': 1 },
  { arc: 2, beam: 6, rime: 6, lance: 10, crawler: 10, needle: 10 });
assert.equal(charged.weaponSpec('lance').range, skillById.lance.range + 200);
assert.equal(charged.weaponSpec('crawler').burnTime, 1.5);
assert.equal(charged.projectilePierce(charged.buildShot(skillById.rime)), 2);
assert.equal(charged.projectilePierce(charged.buildShot(skillById.rifle)), 2);
assert.ok(charged.buildShot(skillById.pitch).duration > skillById.pitch.duration);
charged.loadout.rifle.cooldown = 1;
const target = charged.spawn('drifter', 700, 990);
charged.hurt(target, 1e5, skillById.needle, false);
assert.equal(charged.loadout.rifle.cooldown, .96);
const arcTarget = charged.spawn('drifter', 700, 800);
charged.hurt(arcTarget, 1e5, skillById.arc, false);
assert.equal(charged.zones.at(-1).life, 1);
charged.fire(charged.buildShot(skillById.ember), target, [target], 1 / 60);
const shell = charged.projectiles.at(-1);
Object.assign(shell, { x: 714, y: 700, vx: 400, vy: -100 });
charged.updateProjectiles(1 / 60);
assert.deepEqual([shell.x, shell.vx, shell.bounces], [720, -400, 0]);

const url = process.env.ASHEN_TEST_URL ?? 'http://127.0.0.1:4173/';
const directory = resolve(process.env.ASHEN_TEST_OUT ?? 'docs/playtest/shop');
const viewport = { width: 390, height: 844 };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
const log = { viewport, input: 'touch', browser: browser.version(), effects, actions: [], screenshots: [], errors: [], resources: [] };
const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const watch = (tab) => {
  tab.on('pageerror', (error) => log.errors.push(error.message));
  tab.on('console', (message) => { if (message.type() === 'error') log.errors.push(message.text()); });
  tab.on('response', (response) => { if (response.status() >= 400) log.resources.push(response.url()); });
  tab.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText;
    if (reason !== 'net::ERR_ABORTED') log.resources.push(`${request.url()} ${reason}`);
  });
};
watch(page);
const button = (action, id, method) => page.locator(`[data-action="${action}"]${id === undefined ? '' : `[data-id="${id}"]`}${method ? `[data-method="${method}"]` : ''}`).filter({ visible: true });
const tap = async (action, id, method) => {
  await button(action, id, method).first().tap();
  log.actions.push([action, id, method].filter(Boolean).join(' '));
};
const save = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
const close = () => tap('close');
const nav = (id) => page.locator(`.navigation [data-action="${id}"]`).tap();
const scrollShop = (id) => page.locator(`#shop-${id}`).evaluate((section) => section.scrollIntoView({ block: 'start' }));
const shot = async (tab, name) => {
  await tab.locator('img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
  assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await tab.screenshot({ path: join(directory, name + '.jpg'), type: 'jpeg', quality: 90 });
  log.screenshots.push({ name, viewport: tab.viewportSize() });
};

async function checkShopNavigation(tab) {
  assert.equal(await tab.locator('.page-store nav').count(), 1);
  assert.equal(await tab.locator('.shop-tabs button').count(), 3);
  assert.equal(await tab.locator('.shop-hero + .shop-catalog').count(), 1);
  assert.equal(await tab.locator('#shop-pack select').count(), 0);
  const shopTabs = tab.locator('.shop-tabs');
  const [shopDock, mainDock] = await Promise.all([shopTabs.boundingBox(), tab.locator('.navigation').boundingBox()]);
  assert.ok(Math.abs(shopDock.y + shopDock.height - mainDock.y) <= 1);
  assert.equal(shopDock.width, mainDock.width);
  await tab.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  assert.equal((await shopTabs.boundingBox()).y, shopDock.y);
  const lastOffer = await tab.locator('#shop-alloy [data-action="buy-supply"]').last().boundingBox();
  assert.ok(lastOffer.y + lastOffer.height <= shopDock.y);
  await tab.evaluate(() => window.scrollTo(0, 0));
}

await mkdir(directory, { recursive: true });
try {
  await page.addInitScript((key) => {
    Math.random = () => window.shopTestRoll ?? .01;
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ currencyResetReceived: true, scrap: 0, shop: { diamonds: 0, standardKeys: 0, brilliantKeys: 0 } }));
    }
  }, key);
  await page.goto(url);
  const entering = performance.now();
  await nav('store');
  log.shopVisibleMs = Math.round(performance.now() - entering);
  await checkShopNavigation(page);
  await shot(page, 'chests-390');
  assert.equal(await button('shop-pack', '1').textContent(), '通关第1关后解锁');
  assert.ok(await button('shop-draw', 'brilliant', 'ten').isEnabled());
  await tap('shop-odds', 'standard');
  assert.match(await page.locator('dialog').textContent(), /普通随机宝石 ×160%/);
  await page.locator('dialog [data-action="shop-odds"][data-id="brilliant"]').tap();
  assert.match(await page.locator('dialog').textContent(), /至尊随机宝石 ×10\.02%/);
  await shot(page, 'brilliant-odds-390');
  await close();
  await tap('shop-draw', 'standard', 'free');
  const firstDraw = await save();
  assert.equal(firstDraw.gems.length, 1);
  assert.equal(await page.locator('#app').getAttribute('data-page'), 'chest');
  assert.equal(await page.locator('.chest-room-actions button').count(), 2);
  assert.equal(await page.locator('dialog').count(), 0);
  await tap('shop-back');
  assert.ok(await button('shop-draw', 'standard', 'free').isDisabled());
  await tap('shop-draw', 'standard', 'single');
  assert.equal((await save()).shop.standardKeys, firstDraw.shop.standardKeys);
  assert.equal(await page.locator('dialog').count(), 0);
  assert.equal(await button('shop-reward-gem').count(), 1);
  await tap('shop-draw', 'standard', 'ten');
  assert.equal((await save()).shop.diamonds, firstDraw.shop.diamonds);
  assert.equal(await button('shop-reward-gem').count(), 10);
  assert.equal((await save()).gems[9].quality, 2);
  assert.equal(await page.locator('dialog').count(), 0);
  await shot(page, 'ten-draw-390');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#app').getAttribute('data-page'), 'store');
  await nav('equipment');
  assert.equal(await page.locator('.bag-grid button').count(), 12);

  // Load an older gem and a level-clear fixture through the real save format.
  await page.evaluate(({ key, skill }) => {
    const data = JSON.parse(localStorage.getItem(key));
    for (const stage of [1, 5, 10, 15]) data.cleared[stage] = 1;
    data.intel = 12;
    data.coreLevels.arc = 1;
    data.gems.push({ id: 'legacy-legendary', gem: true, slot: 'head', locked: true, level: 0, quality: 4,
      affixes: [{ ...skill, value: .38 }, { stat: 'area', value: -.12 }] });
    data.gems.push({ id: 'legacy-excellent', gem: true, slot: 'head', level: 0, quality: 2,
      affixes: [{ ...skill, value: .12 }, { stat: 'area', skill: skill.skill, value: -.06 }] });
    localStorage.setItem(key, JSON.stringify(data));
  }, { key, skill });
  await page.reload();
  await nav('store');
  assert.ok(await button('shop-draw', 'standard', 'free').isDisabled());
  await scrollShop('pack');
  for (const [stage, next] of [['1', '5'], ['5', '10'], ['10', '15']]) {
    assert.equal(await button('shop-pack').count(), 1);
    assert.ok(await button('shop-pack', stage).isEnabled());
    assert.equal(await button('shop-pack', next).count(), 0);
    await tap('shop-pack', stage);
    await tap('shop-pack-confirm', stage);
    assert.equal((await save()).shop.levelPacks[stage], true);
    assert.equal(await button('shop-pack', next).count(), 1);
  }
  assert.ok(await button('shop-pack', '15').isEnabled());
  await shot(page, 'level-pack-390');
  await page.locator('[data-context="pack"][data-id="reagent"]').tap();
  assert.match(await page.locator('dialog').textContent(), /焕新试剂/);
  await shot(page, 'item-390');
  await close();
  const beforeFifteen = (await save()).shop;
  await tap('shop-pack', '15');
  await tap('shop-pack-confirm', '15');
  const pack = (await save()).shop;
  assert.deepEqual([pack.diamonds, pack.brilliantKeys, pack.coins, pack.materials.reagent],
    [beforeFifteen.diamonds, beforeFifteen.brilliantKeys + 10, beforeFifteen.coins + 5000, beforeFifteen.materials.reagent + 3]);
  assert.equal(await button('shop-pack', '15').count(), 0);
  assert.equal(await button('shop-pack', '20').textContent(), '通关第20关后解锁');
  await scrollShop('materials');
  await shot(page, 'materials-390');
  for (const [id, amount] of [['blueprint', 10], ['manual', 100], ['recruit', 1], ['defense', 1], ['supplement', 1], ['construction', 10], ['powder', 1], ['weapon', 10]]) {
    await tap('shop-offer', id);
    await tap('shop-offer-confirm', id);
    assert.equal((await save()).shop.materials[id], amount);
  }
  const beforeCoins = (await save()).shop.coins;
  await scrollShop('coins');
  await tap('shop-offer', 'coins-500');
  await tap('shop-offer-confirm', 'coins-500');
  assert.equal((await save()).shop.coins, beforeCoins + 500);
  assert.ok(await button('shop-offer', 'coins-500').isDisabled());
  await scrollShop('alloy');
  const beforeParts = (await save()).parts;
  await tap('buy-supply', 'parts');
  assert.equal((await save()).parts, beforeParts + 5);
  assert.equal((await save()).scrap, 0);
  await tap('shop-tab', 'diamonds');
  assert.equal(await page.locator('.shop-diamond-grid article').count(), 6);
  await shot(page, 'diamonds-390');
  for (const lifetimeTotal of [120, 180]) {
    await tap('shop-offer', 'diamonds-60');
    await tap('shop-offer-confirm', 'diamonds-60');
    assert.equal((await save()).shop.diamonds, lifetimeTotal);
  }
  await tap('shop-tab', 'special');
  assert.equal(await page.locator('.shop-special-grid article').count(), 12);
  await shot(page, 'special-390');
  for (const [id, item, quantity] of [['daily-stamina-6', 'stamina', 6], ['daily-forge-30', 'forge', 30], ['daily-reagent-6', 'reagent', 6]]) {
    const before = (await save()).shop.materials[item] ?? 0;
    await tap('shop-offer', id);
    await tap('shop-offer-confirm', id);
    assert.equal((await save()).shop.materials[item], before + quantity);
  }
  assert.equal((await save()).shop.diamonds, 180);
  await nav('equipment');
  await tap('bag-tab', 'parts');
  assert.equal(await page.locator('.bag-shop-materials button').count(), 14);
  await tap('bag-tab', 'gems');
  await tap('gem', 'legacy-legendary');
  assert.match(await page.locator('dialog .gem-effects').textContent(), /\+20%/);
  assert.doesNotMatch(await page.locator('dialog .gem-effects').textContent(), /范围|−/);
  assert.equal(await page.locator('dialog .gem-lock').getAttribute('aria-pressed'), 'true');
  await shot(page, 'legendary-390');
  await tap('gem-lock', 'legacy-legendary');
  await tap('reroll-preview', 'legacy-legendary');
  await tap('gem-wishes', 'legacy-legendary');
  const wishes = page.locator('.gem-wish-list input');
  assert.equal(await wishes.count(), legendaryPool.length);
  for (let i = 0; i < 20; i += 1) await wishes.nth(i).check();
  await wishes.nth(20).click();
  assert.ok(!(await wishes.nth(20).isChecked()));
  assert.equal(await page.locator('#gem-wish-count').textContent(), '20/20');
  await tap('gem-wishes-reset', 'legacy-legendary');
  await page.locator('input[value="attack"]').check();
  await shot(page, 'affix-settings-390');
  await tap('gem-wishes-confirm', 'legacy-legendary');
  assert.deepEqual((await save()).gemWishes, ['attack']);
  await tap('gem-reroll', 'legacy-legendary');
  assert.match(await page.locator('dialog .modal-toast').textContent(), /洗出关注词条/);
  assert.equal((await save()).gems.find((gem) => gem.id === 'legacy-legendary').affixes[0].trait, 'attack');
  await close();
  const lower = (await save()).gems.find((gem) => gem.id === 'legacy-excellent');
  assert.deepEqual(lower.affixes, gemAffixes(2, skill));
  await tap('gem', lower.id);
  assert.match(await page.locator('dialog .gem-effects').textContent(), /\+12%/);
  assert.doesNotMatch(await page.locator('dialog .gem-effects').textContent(), /范围|−/);
  await shot(page, 'excellent-390');
  await close();
  await nav('core');
  await tap('core-skill', 'arc');
  assert.equal(await page.locator('.core-skill-readout li').count(), 3);
  assert.match(await page.locator('.core-skill-readout').textContent(), /100 手册/);
  await tap('core-tune', 'arc');
  assert.equal((await save()).coreLevels.arc, 2);
  assert.equal((await save()).shop.materials.manual, 0);
  assert.equal(await page.locator('.core-perk-active').count(), 1);
  for (const delta of await page.locator('.core-delta').all()) {
    assert.ok(await delta.evaluate((node) => node.scrollWidth <= node.clientWidth));
  }
  await shot(page, 'core-arc-390');
  await close();
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.coreLevels.ember = 21;
    data.chips = 11;
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  await nav('core');
  await tap('core-skill', 'ember');
  assert.match(await page.locator('dialog .core-detail').textContent(), /21 \/ 31/);
  assert.match(await page.locator('dialog .core-skill-readout').textContent(), /直击伤害.*爆炸伤害/s);
  assert.match(await page.locator('dialog .core-perk-list').textContent(), /14 级.*18 级.*22 级.*26 级.*31 级/s);
  assert.match(await page.locator('dialog dl > div').filter({ hasText: '爆炸灼烧' }).locator('.core-delta').textContent(), /\+2/);
  await shot(page, 'core-ember-390');
  await tap('core-tune', 'ember');
  assert.equal((await save()).coreLevels.ember, 22);
  assert.equal((await save()).chips, 0);
  assert.equal(await page.locator('.core-perk-active').count(), 3);
  await close();
  await page.reload();
  await nav('store');
  await scrollShop('pack');
  assert.equal((await save()).shop.levelPacks[15], true);
  assert.equal(await button('shop-pack', '20').textContent(), '通关第20关后解锁');
  assert.match(await page.locator('#shop-materials').textContent(), /每日限领 1\/10/);
  await tap('shop-tab', 'diamonds');
  assert.equal(await page.locator('.shop-first-bonus').count(), 5);
  await tap('shop-tab', 'resources');
  await page.evaluate(() => { window.shopTestRoll = .95; });
  await tap('shop-draw', 'brilliant', 'single');
  const gemButton = button('shop-reward-gem');
  const rewardId = await gemButton.getAttribute('data-id');
  assert.match(await gemButton.getAttribute('aria-label'), /完美宝石/);
  const rewarded = (await save()).gems.length;
  await shot(page, 'brilliant-draw-390');
  await tap('shop-reward-gem', rewardId);
  const peek = page.locator('dialog.shop-gem-peek');
  assert.match(await peek.textContent(), /部位.*品质完美.*数量1.*宝石效果/s);
  assert.equal(await peek.locator('button').count(), 1);
  assert.doesNotMatch(await peek.textContent(), /镶嵌|洗练|合成/);
  await shot(page, 'draw-gem-detail-390');
  await page.touchscreen.tap(5, 5);
  assert.equal(await peek.count(), 0);
  assert.equal(await gemButton.getAttribute('data-id'), rewardId);
  assert.equal((await save()).gems.length, rewarded);
  await page.evaluate(() => { window.shopTestRoll = .99385; });
  await tap('shop-draw', 'brilliant', 'single');
  assert.match(await button('shop-reward-gem').getAttribute('aria-label'), /至尊宝石/);
  await page.evaluate(() => { window.shopTestRoll = .995; });
  await tap('shop-draw', 'brilliant', 'single');
  await tap('shop-look', 'astral');
  await tap('core-skin', 'astral');
  await close();
  assert.match(await page.locator('.reactor-hero').getAttribute('src'), /reactor-astral\.webp$/);
  await nav('store');
  await page.evaluate(() => { window.shopTestRoll = .999; });
  await tap('shop-draw', 'brilliant', 'single');
  await tap('shop-look', 'dusk');
  await tap('skin', 'dusk');
  await close();
  assert.match(await page.locator('.scout-hero').getAttribute('src'), /scout-dusk\.webp$/);
  await page.waitForLoadState('networkidle');
  await page.reload();
  assert.equal((await save()).shop.looks.dusk, true);
  const battleSkin = page.waitForResponse((response) => response.url().endsWith('/scout-battle-dusk.webp'));
  await tap('launch');
  await page.locator('#arena[data-renderer]').waitFor();
  assert.ok((await battleSkin).ok());
  log.battleOutfit = await page.locator('#arena').getAttribute('data-renderer');

  for (const viewport of [{ width: 320, height: 720 }, { width: 1440, height: 900 }]) {
    const tab = await browser.newPage({ viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
    watch(tab);
    await tab.goto(url);
    await tab.locator('.navigation [data-action="store"]').click();
    await checkShopNavigation(tab);
    await shot(tab, `chests-${viewport.width}`);
    if (viewport.width === 320) {
      await tab.locator('[data-action="shop-draw"][data-id="brilliant"][data-method="ten"]').tap();
      assert.equal(await tab.locator('#app').getAttribute('data-page'), 'chest');
      await shot(tab, 'ten-draw-320');
      await tab.locator('[data-action="shop-back"]').tap();
    }
    await tab.close();
  }
  const resetPage = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  watch(resetPage);
  await resetPage.goto(url);
  await resetPage.evaluate((key) => {
    const stored = JSON.parse(localStorage.getItem(key));
    Object.assign(stored, { xp: 280, unlocked: 12, cleared: { 1: 3, 5: 2 }, muted: true, speed: 2,
      gems: [{ id: 'reset-test-gem', gem: true, slot: null, quality: 0, level: 0, affixes: [{ stat: 'power', value: .09 }] }] });
    stored.shop.levelPacks = { 1: true, 5: true };
    localStorage.setItem(key, JSON.stringify(stored));
    localStorage.setItem('ashen-reset-unrelated-test', 'keep');
  }, key);
  await resetPage.reload();
  await resetPage.locator('[data-action="settings"]').tap();
  await resetPage.locator('[data-action="reset-save"]').tap();
  await shot(resetPage, 'reset-save-390');
  await resetPage.getByRole('button', { name: '取消', exact: true }).tap();
  const readResetSave = () => resetPage.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  assert.equal((await readResetSave()).unlocked, 12);
  assert.equal((await readResetSave()).shop.levelPacks[5], true);
  await resetPage.locator('[data-action="reset-save"]').tap();
  await Promise.all([resetPage.waitForEvent('load'), resetPage.locator('[data-action="confirm-reset-save"]').tap()]);
  await resetPage.locator('.mission-id').waitFor();
  const reset = await readResetSave();
  assert.equal(reset.unlocked, 1);
  assert.deepEqual([reset.cleared, reset.gems, reset.shop.levelPacks, reset.muted, reset.speed], [{}, [], {}, false, 1]);
  assert.equal(await resetPage.evaluate(() => localStorage.getItem('ashen-reset-unrelated-test')), 'keep');
  log.actions.push('取消重置保留存档 · 确认重置回到第 1 关');
  await resetPage.close();
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.resources, []);
  console.log('免费商城、保底、关卡礼包、七档宝石、外观换装及旧存档通过验收。');
} finally {
  await writeFile(join(directory, 'run.json'), JSON.stringify(log, null, 2));
  await browser.close();
}
