import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { Battle } from '../src/battle.js';
import { skillById, stages } from '../src/config.js';
import { coreLevelCap } from '../src/core-perks.js';
import { fuseItems, gemAction, tuneCore } from '../src/armory.js';
import { gemAffixKey, gemAffixOptions, gemAffixes, gemAffixText } from '../src/gems.js';
import { advanceOutfit, openProfile, outfitCopies, outfitStars, recordBattle, rollItem, stats } from '../src/profile.js';
import { outfitList } from '../src/appearances.js';
import { chestGuaranteeHint, chests, claimLevelPack, claimShopOffer, drawChest, drawRewardedChest, drawsToGuarantee, levelPacks, levelPackStatus, nextLevelPack,
  shopDay, shopQuantity } from '../src/shop.js';

const key = 'ashen-front-profile-v1';
const fresh = () => openProfile({ getItem: () => null }).data;
const skill = { stat: 'power', skill: 'ember' };
const today = new Date(2026, 11, 3, 23, 59);
const tomorrow = new Date(2026, 11, 4);
const lowRoll = () => .01;
const model = fresh();
for (const [id, item, required, diamondCost] of [['standard', 'standardKeys', 2, 500], ['brilliant', 'brilliantKeys', 3, 2500]]) {
  assert.equal(chests[id].odds.reduce((total, drop) => total + drop.weight, 0), 10000);
  model.shop.diamonds = diamondCost - 1;
  const before = structuredClone(model);
  assert.equal(drawChest(model, id, 'free', lowRoll), '抽奖方式无效');
  assert.match(drawChest(model, id, 'single', lowRoll), /钥匙不足/);
  assert.equal(drawChest(model, id, 'ten', lowRoll), '钻石不足');
  assert.deepEqual(model, before);
  model.shop.diamonds += 1;
  assert.equal(drawChest(model, id, 'ten', lowRoll).length, 10);
  assert.equal(model.shop.diamonds, 0);
  assert.equal(model.gems.at(-1).quality, required);
  assert.ok(model.gems.slice(-10, -1).every((gem) => gem.quality < required));
  assert.equal(drawsToGuarantee(model, id), 10);
  model.shop[item] = 11;
  model.shop.diamonds = diamondCost;
  assert.equal(drawChest(model, id, 'ten', lowRoll).length, 10);
  assert.deepEqual([model.shop[item], model.shop.diamonds], [1, diamondCost]);
  assert.equal(drawChest(model, id, 'single', lowRoll).length, 1);
  assert.equal(model.shop[item], 0);
  assert.equal(drawsToGuarantee(model, id), 9);
}
for (let i = 0; i < 99; i += 1) assert.equal(claimShopOffer(model, 'manual', tomorrow), 100);
assert.equal(claimShopOffer(model, 'manual', tomorrow), '今日领取次数已用完');
assert.equal(model.shop.materials.manual, 9900);
assert.equal(shopDay(model.shop, new Date(2026, 11, 5)).purchases.manual, undefined);
const battleResult = { kills: 10, seen: [], state: 'won', hp: 100, maxHP: 100, random: lowRoll };
assert.equal(recordBattle(model, stages[0], battleResult).diamonds, 100);
assert.equal(recordBattle(model, stages[0], battleResult).diamonds, 0);

const free = fresh();
Object.assign(free.shop, { diamonds: 0, coins: 0, standardKeys: 0, brilliantKeys: 0 });
const materialClaims = [['defense', 1, 99], ['weapon', 10, 99], ['regularReagent', 10, 99]];
for (const [id, quantity, limit] of materialClaims) {
  for (let i = 0; i < limit; i += 1) assert.equal(claimShopOffer(free, id, today), quantity);
  assert.equal(claimShopOffer(free, id, today), '今日领取次数已用完');
}
for (const [id, quantity] of materialClaims) assert.equal(claimShopOffer(free, id, tomorrow), quantity);
const dailyPacks = [
  ['stamina', 6, 1], ['coins', 200, 1], ['stamina', 30, 1], ['reagent', 6, 2],
  ['brilliantKeys', 2, 5], ['brilliantKeys', 5, 5], ['forge', 30, 10], ['construction', 50, 2],
  ['supplement', 50, 2], ['blueprint', 50, 2], ['manual', 600, 2], ['coins', 12000, 5],
];
const daily = fresh();
for (const [item, quantity, limit] of dailyPacks) {
  const id = `daily-${item}-${quantity}`;
  const adCompleted = id === 'daily-stamina-6';
  const before = shopQuantity(daily, item);
  assert.equal(daily.shop.daily.purchases[id], undefined);
  for (let i = 0; i < limit; i += 1) assert.equal(claimShopOffer(daily, id, today, adCompleted), quantity);
  assert.equal(claimShopOffer(daily, id, today, adCompleted), '今日领取次数已用完');
  assert.equal(daily.shop.daily.purchases[id], limit);
  assert.equal(shopQuantity(daily, item), before + limit * quantity);
}
assert.equal(daily.shop.diamonds, 0);
for (const [item, quantity] of dailyPacks) {
  const id = `daily-${item}-${quantity}`;
  assert.equal(claimShopOffer(daily, id, tomorrow, id === 'daily-stamina-6'), quantity);
  assert.equal(daily.shop.daily.purchases[id], 1);
}
const rewarded = fresh();
for (const [id, quantity] of [['coins-500', 500], ['daily-stamina-6', 6]]) {
  const before = structuredClone(rewarded);
  assert.match(claimShopOffer(rewarded, id, today), /请完整观看/);
  assert.deepEqual(rewarded, before);
  assert.equal(claimShopOffer(rewarded, id, today, true), quantity);
  assert.equal(claimShopOffer(rewarded, id, today, true), '今日领取次数已用完');
}
for (const id of ['standard', 'brilliant']) {
  assert.equal(drawRewardedChest(rewarded, id, today, lowRoll).length, 1);
  assert.equal(drawsToGuarantee(rewarded, id), 9);
  assert.equal(drawRewardedChest(rewarded, id, today, lowRoll), '今日视频抽取次数已用完');
}
for (const [id, quantity] of [['coins-500', 500], ['daily-stamina-6', 6]]) {
  assert.equal(claimShopOffer(rewarded, id, tomorrow, true), quantity);
}
assert.equal(drawRewardedChest(rewarded, 'standard', tomorrow, lowRoll).length, 1);
assert.deepEqual([rewarded.shop.standardKeys, rewarded.shop.brilliantKeys, rewarded.shop.diamonds], [0, 0, 0]);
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
drops.shop.brilliantKeys = 6 + outfitList.length;
for (const [roll, quality] of [[.99, 4], [.9932, 5], [.99385, 6]]) {
  assert.equal(drawChest(drops, 'brilliant', 'single', () => roll)[0].item.quality, quality);
}
for (const [roll, id] of [[.995, 'astral'], [.9982, 'crimson']]) {
  assert.deepEqual(drawChest(drops, 'brilliant', 'single', () => roll), [{ type: 'look', id, duplicate: 0 }]);
  assert.ok(drops.shop.looks[id]);
}
drops.shop.streaks.brilliant = 9;
const guaranteed = drawChest(drops, 'brilliant', 'single', () => .9982);
assert.equal(guaranteed[0].duplicate, 1000);
assert.equal(guaranteed[1].item.quality, 3);

