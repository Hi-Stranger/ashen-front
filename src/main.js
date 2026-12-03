import './style.css';
import './mobile-ui.css';
import './hangar.css';
import './portrait.css';
import './tabletop.css';
import './workshop.css';
import './armory.css';
import './shop.css';
import { stages, campaign, progression, skillById } from './config.js';
import { RIFLE_LEVEL_CAP, rifleNodeAt } from './rifle-tree.js';
import { activeSkin, canUseLook, equipmentAction, openProfile, recordBattle, research, stats } from './profile.js';
import { chestLooks, coreLooks, outfitList } from './appearances.js';
import { gemAffixKey, gemAffixText } from './gems.js';
import { buySupply, fuseItems, fusionPlan, gemAction, switchLoadout, tuneCore } from './armory.js';
import { Battle } from './battle.js';
import { gameAudio } from './audio.js';
import { archiveView, battlefield, campaignView, choicesView, clock, commandBackdrop, damageView, deploymentView, header, icon,
  itemView, loadoutView, modal, overviewView, researchView, resultView, routeView, skillArt } from './views.js';
import { appearanceView, characterView, coreView, fusionView, gemDetailView, gemTargetsView, rerollView,
  tuneView, wishListView, workbenchView, rifleTreeView } from './armory-view.js';
import { claimLevelPack, claimShopOffer, drawChest, shopItems, shopOffers } from './shop.js';
import { chestRoomView, shopConfirmView, shopGemPeekView, shopItemView, shopOddsView, shopRefreshClock, storeView } from './shop-view.js';

const app = document.querySelector('#app');
const profile = openProfile();
const audio = gameAudio();
let page = 'campaign';
let selected = profile.data.unlocked;
let archiveTab = 'achievements';
let shopTab = 'resources';
let shopRefreshTimer;
let chestRoom;
let bagTab = 'gems';
const bagFilter = { open: false, slot: 'all', quality: new Set() };
let forgeId;
let forgeMode = 'enhance';
let pendingFusion;
let pendingWishes;
let arena;
let run;
let hud;
let outcome;
let loading = false;
let screen = '';
let modalInvoker;
let toastTimer;
let noticeTimer;
let accumulator = 0;
let damageFilter = 'all';
let damageMarkup = '';
let rangeSkill;

function renderHome(focusAction, focusId, focusMethod) {
  clearInterval(shopRefreshTimer);
  const p = profile.data;
  const stage = stages[selected - 1] ?? stages[0];
  const bagScroll = app.querySelector('.bag-content')?.scrollTop;
  const forgeScroll = app.querySelector('.forge-tray')?.scrollLeft;
  const view = {
    campaign: () => campaignView(p, stage),
    equipment: () => characterView(p, bagTab, bagFilter),
    workbench: () => workbenchView(p, p.gear.find(({ id }) => id === forgeId), forgeMode),
    store: () => storeView(p, shopTab),
    chest: () => chestRoomView(p, chestRoom),
    core: () => coreView(p),
    rifle: () => rifleTreeView(p),
    research: () => researchView(p),
    archive: () => archiveView(p, archiveTab),
  };
  app.dataset.page = page;
  app.innerHTML = `${page === 'chest' ? '' : header(page, p)}<main class="base-content page-${page}">${view[page]()}</main>
    ${page === 'chest' ? '' : `<div class="command-backdrop backdrop-${page}" style="--cover: url('${commandBackdrop(page)}')" aria-hidden="true"></div>`}
    <div id="dialog-host"></div><div class="toast" role="status" hidden></div>`;
  const refresh = app.querySelector('#shop-refresh');
  if (page === 'store' && (shopTab === 'resources' || refresh)) {
    const day = new Date().toDateString();
    shopRefreshTimer = setInterval(() => {
      const now = new Date();
      if (!screen && now.toDateString() !== day) renderHome();
      else if (refresh) refresh.textContent = shopRefreshClock(now);
    }, 1000);
  }
  if (bagScroll !== undefined) app.querySelector('.bag-content')?.scrollTo(0, bagScroll);
  if (forgeScroll !== undefined) app.querySelector('.forge-tray')?.scrollTo(forgeScroll, 0);
  if (page === 'rifle') {
    const track = app.querySelector('.rifle-track-scroll');
    const index = focusAction === 'rifle-upgrade' ? p.rifleLevel - 1 : Math.min(p.rifleLevel, RIFLE_LEVEL_CAP - 1);
    const node = track.querySelector(`[data-id="${index}"]`);
    track.scrollTop = node.offsetTop - track.clientHeight / 2 + node.offsetHeight / 2;
  }
  if (focusAction) {
    const buttons = app.querySelectorAll(`[data-action="${focusAction}"]`);
    [...buttons].find((button) => (focusId ? button.dataset.id === focusId : !button.classList.contains('brand'))
      && (!focusMethod || button.dataset.method === focusMethod))?.focus({ preventScroll: true });
  }
}

