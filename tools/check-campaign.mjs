import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { BOSS_WAVES, DEFENSE, HEIGHT, enemyById, skillById, skillCooldown, skillTriggerLine, skills, stages } from '../src/config.js';
import { GEAR_SOCKET_COUNT, coreSkills, equipmentAction, openProfile, recordBattle, research, stats } from '../src/profile.js';
import { STAMINA_BATTLE_COST, STAMINA_RECOVERY_MS } from '../src/stamina.js';
import { tuneCore } from '../src/armory.js';
import { coreLevelCap } from '../src/core-perks.js';
import { claimShopOffer, drawChest } from '../src/shop.js';

function campaignStorage() {
  let raw = null;
  return {
    getItem: () => raw,
    setItem: (_key, value) => { raw = value; },
  };
}
const priorities = { power: 30, cooldown: 45, evolve: 81, wide: 28, focused: 45, level: 56, learn: 60 };
const representativeStages = new Set([1, 3, 13, 19, 25, 30]);
const seconds = (time) => Number(time.toFixed(2));

function simulate(stage, profile, seed, bossEncounters = [], timing) {
  const battle = new Battle(stage, stats(profile), seed);
  for (let frame = 0; frame < 21_600 && !['won', 'lost'].includes(battle.state); frame++) {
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
    for (const { kind, name, wave, skill } of battle.events) {
      if (kind === 'boss') bossEncounters.push({ wave, level: battle.level, time: battle.time, name });
      if (!timing) continue;
      if (kind === 'fire' && skill === 'rifle') timing.firstShot ??= seconds(battle.time);
      if (kind === 'hit') timing.firstHit ??= seconds(battle.time);
    }
    if (timing && battle.state === 'selecting') timing.firstUpgrade ??= seconds(battle.time);
    battle.events.length = 0;
  }
  return battle;
}

assert.equal(skills.length, 14);
assert.equal(stages.length, 30);
assert.deepEqual(stages[0].waves.slice(0, 4).map(({ count }) => count), [16, 17, 18, 19]);
for (const skill of skills) {
  assert.ok(!skill.requires || skillById[skill.requires]);
  assert.ok(skill.range > 0);
  assert.ok(skill.triggerDepth > 0 && skill.triggerDepth < 1);
}
for (const stage of stages) {
  assert.equal(stage.waves.length, 20);
  for (const { normal } of stage.waves.slice(0, 4)) assert.deepEqual(normal, ['drifter', 'runner']);
  assert.ok(stage.waves.slice(0, 5).every(({ boss, elite }) => !boss && !elite));
  assert.deepEqual(stage.waves.flatMap(({ boss }, index) => boss ? [index + 1] : []), [10, 15, 20]);
  for (const [index, wave] of stage.waves.entries()) {
    assert.ok(wave.count >= 6);
    for (const id of [...wave.normal, wave.elite, wave.boss].filter(Boolean)) assert.ok(enemyById[id], id);
    assert.ok(wave.normal.every((id) => enemyById[id].rank === 'normal'));
    if (wave.boss) assert.equal(enemyById[wave.boss].rank, 'boss');
    if (index > 0) {
      const previous = stage.waves[index - 1];
      assert.ok(wave.hpScale > previous.hpScale && wave.speedScale > previous.speedScale && wave.attackScale > previous.attackScale);
      assert.ok(wave.count > previous.count && wave.interval <= previous.interval);
      assert.ok(wave.count + Number(Boolean(wave.elite)) + Number(Boolean(wave.boss))
        > previous.count + Number(Boolean(previous.elite)) + Number(Boolean(previous.boss)));
    }
  }
}
assert.ok(stages[2].waves[4].normal.includes('bulwark'), '断桥入口在第 5 波引入防暴丧尸');

const fresh = { ...openProfile(campaignStorage()).data, equipped: {} };

function isolatedBattle() {
  const battle = new Battle(stages[0], { ...stats(fresh), crit: 0 }, 1729);
  battle.spawnIn = 99;
  return battle;
}

