import { progression, skillById, stages } from './config.js';
import { RIFLE_LEVEL_CAP, rifleActivationError, rifleBonuses, rifleNodeAt, rifleResearchCost } from './rifle-tree.js';
import { Battle } from './battle.js';
import { coreLooks } from './appearances.js';
import { coreLevelCap, coreMilestones, emberCore } from './core-perks.js';
import { gemTraits } from './gem-traits.js';
import { gemAffixKey, gemAffixOptions, gemAffixText, gemColors, gemQuality, hasSkillArea, isRareGem, legendaryQuality } from './gems.js';
import { GEAR_SOCKET_COUNT, activeSkin, canUseLook, coreCrit, coreLevel, coreSkills, firstOpenSocket, gearAffix, gearCap, gearCost, gearParts,
  itemName, promoteCost, promotedAffix, socketIds, stats, workshopPayment } from './profile.js';
import { canLockGem, coreTuningQuote, fusionGemKey, fusionPlan, gemSocketTargets, matchesBagFilter, rerollCost, selectableGemAffixes } from './armory.js';
import { bagMaterials, shopItems, shopQuantity } from './shop.js';
import { asset, icon, inventoryArt, modal, skillArt } from './views.js';

const { quality, slots } = progression;
const slotById = Object.fromEntries(slots.map(([id, ...slot]) => [id, slot]));
const orderedSlots = ['head', 'arms', 'chest', 'legs', 'feet', 'hands'];
const tabs = [['gems', '宝石'], ['gear', '装备'], ['parts', '材料'], ['chips', '芯片']];
const amount = (value) => value.toLocaleString('zh-CN');
const percent = (value) => (value * 100).toFixed(1).replace(/\.0$/, '') + '%';
const slotName = (slot) => slotById[slot]?.[0] ?? '通用';
const rarity = (item) => '--rarity:' + (item.gem ? gemColors[item.quality] : quality[item.quality][1]);
const artwork = (item) => inventoryArt(item.gem ? 'gem-' + item.quality : 'gear-' + item.slot);
const affixName = (a) => progression.affixes.find(([id]) => id === a.stat)[1];
const gearTitle = (item) => itemName(item) + ' · ' + item.level + '级';
const disabled = (value) => value ? 'disabled' : '';
const armoryModal = (title, body, classes = '') => modal(title, body, { className: 'armory-modal ' + classes });

function itemTileFace(item, status) {
  return `${artwork(item)}<span class="tile-top">${item.gem ? (item.locked ? icon('lock') : '') : item.quality + 1 + '阶'}</span>
    <span class="tile-foot">${item.gem ? icon(slotById[item.slot]?.[1] ?? 'gem') : ''}<b>${item.gem ? status || '1' : item.level + '级'}</b></span>`;
}

function itemTile(item, status, action = item.gem ? 'gem' : 'item') {
  return `<button class="loot-card armory-tile ${status ? 'marked' : ''}" data-action="${action}" data-id="${item.id}"
    aria-label="${itemName(item)} · ${slotName(item.slot)}${status ? ' · ' + status : ''}" style="${rarity(item)}">${itemTileFace(item, status)}</button>`;
}

function chamberLights() {
  return '<div class="chamber-architecture" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
}

