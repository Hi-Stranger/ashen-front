import assert from 'node:assert/strict';
import campaign from '../src/data/campaign.json' with { type: 'json' };
import { elements, enemies, enemyById, progression, skills, skillById, stages, tactics } from '../src/config.js';
import { coreMilestones } from '../src/core-perks.js';
import { gemTraits } from '../src/gem-traits.js';
import { gemAffixKey, gemAffixOptions, gemColors, gemQuality, legendaryQuality } from '../src/gems.js';
import { coreSkills } from '../src/profile.js';
import { bagMaterials, chests, levelPacks, shopItems, shopOffers } from '../src/shop.js';

function uniqueStrings(ids, label) {
  assert.ok(ids.every((id) => typeof id === 'string' && id.length), label);
  assert.equal(new Set(ids).size, ids.length, label);
}

uniqueStrings(enemies.map(({ id }) => id), 'enemy IDs');
uniqueStrings(skills.map(({ id }) => id), 'skill IDs');
uniqueStrings(campaign.map(({ code }) => code), 'region codes');
for (const table of ['slots', 'affixes', 'upgrades', 'achievements', 'skins']) {
  uniqueStrings(progression[table].map(([id]) => id), table);
}
uniqueStrings(tactics.reserves.map(({ type }) => type), 'reserve types');

for (const enemy of enemies) {
  assert.ok(['normal', 'elite', 'boss'].includes(enemy.rank), enemy.id);
  for (const element of Object.keys(enemy.resist)) assert.ok(Object.hasOwn(elements, element), enemy.id);
  for (const id of enemy.splitInto ?? []) assert.ok(Object.hasOwn(enemyById, id), id);
}
for (const skill of skills) {
  assert.ok(Object.hasOwn(elements, skill.element), skill.id);
  if (skill.requires) assert.ok(Object.hasOwn(skillById, skill.requires), skill.id);
}
uniqueStrings(coreSkills, 'core skill IDs');
for (const id of coreSkills) assert.ok(Object.hasOwn(skillById, id), id);
for (const id of Object.keys(coreMilestones)) assert.ok(coreSkills.includes(id), id);

const rawStages = campaign.flatMap((region) => region.stages);
assert.deepEqual(rawStages.map(({ id }) => id), stages.map((_, index) => index + 1));
assert.ok(stages.every(({ difficulty }) => difficulty === 'normal'), 'existing stages belong to normal mainline');
for (const stage of rawStages) {
  assert.ok(stage.phases.length, `stage ${stage.id} phases`);
  for (const phase of stage.phases) {
    assert.ok(phase.normal.length, `stage ${stage.id} normal roster`);
    for (const id of phase.normal) assert.equal(enemyById[id]?.rank, 'normal', id);
    if (phase.elite) assert.equal(enemyById[phase.elite]?.rank, 'elite', phase.elite);
    if (phase.boss) assert.equal(enemyById[phase.boss]?.rank, 'boss', phase.boss);
  }
  assert.equal(enemyById[stage.phases.at(-1).boss]?.rank, 'boss', `stage ${stage.id} final boss`);
}

assert.equal(gemColors.length, gemQuality.length);
const statIds = new Set(progression.affixes.map(([id]) => id));
for (let quality = 0; quality < gemQuality.length; quality++) {
  const options = gemAffixOptions(quality);
  uniqueStrings(options.map(gemAffixKey), `gem affix keys for quality ${quality}`);
  for (const { trait, skill, stat, value } of options) {
    if (skill) assert.ok(Object.hasOwn(skillById, skill), skill);
    if (trait) {
      assert.ok(quality >= legendaryQuality && Object.hasOwn(gemTraits, trait), trait);
    } else {
      assert.ok(statIds.has(stat), stat);
      assert.ok(Number.isFinite(value), stat);
    }
  }
}

for (const id of bagMaterials) assert.ok(Object.hasOwn(shopItems, id), id);
for (const { item } of Object.values(shopOffers)) assert.ok(Object.hasOwn(shopItems, item), item);
for (const chest of Object.values(chests)) {
  assert.ok(Object.hasOwn(shopItems, chest.key), chest.key);
  for (const { type, quality } of chest.odds) {
    if (type === 'gem') assert.ok(Number.isInteger(quality) && Object.hasOwn(gemQuality, quality), String(quality));
  }
}
for (const [id, rewards] of Object.entries(levelPacks)) {
  assert.equal(stages[Number(id) - 1]?.id, Number(id), `level pack ${id}`);
  for (const [item] of rewards) assert.ok(Object.hasOwn(shopItems, item), item);
}
console.log('Data contract checks passed.');