const openingHits = new Map();
for (const [waveIndex, { normal }] of stages[0].waves.entries()) {
  for (const id of normal) {
    const battle = isolatedBattle();
    const enemy = battle.spawn(id, 360, 690, waveIndex);
    enemy.freeze = 8;
    let hits = 0;
    for (let i = 0; i < 360 && enemy.hp > 0; i++) {
      battle.step(1 / 60);
      hits += battle.events.filter(({ kind, skill }) => kind === 'hit' && skill === 'rifle').length;
      battle.events.length = 0;
    }
    assert.ok(enemy.hp <= 0 && hits >= 5 && hits <= 10, `${enemy.spec.name} · 第 ${waveIndex + 1} 波 · ${hits} 发`);
    const counts = openingHits.get(enemy.spec.name) ?? [];
    counts.push(hits);
    openingHits.set(enemy.spec.name, counts);
  }
}
console.log('首关一级步枪（无装备、无暴击） · ' + [...openingHits].map(([name, hits]) =>
  `${name} ${Math.min(...hits)}–${Math.max(...hits)} 发`).join(' · '));

const continuous = new Battle({
  ...stages[0],
  waves: [
    { count: 1, interval: .5, normal: ['split'], elite: 'alpha', boss: 'gate' },
    { count: 1, interval: .5, normal: ['runner'], hpScale: 1.6 },
  ],
}, stats(fresh), 1729);
continuous.loadout = {};
continuous.updateWave(.4);
continuous.updateWave(.5);
assert.equal(continuous.wave, 0, '首领和精英也算入本波刷怪进度');
continuous.updateWave(.5);
assert.equal(continuous.wave, 1);
assert.equal(continuous.spawnIndex, 1, '上一波刷完当帧刷出下一波第一只丧尸');
assert.deepEqual(continuous.enemies.map(({ spec, waveIndex }) => [spec.id, waveIndex]), [
  ['split', 0], ['alpha', 0], ['gate', 0], ['runner', 1],
]);
assert.deepEqual(continuous.events, [
  { kind: 'boss', name: enemyById.gate.name, wave: 1 },
  { kind: 'wave', wave: 2 },
]);
continuous.hurt(continuous.enemies[0], 1000, skillById.rifle, false);
assert.deepEqual(continuous.enemies.slice(-2).map(({ waveIndex, maxHP }) => [waveIndex, maxHP]),
  [[0, enemyById.drifter.hp], [0, enemyById.runner.hp]]);
continuous.xp = 0;
continuous.step(2);
assert.equal(continuous.state, 'playing', '末波已刷完，旧波敌人仍需要清理');
continuous.enemies = [];
continuous.step(2);
assert.equal(continuous.state, 'won');
console.log('同帧接波、旧波敌人和末波清场结算通过');

assert.ok(Math.abs(skillTriggerLine(skillById.arc) - (HEIGHT - HEIGHT / 3)) < 1e-8);
for (const skill of skills) {
  const battle = isolatedBattle();
  const weapon = { level: 1, cooldown: 0, doctrine: '', evolved: false };
  battle.loadout = { [skill.id]: weapon };
  const boundary = skillTriggerLine(skill);
  battle.spawn('drifter', 360, boundary - 2);
  const enemy = battle.enemies[0];
  Object.assign(enemy, { hp: 10_000, maxHP: 10_000, freeze: 10 });
  battle.step(1 / 60);
  assert.equal(weapon.cooldown, 0, `${skill.id} 在范围外误释放`);
  enemy.y = boundary + 2;
  battle.step(1 / 60);
  assert.ok(weapon.cooldown > 0, `${skill.id} 未在入圈后释放`);
}
console.log('14 项技能均在目标入圈后才释放');

const drive = isolatedBattle();
drive.loadout = { crawler: { level: 1, cooldown: 0, doctrine: '', evolved: false } };
drive.spawn('bulwark', 360, 610);
const obstruction = drive.enemies[0];
Object.assign(obstruction, { hp: 800, maxHP: 800, freeze: 10 });
for (let i = 0; i < 60; i++) drive.step(1 / 60);
assert.equal(obstruction.hp, 800, '履带车尚未驶到目标');
assert.ok(Math.abs(drive.projectiles[0].age - 1) < 1e-8);
assert.ok(Math.abs(drive.projectiles[0].y - 736) < 1e-8);
while (drive.projectiles.length && drive.time < 3) drive.step(1 / 60);
assert.ok(obstruction.hp < 800 || obstruction.armor < obstruction.maxArmor, '履带车抵达后造成伤害');
assert.equal(drive.projectiles.length, 0);
assert.ok(drive.time >= 2.58 && drive.time <= 2.61, '履带车跑完全程约 2.6 秒');