for (const [index, [id]] of outfitList.entries()) {
  const rolls = [.999, (index + .5) / outfitList.length];
  assert.deepEqual(drawChest(drops, 'brilliant', 'single', () => rolls.shift() ?? lowRoll())[0], { type: 'outfit', id });
  assert.equal(outfitCopies(drops, id), 1);
}
const oldOutfit = openProfile({ getItem: () => JSON.stringify({ skin: 'dusk', shop: { looks: { dusk: true } } }) }).data;
assert.equal(outfitStars(oldOutfit, 'dusk'), 1);
assert.equal(outfitCopies(oldOutfit, 'dusk'), 0);
const upgrade = fresh();
assert.equal(advanceOutfit(upgrade, 'arc', true), '材料不足');
upgrade.shop.brilliantKeys = 6;
for (let i = 0; i < 6; i += 1) drawChest(upgrade, 'brilliant', 'single', () => .999);
assert.equal(upgrade.shop.coins, 0);
assert.equal(outfitStars(upgrade, 'arc'), 0);
assert.equal(advanceOutfit(upgrade, 'arc', true), undefined);
for (let i = 1; i < 5; i += 1) assert.equal(advanceOutfit(upgrade, 'arc', false), undefined);
assert.equal(advanceOutfit(upgrade, 'arc', false), '时装已满星');
assert.deepEqual(upgrade.outfits.arc, { copies: 1, stars: 5 });

const gemPity = fresh();
gemPity.shop.brilliantKeys = 200;
delete gemPity.shop.brilliantGemStreaks;
for (let draw = 10; draw <= 200; draw += 10) {
  const due = draw === 200 ? 6 : draw === 100 ? 5 : [40, 80, 140, 180].includes(draw) ? 4 : 3;
  assert.deepEqual(chestGuaranteeHint(gemPity, 'brilliant'), { quality: due, remaining: 10 });
  const rewards = drawChest(gemPity, 'brilliant', 'ten', lowRoll);
  assert.equal(rewards.at(-1).item.quality, due);
  assert.ok(rewards.slice(0, -1).every(({ item }) => item.quality < 3));
}
assert.deepEqual(gemPity.shop.brilliantGemStreaks, { 4: 0, 5: 0, 6: 0 });
assert.deepEqual(chestGuaranteeHint(gemPity, 'brilliant'), { quality: 3, remaining: 10 });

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
for (let i = 0; i < 4; i += 1) fusion.gems.push(rollItem(lowRoll, true, 3, 'head', skill));
const beforeFusion = structuredClone(fusion.gems);
assert.match(fuseItems(fusion, true, fusion.gems[0].id), /需要五颗/);
assert.deepEqual(fusion.gems, beforeFusion);
fusion.gems.push(rollItem(lowRoll, true, 3, 'head', skill));
assert.equal(fuseItems(fusion, true, fusion.gems[0].id), undefined);
assert.equal(fusion.gems.length, 1);
assert.deepEqual([fusion.gems[0].quality, fusion.gems[0].slot], [4, 'head']);
assert.deepEqual(fusion.gems[0].affixes, gemAffixes(4, skill));
const supreme = fresh();
for (let i = 0; i < 5; i += 1) supreme.gems.push(rollItem(lowRoll, true, 5, 'head', skill));
assert.equal(fuseItems(supreme, true, supreme.gems[0].id), undefined);
assert.deepEqual(supreme.gems[0].affixes, gemAffixes(6, skill));
fusion.shop.materials.reagent = 1;
assert.equal(gemAction(fusion, 'gem-refresh', fusion.gems[0].id), undefined);
assert.notEqual(gemAffixKey(fusion.gems[0].affixes[0]), gemAffixKey(skill));
assert.equal(fusion.shop.materials.reagent, 0);
const universalGem = fusion.gems[0];
const chosenAffix = gemAffixOptions(universalGem.quality).find(({ trait }) => trait === 'wall-guard');
fusion.shop.materials.regularReagent = 10;
assert.equal(gemAction(fusion, 'gem-reroll-universal', universalGem.id, 'wall-guard'), '万能焕新试剂不足');
fusion.shop.materials.reagent = 1;
universalGem.locked = true;
assert.equal(gemAction(fusion, 'gem-reroll-universal', universalGem.id, 'wall-guard'), '请先解锁宝石');
universalGem.locked = false;
assert.equal(gemAction(fusion, 'gem-reroll-universal', universalGem.id, 'unknown'), '请选择要替换成的词条');
assert.equal(fusion.shop.materials.reagent, 1);
assert.equal(gemAction(fusion, 'gem-reroll-universal', universalGem.id, 'wall-guard'), undefined);
assert.deepEqual(universalGem.affixes, [chosenAffix]);
assert.equal(fusion.shop.materials.reagent, 0);
assert.equal(fusion.shop.materials.regularReagent, 10);
const regular = fresh();
const regularGem = rollItem(lowRoll, true, 4, 'head', skill);
regular.gems.push(regularGem);
regular.intel = 100;
regular.shop.materials.reagent = 2;
assert.equal(gemAction(regular, 'gem-reroll', regularGem.id), '焕新试剂不足');
assert.deepEqual(regularGem.affixes, gemAffixes(4, skill));
assert.equal(claimShopOffer(regular, 'regularReagent', today), 10);
assert.equal(gemAction(regular, 'gem-reroll', regularGem.id), undefined);
assert.deepEqual([regular.shop.materials.regularReagent, regular.shop.materials.reagent, regular.intel], [5, 2, 100]);
fusion.shop.coins = 100;
fusion.scrap = 5;
fusion.chips = 1;
assert.equal(tuneCore(fusion, 'ember'), undefined);
assert.deepEqual([fusion.shop.coins, fusion.scrap, fusion.chips], [50, 0, 0]);

