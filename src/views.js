import {
  Shield, Crosshair, Factory, Waves, RadioTower, Biohazard, Lock, ChevronRight, Gem, Settings, Volume2, VolumeX,
  Map, Backpack, Cpu, BookOpen, MoveUpRight, Play, Clock3, CircleHelp, Target, Flag, Signal, CircleCheck, Zap, Skull,
  ArrowLeft, Pause, HeartPulse, Plus, Swords, Box, Trophy, HardHat, Shirt, StretchHorizontal, ShieldHalf,
  Hand, Footprints, Users, Bot, Flame, Snowflake, FlameKindling, Truck, Tornado, CloudSnow, ScanLine, Radar, Plane,
  Bomb, Wind, BatteryCharging, Wrench, X, TriangleAlert, Package, Star, Coins, Cable, CircleDot, Radio,
  ChartNoAxesColumnIncreasing,
} from 'lucide';
import { campaign, enemies, enemyById, progression, stages, elements, skillById, skillCooldown, WEAPON_SLOTS } from './config.js';
import { rank, itemName, gearCost, upgradeCost, activeSkin } from './profile.js';

const iconByName = {
  shield: Shield, crosshair: Crosshair, factory: Factory, waves: Waves, 'radio-tower': RadioTower, biohazard: Biohazard,
  lock: Lock, chevron: ChevronRight, gem: Gem, settings: Settings, sound: Volume2, mute: VolumeX, map: Map,
  backpack: Backpack, cpu: Cpu, book: BookOpen, external: MoveUpRight, play: Play, clock: Clock3, help: CircleHelp,
  target: Target, flag: Flag, signal: Signal, check: CircleCheck, zap: Zap, skull: Skull, back: ArrowLeft,
  pause: Pause, 'heart-pulse': HeartPulse, plus: Plus, swords: Swords, box: Box, trophy: Trophy, 'hard-hat': HardHat,
  shirt: Shirt, 'stretch-horizontal': StretchHorizontal, 'shield-half': ShieldHalf, hand: Hand, footprints: Footprints,
  users: Users, bot: Bot, flame: Flame, snowflake: Snowflake, 'flame-kindling': FlameKindling, truck: Truck,
  tornado: Tornado, 'cloud-snow': CloudSnow, 'scan-line': ScanLine, radar: Radar, plane: Plane, bomb: Bomb,
  wind: Wind, 'battery-charging': BatteryCharging, wrench: Wrench, x: X, warning: TriangleAlert, package: Package,
  star: Star, coins: Coins, cable: Cable, dot: CircleDot, radio: Radio, chart: ChartNoAxesColumnIncreasing,
};
export const icon = (name) => iconByName[name] ?? Crosshair;
const n = (value) => value.toLocaleString('zh-CN');
const stageCode = (value) => String(value).padStart(2, '0');
const artRoot = new URL('art/', new URL(import.meta.env.BASE_URL, document.baseURI));
const asset = (name) => new URL(name, artRoot).href;
const briefing = (code) => asset(code === '01' ? 'checkpoint.webp' : `briefing-${Number(code)}.webp`);
export const commandBackdrop = (page) => page === 'campaign' ? asset('hangar.webp') : briefing({ equipment: '02', research: '04', archive: '05' }[page]);
const inventorySource = (name) => asset(`inventory/${name}.webp`);
export const inventoryArt = (name) => `<img class="inventory-art" src="${inventorySource(name)}" alt="" width="128" height="128" draggable="false">`;
export const skillArt = (id) => `<img class="skill-portrait" src="${asset(`skills/${id}.webp`)}" alt="" width="96" height="62" draggable="false">`;
const itemArt = (item) => inventoryArt(item.gem ? `gem-${item.quality}` : `gear-${item.slot}`);
const rarityStyle = (item) => `--rarity:${progression.quality[item.quality][1]}`;
const itemLabel = (item) => itemName(item) + (item.level ? ` +${item.level}` : '');
const brand = `<span class="brand-mark"><img src="${asset('emblem.png')}" alt="" width="48" height="48"></span>
  <span class="brand-type"><strong>灰烬防线</strong><small>ASHEN FRONT</small></span>`;
