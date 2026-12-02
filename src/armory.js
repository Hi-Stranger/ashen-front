import { progression } from './config.js';
import { coreLevelCap } from './core-perks.js';
import { gemQuality, legendaryQuality, refreshGemSkill, rollGemAffixes } from './gems.js';
import { coreCost, coreLevel, coreSkills, equipmentAction, payWorkshop, rollItem, socketIds, workshopFunds } from './profile.js';

const { slots, quality } = progression;

export const supplies = {
  starter: { name: '新兵补给', copy: '制式装备 ×6、宝石 ×9、强化零件 ×12、核心芯片 ×4' },
  parts: { name: '工坊零件包', copy: '强化零件 ×5' },
  chips: { name: '核心芯片包', copy: '核心芯片 ×3' },
  gem: { name: '宝石补给箱', copy: '普通通用宝石 ×3' },
};

export function buySupply(p, id) {
  if (!Object.hasOwn(supplies, id)) return '补给已下架';
  if (id === 'starter' && p.supplyClaimed) return '新兵补给已领取';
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
  if (level >= coreLevelCap(id)) return '已达最高等级';
  const { scrap, chips } = coreCost(level);
  if (workshopFunds(p) < scrap) return '合金和金币不足';
  const manualCost = 100 * Math.max(0, chips - p.chips);
  if (manualCost > (p.shop.materials.manual ?? 0)) return '核心芯片和技能手册不足';
  payWorkshop(p, scrap);
  p.chips = Math.max(0, p.chips - chips);
  if (manualCost) p.shop.materials.manual -= manualCost;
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
    if (item.quality >= (gem ? gemQuality.length : quality.length) - 1
        || (gem ? item.locked || installed.has(item.id) : socketIds(item).some(Boolean) || equipped.has(item.id))) continue;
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
  const created = plan.map(([item]) => rollItem(Math.random, gem, item.quality + 1, item.slot ?? undefined, gem ? item.affixes[0] : undefined));
  p[key] = [...p[key].filter((item) => !consumed.has(item.id)), ...created];
}

export const rerollCost = (item) => item.quality + 1;

export function gemAction(p, action, id, gearId, index) {
  const gem = p.gems.find((item) => item.id === id);
  if (!gem) return '宝石已不存在';
  if (action === 'gem-lock') gem.locked = !gem.locked;
  if (action === 'gem-reroll' || action === 'gem-refresh') {
    if (gem.locked) return '请先解锁宝石';
    const refresh = action === 'gem-refresh';
    const cost = rerollCost(gem);
    if (refresh) {
      if (gem.quality < legendaryQuality) return '焕新试剂适用于传说及以上品质';
      if (!(p.shop.materials.reagent > 0)) return '焕新试剂不足';
      p.shop.materials.reagent -= 1;
      gem.affixes = refreshGemSkill(gem, Math.random);
    } else {
      if (p.intel < cost) return '情报不足';
      p.intel -= cost;
      gem.affixes = rollGemAffixes(gem.quality, Math.random, gem.affixes[0]);
    }
  }
  if (action === 'gem-socket') return equipmentAction(p, 'socket', gearId, id, index);
}