const dropFlight = isolatedBattle();
dropFlight.loadout = { drop: { level: 1, cooldown: 0, doctrine: '', evolved: false } };
dropFlight.spawn('drifter', 360, 600);
Object.assign(dropFlight.enemies[0], { hp: 800, maxHP: 800, freeze: 10 });
for (let i = 0; i < 45; i++) dropFlight.step(1 / 60);
assert.ok(!dropFlight.events.some(({ kind }) => kind === 'blast'));
for (let i = 0; i < 25; i++) dropFlight.step(1 / 60);
assert.equal(dropFlight.events.filter(({ kind }) => kind === 'blast').length, 1);
assert.equal(dropFlight.zones.length, 0);
console.log('履带车完整行程约 2.6 秒 · 空投到达后只爆炸一次');

const passives = isolatedBattle();
passives.loadout = {};
passives.spawn('bulwark', 360, 800);
const armored = passives.enemies[0];
const armorHP = armored.armor;
passives.hurt(armored, 10, skillById.rifle, false);
assert.equal(armored.hp, armored.maxHP);
assert.ok(armored.armor < armorHP);
const remainingArmor = armored.armor;
passives.hurt(armored, remainingArmor / armored.spec.resist.kinetic + 12, skillById.rifle, false);
assert.equal(armored.armor, 0);
assert.ok(Math.abs(armored.hp - (armored.maxHP - 12)) < 1e-8);
assert.equal(passives.events.filter(({ kind }) => kind === 'armor').length, 1);

passives.spawn('drifter', 380, 850);
const stunned = passives.enemies.at(-1);
stunned.hp = stunned.maxHP = 800;
passives.impact(stunned, { skill: skillById.arc, damage: 20, level: 1 });
assert.equal(stunned.stun, 1);
for (let i = 0; i < 58; i++) passives.step(1 / 60);
assert.equal(stunned.y, 850);
for (let i = 0; i < 3; i++) passives.step(1 / 60);
assert.ok(stunned.y > 850);

const iceControl = isolatedBattle();
iceControl.loadout = {};
const frozen = iceControl.spawn('drifter', 360, 700);
frozen.hp = frozen.maxHP = 800;
iceControl.impact(frozen, { skill: skillById.hail, damage: 1, level: 1, freeze: 1 });
assert.equal(frozen.freeze, 1);
for (let i = 0; i < 12; i++) iceControl.step(1 / 60);
const remainingFreeze = frozen.freeze;
iceControl.impact(frozen, { skill: skillById.rime, damage: 1, level: 1 });
assert.equal(frozen.freeze, remainingFreeze, '较短冰冻不可截断已有冰冻');
for (let i = 0; i < 40; i++) iceControl.step(1 / 60);
assert.equal(frozen.y, 700, '原冰冻结束前不得移动');
for (let i = 0; i < 10; i++) iceControl.step(1 / 60);
assert.ok(frozen.y > 700, '冰冻结束后恢复移动');
iceControl.impact(frozen, { skill: skillById.hail, damage: 1, level: 1, freeze: 1 });
assert.equal(frozen.freeze, 1, '较长冰冻可延长状态');
console.log('连续冰冻保留较长剩余时间并在结束后恢复移动');

const burn = isolatedBattle();
burn.loadout = {};
burn.spawn('drifter', 360, 700);
const burned = burn.enemies[0];
burned.hp = burned.maxHP = 800;
burn.impact(burned, { skill: skillById.ember, damage: 40, level: 1 });
for (let i = 0; i < 181; i++) burn.step(1 / 60);
assert.equal(burn.events.filter(({ kind }) => kind === 'burn').length, 6);
assert.ok(Math.abs(burned.hp - (800 - 40 - 40 * .26 * 3)) < 1e-8);
const splitBlast = isolatedBattle();
splitBlast.spawn('split', 360, 650);
splitBlast.blast({ x: 360, y: 650 }, { skill: skillById.ember, radius: 120, damage: 10_000, level: 1 });
assert.deepEqual(splitBlast.enemies.filter(({ hp }) => hp > 0).map(({ spec }) => spec.id), ['drifter', 'runner']);
console.log('护甲承伤、护甲破裂溢出、电击停顿与燃烧伤害通过');