const nav = [
  ['campaign', 'facility-firepower', '战役'],
  ['equipment', 'facility-arsenal', '装备'],
  ['research', 'facility-mech', '基地'],
  ['archive', 'facility-core', '档案'],
];

export function header(page, p) {
  return `<header class="topbar"><div class="topbar-inner">
    <button class="brand" data-action="campaign" aria-label="灰烬防线首页">
      ${brand}
      ${page === 'campaign' ? `<span class="command-rank" aria-label="指挥等级 ${rank(p)}">Lv.${rank(p)}</span>` : ''}
    </button>
    <nav class="navigation" aria-label="基地导航">${nav.map(([id, image, label]) => `
      <button data-action="${id}" class="nav-item ${id === page ? 'active' : ''}" ${id === page ? 'aria-current="page"' : ''}>${inventoryArt(image)}<span>${label}</span></button>`).join('')}</nav>
    <div class="top-right">
      <div class="resources"><span title="合金" aria-label="合金">${icon('coins')}<strong>${n(p.scrap)}</strong></span><span title="情报" aria-label="情报">${icon('gem')}<strong>${n(p.intel)}</strong></span></div>
      <button class="icon-button settings" data-action="settings" aria-label="游戏设置" title="游戏设置">${icon('settings')}</button>
    </div>
  </div></header>`;
}

function heading(kicker, title, model, side = '') {
  return `<div class="page-heading"><div><div class="eyebrow"><i></i>${kicker}</div><h1>${title}</h1></div>
    <img class="heading-model" src="${asset(`tabletop-${model}.webp`)}" alt="" width="460" height="460" draggable="false">${side}</div>`;
}

function deployButton(locked) {
  return `<button class="primary launch" data-action="launch" ${locked ? 'disabled' : ''}>${icon(locked ? 'lock' : 'play')}<span>${locked ? '尚未解锁' : '开始战斗'}</span></button>`;
}

export function campaignView(p, stage) {
  const locked = stage.id > p.unlocked;
  const stars = p.cleared[stage.id] ?? 0;
  return `<section class="hangar tabletop" aria-label="主线战役">
    <div class="tabletop-heading">
      <button class="tabletop-tool" data-action="route">${icon('map')}<span>战役地图</span></button>
      <div class="tabletop-title"><div class="mission-id">第 ${stageCode(stage.id)} 关 · ${stage.region.name}</div><h1>${stage.name}</h1></div>
      <button class="tabletop-tool" data-action="guide">${icon('book')}<span>新兵手册</span></button>
    </div>
    <div class="tabletop-board" style="--board-art:url('${briefing(stage.region.code)}')">
      <div class="tabletop-grid" aria-hidden="true"></div>
      <img class="tabletop-model" src="${asset(`tabletop-${Number(stage.region.code)}.webp`)}" alt="${stage.region.name}沙盘模型" width="460" height="460" draggable="false">
      <button class="tabletop-arrow previous" data-action="cycle-stage" data-id="-1" aria-label="上一关" ${stage.id === 1 ? 'disabled' : ''}>${icon('chevron')}</button>
      <button class="tabletop-arrow next" data-action="cycle-stage" data-id="1" aria-label="下一关" ${stage.id === stages.length ? 'disabled' : ''}>${icon('chevron')}</button>
    </div>
    <ol class="tabletop-milestones" aria-label="本关达成记录">${['成功通关', '至少 50% 生命', '至少 85% 生命'].map((label, index) => {
      const achieved = stars > index;
      return `<li class="${achieved ? 'achieved' : ''}"><img src="${asset('tabletop-supply.webp')}" alt="" width="112" height="112" draggable="false">
        <span>${label}</span><small>${achieved ? '已达成' : '未达成'}</small></li>`;
    }).join('')}</ol>
    <div class="tabletop-deploy">
      ${deployButton(locked)}
    </div>
  </section>`;
}

