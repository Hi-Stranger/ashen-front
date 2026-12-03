import { chestLooks } from './appearances.js';
import { rollItem } from './profile.js';

const gemOdds = (weights) => weights.map((weight, quality) => ({ type: 'gem', quality, weight })).filter(({ weight }) => weight);
export const chests = {
  standard: { name: '普通宝箱', guarantee: 2, odds: gemOdds([6000, 3000, 985, 10, 5]) },
  brilliant: { name: '璀璨宝箱', guarantee: 3, odds: [
    ...gemOdds([0, 6002, 3000, 850, 78, 8, 2]),
    ...[['astral', 40], ['crimson', 4], ['dusk', 16]].map(([id, weight]) => ({ type: 'look', id, weight })),
  ] },
};
export const pityLimit = 10;

export const levelPacks = {
  1: [['standardKeys', 3], ['parts', 5], ['coins', 500]],
  5: [['standardKeys', 5], ['brilliantKeys', 2], ['coins', 1500]],
  10: [['brilliantKeys', 5], ['reagent', 1], ['coins', 3000]],
  15: [['brilliantKeys', 10], ['reagent', 3], ['coins', 5000]],
  20: [['brilliantKeys', 12], ['reagent', 4], ['coins', 7000]],
  25: [['brilliantKeys', 15], ['reagent', 5], ['coins', 9000]],
  30: [['brilliantKeys', 20], ['reagent', 6], ['coins', 12000]],
};

export const shopItems = {
  diamonds: { name: '钻石', quality: 3, copy: '商城资源，可从钻石礼包和首次通关获得。', sources: ['钻石商城', '主线首次通关'] },
  standardKeys: { name: '普通宝箱钥匙', quality: 2, copy: '普通宝箱的开启凭证。当前抽奖可免费进行。', sources: ['关卡礼包'] },
  brilliantKeys: { name: '璀璨宝箱钥匙', quality: 3, copy: '璀璨宝箱的开启凭证。当前抽奖可免费进行。', sources: ['关卡礼包', '特惠礼包'] },
  reagent: { name: '焕新试剂', quality: 3, copy: '在宝石洗练界面重置传说及以上宝石的技能词条。', sources: ['关卡礼包', '特惠礼包'] },
  coins: { name: '金币', quality: 2, copy: '合金不足时可补足装备强化、升品和核心校准费用。', sources: ['金币商城', '关卡礼包', '特惠礼包'] },
  parts: { name: '强化零件', quality: 2, art: 'facility-arsenal', copy: '用于装备强化和升品。', sources: ['通关', '补给', '关卡礼包'] },
  blueprint: { name: '装备图纸', quality: 2, copy: '装备研发材料。', sources: ['材料商城', '特惠礼包'] },
  manual: { name: '技能手册', quality: 2, copy: '核心校准时，每 100 份手册可补足 1 枚核心芯片。', sources: ['材料商城', '特惠礼包'] },
  recruit: { name: '招募令', quality: 3, copy: '用于招募的凭证。', sources: ['材料商城'] },
  defense: { name: '防线令符', quality: 3, copy: '防线补给凭证。', sources: ['材料商城'] },
  supplement: { name: '强化补剂', quality: 2, copy: '装备强化用的补给材料。', sources: ['材料商城', '特惠礼包'] },
  construction: { name: '基建耗材', quality: 2, copy: '基地建设用的消耗材料。', sources: ['材料商城', '特惠礼包'] },
  powder: { name: '基建熔粉', quality: 2, copy: '基地建设用的精炼材料。', sources: ['材料商城'] },
  weapon: { name: '枪械图纸', quality: 2, copy: '枪械研发用图纸。', sources: ['材料商城'] },
  stamina: { name: '体力', quality: 2, copy: '日礼包提供的体力补给，领取后存放在材料背包。', sources: ['特惠礼包'] },
  forge: { name: '锻造石', quality: 2, copy: '装备锻造用矿石。', sources: ['特惠礼包'] },
};

export const materialOffers = [
  ['blueprint', 10, 10], ['manual', 100, 10], ['recruit', 1, 10], ['defense', 1, 20],
  ['supplement', 1, 10], ['construction', 10, 10], ['powder', 1, 10], ['weapon', 10, 2],
].map(([item, quantity, limit]) => ({ id: item, item, quantity, limit, name: item === 'manual' ? '随机技能手册' : undefined }));
export const coinOffers = [[500, 1], [300, 1], [1000], [5000]].map(([quantity, limit]) =>
  ({ id: `coins-${quantity}`, item: 'coins', quantity, limit }));
export const diamondOffers = [[60, 60], [330, 270], [750, 610], [1480, 1080], [3780, 2780], [7780, 5180]].map(([quantity, bonus], index) =>
  ({ id: `diamonds-${quantity}`, item: 'diamonds', quantity, bonus, art: `shop-diamond-${index + 1}` }));