function showDialog(markup, name) {
  const host = document.querySelector('#dialog-host');
  if (!screen) modalInvoker = document.activeElement;
  host.innerHTML = markup;
  screen = name;
  host.firstElementChild.showModal();
}

function closeDialog(restoreFocus = true) {
  const host = document.querySelector('#dialog-host');
  host?.firstElementChild?.close();
  host?.replaceChildren();
  screen = '';
  if (restoreFocus && modalInvoker?.isConnected) modalInvoker.focus({ preventScroll: true });
  modalInvoker = undefined;
}

function notify(message) {
  let target = document.querySelector('dialog .modal-toast');
  const dialog = document.querySelector('dialog .modal-content');
  if (dialog && !target) {
    target = document.createElement('div');
    target.className = 'modal-toast';
    target.setAttribute('role', 'status');
    dialog.append(target);
  }
  target ??= document.querySelector('.toast');
  if (!target) return;
  clearTimeout(toastTimer);
  target.textContent = message;
  target.hidden = false;
  toastTimer = setTimeout(() => { target.hidden = true; }, 2300);
}

function transaction(action, onSuccess, message) {
  const result = profile.change(action);
  if (result.error) return notify(result.error);
  onSuccess?.();
  if (!result.saved) return notify('浏览器无法写入存档，进度仅保留在当前页面。');
  if (message) notify(message);
}

function changePage(next, focusAction = next) {
  if (next !== 'equipment') bagFilter.open = false;
  if (page === 'chest' && next !== 'chest') chestRoom = undefined;
  page = next;
  closeDialog(false);
  renderHome(focusAction);
  window.scrollTo(0, 0);
}

function showRoute() {
  showDialog(routeView(profile.data, stages[selected - 1]), 'route');
}

function selectMission(id, action) {
  selected = id;
  closeDialog(false);
  renderHome('route');
  showRoute();
  app.querySelector(`dialog [data-action="${action}"][aria-pressed="true"]`)?.focus({ preventScroll: true });
}

const hudIds = ['side-kills', 'wave', 'timer', 'wave-bar', 'hp-value', 'hp-bar', 'lv-value', 'xp-value', 'xp-bar',
  'boss-hud', 'boss-name', 'boss-hp', 'run-skills', 'battle-notice', 'speed-button', 'damage-button', 'damage-panel', 'damage-values',
  'range-preview', 'range-name'];

function syncHUD(full = false) {
  if (!hud) return;
  hud['side-kills'].textContent = run.kills;
  hud.wave.textContent = `波次 ${run.wave + 1} / ${run.stage.waves.length}`;
  hud['wave-bar'].max = run.waveSpawnCount;
  hud['wave-bar'].value = run.spawnIndex;
  hud.timer.textContent = clock(run.time);
  hud['hp-value'].textContent = `${run.hp} / ${run.maxHP}`;
  hud['hp-bar'].max = run.maxHP;
  hud['hp-bar'].value = run.hp;
  hud['lv-value'].textContent = `Lv. ${run.level}`;
  hud['xp-value'].textContent = `${run.xp} / ${run.xpTarget}`;
  hud['xp-bar'].max = run.xpTarget;
  hud['xp-bar'].value = run.xp;
  const boss = run.enemies.find((enemy) => enemy.spec.rank === 'boss' && enemy.hp > 0);
  hud['boss-hud'].hidden = !boss;
  if (boss) {
    hud['boss-hud'].dataset.wave = boss.waveIndex + 1;
    hud['boss-name'].textContent = `第 ${boss.waveIndex + 1} 波 · ${boss.spec.name}`;
    hud['boss-hp'].max = boss.maxHP;
    hud['boss-hp'].value = boss.hp;
  }
  if (full) hud['run-skills'].innerHTML = loadoutView(run);
  for (const socket of hud['run-skills'].querySelectorAll('button')) {
    const { cooldown, cycle } = run.loadout[socket.dataset.id];
    socket.style.setProperty('--charge', 1 - Math.min(1, cooldown / (cycle || 1)));
    socket.classList.toggle('awaiting-target', cooldown <= 0);
    socket.setAttribute('aria-pressed', String(socket.dataset.id === rangeSkill));
  }
  if (!hud['damage-panel'].hidden) syncDamage();
}