export function characterView(p, tab, filter) {
  const active = p[tab];
  const socketed = new Set(p.gear.flatMap(socketIds));
  const gems = new Map(p.gems.map((gem) => [gem.id, gem]));
  const equipped = new Set(Object.values(p.equipped));
  const items = Array.isArray(active) ? active.filter((item) => matchesBagFilter(item, filter))
    .sort((a, b) => b.quality - a.quality) : [];
  const bag = Array.isArray(active);
  const changed = filter.slot !== 'all' || filter.quality.size;
  const power = stats(p).power;
  const rifleReady = !rifleActivationError(p, p.rifleLevel);
  return `<section class="character-room armory-chamber" aria-label="角色">${chamberLights()}
    <div class="character-tools">
      <button data-action="outfits">${icon('shirt')}时装</button>
      <button data-action="rifle-info"${rifleReady ? ' class="rifle-research-ready" aria-description="有节点可研发"' : ''}>${icon('crosshair')}枪械</button>
    </div>
    <div class="character-pad" aria-hidden="true"></div>
    <img class="scout-hero" src="${asset('scout-' + activeSkin(p)[0] + '.webp')}" alt="前线侦察兵" width="360" height="520">
    <div class="character-insignia">
      <span>${icon('shield')}阶位</span>
      <span>${icon('list')}宝石</span>
    </div>
    <div class="equipment-slots scout-equipment" aria-label="已装备">${orderedSlots.map((slot) => {
      const item = p.gear.find((entry) => p.equipped[slot] === entry.id);
      if (!item) return `<button class="scout-slot" data-action="empty-slot" data-id="${slot}" aria-label="${slotName(slot)}空置">
        <span class="armory-tile vacant">${inventoryArt('gear-' + slot)}<span class="tile-foot">${slotName(slot)}</span></span></button>`;
      const sockets = socketIds(item).map((id) => gems.get(id));
      const count = sockets.filter(Boolean).length;
      return `<button class="loot-card scout-slot" data-action="equipped-item" data-id="${item.id}" style="${rarity(item)}"
        aria-label="${gearTitle(item)} · 已镶嵌 ${count} 枚宝石">
        <span class="armory-tile">${itemTileFace(item)}</span>
        <span class="slot-sockets" aria-hidden="true">${Array.from({ length: GEAR_SOCKET_COUNT }, (_, index) => {
          const gem = sockets[index];
          return gem ? `<i class="socket-filled" style="${rarity(gem)}"></i>` : '<i class="socket-open"></i>';
        }).join('')}</span></button>`;
    }).join('')}</div>
    <button class="armory-rating" data-action="character-stats">伤害加成 <b>+${percent(power)}</b> ${icon('help')}</button>
    <div class="character-footer">
      <button class="armory-chip" data-action="loadouts">${icon('settings')} 方案 ${p.loadout + 1}</button>
      <button class="armory-gold" data-action="workbench-open" ${disabled(!p.gear.length)}>${icon('wrench')} 装备锻造</button>
    </div>
  </section>
  <section class="armory-bag" aria-label="我的背包">
    <div class="bag-bar"><h1>${icon('backpack')} 我的背包</h1>${bag ? `
      <button class="armory-chip" data-action="filter-toggle" aria-expanded="${filter.open}">${icon('chevron')} 筛选${changed ? ' · 已选' : ''}</button>
      <button class="armory-gold" data-action="batch-fusion">一键合成</button>` : ''}</div>
    ${bag && filter.open ? filterView(active, filter, tab === 'gems') : ''}
    <div class="bag-content" tabindex="0" aria-label="${tabs.find(([id]) => id === tab)[1]}列表">
      ${bag && items.length ? `<div class="bag-grid ${tab === 'gems' ? 'gems-list' : 'loot-list'}">${items.map((item) =>
        itemTile(item, item.gem ? socketed.has(item.id) && '已镶嵌' : equipped.has(item.id) && '已装备')).join('')}</div>`
      : bag ? `<div class="bag-empty">${icon(tab === 'gems' ? 'gem' : 'box')}<strong>${active.length ? '没有符合筛选的物品' : '背包暂无' + (tab === 'gems' ? '宝石' : '装备')}</strong>
        <button class="armory-chip" data-action="${active.length ? 'filter-reset' : 'store'}">${active.length ? '清除筛选' : '前往补给商城'}</button></div>`
      : `<div class="bag-material"><span>${icon(tab === 'parts' ? 'wrench' : 'cpu')}</span><div><h2>${tab === 'parts' ? '强化零件' : '核心芯片'} ×${amount(active)}</h2>
        <p>${tab === 'parts' ? '装备强化与升品。通关、分解或兑换可获得。' : '校准核心技能。通关或兑换可获得。'}</p></div>
        <button class="armory-gold" data-action="${tab === 'parts' ? 'workbench-open' : 'core'}" ${disabled(tab === 'parts' && !p.gear.length)}>使用</button></div>
        ${tab === 'parts' ? shopInventory(p) : ''}`}
    </div>
    <div class="bag-tabs" role="group" aria-label="背包分类">${tabs.map(([id, label]) =>
      `<button data-action="bag-tab" data-id="${id}" aria-pressed="${id === tab}">${label}</button>`).join('')}</div>
  </section>`;
}

function shopInventory(p) {
  const rows = bagMaterials.filter((id) => shopQuantity(p, id) > 0);
  return rows.length ? `<div class="bag-shop-materials">${rows.map((id) => `<button class="bag-material" data-action="shop-item" data-id="${id}"${id === 'stamina' ? ' data-context="bag"' : ''}>
    ${inventoryArt('shop-' + id)}<strong>${shopItems[id].name} ×${amount(shopQuantity(p, id))}</strong>${icon('chevron')}</button>`).join('')}</div>` : '';
}

function filterView(items, { slot, quality: selected }, gems) {
  const count = (index) => items.filter((item) => (slot === 'all' || (item.slot ?? 'universal') === slot)
    && (index === undefined || item.quality === index)).length;
  return `<div class="bag-filter" aria-label="背包筛选">
    <h3>部位</h3><div class="filter-slots">${[['all', '全部', 'backpack'], ...slots, ['universal', '通用', 'gem']]
      .filter(([id]) => id !== 'universal' || gems)
      .map(([id, label, glyph]) => `<button data-action="filter-slot" data-id="${id}" aria-pressed="${slot === id}">${icon(glyph)}${label}</button>`).join('')}</div>
    <h3>品质</h3><div class="filter-qualities"><button data-action="filter-quality" data-id="all" aria-pressed="${!selected.size}">全部（${count()}）</button>
    ${(gems ? gemQuality : quality.map(([name]) => name)).map((name, index) => `<button data-action="filter-quality" data-id="${index}" aria-pressed="${selected.has(index)}">${name}（${count(index)}）</button>`).join('')}</div></div>`;
}

