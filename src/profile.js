import { stages, MAINLINE_NORMAL, progression, clamp } from './config.js';
import { gemAffixes, gemQuality, migrateGem, rollGemAffixes } from './gems.js';
import { outfitById, outfitList, ownsLook } from './appearances.js';
import { RIFLE_LEVEL_CAP, rifleBonuses } from './rifle-tree.js';
import { spendBattleStamina, STAMINA_CAP, STAMINA_BATTLE_COST, validStamina } from './stamina.js';

export const PROFILE_KEY = 'ashen-front-profile-v1';
export const BATTLE_CHANGED = '当前行动已在其他标签页更新。';
const { slots, quality, affixes, upgrades } = progression;
const starterAffixBySlot = { head: 'crit', chest: 'health', legs: 'control', arms: 'power', hands: 'cooldown', feet: 'area' };
export const GEAR_SOCKET_COUNT = 5;
export const BATTLE_STAR_HP_PERCENT = [50, 85];
export const socketIds = (item) => Array.isArray(item.sockets) ? item.sockets : item.socket ? [item.socket] : [];
export function firstOpenSocket(item) {
  const sockets = socketIds(item);
  for (let index = 0; index < GEAR_SOCKET_COUNT; index++) {
    if (!sockets[index]) return index;
  }
  return -1;
}
const initialShop = () => ({
  diamonds: 0, standardKeys: 0, brilliantKeys: 0, coins: 0, levelPackBought: false,
  streaks: {}, brilliantGemStreaks: {}, materials: {}, looks: {}, diamondBonuses: {}, levelPacks: {}, daily: { day: '', draws: {}, purchases: {} },
});
const initial = (now) => ({
  scrap: 250, intel: 0, xp: 0, unlocked: 1, cleared: {}, upgrades: {}, equipped: {},
  gear: [], gems: [], seen: [], claimed: [], skin: 'field', speed: 1, muted: false,
  wins: 0, kills: 0, attempts: 0,
  stamina: STAMINA_CAP, staminaUpdatedAt: now,
  parts: 0, chips: 0, rifleLevel: 0, coreLevels: {}, coreSkin: 'standard', supplyClaimed: false,
  loadout: 0, reserve: {}, shop: initialShop(), gemWishes: [], outfits: {},
  starterGearInitialized: false, currencyGrantReceived: false,
  currencyResetReceived: false,
});

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function withDefaults(defaults, saved) {
  if (!isRecord(saved)) return defaults;
  const result = { ...saved };
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = saved[key];
    if (isRecord(fallback)) result[key] = withDefaults(fallback, value);
    else if (Array.isArray(fallback)) result[key] = Array.isArray(value) ? value : fallback;
    else if (typeof fallback === 'number') result[key] = Number.isFinite(value) ? value : fallback;
    else result[key] = typeof value === typeof fallback ? value : fallback;
  }
  return result;
}

function normalizeProfile(saved, now) {
  const data = withDefaults(initial(now), saved);
  const needsStaminaMigration = !validStamina(saved);
  if (needsStaminaMigration) {
    data.stamina = STAMINA_CAP;
    data.staminaUpdatedAt = now;
  }
  data.unlocked = clamp(Math.trunc(data.unlocked), 1, stages.length);
  data.rifleLevel = clamp(Math.trunc(data.rifleLevel), 0, RIFLE_LEVEL_CAP);
  if (![1, 1.5, 2].includes(data.speed)) data.speed = 1;
  const needsSocketMigration = data.gear.some((item) => !isRecord(item) || Object.hasOwn(item, 'socket') || !Array.isArray(item.sockets));
  data.gear = data.gear.filter(isRecord).map(({ socket, ...item }) => ({ ...item, sockets: socketIds({ ...item, socket }) }));
  data.gems = data.gems.filter(isRecord).map(migrateGem);
  const initializeGear = !data.starterGearInitialized;
  if (initializeGear) {
    if (!data.gear.length && !Object.keys(data.equipped).length && !data.supplyClaimed && !data.wins) {
      data.gear = slots.map(([slot]) => {
        const [stat, , value] = affixes.find(([id]) => id === starterAffixBySlot[slot]);
        return { id: `starter-${slot}`, slot, gem: false, quality: 0, level: 0, affixes: [{ stat, value }], sockets: [] };
      });
      data.equipped = Object.fromEntries(data.gear.map(({ slot, id }) => [slot, id]));
    }
    data.starterGearInitialized = true;
  }
  // Older clients used this flag to clear the wallet. Keep it set for saves they reopen.
  const needsWalletFlag = !data.currencyResetReceived;
  data.currencyResetReceived = true;
  return { data, migrate: initializeGear || needsWalletFlag || needsSocketMigration || needsStaminaMigration };
}