function toggleRange(id) {
  if (loading || !run || screen || run.state !== 'playing') return;
  rangeSkill = rangeSkill === id ? undefined : id;
  arena.previewRange(rangeSkill);
  hud['range-preview'].hidden = !rangeSkill;
  if (rangeSkill) hud['range-name'].textContent = `${skillById[rangeSkill].name} · 有效范围`;
  syncHUD();
}

function syncDamage() {
  const markup = damageView(run, damageFilter);
  if (damageMarkup !== markup) {
    damageMarkup = markup;
    hud['damage-values'].innerHTML = markup;
  }
}

function toggleDamage() {
  const panel = hud['damage-panel'];
  panel.hidden = !panel.hidden;
  hud['damage-button'].setAttribute('aria-expanded', String(!panel.hidden));
  if (panel.hidden) hud['damage-button'].focus({ preventScroll: true });
  else syncDamage();
}

function showOverview(tab, skill) {
  if (loading || !run || (run.state !== 'playing' && screen !== 'overview')) return;
  run.pause();
  showDialog(overviewView(run, tab, skill), 'overview');
  const dialog = document.querySelector('dialog[open]');
  dialog.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  if (skill) dialog.querySelector(`[data-skill="${skill}"]`)?.scrollIntoView({ block: 'nearest' });
}

function notice(message) {
  clearTimeout(noticeTimer);
  const node = hud['battle-notice'];
  node.textContent = message;
  node.classList.add('visible');
  noticeTimer = setTimeout(() => node.classList.remove('visible'), 2200);
}

function tick(dt, updateHUD) {
  if (run.state === 'playing') {
    accumulator += dt * profile.data.speed;
    while (accumulator >= 1 / 60 && run.state === 'playing') {
      run.step(1 / 60);
      accumulator -= 1 / 60;
    }
  } else accumulator = 0;
  const boss = run.events.findLast((event) => event.kind === 'boss');
  const nextWave = run.events.findLast((event) => event.kind === 'wave');
  if (updateHUD || boss || nextWave) syncHUD();
  if (boss) notice(`第 ${boss.wave} 波首领出现 · ${boss.name}`);
  else if (nextWave) {
    const wave = run.stage.waves[nextWave.wave - 1];
    notice(wave.boss ? `第 ${nextWave.wave} 波 · 首领来袭` : `第 ${nextWave.wave} 波尸潮`);
  }
  if (run.state === 'selecting' && screen !== 'choices') {
    syncHUD(true);
    showDialog(choicesView(run), 'choices');
  }
  if (!outcome && (run.state === 'won' || run.state === 'lost')) {
    syncHUD();
    const saved = profile.change((p) => { outcome = recordBattle(p, run.stage, run); });
    showDialog(resultView(run, outcome, profile.data.cleared[run.stage.id] ?? 0), 'result');
    if (!saved.saved) notify('浏览器无法写入存档，进度仅保留在当前页面。');
  }
}

async function launch(stage) {
  if (loading || stage.id > profile.data.unlocked) return;
  audio.unlock();
  loading = true;
  closeDialog(false);
  arena?.destroy();
  arena = undefined;
  selected = stage.id;
  const seed = new Uint32Array(1);
  crypto.getRandomValues(seed);
  run = new Battle(stage, stats(profile.data), seed[0]);
  rangeSkill = undefined;
  outcome = undefined;
  accumulator = 0;
  damageFilter = 'all';
  damageMarkup = '';
  delete app.dataset.page;
  app.innerHTML = `<main class="combat-main" inert>${battlefield(stage, profile.data)}</main>${deploymentView(stage, profile.data)}
    <div id="dialog-host"></div><div class="toast" role="status" hidden></div>`;
  window.scrollTo(0, 0);
  hud = Object.fromEntries(hudIds.map((id) => [id, document.getElementById(id)]));
  syncHUD(true);
  notice('正在部署防线');
  try {
    const { createArena } = await import('./arena.js');
    const host = document.querySelector('#arena');
    arena = await createArena(host, run, activeSkin(profile.data), tick, (effect) => {
      if (!profile.data.muted) audio.play(effect);
    });
    host.dataset.renderer = arena.renderer;
    host.dataset.seed = String(run.seed);
    app.querySelector('.deployment-screen').remove();
    app.querySelector('.combat-main').inert = false;
    notice('第 1 波尸潮');
  } catch (error) {
    console.error(error);
    endBattle();
    notify('初始化战场失败，请刷新页面后重试。');
  } finally {
    loading = false;
  }
}

