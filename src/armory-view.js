import { progression, skillById } from './config.js';
import { activeSkin, coreCost, coreCrit, coreLevel, coreSkills, gearAffix, gearCap, gearCost, gearParts, itemName, promoteCost,
  promotedAffix, rank, socketIds, socketLimit, stats } from './profile.js';
import { fusionPlan, rerollCost, supplies } from './armory.js';
import { asset, icon, inventoryArt, modal, skillArt } from './views.js';

const { quality, slots, skins } = progression;
const slotById = Object.fromEntries(slots.map(([id, ...slot]) => [id, slot]));
const orderedSlots = ['head', 'arms', 'chest', 'legs', 'feet', 'hands'];
const tabs = [['gems', '宝石'], ['gear', '装备'], ['parts', '材料'], ['chips', '芯片']];
const amount = (value) => value.toLocaleString('zh-CN');
const percent = (value) => (value * 100).toFixed(1).replace(/\.0$/, '') + '%';
const slotName = (slot) => slotById[slot]?.[0] ?? '通用';
const rarity = (item) => '--rarity:' + quality[item.quality][1];
const artwork = (item) => inventoryArt(item.gem ? 'gem-' + item.quality : 'gear-' + item.slot);
const affixName = (a) => a.skill ? skillById[a.skill].name + '伤害' : progression.affixes.find(([id]) => id === a.stat)[1];
const gearTitle = (item) => itemName(item) + ' · ' + item.level + '级';
const disabled = (value) => value ? 'disabled' : '';
const armoryModal = (title, body, classes = '') => modal(title, body, { className: 'armory-modal ' + classes });

function itemTile(item, status, action = item.gem ? 'gem' : 'item') {
  return `<button class="loot-card armory-tile ${status ? 'marked' : ''}" data-action="${action}" data-id="${item.id}"
    aria-label="${itemName(item)} · ${slotName(item.slot)}${status ? ' · ' + status : ''}" style="${rarity(item)}">
    ${artwork(item)}<span class="tile-top">${item.gem ? (item.locked ? icon('lock') : '') : item.quality + 1 + '阶'}</span>
    <span class="tile-foot">${item.gem ? icon(slotById[item.slot]?.[1] ?? 'gem') : ''}<b>${item.gem ? status || '1' : item.level + '级'}</b></span>
  </button>`;
}

function chamberLights() {
  return '<div class="chamber-architecture" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
}