export function deploymentView(stage) {
  return `<div class="deployment-screen" role="status">
    <img src="${asset('deployment.webp')}" alt="" width="760" height="1350">
    <div class="deployment-brand">${brand}</div>
    <div class="deployment-status"><strong>正在部署防线</strong><span>${stage.name}</span>
      <progress aria-label="战场资源加载中"></progress></div>
  </div>`;
}

export function routeView(p, stage) {
  const { region } = stage;
  const cleared = Object.keys(p.cleared).length;
  const boss = enemyById[stage.waves.at(-1).boss];
  const bossWaves = stage.waves.flatMap((wave, index) => wave.boss ? [index + 1] : []);
  return modal('战役地图', `<div class="route-progress"><span>战役进度</span><strong>${cleared} / ${stages.length}</strong>
      <progress aria-label="战役进度" value="${cleared}" max="${stages.length}"></progress></div>
    <div class="route-regions" role="group" aria-label="区域">${campaign.map((entry) => {
      const locked = entry.stages[0].id > p.unlocked;
      return `<button class="route-region" data-action="region" data-id="${entry.code}"
        aria-label="${entry.name} ${entry.english}" aria-pressed="${entry.code === region.code}" style="--cover:url('${briefing(entry.code)}')">
        ${icon(locked ? 'lock' : entry.icon)}<strong>${entry.name}</strong></button>`;
    }).join('')}</div>
    <div class="route-stages" role="group" aria-label="关卡" style="--route-art:url('${briefing(region.code)}')">${region.stages.map((entry) => {
      const unavailable = entry.id > p.unlocked;
      return `<button class="route-stage" data-action="stage" data-id="${entry.id}" aria-pressed="${entry.id === stage.id}"
        aria-label="第 ${entry.id} 关 ${entry.name}${unavailable ? '（未解锁）' : ''}">
        <span class="route-medal">${icon(unavailable ? 'lock' : p.cleared[entry.id] ? 'check' : 'target')}<b>${stageCode(entry.id)}</b></span><span class="route-name">${entry.name}</span></button>`;
    }).join('')}</div>
    <div class="route-brief"><div><h3>${stage.name}</h3><p>${region.description}</p>
      <p>${stage.waves.length} 波 · ${boss.name} · <span class="boss-schedule">${bossWaves.join(' / ')} 波</span></p>
      <div class="route-rewards">${icon('coins')} ${stage.scrap} ${icon('gem')} ${stage.intel}</div></div>
      ${deployButton(stage.id > p.unlocked)}</div>`, { className: 'route-modal' });
}

function affixList(item) {
  return item.affixes.map((affix) => {
    const stat = progression.affixes.find(([key]) => key === affix.stat);
    const skill = { rifle: '哨戒步枪', ember: '余烬榴弹', rime: '零度弹', needle: '磁轨长钉', shear: '风切轮' };
    const percent = Number((affix.value * (1 + item.level * .20) * 100).toFixed(1));
    return `<span>${affix.skill ? skill[affix.skill] + '伤害' : stat[1]} <b>+${percent}%</b></span>`;
  }).join('');
}

