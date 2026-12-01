import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { enemyById, skillById, skills, stages } from '../src/config.js';
import { equipmentAction, openProfile, recordBattle, research, stats } from '../src/profile.js';

const storage = { getItem: () => null, setItem() {} };
const priorities = { power: 30, cooldown: 45, evolve: 81, wide: 28, focused: 45, level: 56, learn: 60 };

function simulate(stage, profile, seed) {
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
  assert.ok(stage.waves.at(-1).boss);
  for (const wave of stage.waves) {
    for (const id of [...wave.normal, wave.elite, wave.boss].filter(Boolean)) assert.ok(enemyById[id], id);
  }
}

const fresh = openProfile(storage).data;
const outcomes = (stage, expected) => Array.from({ length: 60 }, (_, i) => simulate(stage, fresh, i + 1))
  .filter((battle) => battle.state === expected).length;
const opening = outcomes(stages[0], 'won');
const finale = outcomes(stages.at(-1), 'lost');
assert.ok(opening >= 57, `首关胜利 ${opening}/60`);
assert.ok(finale >= 57, `零成长末关失败 ${finale}/60`);
console.log(`首关胜利 ${opening}/60 · 零成长末关失败 ${finale}/60`);

for (const offset of [0, 130, 280]) {
  const profile = openProfile(storage);
  for (const stage of stages) {
    const result = simulate(stage, profile.data, stage.id + offset);
    assert.equal(result.state, 'won', `种子 ${stage.id + offset} · 第 ${stage.id} 关`);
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
