import assert from 'node:assert/strict';
import { coreTuningQuote, fuseItems, fusionPlan, gemAction, rerollCost, switchLoadout, tuneCore } from '../src/armory.js';
import { Battle } from '../src/battle.js';
import { skillById, stages } from '../src/config.js';
import { gemAffixes, gemAffixKey } from '../src/gems.js';
import { equipmentAction, gearCap, gearCost, gearParts, openProfile, stats, workshopPayment } from '../src/profile.js';
import { activateRifleNode } from '../src/rifle-tree.js';

const primary = { stat: 'power' };
const gem = (id, slot, quality, affix = primary) => ({
  id, slot, quality, gem: true, level: 0, affixes: gemAffixes(quality, affix),
});
const gear = (id, slot, value, level = 0) => ({
  id, slot, quality: 0, gem: false, level, affixes: [{ stat: 'power', value }],
});

const activeGear = gear('active-hands', 'hands', .1);
const reserveGear = gear('reserve-hands', 'hands', .04);
const head = gear('active-head', 'head', .03);
const oldGem = gem('old-socket', 'hands', 1);
const blastGem = gem('blast-gem', 'head', 2, { stat: 'power', skill: 'ember' });
const legendary = gem('legendary', 'head', 4);
const locked = { ...gem('locked', 'head', 1), locked: true };
const groups = ['head', 'legs', 'feet'].map((slot) =>
  Array.from({ length: 5 }, (_, index) => gem(`${slot}-${index}`, slot, 1)));
const cost = gearCost(activeGear);
const parts = gearParts(activeGear);

let saved = JSON.stringify({
  gear: [{ ...activeGear, socket: oldGem.id }, reserveGear, head],
  gems: [oldGem, blastGem, legendary, locked, ...groups.flat()],
  equipped: { hands: activeGear.id, head: head.id },
  reserve: { hands: reserveGear.id, head: head.id },
  shop: { materials: {} },
  scrap: cost - 1,
  parts,
});
const storage = {
  getItem() { return saved; },
  setItem(key, value) {
    assert.equal(key, 'ashen-front-profile-v1');
    saved = value;
  },
};
const profile = openProfile(storage);
const data = () => profile.data;
const item = (id) => data().gear.find((entry) => entry.id === id);
const findGem = (id) => data().gems.find((entry) => entry.id === id);

function change(action) {
  assert.deepEqual(profile.change(action), { saved: true });
}

function rejected(action, message) {
  const before = structuredClone(data());
  const stored = saved;
  const { error } = profile.change(action);
  assert.match(error, message);
  assert.deepEqual(data(), before);
  assert.equal(saved, stored);
}

function rifleHit(critical = false) {
  const battle = new Battle(stages[0], stats(data()), 1729);
  battle.random = () => critical ? 0 : .99;
  const enemy = battle.spawn('drifter', 360, 500);
  enemy.hp = enemy.maxHP = 1000;
  battle.impact(enemy, battle.buildShot(skillById.rifle));
  const dealt = 1000 - enemy.hp;
  assert.ok(dealt > 0);
  assert.ok(Math.abs(dealt - battle.damageBySkill.rifle.other) < 1e-9);
  return dealt;
}

function emberBlast(distance = 0) {
  const battle = new Battle(stages[0], stats(data()), 1729);
  battle.random = () => .99;
  const enemy = battle.spawn('drifter', 360 + distance, 500);
  enemy.hp = enemy.maxHP = 1000;
  const shot = battle.buildShot(skillById.ember);
  battle.blast({ x: 360, y: 500 }, shot);
  return { damage: 1000 - enemy.hp, radius: shot.radius };
}