export function characterView(p, tab, filter) {
  const active = p[tab];
  const socketed = new Set(p.gear.flatMap(socketIds));
  const gems = new Map(p.gems.map((gem) => [gem.id, gem]));
  const equipped = new Set(Object.values(p.equipped));
  const items = Array.isArray(active) ? active.filter((item) =>
    (filter.slot === 'all' || (item.slot ?? 'universal') === filter.slot)
    && (!filter.quality.size || filter.quality.has(item.quality))).sort((a, b) => b.quality - a.quality) : [];
  const bag = Array.isArray(active);
  const changed = filter.slot !== 'all' || filter.quality.size;
  const power = stats(p).power;
  return `<section class="character-room armory-chamber" aria-label="角色">${chamberLights()}
    <div class="character-tools">
      <button data-action="outfits">${icon('shirt')}时装</button>
      <button data-action="rifle-info">${icon('crosshair')}枪械</button>
    </div>
    <div class="character-pad" aria-hidden="true"></div>
    <img class="scout-hero" src="${asset('scout-' + activeSkin(p)[0] + '.webp')}" alt="前线侦察兵" width="360" height="520">
    <div class="equipment-slots scout-equipment" aria-label="已装备">${orderedSlots.map((slot) => {
      const item = p.gear.find((entry) => p.equipped[slot] === entry.id);
      const sockets = item ? socketIds(item) : [];
      return `<div class="scout-slot">${item ? itemTile(item, '') : `<button class="armory-tile vacant" data-action="empty-slot" data-id="${slot}"
        aria-label="${slotName(slot)}空置">${inventoryArt('gear-' + slot)}<span class="tile-foot">${slotName(slot)}</span></button>`}
        <div class="slot-sockets" aria-label="${sockets.filter(Boolean).length} 枚宝石已镶嵌">${Array.from({ length: 5 }, (_, index) => {
          const gem = gems.get(sockets[index]);
          return `<i style="--socket:${gem ? quality[gem.quality][1] : item && index < socketLimit(item) ? '#a2917b' : '#443c39'}"></i>`;
        }).join('')}</div></div>`;
    }).join('')}</div>
    <div class="character-footer">
      <button class="armory-chip" data-action="loadouts">${icon('settings')} 方案 ${p.loadout + 1}</button>
      <button class="armory-rating" data-action="character-stats">伤害加成 <b>+${percent(power)}</b> ${icon('help')}</button>
      <button class="armory-gold" data-action="workbench-open" ${disabled(!p.gear.length)}>${icon('wrench')} 锻造</button>
    </div>
  </section>
  <section class="armory-bag" aria-label="我的背包">
    <div class="bag-bar"><h1>${icon('backpack')} 我的背包</h1>${bag ? `
      <button class="armory-chip" data-action="filter-toggle" aria-expanded="${filter.open}">${icon('chevron')} 筛选${changed ? ' · 已选' : ''}</button>
      <button class="armory-gold" data-action="batch-fusion">一键合成</button>` : ''}</div>
    ${bag && filter.open ? filterView(active, filter) : ''}
    <div class="bag-content" tabindex="0" aria-label="${tabs.find(([id]) => id === tab)[1]}列表">
      ${bag && items.length ? `<div class="bag-grid ${tab === 'gems' ? 'gems-list' : 'loot-list'}">${items.map((item) =>
        itemTile(item, item.gem ? socketed.has(item.id) && '已镶嵌' : equipped.has(item.id) && '已装备')).join('')}</div>`
      : bag ? `<div class="bag-empty">${icon(tab === 'gems' ? 'gem' : 'box')}<strong>${active.length ? '没有符合筛选的物品' : '背包暂无' + (tab === 'gems' ? '宝石' : '装备')}</strong>
        <button class="armory-chip" data-action="${active.length ? 'filter-reset' : 'store'}">${active.length ? '清除筛选' : '前往补给商城'}</button></div>`
      : `<div class="bag-material"><span>${icon(tab === 'parts' ? 'wrench' : 'cpu')}</span><div><h2>${tab === 'parts' ? '强化零件' : '核心芯片'} ×${amount(active)}</h2>
        <p>${tab === 'parts' ? '装备强化与升品。通关、分解或兑换可获得。' : '校准核心技能。通关或兑换可获得。'}</p></div>
        <button class="armory-gold" data-action="${tab === 'parts' ? 'workbench-open' : 'core'}" ${disabled(tab === 'parts' && !p.gear.length)}>使用</button></div>`}
    </div>
    <div class="bag-tabs" role="group" aria-label="背包分类">${tabs.map(([id, label]) =>
      `<button data-action="bag-tab" data-id="${id}" aria-pressed="${id === tab}">${label}</button>`).join('')}</div>
  </section>`;
}

function filterView(items, { slot, quality: selected }) {
  const count = (index) => items.filter((item) => (slot === 'all' || (item.slot ?? 'universal') === slot)
    && (index === undefined || item.quality === index)).length;
  return `<div class="bag-filter" aria-label="背包筛选">
    <h3>部位</h3><div class="filter-slots">${[['all', '全部', 'backpack'], ...slots, ['universal', '通用', 'gem']]
      .filter(([id]) => id !== 'universal' || items.some((item) => item.gem))
      .map(([id, label, glyph]) => `<button data-action="filter-slot" data-id="${id}" aria-pressed="${slot === id}">${icon(glyph)}${label}</button>`).join('')}</div>
    <h3>品质</h3><div class="filter-qualities"><button data-action="filter-quality" data-id="all" aria-pressed="${!selected.size}">全部（${count()}）</button>
    ${quality.map(([name], index) => `<button data-action="filter-quality" data-id="${index}" aria-pressed="${selected.has(index)}">${name}（${count(index)}）</button>`).join('')}</div></div>`;
}