export const specialOffers = [
  ['stamina', 6, 1], ['coins', 200, 1], ['stamina', 30, 1], ['reagent', 6, 2],
  ['brilliantKeys', 2, 5], ['brilliantKeys', 5, 5], ['forge', 30, 10], ['construction', 50, 2],
  ['supplement', 50, 2], ['blueprint', 50, 2], ['manual', 600, 2], ['coins', 12000, 5],
].map(([item, quantity, limit]) => ({ id: `daily-${item}-${quantity}`, item, quantity, limit }));
export const shopOffers = Object.fromEntries([...materialOffers, ...coinOffers, ...diamondOffers, ...specialOffers].map((offer) => [offer.id, offer]));
export const bagMaterials = ['coins', 'standardKeys', 'brilliantKeys', 'reagent', ...materialOffers.map(({ item }) => item), 'stamina', 'forge'];
const walletItems = ['coins', 'diamonds', 'standardKeys', 'brilliantKeys'];

export function shopQuantity(p, id) {
  if (id === 'parts') return p.parts;
  return walletItems.includes(id) ? p.shop[id] : p.shop.materials[id] ?? 0;
}

function grant(p, item, quantity) {
  if (item === 'parts') p.parts += quantity;
  else {
    const stock = walletItems.includes(item) ? p.shop : p.shop.materials;
    stock[item] = (stock[item] ?? 0) + quantity;
  }
}

export function shopDay(shop, now = new Date()) {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
  return day > shop.daily.day ? { day, draws: {}, purchases: {} } : shop.daily;
}

export const drawsToGuarantee = (p, id) => pityLimit - (p.shop.streaks[id] ?? 0);
export const diamondBonus = (p, offer) => p.shop.diamondBonuses[offer.id] ? 0 : offer.bonus ?? 0;
export const lookDuplicateCoins = (id) => chestLooks[id].quality === 5 ? 1000 : 500;

export function drawChest(p, id, method, random = Math.random, now = new Date()) {
  if (!Object.hasOwn(chests, id)) return '宝箱已下架';
  if (!['free', 'single', 'ten'].includes(method)) return '抽奖方式无效';
  const chest = chests[id];
  const shop = p.shop;
  const daily = shopDay(shop, now);
  if (method === 'free') {
    if (daily.draws[id]) return '今日额外抽奖次数已用完';
    daily.draws[id] = true;
  }
  shop.daily = daily;

  const count = method === 'ten' ? 10 : 1;
  const rewards = [];
  let streak = shop.streaks[id] ?? 0;
  for (let index = 0; index < count; index += 1) {
    let ticket = Math.floor(random() * 10000);
    const natural = chest.odds.find(({ weight }) => (ticket -= weight) < 0);
    const guarantee = streak === pityLimit - 1;
    if (natural.type === 'look') {
      const duplicate = shop.looks[natural.id] ? lookDuplicateCoins(natural.id) : 0;
      if (duplicate) grant(p, 'coins', duplicate);
      shop.looks[natural.id] = true;
      rewards.push({ type: 'look', id: natural.id, duplicate });
    }
    const quality = Math.max(natural.quality ?? -1, guarantee ? chest.guarantee : -1);
    if (quality >= 0) {
      const item = rollItem(random, true, quality);
      p.gems.push(item);
      rewards.push({ type: 'gem', item });
    }
    streak = quality >= chest.guarantee ? 0 : streak + 1;
  }
  shop.streaks[id] = streak;
  return rewards;
}

const claimedLevelPack = (p, stage) => p.shop.levelPacks[stage] || (Number(stage) === 15 && p.shop.levelPackBought);

export const nextLevelPack = (p) => Object.keys(levelPacks).find((stage) => !claimedLevelPack(p, stage));

export function levelPackStatus(p, stage) {
  if (!Object.hasOwn(levelPacks, stage)) return '礼包已下架';
  if (claimedLevelPack(p, stage)) return '已领取';
  const next = nextLevelPack(p);
  if (String(stage) !== next) return `请先领取第${next}关礼包`;
  if (!p.cleared[stage]) return `通关第${stage}关后解锁`;
  return '';
}

export function claimLevelPack(p, stage) {
  const status = levelPackStatus(p, stage);
  if (status) return status;
  p.shop.levelPacks[stage] = true;
  for (const [id, quantity] of levelPacks[stage]) grant(p, id, quantity);
}

export function claimShopOffer(p, id, now = new Date()) {
  if (!Object.hasOwn(shopOffers, id)) return '商品已下架';
  const offer = shopOffers[id];
  const daily = shopDay(p.shop, now);
  if (offer.limit) {
    const purchased = daily.purchases[id] ?? 0;
    if (purchased >= offer.limit) return '今日领取次数已用完';
    daily.purchases[id] = purchased + 1;
  }
  const bonus = diamondBonus(p, offer);
  if (bonus) p.shop.diamondBonuses[id] = true;
  const quantity = offer.quantity + bonus;
  grant(p, offer.item, quantity);
  p.shop.daily = daily;
  return quantity;
}