assert.deepEqual(item(activeGear.id).sockets, [oldGem.id]);
const beforeEnhancement = { power: stats(data()).power, hit: rifleHit() };
const enhance = (p) => equipmentAction(p, 'enhance', activeGear.id);
rejected(enhance, /不足/);
assert.deepEqual(workshopPayment(data(), cost), { alloy: 29, coins: 0, shortfall: 1 });
change((p) => { p.scrap = 20; p.shop.coins = 10; });
assert.deepEqual(workshopPayment(data(), cost), { alloy: 20, coins: 10, shortfall: 0 });
change(enhance);
assert.equal(item(activeGear.id).level, 1);
assert.equal(data().scrap, 0);
assert.equal(data().shop.coins, 0);
assert.equal(data().parts, 0);
rejected(enhance, /不足/);
assert.ok(stats(data()).power > beforeEnhancement.power);
assert.ok(rifleHit() > beforeEnhancement.hit);

const enhanced = { power: stats(data()).power, hit: rifleHit() };
change(switchLoadout);
assert.equal(data().equipped.hands, reserveGear.id);
assert.ok(stats(data()).power < enhanced.power);
assert.ok(rifleHit() < enhanced.hit);
change(switchLoadout);
assert.equal(stats(data()).power, enhanced.power);
assert.equal(rifleHit(), enhanced.hit);
change((p) => equipmentAction(p, 'equip', reserveGear.id));
assert.equal(data().equipped.hands, reserveGear.id);
assert.ok(rifleHit() < enhanced.hit);
change((p) => equipmentAction(p, 'equip', activeGear.id));
assert.equal(rifleHit(), enhanced.hit);

const beforeSocket = emberBlast();
change((p) => equipmentAction(p, 'socket', head.id, blastGem.id, 2));
assert.deepEqual(item(head.id).sockets, [null, null, blastGem.id]);
assert.equal(stats(data()).skillBonus.ember, .12);
assert.ok(emberBlast().damage > beforeSocket.damage);
assert.equal(rifleHit(), enhanced.hit);
rejected((p) => equipmentAction(p, 'socket', head.id, blastGem.id, 3), /可用/);

const plan = fusionPlan(data(), true);
assert.deepEqual(plan.map((group) => group.map(({ id }) => id)),
  groups.map((group) => group.map(({ id }) => id)));
const consume = new Set(plan.flat().map(({ id }) => id));
rejected((p) => fuseItems(p, true, undefined, new Set([oldGem.id])), /重新预览/);
change((p) => fuseItems(p, true, undefined, consume));
assert.ok([...consume].every((id) => !findGem(id)));
assert.deepEqual(data().gems.filter(({ id }) => ![oldGem, blastGem, legendary, locked].some((gem) => gem.id === id))
  .map(({ slot, quality }) => [slot, quality]), [['head', 2], ['legs', 2], ['feet', 2]]);
assert.equal(findGem(locked.id).locked, true);
assert.deepEqual(item(activeGear.id).sockets, [oldGem.id]);
assert.deepEqual(item(head.id).sockets, [null, null, blastGem.id]);

const universal = Array.from({ length: 5 }, (_, index) => gem(`universal-${index}`, null, 0));
change((p) => { p.gems.push(...universal.slice(0, 4)); });
rejected((p) => fuseItems(p, true, universal[0].id), /需要/);
change((p) => { p.gems.push(universal[4]); });
change((p) => fuseItems(p, true, universal[0].id));
assert.equal(data().gems.at(-1).slot, null);
assert.equal(data().gems.at(-1).quality, 1);
assert.ok(universal.every(({ id }) => !findGem(id)));