function gearSocketsView(p, item, manage) {
  const gems = new Map(p.gems.map((gem) => [gem.id, gem]));
  const sockets = socketIds(item).map((id) => gems.get(id));
  const count = sockets.filter(Boolean).length;
  const rows = Array.from({ length: GEAR_SOCKET_COUNT }, (_, index) => {
    const gem = sockets[index];
    if (!gem) return manage ? `<li class="gear-socket-empty">${icon('gem')}<span>孔位 ${index + 1} · 空置</span></li>` : '';
    return `<li class="socket-installed" style="${rarity(gem)}">
      <div class="socket-gem">
        <span class="item-art" role="img" aria-label="${itemName(gem)}">${artwork(gem)}</span>
        <span class="socket-affixes">${gem.affixes.map((affix) => `<span>${gemAffixText(affix)}</span>`).join('')}</span>
      </div>
      <button class="gear-socket-lock" data-action="gem-lock" data-id="${gem.id}" data-target="${item.id}" aria-pressed="${Boolean(gem.locked)}"
        aria-label="${gem.locked ? '解锁' : '锁定'}孔位 ${index + 1} 的宝石">${icon(gem.locked ? 'lock' : 'shield')}</button>
      <button class="armory-gold armory-lime" data-action="unsocket" data-id="${item.id}" data-index="${index}">${manage ? '拆卸' : '卸下'}</button></li>`;
  }).join('');
  if (!manage) return count ? `<ul class="gear-socket-list">${rows}</ul>` : `<p class="gear-socket-note">宝石孔位 0 / ${GEAR_SOCKET_COUNT}</p>`;

  const installed = new Set(p.gear.flatMap(socketIds));
  const available = p.gems.filter((gem) => (!gem.slot || gem.slot === item.slot) && !installed.has(gem.id));
  return `<div class="socket-heading"><strong>宝石孔位 ${count} / ${GEAR_SOCKET_COUNT}</strong>
    ${available.length ? `<button class="armory-gold" data-action="socket" data-id="${item.id}">镶嵌</button>` : ''}</div>
    <ul class="gear-socket-list">${rows}</ul>
    ${available.length ? `<div class="gem-options" role="group" aria-label="选择宝石">${available.map((gem, index) => `
      <button class="gem-option" data-action="gem-pick" data-id="${gem.id}" style="${rarity(gem)}" aria-pressed="${index === 0}">
        <span class="item-art">${artwork(gem)}</span><span><strong>${itemName(gem)}</strong><small>${gem.affixes.map(gemAffixText).join(' · ')}</small></span>
        ${icon('check')}</button>`).join('')}</div>` : ''}`;
}

export function itemView(p, item, { selected = 'gems', manage = true } = {}) {
  const equipped = p.equipped[item.slot] === item.id;
  return armoryModal(itemName(item), `<div class="gear-detail-head" style="${rarity(item)}">
    <span class="item-art">${artwork(item)}</span><dl><div><dt>品阶</dt><dd>${quality[item.quality][0]} · ${item.quality + 1}阶</dd></div>
    <div><dt>等级</dt><dd>${item.level}级</dd></div></dl></div>
    <div class="gear-detail-tabs" role="group" aria-label="装备详情分类">${[['gems', '宝石属性'], ['gear', '装备属性']].map(([tab, label]) =>
      `<button data-action="item-tab" data-id="${item.id}" data-tab="${tab}" aria-pressed="${selected === tab}" aria-controls="gear-detail-${tab}">${label}</button>`).join('')}</div>
    <section id="gear-detail-gems" class="socket-row" aria-label="宝石属性" ${selected === 'gems' ? '' : 'hidden'}>${gearSocketsView(p, item, manage)}</section>
    <section id="gear-detail-gear" class="gear-detail-attributes" aria-label="装备属性" ${selected === 'gear' ? '' : 'hidden'}>
    <dl>${item.affixes.map((affix) => {
      const label = affix.skill && affix.stat === 'power' ? skillById[affix.skill].name + '伤害' : affixName(affix);
      const value = gearAffix(item, affix);
      return `<div><dt>${label}</dt><dd>${value < 0 ? '−' : '+'}${percent(Math.abs(value))}</dd></div>`;
    }).join('')}</dl></section>
    <div class="armory-actions gear-detail-actions">
      <button class="armory-gold" data-action="workbench-open" data-id="${item.id}">${manage ? icon('wrench') + ' ' : ''}装备锻造</button>
      ${manage ? `<button class="armory-chip" data-action="equip" data-id="${item.id}">${equipped ? '卸下' : '装备'}</button>
      <button class="armory-chip" data-action="confirm-salvage" data-id="${item.id}">分解</button>
      <button class="armory-chip" data-action="single-fusion" data-id="${item.id}">三合一</button>` : ''}</div>`,
  manage ? 'item-modal' : 'item-modal equipped-item-modal');
}