export function equipmentView(p) {
  const { slots } = progression;
  const equipped = new Set(Object.values(p.equipped));
  const socketed = new Set(p.gear.map(({ socket }) => socket));
  const card = (item) => {
    const status = item.gem ? socketed.has(item.id) && '已镶嵌' : equipped.has(item.id) && '已装备';
    return `<button class="loot-card" data-action="${item.gem ? 'gem' : 'item'}" data-id="${item.id}" style="${rarityStyle(item)}">
      <span class="item-art">${itemArt(item)}</span><span class="loot-copy"><strong>${itemLabel(item)}</strong><small>${affixList(item)}</small>
      ${status ? `<span class="loot-status">${icon('check')} ${status}</span>` : ''}</span>${icon('chevron')}</button>`;
  };
  return `${heading('战备仓库', '装备与晶体', 2)}
    <div class="work-grid"><section class="panel equipment-rack"><div class="panel-title"><h2>${icon('shield')} 已装备</h2><span>${equipped.size} / ${slots.length}</span></div>
    <div class="equipment-slots">${slots.map(([id, label]) => {
      const item = p.gear.find((item) => p.equipped[id] === item.id);
      return `<button class="equip-slot" ${item ? `data-action="item" data-id="${item.id}" style="${rarityStyle(item)}"` : 'disabled'}>
        <span class="slot-art">${inventoryArt(`gear-${id}`)}</span><strong>${label}</strong><small>${item ? itemLabel(item) : '空置'}</small></button>`;
    }).join('')}</div></section>
    <section class="panel gear-inventory"><div class="panel-title"><h2>${icon('backpack')} 装备库存</h2><span>${p.gear.length} 件</span></div>
    <div class="loot-list">${p.gear.length ? p.gear.map(card).join('') :
      `<div class="empty">${icon('box')}<strong>装备库存为空</strong><p>通关战役以回收装备。</p><button class="secondary" data-action="campaign">前往战役</button></div>`}</div></section>
    <section class="panel gem-inventory"><div class="panel-title"><h2>${icon('gem')} 晶体库存</h2><span>${p.gems.length} 枚</span></div>
    <div class="gems-list">${p.gems.length ? p.gems.map(card).join('') : `<p class="empty-line">${inventoryArt('gem-0')} 通关后可回收晶体。</p>`}</div></section></div>`;
}

export function researchView(p) {
  const level = rank(p);
  return `${heading('前线工事', '基地设施', 5,
    `<div class="campaign-progress"><div><span>指挥等级</span><strong>Lv. ${level}</strong></div><progress aria-label="指挥等级进度" value="${p.xp % 95}" max="95"></progress></div>`)}
    <div class="facility-grid">${progression.upgrades.map((upgrade) => {
      const [id, name,, description,, max, required] = upgrade;
      const current = p.upgrades[id] ?? 0;
      const intel = current === 0 ? upgrade[9] ?? 0 : 0;
      const price = icon('coins') + ' ' + upgradeCost(upgrade, current) + (intel ? ' ' + icon('gem') + ' ' + intel : '') + ' · 升级';
      return `<section class="panel facility"><div class="facility-top"><div><span class="tag">Lv. ${current} / ${max}</span>
        <h2>${name}</h2><p>${description}</p></div>${inventoryArt(`facility-${id}`)}</div>
        <progress aria-label="${name}等级" value="${current}" max="${max}"></progress>
        <button class="secondary" data-action="upgrade" data-id="${id}" ${level < required || current >= max ? 'disabled' : ''}>
        ${level < required ? icon('lock') + ` 指挥等级 ${required}` : current >= max ? '已满级' : price}</button></section>`;
    }).join('')}</div>
    <section class="panel skins"><div class="panel-title"><h2>哨兵涂装</h2><span>${activeSkin(p)[1]}</span></div><div class="skin-grid">${progression.skins.map(([id, label, color, required]) => `
      <button class="equip-slot ${p.skin === id ? 'current' : ''}" style="--rarity:${color}" data-action="skin" data-id="${id}" ${level < required ? 'disabled' : ''}>
      <span class="skin-art">${inventoryArt(`skin-${id}`)}${level < required ? icon('lock') : ''}</span><strong>${label}</strong><small>${p.skin === id ? '使用中' : '指挥等级 ' + required}</small></button>`).join('')}</div></section>`;
}