const reroll = (p) => gemAction(p, 'gem-reroll', legendary.id);
const { item: reagent, quantity } = rerollCost(legendary);
change((p) => { p.shop.materials[reagent] = quantity - 1; });
rejected(reroll, /不足/);
change((p) => { p.shop.materials[reagent] = quantity; });
change((p) => gemAction(p, 'gem-lock', legendary.id));
rejected(reroll, /解锁/);
change((p) => gemAction(p, 'gem-lock', legendary.id));
const oldAffix = gemAffixKey(findGem(legendary.id).affixes[0]);
change(reroll);
assert.notEqual(gemAffixKey(findGem(legendary.id).affixes[0]), oldAffix);
assert.equal(data().shop.materials[reagent], 0);
change((p) => { p.shop.materials.reagent = 1; });
const currentAffix = gemAffixKey(findGem(legendary.id).affixes[0]);
const chosen = currentAffix === 'skill:ember' ? 'stat:power' : 'skill:ember';
rejected((p) => gemAction(p, 'gem-reroll-universal', legendary.id, currentAffix), /词条/);
change((p) => gemAction(p, 'gem-reroll-universal', legendary.id, chosen));
assert.equal(gemAffixKey(findGem(legendary.id).affixes[0]), chosen);
assert.equal(data().shop.materials.reagent, 0);

for (const [index, weapon, coins, totalCritDamage] of [[2, 85, 580, .02], [7, 135, 880, .04]]) {
  const research = (p) => activateRifleNode(p, index);
  change((p) => {
    p.rifleLevel = index;
    p.shop.materials.weapon = weapon - 1;
    p.shop.coins = coins;
  });
  rejected(research, /图纸不足/);
  change((p) => { p.shop.materials.weapon = weapon; p.shop.coins = coins - 1; });
  rejected(research, /金币不足/);
  change((p) => { p.shop.coins = coins; });
  const beforeResearch = rifleHit(true);
  const plainHit = rifleHit();
  change(research);
  assert.equal(data().rifleLevel, index + 1);
  assert.equal(data().shop.materials.weapon, 0);
  assert.equal(data().shop.coins, 0);
  assert.equal(stats(data()).rifle.critDamage, totalCritDamage);
  assert.equal(rifleHit(), plainHit);
  assert.ok(Math.abs(rifleHit(true) - beforeResearch - plainHit * .02) < 1e-9);
  rejected(research, /已激活/);
}

change((p) => {
  p.coreLevels.ember = 6;
  p.scrap = 20;
  p.shop.coins = 244;
  p.chips = 3;
  p.shop.materials.manual = 99;
});
const shortQuote = coreTuningQuote(data(), 6);
assert.equal(shortQuote.payment.shortfall, 1);
assert.equal(shortQuote.missingManuals, 1);
rejected((p) => tuneCore(p, 'ember'), /不足/);
change((p) => { p.shop.coins = 245; });
rejected((p) => tuneCore(p, 'ember'), /技能手册不足/);
change((p) => { p.shop.materials.manual = 100; });
assert.deepEqual(coreTuningQuote(data(), 6), {
  scrap: 265, payment: { alloy: 20, coins: 245, shortfall: 0 }, chips: 3, manuals: 100, missingManuals: 0,
});
const beforeCore = { bonus: stats(data()).skillBonus.ember, crit: stats(data()).critDamage, blast: emberBlast().damage };
change((p) => tuneCore(p, 'ember'));
assert.equal(data().coreLevels.ember, 7);
assert.equal(data().scrap, 0);
assert.equal(data().shop.coins, 0);
assert.equal(data().chips, 0);
assert.equal(data().shop.materials.manual, 0);
assert.ok(Math.abs(stats(data()).skillBonus.ember - beforeCore.bonus - .04) < 1e-9);
assert.ok(Math.abs(stats(data()).critDamage - beforeCore.crit - .01) < 1e-9);
assert.ok(emberBlast().damage > beforeCore.blast);

change((p) => {
  const equipped = p.gear.find(({ id }) => id === activeGear.id);
  equipped.level = gearCap(equipped);
  p.scrap = 10000;
  p.parts = 100;
});
rejected(enhance, /最高/);
const reopened = openProfile(storage).data;
assert.deepEqual(reopened, data());
assert.deepEqual(stats(reopened), stats(data()));
console.log('基础养成检查通过（强化扣费及上限、换装和换方案、镶嵌伤害、五合一、洗练、步枪暴伤、核心校准与存档重读）。');
