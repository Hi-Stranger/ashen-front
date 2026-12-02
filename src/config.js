import campaignData from './data/campaign.json' with { type: 'json' };
import enemies from './data/enemies.json' with { type: 'json' };
import skills from './data/skills.json' with { type: 'json' };
import progression from './data/progression.json' with { type: 'json' };
import tactics from './data/tactics.json' with { type: 'json' };

export { enemies, skills, progression, tactics };
export const WAVES_PER_STAGE = 20;
export const BOSS_WAVES = [10, 15, WAVES_PER_STAGE];
const bossStrength = [.56, .78, 1];
const eliteWaves = [7, 12, 17, 19];

function buildWaves(phases, regionalBoss, danger) {
  const elites = phases.map((phase) => phase.elite).filter(Boolean);
  const finalBoss = phases.at(-1).boss;
  return Array.from({ length: WAVES_PER_STAGE }, (_, index) => {
    const wave = index + 1;
    const progress = index / (WAVES_PER_STAGE - 1);
    const phase = progress * (phases.length - 1);
    const current = phases[Math.floor(phase)];
    const next = phases[Math.ceil(phase)];
    const transition = phase % 1;
    const count = current.count + (next.count - current.count) * transition;
    const interval = current.interval + (next.interval - current.interval) * transition;
    const bossIndex = BOSS_WAVES.indexOf(wave);
    const eliteIndex = eliteWaves.indexOf(wave);
    return {
      count: Math.max(6, Math.round(count * .75)),
      interval: Math.max(.27, interval * (danger === 1 ? 1.19 : 1.12)),
      normal: phases[Math.round(phase)].normal,
      elite: eliteIndex >= 0 ? elites[eliteIndex % elites.length] ?? null : null,
      boss: wave === WAVES_PER_STAGE ? finalBoss : bossIndex >= 0 ? regionalBoss : null,
      bossStrength: bossStrength[bossIndex] ?? 1,
      hpScale: 1 + progress * .60,
      speedScale: 1 + progress * .12,
      attackScale: 1 + progress * .28,
    };
  });
}

export const campaign = campaignData.map((region) => {
  const regionalBoss = region.stages[0].phases.at(-1).boss;
  return {
    ...region,
    stages: region.stages.map(({ phases, ...stage }) => ({ ...stage, waves: buildWaves(phases, regionalBoss, stage.danger) })),
  };
});
export const stages = campaign.flatMap((region) => region.stages.map((stage) => ({ ...stage, region })));
export const enemyById = Object.fromEntries(enemies.map((enemy) => [enemy.id, enemy]));
export const skillById = Object.fromEntries(skills.map((skill) => [skill.id, skill]));
export function skillCooldown(skill, { level, evolved }, bonus) {
  const reduction = Math.min(tactics.maxCooldownReductionPerSkill, (level - 1) * tactics.cooldownPerLevel);
  const interval = skill.interval * (1 - bonus) * (1 - reduction) * (evolved ? tactics.evolution.cooldown : 1);
  const minimumFraction = skill.mode === 'zone' ? tactics.minimumZoneCooldownFraction : tactics.minimumSkillCooldownFraction;
  const floor = skill.id === 'rifle' ? .12 : skill.interval * minimumFraction;
  return Math.max(floor, interval);
}
export const elements = {
  kinetic: { name: '物理', color: '#f6cf87' },
  fire: { name: '热能', color: '#ff9360' },
  ice: { name: '寒霜', color: '#94e2f7' },
  shock: { name: '电弧', color: '#c5a3ff' },
  wind: { name: '动能', color: '#a5d9af' },
};
export const WIDTH = 720;
export const HEIGHT = 1280;
export const skillTriggerLine = (skill) => HEIGHT - HEIGHT * skill.triggerDepth;
export const DEFENSE = 1042;
export const TURRET = { x: WIDTH / 2, y: 1080 };
export const WEAPON_SLOTS = 6;
export const flightHeight = (enemy) => enemy.spec.airborne ? 28 * enemy.size : 0;
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}
