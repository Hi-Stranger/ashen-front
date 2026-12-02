import { progression } from './config.js';

export const outfitList = [...progression.skins, ['dusk', '暮紫斥候', '#c080db', null]];
export const coreLooks = [['standard', '冷光核心', 0], ['ember', '余火核心', 5],
  ['astral', '星铸核心', null], ['crimson', '绛曜核心', null]];

export const chestLooks = {
  astral: { name: '星铸核心', type: 'core', quality: 4, art: 'reactor-astral.webp' },
  crimson: { name: '绛曜核心', type: 'core', quality: 5, art: 'reactor-crimson.webp' },
  dusk: { name: '暮紫斥候', type: 'outfit', quality: 4, art: 'inventory/skin-dusk.webp' },
};

export const ownsLook = (p, id) => Boolean(p.shop.looks[id]);