export function archiveView(p, tab) {
  const cleared = Object.keys(p.cleared).length;
  return `${heading('行动记录', '前线档案', 4)}
    <div class="tabs"><button aria-pressed="${tab === 'achievements'}" data-action="archive-tab" data-id="achievements">${icon('trophy')} 行动成就</button>
    <button aria-pressed="${tab === 'enemies'}" data-action="archive-tab" data-id="enemies">${icon('biohazard')} 丧尸图鉴 <small>${p.seen.length}/${enemies.length}</small></button></div>
    <section class="panel archive-panel">${tab === 'achievements' ? progression.achievements.map(([id, name, copy, stat, total, reward]) => {
      const value = stat === 'cleared' ? cleared : p[stat];
      const claimed = p.claimed.includes(id);
      return `<div class="archive-row"><span class="little-icon">${icon(claimed ? 'check' : 'trophy')}</span><div><strong>${name}</strong><small>${copy} · ${Math.min(value, total)} / ${total}</small>
        <progress aria-label="${name}进度" value="${Math.min(value, total)}" max="${total}"></progress></div>
        <button class="secondary" data-action="claim" data-id="${id}" ${claimed || value < total ? 'disabled' : ''}>${claimed ? '已领取' : icon('coins') + ' ' + reward + (value >= total ? ' · 领取' : '')}</button></div>`;
    }).join('') : `<div class="bestiary">${enemies.map((enemy) => {
      const seen = p.seen.includes(enemy.id);
      return `<div class="enemy-entry" style="--rarity:${seen ? enemy.color : '#929b94'}"><span class="item-art">${seen ? inventoryArt(`enemy-${enemy.id}`) : icon('lock')}</span>
        <div><strong>${seen ? enemy.name : '未侦测'}</strong><small>${seen ? `${enemyLayer(enemy)} · ${enemyPace(enemy)} · ${enemy.trait} · ` : ''}${enemyRanks[enemy.rank]}</small></div></div>`;
    }).join('')}</div>`}</section>`;
}

export function modal(title, body, options = {}) {
  return `<dialog class="modal ${options.className ?? ''}" aria-labelledby="modal-title">
    <div class="modal-content"><div class="modal-header"><h2 id="modal-title">${title}</h2>
      ${options.fixed ? '' : `<button class="icon-button" data-action="close" aria-label="关闭">${icon('x')}</button>`}</div>
    ${body}</div></dialog>`;
}

function socketControl(p, item) {
  const socket = p.gems.find(({ id }) => id === item.socket);
  if (socket) {
    return `<span style="${rarityStyle(socket)}"><span class="item-art">${itemArt(socket)}</span>${itemName(socket)}</span>
      <button class="secondary" data-action="unsocket" data-id="${item.id}">拆卸</button>`;
  }
  const installed = new Set(p.gear.map(({ socket }) => socket));
  const available = p.gems.filter((gem) => (!gem.slot || gem.slot === item.slot) && !installed.has(gem.id));
  if (!available.length) return `<span>${icon('gem')} 晶体插槽</span><small>暂无兼容晶体</small>`;
  return `<div class="socket-heading"><strong>${icon('gem')} 晶体插槽</strong>
    <button class="secondary" data-action="socket" data-id="${item.id}">镶嵌</button></div>
    <div class="gem-options" role="group" aria-label="选择晶体">${available.map((gem, index) => `
      <button class="gem-option" data-action="gem-pick" data-id="${gem.id}" style="${rarityStyle(gem)}" aria-pressed="${index === 0}">
        <span class="item-art">${itemArt(gem)}</span><span><strong>${itemName(gem)}</strong><small>${affixList(gem)}</small></span>
        ${icon('check')}
      </button>`).join('')}</div>`;
}

export function itemView(p, item) {
  const slot = progression.slots.find(([key]) => key === item.slot);
  const equipped = p.equipped[item.slot] === item.id;
  return modal(itemLabel(item), `<div class="item-head" style="${rarityStyle(item)}"><span class="item-art">${itemArt(item)}</span>
    <div><strong>${slot ? slot[1] : '通用部位'}${equipped ? ' · 已装备' : ''}</strong><small>${affixList(item)}</small></div></div>
    ${item.gem ? '' : `<div class="socket-row">${socketControl(p, item)}</div>`}
    <div class="modal-actions">
    ${item.gem ? '' : `<button class="primary" data-action="equip" data-id="${item.id}">${equipped ? '卸下' : '装备'}</button>
    <button class="secondary" data-action="enhance" data-id="${item.id}">${icon('coins')} ${gearCost(item)} · 强化</button>
    <button class="secondary" data-action="confirm-salvage" data-id="${item.id}">分解</button>`}
    <button class="secondary" data-action="${item.gem ? 'fuse-gem' : 'fuse-gear'}" data-id="${item.id}">三合一</button></div>`, { className: 'item-modal' });
}