export function gemDetailView(p, gem, replacements) {
  const installed = p.gear.find((item) => socketIds(item).includes(gem.id));
  const targets = gemSocketTargets(p, gem);
  const openTarget = targets.find((item) => firstOpenSocket(item) >= 0);
  const related = replacements ?? (installed ? [installed] : openTarget ? [openTarget] : targets);
  const gems = new Map(p.gems.map((entry) => [entry.id, entry]));
  const rows = related.map((item) => {
    const sockets = socketIds(item);
    return Array.from({ length: GEAR_SOCKET_COUNT }, (_, index) => {
      const entry = gems.get(sockets[index]);
      if (!entry) return '<div class="gem-related-row gem-related-empty">暂未镶嵌</div>';
      const description = entry.affixes.map(gemAffixText).join(' · ');
      const content = `${artwork(entry)}<span class="gem-related-affixes">${description}</span>`;
      return replacements
        ? `<button class="gem-related-row" data-action="gem-replace" data-id="${gem.id}" data-target="${item.id}" data-index="${index}"
            data-socket="${entry.id}" style="${rarity(entry)}">${content}</button>`
        : `<div class="gem-related-row" style="${rarity(entry)}">${content}</div>`;
    }).join('');
  }).join('');
  return armoryModal(slotName(gem.slot) + ' · ' + itemName(gem), `
    <div class="gem-showcase"><div><div class="item-head gem-detail-head" style="${rarity(gem)}">${artwork(gem)}
      <div><b>${slotName(gem.slot)}</b><p>品质 ${gemQuality[gem.quality]}</p><p>${installed ? '已镶嵌 · ' + slotName(installed.slot) : '数量 1'}</p></div>
      <button class="gem-lock" data-action="gem-lock" data-id="${gem.id}" aria-pressed="${Boolean(gem.locked)}"
        aria-label="${gem.locked ? '解锁宝石' : '锁定宝石'}">${icon(gem.locked ? 'lock' : 'shield')}</button></div>
      <div class="gem-effects"><h3>宝石效果</h3>${gem.affixes.map((a) => `<p>${gemAffixText(a)}</p>`).join('')}
      ${gemTraits[gem.affixes[0].trait]?.detail ? `<p>${gemTraits[gem.affixes[0].trait].detail}</p>` : ''}
      ${gem.affixes[0].skill ? `<h3>生效技能</h3><span class="gem-skill">${skillArt(gem.affixes[0].skill)}${skillById[gem.affixes[0].skill].name}</span>` : ''}</div>
    </div><div class="gem-related"><h3>已镶嵌宝石</h3><div class="gem-related-list">
      ${rows || '<p>此部位暂无已镶嵌宝石</p>'}</div></div></div>
    <div class="armory-actions">
      <button class="armory-chip" data-action="single-fusion" data-id="${gem.id}" ${disabled(!fusionPlan(p, true, gem.id).length)}>五合一</button>
      ${gem.quality >= legendaryQuality ? `<button class="armory-gold" data-action="reroll-preview" data-id="${gem.id}" ${disabled(gem.locked)}>洗练</button>` : ''}
      ${installed ? `<button class="armory-gold" data-action="gem-remove" data-id="${gem.id}" data-target="${installed.id}" data-index="${socketIds(installed).indexOf(gem.id)}">拆卸</button>`
      : `<button class="armory-gold" data-action="gem-inlay" data-id="${gem.id}" ${disabled(!targets.length)}>镶嵌</button>`}
    </div>`, 'gem-detail');
}

const rerollModes = [['regular', '常规洗练'], ['universal', '万能洗练']];
const rerollDismissHint = '<p class="reroll-dismiss-hint">点击空白处继续</p>';

export function rerollView(p, gem, { mode, skip, previous } = {}) {
  const universal = mode === 'universal';
  const { item, quantity } = rerollCost(gem, universal);
  const available = shopQuantity(p, item);
  const currency = shopItems[item].name;
  const affix = gem.affixes[0];
  const options = selectableGemAffixes(gem);
  const animate = previous && !skip;
  const cycle = animate ? options.filter((option) => gemAffixKey(option) !== gemAffixKey(previous)).slice(0, 8) : [];
  const track = animate
    ? [options.at(-1), previous, ...cycle, ...cycle, ...cycle, affix, options[0]]
    : [previous ?? options.at(-1), affix, options[0]];
  const stop = track.length - 2;
  return `<dialog class="modal armory-modal reroll-modal" aria-label="宝石洗练">
    <div class="modal-content">
      <section class="reroll-console">
        <div class="reroll-gem armory-tile" style="${rarity(gem)}" role="img" aria-label="${itemName(gem)} · ${slotName(gem.slot)}">${artwork(gem)}
          <span class="tile-foot">${icon(slotById[gem.slot]?.[1] ?? 'gem')}</span></div>
        <div class="reroll-controls">
          <button type="button" class="reroll-settings" data-action="gem-wishes" data-id="${gem.id}">${icon('settings')}词条设置</button>
          <button type="button" class="reroll-help" data-action="reroll-rules" aria-label="洗练规则">${icon('help')}</button>
        </div>
        <div class="reroll-window"><div class="reroll-reel ${animate ? 'is-rolling' : ''}">
          <div class="reroll-reel-viewport">
            <div class="reroll-track" style="--reroll-stop:${stop}">
              ${track.map((entry, index) => `<div class="reroll-reel-row ${index === stop ? 'reroll-result' : 'reroll-candidate'}"
                ${index !== stop || animate ? 'aria-hidden="true"' : ''}>${gemAffixText(entry)}</div>`).join('')}
            </div>
          </div>
        </div></div>
        <div class="reroll-modes">
          <label class="reroll-skip"><input type="checkbox" name="reroll-skip" ${skip ? 'checked' : ''}>跳过动画</label>
          ${rerollModes.map(([key, label]) => `<button type="button" data-action="reroll-mode" data-id="${gem.id}" data-mode="${key}"
            aria-pressed="${key === (mode ?? 'regular')}">${label}</button>`).join('')}
        </div>
      </section>
      <div class="reroll-submit">
        <button type="button" class="reroll-cost" data-action="reroll-material" data-id="${item}"
          aria-label="${currency} ${available}/${quantity}，查看详情" title="${currency}">${inventoryArt('shop-' + item)}
          <b class="${available < quantity ? 'insufficient' : ''}">${amount(available)}</b>/<b>${quantity}</b></button>
        <button type="button" class="reroll-gold" data-action="${universal ? 'reroll-choose' : 'gem-reroll'}" data-id="${gem.id}"
          ${disabled(gem.locked || available < quantity)}>${universal ? '选择词条' : '洗练'}</button>
      </div>
    </div>${rerollDismissHint}</dialog>`;
}