async function launchSkillLab() {
  if (loading || run) return;
  closeDialog(false);
  audio.unlock();
  loading = true;
  try {
    const { openSkillLab } = await import('./skill-lab.js');
    delete app.dataset.page;
    await openSkillLab(app, activeSkin(profile.data), (effect) => {
      if (!profile.data.muted) audio.play(effect);
    }, () => changePage(page));
  } catch (error) {
    console.error(error);
    changePage(page);
    notify('初始化技能调试场失败，请重试。');
  } finally {
    loading = false;
  }
}

function pause() {
  if (loading || run?.state !== 'playing') return;
  run.pause();
  showDialog(modal('战斗已暂停', `<p class="modal-note">${run.stage.name} · 第 ${run.wave + 1} 波 · ${clock(run.time)}</p>
    <div class="modal-actions"><button class="secondary" data-action="abandon">${icon('back')} 退出行动</button>
    <button class="primary" data-action="resume">${icon('play')} 继续防守</button></div>`), 'pause');
}

function resume() {
  run?.resume();
  closeDialog();
}

function choose(id) {
  if (run?.state !== 'selecting') return;
  run.choose(Number(id));
  closeDialog(false);
  syncHUD(true);
}

function endBattle() {
  clearTimeout(noticeTimer);
  arena?.destroy();
  arena = undefined;
  run = undefined;
  hud = undefined;
  page = 'campaign';
  closeDialog(false);
  renderHome();
  window.scrollTo(0, 0);
}

function presentItem(action, id) {
  const item = (action === 'gem' ? profile.data.gems : profile.data.gear).find((entry) => entry.id === id);
  if (item) showDialog(action === 'gem' ? gemDetailView(profile.data, item) : itemView(profile.data, item), action);
}

function refreshItem(action, id) {
  const source = modalInvoker?.dataset;
  closeDialog(false);
  renderHome(source?.action ?? action, source?.id ?? id);
  presentItem(action, id);
}

function setBagTab(tab) {
  bagTab = tab;
  bagFilter.slot = 'all';
  bagFilter.quality.clear();
  bagFilter.open = false;
}

function previewFusion(gem, id) {
  const plan = fusionPlan(profile.data, gem, id);
  if (!plan.length) return notify('需要三件同品质、同部位的闲置物品');
  pendingFusion = { gem, id, preview: new Set(plan.flat().map((item) => item.id)) };
  showDialog(fusionView(plan, gem), 'fusion');
}

function returnToShop() {
  const { id, origin } = chestRoom;
  chestRoom = undefined;
  page = 'store';
  closeDialog(false);
  renderHome('shop-draw', id, origin.method === 'free' ? 'single' : origin.method);
  window.scrollTo(0, origin.scroll);
}

function shopClick(button) {
  const { action, id, method, context, stage } = button.dataset;
  if (!action.startsWith('shop-')) return false;
  const p = profile.data;
  if (action === 'shop-item') showDialog(shopItemView(p, id, context, stage), 'shop-item');
  else if (action === 'shop-tab') {
    shopTab = id;
    renderHome(action, id);
    window.scrollTo(0, 0);
  } else if (action === 'shop-odds') showDialog(shopOddsView(p, id), action);
  else if (action === 'shop-back' && page === 'chest') returnToShop();
  else if (action === 'shop-reward-gem' && page === 'chest') {
    const reward = chestRoom.rewards.find(({ item }) => item?.id === id);
    if (reward) showDialog(shopGemPeekView(reward.item), 'shop-gem-peek');
  }
  else if (action === 'shop-look') {
    const core = chestLooks[id].type === 'core';
    changePage(core ? 'core' : 'equipment');
    showDialog(appearanceView(p, core), core ? 'core-skins' : 'outfits');
  } else if (action === 'shop-pack' || action === 'shop-offer') {
    showDialog(shopConfirmView(p, action, id), 'shop-confirm');
  } else if (action === 'shop-draw') {
    const opened = page === 'chest';
    const origin = opened ? chestRoom.origin : { method, scroll: window.scrollY };
    let rewards;
    transaction((next) => { rewards = drawChest(next, id, method); return rewards; }, () => {
      chestRoom = { id, rewards, origin };
      if (opened) renderHome('shop-draw', id, method);
      else changePage('chest', 'shop-room-heading');
    });
  } else if (screen === 'shop-confirm' && (action === 'shop-pack-confirm' || action === 'shop-offer-confirm')) {
    const pack = action === 'shop-pack-confirm';
    let quantity;
    transaction((next) => pack ? claimLevelPack(next, id) : (quantity = claimShopOffer(next, id)), () => {
      closeDialog(false);
      renderHome(pack ? undefined : 'shop-offer', id);
      if (pack) app.querySelector('#shop-label-pack')?.focus({ preventScroll: true });
      notify(pack ? '礼包已发放' : `${shopItems[shopOffers[id].item].name} ×${quantity.toLocaleString('zh-CN')} 已领取`);
    });
  }
  return true;
}