export const clock = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(Math.floor(value % 60)).padStart(2, '0')}`;

export function battlefield(stage, p) {
  return `<div class="combat-layout" style="--cover: url('${briefing(stage.region.code)}')"><aside class="combat-side">
    <div class="combat-brand">${brand}</div>
    <div class="eyebrow"><i></i>第 ${stageCode(stage.id)} 关 · ${stage.region.name}</div>
    <h1>${stage.name}</h1>
    <div class="combat-detail">${icon('target')}<span>任务目标<strong>保卫防线 · 击退尸潮</strong></span></div>
    <div class="combat-detail">${icon('skull')}<span>击败敌人<strong id="side-kills">0</strong></span></div>
    <p class="pause-hint"><kbd>Esc</kbd> 暂停</p>
    </aside>
    <section class="battlefield" aria-label="战斗">
      <div id="arena"></div><div class="arena-edge"></div>
      <div class="battle-top">
        <button class="icon-button" data-action="pause" aria-label="暂停" title="暂停 (Esc)">${icon('pause')}</button>
        <div class="battle-status">
          <div class="battle-heading"><span id="timer">00:00</span><strong>${stage.id}. ${stage.name}</strong>
            <div><span id="wave">波次 1 / ${stage.waves.length}</span><progress aria-label="波次进度" id="wave-bar" value="0" max="1"></progress></div>
          </div>
          <div class="battle-xp"><strong id="lv-value">Lv. 1</strong><progress id="xp-bar" aria-label="战斗经验" value="0" max="1"></progress><span id="xp-value"></span></div>
        </div>
      </div>
      <div class="battle-tools" role="group" aria-label="战斗工具">
        <button class="icon-button" data-action="speed" id="speed-button" aria-label="切换战斗速度" title="切换战斗速度">${p.speed}×</button>
        <button class="icon-button" data-action="damage-panel" id="damage-button" aria-label="伤害统计" title="伤害统计" aria-controls="damage-panel" aria-expanded="false">${icon('chart')}</button>
        <button class="icon-button" data-action="overview" data-id="enemies" aria-label="丧尸情报" title="丧尸情报">${icon('book')}</button>
      </div>
      <div class="battle-loadout" id="run-skills" role="group" aria-label="本局技能"></div>
      <div class="range-preview" id="range-preview" hidden>
        <strong id="range-name" role="status"></strong><button class="secondary" data-action="range-details">技能详情</button>
      </div>
      <section class="damage-panel" id="damage-panel" aria-label="伤害统计" hidden>
        <header><strong>伤害统计</strong><button class="icon-button" data-action="damage-panel" aria-label="关闭伤害统计">${icon('x')}</button></header>
        <div class="damage-filters" role="group" aria-label="统计范围">
          ${[['all','全部'],['boss','首领'],['other','其他']].map(([id, name]) => `<button class="secondary" data-action="damage-filter" data-id="${id}" aria-pressed="${id === 'all'}">${name}</button>`).join('')}
        </div>
        <div id="damage-values"></div>
      </section>
      <div class="battle-notice" id="battle-notice"></div>
      <div class="battle-bottom">
        <div class="boss-hud" id="boss-hud" hidden><span id="boss-name"></span><progress aria-label="首领生命" id="boss-hp" value="1" max="1"></progress></div>
        <div class="hp-meter"><div>${icon('shield')}<strong>防线生命</strong><span id="hp-value"></span></div><progress id="hp-bar" aria-label="防线生命" value="1" max="1"></progress></div>
      </div>
    </section>
    </div>`;
}

export function loadoutView(run) {
  const learned = Object.entries(run.loadout);
  return Array.from({ length: WEAPON_SLOTS }, (_, index) => {
    const entry = learned[index];
    if (!entry) return `<span class="skill-slot empty-slot" role="img" aria-label="技能槽 ${index} · 未学习">${icon('plus')}</span>`;
    const [id, weapon] = entry;
    const { name, element } = skillById[id];
    const label = `${name} Lv.${weapon.level}`;
    return `<button class="skill-slot" data-action="skill-detail" data-id="${id}"
      style="--rarity:${elements[element].color}" title="${label}" aria-label="${label}">
      ${skillArt(id)}<b>${name}</b><small class="skill-level">Lv.${weapon.level}</small>
      <span class="skill-standby" title="待目标" aria-hidden="true"></span><i aria-hidden="true"></i></button>`;
  }).join('');
}

export function damageView(run, filter) {
  const rows = Object.keys(run.loadout).map((id) => {
    const { boss = 0, other = 0 } = run.damageBySkill[id] ?? {};
    return { spec: skillById[id], damage: filter === 'boss' ? boss : filter === 'other' ? other : boss + other };
  }).sort((a, b) => b.damage - a.damage);
  const total = rows.reduce((sum, row) => sum + row.damage, 0);
  return `<p class="damage-total"><span>平均 DPS</span><strong>${n(Math.round(total / (run.time || 1)))}</strong></p>
    ${rows.map(({ spec, damage }) => {
      const share = total ? damage / total * 100 : 0;
      return `<div class="damage-row" style="--rarity:${elements[spec.element].color}">
        ${icon(spec.icon)}<div><div><span>${spec.name}</span><span>${n(Math.round(damage))}</span></div>
        <div class="damage-track"><i style="width:${share}%"></i></div></div></div>`;
    }).join('')}`;
}

const enemyRanks = { normal: '普通', elite: '精英', boss: '首领' };
const enemyLayer = (enemy) => enemy.airborne ? '空中' : '地面';
const enemyPace = ({ speed }) => speed >= 80 ? '迅捷' : speed < 53 ? '缓慢' : '中速';
const skillTargets = (skill) => skill.groundOnly ? '仅对地' : '对地及对空';
const enemyPowers = { ranged: '可从远处攻击防线', freeze: '免疫冻结', heal: '持续恢复生命', charge: '周期性加速冲锋' };

export function overviewView(run, tab, selectedSkill) {
  const roster = new Set([...run.stage.waves.flatMap(({ normal, elite, boss }) => [...normal, elite, boss].filter(Boolean)), ...run.seen]);
  const cards = tab === 'enemies' ? [...roster].map((id) => {
    const enemy = enemyById[id];
    const resist = Object.entries(enemy.resist).map(([element, value]) => {
      const effect = Math.round((value - 1) * 100);
      return `${enemy.armorShare ? '护甲' : ''}${elements[element].name}承伤 ${effect > 0 ? '+' : ''}${effect}%`;
    });
    const notes = [enemy.armorShare && '先击破护甲，再伤及本体',
      enemy.splitInto && `倒下后分裂出${enemy.splitInto.map((id) => enemyById[id].name).join('、')}`,
      enemyPowers[enemy.power], ...resist].filter(Boolean);
    return `<article class="overview-card" style="--rarity:${enemy.color}"><span class="item-art">${inventoryArt(`enemy-${id}`)}</span>
      <div><h3>${enemy.name} <small>${enemyLayer(enemy)} · ${enemyPace(enemy)} · ${enemyRanks[enemy.rank]} · ${enemy.trait}</small></h3>
      <p>${notes.length ? notes.join(' · ') : `基础攻击 ${enemy.damage}`}</p></div></article>`;
  }) : Object.entries(run.loadout).map(([id, weapon]) => {
    const spec = skillById[id];
    const cooldown = Math.round(skillCooldown(spec, weapon, run.stats.cooldown) * 100) / 100;
    const depth = Math.round(spec.triggerDepth * 1000) / 10;
    const range = spec.triggerDepth === 1 / 3 ? '画面下方 1/3' : `画面下方 ${depth}%`;
    const effect = spec.stunTime ? `电击命中停顿 ${spec.stunTime} 秒 · 首领受控时间较短`
      : spec.burnTime ? `点燃 ${spec.burnTime} 秒 · 每 0.5 秒造成灼烧伤害` : '';
    return `<article class="overview-card ${selectedSkill === id ? 'inspected' : ''}" data-skill="${id}" style="--rarity:${elements[spec.element].color}">
      <span class="little-icon skill-detail-art">${skillArt(id)}</span><div><h3>${spec.name} <small>Lv.${weapon.level} · ${skillTargets(spec)} · 冷却 ${cooldown} 秒</small></h3>
      <p>${spec.description}</p>${effect ? `<p>${effect}</p>` : ''}<p class="skill-trigger"><span aria-hidden="true" style="--trigger-depth:${depth}%"></span>触发范围 · ${range}</p></div></article>`;
  });
  return modal('战场情报', `<div class="overview-switch" role="group" aria-label="情报类别">
    <button class="secondary" data-action="overview" data-id="skills" aria-pressed="${tab === 'skills'}">${icon('zap')} 技能详情</button>
    <button class="secondary" data-action="overview" data-id="enemies" aria-pressed="${tab === 'enemies'}">${icon('biohazard')} 丧尸情报</button>
    </div><div class="overview-list" tabindex="0" aria-label="${tab === 'enemies' ? '关卡丧尸' : '已学习技能'}">${cards.join('')}</div>
    <div class="modal-actions"><button class="primary" data-action="resume">${icon('play')} 继续防守</button></div>`,
  { className: 'battle-modal overview-modal', fixed: true });
}

export function choicesView(run) {
  const typeLabel = { learn: '新技能', level: '等级强化', evolve: '技能进阶', focused: '互斥词条', wide: '互斥词条', repair: '防线支援', power: '全局强化', cooldown: '全局强化' };
  return modal('选择战术强化', `<p class="modal-note">已升至 Lv. ${run.level}。选择一项强化并继续防守。</p>
    <div class="choice-list">${run.offer.map(({ type, spec, name, text, icon: image }, i) => `
      <button class="choice" data-action="choose" data-id="${i}" style="--rarity:${spec ? elements[spec.element].color : '#edbb73'}">
      <span class="little-icon">${spec ? skillArt(spec.id) : icon(image)}</span><span><small>${typeLabel[type]}${spec?.groundOnly ? ' · 仅对地' : ''}</small><strong>${name}</strong><span>${text}</span></span><kbd>${i + 1}</kbd></button>`).join('')}</div>`, { fixed: true, className: 'battle-modal' });
}

export function resultView(run, reward, stars) {
  const won = run.state === 'won';
  return modal(won ? '防线守住了' : '防线失守', `<div class="result-emblem">${icon(won ? 'flag' : 'warning')}</div>
      <div class="result-stars" aria-label="${stars} 星">${won ? Array.from({length: 3}, (_, i) => `<span class="${i < stars ? 'lit' : ''}">${icon('star')}</span>`).join('') : ''}</div>
      <p class="result-note">${run.stage.name} · ${clock(run.time)} · 击败 ${run.kills} 名敌人</p>
      <div class="result-rewards"><span>${icon('coins')} +${reward.scrap} 合金</span><span>${icon('gem')} +${reward.intel} 情报</span><span>${icon('zap')} +${reward.xp} 经验</span></div>
      ${reward.loot.length ? `<div class="result-loot">${reward.loot.map((item) => `<div style="${rarityStyle(item)}"><span class="item-art">${itemArt(item)}</span><strong>${itemName(item)}</strong></div>`).join('')}</div>` : ''}
      <div class="modal-actions"><button class="secondary" data-action="return">返回指挥部</button>
      <button class="primary" data-action="${won && run.stage.id < stages.length ? 'next' : 'retry'}">${icon('play')} ${won && run.stage.id < stages.length ? '下一关' : '再试一次'}</button></div>`, { fixed: true, className: `battle-modal result-modal ${won ? 'victory' : 'defeat'}` });
}