export function gemDetailView(p, gem) {
  const installed = p.gear.find((item) => socketIds(item).includes(gem.id));
  const compatible = p.gear.some((item) => !gem.slot || gem.slot === item.slot);
  const related = p.gear.filter((item) => installed ? item === installed : p.equipped[item.slot] === item.id && (!gem.slot || gem.slot === item.slot))
    .flatMap((item) => socketIds(item).map((id) => [item, p.gems.find((entry) => entry.id === id)])).filter(([, entry]) => entry);
  return armoryModal(slotName(gem.slot) + ' · ' + quality[gem.quality][0] + '宝石', `
    <div class="gem-showcase"><div><div class="item-head gem-detail-head" style="${rarity(gem)}">${artwork(gem)}
      <div><b>${slotName(gem.slot)}</b><p>品质 ${quality[gem.quality][0]}</p><p>${installed ? '已镶嵌 · ' + slotName(installed.slot) : '数量 1'}</p></div>
      <button class="gem-lock" data-action="gem-lock" data-id="${gem.id}" aria-pressed="${Boolean(gem.locked)}"
        aria-label="${gem.locked ? '解锁宝石' : '锁定宝石'}">${icon(gem.locked ? 'lock' : 'shield')}</button></div>
      <div class="gem-effects"><h3>宝石效果</h3>${gem.affixes.map((a) => `<p>${affixName(a)} <b>+${percent(a.value)}</b></p>`).join('')}
      ${gem.affixes.some((a) => a.skill) ? '<h3>生效技能</h3>' + gem.affixes.filter((a) => a.skill)
      .map((a) => `<span class="gem-skill">${skillArt(a.skill)}${skillById[a.skill].name}</span>`).join('') : ''}</div>
    </div><div class="gem-related"><h3>已镶嵌宝石</h3>${related.length ? related.map(([item, entry]) =>
      `<div style="${rarity(entry)}">${artwork(entry)}<span><strong>${slotName(item.slot)}</strong><small>${entry.affixes.map((a) => affixName(a) + ' +' + percent(a.value)).join(' · ')}</small></span></div>`).join('')
      : '<p>此部位暂无已镶嵌宝石</p>'}</div></div>
    <div class="armory-actions">
      <button class="armory-chip" data-action="single-fusion" data-id="${gem.id}" ${disabled(!fusionPlan(p, true, gem.id).length)}>三合一</button>
      <button class="armory-gold" data-action="reroll-preview" data-id="${gem.id}" ${disabled(gem.locked)}>洗练</button>
      ${installed ? `<button class="armory-gold" data-action="gem-remove" data-id="${gem.id}" data-target="${installed.id}" data-index="${socketIds(installed).indexOf(gem.id)}">拆卸</button>`
      : `<button class="armory-gold" data-action="gem-targets" data-id="${gem.id}" ${disabled(!compatible)}>镶嵌</button>`}
    </div>`, 'gem-detail');
}

export function gemTargetsView(p, gem) {
  const options = p.gear.filter((item) => !gem.slot || gem.slot === item.slot);
  return armoryModal('选择镶嵌孔位', `<div class="armory-options">${options.map((item) => {
    const sockets = socketIds(item);
    return `<section class="socket-target"><h3>${artwork(item)}${gearTitle(item)}${p.equipped[item.slot] === item.id ? ' · 已装备' : ''}</h3>
      ${Array.from({ length: socketLimit(item) }, (_, index) => {
        const current = p.gems.find((entry) => entry.id === sockets[index]);
        return `<button class="armory-option" data-action="gem-socket" data-id="${gem.id}" data-target="${item.id}" data-index="${index}">
          ${current ? artwork(current) : icon('gem')}<span><strong>孔位 ${index + 1}</strong>
          <small>${current ? '替换' + itemName(current) + '，原宝石退回背包' : '空孔位'}</small></span>${icon('chevron')}</button>`;
      }).join('')}</section>`;
  }).join('')}</div>
    <div class="armory-actions"><button class="armory-chip" data-action="gem" data-id="${gem.id}">返回宝石</button></div>`);
}

