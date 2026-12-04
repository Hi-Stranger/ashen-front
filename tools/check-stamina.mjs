import assert from 'node:assert/strict';
import { stages } from '../src/config.js';
import { openProfile, recordBattle } from '../src/profile.js';
import { spendBattleStamina, staminaState, STAMINA_CAP, STAMINA_RECOVERY_MS, STAMINA_SHORTAGE, useStaminaMaterial } from '../src/stamina.js';

const start = 1_800_000_000_000;
const minute = 60_000;
const state = (p, elapsed = 0) => staminaState(p, start + elapsed * minute);
const firstStage = stages[0];
const run = (state) => ({ state, hp: 100, maxHP: 100, kills: 10, seen: [], random: () => 0 });
const wallet = (entry) => [entry.stamina, entry.staminaUpdatedAt, entry.shop.materials.stamina];
let raw = JSON.stringify({ scrap: 999, shop: { materials: { stamina: 8 } } });
let allowWrite = true;
const storage = {
  getItem: () => raw,
  setItem: (_key, value) => {
    if (!allowWrite) throw new Error('storage unavailable');
    raw = value;
  },
};
let profile = openProfile(storage, start);
assert.deepEqual(wallet(profile.data), [30, start, 8]);
assert.deepEqual(wallet(JSON.parse(raw)), [30, start, 8]);
assert.equal(profile.data.scrap, 999);
assert.equal(openProfile({ getItem: () => null }, start).data.stamina, STAMINA_CAP);

const beforeDefeat = wallet(profile.data);
const loss = recordBattle(profile.data, firstStage, run('lost'), start);
assert.equal(loss.staminaSpent, 0);
assert.deepEqual(wallet(profile.data), beforeDefeat);

const settleVictory = (p, elapsed = 0) => recordBattle(p, firstStage, run('won'), start + elapsed * minute);
assert.equal(settleVictory(profile.data).staminaSpent, 5);
assert.deepEqual(wallet(profile.data), [25, start, 8]);
assert.deepEqual(state(profile.data, 9), { amount: 25, updatedAt: start, remainingMs: minute });
assert.deepEqual(state(profile.data, 11), { amount: 26, updatedAt: start + STAMINA_RECOVERY_MS, remainingMs: 9 * minute });
assert.equal(state(profile.data, 50).amount, 30);
assert.equal(state(profile.data, 500).amount, 30);
assert.equal(spendBattleStamina(profile.data, start + 11 * minute), undefined);
assert.deepEqual(wallet(profile.data), [21, start + 10 * minute, 8]);
assert.equal(state(profile.data, 5).amount, 21);
assert.equal(state(profile.data, 5).updatedAt, start + 10 * minute);
assert.equal(state(profile.data, 20).amount, 22);

assert.equal(useStaminaMaterial(profile.data, start + 1000 * minute), undefined);
assert.deepEqual(wallet(profile.data), [31, start + 1000 * minute, 7]);
assert.deepEqual(state(profile.data, 1100), { amount: 31, updatedAt: start + 1100 * minute, remainingMs: 0 });
assert.equal(settleVictory(profile.data, 1100).staminaSpent, 5);
assert.deepEqual(wallet(profile.data), [26, start + 1100 * minute, 7]);
assert.equal(state(profile.data, 1109).amount, 26);

profile.data.stamina = 4;
profile.data.staminaUpdatedAt = start;
const depleted = structuredClone(profile.data);
assert.equal(settleVictory(profile.data, 9), STAMINA_SHORTAGE);
assert.deepEqual(profile.data, depleted);
assert.equal(settleVictory(profile.data, 10).staminaSpent, 5);
assert.equal(profile.data.stamina, 0);
for (const bad of [-1, NaN, 2.5, Infinity]) {
  assert.equal(staminaState({ stamina: bad, staminaUpdatedAt: start }, start).amount, STAMINA_CAP);
}

profile = openProfile(storage, start);
const before = structuredClone(profile.data);
allowWrite = false;
const writeVictory = (p) => { assert.equal(settleVictory(p).staminaSpent, 5); };
assert.deepEqual(profile.change(writeVictory, { requireSave: true }), { saved: false });
assert.deepEqual(profile.change((p) => useStaminaMaterial(p, start), { requireSave: true }), { saved: false });
assert.deepEqual(profile.data, before);
assert.deepEqual(JSON.parse(raw), before);
allowWrite = true;
assert.deepEqual(profile.change(writeVictory, { requireSave: true }), { saved: true });
assert.deepEqual(profile.change((p) => useStaminaMaterial(p, start), { requireSave: true }), { saved: true });
assert.deepEqual(wallet(openProfile(storage, start).data), [26, start, 7]);
console.log('Stamina checks passed: migration, victory, defeat, recovery, clock rollback, overcap, insufficient stamina and atomic saves.');