export function openProfile(storage, now = Date.now()) {
  let lastSaved;
  let saved;
  try {
    storage ??= globalThis.localStorage;
    lastSaved = storage?.getItem(PROFILE_KEY);
    saved = JSON.parse(lastSaved ?? 'null');
  } catch { /* Allow in-memory play when the save cannot be read. */ }
  const { data, migrate } = normalizeProfile(saved, now);

  function write(next) {
    const raw = JSON.stringify(next);
    storage.setItem(PROFILE_KEY, raw);
    lastSaved = raw;
  }

  if (migrate && (lastSaved === null || isRecord(saved))) {
    try { write(data); } catch { /* Play in memory if storage is unavailable. */ }
  }
  return {
    data,
    sync(now = Date.now()) {
      if (!storage) return false;
      try {
        const current = storage.getItem(PROFILE_KEY);
        if (current === lastSaved) return false;
        const saved = JSON.parse(current);
        if (current !== null && !isRecord(saved)) return null;
        this.data = normalizeProfile(saved, now).data;
        lastSaved = current;
        return true;
      } catch {
        return null;
      }
    },
    clearSave() {
      try {
        if (!storage) return false;
        storage.removeItem(PROFILE_KEY);
        return true;
      } catch {
        return false;
      }
    },
    change(action, { requireSave = false, battleId, battleOwner } = {}) {
      const readable = this.sync() !== null;
      if (requireSave && !readable) return { saved: false };
      const battle = this.data.activeBattle;
      if ((battleId !== undefined && (battle?.id ?? null) !== battleId) ||
          (battleOwner !== undefined && (battle?.owner ?? null) !== battleOwner)) {
        return { error: BATTLE_CHANGED, conflict: true };
      }
      const next = structuredClone(this.data);
      const error = action(next);
      if (typeof error === 'string') return { error };
      if (!requireSave) this.data = next;
      try {
        if (!storage || !readable) return { saved: false };
        write(next);
        if (requireSave) this.data = next;
        return { saved: true };
      } catch {
        return { saved: false };
      }
    },
  };
}

export const rank = (p) => 1 + Math.floor(p.xp / 95);
export const canUseLook = (p, id, required) => required == null ? ownsLook(p, id) : rank(p) >= required;
export const OUTFIT_MAX_STARS = 5;
const outfitCount = (value) => Number.isSafeInteger(value) && value > 0 ? value : 0;
export const outfitCopies = (p, id) => outfitCount(p.outfits?.[id]?.copies);
export function outfitStars(p, id) {
  const look = outfitById.get(id);
  if (!look) return 0;
  const saved = Math.min(OUTFIT_MAX_STARS, outfitCount(p.outfits?.[id]?.stars));
  return Math.max(saved, Number(canUseLook(p, id, look[3])));
}
export const activeSkin = (p) => outfitStars(p, p.skin) ? outfitById.get(p.skin) : outfitList[0];

export function grantOutfitCopy(p, id) {
  p.outfits[id] = { copies: outfitCopies(p, id) + 1, stars: outfitStars(p, id) };
}

export function advanceOutfit(p, id, activate) {
  if (!outfitById.has(id)) return '时装不存在';
  const stars = outfitStars(p, id);
  if (activate && stars) return '时装已激活';
  if (!activate && !stars) return '请先激活时装';
  if (stars >= OUTFIT_MAX_STARS) return '时装已满星';
  const copies = outfitCopies(p, id);
  if (!copies) return '材料不足';
  p.outfits[id] = { copies: copies - 1, stars: stars + 1 };
}
export const upgradeCost = (upgrade, level) => Math.round(upgrade[4] * (1 + level * .52));
export const gearCost = (item) => 30 + item.quality * 22 + item.level * 35;
export const workshopFunds = (p) => p.scrap + p.shop.coins;
export function workshopPayment(p, cost) {
  const alloy = Math.min(p.scrap, cost);
  const coins = Math.min(p.shop.coins, cost - alloy);
  return { alloy, coins, shortfall: cost - alloy - coins };
}
export function payWorkshop(p, cost) {
  const { alloy, coins, shortfall } = workshopPayment(p, cost);
  if (shortfall) throw new RangeError('Insufficient workshop funds');
  p.scrap -= alloy;
  p.shop.coins -= coins;
}
export const gearParts = (item) => Math.ceil((item.level + 1) / 3);
export const gearAffix = (item, affix) => affix.value * (1 + item.level * .20);
export const gearCap = (item) => 10 + item.quality * 5;
export const promoteCost = (item) => ({ scrap: 180 + item.quality * 150, parts: 5 + item.quality * 3 });
export const promotedAffix = (item, value) => +(value * (1 + .32 * (item.quality + 1)) / (1 + .32 * item.quality)).toFixed(3);
export const coreSkills = ['ember', 'rime', 'drop', 'drone', 'needle', 'shear', 'hail', 'arc', 'beam', 'lance', 'crawler'];
export const coreLevel = (p, id) => p.coreLevels?.[id] ?? 0;
export const coreCost = (level) => ({ scrap: 55 + level * 35, chips: 1 + Math.floor(level / 2) });
export const coreCrit = (p) => (p.upgrades.core ?? 0) * upgrades.find(([id]) => id === 'core')[8]
  + coreSkills.reduce((sum, id) => sum + coreLevel(p, id) * .01, 0);
