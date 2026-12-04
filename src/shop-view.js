import { Video } from 'lucide';
import { chestLooks, outfitById, outfitList, OUTFIT_REWARD_QUALITY } from './appearances.js';
import { supplies } from './armory.js';
import { progression } from './config.js';
import { gemAffixText, gemColors, gemQuality } from './gems.js';
import { itemName } from './profile.js';
import { chestDrawCost, chestGuaranteeHint, chests, coinOffers, diamondBonus, diamondOffers, levelPacks, levelPackStatus, materialOffers, nextLevelPack,
  pityLimit, shopDay, shopItems, shopOffers, shopQuantity, specialOffers } from './shop.js';
import { asset, icon, inventoryArt, modal } from './views.js';

const number = (value) => value.toLocaleString('zh-CN');
const disabled = (value) => value ? 'disabled' : '';
const itemArt = (id) => inventoryArt(shopItems[id].art ?? (id === 'diamonds' ? 'gem-2' : 'shop-' + id));
const lookArt = (id) => `<img class="inventory-art" src="${asset(chestLooks[id].art)}" alt="" width="128" height="128" draggable="false">`;
const rarity = (index) => `--shop-rarity:${gemColors[index]}`;
const shopModal = (title, body, classes = '') => modal(title, body, { className: 'armory-modal shop-modal ' + classes });
const balanceView = (id, quantity) => `<span class="shop-price">${itemArt(id)}<b>${number(quantity)}</b></span>`;
const offerName = (offer) => offer.name ?? shopItems[offer.item].name;
const gemSlot = (gem) => progression.slots.find(([id]) => id === gem.slot)?.[1] ?? '通用';
const gemArt = (gem) => inventoryArt('gem-' + gem.quality);
const guaranteedGemName = (quality) => gemQuality[quality] + (quality === gemQuality.length - 1 ? '宝石' : '或更高品质宝石');

function shopWallet(p, items, readOnly = false) {
  return `<div class="shop-wallet" aria-label="商城资源">${items.map((id) => {
    const balance = shopQuantity(p, id);
    const attrs = `class="${balance >= 10_000_000 ? 'shop-wallet-large' : ''}" aria-label="${shopItems[id].name} ${balance}"`;
    const amount = balanceView(id, balance);
    return readOnly ? `<span ${attrs}>${amount}</span>` : `<button ${attrs} data-action="shop-item" data-id="${id}">${amount}</button>`;
  }).join('')}</div>`;
}

function drawButtons(p, id) {
  const remaining = shopDay(p.shop).draws[id] ? 0 : 1;
  const ad = `<button class="shop-buy shop-video" data-action="shop-draw" data-id="${id}" data-method="video"
    aria-label="观看视频抽取${chests[id].name}，剩余 ${remaining} 次" ${disabled(!remaining)}>${Video}<strong>${remaining}/1</strong></button>`;
  return ad + [['single', '抽 1 次'], ['ten', '抽 10 次']].map(([method, label]) => {
    const { item, quantity } = chestDrawCost(p, id, method);
    return `<button class="shop-buy" data-action="shop-draw" data-id="${id}" data-method="${method}" aria-label="${label}，消耗 ${number(quantity)} ${shopItems[item].name}">
      <small class="shop-price">${itemArt(item)}<b>${item === 'diamonds' ? '' : '×'}${number(quantity)}</b></small><strong>${label}</strong></button>`;
  }).join('');
}

export function shopRefreshClock(now = new Date()) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const seconds = Math.ceil((midnight - now) / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}

function chestCard(p, id, chest) {
  const { quality, remaining } = chestGuaranteeHint(p, id);
  return `<article class="shop-chest shop-chest-${id}">
    <div class="shop-chest-face">
      <img class="shop-crate" src="${asset(`inventory/shop-${id}.webp`)}" alt="" width="370" height="237" draggable="false">
      <div class="shop-chest-copy"><h3>${chest.name}</h3><p>再抽 <strong>${remaining}</strong> 次内必得<br><em>${guaranteedGemName(quality)}</em></p></div>
      <button class="shop-help" data-action="shop-odds" data-id="${id}" aria-label="${chest.name}掉率与保底">${icon('help')}</button>
    </div>
    <div class="shop-draw-actions">${drawButtons(p, id)}</div></article>`;
}

