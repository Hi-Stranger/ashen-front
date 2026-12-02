import { stages, progression, clamp } from './config.js';

const KEY = 'ashen-front-profile-v1';
const { slots, quality, affixes, upgrades, skins } = progression;
export const socketLimit = (item) => Math.min(5, 1 + item.quality + Math.floor(item.level / 4));
export const socketIds = (item) => item.sockets ?? (item.socket ? [item.socket] : []);
const initial = () => ({
  scrap: 250, intel: 0, xp: 0, unlocked: 1, cleared: {}, upgrades: {}, equipped: {},
  gear: [], gems: [], seen: [], claimed: [], skin: 'field', speed: 1, muted: false,
  wins: 0, kills: 0, attempts: 0,
  parts: 0, chips: 0, coreLevels: {}, coreSkin: 'standard', supplyClaimed: false,
  loadout: 0, reserve: {},
});

export function openProfile(storage) {
  let data = initial();
  try {
    storage ??= globalThis.localStorage;
    const saved = JSON.parse(storage.getItem(KEY));
    if (saved) {
      for (const [key, fallback] of Object.entries(data)) {
        const value = saved[key];
        if (Array.isArray(fallback) ? Array.isArray(value) :
          typeof value === typeof fallback && value !== null && !Array.isArray(value)) data[key] = value;
      }
      data.unlocked = clamp(Math.trunc(data.unlocked), 1, stages.length);
      if (![1, 1.5, 2].includes(data.speed)) data.speed = 1;
      data.gear = data.gear.map(({ socket, ...item }) => ({ ...item, sockets: socketIds({ ...item, socket }) }));
    }
  } catch {
    // A blocked storage API still allows play for the lifetime of this page.
  }
  return {
    data,
    change(action) {
      const next = structuredClone(this.data);
      const error = action(next);
      if (typeof error === 'string') return { error };
      this.data = next;
      try {
        storage?.setItem(KEY, JSON.stringify(next));
        return { saved: Boolean(storage) };
      } catch {
        return { saved: false };
      }
    },
  };
}

export const rank = (p) => 1 + Math.floor(p.xp / 95);
export const activeSkin = (p) => skins.find((skin) => skin[0] === p.skin) ?? skins[0];
export const upgradeCost = (upgrade, level) => Math.round(upgrade[4] * (1 + level * .52));
export const gearCost = (item) => 30 + item.quality * 22 + item.level * 35;
export const gearParts = (item) => Math.ceil((item.level + 1) / 3);
export const gearAffix = (item, affix) => affix.value * (1 + item.level * .20);
export const gearCap = (item) => 10 + item.quality * 5;
export const promoteCost = (item) => ({ scrap: 180 + item.quality * 150, parts: 5 + item.quality * 3 });
export const promotedAffix = (item, value) => +(value * (1 + .32 * (item.quality + 1)) / (1 + .32 * item.quality)).toFixed(3);
export const coreSkills = ['ember', 'rime', 'drop', 'drone', 'needle', 'shear', 'hail', 'arc'];
export const coreLevel = (p, id) => p.coreLevels?.[id] ?? 0;
export const coreCost = (level) => ({ scrap: 55 + level * 35, chips: 1 + Math.floor(level / 2) });
export const coreCrit = (p) => (p.upgrades.core ?? 0) * upgrades.find(([id]) => id === 'core')[8]
  + coreSkills.reduce((sum, id) => sum + coreLevel(p, id) * .01, 0);
export const itemName = (item) => item.gem
  ? quality[item.quality][0] + '宝石'
  : quality[item.quality][0] + slots.find(([id]) => id === item.slot)[1];

export function stats(p) {
  const result = { power: (rank(p) - 1) * .018, health: 0, crit: .08, critDamage: .6, cooldown: 0, area: 0, control: 0 };
  for (const [id,,,,,,, stat, amount] of upgrades) {
    if (id !== 'core') result[stat] += (p.upgrades[id] ?? 0) * amount;
  }
  result.critDamage += coreCrit(p);
  const skillBonus = Object.fromEntries(coreSkills.map((id) => [id, coreLevel(p, id) * .04]));
  for (const gearId of Object.values(p.equipped)) {
    const item = p.gear.find(({ id }) => id === gearId);
    if (!item) continue;
    for (const a of item.affixes) result[a.stat] = (result[a.stat] ?? 0) + gearAffix(item, a);
    for (const socket of socketIds(item)) {
      const gem = p.gems.find(({ id }) => id === socket);
      if (gem) for (const a of gem.affixes) {
        if (a.skill) skillBonus[a.skill] = (skillBonus[a.skill] ?? 0) + a.value;
        else result[a.stat] = (result[a.stat] ?? 0) + a.value;
      }
    }
  }
  result.crit = clamp(result.crit, 0, .8);
  result.cooldown = clamp(result.cooldown, 0, .56);
  result.skillBonus = skillBonus;
  return result;
}