function armoryClick(button) {
  const { action, id, target, index } = button.dataset;
  const p = profile.data;
  const armoryDialog = (title, body, name) => showDialog(modal(title, body, { className: 'armory-modal' }), name);
  if (action === 'rifle-upgrade') {
    transaction((next) => {
      if (next.rifleLevel >= RIFLE_LEVEL_CAP) return '已达最高等级';
      if (next.chips < 1) return '核心芯片不足';
      next.chips -= 1;
      next.rifleLevel += 1;
    }, () => renderHome('rifle-upgrade'), '升级成功，已点亮节点');
    return true;
  }
  if (action === 'rifle-back') {
    changePage('equipment', 'rifle-info');
    return true;
  }
  if (action === 'rifle-node') {
    const index = Number(id);
    const node = rifleNodeAt(index);
    const status = index < p.rifleLevel ? (node.id ? '已加入局内词条池' : '属性已生效') : `枪械达到 ${index + 1} 级时解锁`;
    armoryDialog(node.name, `<div class="rifle-node-detail"><span>${icon(node.icon)}</span><p>${node.text}</p><small>${status}</small></div>`, action);
    return true;
  }
  if (action === 'bag-tab' || action === 'empty-slot') {
    setBagTab(action === 'empty-slot' ? 'gear' : id);
    if (action === 'empty-slot') bagFilter.slot = id;
    renderHome('bag-tab', bagTab);
    app.querySelector('.bag-content').scrollTop = 0;
    return true;
  }
  if (action.startsWith('filter-')) {
    if (action === 'filter-toggle') bagFilter.open = !bagFilter.open;
    if (action === 'filter-slot' || action === 'filter-reset') bagFilter.slot = id ?? 'all';
    if (action === 'filter-quality' || action === 'filter-reset') {
      if (!id || id === 'all') bagFilter.quality.clear();
      else if (!bagFilter.quality.delete(Number(id))) bagFilter.quality.add(Number(id));
    }
    renderHome(action, id);
    app.querySelector('.bag-content').scrollTop = 0;
    return true;
  }
  if (action === 'workbench-open') {
    forgeId = id ?? Object.values(p.equipped)[0] ?? p.gear[0]?.id;
    if (page !== 'workbench') forgeMode = 'enhance';
    if (p.gear.some((item) => item.id === forgeId)) {
      if (page === 'workbench') renderHome(action, forgeId);
      else changePage('workbench', 'workbench-back');
      app.querySelector('.forge-tray .marked')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    return true;
  }
  if (action === 'workbench-back') {
    changePage('equipment', 'workbench-open');
    return true;
  }
  if (action === 'workbench-mode') {
    forgeMode = id;
    renderHome(action, id);
    return true;
  }
  if (['enhance', 'enhance-all', 'promote'].includes(action)) {
    transaction((next) => equipmentAction(next, action, id), () => renderHome(action, id), action === 'promote' ? '装备已升品' : '装备已强化');
    return true;
  }
  if (action === 'batch-fusion' || action === 'single-fusion') {
    previewFusion(screen === 'gem' || (action === 'batch-fusion' && bagTab === 'gems'), id);
    return true;
  }
  if (action === 'confirm-fusion' && screen === 'fusion') {
    const { gem, id: anchor, preview } = pendingFusion;
    transaction((next) => fuseItems(next, gem, anchor, preview), () => {
      closeDialog(false);
      renderHome('batch-fusion');
    }, '合成完成');
    return true;
  }
  if (action.startsWith('gem-wishes')) {
    const gem = p.gems.find((item) => item.id === id);
    if (!gem) return true;
    if (action === 'gem-wishes') {
      pendingWishes = new Set(p.gemWishes);
      showDialog(wishListView(gem, pendingWishes), 'gem-wishes');
    } else if (screen === 'gem-wishes' && action === 'gem-wishes-reset') {
      pendingWishes.clear();
      showDialog(wishListView(gem, pendingWishes), 'gem-wishes');
    } else if (screen === 'gem-wishes') {
      transaction((next) => { next.gemWishes = [...pendingWishes]; }, () => showDialog(rerollView(profile.data, gem), 'reroll'));
    }
    return true;
  }
  if (['gem-targets', 'reroll-preview', 'gem-lock', 'gem-reroll', 'gem-refresh', 'gem-socket', 'gem-remove'].includes(action)) {
    const gem = p.gems.find((item) => item.id === id);
    if (!gem) return true;
    if (action === 'gem-targets') showDialog(gemTargetsView(p, gem), 'gem-targets');
    else if (action === 'reroll-preview') showDialog(rerollView(p, gem), 'reroll');
    else transaction((next) => action === 'gem-remove'
      ? equipmentAction(next, 'unsocket', target, undefined, Number(index))
      : gemAction(next, action, id, target, Number(index)), () => {
      refreshItem('gem', id);
      const messages = { 'gem-lock': gem.locked ? '宝石已解锁' : '宝石已锁定', 'gem-reroll': '词条已更新', 'gem-refresh': '技能词条已更新',
        'gem-socket': '宝石已镶嵌', 'gem-remove': '宝石已拆卸' };
      const rolled = profile.data.gems.find((item) => item.id === id)?.affixes[0];
      const matched = (action === 'gem-reroll' || action === 'gem-refresh') && rolled && p.gemWishes.includes(gemAffixKey(rolled));
      notify(matched ? `洗出关注词条 · ${gemAffixText(rolled)}` : messages[action]);
    });
    return true;
  }
  if (action === 'core-skill' || action === 'core-tune') {
    if (action === 'core-skill') showDialog(tuneView(p, id), 'core-tune');
    else transaction((next) => tuneCore(next, id), () => {
      closeDialog(false);
      renderHome('core-skill', id);
      showDialog(tuneView(profile.data, id), 'core-tune');
    }, '核心已升级');
    return true;
  }
  if (action === 'outfits' || action === 'core-skins') {
    showDialog(appearanceView(p, action === 'core-skins'), action);
    return true;
  }
  if (action === 'core-skin') {
    transaction((next) => {
      const look = coreLooks.find(([key]) => key === id);
      if (!look || !canUseLook(next, id, look[2])) return '幻形尚未解锁';
      next.coreSkin = id;
    }, () => {
      closeDialog(false);
      renderHome('core-skins');
      showDialog(appearanceView(profile.data, true), 'core-skins');
    }, '核心幻形已更换');
    return true;
  }
  if (action === 'buy-supply') {
    transaction((next) => buySupply(next, id), () => renderHome(action, id), id === 'starter' ? '新兵补给已领取' : '补给已领取');
    return true;
  }
  if (action === 'loadouts') {
    const other = p.reserve;
    armoryDialog('装备方案', `<div class="armory-options">${[0, 1].map((index) => `<button class="armory-option"
      data-action="switch-loadout" data-id="${index}" ${index === p.loadout ? 'disabled' : ''}>${icon('shield')}<span><strong>方案 ${index + 1}</strong>
      <small>${index === p.loadout ? '使用中' : Object.keys(other).length + ' / 6 件已装备'}</small></span></button>`).join('')}</div>`, action);
    return true;
  }
  if (action === 'switch-loadout') {
    transaction(switchLoadout, () => { closeDialog(false); renderHome('loadouts'); }, '已切换装备方案');
    return true;
  }
  if (action === 'core-info') armoryDialog('核心加成', '<p class="armory-note">每次校准提升对应技能 4% 伤害和全局 1% 暴击伤害。基地中的反应核心设施也会提高全局暴击伤害。</p>', action);
  else if (action === 'rifle-info') {
    changePage('rifle', 'rifle-back');
  } else if (action === 'character-stats') {
    const { power, crit, health, critDamage, area } = stats(p);
    armoryDialog('角色属性', `<div class="character-stats">${[['伤害加成', power], ['防线生命加成', health], ['暴击率', crit], ['暴击额外伤害', critDamage], ['范围加成', area]]
      .map(([name, value]) => `<p>${name}<b>${(value * 100).toFixed(1)}%</b></p>`).join('')}</div>`, action);
  } else return false;
  return true;
}

function guide() {
  showDialog(modal('新兵手册', `<div class="guide-steps">
    <div>${icon('target')}<p><strong>守住防线</strong><span>侦察兵会自动攻击，清理所有波次与首领即获胜。</span></p></div>
    <div>${icon('zap')}<p><strong>战中强化</strong><span>升级时点击强化或按 1、2、3。热能对减速目标、电弧对灼烧目标造成额外伤害。</span></p></div>
    <div>${icon('shield')}<p><strong>整备基地</strong><span>回收的装备和宝石可在角色页使用，合金可用于提升基地设施。</span></p></div>
    <div>${icon('pause')}<p><strong>控制战斗</strong><span>按 Esc 暂停或继续。使用左侧倍率按钮切换 1×、1.5×、2×。</span></p></div></div>
    <div class="modal-actions"><button class="primary" data-action="close">明白</button></div>`), 'guide');
}

function settings() {
  const p = profile.data;
  showDialog(modal('游戏设置', `<div class="setting-row"><span>${icon(p.muted ? 'mute' : 'sound')} 战斗音效</span><button class="toggle" data-action="sound" role="switch" aria-label="战斗音效" aria-checked="${!p.muted}"></button></div>
    <div class="setting-row"><span>${icon('clock')} 默认战斗速度</span><div class="speed-options">${[1,1.5,2].map((speed) => `<button class="secondary ${p.speed === speed ? 'current' : ''}" data-action="default-speed" data-id="${speed}" aria-pressed="${p.speed === speed}">${speed}×</button>`).join('')}</div></div>
    <div class="setting-row"><span>${icon('shield')} 本地进度</span><div class="setting-actions">
      <button class="secondary" data-action="download-save">导出存档</button>
      <button class="secondary reset-save-button" data-action="reset-save">重置存档</button></div></div>
    <div class="setting-row"><span>${icon('target')} 训练靶场</span><button class="secondary" data-action="skill-lab">技能调试</button></div>
    ${window.chrome?.webview ? `<div class="modal-actions"><button class="secondary" data-action="quit-game">退出游戏</button></div>` : ''}
    <p class="modal-note">进度保存在本机。战斗中途退出时取消本次结算。</p>`), 'settings');
}

function confirmResetSave() {
  showDialog(modal('重置存档？', `<p class="modal-note">这会清除本机的关卡进度、装备、宝石及商城领取记录，随后从初始存档重新开始。确认后无法撤销。</p>
    <div class="modal-actions"><button class="secondary" data-action="settings" autofocus>取消</button>
      <button class="secondary reset-save-button" data-action="confirm-reset-save">确认重置</button></div>`), 'reset-save');
}

function saveDownload() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(profile.data, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'ashen-front-save.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

app.addEventListener('click', (event) => {
  if (screen === 'shop-gem-peek' && event.target instanceof HTMLDialogElement) return closeDialog();
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const { action, id } = button.dataset;
  if (action === 'skill-lab') return void launchSkillLab();
  if (action === 'route') return showRoute();
  if (action === 'cycle-stage') {
    selected += Number(id);
    return renderHome(action, id);
  }
  if (action === 'quit-game') return window.chrome?.webview?.postMessage('quit-game');
  if (['campaign', 'equipment', 'core', 'store', 'research', 'archive'].includes(action)) return changePage(action);
  if (action === 'close') return screen === 'pause' || screen === 'exit' ? resume() : closeDialog();
  if (shopClick(button)) return;
  if (armoryClick(button)) return;
  if (action === 'region') {
    const region = campaign.find((sector) => sector.code === id);
    const unfinished = region.stages.find((stage) => !profile.data.cleared[stage.id]);
    return selectMission(unfinished?.id ?? region.stages[0].id, action);
  }
  if (action === 'stage') {
    return selectMission(Number(id), action);
  }
  if (action === 'launch') return void launch(stages[selected - 1]);
  if (action === 'next') return void launch(stages[run.stage.id]);
  if (action === 'retry') return void launch(run.stage);
  if (action === 'pause') return pause();
  if (action === 'resume') return resume();
  if (action === 'overview') return showOverview(id);
  if (action === 'skill-detail') return toggleRange(id);
  if (action === 'range-details' && rangeSkill) return showOverview('skills', rangeSkill);
  if (action === 'damage-panel') return toggleDamage();
  if (action === 'damage-filter') {
    damageFilter = id;
    for (const filter of hud['damage-panel'].querySelectorAll('[data-action="damage-filter"]')) {
      filter.setAttribute('aria-pressed', String(filter === button));
    }
    return syncDamage();
  }
  if (action === 'choose') return choose(id);
  if (action === 'return' || action === 'confirm-exit') return endBattle();
  if (action === 'abandon') return showDialog(modal('退出当前行动？', `<p class="modal-note">本局的经验和战利品会丢失。</p>
    <div class="modal-actions"><button class="secondary" data-action="resume">继续防守</button><button class="primary" data-action="confirm-exit">确认退出</button></div>`), 'exit');
  if (action === 'speed') {
    return transaction((p) => { p.speed = p.speed === 1 ? 1.5 : p.speed === 1.5 ? 2 : 1; },
      () => { hud['speed-button'].textContent = `${profile.data.speed}×`; });
  }
  if (action === 'guide') return guide();
  if (action === 'settings') return settings();
  if (action === 'download-save') return saveDownload();
  if (action === 'reset-save' && screen === 'settings') return confirmResetSave();
  if (action === 'confirm-reset-save' && screen === 'reset-save') {
    if (!profile.clearSave()) return notify('无法清除本地存档，请检查浏览器存储权限。');
    return window.location.reload();
  }
  if (action === 'sound') return transaction((p) => { p.muted = !p.muted; }, () => {
    button.setAttribute('aria-checked', String(!profile.data.muted));
    button.previousElementSibling.innerHTML = `${icon(profile.data.muted ? 'mute' : 'sound')} 战斗音效`;
  });
  if (action === 'default-speed') return transaction((p) => { p.speed = Number(id); }, settings);
  if (action === 'archive-tab') {
    archiveTab = id;
    return renderHome(action, id);
  }
  if (action === 'upgrade') return transaction((p) => research(p, id), () => renderHome(action, id), '设施已升级');
  if (action === 'skin') return transaction((p) => {
    const look = outfitList.find(([key]) => key === id);
    if (!look || !canUseLook(p, id, look[3])) return '时装尚未解锁';
    p.skin = id;
  }, () => {
    const opened = screen === 'outfits';
    closeDialog(false);
    renderHome(opened ? 'outfits' : action, opened ? undefined : id);
    if (opened) showDialog(appearanceView(profile.data, false), 'outfits');
  }, '时装已更换');
  if (action === 'claim') return transaction((p) => {
    const [, , , stat, total, reward] = progression.achievements.find(([key]) => key === id);
    const value = stat === 'cleared' ? Object.keys(p.cleared).length : p[stat];
    if (p.claimed.includes(id) || value < total) return '领取条件尚未满足';
    p.claimed.push(id);
    p.scrap += reward;
  }, () => renderHome(action, id), '奖励已领取');
  if (action === 'item' || action === 'gem') return presentItem(action, id);
  if (action === 'gem-pick') {
    for (const option of button.parentElement.children) option.setAttribute('aria-pressed', String(option === button));
    return;
  }
  if (action === 'confirm-salvage') return showDialog(modal('分解装备？', `<p class="modal-note">分解后可获得合金和强化零件，已镶嵌宝石会退回背包。</p>
    <div class="modal-actions"><button class="secondary" data-action="item" data-id="${id}">取消</button><button class="primary" data-action="salvage" data-id="${id}">确认分解</button></div>`), 'salvage');
  if (['equip', 'salvage', 'socket', 'unsocket'].includes(action)) {
    const gem = document.querySelector('.gem-option[aria-pressed="true"]')?.dataset.id;
    return transaction((p) => equipmentAction(p, action, id, gem, button.dataset.index === undefined ? undefined : Number(button.dataset.index)), () => {
      if (action !== 'salvage') return refreshItem('item', id);
      closeDialog(false);
      renderHome('bag-tab', bagTab);
    }, '仓库已更新');
  }
});

app.addEventListener('cancel', (event) => {
  if (!screen) return;
  event.preventDefault();
  if (screen === 'reset-save') return settings();
  if (screen === 'choices' || screen === 'result') return;
  if (screen === 'pause' || screen === 'exit' || screen === 'overview') return resume();
  closeDialog();
}, true);

app.addEventListener('change', (event) => {
  const input = event.target;
  if (screen !== 'gem-wishes' || input.name !== 'gem-wish') return;
  if (!input.checked) pendingWishes.delete(input.value);
  else if (pendingWishes.size < 20) pendingWishes.add(input.value);
  else {
    input.checked = false;
    return notify('最多可关注 20 条词条');
  }
  app.querySelector('#gem-wish-count').textContent = `${pendingWishes.size}/20`;
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'F11' && window.chrome?.webview) {
    event.preventDefault();
    if (!event.repeat) window.chrome.webview.postMessage('toggle-fullscreen');
    return;
  }
  if (!event.repeat && event.key === 'Escape' && page === 'chest' && !screen) {
    event.preventDefault();
    return returnToShop();
  }
  if (event.repeat || !run) return;
  if (event.key === 'Escape' && !screen) {
    event.preventDefault();
    if (rangeSkill) toggleRange(rangeSkill);
    else pause();
  }
  if (screen === 'choices' && ['1','2','3'].includes(event.key)) {
    event.preventDefault();
    choose(Number(event.key) - 1);
  }
});

renderHome();