function packCard(p) {
  const stage = nextLevelPack(p);
  if (!stage) return '<p class="shop-pack-complete">全部关卡礼包已领取</p>';
  const status = levelPackStatus(p, stage);
  return `<article class="shop-pack">
      <img class="shop-pack-crate" src="${asset('tabletop-supply.webp')}" alt="" width="112" height="112" draggable="false">
      <div class="shop-pack-copy"><h3>第${stage}关礼包</h3></div>
      <div class="shop-pack-items">${levelPacks[stage].map(([id, quantity]) => `<button data-action="shop-item" data-id="${id}" data-context="pack" data-stage="${stage}"
        aria-label="${shopItems[id].name} ×${quantity}" style="${rarity(shopItems[id].quality)}">${itemArt(id)}<b>×${number(quantity)}</b></button>`).join('')}</div>
      <div class="shop-pack-footer"><button class="shop-buy" data-action="shop-pack" data-id="${stage}" ${disabled(status)}>${status || '免费领取'}</button></div>
    </article>`;
}

function offerCard(p, offer, day) {
  const count = day.purchases[offer.id] ?? 0;
  const sold = offer.limit && count >= offer.limit;
  const bonus = diamondBonus(p, offer);
  const label = offerName(offer);
  return `<article class="shop-material" style="${rarity(shopItems[offer.item].quality)}">
    <button class="shop-material-info" data-action="shop-item" data-id="${offer.id}" data-context="offer">
      <h3>${label}</h3>${offer.limit ? `<small>每日限领 ${Math.min(count, offer.limit)}/${offer.limit}</small>` : ''}
      ${offer.art ? inventoryArt(offer.art) : itemArt(offer.item)}<b>×${number(offer.quantity)}</b>
      ${bonus ? `<span class="shop-first-bonus">首次另赠 ${number(bonus)}</span>` : ''}
    </button>
    <button class="shop-buy${offer.rewardedAd ? ' shop-video' : ''}" data-action="shop-offer" data-id="${offer.id}"
      aria-label="${offer.rewardedAd ? '观看视频领取' : '免费领取'}${label} ×${offer.quantity}" ${disabled(sold)}>${sold ? '今日已领完' : offer.rewardedAd ? `${Video}免费` : '免费领取'}</button>
  </article>`;
}

function suppliesView(p) {
  const art = { starter: 'facility-mercenary', parts: 'facility-arsenal', chips: 'facility-core', gem: 'gem-0' };
  return `<div class="supply-grid">${Object.entries(supplies).map(([id, offer]) => {
    const claimed = id === 'starter' && p.supplyClaimed;
    return `<section class="supply-card">${inventoryArt(art[id])}<h3>${offer.name}</h3><p>${offer.copy}</p>
      <button class="armory-gold" data-action="buy-supply" data-id="${id}" ${disabled(claimed)}>${claimed ? '已领取' : '免费领取'}</button></section>`;
  }).join('')}</div>`;
}

const tabs = [['resources', '资源'], ['diamonds', '钻石'], ['daily-deals', '每日特惠'], ['special', '特惠礼包']];
const sections = [['chests', '宝箱'], ['pack', '关卡礼包'], ['materials', '材料商城'], ['coins', '金币商城'], ['alloy', '补给']];
const catalogue = (groups) => `<div class="shop-catalog">${groups.map(([id, name, content]) => `<section class="shop-section" id="shop-${id}" aria-labelledby="shop-label-${id}">
  <h2 id="shop-label-${id}"${id === 'pack' ? ' tabindex="-1"' : ''}>${name}</h2>${content}</section>`).join('')}</div>`;

function dailyDealsView() {
  const deals = [
    { tickets: 1, rewards: [], video: true },
    { tickets: 10, rewards: [['reagent', 2], ['brilliantKeys', 1]] },
    { tickets: 20, rewards: [['reagent', 4], ['brilliantKeys', 1]] },
    { tickets: 30, rewards: [['diamonds', 180], ['brilliantKeys', 1]] },
  ];
  return `<div class="shop-catalog shop-deals"><section class="shop-section" aria-label="每日限购">
    <h2>每日限购 <span class="shop-refresh">本日剩余时间 <time id="shop-refresh">${shopRefreshClock()}</time></span></h2>
    <div class="shop-deals-grid">${deals.map(({ tickets, rewards, video }) => `<article class="shop-deal">
      <div class="shop-deal-items"><span aria-label="券类道具 ${tickets}">${icon('ticket')}<b>${tickets}</b></span>
        ${rewards.map(([item, amount]) => `<span aria-label="${shopItems[item].name} ${amount}">${itemArt(item)}<b>${amount}</b></span>`).join('')}</div>
      <small>限领 1/1</small><h3>${video ? '观影礼包' : '特惠礼包'}</h3>
      <span class="shop-buy${video ? ' shop-video' : ''}" role="button" aria-disabled="true">${video ? Video : ''}免费</span>
    </article>`).join('')}</div></section>
    <span class="shop-buy shop-deals-bundle" role="button" aria-disabled="true">打包领取</span></div>`;
}

