import {
  Shield, Crosshair, Factory, Waves, RadioTower, Biohazard, Lock, ChevronRight, Gem, Settings, Volume2, VolumeX,
  Map, Backpack, Cpu, BookOpen, MoveUpRight, Play, Clock3, CircleHelp, Target, Flag, Signal, CircleCheck, Zap, Skull,
  ArrowLeft, Pause, HeartPulse, Plus, Swords, Box, Trophy, HardHat, Shirt, StretchHorizontal, ShieldHalf,
  Hand, Footprints, Users, Bot, Flame, Snowflake, FlameKindling, Truck, Tornado, CloudSnow, ScanLine, Radar, Plane,
  Bomb, Wind, BatteryCharging, Wrench, X, TriangleAlert, Package, Star, Coins, Cable, CircleDot, Radio,
  ChartNoAxesColumnIncreasing, List, Award, ChevronUp, Film, Gamepad2, Gift, Megaphone, MessageCircle, Ticket,
} from 'lucide';
import { campaign, enemies, enemyById, progression, stages, elements, skillById, WEAPON_SLOTS } from './config.js';
import { gemColors } from './gems.js';
import { outfitList } from './appearances.js';
import { BATTLE_STAR_HP_PERCENT, rank, itemName, upgradeCost, activeSkin, outfitStars } from './profile.js';
import { staminaState, STAMINA_BATTLE_COST, STAMINA_CAP } from './stamina.js';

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
  star: Star, coins: Coins, cable: Cable, dot: CircleDot, radio: Radio, chart: ChartNoAxesColumnIncreasing, list: List,
  award: Award, up: ChevronUp, film: Film, gamepad: Gamepad2, gift: Gift, megaphone: Megaphone, chat: MessageCircle, ticket: Ticket,
};
export const icon = (name) => iconByName[name] ?? Crosshair;
const n = (value) => value.toLocaleString('zh-CN');
const stageCode = (value) => String(value).padStart(2, '0');
const artRoot = new URL('art/', new URL(import.meta.env.BASE_URL, document.baseURI));
export const asset = (name) => new URL(name, artRoot).href;
const briefing = (code) => asset(code === '01' ? 'checkpoint.webp' : `briefing-${Number(code)}.webp`);
export const commandBackdrop = (page) => briefing({ campaign: '01', equipment: '02', workbench: '02', rifle: '02', store: '03', core: '04', research: '04', archive: '05' }[page]);
const inventorySource = (name) => asset(`inventory/${name}.webp`);
export const inventoryArt = (name) => `<img class="inventory-art" src="${inventorySource(name)}" alt="" width="128" height="128" draggable="false">`;
export const skillArt = (id) => `<img class="skill-portrait" src="${asset(`skills/${id}.webp`)}" alt="" width="96" height="62" draggable="false">`;
const itemArt = (item) => inventoryArt(item.gem ? `gem-${item.quality}` : `gear-${item.slot}`);
const rarityStyle = (item) => `--rarity:${item.gem ? gemColors[item.quality] : progression.quality[item.quality][1]}`;
const brand = `<span class="brand-mark"><img src="${asset('emblem.png')}" alt="" width="48" height="48"></span>
  <span class="brand-type"><strong>灰烬防线</strong><small>ASHEN FRONT</small></span>`;
const nav = [
  ['store', 'tabletop-supply', '商城'],
  ['equipment', 'skin-field', '角色'],
  ['campaign', 'facility-firepower', '战斗'],
  ['core', 'facility-core', '核心'],
  ['research', 'tabletop-1', '基地'],
];

export function navigation(page, p) {
  return `<nav class="navigation" aria-label="基地导航">${nav.map(([id, image, label]) => `
    <button data-action="${id}" class="nav-item ${id === page || (id === 'research' && page === 'archive') || (id === 'equipment' && page === 'rifle') ? 'active' : ''}" ${id === page ? 'aria-current="page"' : ''}>
      ${image.startsWith('tabletop-') ? `<img class="inventory-art" src="${asset(image + '.webp')}" alt="">` : inventoryArt(id === 'equipment' ? 'skin-' + activeSkin(p)[0] : image)}<span>${label}</span></button>`).join('')}</nav>`;
}