const rerollRulePages = [
  { title: '常规洗练', tool: inventoryArt('shop-regularReagent'), marks: ['?', '?'],
    lines: ['消耗焕新试剂，从当前品质可洗出的词条中随机抽取一条。', '试剂消耗量由宝石品质决定。', '勾选「跳过动画」可直接查看结果。'] },
  { title: '万能洗练', tool: inventoryArt('shop-reagent'), marks: ['✓'],
    lines: ['点「选择词条」，从列表中选定一条。', '确认后消耗 1 支万能焕新试剂，洗出所选词条。', '勾选「跳过动画」可直接查看结果。'] },
  { title: '词条提醒', tool: icon('settings'), marks: ['✓', '✓'],
    lines: ['在「词条设置」勾选需要提醒的词条，最多关注 20 条。', '洗出已关注词条时会显示提醒。', '点击「重置」清除勾选，再点击「确认」保存。'] },
];

export function rerollRulesView() {
  return modal('洗练规则', `<div class="reroll-rules-pages">${rerollRulePages.map(({ title, tool, marks, lines }, index) =>
    `<section class="reroll-rule" data-rule-page="${index}" aria-label="${title}" ${index ? 'hidden' : ''}>
      <div class="reroll-rule-art" aria-hidden="true">
        <span class="reroll-rule-tool">${tool}</span>
        <span class="reroll-rule-gem">${inventoryArt('gem-5')}</span>
        <span class="reroll-rule-arrow">${icon('back')}</span>
        <div class="reroll-rule-outcomes">${marks.map((mark) => `<span class="reroll-rule-gem">${inventoryArt('gem-5')}<b>${mark}</b></span>`).join('')}</div>
      </div>
      <h3>${title}</h3><ul>${lines.map((line) => `<li>${line}</li>`).join('')}</ul>
    </section>`).join('')}</div>
    <div class="reroll-rule-pages" role="group" aria-label="规则分页">${rerollRulePages.map(({ title }, index) =>
      `<button type="button" data-action="reroll-rule-page" data-id="${index}" aria-label="${title}" aria-pressed="${index === 0}"></button>`).join('')}</div>`,
  { className: 'armory-modal reroll-overlay reroll-paper reroll-rules', titleId: 'reroll-rules-title' });
}

export function wishListView(gem, selected, { universal = false } = {}) {
  const options = universal ? selectableGemAffixes(gem) : gemAffixOptions(gem.quality);
  const intro = universal ? '选择 1 条词条，确认后消耗 1 支万能焕新试剂'
    : `可洗练出以下词条，勾选需提醒的词条<strong>（<span id="gem-wish-count">${selected.size}/20</span>）</strong>`;
  return modal(universal ? '指定词条' : '词条设置', `<p class="gem-wish-intro">${intro}</p>
    <div class="gem-wish-list" role="group" aria-label="可洗练词条" tabindex="0">${options.map((affix) => {
      const key = gemAffixKey(affix);
      return `<label><input type="${universal ? 'radio' : 'checkbox'}" name="${universal ? 'reroll-affix' : 'gem-wish'}"
        value="${key}" ${selected?.has(key) ? 'checked' : ''}><span>${gemAffixText(affix)}</span></label>`;
    }).join('')}</div><div class="reroll-wish-actions">
      <button class="reroll-gold" data-action="${universal ? 'close' : 'gem-wishes-reset'}" data-id="${gem.id}">${universal ? '取消' : '重置'}</button>
      <button class="reroll-gold" data-action="${universal ? 'gem-reroll-universal' : 'gem-wishes-confirm'}"
        data-id="${gem.id}" ${disabled(universal)}>确认</button></div>${rerollDismissHint}`,
  { className: 'armory-modal reroll-overlay reroll-paper gem-wish-modal', titleId: universal ? 'reroll-choice-title' : 'reroll-wishes-title' });
}

export function fusionMaterials(plan, gem) {
  const groups = new Map();
  for (const item of plan.flat()) {
    const key = gem ? fusionGemKey(item) : item.id;
    if (!groups.has(key)) groups.set(key, { item, count: 0 });
    groups.get(key).count++;
  }
  return [...groups.values()];
}

export function fusionView(plan, gem) {
  const tiles = fusionMaterials(plan, gem).map(({ item, count }) => {
    const name = itemName(item) + ' · ' + slotName(item.slot);
    const face = `${artwork(item)}
      ${gem && isRareGem(item) ? '<span class="fusion-rare">稀有</span>' : ''}
      <span class="tile-foot">${icon(slotById[item.slot]?.[1] ?? 'gem')}<b>${count}</b></span>`;
    return gem
      ? `<button class="armory-tile" data-action="fusion-gem" data-id="${item.id}" style="${rarity(item)}" aria-label="${name}，数量 ${count}${isRareGem(item) ? '，稀有' : ''}">${face}</button>`
      : `<div class="armory-tile" style="${rarity(item)}" title="${name}">${face}</div>`;
  }).join('');
  return armoryModal('一键合成', `<div class="fusion-caption">
    ${plan.length ? '以下物品将合成新物品' : '当前没有可合成的宝石'}
    ${gem ? `<button class="fusion-help" data-action="fusion-help" aria-label="合成说明">${icon('help')}</button>` : ''}</div>
    <div class="fusion-materials">${tiles}</div>
    <div class="armory-actions"><button class="armory-gold" data-action="confirm-fusion" ${disabled(!plan.length)}>合成</button></div>`, 'fusion-modal');
}

const fusionOverlay = (title, body, classes = '') => modal(title, body, {
  className: 'armory-modal fusion-overlay ' + classes, titleId: 'fusion-overlay-title',
});

