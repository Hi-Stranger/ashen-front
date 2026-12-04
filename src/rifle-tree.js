export const riflePerkEffects = {
  fragmentDamage: .35, amplifiedDamage: 2, stunTime: .15, burnTime: 1.5,
  extraRoundDamage: .85, rapidFire: .10, bounces: 1,
};

const split = { id: 'split', name: '分裂子弹', icon: 'crosshair', text: `子弹命中后分出 2 枚次级弹，每枚造成原弹 ${riflePerkEffects.fragmentDamage * 100}% 的伤害。` };
const crit = { stat: 'crit', amount: .005, name: '暴击强化', icon: 'swords', text: '步枪暴击率 +0.5%。' };
const damage = { stat: 'critDamage', amount: .002, name: '暴击伤害强化', icon: 'flame', text: '步枪暴击伤害 +0.2%。' };
const reload = { stat: 'reload', amount: .01, name: '换弹速率强化', icon: 'battery-charging', text: '步枪换弹速率 +1%。', green: true };
const magazine = { stat: 'magazine', amount: .005, name: '弹夹数量增加', icon: 'chart', text: '步枪弹量 +0.5%，累积满 1 发时额外发射。', green: true };
const attack = { stat: 'power', amount: .05, name: '攻击强化', icon: 'target', text: '步枪伤害 +5%。' };
const amplify = { id: 'amplify', name: '全子弹增幅', icon: 'plus', text: `步枪主弹与次级弹伤害 +${(riflePerkEffects.amplifiedDamage - 1) * 100}%。` };
const electric = { id: 'electric', element: 'shock', prerequisite: 'electric-plus', name: '电磁子弹', icon: 'zap',
  text: `步枪子弹造成电系伤害，命中时麻痹目标 ${riflePerkEffects.stunTime} 秒。` };
const bounce = { id: 'bounce', name: '子弹弹射', icon: 'back', text: '步枪子弹碰到侧墙时额外弹射 1 次。' };
const freeze = { id: 'freeze', element: 'ice', name: '急冻子弹', icon: 'snowflake', text: '步枪子弹造成冰系伤害，命中时可冻结目标。' };
const salvo = { id: 'salvo-plus', passive: true, name: '齐射+', icon: 'waves', text: '齐射额外发射的子弹造成完整伤害。' };
const burst = { id: 'burst-plus', passive: true, name: '连发+', icon: 'signal', text: '连发额外发射的子弹造成完整伤害。' };
const rapid = { id: 'rapid', name: '极速射击', icon: 'external', text: '本局步枪射速 +10%。' };
const firePlus = { id: 'fire-plus', passive: true, name: '火焰子弹+', icon: 'flame-kindling', text: '移除火焰子弹需要步枪进阶的前置条件。' };
const electricPlus = { id: 'electric-plus', passive: true, name: '电磁子弹+', icon: 'radio', text: '移除电磁子弹需要步枪进阶的前置条件。' };
export const fireRiflePerk = { id: 'fire', element: 'fire', prerequisite: 'fire-plus', name: '火焰子弹', icon: 'flame',
  text: `步枪子弹造成火系伤害，命中时使目标燃烧 ${riflePerkEffects.burnTime} 秒。` };

const normal = [crit, damage, reload, magazine, attack, crit, damage, reload];
const special = [split, amplify, electric, bounce, freeze, salvo, burst, rapid, firePlus, electricPlus];
const route = special.flatMap((node, index) => index < special.length - 1 ? [node, ...normal] : [node]);
// Both critical damage nodes between Split and Amplify show +2% in the reference.
const earlyCritDamage = { ...damage, amount: .02, text: '步枪暴击伤害 +2%。' };
route[2] = earlyCritDamage;
route[7] = earlyCritDamage;

export const RIFLE_LEVEL_CAP = route.length;
export const rifleNodeAt = (index) => route[index];
export const rifleResearchCost = (index) => ({ weapon: 65 + index * 10, coins: 460 + index * 60 });

export function rifleActivationError(p, index) {
  if (!rifleNodeAt(index)) return '无效的研发节点';
  if (index < p.rifleLevel) return '该节点已激活';
  if (index > p.rifleLevel) return '请先激活前一个节点';
  const { weapon, coins } = rifleResearchCost(index);
  if ((p.shop.materials.weapon ?? 0) < weapon) return '枪械图纸不足';
  if (p.shop.coins < coins) return '金币不足';
  return '';
}

export function activateRifleNode(p, index) {
  const error = rifleActivationError(p, index);
  if (error) return error;
  const { weapon, coins } = rifleResearchCost(index);
  p.shop.materials.weapon -= weapon;
  p.shop.coins -= coins;
  p.rifleLevel += 1;
}

export function rifleBonuses(level) {
  const bonuses = { crit: 0, critDamage: 0, reload: 0, magazine: 0, power: 0, perks: [], passives: [] };
  for (const node of route.slice(0, level)) {
    if (node.passive) bonuses.passives.push(node.id);
    else if (node.id) bonuses.perks.push(node);
    else bonuses[node.stat] += node.amount;
  }
  return bonuses;
}