export function header(p) {
  const { amount, remainingMs } = staminaState(p);
  return `<header class="topbar"><div class="topbar-inner">
    <button class="brand command-identity" data-action="equipment" aria-label="角色资料">
      <span class="command-avatar">${inventoryArt('skin-' + activeSkin(p)[0])}<b>${rank(p)}</b></span>
      <span class="brand-type"><strong>灰烬防线</strong><progress aria-label="指挥等级进度" max="95" value="${p.xp % 95}"></progress></span>
    </button>
    <div class="top-right">
      <div class="resources command-wallet" aria-label="资源">
        <span title="钻石">${icon('gem')}<strong aria-label="钻石 ${n(p.shop.diamonds)}">${n(p.shop.diamonds)}</strong>${icon('plus')}</span>
        <span title="金币">${icon('coins')}<strong aria-label="金币 ${n(p.shop.coins)}">${n(p.shop.coins)}</strong>${icon('plus')}</span>
        <span class="wallet-stamina" data-stamina-status title="${staminaLabel(p)}">${icon('zap')}<strong data-stamina-wallet>${n(amount)}/${STAMINA_CAP}</strong>${icon('plus')}
          <small data-stamina-recovery ${remainingMs > 0 ? '' : 'hidden'}>${clock(Math.ceil(remainingMs / 1000))}</small></span>
      </div>
      <button class="icon-button settings" data-action="settings" aria-label="游戏设置" title="游戏设置">${icon('settings')}</button>
    </div>
  </div></header>`;
}

function lobbyEntrance(glyph, label, action) {
  const content = `<i>${icon(glyph)}</i><span>${label}</span>`;
  return action ? `<button class="lobby-entry" data-action="${action}">${content}</button>`
    : `<span class="lobby-entry">${content}</span>`;
}

function heading(kicker, title, model, side = '') {
  return `<div class="page-heading"><div><div class="eyebrow"><i></i>${kicker}</div><h1>${title}</h1></div>
    <img class="heading-model" src="${asset(`tabletop-${model}.webp`)}" alt="" width="460" height="460" draggable="false">${side}</div>`;
}

export function staminaLabel(p) {
  const { amount, remainingMs } = staminaState(p);
  const remaining = remainingMs > 0 ? ` · 下一点 ${clock(Math.ceil(remainingMs / 1000))}` : '';
  return `体力 ${n(amount)} / ${STAMINA_CAP}${remaining}`;
}

function staminaStatus(p, details = `通关消耗 ${STAMINA_BATTLE_COST} 点`) {
  return `<p class="stamina-status"><strong data-stamina-status>${staminaLabel(p)}</strong><span>${details}</span></p>`;
}

function deployButton(locked) {
  return `<button class="primary launch" data-action="launch" ${locked ? 'disabled' : ''}>${icon(locked ? 'lock' : 'play')}<span>${locked ? '尚未解锁' : '开始战斗'}</span></button>`;
}

