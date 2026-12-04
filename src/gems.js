import { progression, skillById } from './config.js';
import { gemTraits } from './gem-traits.js';

export const gemQuality = ['普通', '精良', '卓越', '完美', '传说', '绝世', '至尊'];
export const gemColors = [...progression.quality.map(([, color]) => color), '#ec706a', '#ef88dc'];
export const legendaryQuality = 4;
const skillPool = ['ember', 'rime', 'needle', 'rifle', 'shear', 'beam', 'drop', 'crawler', 'arc', 'vortex', 'pitch', 'hail', 'lance', 'drone'];
export const hasSkillArea = (skill) => ['blast', 'zone', 'beam', 'chain'].includes(skill.mode);
const skillDamage = [.04, .08, .12, .16, .20, .24, .28];
const primaryScale = [1, 1.32, 1.64, 1.96, 2.28, 2.60, 2.92];
const pick = (options, random) => options[Math.floor(random() * options.length)];

export const gemAffixKey = (affix) => affix.trait ?? (affix.skill ? `skill:${affix.skill}` : `stat:${affix.stat}`);
export const isRareGem = (gem) => gem.affixes.some((affix) => Boolean(affix.trait));

export function gemAffixText(affix) {
  if (affix.trait) return gemTraits[affix.trait].text;
  const name = affix.skill && affix.stat === 'power' ? skillById[affix.skill].name + '伤害'
    : affix.stat === 'cooldown' ? '技能冷却缩减' : progression.affixes.find(([stat]) => stat === affix.stat)[1];
  const amount = Number((Math.abs(affix.value) * 100).toFixed(2));
  return `${name} ${affix.value < 0 ? '−' : '+'}${amount}%`;
}

const traitPool = Object.entries(gemTraits).map(([trait, { skill }]) => ({ trait, ...(skill && { skill }) }));
const skillPrimaries = skillPool.map((skill) => ({ stat: 'power', skill }));
const statPrimaries = progression.affixes.map(([stat]) => ({ stat }));

export function gemAffixOptions(quality) {
  return [...statPrimaries, ...skillPrimaries, ...(quality >= legendaryQuality ? traitPool : [])]
    .map((primary) => gemAffixes(quality, primary)[0]);
}

export function gemAffixes(quality, primary) {
  if (primary.trait) return [{ ...primary }];
  const value = primary.skill ? skillDamage[quality]
    : progression.affixes.find(([stat]) => stat === primary.stat)[2] * primaryScale[quality];
  return [{ ...primary, value: +value.toFixed(4) }];
}

export function rollGemAffixes(quality, random, exclude) {
  const previous = exclude && gemAffixKey(exclude);
  const canRoll = (option) => gemAffixKey(option) !== previous;
  if (quality >= legendaryQuality && random() < .55) {
    return gemAffixes(quality, pick(traitPool.filter(canRoll), random));
  }
  const stat = pick(statPrimaries.filter(canRoll), random);
  const primary = random() < .35 ? pick(skillPrimaries.filter(canRoll), random) : stat;
  return gemAffixes(quality, primary);
}

export function migrateGem(gem) {
  const saved = Array.isArray(gem.affixes) ? gem.affixes.filter((affix) => affix && (
    affix.trait ? Object.hasOwn(gemTraits, affix.trait) : Number.isFinite(affix.value) && (
      statPrimaries.some(({ stat }) => stat === affix.stat) && (!affix.skill || Object.hasOwn(skillById, affix.skill))
    )
  )) : [];
  const quality = Number.isInteger(gem.quality) && gem.quality >= 0 && gem.quality < gemQuality.length ? gem.quality : 0;
  if (saved.length === 1) return { ...gem, quality, affixes: saved };
  const primary = saved.find((affix) => affix.skill && affix.value > 0) ?? saved[0] ?? { stat: 'power' };
  return { ...gem, quality, affixes: gemAffixes(quality, primary) };
}

export function refreshGemSkill(gem, random) {
  const current = gemAffixKey(gem.affixes[0]);
  const options = gemAffixOptions(gem.quality).filter((option) => option.skill && current !== gemAffixKey(option));
  return gemAffixes(gem.quality, pick(options, random));
}