for (const id of ['ember', 'vortex', 'drop']) {
  const spec = skillById[id];
  for (const bonus of [0, .56]) {
    const battle = isolatedBattle();
    const weapon = { level: bonus ? spec.maxLevel : 1, cooldown: 0, doctrine: '', evolved: bonus > 0 };
    battle.stats.cooldown = bonus;
    battle.loadout = { [id]: weapon };
    battle.spawn('bulwark', 360, 900);
    Object.assign(battle.enemies[0], { hp: 100_000, maxHP: 100_000, freeze: 30 });
    const times = [];
    for (let step = 0; step < 600 && times.length < 2; step++) {
      const previous = weapon.cooldown;
      battle.step(1 / 60);
      if (weapon.cooldown > previous) times.push(battle.time);
    }
    const minimum = id === 'vortex' ? .60 : .46;
    const interval = skillCooldown(spec, weapon, bonus);
    assert.equal(interval, spec.interval * (bonus ? minimum : 1));
    assert.equal(times.length, 2, id);
    assert.ok(Math.abs(times[1] - times[0] - interval) <= 1 / 60 + 1e-8, id);
  }
}
console.log('榴弹、旋涡炮、空投的基础与满强化复放间隔通过');

for (const stage of stages) {
  const battle = new Battle(stage, stats(fresh), 1729);
  const formation = stage.waves[0].normal;
  for (let i = 0; i < 40 && battle.enemies.length < formation.length; i++) battle.updateWave(.1);
  assert.deepEqual(new Set(battle.enemies.map(({ spec }) => spec.id)), new Set(formation));
}
for (const stage of stages) {
  for (const seed of [1, 2]) {
    const battle = new Battle(stage, stats(fresh), seed);
    battle.loadout = {};
    for (let frame = 0; frame < 3600 && battle.wave < 3 && battle.state === 'playing'; frame++) battle.step(1 / 60);
    assert.equal(battle.wave, 3, `第 ${stage.id} 关进入第 4 波`);
    assert.equal(battle.hp, battle.maxHP, `第 ${stage.id} 关前三波防线应无伤`);
    assert.ok(battle.enemies.every(({ y }) => y < DEFENSE - 12), `第 ${stage.id} 关前三波有丧尸触底`);
  }
}
console.log('30 关前三波零击杀 · 全部进入第 4 波、无触底');
const race = isolatedBattle();
race.loadout = {};
for (const id of ['runner', 'drifter', 'bulwark', 'static', 'spitter']) race.spawn(id, 360, 400);
for (let i = 0; i < 60; i++) race.step(1 / 60);
const [runner, drifter, bulwark, staticEnemy, spitter] = race.enemies.map(({ y }) => y - 400);
assert.ok(runner < enemyById.runner.speed && drifter < enemyById.drifter.speed && bulwark < enemyById.bulwark.speed);
assert.ok(runner > drifter && drifter > bulwark && runner > bulwark * 2);
assert.ok(staticEnemy > spitter * 1.4);
console.log(`同起点移动 1 秒 · 疾奔丧尸 ${Math.round(runner)} · 游荡丧尸 ${Math.round(drifter)} · 防暴丧尸 ${Math.round(bulwark)}`);

