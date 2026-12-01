import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { BOSS_WAVES, enemyById, skillById, skills, stages } from '../src/config.js';
import { equipmentAction, openProfile, recordBattle, research, stats } from '../src/profile.js';

const storage = { getItem: () => null, setItem() {} };
const priorities = { power: 30, cooldown: 45, evolve: 81, wide: 28, focused: 45, level: 56, learn: 60 };

function simulate(stage, profile, seed, bossEncounters = []) {
  const battle = new Battle(stage, stats(profile), seed);
  for (let frame = 0; frame < 18_000 && !['won', 'lost'].includes(battle.state); frame++) {
    if (battle.state === 'selecting') {
      assert.equal(battle.offer.length, 3);
      const choice = battle.offer.reduce((best, option, index) => {
        const support = battle.hp < battle.maxHP * .5 ? 72 : 0;
        const score = (option.type === 'repair' ? support : priorities[option.type]) + (option.spec?.mode === 'zone' ? 13 : 0);
        return score > best.score ? { score, index } : best;
      }, { score: -1, index: 0 });
      battle.choose(choice.index);
    }
    battle.step(1 / 60);
    for (const { kind, name } of battle.events) {
      if (kind === 'boss') bossEncounters.push({ wave: battle.wave + 1, level: battle.level, time: battle.time, name });
    }
    battle.events.length = 0;
  }
  return battle;
}

assert.equal(skills.length, 14);
assert.equal(stages.length, 30);
for (const skill of skills) {
  assert.ok(!skill.requires || skillById[skill.requires]);
  assert.ok(skill.range > 0);
}
for (const stage of stages) {
  assert.equal(stage.waves.length, 20);
  assert.ok(stage.waves.slice(0, 5).every(({ boss, elite }) => !boss && !elite));
  assert.deepEqual(stage.waves.flatMap(({ boss }, index) => boss ? [index + 1] : []), [10, 15, 20]);
  for (const [index, wave] of stage.waves.entries()) {
    for (const id of [...wave.normal, wave.elite, wave.boss].filter(Boolean)) assert.ok(enemyById[id], id);
    assert.ok(wave.normal.every((id) => enemyById[id].rank === 'normal'));
    if (wave.boss) assert.equal(enemyById[wave.boss].rank, 'boss');
    if (index > 0) {
      const previous = stage.waves[index - 1];
      assert.ok(wave.hpScale > previous.hpScale && wave.speedScale > previous.speedScale && wave.attackScale > previous.attackScale);
      assert.ok(wave.count >= previous.count && wave.interval <= previous.interval);
    }
  }
}

const fresh = openProfile(storage).data;

function isolatedBattle() {
  const battle = new Battle(stages[0], { ...stats(fresh), crit: 0 }, 1729);
  battle.spawnIn = 99;
  return battle;
}

for (const stage of stages) {
  const battle = new Battle(stage, stats(fresh), 1729);
  const formation = stage.waves[0].normal;
  for (let i = 0; i < 40 && battle.enemies.length < formation.length; i++) battle.updateWave(.1);
  assert.deepEqual(new Set(battle.enemies.map(({ spec }) => spec.id)), new Set(formation));
}
const race = isolatedBattle();
race.loadout = {};
for (const id of ['runner', 'drifter', 'bulwark', 'static', 'spitter']) race.spawn(id, 360, 400);
for (let i = 0; i < 60; i++) race.step(1 / 60);
const [runner, drifter, bulwark, staticEnemy, spitter] = race.enemies.map(({ y }) => y - 400);
assert.ok(runner > drifter && drifter > bulwark && runner > bulwark * 3);
assert.ok(staticEnemy > spitter * 1.5);
console.log(`同起点移动 1 秒 · 裂足者 ${Math.round(runner)} · 游荡者 ${Math.round(drifter)} · 覆甲者 ${Math.round(bulwark)}`);

let aimedShots = 0;
for (const skill of skills.filter(({ id, mode }) => id !== 'drop' && ['shot', 'blast', 'pierce', 'salvo'].includes(mode))) {
  for (const type of ['runner', 'lurker']) {
    for (const x of [42, 75, 140, 300, 500, 670]) {
      for (const y of [410, 550, 780, 920, 1015]) {
        const battle = isolatedBattle();
        battle.loadout = { [skill.id]: { level: 1, cooldown: 0, doctrine: '', evolved: false } };
        battle.spawn(type, x, y);
        const enemy = battle.enemies[0];
        enemy.phase = 1;
        enemy.hp = enemy.maxHP = 800;
        battle.step(1 / 60);
        assert.ok(battle.events.some(({ kind }) => kind === 'fire' || kind === 'deploy'), `${skill.id} 未发射`);
        battle.loadout = {};
        for (let i = 0; i < 60 && enemy.hp === 800; i++) battle.step(1 / 60);
        assert.ok(enemy.hp < 800, `${skill.id} 漏打 ${type} (${x}, ${y})`);
        aimedShots++;
      }
    }
  }
}
const testProjectile = (age, pierce) => ({
  x: 100, y: 660, vx: 10200, vy: 0, age, pierce, hit: new Set(),
  shot: { skill: skillById.needle, damage: 10, level: 1 },
});
for (const age of [0, .1]) {
  const battle = isolatedBattle();
  battle.loadout = {};
  battle.spawn('runner', 185, 620);
  const enemy = battle.enemies[0];
  enemy.spec = { ...enemy.spec, speed: 4800 };
  battle.projectiles.push(testProjectile(age, 1));
  battle.step(1 / 60);
  assert.equal(enemy.hp < enemy.maxHP, age > 0, '仅在子弹与敌人同时经过交点时命中');
}

