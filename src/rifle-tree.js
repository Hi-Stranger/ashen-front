export const riflePerkEffects = { fragmentDamage: .35, amplifiedDamage: 2, stunTime: .15 };

const split = { id: 'split', name: '分裂子弹', icon: 'crosshair', text: `子弹命中后分出 2 枚次级弹，每枚造成原弹 ${riflePerkEffects.fragmentDamage * 100}% 的伤害。` };
const crit = { stat: 'crit', amount: .005, name: '暴击强化', icon: 'swords', text: '步枪暴击率 +0.5%。' };
const damage = { stat: 'critDamage', amount: .02, name: '暴击伤害强化', icon: 'flame', text: '步枪暴击伤害 +2%。' };
const reload = { stat: 'reload', amount: .01, name: '换弹速率强化', icon: 'battery-charging', text: '步枪换弹速率 +1%。', green: true };
const magazine = { stat: 'magazine', amount: .005, name: '弹夹数量增加', icon: 'chart', text: '步枪弹量 +0.5%，累积满 1 发时额外发射。', green: true };
const attack = { stat: 'power', amount: .05, name: '攻击强化', icon: 'target', text: '步枪伤害 +5%。' };
const amplify = { id: 'amplify', name: '全子弹增幅', icon: 'plus', text: `步枪主弹与次级弹伤害 +${(riflePerkEffects.amplifiedDamage - 1) * 100}%。` };
const electric = { id: 'electric', name: '电磁子弹', icon: 'zap', text: `步枪子弹造成电系伤害，命中时麻痹目标 ${riflePerkEffects.stunTime} 秒。` };
const normal = [crit, damage, reload, magazine, attack];
const special = [split, amplify, electric];
const route = special.flatMap((node) => [node, ...normal]).concat(normal, normal.slice(0, 2));

export const RIFLE_LEVEL_CAP = route.length;
export const rifleNodeAt = (index) => route[index];

export function rifleBonuses(level) {
  const bonuses = { crit: 0, critDamage: 0, reload: 0, magazine: 0, power: 0, perks: [] };
  for (const node of route.slice(0, level)) {
    if (node.id) bonuses.perks.push(node);
    else bonuses[node.stat] += node.amount;
  }
  return bonuses;
}