export function storeView(p, tab) {
  const daily = shopDay(p.shop);
  const title = tab === 'diamonds' ? '钻石商城' : tabs.find(([id]) => id === tab)[1];
  const grid = (offers, kind = '') => `<div class="shop-material-grid ${kind}">${offers.map((offer) => offerCard(p, offer, daily)).join('')}</div>`;
  const cover = { resources: 'deployment.webp', diamonds: 'inventory/shop-diamond-6.webp', 'daily-deals': 'scout-ember.webp', special: 'inventory/shop-standard.webp' }[tab];
  let content;
  if (tab === 'diamonds') content = catalogue([['diamonds', '钻石礼包', grid(diamondOffers, 'shop-diamond-grid')]]);
  else if (tab === 'daily-deals') content = dailyDealsView();
  else if (tab === 'special') content = catalogue([['daily', `日礼包 <span class="shop-refresh">刷新倒计时 <time id="shop-refresh">${shopRefreshClock()}</time></span>`, grid(specialOffers, 'shop-special-grid')]]);
  else {
    const contents = [Object.entries(chests).map(([id, chest]) => chestCard(p, id, chest)).join(''),
      packCard(p), grid(materialOffers), grid(coinOffers), suppliesView(p)];
    content = catalogue(sections.map(([id, name], index) => [id, name, contents[index]]));
  }
  return `<div class="shop-wallet-bar">${shopWallet(p, ['diamonds', 'brilliantKeys', 'standardKeys', 'coins'])}</div>
  <section class="shop-hero shop-hero-${tab}" style="--shop-cover:url('${asset(cover)}')">
    <h1>${title}${tab === 'daily-deals' ? `<span class="shop-deals-help" role="img" aria-label="说明">${icon('help')}</span>` : ''}</h1>
    ${tab === 'daily-deals' ? `<span class="shop-deals-exchange">${icon('box')}兑换商店</span>` : ''}
  </section>${content}
  <nav class="shop-tabs" aria-label="商城页面">${tabs.map(([id, name]) =>
    `<button data-action="shop-tab" data-id="${id}" aria-pressed="${tab === id}">${name}</button>`).join('')}</nav>`;
}

export function shopItemView(p, id, context, stage) {
  const offer = context === 'offer' ? shopOffers[id] : undefined;
  const itemId = offer?.item ?? id;
  const item = shopItems[itemId];
  const quantity = context === 'pack' ? levelPacks[stage].find(([key]) => key === id)[1] : offer?.quantity ?? shopQuantity(p, id);
  return shopModal(offer ? offerName(offer) : item.name, `<div class="shop-item-head" style="${rarity(item.quality)}">${itemArt(itemId)}<dl>
    <div><dt>品质</dt><dd>${gemQuality[item.quality]}</dd></div><div><dt>数量</dt><dd>${number(quantity)}</dd></div>
    ${context && context !== 'reroll' && context !== 'bag' ? `<div><dt>已持有</dt><dd>${number(shopQuantity(p, itemId))}</dd></div>` : ''}</dl></div>
    <div class="shop-item-body"><h3>道具说明</h3><p>${item.copy}</p><h3>获取途径</h3>
    <ul>${item.sources.map((source) => `<li>${source}</li>`).join('')}</ul></div>
    ${itemId === 'stamina' && context === 'bag' ? `<div class="modal-actions"><button class="primary" data-action="shop-use-stamina" ${disabled(!quantity)}>使用 1 份</button></div>` : ''}`,
  context === 'reroll' ? 'reroll-overlay reroll-material' : '');
}

export function shopOddsView(p, id) {
  const chest = chests[id];
  const { quality: guaranteedQuality, remaining } = chestGuaranteeHint(p, id);
  const rows = chest.odds.map((drop) => {
    if (drop.type === 'outfit') {
      return `<div style="${rarity(OUTFIT_REWARD_QUALITY)}"><dt>${inventoryArt('skin-dusk')}随机时装 ×1</dt><dd>${drop.weight / 100}%</dd></div>`;
    }
    const look = drop.type === 'look' ? chestLooks[drop.id] : undefined;
    const quality = look?.quality ?? drop.quality;
    const label = gemQuality[quality] + (look ? '核心幻形' : '随机宝石');
    return `<div style="${rarity(quality)}"><dt>${look ? lookArt(drop.id) : inventoryArt('gem-' + quality)}${label} ×1</dt><dd>${drop.weight / 100}%</dd></div>`;
  }).join('');
  return shopModal('概率说明', `<div class="shop-odds"><p>${chest.name} · 再抽 ${remaining} 次内必得${guaranteedGemName(guaranteedQuality)}。</p>
    <dl>${rows}</dl><p>以上为基础掉率。连续 ${pityLimit - 1} 抽未获得${guaranteedGemName(chest.guarantee)}时，第 ${pityLimit} 抽触发该品质保底。</p>
    ${id === 'brilliant' ? `<p>保底时抽中外观会额外发放保底宝石。随机时装在 ${outfitList.length} 套中等概率抽取，用于激活或升级同款时装。重复传说核心幻形折算为 500 金币，重复绝世核心幻形折算为 1,000 金币。</p>` : ''}</div>
    <div class="shop-odds-tabs">${Object.entries(chests).map(([key, box]) => `<button class="armory-chip" data-action="shop-odds" data-id="${key}" aria-pressed="${key === id}">${box.name}</button>`).join('')}</div>`);
}