const piercing = isolatedBattle();
piercing.loadout = {};
for (const [x, radius] of [[248, 20], [166, 17], [190, 50]]) {
  piercing.spawn('runner', x, 660);
  Object.assign(piercing.enemies.at(-1), { radius, freeze: 1 });
}
piercing.projectiles.push(testProjectile(.1, 2));
piercing.step(1 / 60);
assert.deepEqual(piercing.events.filter(({ kind }) => kind === 'hit').map(({ x }) => x), [190, 166]);
console.log(`${aimedShots} 次提前瞄准命中 · 通过交叉移动和穿透顺序检查`);

function airBattle(id, hasGroundTarget = true) {
  const battle = isolatedBattle();
  battle.loadout = { [id]: { level: 1, cooldown: 0, doctrine: '', evolved: false } };
  battle.spawn('static', 360, 788);
  if (hasGroundTarget) battle.spawn('drifter', 360, 684);
  for (const enemy of battle.enemies) {
    enemy.hp = enemy.maxHP = 800;
    enemy.freeze = 3;
  }
  return battle;
}

for (const { id } of skills.filter(({ groundOnly }) => groundOnly)) {
  const onlyAir = airBattle(id, false);
  onlyAir.step(1 / 60);
  assert.equal(onlyAir.projectiles.length + onlyAir.zones.length, 0, `${id} 不会瞄准空中敌人`);
  assert.equal(onlyAir.loadout[id].cooldown, 0);

  const mixed = airBattle(id);
  const [flyer, ground] = mixed.enemies;
  for (let i = 0; i < 45; i++) mixed.step(1 / 60);
  assert.equal(flyer.hp, flyer.maxHP, `${id} 误伤空中敌人`);
  assert.equal(flyer.burn + flyer.slow, 0);
  assert.ok(ground.hp < ground.maxHP, `${id} 应击中地面敌人`);
  if (id === 'crawler') {
    assert.equal(mixed.projectiles[0].hit.has(flyer.id), false);
    assert.equal(mixed.projectiles[0].pierce, skillById.crawler.count - 1);
    assert.ok(ground.y < 684, '履带车击退地面敌人');
  }
}

for (const { id } of skills.filter(({ groundOnly }) => !groundOnly)) {
  const battle = airBattle(id, false);
  const [flyer] = battle.enemies;
  for (let i = 0; i < 50; i++) battle.step(1 / 60);
  assert.ok(flyer.hp < flyer.maxHP, `${id} 应击中空中敌人`);
}
console.log('地面技能跳过空中目标 · 对空武器通过伤害检查');

const openingLevels = [];
const opening = Array.from({ length: 60 }, (_, i) => {
  const bosses = [];
  const result = simulate(stages[0], fresh, i + 1, bosses);
  assert.ok(bosses[0]?.level >= 5, `种子 ${i + 1} 在首领登场前强化不足`);
  openingLevels.push(bosses[0].level);
  if (result.state === 'won') assert.deepEqual(bosses.map(({ wave }) => wave), BOSS_WAVES);
  return result.state;
}).filter((state) => state === 'won').length;
const finale = Array.from({ length: 60 }, (_, i) => simulate(stages.at(-1), fresh, i + 1))
  .filter((battle) => battle.state === 'lost').length;
assert.ok(opening >= 57, `首关胜利 ${opening}/60`);
assert.ok(finale >= 57, `零成长末关失败 ${finale}/60`);
console.log(`首关胜利 ${opening}/60 · 零成长末关失败 ${finale}/60`);
console.log(`首关首领登场等级 Lv.${Math.min(...openingLevels)}–${Math.max(...openingLevels)}`);

for (const offset of [0, 130, 280]) {
  const profile = openProfile(storage);
  for (const stage of stages) {
    const bosses = [];
    const result = simulate(stage, profile.data, stage.id + offset, bosses);
    assert.equal(result.state, 'won', `种子 ${stage.id + offset} · 第 ${stage.id} 关`);
    assert.deepEqual(bosses.map(({ wave }) => wave), BOSS_WAVES);
    assert.ok(bosses[0].level >= 5);
    profile.change((p) => {
      const reward = recordBattle(p, stage, result);
      if (stage.id % 2 === 0) research(p, 'firepower');
      if (stage.id % 3 === 0) research(p, 'barrier');
      if (stage.id % 4 === 0) research(p, 'arsenal');
      const [gear, gem] = reward.loot;
      const worn = p.gear.find(({ id }) => id === p.equipped[gear.slot]);
      if (!worn || gear.quality > worn.quality) {
        assert.equal(equipmentAction(p, 'equip', gear.id), undefined);
        if (!gem.slot || gear.slot === gem.slot) assert.equal(equipmentAction(p, 'socket', gear.id, gem.id), undefined);
      }
    });
  }
  assert.equal(profile.data.wins, 30);
  console.log(`成长路径 ${offset} · 30/30 关通关`);
}