let aimedShots = 0;
for (const skill of skills.filter(({ id, mode }) => id !== 'drop' && ['shot', 'blast', 'pierce', 'salvo'].includes(mode))) {
  for (const type of ['runner', 'lurker']) {
    for (const x of [42, 75, 140, 300, 500, 670]) {
      for (const y of [410, 550, 780, 920, 1015]) {
        const battle = isolatedBattle();
        battle.loadout = { [skill.id]: { level: 1, cooldown: 0, doctrine: '', evolved: false } };
        battle.spawn(type, x, Math.max(y, skillTriggerLine(skill) + 2));
        const enemy = battle.enemies[0];
        enemy.phase = 1;
        enemy.hp = enemy.maxHP = 800;
        battle.step(1 / 60);
        assert.ok(battle.events.some(({ kind }) => kind === 'fire' || kind === 'deploy'), `${skill.id} 未发射`);
        battle.loadout = {};
        const flightSteps = Math.ceil(skill.range / skill.speed * 60) + 1;
        for (let i = 0; i < flightSteps && enemy.hp === 800; i++) battle.step(1 / 60);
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
const shortFlight = isolatedBattle();
shortFlight.loadout = {};
shortFlight.spawn('runner', 185, 660);
const distant = shortFlight.enemies[0];
distant.freeze = 1;
shortFlight.projectiles.push({ ...testProjectile(.1, 1), distanceLeft: 30 });
shortFlight.step(1 / 60);
assert.equal(distant.hp, distant.maxHP, '弹丸到达最大射程后停止');
assert.equal(shortFlight.projectiles.length, 0);
for (const age of [0, .1]) {
  const battle = isolatedBattle();
  battle.loadout = {};
  battle.spawn('runner', 185, 620);
  const enemy = battle.enemies[0];
  enemy.spec = { ...enemy.spec, speed: 4800 };
  enemy.speedScale = .86;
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
  battle.spawn('static', 360, Math.max(788, skillTriggerLine(skillById[id]) + 30));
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
  for (let i = 0; i < 90; i++) mixed.step(1 / 60);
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
  for (let i = 0; i < 90; i++) battle.step(1 / 60);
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
  const campaignStart = 1_800_000_000_000;
  const profile = openProfile(campaignStorage(), campaignStart);
  let retries = 0;
  for (const stage of stages) {
    const bosses = [];
    const openingSeed = stage.id + offset;
    let seed = openingSeed;
    const representative = representativeStages.has(stage.id);
    let timing = representative ? {} : undefined;
    let result = simulate(stage, profile.data, seed, bosses, timing);
    if (result.state === 'lost') {
      retries += 1;
      bosses.length = 0;
      seed += 997;
      timing = representative ? {} : undefined;
      result = simulate(stage, profile.data, seed, bosses, timing);
    }
    assert.equal(result.state, 'won', `种子 ${stage.id + offset} · 第 ${stage.id} 关`);
    assert.deepEqual(bosses.map(({ wave }) => wave), BOSS_WAVES);
    assert.ok(bosses[0].level >= 5);
    profile.change((p) => {
      const settledAt = campaignStart + (stage.id - 1) * STAMINA_BATTLE_COST * STAMINA_RECOVERY_MS;
      const reward = recordBattle(p, stage, result, settledAt);
      assert.equal(reward.staminaSpent, STAMINA_BATTLE_COST);
      if (representative) {
        assert.ok(timing.firstShot <= timing.firstHit && timing.firstHit <= timing.firstUpgrade);
        const { loot, ...rewards } = reward;
        console.log(JSON.stringify({ stage: stage.id, route: offset, openingSeed, seed, ...timing,
          bosses: bosses.map(({ wave, level, time }) => ({ wave, level, time: seconds(time) })),
          duration: seconds(result.time), kills: result.kills, hp: result.hp, maxHP: result.maxHP,
          rewards: { ...rewards, loot: loot.map(({ slot, quality, gem }) => ({ slot, quality, gem })) },
        }));
      }
      if (stage.id % 2 === 0) research(p, 'firepower');
      if (stage.id % 3 === 0) research(p, 'barrier');
      if (stage.id % 4 === 0) research(p, 'arsenal');
      const [gear] = reward.loot;
      const worn = p.gear.find(({ id }) => id === p.equipped[gear.slot]);
      if (!worn || gear.quality > worn.quality) {
        assert.equal(equipmentAction(p, 'equip', gear.id), undefined);
      }
      if (stage.id === 1) assert.equal(claimShopOffer(p, 'diamonds-330'), 600);
      if ([1, 8, 15].includes(stage.id)) assert.equal(drawChest(p, 'standard', 'ten', result.random).length, 10);
      if (stage.id % 3 === 1) {
        const mostUsed = Object.entries(result.damageBySkill).filter(([id]) => coreSkills.includes(id) && (p.coreLevels[id] ?? 0) < coreLevelCap(id))
          .sort(([, a], [, b]) => b.boss + b.other - a.boss - a.other);
        if (mostUsed.length) tuneCore(p, mostUsed[0][0]);
      }
      const installed = new Set(p.gear.flatMap((item) => item.sockets));
      for (const equipped of p.gear.filter((item) => p.equipped[item.slot] === item.id)) {
        const options = p.gems.filter((gem) => !installed.has(gem.id) && (!gem.slot || gem.slot === equipped.slot))
          .sort((a, b) => b.quality - a.quality);
        for (let index = 0; index < GEAR_SOCKET_COUNT; index += 1) {
          const current = p.gems.find((gem) => gem.id === equipped.sockets[index]);
          if (!options.length || (current && current.quality >= options[0].quality)) continue;
          const gem = options.shift();
          assert.equal(equipmentAction(p, 'socket', equipped.id, gem.id, index), undefined);
          installed.add(gem.id);
        }
      }
    });
  }
  assert.equal(profile.data.wins, 30);
  assert.ok(retries <= 3, `商城成长路径 ${offset} 重试 ${retries} 次`);
  console.log(`商城成长路径 ${offset} · 30/30 关通关 · 重试 ${retries} 次`);
}
