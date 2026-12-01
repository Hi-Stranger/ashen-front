import campaign from './data/campaign.json' with { type: 'json' };
import enemies from './data/enemies.json' with { type: 'json' };
import skills from './data/skills.json' with { type: 'json' };
import progression from './data/progression.json' with { type: 'json' };
import tactics from './data/tactics.json' with { type: 'json' };

export { campaign, enemies, skills, progression, tactics };
export const stages = campaign.flatMap((region) => region.stages.map((stage) => ({ ...stage, region })));
export const enemyById = Object.fromEntries(enemies.map((enemy) => [enemy.id, enemy]));
export const skillById = Object.fromEntries(skills.map((skill) => [skill.id, skill]));
export const elements = {
  kinetic: { name: '物理', color: '#f6cf87' },
  fire: { name: '热能', color: '#ff9360' },
  ice: { name: '寒霜', color: '#94e2f7' },
  shock: { name: '电弧', color: '#c5a3ff' },
  wind: { name: '动能', color: '#a5d9af' },
};
export const WIDTH = 720;
export const HEIGHT = 1280;
export const DEFENSE = 1042;
export const TURRET = { x: WIDTH / 2, y: 1080 };
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}