export function campaignView(p, stage) {
  const locked = stage.id > p.unlocked;
  const stars = p.cleared[stage.id] ?? 0;
  return `<section class="hangar tabletop" aria-label="主线战役">
    <div class="lobby-shortcuts" role="group" aria-label="大厅入口">
      ${lobbyEntrance('trophy', '排行榜')}${lobbyEntrance('users', '好友邀请')}
      ${lobbyEntrance('gamepad', '小游戏')}${lobbyEntrance('megaphone', '公告')}
    </div>
    <div class="tabletop-heading">
      <div class="tabletop-title"><div class="mission-id">第 ${stageCode(stage.id)} 关 · ${stage.region.name}</div>
        <div class="tabletop-name"><h1>${stage.name}</h1><button class="tabletop-help" data-action="guide" aria-label="新兵手册" title="新兵手册">${icon('help')}</button></div></div>
      <button class="tabletop-tool" data-action="route" aria-label="战役地图" title="战役地图">${icon('list')}</button>
    </div>
    <div class="lobby-difficulty" role="group" aria-label="主线难度">
      <strong aria-current="true">${icon('shield')}普通</strong><span>${icon('skull')}精英</span>
    </div>
    <div class="lobby-scene">
      <div class="lobby-rail lobby-rail-left" role="group" aria-label="活动入口">
        ${lobbyEntrance('box', '密藏之匣')}${lobbyEntrance('film', '影映观礼')}
        ${lobbyEntrance('gift', '观影宝藏', 'ad-treasure')}
        <span class="lobby-rail-marker" aria-hidden="true">${icon('up')}</span>
      </div>
      <div class="tabletop-board" style="--board-art:url('${briefing(stage.region.code)}')">
        <div class="tabletop-grid" aria-hidden="true"></div>
        <img class="tabletop-model" src="${asset(`tabletop-${Number(stage.region.code)}.webp`)}" alt="${stage.region.name}沙盘模型" width="460" height="460" draggable="false">
        <button class="tabletop-arrow previous" data-action="cycle-stage" data-id="-1" aria-label="上一关" ${stage.id === 1 ? 'disabled' : ''}>${icon('chevron')}</button>
        <button class="tabletop-arrow next" data-action="cycle-stage" data-id="1" aria-label="下一关" ${stage.id === stages.length ? 'disabled' : ''}>${icon('chevron')}</button>
      </div>
      <div class="lobby-rail lobby-rail-right" role="group" aria-label="福利与社交入口">
        ${lobbyEntrance('award', '里程碑')}${lobbyEntrance('ticket', '月卡')}${lobbyEntrance('zap', '首充')}
        <span class="lobby-emblem" role="img" aria-label="徽章入口">${icon('shield')}</span>
        <span class="lobby-emblem" role="img" aria-label="聊天入口">${icon('chat')}</span>
      </div>
    </div>
    <ol class="tabletop-milestones" aria-label="本关达成记录">${['成功通关', `${BATTLE_STAR_HP_PERCENT[0]}% 血量通关`, '完美通关'].map((label, index) => {
      const achieved = stars > index;
      const threshold = BATTLE_STAR_HP_PERCENT[index - 1];
      return `<li class="${achieved ? 'achieved' : ''}"><img src="${asset('tabletop-supply.webp')}" alt="" width="112" height="112" draggable="false">
        <span>${label}</span><small>${achieved ? '已达成' : '未达成'}${threshold ? ` · 生命 ≥ ${threshold}%` : ''}</small></li>`;
    }).join('')}</ol>
    <div class="tabletop-deploy">
      ${lobbyEntrance('truck', '巡逻车')}
      <div class="lobby-start">${deployButton(locked)}<span class="lobby-deploy-cost" title="通关消耗 ${STAMINA_BATTLE_COST} 点体力">${icon('zap')}${STAMINA_BATTLE_COST}</span></div>
    </div>
  </section>`;
}

export function deploymentView(stage, p) {
  return `<div class="deployment-screen" role="status">
    <img class="deployment-landscape" src="${briefing(stage.region.code)}" alt="" width="960" height="420">
    <img class="deployment-scout" src="${asset('scout-' + activeSkin(p)[0] + '.webp')}" alt="" width="360" height="520">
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
    <div class="route-brief"><div class="route-brief-content">
      <div class="route-boss-art">${inventoryArt(`enemy-${boss.id}`)}</div><div><h3>${stage.name}</h3><p>${region.description}</p>
      <p>${stage.waves.length} 波 · ${boss.name} · <span class="boss-schedule">${bossWaves.join(' / ')} 波</span></p>
      <div class="route-rewards">${icon('coins')} ${stage.scrap} ${icon('gem')} ${stage.intel}</div></div></div>
      ${staminaStatus(p)}
      ${deployButton(stage.id > p.unlocked)}</div>`, { className: 'route-modal' });
}

const baseBuildings = [
  ['lab', '研究所', 5], ['barrier', '防线', 1], ['training', '历练大厅', 4],
  ['canteen', '食堂', 2], ['ranking', '排行榜', 3], ['tavern', '酒馆', 'supply'],
];

