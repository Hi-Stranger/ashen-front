import assert from 'node:assert/strict';
import { stages } from '../src/config.js';
import { openProfile, recordBattle } from '../src/profile.js';

let saved = null;
const storage = { getItem: () => saved, setItem: (_key, value) => { saved = value; } };
let profile = openProfile(storage);
profile.change((p) => { p.shop.materials.recruit = 2; });
const stage = stages[0];
const battle = (state, hp, kills = 20) => ({ state, hp, maxHP: 100, kills, seen: ['drifter'], random: () => 0 });
const settle = (run) => {
  let reward;
  assert.deepEqual(profile.change((p) => { reward = recordBattle(p, stage, run); }), { saved: true });
  return reward;
};

// A live or paused run must not change any resources or attempt counters.
for (const state of ['playing', 'paused', 'selecting']) {
  const before = structuredClone(profile.data);
  assert.throws(() => profile.change((p) => recordBattle(p, stage, battle(state, 100))), /before it ends/);
  assert.deepEqual(profile.data, before);
  assert.deepEqual(openProfile(storage).data, before);
}

// An unsupported difficulty sharing a stage ID must never use the normal progress or economy.
const beforeUnsupported = structuredClone(profile.data);
for (const state of ['won', 'lost']) {
  const unsupported = { ...stage, difficulty: 'elite' };
  const result = profile.change((p) => recordBattle(p, unsupported, battle(state, 100)));
  assert.deepEqual(result, { error: '该难度暂不可结算' });
  assert.deepEqual(profile.data, beforeUnsupported);
  assert.deepEqual(openProfile(storage).data, beforeUnsupported);
}

const loss = settle(battle('lost', 0, 20));
assert.equal(loss.stars, 0);
assert.deepEqual([loss.scrap, loss.intel, loss.xp, loss.loot.length, loss.recruit], [26, 0, 13, 0, 0]);
assert.equal(profile.data.shop.materials.recruit, 2);
assert.deepEqual([profile.data.attempts, profile.data.wins, profile.data.unlocked], [1, 0, 1]);
assert.equal(profile.data.cleared[1], undefined);

const first = settle(battle('won', 49));
assert.equal(first.stars, 1);
assert.deepEqual([first.first, first.diamonds, first.blueprints, first.coins, first.loot.length, first.recruit], [true, 100, 65, 460, 2, 1]);
assert.equal(profile.data.shop.materials.recruit, 3);
assert.deepEqual([profile.data.attempts, profile.data.wins, profile.data.unlocked, profile.data.cleared[1]], [2, 1, 2, 1]);
profile = openProfile(storage);
assert.deepEqual([profile.data.shop.diamonds, profile.data.shop.coins, profile.data.shop.materials.weapon], [100, 460, 65]);
assert.equal(profile.data.shop.materials.recruit, 3);

// Distinct replays may improve stars, but must not award first-clear bonuses again.
for (const [hp, attemptStars, bestStars] of [[50, 2, 2], [84, 2, 2], [85, 3, 3], [49, 1, 3]]) {
  const reward = settle(battle('won', hp));
  assert.deepEqual([reward.first, reward.diamonds, reward.blueprints, reward.coins, reward.loot.length, reward.recruit], [false, 0, 35, 250, 2, 1]);
  assert.equal(profile.data.shop.materials.recruit, 3 + profile.data.wins - 1);
  assert.equal(reward.stars, attemptStars);
  assert.equal(profile.data.cleared[1], bestStars);
}
assert.deepEqual([profile.data.attempts, profile.data.wins, profile.data.shop.diamonds, profile.data.shop.coins, profile.data.shop.materials.weapon], [6, 5, 100, 1460, 205]);
assert.equal(profile.data.shop.materials.recruit, 7);
assert.deepEqual(openProfile(storage).data, profile.data);
console.log('Battle settlement checks passed: terminal states, difficulty isolation, defeat without recruit, first clear and replay recruit rewards, star thresholds and save reload.');