export function fusionGemView(p, gem, count) {
  const slot = slotName(gem.slot);
  const trait = gemTraits[gem.affixes[0].trait];
  return fusionOverlay(slot + ' · ' + itemName(gem), `
    <div class="fusion-gem-summary">
      <div class="armory-tile" style="${rarity(gem)}">${artwork(gem)}</div>
      <div><b>${slot}</b><p>品质 ${gemQuality[gem.quality]}</p><p>数量 ${count}</p></div>
      ${canLockGem(p, gem) ? `<button class="fusion-help" data-action="fusion-lock" data-id="${gem.id}" aria-label="锁定宝石" title="锁定宝石">${icon('lock')}</button>` : ''}
    </div>
    <div class="fusion-gem-effects"><h3>宝石效果</h3>
      ${gem.affixes.map((affix) => `<p>${gemAffixText(affix)}</p>`).join('')}
      ${trait?.detail ? `<p>${trait.detail}</p>` : ''}
    </div>`, 'fusion-gem-overlay');
}

export function fusionHelpView() {
  return fusionOverlay('合成说明', `<ol class="fusion-rules" tabindex="0">
    <li>在宝石详情中锁定的宝石会立即移出列表，不参与本次合成。</li>
    <li>一键合成只使用筛选范围内未锁定、未镶嵌的宝石。锁定后，符合条件的宝石会自动补位，凑不齐五颗的同品质、同部位宝石会退出合成列表。</li>
    <li>相同词条、品质和部位的宝石只能锁定一颗。已经锁定一颗时，其余同类宝石的合成详情不显示锁定按钮。</li>
    <li>带有特殊效果词条的宝石会标记为「稀有」。消耗这类宝石前需要再次确认。</li>
  </ol>`, 'fusion-help-overlay');
}

export function fusionConfirmView() {
  return fusionOverlay('确认合成', `<p class="armory-note">本次合成将消耗带有稀有词条的宝石，确定继续吗？</p>
    <div class="armory-actions"><button class="armory-chip" data-action="close">取消</button>
    <button class="armory-gold" data-action="confirm-fusion-rare">确认合成</button></div>`);
}

function paymentText({ alloy, coins }) {
  return [alloy && `${amount(alloy)} 合金`, coins && `${amount(coins)} 金币`].filter(Boolean).join(' + ');
}

function paymentShortfall(shortfall) {
  return shortfall ? `合金和金币还差 ${amount(shortfall)}` : '';
}

export function workbenchView(p, item, mode) {
  const promote = mode === 'promote';
  const maxed = promote ? item.quality >= quality.length - 1 : item.level >= gearCap(item);
  const next = maxed ? item : { ...item, level: item.level + Number(!promote), quality: item.quality + Number(promote) };
  const { scrap, parts } = promote ? promoteCost(item) : { scrap: gearCost(item), parts: gearParts(item) };
  const payment = workshopPayment(p, scrap);
  const currency = paymentText(payment);
  const missingParts = Math.max(0, parts - p.parts);
  const unavailable = maxed || Boolean(payment.shortfall || missingParts);
  const shortages = [missingParts && `强化零件还差 ${amount(missingParts)}`, paymentShortfall(payment.shortfall)].filter(Boolean);
  const value = (row) => promote ? quality[row.quality][0] : row.level + '级';
  const bySlot = ['hands', 'feet', 'head', 'arms', 'legs', 'chest'].map((slot) =>
    p.gear.filter((entry) => entry.slot === slot)
      .sort((a, b) => Number(b.id === p.equipped[slot]) - Number(a.id === p.equipped[slot])));
  const ordered = [...bySlot.flatMap((entries) => entries.slice(0, 1)),
    ...bySlot.flatMap((entries) => entries.slice(1))];
  return `<section class="workbench-room armory-chamber" aria-label="装备工坊">${chamberLights()}
    <div class="forge-stage"><div class="forge-item armory-tile" style="${rarity(item)}">${artwork(item)}<span class="tile-top">${item.quality + 1}阶</span></div>
    <h1>${slotName(item.slot)}</h1></div>
    <div class="forge-readout">
      <div class="forge-comparison"><b>${value(item)}</b><i>➜</i><strong>${maxed ? '已达上限' : value(next)}</strong></div>
      <div class="forge-stats"><h2>基础属性</h2>${item.affixes.map((a) => `<div class="forge-comparison">
        <b>${affixName(a)} +${percent(gearAffix(item, a))}</b><i>➜</i>
        <strong>${affixName(a)} +${percent(gearAffix(next, promote && !maxed ? { ...a, value: promotedAffix(item, a.value) } : a))}</strong></div>`).join('')}</div>
    </div>
    <div class="forge-controls">${maxed ? '' : `<p class="forge-cost-label">单次消耗</p>
      <div class="forge-costs"><div>${icon('wrench')}<b class="${missingParts ? 'short' : ''}">${amount(parts)} 强化零件</b></div>
      ${currency ? `<div>${icon('coins')}<b class="${payment.shortfall ? 'short' : ''}">${currency}</b></div>` : ''}</div>`}
      <div class="armory-actions"><button class="armory-gold ${promote ? '' : 'armory-lime'}" data-action="${mode}" data-id="${item.id}" ${disabled(unavailable)}>${promote ? '确认升品' : '强化'}</button>
      ${promote ? '' : `<button class="armory-gold" data-action="enhance-all" data-id="${item.id}" ${disabled(unavailable)} title="连续强化当前装备，直至资源不足或满级">一键强化</button>`}</div>
      ${!maxed && shortages.length ? `<p>${shortages.join(' · ')}</p>` : ''}
    </div></section>
    <div class="forge-tray" aria-label="选择装备">${ordered.map((entry) => itemTile(entry, entry.id === item.id ? '当前选中' : '', 'workbench-open')).join('')}</div>
    <div class="forge-dock"><button class="armory-chip" data-action="workbench-back" aria-label="返回角色">${icon('back')}</button>
      <button data-action="workbench-mode" data-id="enhance" aria-pressed="${!promote}">${icon('wrench')}强化</button>
      <button data-action="workbench-mode" data-id="promote" aria-pressed="${promote}">${icon('shield')}升品</button></div>`;
}