export const itemName = (item) => item.gem
  ? gemQuality[item.quality] + '宝石'
  : quality[item.quality][0] + slots.find(([id]) => id === item.slot)[1];

export function stats(p) {
  const result = { power: (rank(p) - 1) * .018, health: 0, crit: .08, critDamage: .6, cooldown: 0, area: 0, control: 0 };
  for (const [id,,,,,,, stat, amount] of upgrades) {
    if (id !== 'core') result[stat] += (p.upgrades[id] ?? 0) * amount;
  }
  result.critDamage += coreCrit(p);
  const skillBonus = Object.fromEntries(coreSkills.map((id) => [id, coreLevel(p, id) * .04]));
  const gemTraits = {};
  for (const gearId of Object.values(p.equipped)) {
    const item = p.gear.find(({ id }) => id === gearId);
    if (!item) continue;
    for (const a of item.affixes) result[a.stat] = (result[a.stat] ?? 0) + gearAffix(item, a);
    for (const socket of socketIds(item)) {
      const gem = p.gems.find(({ id }) => id === socket);
      if (gem) for (const a of gem.affixes) {
        if (a.trait) gemTraits[a.trait] = (gemTraits[a.trait] ?? 0) + 1;
        else if (a.skill) skillBonus[a.skill] = (skillBonus[a.skill] ?? 0) + a.value;
        else result[a.stat] = (result[a.stat] ?? 0) + a.value;
      }
    }
  }
  result.crit = clamp(result.crit, 0, .8);
  result.cooldown = clamp(result.cooldown, 0, .56);
  result.skillBonus = skillBonus;
  result.gemTraits = gemTraits;
  result.coreLevels = p.coreLevels;
  result.rifle = rifleBonuses(p.rifleLevel ?? 0);
  return result;
}

export function rollItem(random, gem, rarity, slot, primary) {
  const type = slot ?? slots[Math.floor(random() * slots.length)][0];
  const pickAffix = () => {
    const [stat,, value] = affixes[Math.floor(random() * affixes.length)];
    return { stat, value: +(value * (1 + .32 * rarity)).toFixed(3) };
  };
  const rolled = gem ? (primary ? gemAffixes(rarity, primary) : rollGemAffixes(rarity, random)) : [pickAffix()];
  if (!gem && rarity >= 2) rolled.push(pickAffix());
  return {
    id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    gem, slot: gem && rarity === 0 ? null : type, quality: rarity, level: 0,
    affixes: rolled, ...(!gem && { sockets: [] }),
  };
}

