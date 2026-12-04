import { chestLooks, outfitList } from './appearances.js';
import { grantOutfitCopy, rollItem } from './profile.js';

const gemOdds = (weights) => weights.map((weight, quality) => ({ type: 'gem', quality, weight })).filter(({ weight }) => weight);
export const chests = {
  standard: { name: '普通宝箱', key: 'standardKeys', tenDiamonds: 500, guarantee: 2, odds: gemOdds([6000, 3000, 985, 10, 5]) },
  brilliant: { name: '璀璨宝箱', key: 'brilliantKeys', tenDiamonds: 2500, guarantee: 3, gemGuarantees: [
    { quality: 6, limit: 200 }, { quality: 5, limit: 100 }, { quality: 4, limit: 40 },
  ], odds: [
    ...gemOdds([0, 6002, 3000, 850, 78, 8, 2]),
    ...[['astral', 40], ['crimson', 4]].map(([id, weight]) => ({ type: 'look', id, weight })),
    { type: 'outfit', weight: 16 },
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
  intel: { name: '情报', quality: 2, art: 'gem-2', copy: '用于解锁研发升级。', sources: ['主线关卡', '材料商城'] },
  diamonds: { name: '钻石', quality: 3, copy: '商城资源，可从钻石礼包和首次通关获得。', sources: ['钻石商城', '主线首次通关'] },
  standardKeys: { name: '普通宝箱钥匙', quality: 2, copy: '用于开启普通宝箱。单抽消耗 1 把，十连消耗 10 把。', sources: ['关卡礼包'] },
  brilliantKeys: { name: '璀璨宝箱钥匙', quality: 3, copy: '用于开启璀璨宝箱。单抽消耗 1 把，十连消耗 10 把。', sources: ['关卡礼包', '特惠礼包'] },
  regularReagent: { name: '焕新试剂', quality: 3, copy: '用于常规洗练，随机更换传说及以上宝石的词条。消耗数量由宝石品质决定。', sources: ['材料商城'] },
  reagent: { name: '万能焕新试剂', quality: 3, copy: '在万能洗练中消耗 1 支，为传说及以上宝石指定一条新词条。', sources: ['关卡礼包', '特惠礼包'] },
  coins: { name: '金币', quality: 2, copy: '用于枪械研发。合金不足时可补足装备强化、升品和核心校准费用。', sources: ['主线关卡', '金币商城', '关卡礼包', '特惠礼包'] },
  parts: { name: '强化零件', quality: 2, art: 'facility-arsenal', copy: '用于装备强化和升品。', sources: ['通关', '补给', '关卡礼包'] },
  blueprint: { name: '装备图纸', quality: 2, copy: '装备研发材料。', sources: ['材料商城', '特惠礼包'] },
  manual: { name: '技能手册', quality: 2, copy: '核心校准时，每 100 份手册可补足 1 枚核心芯片。', sources: ['材料商城', '特惠礼包'] },
  recruit: { name: '招募令', quality: 3, copy: '用于招募的凭证。主线胜利结算消耗 5 点体力时获得 1 枚。', sources: ['主线关卡', '材料商城'] },
  defense: { name: '防线令符', quality: 3, copy: '防线补给凭证。', sources: ['材料商城'] },
  supplement: { name: '强化补剂', quality: 2, copy: '装备强化用的补给材料。', sources: ['材料商城', '特惠礼包'] },
  construction: { name: '基建耗材', quality: 2, copy: '基地建设用的消耗材料。', sources: ['材料商城', '特惠礼包'] },
  powder: { name: '基建熔粉', quality: 2, copy: '基地建设用的精炼材料。', sources: ['材料商城'] },
  weapon: { name: '枪械图纸', quality: 2, copy: '记录枪械构造的图纸，可与金币一起消耗以激活枪械研发节点。', sources: ['主线关卡', '巡逻车', '商城'] },
  stamina: { name: '体力', quality: 2, copy: '在材料背包使用，每份增加 1 点出战体力，可以超过自然恢复上限。', sources: ['特惠礼包'] },
  forge: { name: '锻造石', quality: 2, copy: '装备锻造用矿石。', sources: ['特惠礼包'] },
};

export const materialOffers = [
  ['intel', 10, 10], ['regularReagent', 10, 1],
  ['blueprint', 10, 10], ['manual', 100, 10], ['recruit', 1, 10], ['defense', 1, 20],
  ['supplement', 1, 10], ['construction', 10, 10], ['powder', 1, 10], ['weapon', 10, 2],
].map(([item, quantity]) => ({ id: item, item, quantity, limit: 99, name: item === 'manual' ? '随机技能手册' : undefined }));
export const coinOffers = [[500, 1], [300, 1], [1000], [5000]].map(([quantity, limit]) =>
  ({ id: `coins-${quantity}`, item: 'coins', quantity, limit: quantity === 500 ? 1 : limit ? 99 : undefined,
    rewardedAd: quantity === 500 }));
export const diamondOffers = [[60, 60], [330, 270], [750, 610], [1480, 1080], [3780, 2780], [7780, 5180]].map(([quantity, bonus], index) =>
  ({ id: `diamonds-${quantity}`, item: 'diamonds', quantity, bonus, art: `shop-diamond-${index + 1}` }));
diamondOffers.push({ id: 'diamonds-9999999', item: 'diamonds', quantity: 9999999, art: 'shop-diamond-6' });
export const specialOffers = [
  ['stamina', 6, 1], ['coins', 200, 1], ['stamina', 30, 1], ['reagent', 6, 2],
  ['brilliantKeys', 2, 5], ['brilliantKeys', 5, 5], ['forge', 30, 10], ['construction', 50, 2],
  ['supplement', 50, 2], ['blueprint', 50, 2], ['manual', 600, 2], ['coins', 12000, 5],
].map(([item, quantity, limit]) => {
  const rewardedAd = item === 'stamina' && quantity === 6;
  return { id: `daily-${item}-${quantity}`, item, quantity, limit, rewardedAd };
});
export const shopOffers = Object.fromEntries([...materialOffers, ...coinOffers, ...diamondOffers, ...specialOffers].map((offer) => [offer.id, offer]));
export const bagMaterials = ['coins', 'standardKeys', 'brilliantKeys', 'reagent', ...materialOffers.map(({ item }) => item).filter((item) => item !== 'intel'), 'stamina', 'forge'];
const walletItems = ['coins', 'diamonds', 'standardKeys', 'brilliantKeys'];

export function shopQuantity(p, id) {
  if (id === 'intel') return p.intel;
  if (id === 'parts') return p.parts;
  return walletItems.includes(id) ? p.shop[id] : p.shop.materials[id] ?? 0;
}

function grant(p, item, quantity) {
  if (item === 'intel') p.intel += quantity;
  else if (item === 'parts') p.parts += quantity;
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

const gemGuaranteeRemaining = (streaks, { quality, limit }) => Math.max(1, limit - (streaks[quality] ?? 0));

export function chestGuaranteeHint(p, id) {
  const chest = chests[id];
  const streaks = p.shop.brilliantGemStreaks ?? {};
  for (const tier of chest.gemGuarantees ?? []) {
    const remaining = gemGuaranteeRemaining(streaks, tier);
    if (remaining <= pityLimit) return { quality: tier.quality, remaining };
  }
  return { quality: chest.guarantee, remaining: drawsToGuarantee(p, id) };
}

export const diamondBonus = (p, offer) => p.shop.diamondBonuses[offer.id] ? 0 : offer.bonus ?? 0;
export const lookDuplicateCoins = (id) => chestLooks[id].quality === 5 ? 1000 : 500;

export function chestDrawCost(p, id, method) {
  const chest = chests[id];
  if (method === 'single') return { item: chest.key, quantity: 1 };
  if (shopQuantity(p, chest.key) >= 10) return { item: chest.key, quantity: 10 };
  return { item: 'diamonds', quantity: chest.tenDiamonds };
}

export function drawChest(p, id, method, random = Math.random) {
  if (!Object.hasOwn(chests, id)) return '宝箱已下架';
  if (method !== 'single' && method !== 'ten') return '抽奖方式无效';
  const shop = p.shop;
  const { item, quantity } = chestDrawCost(p, id, method);
  if (shopQuantity(p, item) < quantity) return `${shopItems[item].name}不足`;
  shop[item] -= quantity;
  return rollChestRewards(p, id, method === 'ten' ? 10 : 1, random);
}

export function drawRewardedChest(p, id, now = new Date(), random = Math.random) {
  if (!Object.hasOwn(chests, id)) return '宝箱已下架';
  const daily = shopDay(p.shop, now);
  if (daily.draws[id]) return '今日视频抽取次数已用完';
  const rewards = rollChestRewards(p, id, 1, random);
  daily.draws[id] = 1;
  p.shop.daily = daily;
  return rewards;
}

function rollChestRewards(p, id, count, random) {
  const chest = chests[id];
  const shop = p.shop;
  const rewards = [];
  const gemGuarantees = chest.gemGuarantees ?? [];
  const gemStreaks = shop.brilliantGemStreaks ?? {};
  let streak = shop.streaks[id] ?? 0;
  for (let index = 0; index < count; index += 1) {
    let ticket = Math.floor(random() * 10000);
    const natural = chest.odds.find(({ weight }) => (ticket -= weight) < 0);
    const guarantee = streak === pityLimit - 1;
    const gemGuarantee = gemGuarantees.find((tier) => gemGuaranteeRemaining(gemStreaks, tier) === 1);
    if (natural.type === 'outfit') {
      const [outfit] = outfitList[Math.floor(random() * outfitList.length)];
      grantOutfitCopy(p, outfit);
      rewards.push({ type: 'outfit', id: outfit });
    } else if (natural.type === 'look') {
      const duplicate = shop.looks[natural.id] ? lookDuplicateCoins(natural.id) : 0;
      if (duplicate) grant(p, 'coins', duplicate);
      shop.looks[natural.id] = true;
      rewards.push({ type: 'look', id: natural.id, duplicate });
    }
    const quality = Math.max(natural.quality ?? -1, guarantee ? chest.guarantee : -1, gemGuarantee?.quality ?? -1);
    if (quality >= 0) {
      const item = rollItem(random, true, quality);
      p.gems.push(item);
      rewards.push({ type: 'gem', item });
    }
    streak = quality >= chest.guarantee ? 0 : streak + 1;
    for (const tier of gemGuarantees) {
      gemStreaks[tier.quality] = quality >= tier.quality ? 0 : (gemStreaks[tier.quality] ?? 0) + 1;
    }
  }
  shop.streaks[id] = streak;
  if (gemGuarantees.length) shop.brilliantGemStreaks = gemStreaks;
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

export function claimShopOffer(p, id, now = new Date(), adCompleted = false) {
  if (!Object.hasOwn(shopOffers, id)) return '商品已下架';
  const offer = shopOffers[id];
  if (offer.rewardedAd && !adCompleted) return '请完整观看视频后领取';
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