const testBattle = (traits = {}, core = {}) => {
  const state = stats({ ...fresh(), equipped: {} });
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
const waitForSave = (tab) => tab.evaluate((key) => navigator.locks?.request(key, () => {}), key);
const button = (action, id, method) => page.locator(`[data-action="${action}"]${id === undefined ? '' : `[data-id="${id}"]`}${method ? `[data-method="${method}"]` : ''}`).filter({ visible: true });
const tap = async (action, id, method) => {
  await button(action, id, method).first().tap();
  await waitForSave(page);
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

async function checkChestOpening(tab) {
  const room = tab.locator('.chest-room');
  const cards = room.locator('.shop-results button');
  const draw = (method) => tab.locator(`[data-action="shop-draw"][data-id="brilliant"][data-method="${method}"]`);
  const balances = () => tab.evaluate((key) => {
    const { shop, gems } = JSON.parse(localStorage.getItem(key));
    return [shop.brilliantKeys, shop.diamonds, gems.length];
  }, key);
  const opacity = (element) => element.evaluate((node) => Number(getComputedStyle(node).opacity));
  const seek = (ms) => room.evaluate((node, ms) => {
    for (const animation of node.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = ms;
    }
  }, ms);
  await tab.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    Object.assign(data.shop, { brilliantKeys: 12, diamonds: 2500 });
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await tab.reload();
  await tab.locator('.navigation [data-action="store"]').tap();
  await tab.evaluate(() => {
    let seed = 412;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  });
  assert.match(await draw('ten').getAttribute('aria-label'), /消耗 10 璀璨宝箱钥匙/);
  await draw('ten').tap();
  assert.match(await room.getAttribute('class'), /is-opening/);
  assert.deepEqual(await balances(), [2, 2500, 10]);
  assert.match(await draw('ten').getAttribute('aria-label'), /消耗 2,500 钻石/);
  await draw('ten').dispatchEvent('click');
  assert.deepEqual(await balances(), [2, 2500, 10]);
  await seek(260);
  assert.equal(await opacity(room.locator('.chest-closed')), 1);
  assert.equal(await opacity(cards.first()), 0);
  await shot(tab, 'opening-charge-320');
  await seek(1030);
  assert.equal(await opacity(room.locator('.chest-opened')), 1);
  assert.ok(await opacity(room.locator('.chest-beam')) > .5);
  await shot(tab, 'opening-burst-320');
  await seek(2070);
  assert.equal(await opacity(cards.first()), 1);
  assert.equal(await opacity(cards.last()), 0);
  await shot(tab, 'opening-reveal-320');
  await room.evaluate((node) => node.getAnimations({ subtree: true }).forEach((animation) => animation.play()));
  await tab.locator('.chest-room.is-opening').waitFor({ state: 'detached' });
  assert.equal(await opacity(cards.last()), 1);
  assert.deepEqual(await balances(), [2, 2500, 10]);
  await shot(tab, 'ten-draw-320');
  await draw('single').tap();
  await room.getByRole('button', { name: '跳过开箱动画' }).tap();
  assert.equal(await opacity(cards.first()), 1);
  assert.deepEqual(await balances(), [1, 2500, 11]);
  const started = performance.now();
  await draw('single').tap();
  const opening = tab.locator('.chest-room.is-opening');
  await opening.waitFor();
  await opening.waitFor({ state: 'detached' });
  log.singleOpeningMs = Math.round(performance.now() - started);
  assert.equal(await opacity(cards.first()), 1);
  assert.deepEqual(await balances(), [0, 2500, 12]);
  await tab.locator('[data-action="shop-back"]').tap();
  log.actions.push('十连闭箱、光柱、逐张揭晓及重复点击；单抽跳过与自然结束');
}

async function checkShopNavigation(tab) {
  assert.equal(await tab.locator('.topbar').count(), 0);
  assert.equal((await tab.locator('.shop-hero').boundingBox()).y, 0);
  const wallet = tab.locator('.shop-wallet-bar');
  assert.equal(await wallet.locator('button').count(), 4);
  assert.equal((await wallet.boundingBox()).y, 0);
  assert.equal(await tab.locator('.page-store nav').count(), 1);
  assert.equal(await tab.locator('.shop-tabs button').count(), 4);
  await tab.locator('[data-action="shop-tab"][data-id="daily-deals"]').click();
  assert.equal(await tab.locator('.shop-deal').count(), 4);
  assert.equal(await tab.locator('.shop-deal .shop-video').getAttribute('aria-disabled'), 'true');
  const deals = tab.locator('.shop-deals');
  assert.doesNotMatch(await deals.textContent(), /[¥￥]|\d+\s*元/);
  assert.equal(await deals.locator('button, a, [data-action]').count(), 0);
  await tab.locator('[data-action="shop-tab"][data-id="resources"]').click();
  assert.equal(await tab.locator('.shop-hero + .shop-catalog').count(), 1);
  assert.equal(await tab.locator('#shop-pack select').count(), 0);
  const shopTabs = tab.locator('.shop-tabs');
  const [shopDock, mainDock] = await Promise.all([shopTabs.boundingBox(), tab.locator('.navigation').boundingBox()]);
  assert.ok(Math.abs(shopDock.y + shopDock.height - mainDock.y) <= 1);
  assert.equal(shopDock.width, mainDock.width);
  await tab.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  assert.ok(await tab.evaluate(() => window.scrollY > 0));
  assert.equal((await wallet.boundingBox()).y, 0);
  assert.equal((await shopTabs.boundingBox()).y, shopDock.y);
  const lastOffer = await tab.locator('#shop-alloy [data-action="buy-supply"]').last().boundingBox();
  assert.ok(lastOffer.y + lastOffer.height <= shopDock.y);
  await tab.evaluate(() => window.scrollTo(0, 0));
}

async function checkFreeClaimPersistence() {
  const tab = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  watch(tab);
  await tab.clock.setFixedTime(today);
  await tab.goto(url);
  await tab.locator('.navigation').waitFor();
  const openStore = () => tab.locator('.navigation [data-action="store"]').tap();
  const selectTab = (id) => tab.locator(`[data-action="shop-tab"][data-id="${id}"]`).tap();
  const offer = (id) => tab.locator(`[data-action="shop-offer"][data-id="${id}"]`);
  const readSave = async () => {
    await waitForSave(tab);
    return tab.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  };
  const oldId = 'daily-forge-30';
  await tab.evaluate(({ key, oldId }) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.shop.daily = { day: '2026-12-03', draws: {}, purchases: { [oldId]: 42 } };
    data.shop.materials.forge = 1260;
    localStorage.setItem(key, JSON.stringify(data));
  }, { key, oldId });
  await tab.reload();
  await openStore();
  await selectTab('special');
  assert.ok(await offer(oldId).isDisabled());
  assert.match(await offer(oldId).locator('..').textContent(), /每日限领 10\/10/);
  assert.equal((await readSave()).shop.daily.purchases[oldId], 42);

  const coinId = 'daily-coins-200';
  const beforeFailure = await readSave();
  await tab.evaluate((key) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) throw new DOMException('Test write failure', 'QuotaExceededError');
      return setItem.call(this, name, value);
    };
    window.restoreShopStorage = () => { Storage.prototype.setItem = setItem; };
  }, key);
  await offer(coinId).tap();
  await tab.getByText('无法写入存档，请恢复存储权限后重试。', { exact: true }).waitFor();
  assert.deepEqual(await readSave(), beforeFailure);
  assert.ok(await offer(coinId).isEnabled());
  await tab.evaluate(() => window.restoreShopStorage());
  await offer(coinId).tap();
  const afterRetry = await readSave();
  assert.equal(afterRetry.shop.coins, beforeFailure.shop.coins + 200);
  assert.deepEqual(afterRetry.shop.daily.purchases, { [oldId]: 42, [coinId]: 1 });
  assert.ok(await offer(coinId).isDisabled());

  const diamondTiers = [[60, 60], [330, 270], [750, 610], [1480, 1080], [3780, 2780], [7780, 5180]];
  await selectTab('diamonds');
  let diamonds = afterRetry.shop.diamonds;
  for (const [base, bonus] of diamondTiers) {
    await offer(`diamonds-${base}`).tap();
    diamonds += base + bonus;
    assert.equal((await readSave()).shop.diamonds, diamonds);
  }
  assert.deepEqual((await readSave()).shop.diamondBonuses,
    Object.fromEntries(diamondTiers.map(([base]) => [`diamonds-${base}`, true])));
  await tab.reload();
  await openStore();
  await selectTab('diamonds');
  for (const [base] of diamondTiers) {
    await offer(`diamonds-${base}`).tap();
    diamonds += base;
    assert.equal((await readSave()).shop.diamonds, diamonds);
  }

  await selectTab('special');
  await tab.clock.setFixedTime(tomorrow);
  await tab.locator(`[data-action="shop-offer"][data-id="${oldId}"]:enabled`).waitFor();
  assert.ok(await offer(oldId).isEnabled());
  assert.ok(await offer(coinId).isEnabled());
  assert.match(await offer(oldId).locator('..').textContent(), /每日限领 0\/10/);
  assert.equal(await tab.locator('#shop-refresh').textContent(), '24:00:00');
  assert.equal((await readSave()).shop.daily.purchases[oldId], 42);
  await tab.getByRole('status').filter({ hasText: '已领取 钻石' }).waitFor({ state: 'hidden' });
  await shot(tab, 'daily-reset-390');
  await offer(oldId).tap();
  const refreshed = await readSave();
  assert.equal(refreshed.shop.materials.forge, 1290);
  assert.deepEqual(refreshed.shop.daily, { day: '2026-12-04', draws: {}, purchases: { [oldId]: 1 } });

  await selectTab('diamonds');
  for (const [base] of diamondTiers) {
    await offer(`diamonds-${base}`).tap();
    diamonds += base;
    assert.equal((await readSave()).shop.diamonds, diamonds);
  }
  log.actions.push('日礼包存档失败后重试、旧高计数保留至本地午夜并跨日刷新；六档钻石首领、重载及跨日复领');
  await tab.close();
}