export function rollItem(random, gem, rarity, slot) {
  const type = slot ?? slots[Math.floor(random() * slots.length)][0];
  const pickAffix = () => {
    const [stat,, value] = affixes[Math.floor(random() * affixes.length)];
    return { stat, value: +(value * (1 + .32 * rarity)).toFixed(3) };
  };
  const rolled = [pickAffix()];
  if (rarity >= 2) rolled.push(pickAffix());
  if (gem && rarity >= 1 && random() < .4) {
    rolled.push({ stat: 'power', skill: ['ember','rime','needle','rifle','shear'][Math.floor(random() * 5)], value: .16 + rarity * .055 });
  }
  return {
    id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    gem, slot: gem && rarity === 0 ? null : type, quality: rarity, level: 0,
    affixes: rolled, ...(!gem && { sockets: [] }),
  };
}

export function recordBattle(p, stage, run) {
  p.attempts += 1;
  p.kills += run.kills;
  p.seen = [...new Set([...p.seen, ...run.seen])];
  const won = run.state === 'won';
  const first = won && !p.cleared[stage.id];
  const scrap = won ? stage.scrap + (first ? 40 : 0) : Math.floor(run.kills * 1.3);
  const intel = won ? stage.intel : 0;
  const xp = won ? 62 + stage.id * 4 : Math.floor(run.kills * .65);
  p.scrap += scrap;
  p.intel += intel;
  p.xp += xp;
  const parts = won ? 3 + Math.floor(stage.id / 4) : 0;
  const chips = won ? 2 + Math.floor(stage.id / 8) : 0;
  p.parts += parts;
  p.chips += chips;
  const loot = [];
  if (won) {
    p.wins += 1;
    p.cleared[stage.id] = Math.max(p.cleared[stage.id] ?? 0, 1 + Number(run.hp / run.maxHP >= .50) + Number(run.hp / run.maxHP >= .85));
    p.unlocked = Math.min(stages.length, Math.max(p.unlocked, stage.id + 1));
    const rarity = clamp(Math.floor(run.random() * 2 + stage.id / 10), 0, 4);
    const item = rollItem(run.random, false, rarity);
    const gem = rollItem(run.random, true, Math.max(0, rarity - 1));
    p.gear.push(item);
    p.gems.push(gem);
    loot.push(item, gem);
  }
  return { scrap, intel, xp, parts, chips, loot, first };
}

export function research(p, id) {
  const upgrade = upgrades.find(([key]) => key === id);
  const level = p.upgrades[id] ?? 0;
  if (rank(p) < upgrade[6]) return `需要指挥等级 ${upgrade[6]}`;
  if (level >= upgrade[5]) return '已达最高等级';
  const cost = upgradeCost(upgrade, level);
  const intel = level === 0 ? upgrade[9] ?? 0 : 0;
  if (p.scrap < cost) return '合金不足';
  if (p.intel < intel) return '情报不足';
  p.scrap -= cost;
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
    if (p.scrap < gearCost(item)) return '合金不足';
    if (p.parts < gearParts(item)) return '强化零件不足';
    do {
      p.scrap -= gearCost(item);
      p.parts -= gearParts(item);
      item.level += 1;
    } while (action === 'enhance-all' && item.level < gearCap(item) && p.scrap >= gearCost(item) && p.parts >= gearParts(item));
  } else if (action === 'promote') {
    if (item.quality >= quality.length - 1) return '已达最高品质';
    const { scrap, parts } = promoteCost(item);
    if (p.scrap < scrap) return '合金不足';
    if (p.parts < parts) return '强化零件不足';
    p.scrap -= scrap;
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
    const open = Array.from({ length: socketLimit(item) }).findIndex((_, index) => !current[index]);
    const index = socketIndex ?? open;
    if (!Number.isInteger(index) || index < 0 || index >= socketLimit(item)) return '请选择可用的宝石孔位';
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
