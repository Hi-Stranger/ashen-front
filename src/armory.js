import { progression } from './config.js';
import { coreLevelCap } from './core-perks.js';
import { gemAffixKey, gemAffixOptions, gemQuality, legendaryQuality, refreshGemSkill, rollGemAffixes } from './gems.js';
import { coreCost, coreLevel, coreSkills, payWorkshop, rollItem, socketIds, workshopPayment } from './profile.js';
import { shopItems, shopQuantity } from './shop.js';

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

export function coreTuningQuote(p, level) {
  const { scrap, chips } = coreCost(level);
  const paidChips = Math.min(chips, p.chips);
  const manuals = 100 * (chips - paidChips);
  return { scrap, payment: workshopPayment(p, scrap), chips: paidChips, manuals, missingManuals: Math.max(0, manuals - shopQuantity(p, 'manual')) };
}

export function tuneCore(p, id) {
  if (!coreSkills.includes(id)) return '无效的核心技能';
  const level = coreLevel(p, id);
  if (level >= coreLevelCap(id)) return '已达最高等级';
  const { scrap, payment, chips, manuals, missingManuals } = coreTuningQuote(p, level);
  if (payment.shortfall) return '合金和金币不足';
  if (missingManuals) return '核心芯片和技能手册不足';
  payWorkshop(p, scrap);
  p.chips -= chips;
  if (manuals) p.shop.materials.manual -= manuals;
  p.coreLevels[id] = level + 1;
}

export function switchLoadout(p) {
  [p.equipped, p.reserve] = [p.reserve, p.equipped];
  p.loadout = 1 - p.loadout;
}

export function matchesBagFilter(item, { slot, quality }) {
  return (slot === 'all' || (item.slot ?? 'universal') === slot)
    && (!quality.size || quality.has(item.quality));
}

export function fusionPlan(p, gem, id, filter) {
  const count = gem ? 5 : 3;
  const installed = new Set(p.gear.flatMap(socketIds));
  const equipped = new Set([...Object.values(p.equipped), ...Object.values(p.reserve)]);
  const groups = new Map();
  for (const item of gem ? p.gems : p.gear) {
    if ((filter && !matchesBagFilter(item, filter)) || item.quality >= (gem ? gemQuality.length : quality.length) - 1
        || (gem ? item.locked || installed.has(item.id) : socketIds(item).some(Boolean) || equipped.has(item.id))) continue;
    const key = item.quality + ':' + (item.slot ?? '');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  if (id !== undefined) {
    const group = [...groups.values()].find((items) => items.some((item) => item.id === id));
    if (!group || group.length < count) return [];
    return [[group.find((item) => item.id === id), ...group.filter((item) => item.id !== id).slice(0, count - 1)]];
  }
  return [...groups.values()].flatMap((group) =>
    Array.from({ length: Math.floor(group.length / count) }, (_, index) => group.slice(index * count, index * count + count)));
}

export function fuseItems(p, gem, id, preview, filter) {
  const plan = fusionPlan(p, gem, id, filter);
  if (!plan.length) return `需要${gem ? '五颗' : '三件'}同品质、同部位的闲置物品`;
  const key = gem ? 'gems' : 'gear';
  const consumed = new Set(plan.flat().map((item) => item.id));
  if (preview && (preview.size !== consumed.size || [...consumed].some((itemId) => !preview.has(itemId)))) return '库存已变更，请重新预览';
  const created = plan.map(([item]) => {
    const result = rollItem(Math.random, gem, item.quality + 1, item.slot ?? undefined, gem ? item.affixes[0] : undefined);
    if (gem && item.slot == null) result.slot = null;
    return result;
  });
  p[key] = [...p[key].filter((item) => !consumed.has(item.id)), ...created];
}

export const rerollCost = (gem, universal = false) => universal
  ? { item: 'reagent', quantity: 1 }
  : { item: 'regularReagent', quantity: gem.quality + 1 };

export const selectableGemAffixes = (gem) => gemAffixOptions(gem.quality)
  .filter((affix) => gemAffixKey(affix) !== gemAffixKey(gem.affixes[0]));

export const fusionGemKey = (gem) => JSON.stringify([gem.slot, gem.quality, gem.affixes.map(gemAffixKey)]);

export function canLockGem(p, gem) {
  const key = fusionGemKey(gem);
  return !p.gems.some((other) => other.id !== gem.id && other.locked && fusionGemKey(other) === key);
}

export function gemAction(p, action, id, affixKey) {
  const gem = p.gems.find((item) => item.id === id);
  if (!gem) return '宝石已不存在';
  if (action === 'gem-lock') {
    if (!gem.locked && !canLockGem(p, gem)) return '相同词条、品质和部位的宝石只能锁定一颗';
    gem.locked = !gem.locked;
  }
  if (action === 'gem-reroll' || action === 'gem-reroll-universal') {
    if (gem.quality < legendaryQuality) return '只有传说及以上宝石可以洗练';
    if (gem.locked) return '请先解锁宝石';
    const universal = action === 'gem-reroll-universal';
    const chosen = universal ? selectableGemAffixes(gem).find((option) => gemAffixKey(option) === affixKey) : undefined;
    if (universal && !chosen) return '请选择要替换成的词条';
    const { item, quantity } = rerollCost(gem, universal);
    const available = shopQuantity(p, item);
    if (available < quantity) return `${shopItems[item].name}不足`;
    gem.affixes = universal ? [chosen] : rollGemAffixes(gem.quality, Math.random, gem.affixes[0]);
    p.shop.materials[item] = available - quantity;
  }
  if (action === 'gem-refresh') {
    if (gem.locked) return '请先解锁宝石';
    if (gem.quality < legendaryQuality) return '万能焕新试剂适用于传说及以上品质';
    if (!(p.shop.materials.reagent > 0)) return '万能焕新试剂不足';
    p.shop.materials.reagent -= 1;
    gem.affixes = refreshGemSkill(gem, Math.random);
  }
}

export function gemSocketTargets(p, gem) {
  const compatible = p.gear.filter((item) => !gem.slot || gem.slot === item.slot);
  const equipped = compatible.filter((item) => p.equipped[item.slot] === item.id);
  return equipped.length ? equipped : compatible;
}

