import { progression } from './config.js';
import { coreCost, coreLevel, coreSkills, equipmentAction, rollItem, socketIds } from './profile.js';

const { slots, quality, affixes } = progression;

export const supplies = {
  starter: { name: '新兵补给', scrap: 0, copy: '制式装备 ×6、宝石 ×9、强化零件 ×12、核心芯片 ×4' },
  parts: { name: '工坊零件包', scrap: 95, copy: '强化零件 ×5' },
  chips: { name: '核心芯片包', scrap: 125, copy: '核心芯片 ×3' },
  gem: { name: '宝石补给箱', scrap: 120, copy: '制式通用宝石 ×3' },
};

export function buySupply(p, id) {
  if (!Object.hasOwn(supplies, id)) return '补给已下架';
  if (id === 'starter' && p.supplyClaimed) return '新兵补给已领取';
  if (p.scrap < supplies[id].scrap) return '合金不足';
  p.scrap -= supplies[id].scrap;
  if (id === 'starter') {
    p.supplyClaimed = true;
    for (const [slot] of slots) {
      const item = rollItem(Math.random, false, 0, slot);
      p.gear.push(item);
      p.equipped[slot] ??= item.id;
    }
    p.parts += 12;
    p.chips += 4;
    p.gems.push(rollItem(Math.random, true, 3, 'head'), rollItem(Math.random, true, 2, 'feet'), rollItem(Math.random, true, 1, 'hands'));
  }
  if (id === 'starter' || id === 'gem') {
    const count = id === 'starter' ? 6 : 3;
    for (let index = 0; index < count; index += 1) p.gems.push(rollItem(Math.random, true, 0));
  }
  if (id === 'parts') p.parts += 5;
  if (id === 'chips') p.chips += 3;
}

export function tuneCore(p, id) {
  if (!coreSkills.includes(id)) return '无效的核心技能';
  const level = coreLevel(p, id);
  if (level >= 10) return '已达最高等级';
  const { scrap, chips } = coreCost(level);
  if (p.scrap < scrap) return '合金不足';
  if (p.chips < chips) return '核心芯片不足';
  p.scrap -= scrap;
  p.chips -= chips;
  p.coreLevels[id] = level + 1;
}

export function switchLoadout(p) {
  [p.equipped, p.reserve] = [p.reserve, p.equipped];
  p.loadout = 1 - p.loadout;
}

export function fusionPlan(p, gem, id) {
  const installed = new Set(p.gear.flatMap(socketIds));
  const equipped = new Set([...Object.values(p.equipped), ...Object.values(p.reserve)]);
  const groups = new Map();
  for (const item of gem ? p.gems : p.gear) {
    if (item.quality >= quality.length - 1 || (gem ? item.locked || installed.has(item.id) : socketIds(item).some(Boolean) || equipped.has(item.id))) continue;
    const key = item.quality + ':' + (item.slot ?? '');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  if (id !== undefined) {
    const group = [...groups.values()].find((items) => items.some((item) => item.id === id));
    if (!group || group.length < 3) return [];
    return [[group.find((item) => item.id === id), ...group.filter((item) => item.id !== id).slice(0, 2)]];
  }
  return [...groups.values()].flatMap((group) =>
    Array.from({ length: Math.floor(group.length / 3) }, (_, index) => group.slice(index * 3, index * 3 + 3)));
}

export function fuseItems(p, gem, id, preview) {
  const plan = fusionPlan(p, gem, id);
  if (!plan.length) return '需要三件同品质、同部位的闲置物品';
  const key = gem ? 'gems' : 'gear';
  const consumed = new Set(plan.flat().map((item) => item.id));
  if (preview && (preview.size !== consumed.size || [...consumed].some((itemId) => !preview.has(itemId)))) return '库存已变更，请重新预览';
  const created = plan.map(([item]) => rollItem(Math.random, gem, item.quality + 1, item.slot ?? undefined));
  p[key] = [...p[key].filter((item) => !consumed.has(item.id)), ...created];
}

export const rerollCost = (item) => item.quality + 1;

export function gemAction(p, action, id, gearId, index) {
  const gem = p.gems.find((item) => item.id === id);
  if (!gem) return '宝石已不存在';
  if (action === 'gem-lock') gem.locked = !gem.locked;
  if (action === 'gem-reroll') {
    if (gem.locked) return '请先解锁宝石';
    const cost = rerollCost(gem);
    if (p.intel < cost) return '情报不足';
    const options = affixes.filter(([stat]) => stat !== gem.affixes[0]?.stat);
    const [stat,, value] = options[Math.floor(Math.random() * options.length)];
    p.intel -= cost;
    gem.affixes[0] = { stat, value: +(value * (1 + .32 * gem.quality)).toFixed(3) };
  }
  if (action === 'gem-socket') return equipmentAction(p, 'socket', gearId, id, index);
}

