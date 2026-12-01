import { stages, progression, clamp } from './config.js';

const KEY = 'ashen-front-profile-v1';
const { slots, quality, affixes, upgrades, skins } = progression;
const initial = () => ({
  scrap: 250, intel: 0, xp: 0, unlocked: 1, cleared: {}, upgrades: {}, equipped: {},
  gear: [], gems: [], seen: [], claimed: [], skin: 'field', speed: 1, muted: false,
  wins: 0, kills: 0, attempts: 0,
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
export const itemName = (item) => item.gem
  ? quality[item.quality][0] + '晶体'
  : quality[item.quality][0] + slots.find(([id]) => id === item.slot)[1];

export function stats(p) {
  const result = { power: (rank(p) - 1) * .018, health: 0, crit: .08, critDamage: .6, cooldown: 0, area: 0, control: 0 };
  for (const [id,,,,,,, stat, amount] of upgrades) {
    result[stat] += (p.upgrades[id] ?? 0) * amount;
  }
  const skillBonus = {};
  for (const gearId of Object.values(p.equipped)) {
    const item = p.gear.find(({ id }) => id === gearId);
    if (!item) continue;
    for (const a of item.affixes) result[a.stat] = (result[a.stat] ?? 0) + a.value * (1 + item.level * .20);
    const gem = p.gems.find(({ id }) => id === item.socket);
    if (gem) for (const a of gem.affixes) {
      if (a.skill) skillBonus[a.skill] = (skillBonus[a.skill] ?? 0) + a.value;
      else result[a.stat] = (result[a.stat] ?? 0) + a.value;
    }
  }
  result.crit = clamp(result.crit, 0, .8);
  result.cooldown = clamp(result.cooldown, 0, .56);
  result.skillBonus = skillBonus;
  return result;
}

function rollItem(random, gem, rarity, slot) {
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
    affixes: rolled, socket: null,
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
  return { scrap, intel, xp, loot, first };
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

export function equipmentAction(p, action, id, gemId) {
  const isGem = action === 'fuse-gem';
  const inventory = isGem ? p.gems : p.gear;
  const item = inventory.find((entry) => entry.id === id);
  if (!item) return '物品已不存在';
  if (action === 'equip') {
    if (p.equipped[item.slot] === id) delete p.equipped[item.slot];
    else p.equipped[item.slot] = id;
  } else if (action === 'enhance') {
    if (item.level >= 10) return '已达最高强化等级';
    const cost = gearCost(item);
    if (p.scrap < cost) return '合金不足';
    p.scrap -= cost;
    item.level += 1;
  } else if (action === 'salvage') {
    if (p.equipped[item.slot] === id) delete p.equipped[item.slot];
    p.gear = inventory.filter((entry) => entry.id !== id);
    p.scrap += 14 + item.quality * 18 + item.level * 7;
  } else if (action === 'socket') {
    const gem = p.gems.find((entry) => entry.id === gemId);
    if (!gem || (gem.slot && gem.slot !== item.slot) || p.gear.some((entry) => entry.socket === gemId)) return '没有可用的兼容晶体';
    item.socket = gem.id;
  } else if (action === 'unsocket') {
    item.socket = null;
  } else if (action === 'fuse-gear' || isGem) {
    if (p.gear.some((entry) => entry.socket === id)) return '请先拆卸已镶嵌的晶体';
    if (item.quality >= 4) return '已达最高品质';
    const compatible = [item, ...inventory.filter((entry) =>
      entry.id !== id && entry.quality === item.quality && entry.slot === item.slot && !entry.socket
      && !p.gear.some((gear) => gear.socket === entry.id) && !Object.values(p.equipped).includes(entry.id))];
    if (compatible.length < 3) return '需要三件同品质、同部位的闲置材料';
    const consumed = new Set(compatible.slice(0, 3).map((entry) => entry.id));
    if (p.equipped[item.slot] === id) delete p.equipped[item.slot];
    const next = inventory.filter((entry) => !consumed.has(entry.id));
    next.push(rollItem(Math.random, isGem, item.quality + 1, item.slot ?? undefined));
    p[isGem ? 'gems' : 'gear'] = next;
  }
}
