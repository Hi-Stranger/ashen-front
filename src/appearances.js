import { progression } from './config.js';

export const outfitList = [
  ...progression.skins,
  ['dusk', '暮紫斥候', '#c080db', null],
  ['pitch', '炉芯焊卫', '#f0a65c', null],
  ['crawler', '铸轨重卫', '#b9b585', null],
  ['vortex', '涡流潜装', '#68cdbd', null],
  ['hail', '冰幕勘察员', '#b1e1fa', null],
  ['beam', '日棱技师', '#f5cd71', null],
  ['lance', '远星标定员', '#e3afcf', null],
  ['drone', '蜂巢技师', '#f8ae63', null],
  ['drop', '云港领航员', '#b7d29b', null],
  ['shear', '风廊巡行者', '#9bd8d2', null],
  ['arc', '弧场导体', '#a1a9ff', null],
];
export const outfitById = new Map(outfitList.map((entry) => [entry[0], entry]));
export const OUTFIT_REWARD_QUALITY = 4;
export const coreLooks = [['standard', '冷光核心', 0], ['ember', '余火核心', 5],
  ['astral', '星铸核心', null], ['crimson', '绛曜核心', null]];

export const chestLooks = {
  astral: { name: '星铸核心', type: 'core', quality: 4, art: 'reactor-astral.webp' },
  crimson: { name: '绛曜核心', type: 'core', quality: 5, art: 'reactor-crimson.webp' },
};

export const ownsLook = (p, id) => Boolean(p.shop.looks[id]);