export function recordBattle(p, stage, run, now = Date.now()) {
  if (run.state !== 'won' && run.state !== 'lost') throw new Error('Cannot settle a battle before it ends');
  if (stage.difficulty !== MAINLINE_NORMAL) return '该难度暂不可结算';
  const won = run.state === 'won';
  const stars = won ? 1 + BATTLE_STAR_HP_PERCENT.filter((percent) => run.hp / run.maxHP >= percent / 100).length : 0;
  if (won) {
    const error = spendBattleStamina(p, now);
    if (error) return error;
  }
  p.attempts += 1;
  p.kills += run.kills;
  p.seen = [...new Set([...p.seen, ...run.seen])];
  const first = won && !p.cleared[stage.id];
  const scrap = won ? stage.scrap + (first ? 40 : 0) : Math.floor(run.kills * 1.3);
  const intel = won ? stage.intel : 0;
  const xp = won ? 62 + stage.id * 4 : Math.floor(run.kills * .65);
  p.scrap += scrap;
  p.intel += intel;
  p.xp += xp;
  const diamonds = first ? 100 : 0;
  if (diamonds) p.shop.diamonds += diamonds;
  const parts = won ? 3 + Math.floor(stage.id / 4) : 0;
  const chips = won ? 2 + Math.floor(stage.id / 8) : 0;
  const blueprints = won ? 35 + (stage.id - 1) * 2 + (first ? 30 : 0) : 0;
  const coins = won ? 250 + (stage.id - 1) * 15 + (first ? 210 : 0) : 0;
  const recruit = won ? 1 : 0;
  p.parts += parts;
  p.chips += chips;
  const loot = [];
  if (won) {
    p.shop.materials.weapon = (p.shop.materials.weapon ?? 0) + blueprints;
    p.shop.materials.recruit = (p.shop.materials.recruit ?? 0) + recruit;
    p.shop.coins += coins;
    p.wins += 1;
    p.cleared[stage.id] = Math.max(p.cleared[stage.id] ?? 0, stars);
    p.unlocked = Math.min(stages.length, Math.max(p.unlocked, stage.id + 1));
    const rarity = clamp(Math.floor(run.random() * 2 + stage.id / 10), 0, 4);
    const item = rollItem(run.random, false, rarity);
    const gem = rollItem(run.random, true, Math.max(0, rarity - 1));
    p.gear.push(item);
    p.gems.push(gem);
    loot.push(item, gem);
  }
  return { scrap, intel, xp, parts, chips, diamonds, blueprints, coins, recruit, loot, first, stars, staminaSpent: won ? STAMINA_BATTLE_COST : 0 };
}

export function research(p, id) {
  const upgrade = upgrades.find(([key]) => key === id);
  const level = p.upgrades[id] ?? 0;
  if (rank(p) < upgrade[6]) return `需要指挥等级 ${upgrade[6]}`;
  if (level >= upgrade[5]) return '已达最高等级';
  const cost = upgradeCost(upgrade, level);
  const intel = level === 0 ? upgrade[9] ?? 0 : 0;
    if (workshopFunds(p) < cost) return '合金和金币不足';
  if (p.intel < intel) return '情报不足';
  payWorkshop(p, cost);
  p.intel -= intel;
  p.upgrades[id] = level + 1;
}

export function equipmentAction(p, action, id, gemId, socketIndex) {
  const item = p.gear.find((entry) => entry.id === id);
  if (!item) return '物品已不存在';
  if (action === 'equip') {
    if (p.equipped[item.slot] === id) delete p.equipped[item.slot];
    else p.equipped[item.slot] = id;
  } else if (action === 'enhance' || action === 'enhance-all') {
    if (item.level >= gearCap(item)) return '已达最高强化等级';
    if (workshopFunds(p) < gearCost(item)) return '合金和金币不足';
    if (p.parts < gearParts(item)) return '强化零件不足';
    do {
      payWorkshop(p, gearCost(item));
      p.parts -= gearParts(item);
      item.level += 1;
    } while (action === 'enhance-all' && item.level < gearCap(item) && workshopFunds(p) >= gearCost(item) && p.parts >= gearParts(item));
  } else if (action === 'promote') {
    if (item.quality >= quality.length - 1) return '已达最高品质';
    const { scrap, parts } = promoteCost(item);
    if (workshopFunds(p) < scrap) return '合金和金币不足';
    if (p.parts < parts) return '强化零件不足';
    payWorkshop(p, scrap);
    p.parts -= parts;
    for (const affix of item.affixes) affix.value = promotedAffix(item, affix.value);
    item.quality += 1;
  } else if (action === 'salvage') {
    if (p.equipped[item.slot] === id) delete p.equipped[item.slot];
    if (p.reserve[item.slot] === id) delete p.reserve[item.slot];
    p.gear = p.gear.filter((entry) => entry.id !== id);
    p.scrap += 14 + item.quality * 18 + item.level * 7;
    p.parts += 1 + item.quality;
  } else if (action === 'socket') {
    const gem = p.gems.find((entry) => entry.id === gemId);
    if (!gem || (gem.slot && gem.slot !== item.slot) || p.gear.some((entry) => socketIds(entry).includes(gemId))) return '没有可用的兼容宝石';
    const current = socketIds(item);
    const index = socketIndex ?? firstOpenSocket(item);
    if (!Number.isInteger(index) || index < 0 || index >= GEAR_SOCKET_COUNT) return '请选择可用的宝石孔位';
    while (current.length <= index) current.push(null);
    current[index] = gem.id;
    item.sockets = current;
  } else if (action === 'unsocket') {
    const current = socketIds(item);
    const index = socketIndex ?? 0;
    if (!current[index]) return '孔位内没有宝石';
    current[index] = null;
    item.sockets = current;
  }
}
