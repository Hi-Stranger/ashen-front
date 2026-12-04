import assert from 'node:assert/strict';
import { progression } from '../src/config.js';
import { openProfile, stats } from '../src/profile.js';
import { claimLevelPack, claimShopOffer, diamondBonus, drawChest, shopOffers, shopQuantity } from '../src/shop.js';

const key = 'ashen-front-profile-v1';
function saveStorage(saved = null) {
  let value = saved === null ? null : JSON.stringify(saved);
  return {
    getItem(id) { assert.equal(id, key); return value; },
    setItem(id, next) { assert.equal(id, key); value = next; },
    removeItem(id) { assert.equal(id, key); value = null; },
  };
}

const newStorage = saveStorage();
const fresh = openProfile(newStorage);
const wallet = (p) => ['coins', 'diamonds', 'standardKeys', 'brilliantKeys'].map((id) => shopQuantity(p, id));
assert.deepEqual(wallet(fresh.data), [0, 0, 0, 0]);
assert.equal(fresh.data.gear.length, progression.slots.length);
assert.deepEqual(Object.values(fresh.data.equipped), fresh.data.gear.map(({ id }) => id));
assert.deepEqual(openProfile(newStorage).data, fresh.data);

const gear = { id: 'old-head', gem: false, slot: 'head', quality: 2, level: 3, affixes: [{ stat: 'crit', value: .03 }] };
const gem = { id: 'old-gem', gem: true, slot: 'head', quality: 4, level: 0, locked: true };
const oldFields = {
  wins: 1, cleared: { 1: 3, 15: 2 }, equipped: { head: gear.id }, reserve: { head: gear.id },
  supplyClaimed: true, claimed: ['first-win'], gear: [{ ...gear, socket: gem.id }],
  gems: [{ ...gem, affixes: [{ stat: 'power', skill: 'ember', value: .38 }, { stat: 'area', value: -.12 }] }],
};
const preShop = openProfile(saveStorage(oldFields)).data;
assert.deepEqual(wallet(preShop), [0, 0, 0, 0]);
assert.deepEqual(preShop.equipped, oldFields.equipped);
assert.deepEqual(preShop.gear, [{ ...gear, sockets: [gem.id] }]);

const shopStorage = saveStorage({ ...oldFields, shop: {
  coins: 640, diamonds: 125, standardKeys: 3, brilliantKeys: 7,
  materials: { stamina: 36, weapon: 12 }, levelPackBought: true, levelPacks: { 1: true },
  diamondBonuses: { 'diamonds-60': true }, daily: { day: '2026-12-04', purchases: { 'daily-stamina-6': 2 } },
} });
const profile = openProfile(shopStorage);
assert.deepEqual(wallet(profile.data), [640, 125, 3, 7]);
assert.deepEqual(profile.data.gear, preShop.gear);
assert.deepEqual(profile.data.equipped, oldFields.equipped);
assert.deepEqual(profile.data.reserve, oldFields.reserve);
assert.deepEqual(profile.data.claimed, oldFields.claimed);
assert.equal(profile.data.supplyClaimed, true);
assert.equal(profile.data.gems[0].locked, true);
assert.equal(stats(profile.data).skillBonus.ember, .2);
assert.equal(claimLevelPack(profile.data, 1), '已领取');
assert.equal(claimLevelPack(profile.data, 15), '已领取');
assert.equal(diamondBonus(profile.data, shopOffers['diamonds-60']), 0);
assert.equal(shopQuantity(profile.data, 'stamina'), 36);
assert.deepEqual(profile.data.shop.daily.draws, {});

assert.deepEqual(profile.change((p) => {
  const rewards = drawChest(p, 'standard', 'single', () => .01);
  assert.equal(rewards.length, 1);
  assert.equal(claimShopOffer(p, 'daily-stamina-6', new Date(2026, 11, 4, 12), true), '今日领取次数已用完');
  assert.equal(claimShopOffer(p, 'daily-stamina-6', new Date(2026, 11, 5), true), 6);
  p.gems[0].affixes = [{ stat: 'power', skill: 'ember', value: .25 }];
}), { saved: true });

const reloaded = openProfile(shopStorage).data;
assert.deepEqual(reloaded, profile.data);
assert.deepEqual(wallet(reloaded), [640, 125, 2, 7]);
assert.equal(shopQuantity(reloaded, 'stamina'), 42);
assert.equal(reloaded.shop.daily.purchases['daily-stamina-6'], 1);
assert.equal(stats(reloaded).skillBonus.ember, .25);

const multiSocketGear = { ...gear, sockets: [null, null, gem.id] };
const modernStorage = saveStorage({ ...reloaded, gear: [multiSocketGear] });
const modern = openProfile(modernStorage);
assert.deepEqual(modern.data.gear, [multiSocketGear]);
assert.equal(stats(modern.data).skillBonus.ember, .25);
assert.deepEqual(modern.change((p) => claimLevelPack(p, 15)), { error: '已领取' });
assert.deepEqual(openProfile(modernStorage).data, modern.data);

const partialStorage = saveStorage({ ...oldFields, gear: [null, ...oldFields.gear], shop: {
  standardKeys: 2, materials: { stamina: 6 }, daily: { day: '2026-12-04', draws: null, purchases: { 'daily-stamina-6': 1 } },
} });
const partial = openProfile(partialStorage).data;
assert.deepEqual(partial.gear, preShop.gear);
assert.deepEqual(partial.shop.daily.draws, {});
assert.equal(partial.shop.daily.purchases['daily-stamina-6'], 1);
assert.deepEqual(wallet(partial), [0, 0, 2, 0]);
assert.equal(shopQuantity(partial, 'stamina'), 6);

const shared = saveStorage();
const first = openProfile(shared);
const second = openProfile(shared);
assert.deepEqual(first.change((p) => {
  p.shop.coins = 500;
  p.activeBattle = { id: 'battle', owner: 'first', snapshot: { wave: 2 } };
}), { saved: true });
assert.deepEqual(second.change((p) => { p.shop.diamonds = 100; }), { saved: true });
assert.deepEqual(wallet(second.data), [500, 100, 0, 0]);
assert.deepEqual(second.data.activeBattle, first.data.activeBattle);
assert.deepEqual(second.change((p) => { p.activeBattle.owner = 'second'; }, {
  requireSave: true, battleId: 'battle', battleOwner: 'first',
}), { saved: true });
const rejected = first.change(() => assert.fail('The previous owner cannot mutate the save'), {
  requireSave: true, battleId: 'battle', battleOwner: 'first',
});
assert.equal(rejected.conflict, true);
assert.deepEqual(first.data, second.data);

console.log('新档 6 件初始装备，钱包为 0；旧档样本保留 3/7 把钥匙、36 体力与领取记录，消费和领取后重载为 2/7 把钥匙、42 体力，装备及镶嵌保持。');