export function coreView(p) {
  const skin = coreLooks.some(([id, , required]) => id === p.coreSkin && canUseLook(p, id, required)) ? p.coreSkin : 'standard';
  return `<section class="core-room armory-chamber" aria-label="核心舱">${chamberLights()}
    <button class="core-skin armory-chip" data-action="core-skins">${icon('shirt')} 幻形</button>
    <div class="core-platform" aria-hidden="true"></div><img class="reactor-hero" src="${asset('reactor-' + skin + '.webp')}" width="400" height="310" alt="反应核心">
  </section><section class="core-console"><h1>核心暴击伤害增幅 <strong>${(coreCrit(p) * 100).toFixed(1)}%</strong>
    <button data-action="core-info" aria-label="查看核心加成说明">${icon('help')}</button></h1>
    <div class="core-skill-scroll" tabindex="0" aria-label="核心技能列表"><div class="core-skills">${coreSkills.map((id) => `<button data-action="core-skill" data-id="${id}" aria-label="${skillById[id].name} · ${coreLevel(p, id)}级">
      <span>${skillArt(id)}</span><strong>${skillById[id].name}</strong><b>${coreLevel(p, id)}级</b></button>`).join('')}</div></div></section>`;
}

export function tuneView(p, id) {
  const skill = skillById[id];
  const level = coreLevel(p, id);
  const cap = coreLevelCap(id);
  const maxed = level >= cap;
  const { payment, chips, manuals, missingManuals } = coreTuningQuote(p, level);
  const costs = [paymentText(payment), chips && `${amount(chips)} 核心芯片`, manuals && `${amount(manuals)} 技能手册`].filter(Boolean);
  const shortages = [paymentShortfall(payment.shortfall), missingManuals && `技能手册还差 ${amount(missingManuals)}`].filter(Boolean);
  const before = coreSkillStats(p, id);
  const after = maxed ? before : coreSkillStats({ ...p, coreLevels: { ...p.coreLevels, [id]: level + 1 } }, id);
  const round = (value) => Number(value.toFixed(2));
  const milestones = coreMilestones[id] ?? [];
  return armoryModal(skill.name, `<div class="core-detail">${skillArt(id)}<div><h3>核心校准 ${level} / ${cap} 级</h3>
    <p>${skill.description}</p></div></div>
    <div class="core-skill-readout"><h3>开局属性</h3><dl>${before.map(([label, value], index) => {
      const delta = round(after[index][1] - value);
      return `<div><dt>${label}</dt><dd>${round(value)}</dd><dd class="core-delta">${delta ? `${delta > 0 ? '+' : ''}${delta}` : ''}</dd></div>`;
    }).join('')}</dl>
    ${milestones.length ? `<h3>校准节点</h3><ul class="core-perk-list" tabindex="0" aria-label="校准节点">${milestones.map(([tier, text]) => `<li class="${level >= tier ? 'core-perk-active' : ''}"><b>${tier} 级</b><span>${text}</span></li>`).join('')}</ul>` : ''}
    <p>已提升技能伤害 +${level * 4}% · 全局暴击伤害 +${level}%</p>
    ${maxed ? '' : `<p class="core-costs">${costs.map((cost) => `<span>${cost}</span>`).join('')}</p>
    ${shortages.length ? `<p class="core-cost-short">${shortages.join(' · ')}</p>` : ''}`}</div>
    <div class="armory-actions"><button class="armory-gold" data-action="core-tune" data-id="${id}" ${disabled(maxed || shortages.length > 0)}>
    ${maxed ? '已满级' : '升级校准'}</button></div>`, 'core-tune-modal');
}

function coreSkillStats(p, id) {
  const battle = new Battle(stages[0], stats(p), 1);
  const skill = battle.weaponSpec(id);
  const weapon = { level: 1, evolved: false, doctrine: '' };
  const shot = battle.buildShot(skill, weapon);
  const pierce = battle.projectilePierce(shot);
  const damage = id === 'ember' ? [['直击伤害', shot.directDamage], ['爆炸伤害', shot.damage]] : [['伤害', shot.damage]];
  return [...damage, ['冷却（秒）', battle.cooldownFor(skill, weapon)], ['索敌距离', skill.range],
    ...(hasSkillArea(skill) ? [['作用范围', shot.radius]] : []), ...(shot.duration ? [['持续时间（秒）', shot.duration]] : []),
    ...(id === 'ember' ? [['爆炸灼烧（秒）', battle.calibrated(id, emberCore.burn.level) ? emberCore.burn.duration : 0]] : []),
    ...(id === 'arc' ? [['连锁目标', shot.count]] : []), ...(pierce > 1 || id === 'rime' ? [['弹道命中上限', pierce]] : [])];
}

export function coreAppearanceView(p) {
  return armoryModal('核心幻形', `<div class="armory-options">${coreLooks.map(([id, name, requirement]) => {
    const current = p.coreSkin === id;
    const available = canUseLook(p, id, requirement);
    const hint = current ? '使用中' : available ? '可使用' : requirement == null ? '璀璨宝箱掉落' : '指挥等级 ' + requirement;
    return `<button class="armory-option" data-action="core-skin" data-id="${id}" ${disabled(!available || current)}>
      <img class="inventory-art" src="${asset('reactor-' + id + '.webp')}" alt="">
      <span><strong>${name}</strong><small>${hint}</small></span>${icon(current ? 'check' : available ? 'chevron' : 'lock')}</button>`;
  }).join('')}</div>`);
}