export function rerollView(p, gem) {
  const cost = rerollCost(gem);
  return armoryModal('洗练宝石', `<p class="armory-note">随机替换首条词条，消耗 ${cost} 情报。当前持有 ${p.intel} 情报。</p>
    <div class="armory-actions"><button class="armory-chip" data-action="gem" data-id="${gem.id}">返回</button>
    <button class="armory-gold" data-action="gem-reroll" data-id="${gem.id}" ${disabled(p.intel < cost || gem.locked)}>确认洗练</button></div>`);
}

export function fusionView(plan, gem) {
  return armoryModal('一键合成', `<p class="fusion-caption">消耗 ${plan.length * 3} 件物品，合成 ${plan.length} 件高一档品质的${gem ? '宝石' : '装备'}</p>
    <div class="fusion-materials">${plan.flat().map((item) => `<div class="armory-tile" style="${rarity(item)}" title="${itemName(item)} · ${slotName(item.slot)}">${artwork(item)}
    <span class="tile-foot">${icon(slotById[item.slot]?.[1] ?? 'gem')}<b>1</b></span></div>`).join('')}</div>
    <div class="armory-actions"><button class="armory-gold" data-action="confirm-fusion">合成</button></div>`, 'fusion-modal');
}

export function workbenchView(p, item, mode) {
  const promote = mode === 'promote';
  const maxed = promote ? item.quality >= quality.length - 1 : item.level >= gearCap(item);
  const next = maxed ? item : { ...item, level: item.level + Number(!promote), quality: item.quality + Number(promote) };
  const { scrap, parts } = promote ? promoteCost(item) : { scrap: gearCost(item), parts: gearParts(item) };
  const unavailable = maxed || p.scrap < scrap || p.parts < parts;
  const value = (row) => promote ? quality[row.quality][0] : row.level + '级';
  const ordered = orderedSlots.flatMap((slot) => p.gear.filter((entry) => entry.slot === slot)
    .sort((a, b) => Number(b.id === p.equipped[slot]) - Number(a.id === p.equipped[slot])));
  return `<section class="workbench-room armory-chamber" aria-label="装备工坊">${chamberLights()}
    <div class="forge-stage"><div class="forge-item armory-tile" style="${rarity(item)}">${artwork(item)}<span class="tile-top">${item.quality + 1}阶</span></div>
    <h1>${slotName(item.slot)}</h1></div>
    <div class="forge-readout">
      <div class="forge-comparison"><b>${value(item)}</b><i>➜</i><strong>${maxed ? '已达上限' : value(next)}</strong></div>
      <div class="forge-stats"><h2>基础属性</h2>${item.affixes.map((a) => `<div class="forge-comparison">
        <b>${affixName(a)} +${percent(gearAffix(item, a))}</b><i>➜</i>
        <strong>${affixName(a)} +${percent(gearAffix(next, promote && !maxed ? { ...a, value: promotedAffix(item, a.value) } : a))}</strong></div>`).join('')}</div>
    </div>
    <div class="forge-controls">${maxed ? '' : `<div class="forge-costs"><div title="强化零件">${icon('wrench')}<b class="${p.parts < parts ? 'short' : ''}">${p.parts}/${parts}</b></div>
      <div title="合金">${icon('coins')}<b class="${p.scrap < scrap ? 'short' : ''}">${p.scrap}/${scrap}</b></div></div>`}
      <div class="armory-actions"><button class="armory-gold ${promote ? '' : 'armory-lime'}" data-action="${mode}" data-id="${item.id}" ${disabled(unavailable)}>${promote ? '确认升品' : '强化'}</button>
      ${promote ? '' : `<button class="armory-gold" data-action="enhance-all" data-id="${item.id}" ${disabled(unavailable)} title="连续强化当前装备，直至资源不足或满级">一键强化</button>`}</div>
      ${unavailable && !maxed ? '<p>强化零件或合金不足</p>' : ''}
    </div></section>
    <div class="forge-tray" aria-label="选择装备">${ordered.map((entry) => itemTile(entry, entry.id === item.id ? '当前选中' : '', 'workbench-open')).join('')}</div>
    <div class="forge-dock"><button class="armory-chip" data-action="workbench-back" aria-label="返回角色">${icon('back')}</button>
      <button data-action="workbench-mode" data-id="enhance" aria-pressed="${!promote}">${icon('wrench')}强化</button>
      <button data-action="workbench-mode" data-id="promote" aria-pressed="${promote}">${icon('shield')}升品</button></div>`;
}