function baseOverview() {
  return `<section class="base-overview" aria-label="基地总览">${baseBuildings.map(([id, name, model]) => {
    const content = `<img src="${asset(`tabletop-${model}.webp`)}" alt="" width="460" height="460" draggable="false"><strong>${name}</strong>`;
    return id === 'lab' ? `<button class="base-building base-${id}" data-action="base-lab">${content}</button>`
      : `<div class="base-building base-${id}">${content}</div>`;
  }).join('')}</section>`;
}

export function researchView(p) {
  const level = rank(p);
  return `${heading('前线工事', '基地设施', 5,
    `<button class="secondary" data-action="archive">${icon('book')} 档案</button>`)}
    <div class="facility-resources" aria-label="基地资源"><span>${icon('gem')} 情报 <b>${n(p.intel)}</b></span>
      <span>${icon('coins')} 合金 <b>${n(p.scrap)}</b></span><span>${icon('cpu')} 核心芯片 <b>${n(p.chips)}</b></span></div>
    ${baseOverview()}
    <div class="facility-grid" aria-label="基地设施升级">${progression.upgrades.map((upgrade) => {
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
    <section class="panel skins"><div class="panel-title"><h2>角色时装</h2><span>${activeSkin(p)[1]}</span></div><div class="skin-grid">${outfitList.map(([id, label, color, required]) => {
      const available = outfitStars(p, id) > 0;
      const hint = p.skin === id ? '使用中' : available ? '可使用' : required == null ? '璀璨宝箱掉落' : '指挥等级 ' + required;
      return `<button class="equip-slot ${p.skin === id ? 'current' : ''}" style="--rarity:${color}" data-action="skin" data-id="${id}" ${available ? '' : 'disabled'}>
        <span class="skin-art">${inventoryArt(`skin-${id}`)}${available ? '' : icon('lock')}</span><strong>${label}</strong><small>${hint}</small></button>`;
    }).join('')}</div></section>`;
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
  const titleId = options.titleId ?? 'modal-title';
  return `<dialog class="modal ${options.className ?? ''}" aria-labelledby="${titleId}">
    <div class="modal-content"><div class="modal-header"><h2 id="${titleId}">${title}</h2>
      ${options.fixed ? '' : `<button class="icon-button" data-action="close" aria-label="关闭">${icon('x')}</button>`}</div>
    ${body}</div></dialog>`;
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
        <div class="battle-clock"><button class="icon-button" data-action="pause" aria-label="暂停" title="暂停 (Esc)">${icon('pause')}</button><span id="timer">00:00</span></div>
        <div class="battle-status">
          <div class="battle-heading"><strong>${stage.id}. ${stage.name}</strong>
            <div><span id="wave">波次 1 / ${stage.waves.length}</span><progress aria-label="当前波刷怪进度" title="当前波刷怪进度" id="wave-bar" value="0" max="1"></progress></div>
          </div>
          <div class="battle-xp"><strong id="lv-value">Lv. 1</strong><progress id="xp-bar" aria-label="战斗经验" value="0" max="1"></progress><span id="xp-value"></span></div>
        </div>
      </div>
      <div class="battle-tools" role="group" aria-label="战斗工具">
        <span class="battle-fps" id="battle-fps">FPS</span>
        <button class="icon-button" data-action="speed" id="speed-button" aria-label="切换战斗速度" title="切换战斗速度">${p.speed}×</button>
        <button class="icon-button" data-action="damage-panel" id="damage-button" aria-label="伤害统计" title="伤害统计" aria-controls="damage-panel" aria-expanded="false">${icon('chart')}</button>
        <button class="icon-button" data-action="overview" data-id="enemies" aria-label="丧尸情报" title="丧尸情报">${icon('book')}</button>
      </div>
      <div class="battle-loadout" id="run-skills" role="group" aria-label="本局技能"></div>
      <span class="battle-chat" role="img" aria-label="聊天入口">${icon('chat')}</span>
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
    return `<button class="skill-slot ${id === 'rifle' ? 'rifle-slot' : ''}" data-action="skill-detail" data-id="${id}"
      style="--rarity:${elements[element].color}" title="${label}" aria-label="${label}">
      ${skillArt(id)}<b>${name}</b><small class="skill-level">Lv.${weapon.level}</small>
      ${id === 'rifle' ? `<span class="battle-ammo" role="img" aria-label="弹量指示"><em></em><em></em><em></em></span>` : ''}
      <span class="skill-standby" title="待目标" aria-hidden="true"></span><i aria-hidden="true"></i></button>`;
  }).join('');
}