export function rifleTreeView(p) {
  const maxed = p.rifleLevel >= RIFLE_LEVEL_CAP;
  const rifleReady = !rifleActivationError(p, p.rifleLevel);
  return `<section class="rifle-tree" aria-label="枪械研发">
    <div class="rifle-route">
      <div class="rifle-route-tools">
        <div class="rifle-route-title"><small>属性预览</small><h1>${skillById.rifle.name}</h1></div>
        <button class="rifle-overview-button" data-action="rifle-overview" aria-haspopup="dialog">${icon('list')}<span>属性</span></button>
      </div>
      <div class="rifle-track-scroll" tabindex="0" aria-label="枪械升级路线">
        <div class="rifle-track ${p.rifleLevel ? 'has-research' : ''} ${maxed ? 'is-complete' : ''}" style="--lit-nodes:${p.rifleLevel}">
          ${Array.from({ length: RIFLE_LEVEL_CAP }, (_, index) => {
            const node = rifleNodeAt(index);
            const next = index === p.rifleLevel;
            const ready = next && rifleReady;
            const state = index < p.rifleLevel ? '已激活' : ready ? '可激活' : next ? '下一节点' : '未激活';
            const stateClass = index < p.rifleLevel ? 'is-lit' : next ? 'is-next' : 'is-locked';
            return `<div class="rifle-step"><button class="rifle-node ${node.id ? 'rifle-node-major' : ''} ${node.green ? 'rifle-node-green' : ''} ${stateClass}${ready ? ' rifle-research-ready' : ''}"
              data-action="rifle-node" data-id="${index}" aria-label="${index + 1} 级 · ${node.name} · ${state}">
              <span>${icon(node.icon)}</span></button></div>`;
          }).join('')}
        </div>
      </div>
    </div>
    <div class="rifle-tree-footer">
      <button class="rifle-return" data-action="rifle-back" aria-label="返回角色">${icon('back')}</button>
      <button class="rifle-research" data-action="rifle-node" data-id="${p.rifleLevel}" aria-label="${maxed ? '全部已激活' : '查看下一节点'}" ${disabled(maxed)}>${icon('wrench')}<span>研发</span></button>
      <span class="rifle-coatings">${icon('box')}<span>涂装库</span></span>
    </div>
  </section>`;
}

export function rifleOverviewView(p) {
  const { crit, critDamage, reload, magazine, power } = rifleBonuses(p.rifleLevel);
  const stats = [
    ['枪械额外暴击率', crit],
    ['枪械额外暴击伤害', critDamage],
    ['换弹时间', reload ? -reload / (1 + reload) : 0],
    ['弹夹容量', magazine],
    ['枪械伤害', power],
  ];
  const effects = Array.from({ length: p.rifleLevel }, (_, index) => rifleNodeAt(index)).filter((node) => node.id);
  return armoryModal('属性总览', `<div class="rifle-overview">
    <section aria-labelledby="rifle-bonuses-title">
      <h3 id="rifle-bonuses-title">属性加成</h3>
      <dl>${stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${(value * 100).toFixed(1)}%</dd></div>`).join('')}</dl>
    </section>
    <section aria-labelledby="rifle-effects-title">
      <h3 id="rifle-effects-title">词条效果</h3>
      ${effects.length ? `<ul>${effects.map((node) => `<li><strong>${node.name}</strong><p>${node.text}</p></li>`).join('')}</ul>`
        : '<p class="rifle-effects-empty">尚未激活特殊词条</p>'}
    </section>
  </div>`, 'rifle-overview-modal');
}

export function rifleNodeView(p, index) {
  const node = rifleNodeAt(index);
  const active = index < p.rifleLevel;
  const next = index === p.rifleLevel;
  const cost = Object.entries(rifleResearchCost(index));
  const ready = !rifleActivationError(p, index);
  const needsEvolution = node.prerequisite && !rifleBonuses(p.rifleLevel).passives.includes(node.prerequisite);
  let status = active ? '研发已生效' : node.passive ? '研发后自动生效' : '研发后永久强化';
  if (node.id && !node.passive) {
    status = active ? '局内词条已解锁' : '研发后解锁局内词条';
    if (needsEvolution) status += ' · 局内需步枪进阶';
  }
  return armoryModal(node.name, `<div class="rifle-node-detail">
    <span>${icon(node.icon)}</span><p>${node.text}</p>
    <small>${status}</small>
    ${active ? '' : `
      <div class="rifle-costs" aria-label="研发材料">
        ${cost.map(([id, required]) => {
          const owned = shopQuantity(p, id);
          return `<button class="rifle-cost ${owned < required ? 'short' : ''}" data-action="rifle-material" data-id="${id}">
            ${inventoryArt('shop-' + id)} <span>${shopItems[id].name}</span><b>${amount(owned)} / ${amount(required)}</b>
          </button>`;
        }).join('')}
      </div>
      ${!next ? '<small>请先激活前一个节点</small>' : ''}
      <button class="armory-gold rifle-activate" data-action="rifle-activate" data-id="${index}" ${disabled(!ready)}>${next && !ready ? '材料不足' : '激活'}</button>`}
  </div>`, 'rifle-node-modal');
}
