import campaignData from './data/campaign.json' with { type: 'json' };
import enemies from './data/enemies.json' with { type: 'json' };
import skills from './data/skills.json' with { type: 'json' };
import progression from './data/progression.json' with { type: 'json' };
import tactics from './data/tactics.json' with { type: 'json' };

export { enemies, skills, progression, tactics };
export const MAINLINE_NORMAL = 'normal';
export const WAVES_PER_STAGE = 20;
export const BOSS_WAVES = [10, 15, WAVES_PER_STAGE];
export const DEFENSE = 1042;
export const ENEMY_ENTRY_Y = 115;
const bossStrength = [.56, .78, 1];
const eliteWaves = [7, 12, 17, 19];
const normalCountMultiplier = 2;
const waveDurationCompensation = .75;
const openingWaveCount = 4;
const openingRoster = ['drifter', 'runner'];
const enemySpeedMultiplier = .46;
const fastestOpeningEnemy = Math.max(...enemies.filter(({ id }) => openingRoster.includes(id)).map(({ speed }) => speed));

function buildWaves(phases, regionalBoss, danger) {
  const elites = phases.map((phase) => phase.elite).filter(Boolean);
  const finalBoss = phases.at(-1).boss;
  const waves = Array.from({ length: WAVES_PER_STAGE }, (_, index) => {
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
      count: Math.max(6, Math.round(count * .75)) * normalCountMultiplier,
      interval: Math.max(.27, interval * (danger === 1 ? 1.19 : 1.12)) / normalCountMultiplier,
      normal: wave <= openingWaveCount ? openingRoster : phases[Math.round(phase)].normal,
      elite: eliteIndex >= 0 ? elites[eliteIndex % elites.length] ?? null : null,
      boss: wave === WAVES_PER_STAGE ? finalBoss : bossIndex >= 0 ? regionalBoss : null,
      bossStrength: bossStrength[bossIndex] ?? 1,
      hpScale: 1 + progress * .60,
      speedScale: enemySpeedMultiplier * (1 + progress * .12),
      attackScale: 1 + progress * .28,
    };
  });
  let openingTime = waves[0].count * waves[0].interval;
  for (let index = 1; index < waves.length; index++) {
    const previous = waves[index - 1];
    const wave = waves[index];
    const doubledCount = wave.count;
    const previousSpecials = Number(Boolean(previous.elite)) + Number(Boolean(previous.boss));
    const specials = Number(Boolean(wave.elite)) + Number(Boolean(wave.boss));
    const minimumCount = previous.count + 1 + Math.max(0, previousSpecials - specials);
    wave.count = Math.max(wave.count, minimumCount);
    // Keep the opening speed cap conservative before shortening spawn gaps.
    if (index < 3) openingTime += wave.count * wave.interval;
    const intervalFactor = 1 - waveDurationCompensation * (1 - doubledCount / wave.count);
    wave.interval = Math.min(previous.interval, wave.interval * intervalFactor);
  }
  const openingWaves = waves.slice(0, 3);
  const safeTravel = DEFENSE - ENEMY_ENTRY_Y - 42;
  const fastestOpeningSpeed = fastestOpeningEnemy * openingWaves.at(-1).speedScale;
  const openingSpeedFactor = Math.min(1, safeTravel / (fastestOpeningSpeed * openingTime));
  // Even an uninterrupted advance must leave space before the wall as wave four starts.
  for (const wave of openingWaves) wave.speedScale *= openingSpeedFactor;
  return waves;
}

export const campaign = campaignData.map((region) => {
  const regionalBoss = region.stages[0].phases.at(-1).boss;
  return {
    ...region,
    stages: region.stages.map(({ phases, ...stage }) => ({
      ...stage, difficulty: MAINLINE_NORMAL, waves: buildWaves(phases, regionalBoss, stage.danger),
    })),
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
export const SCOUT = { x: WIDTH / 2, y: 1080 };
export const WEAPON_SLOTS = 6;
export const flightHeight = (enemy) => enemy.spec.airborne ? 28 * enemy.size : 0;
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function seededRandom(seed) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
  next.state = () => seed >>> 0;
  return next;
}