export function coreView(p) {
  const skin = coreSkins.some(([id]) => id === p.coreSkin) ? p.coreSkin : 'standard';
  return `<section class="core-room armory-chamber" aria-label="核心舱">${chamberLights()}
    <button class="core-skin armory-chip" data-action="core-skins">${icon('shirt')} 幻形</button>
    <div class="core-platform" aria-hidden="true"></div><img class="reactor-hero" src="${asset('reactor-' + skin + '.webp')}" width="400" height="310" alt="反应核心">
  </section><section class="core-console"><h1>核心暴击伤害增幅 <strong>${(coreCrit(p) * 100).toFixed(1)}%</strong>
    <button data-action="core-info" aria-label="查看核心加成说明">${icon('help')}</button></h1>
    <div class="core-skills">${coreSkills.map((id) => `<button data-action="core-skill" data-id="${id}" aria-label="${skillById[id].name} · ${coreLevel(p, id)}级">
      <span>${skillArt(id)}</span><strong>${skillById[id].name}</strong><b>${coreLevel(p, id)}级</b></button>`).join('')}</div></section>`;
}

export function tuneView(p, id) {
  const skill = skillById[id];
  const level = coreLevel(p, id);
  const { scrap, chips } = coreCost(level);
  return armoryModal(skill.name, `<div class="core-detail">${skillArt(id)}<div><h3>核心校准 ${level} / 10 级</h3>
    <p>${skill.description}</p><p>技能伤害 +${level * 4}% · 全局暴击伤害 +${level}%</p></div></div>
    <div class="armory-actions"><button class="armory-gold" data-action="core-tune" data-id="${id}" ${disabled(level >= 10 || p.chips < chips || p.scrap < scrap)}>
    ${level >= 10 ? '已满级' : `升级 · ${scrap} 合金 + ${chips} 芯片`}</button></div>`);
}

export const coreSkins = [['standard', '冷光核心', 0], ['ember', '余火核心', 5]];
export function appearanceView(p, core) {
  return armoryModal(core ? '核心幻形' : '角色时装', `<div class="armory-options">${(core ? coreSkins : skins).map(([id, name, third, fourth]) => {
    const requirement = core ? third : fourth;
    const current = (core ? p.coreSkin : p.skin) === id;
    return `<button class="armory-option" data-action="${core ? 'core-skin' : 'skin'}" data-id="${id}" ${disabled(rank(p) < requirement || current)}>
      ${core ? `<img class="inventory-art" src="${asset('reactor-' + id + '.webp')}" alt="">` : inventoryArt('skin-' + id)}
      <span><strong>${name}</strong><small>${current ? '使用中' : '指挥等级 ' + requirement}</small></span>${icon(current ? 'check' : rank(p) < requirement ? 'lock' : 'chevron')}</button>`;
  }).join('')}</div>`);
}

export function storeView(p) {
  const art = { starter: 'facility-mercenary', parts: 'facility-arsenal', chips: 'facility-core', gem: 'gem-3' };
  return `<section class="supply-case"><img src="${asset('tabletop-supply.webp')}" alt="" width="112" height="112"><h1>补给商城</h1>
    <p>使用战役获取的合金兑换物资。</p></section><div class="supply-grid">${Object.entries(supplies).map(([id, offer]) => {
    const claimed = id === 'starter' && p.supplyClaimed;
    return `<section class="supply-card">${inventoryArt(art[id])}<h2>${offer.name}</h2><p>${offer.copy}</p>
      <button class="armory-gold" data-action="buy-supply" data-id="${id}" ${disabled(claimed || p.scrap < offer.scrap)}>
      ${claimed ? '已领取' : offer.scrap ? icon('coins') + ' ' + offer.scrap + ' · 兑换' : '免费领取'}</button></section>`;
  }).join('')}</div>`;
}