const rewardQuality = ({ type, id, item }) => type === 'outfit' ? OUTFIT_REWARD_QUALITY : item?.quality ?? chestLooks[id].quality;
const chestSparks = Array.from({ length: 14 }, (_, index) => `<i style="--angle:${index * 26 - 70}deg;--distance:${58 + (index * 29) % 108}px;--spark-delay:${index % 5 * 35}ms"></i>`).join('');

export function chestRoomView(p, { id, rewards, opening, skipAnimation }) {
  const cards = [...rewards].sort((left, right) => rewardQuality(left) - rewardQuality(right)).map((reward, index) => {
    const quality = rewardQuality(reward);
    const style = `style="${rarity(quality)};--reward-order:${index}"${quality >= 3 ? ' data-glint' : ''}`;
    if (reward.type === 'gem') {
      const gem = reward.item;
      return `<button class="chest-gem" data-action="shop-reward-gem" data-id="${gem.id}" ${style}
        aria-label="${gemSlot(gem)} · ${itemName(gem)}">${gemArt(gem)}<b aria-hidden="true">1</b></button>`;
    }
    if (reward.type === 'outfit') {
      const [, name] = outfitById.get(reward.id);
      return `<button data-action="shop-look" data-id="${reward.id}" ${style}>${inventoryArt('skin-' + reward.id)}
        <strong>${name}</strong><small>同款材料 ×1</small></button>`;
    }
    const look = chestLooks[reward.id];
    if (reward.duplicate) return `<div ${style}>${itemArt('coins')}<strong>金币 ×${number(reward.duplicate)}</strong><small>重复外观</small></div>`;
    return `<button data-action="shop-look" data-id="${reward.id}" ${style}>${lookArt(reward.id)}<strong>${look.name}</strong><small>已解锁</small></button>`;
  });
  const art = (part = '') => asset(`inventory/shop-${id}${part}.webp`);
  const waiting = opening ? ' inert' : '';
  return `<div class="chest-room chest-room-${id}${opening ? ' is-opening' : ''}">
    <div class="chamber-architecture" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <header class="chest-room-header">${shopWallet(p, ['diamonds', 'brilliantKeys', 'standardKeys'], true)}<h1 tabindex="-1" data-action="shop-room-heading">${chests[id].name}</h1></header>
    <section class="chest-stage" aria-label="抽奖结果">
      <div class="shop-results ${rewards.length === 1 ? 'shop-result-one' : ''}"${waiting}>${cards.join('')}</div>
      <div class="chest-platform" aria-hidden="true"><div class="chest-sprite">
        <img class="chest-closed" src="${art()}" alt="" width="370" height="237" draggable="false"${opening ? '' : ' hidden'}>
        <div class="chest-opened"><img class="chest-lid" src="${art('-lid')}" alt="" width="370" height="300" draggable="false">
          <img src="${art('-open')}" alt="" width="370" height="300" draggable="false"></div>
        <i class="chest-beam"></i><i class="chest-flare"></i><div class="chest-sparks">${chestSparks}</div>
      </div></div>
      <button class="chest-skip" data-action="shop-skip" aria-label="跳过开箱动画"${opening ? '' : ' hidden'}></button>
    </section>
    <div class="shop-draw-actions chest-room-actions"${waiting}>${drawButtons(p, id)}</div>
    <footer class="chest-room-footer"><button class="shop-back" data-action="shop-back" aria-label="返回商城">${icon('back')}</button><button class="chest-animation-toggle" data-action="shop-toggle-animation" aria-label="开箱动画跳过设置" aria-pressed="${!!skipAnimation}"><span aria-hidden="true"></span>跳过开箱动画</button></footer>
  </div>`;
}

export function shopGemPeekView(gem) {
  const quality = gemQuality[gem.quality];
  const slot = gemSlot(gem);
  return shopModal(`${slot} · ${itemName(gem)}`, `<div class="shop-gem-summary" style="${rarity(gem.quality)}">${gemArt(gem)}<dl>
    <div><dt>部位</dt><dd>${slot}</dd></div><div><dt>品质</dt><dd>${quality}</dd></div><div><dt>数量</dt><dd>1</dd></div>
  </dl></div><div class="shop-gem-effects"><h3>宝石效果</h3>${gem.affixes.map((affix) => `<p>${gemAffixText(affix)}</p>`).join('')}</div>`, 'shop-gem-peek');
}