export function damageView(run, filter) {
  const ids = new Set([...Object.keys(run.loadout), ...Object.keys(run.damageBySkill)]);
  const rows = [...ids].map((id) => {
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
    const spec = run.weaponSpec(id);
    const cooldown = Math.round(run.cooldownFor(spec, weapon) * 100) / 100;
    const depth = Math.min(100, Math.round(spec.triggerDepth * 1000) / 10);
    const range = spec.triggerDepth >= 1 ? '从画面上沿开始'
      : spec.triggerDepth === 1 / 3 ? '画面下方 1/3' : `画面下方 ${depth}%`;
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
  const typeLabel = { learn: '新技能', level: '等级强化', evolve: '技能进阶', focused: '互斥词条', wide: '互斥词条', overcharge: '技能改装', 'rifle-perk': '枪械词条', repair: '防线支援', power: '全局强化', cooldown: '全局强化' };
  return modal('选择战术强化', `<p class="modal-note">已升至 Lv. ${run.level}。选择一项强化并继续防守。</p>
    <div class="choice-list">${run.offer.map(({ type, spec, name, text, icon: image }, i) => `
      <button class="choice" data-action="choose" data-id="${i}" style="--rarity:${spec ? elements[spec.element].color : '#edbb73'}">
      <span class="little-icon">${image ? icon(image) : skillArt(spec.id)}</span><span><small>${typeLabel[type]}${spec?.groundOnly ? ' · 仅对地' : ''}</small><strong>${name}</strong><span>${text}</span></span><kbd>${i + 1}</kbd></button>`).join('')}</div>`, { fixed: true, className: 'battle-modal' });
}

export function resultView(run, reward, p) {
  const won = run.state === 'won';
  const { stars } = reward;
  return modal(won ? '防线守住了' : '防线失守', `<div class="result-emblem">${icon(won ? 'flag' : 'warning')}</div>
      <div class="result-stars" aria-label="${stars} 星">${won ? Array.from({length: 3}, (_, i) => `<span class="${i < stars ? 'lit' : ''}">${icon('star')}</span>`).join('') : ''}</div>
      <p class="result-note">${run.stage.name} · ${clock(run.time)} · 击败 ${run.kills} 名敌人</p>
      <div class="result-rewards"><span>${icon('coins')} +${reward.scrap} 合金</span><span>${icon('gem')} +${reward.intel} 情报</span><span>${icon('zap')} +${reward.xp} 经验</span></div>
      ${won ? `<div class="result-rewards"><span>${icon('wrench')} +${reward.parts} 强化零件</span><span>${icon('cpu')} +${reward.chips} 核心芯片</span>${reward.diamonds ? `<span>${icon('gem')} +${reward.diamonds} 钻石</span>` : ''}</div>` : ''}
      ${won ? `<div class="result-rewards"><span>${icon('book')} +${reward.blueprints} 枪械图纸</span><span>${icon('coins')} +${reward.coins} 金币</span>
        ${reward.recruit ? `<span>${icon('ticket')} +${reward.recruit} 招募令</span>` : ''}</div>` : ''}
      ${reward.loot.length ? `<div class="result-loot">${reward.loot.map((item) => `<div style="${rarityStyle(item)}"><span class="item-art">${itemArt(item)}</span><strong>${itemName(item)}</strong></div>`).join('')}</div>` : ''}
      ${staminaStatus(p, won ? `本次消耗 ${reward.staminaSpent} 点` : '本次未消耗')}
      <div class="modal-actions"><button class="secondary" data-action="return">返回指挥部</button>
      <button class="primary" data-action="${won && run.stage.id < stages.length ? 'next' : 'retry'}">${icon('play')} ${won && run.stage.id < stages.length ? '下一关' : '再试一次'}</button></div>`, { fixed: true, className: `battle-modal result-modal ${won ? 'victory' : 'defeat'}` });
}
