import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { DEFENSE, ENEMY_ENTRY_Y, enemies, skillById, stages } from '../src/config.js';

const step = 1 / 60;
const stats = {
  health: 0,
  crit: 0,
  critDamage: 0,
  control: 0,
};

function newBattle() {
  return new Battle(stages[0], stats, 1729);
}

function close(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${message} (${actual} !== ${expected})`);
}

assert.equal(enemies.length, 21);
for (const stage of stages) {
  const battle = new Battle(stage, stats, 1729);
  for (const [waveIndex, wave] of stage.waves.entries()) {
    for (const spec of enemies) {
      const label = `关卡 ${stage.id} / 波次 ${waveIndex + 1} / ${spec.id}`;
      const enemy = battle.spawn(spec.id, 360, undefined, waveIndex);
      const strength = spec.rank === 'boss' ? wave.bossStrength : 1;
      const totalHP = Math.round(spec.hp * stage.hp * wave.hpScale * strength);
      const armor = Math.round(totalHP * (spec.armorShare ?? 0));
      assert.equal(enemy.spec, spec, label);
      assert.equal(enemy.waveIndex, waveIndex, label);
      assert.equal(enemy.hp, totalHP - armor, label);
      assert.equal(enemy.maxHP, enemy.hp, label);
      assert.equal(enemy.armor, armor, label);
      assert.equal(enemy.maxArmor, armor, label);
      assert.equal(enemy.speedScale, wave.speedScale, label);
      assert.equal(enemy.damage, Math.round(spec.damage * wave.attackScale * Math.sqrt(strength)), label);
      assert.equal(enemy.x, enemy.previousX, label);
      assert.equal(enemy.y, ENEMY_ENTRY_Y, label);
      assert.equal(enemy.y, enemy.previousY, label);
      assert.deepEqual([enemy.slow, enemy.freeze, enemy.stun, enemy.burn], [0, 0, 0, 0], label);
      if (spec.rank === 'boss') {
        assert.deepEqual(battle.events.pop(), { kind: 'boss', name: spec.name, wave: waveIndex + 1 }, label);
      }
    }
    battle.enemies.length = 0;
  }
  assert.deepEqual([...battle.seen].sort(), enemies.map(({ id }) => id).sort());
}

const travel = newBattle();
const walker = travel.spawn('drifter', 330, 400);
const runner = travel.spawn('runner', 390, 400);
const charger = travel.spawn('alpha', 360, 400);
charger.phase = Math.PI / 2;
travel.updateEnemies(step, false);
assert.ok(runner.y > walker.y, '疾奔丧尸快于游荡丧尸');
close(charger.y - 400, charger.spec.speed * charger.speedScale * 1.38 * step, '突进倍率');
charger.phase = 0;
charger.slow = 1;
const beforeSlow = charger.y;
travel.updateEnemies(step, false);
close(charger.y - beforeSlow, charger.spec.speed * charger.speedScale * .5 * step, '减速倍率');

for (const [id, stop, attackInterval] of [
  ['drifter', DEFENSE - 12, 1.12],
  ['spitter', DEFENSE - 156, 1.12],
  ['signal', DEFENSE - 156, .88],
]) {
  const battle = newBattle();
  const enemy = battle.spawn(id, 360, stop - 1);
  battle.updateEnemies(.1);
  assert.equal(enemy.y, stop, id);
  battle.updateEnemies(.19);
  assert.equal(battle.hp, battle.maxHP, id);
  battle.updateEnemies(.02);
  assert.equal(battle.hp, battle.maxHP - enemy.damage, id);
  close(enemy.attackIn, .20 - .19 - .02 + attackInterval, `${id} 攻击间隔`);
}

const regeneration = newBattle();
const leech = regeneration.spawn('leech', 360, 500);
leech.hp -= 10;
const beforeHeal = leech.hp;
regeneration.updateEnemies(step, false);
close(leech.hp, beforeHeal + leech.maxHP * .022 * step, '再生倍率');
const healed = leech.hp;
const beforeStun = leech.y;
leech.stun = 1;
regeneration.updateEnemies(step, false);
assert.equal(leech.hp, healed, '眩晕期间停止再生');
assert.equal(leech.y, beforeStun, '眩晕期间停止移动');

const statuses = newBattle();
for (const id of ['drifter', 'frost', 'winter']) {
  const enemy = statuses.spawn(id, 360, 500);
  statuses.impact(enemy, { skill: skillById.rime, damage: 1, level: 1 });
  assert.equal(enemy.freeze > 0, id === 'drifter', id);
  assert.ok(enemy.slow > 0, id);
}
const vulnerable = statuses.spawn('drifter', 360, 500);
const beforeKnockback = vulnerable.y;
statuses.impact(vulnerable, { skill: skillById.shear, damage: 1, level: 1 });
close(beforeKnockback - vulnerable.y, 33, '基础击退');
statuses.impact(vulnerable, { skill: skillById.needle, damage: 1, level: 1 });
assert.ok(vulnerable.stun > 0, '可麻痹目标');
const airborne = statuses.spawn('spitter', 360, 500);
statuses.impact(airborne, { skill: skillById.pitch, damage: 1, level: 1 });
assert.equal(airborne.hp, airborne.maxHP, '空中目标无法被仅对地技能命中');
assert.equal(airborne.burn, 0, '被地面限定排除时不施加燃烧');

const damage = newBattle();
const cinder = damage.spawn('cinder', 360, 500);
close(damage.hurt(cinder, 10, skillById.ember, false), 10 * cinder.spec.resist.fire, '本体元素抗性');
const armored = damage.spawn('warden', 360, 500);
const beforeArmor = armored.armor;
damage.hurt(armored, 10, skillById.rifle, false);
close(armored.armor, beforeArmor - 10 * armored.spec.resist.kinetic, '护甲承伤倍率');
damage.hurt(armored, armored.armor / armored.spec.resist.kinetic + 5, skillById.rifle, false);
assert.equal(armored.armor, 0, '破甲');
close(armored.hp, armored.maxHP - 5, '破甲溢出按原始伤害');
assert.equal(damage.events.filter(({ kind }) => kind === 'armor').length, 1, '破甲事件只产出一次');

for (const spec of enemies.filter(({ splitInto }) => splitInto)) {
  const battle = newBattle();
  const parent = battle.spawn(spec.id, 360, 500, 6);
  battle.wave = 7;
  battle.hurt(parent, 1e6, skillById.rifle, false);
  const children = battle.enemies.slice(1);
  assert.deepEqual(children.map(({ spec: child }) => child.id), spec.splitInto, spec.id);
  assert.ok(children.every(({ waveIndex }) => waveIndex === parent.waveIndex), spec.id);
  assert.equal(battle.xp, spec.xp, spec.id);
  battle.hurt(children[0], 1e6, skillById.rifle, false);
  assert.equal(battle.xp, spec.xp + children[0].spec.xp, spec.id);
}

console.log(`敌人行为检查通过。已核对 ${enemies.length} 种敌人 × ${stages.length} 关 × ${stages[0].waves.length} 波的构造出生属性及代表性行为。`);