await mkdir(directory, { recursive: true });
try {
  await checkFreeClaimPersistence();
  await page.clock.setFixedTime(today);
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
  await scrollShop('materials');
  await shot(page, 'wallet-scrolled-390');
  await page.locator('.shop-wallet-bar button[data-id="coins"]').tap();
  assert.match(await page.locator('dialog h2').textContent(), /金币/);
  await close();
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await button('shop-pack', '1').textContent(), '通关第1关后解锁');
  assert.equal(await button('shop-draw', undefined, 'free').count(), 0);
  assert.match(await button('shop-draw', 'brilliant', 'ten').getAttribute('aria-label'), /消耗 2,500 钻石/);
  await tap('shop-odds', 'standard');
  assert.match(await page.locator('dialog').textContent(), /普通随机宝石 ×160%/);
  await page.locator('dialog [data-action="shop-odds"][data-id="brilliant"]').tap();
  assert.match(await page.locator('dialog').textContent(), /至尊随机宝石 ×10\.02%/);
  await shot(page, 'brilliant-odds-390');
  await close();
  const emptySave = await save();
  await tap('shop-draw', 'standard', 'single');
  assert.equal(await page.locator('.toast').count(), 0);
  await tap('shop-draw', 'brilliant', 'ten');
  assert.equal(await page.locator('.toast').count(), 0);
  assert.deepEqual(await save(), emptySave);
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    Object.assign(data.shop, { standardKeys: 2, diamonds: 500 });
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  await nav('store');
  await tap('shop-draw', 'standard', 'single');
  const firstDraw = await save();
  assert.equal(firstDraw.gems.length, 1);
  assert.deepEqual([firstDraw.shop.standardKeys, firstDraw.shop.diamonds], [1, 500]);
  assert.equal(await page.locator('#app').getAttribute('data-page'), 'chest');
  assert.equal(await page.locator('.chest-room-actions button').count(), 3);
  assert.equal(await page.locator('dialog').count(), 0);
  await tap('shop-back');
  await tap('shop-draw', 'standard', 'single');
  assert.equal((await save()).shop.standardKeys, 0);
  assert.equal(await page.locator('dialog').count(), 0);
  assert.equal(await button('shop-reward-gem').count(), 1);
  await tap('shop-draw', 'standard', 'ten');
  const paidDraw = await save();
  assert.equal(paidDraw.shop.diamonds, 0);
  assert.equal(await button('shop-reward-gem').count(), 10);
  assert.equal(paidDraw.gems[9].quality, 2);
  assert.equal(await page.locator('dialog').count(), 0);
  await shot(page, 'ten-draw-390');
  await tap('shop-draw', 'standard', 'ten');
  assert.equal(await page.locator('.toast').count(), 0);
  assert.equal(await button('shop-reward-gem').count(), 10);
  assert.deepEqual(await save(), paidDraw);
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
  assert.equal(await button('shop-draw', 'standard', 'free').count(), 0);
  await scrollShop('pack');
  for (const [stage, next] of [['1', '5'], ['5', '10'], ['10', '15']]) {
    assert.equal(await button('shop-pack').count(), 1);
    assert.ok(await button('shop-pack', stage).isEnabled());
    assert.equal(await button('shop-pack', stage).textContent(), '免费领取');
    assert.doesNotMatch(await page.locator('.shop-pack').textContent(), /返利/);
    assert.equal(await button('shop-pack', next).count(), 0);
    await tap('shop-pack', stage);
    assert.equal((await save()).shop.levelPacks[stage], true);
    assert.equal(await button('shop-pack', next).count(), 1);
  }
  assert.ok(await button('shop-pack', '15').isEnabled());
  assert.equal(await button('shop-pack', '15').textContent(), '免费领取');
  assert.doesNotMatch(await page.locator('.shop-pack').textContent(), /返利/);
  await shot(page, 'level-pack-390');
  await page.locator('[data-context="pack"][data-id="reagent"]').tap();
  assert.match(await page.locator('dialog').textContent(), /焕新试剂/);
  await shot(page, 'item-390');
  await close();
  const beforeFifteen = (await save()).shop;
  await tap('shop-pack', '15');
  const pack = (await save()).shop;
  assert.deepEqual([pack.diamonds, pack.brilliantKeys, pack.coins, pack.materials.reagent],
    [beforeFifteen.diamonds, beforeFifteen.brilliantKeys + 10, beforeFifteen.coins + 5000, beforeFifteen.materials.reagent + 3]);
  assert.equal(await button('shop-pack', '15').count(), 0);
  assert.equal(await button('shop-pack', '20').textContent(), '通关第20关后解锁');
  await page.reload();
  await nav('store');
  assert.equal((await save()).shop.levelPacks['15'], true);
  assert.equal(await button('shop-pack', '15').count(), 0);
  assert.ok(await button('shop-pack', '20').isDisabled());
  assert.doesNotMatch(await page.locator('.shop-pack').textContent(), /返利/);
  await scrollShop('materials');
  await shot(page, 'materials-390');
  for (const [id, amount] of [['regularReagent', 10], ['blueprint', 10], ['manual', 100], ['recruit', 1], ['defense', 1], ['supplement', 1], ['construction', 10], ['powder', 1], ['weapon', 10]]) {
    await tap('shop-offer', id);
    assert.equal((await save()).shop.materials[id], amount);
    assert.match(await button('shop-offer', id).locator('..').textContent(), /每日限领 1\/99/);
  }
  const beforeCoins = (await save()).shop.coins;
  await scrollShop('coins');
  await tap('shop-offer', 'coins-500');
  const promo = page.locator('dialog.rewarded-ad');
  await promo.getByRole('button', { name: '关闭视频' }).tap();
  await promo.waitFor({ state: 'detached' });
  assert.equal((await save()).shop.coins, beforeCoins);
  await tap('shop-offer', 'coins-500');
  await promo.waitFor({ state: 'visible' });
  await promo.waitFor({ state: 'detached', timeout: 45000 });
  assert.equal((await save()).shop.coins, beforeCoins + 500);
  assert.ok(await button('shop-offer', 'coins-500').isDisabled());
  await scrollShop('alloy');
  const beforeParts = (await save()).parts;
  await tap('buy-supply', 'parts');
  assert.equal((await save()).parts, beforeParts + 5);
  assert.equal((await save()).scrap, 0);
  await tap('shop-tab', 'diamonds');
  assert.equal(await page.locator('.shop-diamond-grid article').count(), 7);
  await shot(page, 'diamonds-390');
  for (const lifetimeTotal of [120, 180]) {
    await tap('shop-offer', 'diamonds-60');
    assert.equal((await save()).shop.diamonds, lifetimeTotal);
  }
  await tap('shop-tab', 'special');
  assert.equal(await page.locator('.shop-special-grid article').count(), 12);
  await shot(page, 'special-390');
  for (const [id, item, quantity] of [['daily-stamina-6', 'stamina', 6], ['daily-forge-30', 'forge', 30], ['daily-reagent-6', 'reagent', 6]]) {
    const before = (await save()).shop.materials[item] ?? 0;
    await tap('shop-offer', id);
    if (id === 'daily-stamina-6') {
      await promo.waitFor({ state: 'visible' });
      await page.clock.setFixedTime(tomorrow);
      await page.waitForFunction(() => document.querySelector('#shop-refresh')?.textContent === '24:00:00');
      assert.ok(await promo.isVisible());
      await promo.waitFor({ state: 'detached', timeout: 45000 });
      assert.deepEqual((await save()).shop.daily, { day: '2026-12-04', draws: {}, purchases: { [id]: 1 } });
      assert.ok(await button('shop-offer', id).isDisabled());
      log.actions.push('体力视频在本地午夜前开始，跨日继续播放，完整播放后计入新一天');
    }
    assert.equal((await save()).shop.materials[item], before + quantity);
  }
  await tap('shop-offer', 'daily-stamina-30');
  assert.equal((await save()).shop.materials.stamina, 36);
  assert.ok(await button('shop-offer', 'daily-stamina-30').isDisabled());
  assert.equal((await save()).shop.diamonds, 180);
  await nav('equipment');
  await tap('bag-tab', 'parts');
  assert.equal(await page.locator('.bag-shop-materials button').count(), 15);
  assert.match(await page.locator('.bag-shop-materials [data-id="regularReagent"]').textContent(), /焕新试剂 ×10/);
  assert.match(await page.locator('.bag-shop-materials [data-id="reagent"]').textContent(), /万能焕新试剂/);
  await tap('shop-item', 'stamina');
  await tap('shop-use-stamina');
  assert.deepEqual([(await save()).shop.materials.stamina, (await save()).stamina], [35, 31]);
  log.actions.push('两档体力礼包共发 36 份材料，背包使用一份后体力为 31/30');
  await tap('bag-tab', 'gems');
  await tap('gem', 'legacy-legendary');
  assert.match(await page.locator('dialog .gem-effects').textContent(), /\+20%/);
  assert.doesNotMatch(await page.locator('dialog .gem-effects').textContent(), /范围|−/);
  assert.equal(await page.locator('dialog .gem-lock').getAttribute('aria-pressed'), 'true');
  await shot(page, 'legendary-390');
  await tap('gem-lock', 'legacy-legendary');
  await tap('reroll-preview', 'legacy-legendary');
  await shot(page, 'reroll-regular-390');
  await tap('reroll-material', 'regularReagent');
  assert.equal(await page.locator('dialog.reroll-material h2').textContent(), '焕新试剂');
  await close();
  await tap('reroll-rules');
  for (const [index, title] of ['常规洗练', '万能洗练', '词条提醒'].entries()) {
    await tap('reroll-rule-page', String(index));
    assert.equal(await page.locator('.reroll-rule:visible h3').textContent(), title);
    await shot(page, `reroll-rules-${index + 1}-390`);
  }
  await close();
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
  const beforeRegular = await save();
  await page.locator('[name="reroll-skip"]').check();
  await tap('gem-reroll', 'legacy-legendary');
  assert.match(await page.locator('.gem-replace-prompt').textContent(), /洗出关注词条/);
  assert.equal(await page.locator('.reroll-reel.is-rolling').count(), 0);
  assert.equal((await save()).gems.find((gem) => gem.id === 'legacy-legendary').affixes[0].trait, 'attack');
  const afterRegular = await save();
  assert.equal(afterRegular.shop.materials.regularReagent, beforeRegular.shop.materials.regularReagent - 5);
  assert.equal(afterRegular.shop.materials.reagent, beforeRegular.shop.materials.reagent);
  assert.equal(beforeRegular.intel, 12);
  assert.equal(afterRegular.intel, beforeRegular.intel);
  await page.locator('[data-action="reroll-mode"][data-mode="universal"]').tap();
  await tap('reroll-material', 'reagent');
  assert.equal(await page.locator('dialog.reroll-material h2').textContent(), '万能焕新试剂');
  await shot(page, 'reroll-reagent-390');
  await page.touchscreen.tap(8, 190);
  assert.equal(await page.locator('dialog.reroll-material[open]').count(), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('[name="reroll-skip"]').uncheck();
  await tap('reroll-choose', 'legacy-legendary');
  const universal = button('gem-reroll-universal');
  assert.ok(await universal.isDisabled());
  const beforeUniversal = await save();
  const choices = page.locator('.gem-wish-modal [name="reroll-affix"]');
  assert.equal(await choices.count(), legendaryPool.length - 1);
  await choices.first().check();
  await page.locator('input[name="reroll-affix"][value="wall-guard"]').check();
  assert.equal(await page.locator('input[name="reroll-affix"]:checked').count(), 1);
  await close();
  assert.equal((await save()).shop.materials.reagent, beforeUniversal.shop.materials.reagent);
  await tap('reroll-choose', 'legacy-legendary');
  await page.locator('input[name="reroll-affix"][value="wall-guard"]').check();
  await shot(page, 'reroll-universal-picker-390');
  const rerollViewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('input[name="reroll-affix"]:checked').scrollIntoViewIfNeeded();
  await shot(page, 'reroll-universal-picker-320');
  await page.setViewportSize(rerollViewport);
  await tap('gem-reroll-universal', 'legacy-legendary');
  const reel = page.locator('.reroll-reel.is-rolling');
  const track = reel.locator('.reroll-track');
  await reel.waitFor({ state: 'visible' });
  assert.ok(await button('reroll-choose').isDisabled());
  assert.equal(await reel.locator('.reroll-result').getAttribute('aria-hidden'), 'true');
  const distance = await track.evaluate((strip) => {
    const [animation] = strip.getAnimations();
    animation.pause();
    const duration = animation.effect.getTiming().duration;
    animation.currentTime = 0;
    const start = strip.getBoundingClientRect().top;
    animation.currentTime = duration / 2;
    return {
      passed: (start - strip.getBoundingClientRect().top) / strip.firstElementChild.getBoundingClientRect().height,
      rows: strip.children.length,
    };
  });
  assert.ok(distance.rows >= 27 && distance.passed > 8);
  await shot(page, 'reroll-universal-rolling-390');
  for (const viewport of [rerollViewport, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    const landingOffset = await track.evaluate((strip) => {
      const [animation] = strip.getAnimations();
      animation.currentTime = animation.effect.getTiming().duration - 1;
      const marker = strip.closest('.reroll-window').getBoundingClientRect();
      const result = strip.querySelector('.reroll-result').getBoundingClientRect();
      return result.top + result.height / 2 - (marker.top + marker.height / 2);
    });
    assert.ok(Math.abs(landingOffset) < .5, `Animated landing off center by ${landingOffset}px`);
  }
  await track.evaluate((strip) => strip.getAnimations()[0].play());
  await reel.waitFor({ state: 'detached' });
  const result = page.locator('.reroll-result');
  assert.equal(await result.textContent(), gemAffixText(chosenAffix));
  assert.equal(await result.getAttribute('aria-hidden'), null);
  const settledOffset = await result.evaluate((row) => {
    const marker = row.closest('.reroll-window').getBoundingClientRect();
    const text = document.createRange();
    text.selectNodeContents(row);
    const box = text.getBoundingClientRect();
    return { x: box.x + box.width / 2 - (marker.x + marker.width / 2), y: box.y + box.height / 2 - (marker.y + marker.height / 2) };
  });
  assert.ok(Math.abs(settledOffset.x) < 1 && Math.abs(settledOffset.y) < 2, JSON.stringify(settledOffset));
  await shot(page, 'reroll-universal-result-320');
  await page.setViewportSize(rerollViewport);
  await shot(page, 'reroll-universal-result-390');
  const afterUniversal = await save();
  assert.deepEqual(afterUniversal.gems.find(({ id }) => id === 'legacy-legendary').affixes, [chosenAffix]);
  assert.equal(afterUniversal.shop.materials.reagent, beforeUniversal.shop.materials.reagent - 1);
  assert.equal(afterUniversal.shop.materials.regularReagent, beforeUniversal.shop.materials.regularReagent);
  assert.equal(afterUniversal.intel, beforeUniversal.intel);
  assert.deepEqual(afterUniversal.gemWishes, beforeUniversal.gemWishes);
  assert.ok(await button('reroll-choose').isEnabled());
  await page.touchscreen.tap(8, 190);
  assert.equal(await page.locator('dialog[open]').count(), 0);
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
  assert.match(await page.locator('.core-skill-readout').textContent(), /100 技能手册/);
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
  assert.match(await button('shop-offer', 'blueprint').locator('..').textContent(), /每日限领 0\/99/);
  assert.equal((await save()).shop.materials.blueprint, 10);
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
  assert.match(await button('shop-look', 'arc').innerText(), /同款材料 ×1/);
  await tap('shop-look', 'arc');
  await tap('outfit-activate', 'arc');
  assert.deepEqual((await save()).outfits.arc, { copies: 0, stars: 1 });
  await tap('outfit-upgrade', 'arc');
  await page.getByRole('status').filter({ hasText: '材料不足' }).waitFor();
  await tap('skin', 'arc');
  await close();
  assert.match(await page.locator('.scout-hero').getAttribute('src'), /scout-arc\.webp$/);
  await nav('store');
  const coinsBeforeDuplicate = (await save()).shop.coins;
  await tap('shop-draw', 'brilliant', 'single');
  assert.equal((await save()).shop.coins, coinsBeforeDuplicate);
  await tap('shop-look', 'arc');
  assert.deepEqual((await save()).outfits.arc, { copies: 1, stars: 1 });
  await tap('outfit-upgrade', 'arc');
  assert.deepEqual((await save()).outfits.arc, { copies: 0, stars: 2 });
  await shot(page, 'outfit-stars-390');
  await close();
  await page.waitForLoadState('networkidle');
  await page.reload();
  assert.deepEqual((await save()).outfits.arc, { copies: 0, stars: 2 });
  assert.equal((await save()).skin, 'arc');
  const battleSkin = page.waitForResponse((response) => response.url().endsWith('/scout-battle-arc.webp'));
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
      await checkChestOpening(tab);
      for (const [quality, streak, label] of [[5, 90, '绝世或更高品质宝石'], [6, 190, '至尊宝石']]) {
        await tab.evaluate(({ key, quality, streak }) => {
          const stored = JSON.parse(localStorage.getItem(key));
          stored.shop.brilliantGemStreaks = { 4: 39, 5: 90, [quality]: streak };
          localStorage.setItem(key, JSON.stringify(stored));
        }, { key, quality, streak });
        await tab.reload();
        await tab.locator('.navigation [data-action="store"]').tap();
        const card = tab.locator('.shop-chest-brilliant');
        assert.equal(await card.locator('.shop-chest-copy strong').textContent(), '10');
        assert.equal(await card.locator('.shop-chest-copy em').textContent(), label);
        await card.locator('[data-action="shop-odds"]').tap();
        assert.match(await tab.locator('.shop-odds p').first().textContent(), new RegExp(`10 次内必得${label}`));
        await tab.locator('dialog [data-action="close"]').tap();
      }
    }
    await tab.close();
  }
  const adPage = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await adPage.goto(url);
  const adSave = () => adPage.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  const adChest = (id) => adPage.locator(`[data-action="shop-draw"][data-id="${id}"][data-method="video"]`).filter({ visible: true });
  const adDialog = adPage.locator('dialog.rewarded-ad');
  const openStore = () => adPage.locator('.navigation [data-action="store"]').tap();
  await openStore();
  const beforeAd = await adSave();
  const videoRequest = '**/art/ashen-front-promo.mp4';
  await adPage.route(videoRequest, (route) => route.abort());
  await adChest('standard').tap();
  await adPage.getByText('视频暂不可播放，请稍后重试', { exact: true }).waitFor();
  assert.deepEqual(await adSave(), beforeAd);
  await adPage.unroute(videoRequest);
  watch(adPage);
  for (const id of ['standard', 'brilliant']) {
    await adChest(id).tap();
    await adDialog.waitFor({ state: 'visible' });
    if (id === 'standard') await shot(adPage, 'rewarded-video-390');
    await adDialog.waitFor({ state: 'detached', timeout: 45000 });
    await adPage.locator('.chest-room').waitFor({ state: 'visible' });
    assert.ok(await adChest(id).isDisabled());
    await adPage.locator('[data-action="shop-back"]').tap();
  }
  const afterAd = await adSave();
  assert.ok(afterAd.gems.length >= beforeAd.gems.length + 1);
  assert.deepEqual(afterAd.shop.daily.draws, { standard: 1, brilliant: 1 });
  assert.deepEqual([afterAd.shop.standardKeys, afterAd.shop.brilliantKeys, afterAd.shop.diamonds],
    [beforeAd.shop.standardKeys, beforeAd.shop.brilliantKeys, beforeAd.shop.diamonds]);
  await adPage.reload();
  await openStore();
  assert.ok(await adChest('standard').isDisabled());
  assert.ok(await adChest('brilliant').isDisabled());
  assert.deepEqual(await adSave(), afterAd);
  log.actions.push('视频失效不扣次数；两个宝箱完整播放后独立记次、免费抽奖并重载保留');
  await adPage.close();
  const resetPage = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  watch(resetPage);
  await resetPage.goto(url);
  await resetPage.locator('.navigation').waitFor();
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
  console.log('抽奖消耗、免费商品、保底、关卡礼包、七档宝石、外观换装及旧存档通过验收。');
} finally {
  await writeFile(join(directory, 'run.json'), JSON.stringify(log, null, 2));
  await browser.close();
}
