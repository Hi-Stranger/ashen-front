import './style.css';
import './mobile-ui.css';
import './hangar.css';
import './portrait.css';
import './tabletop.css';
import './workshop.css';
import './armory.css';
import './shop.css';
import './reroll.css';
import './outfits.css';
import { stages, campaign, MAINLINE_NORMAL, progression, seededRandom, skillById } from './config.js';
import { activateRifleNode, RIFLE_LEVEL_CAP, rifleNodeAt } from './rifle-tree.js';
import { activeSkin, advanceOutfit, BATTLE_CHANGED, canUseLook, equipmentAction, firstOpenSocket, openProfile, outfitStars, PROFILE_KEY, recordBattle, research, socketIds, stats } from './profile.js';
import { staminaState, STAMINA_BATTLE_COST, STAMINA_CAP, STAMINA_SHORTAGE, useStaminaMaterial } from './stamina.js';
import { chestLooks, coreLooks, outfitById } from './appearances.js';
import { gemAffixKey, gemAffixText, isRareGem } from './gems.js';
import { buySupply, fuseItems, fusionPlan, gemAction, gemSocketTargets, switchLoadout, tuneCore } from './armory.js';
import { Battle } from './battle.js';
import { gameAudio } from './audio.js';
import { archiveView, asset, battlefield, campaignView, choicesView, clock, commandBackdrop, damageView, deploymentView, header, icon,
  loadoutView, modal, navigation, overviewView, researchView, resultView, routeView, skillArt, staminaLabel } from './views.js';
import { characterView, coreAppearanceView, coreView, fusionConfirmView, fusionGemView, fusionHelpView, fusionMaterials, fusionView, gemDetailView, itemView, rerollRulesView, rerollView,
  tuneView, wishListView, workbenchView, rifleNodeView, rifleOverviewView, rifleTreeView } from './armory-view.js';
import { outfitEffectView, outfitRoomView, outfitsFor, syncOutfitRoom } from './outfit-view.js';
import { claimLevelPack, claimShopOffer, drawChest, drawRewardedChest, shopDay, shopItems, shopOffers } from './shop.js';
import { chestRoomView, shopGemPeekView, shopItemView, shopOddsView, shopRefreshClock, storeView } from './shop-view.js';
import { watchRewardedAd } from './rewarded-ad.js';

const app = document.querySelector('#app');
function withProfileLock(action) {
  let locks;
  try { locks = navigator.locks; } catch (error) {
    if (error.name !== 'SecurityError') throw error;
  }
  if (!locks) return action();
  let started = false;
  return locks.request(PROFILE_KEY, () => {
    started = true;
    return action();
  }).catch((error) => {
    if (!started && error.name === 'SecurityError') return action();
    throw error;
  });
}
const profile = await withProfileLock(() => openProfile());
const audio = gameAudio();
let page = 'campaign';
let selected = profile.data.unlocked;
let archiveTab = 'achievements';
let shopTab = 'resources';
let shopRefreshTimer;
let chestRoom;
let skipChestAnimation = false;
let bagTab = 'gems';
const bagFilter = { open: false, slot: 'all', quality: new Set() };
let forgeId;
let forgeMode = 'enhance';
let pendingFusion;
let pendingWishes;
let rerollMode = 'regular';
let skipRerollAnimation = false;
let arena;
let run;
let battleId;
let battleOwner;
let battleWriteGuard;
let battleSkin;
let checkpointAt;
let hud;
let outcome;
let settling = false;
let transactionPending = false;
let loading = false;
let screen = '';
let modalInvoker;
let recoveryGuard;
let outfitState;
let inspectedRifleNode;
let toastTimer;
let noticeTimer;
let accumulator = 0;
let damageFilter = 'all';
let damageMarkup = '';
let rangeSkill;
const TREASURE_AD_ID = 'viewing-treasure';
const TREASURE_AD_LIMIT = 5;
const BATTLE_SAVE_VERSION = 1;
const BATTLE_SAVE_INTERVAL = 2000;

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
    chest: () => chestRoomView(p, { ...chestRoom, skipAnimation: skipChestAnimation }),
    core: () => coreView(p),
    rifle: () => rifleTreeView(p),
    research: () => researchView(p),
    archive: () => archiveView(p, archiveTab),
  };
  app.dataset.page = page;
  app.innerHTML = `${page === 'chest' || page === 'store' ? '' : header(p)}<main class="base-content page-${page}">${view[page]()}</main>
    ${['chest', 'rifle', 'workbench'].includes(page) ? '' : navigation(page, p)}
    ${page === 'chest' ? '' : `<div class="command-backdrop backdrop-${page}" style="--cover: url('${commandBackdrop(page)}')" aria-hidden="true"></div>`}
    <div id="dialog-host"></div>`;
  const refresh = app.querySelector('#shop-refresh');
  if (page === 'store' && (shopTab === 'resources' || refresh)) {
    const day = new Date().toDateString();
    shopRefreshTimer = setInterval(() => {
      const now = new Date();
      if (!screen && now.toDateString() !== day && !document.querySelector('.rewarded-ad[open]')) renderHome();
      else if (refresh) refresh.textContent = shopRefreshClock(now);
    }, 1000);
  }
  if (bagScroll !== undefined) app.querySelector('.bag-content')?.scrollTo(0, bagScroll);
  if (forgeScroll !== undefined) app.querySelector('.forge-tray')?.scrollTo(forgeScroll, 0);
  if (focusAction) {
    const buttons = app.querySelectorAll(`[data-action="${focusAction}"]`);
    [...buttons].find((button) => (focusId ? button.dataset.id === focusId : !button.classList.contains('brand'))
      && (!focusMethod || button.dataset.method === focusMethod))?.focus({ preventScroll: true });
  }
  if (page === 'rifle') {
    const track = app.querySelector('.rifle-track-scroll');
    const level = focusAction === 'rifle-node' ? Number(focusId) + 1 : Math.min(p.rifleLevel + 1, RIFLE_LEVEL_CAP);
    if (level <= 1) {
      track.scrollTop = track.scrollHeight;
    } else {
      const node = track.querySelector(`[data-id="${level - 1}"]`);
      track.scrollTop = node.offsetTop - (track.clientHeight - node.offsetHeight) / 2;
    }
  }
}

function showDialog(markup, name) {
  clearGemPrompt();
  const host = document.querySelector('#dialog-host');
  if (!screen) modalInvoker = document.activeElement;
  host.innerHTML = markup;
  screen = name;
  host.firstElementChild.showModal();
  if (name === 'gem-replacement') notify('请选择要替换的宝石');
}

function clearGemPrompt() {
  clearTimeout(toastTimer);
  document.querySelector('.gem-replace-prompt')?.remove();
}

function closeDialog(restoreFocus = true) {
  clearGemPrompt();
  const host = document.querySelector('#dialog-host');
  pendingFusion = undefined;
  host?.firstElementChild?.close();
  host?.replaceChildren();
  screen = '';
  recoveryGuard = undefined;
  if (restoreFocus && modalInvoker?.isConnected) modalInvoker.focus({ preventScroll: true });
  modalInvoker = undefined;
}

function inspectRifleNode(index) {
  if (!rifleNodeAt(index)) return;
  inspectedRifleNode = index;
  showDialog(rifleNodeView(profile.data, index), 'rifle-node');
}

function notify(message) {
  clearGemPrompt();
  const target = document.createElement('div');
  target.className = 'gem-replace-prompt';
  target.setAttribute('popover', 'manual');
  target.setAttribute('role', 'status');
  target.textContent = message;
  document.body.append(target);
  const dialog = [...app.querySelectorAll('dialog[open]')].at(-1);
  target.style.top = `${dialog ? Math.max(8, dialog.getBoundingClientRect().top - 44) : 16}px`;
  target.showPopover();
  toastTimer = setTimeout(clearGemPrompt, 2300);
}

async function transaction(action, onSuccess, message, options) {
  if (transactionPending) return;
  transactionPending = true;
  let result;
  try {
    result = await withProfileLock(() => profile.change(action, options));
  } finally {
    transactionPending = false;
  }
  if (result.error) return notify(result.error);
  if (!result.saved && options?.requireSave) return notify('无法写入存档，请恢复存储权限后重试。');
  onSuccess?.(result);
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

function showViewingTreasure() {
  const earned = shopDay(profile.data.shop).draws[TREASURE_AD_ID] ?? 0;
  showDialog(modal('观影宝藏', `<div class="viewing-treasure">
    <p>完整观看视频可获得一次抽奖机会。</p>
    <strong>今日已获得 ${earned} / ${TREASURE_AD_LIMIT} 次</strong>
    <small>奖池待开放</small>
    <button class="primary" data-action="ad-treasure-watch" ${earned >= TREASURE_AD_LIMIT ? 'disabled' : ''}>
      ${icon('film')}${earned >= TREASURE_AD_LIMIT ? '今日次数已用完' : '观看视频'}</button>
  </div>`), 'ad-treasure');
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
  'range-preview', 'range-name', 'battle-fps'];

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
  arena.previewRange(rangeSkill ? run.weaponSpec(rangeSkill) : undefined);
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
  if (run.state === 'playing') {
    run.pause();
    saveBattleProgress();
  }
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

function tick(dt, updateHUD, fps) {
  if (loading) return;
  if (run.state === 'playing') {
    accumulator += dt * profile.data.speed;
    while (accumulator >= 1 / 60 && run.state === 'playing') {
      run.step(1 / 60);
      accumulator -= 1 / 60;
    }
  } else accumulator = 0;
  const boss = run.events.findLast((event) => event.kind === 'boss');
  const nextWave = run.events.findLast((event) => event.kind === 'wave');
  if (updateHUD && Number.isFinite(fps)) hud['battle-fps'].textContent = `${Math.round(fps)} FPS`;
  if (updateHUD || boss || nextWave) syncHUD();
  if (boss) notice(`第 ${boss.wave} 波首领出现 · ${boss.name}`);
  else if (nextWave) {
    const wave = run.stage.waves[nextWave.wave - 1];
    notice(wave.boss ? `第 ${nextWave.wave} 波 · 首领来袭` : `第 ${nextWave.wave} 波尸潮`);
  }
  if (run.state === 'selecting' && screen !== 'choices') {
    saveBattleProgress();
    syncHUD(true);
    showDialog(choicesView(run), 'choices');
  }
  if (!outcome && (run.state === 'won' || run.state === 'lost')) {
    syncHUD();
    settleBattle();
  }
  if (run.state === 'playing' && performance.now() - checkpointAt >= BATTLE_SAVE_INTERVAL) saveBattleProgress();
}

function savedBattle() {
  const saved = profile.data.activeBattle;
  if (saved?.version !== BATTLE_SAVE_VERSION || typeof saved.id !== 'string') return;
  const stage = stages[saved.stageId - 1];
  if (stage?.difficulty !== MAINLINE_NORMAL || stage.id !== saved.stageId || stage.id > profile.data.unlocked) return;
  const battle = Battle.fromSnapshot(stage, saved.snapshot);
  if (battle) return { id: saved.id, skinId: saved.skinId, battle };
}

function battleGuard(saved) {
  return { battleId: saved?.id ?? null, battleOwner: saved?.owner ?? null };
}

function showChangedBattle() {
  endBattle();
  notify(BATTLE_CHANGED);
}

function showBattleRecovery() {
  const saved = savedBattle();
  if (!saved) return;
  recoveryGuard = battleGuard(profile.data.activeBattle);
  const { stage, wave, time, state } = saved.battle;
  const status = state === 'won' || state === 'lost' ? '待结算' : `第 ${wave + 1} 波`;
  showDialog(modal('继续上一次挑战？', `<p class="modal-note">${stage.name} · ${status} · ${clock(time)}</p>
    <div class="modal-actions"><button class="secondary" data-action="discard-battle">放弃挑战</button>
    <button class="primary" data-action="resume-battle" autofocus>继续挑战</button></div>`, { fixed: true }), 'battle-recovery');
}

async function saveBattleProgress() {
  if (!run || !battleId || loading) return;
  checkpointAt = performance.now();
  const checkpoint = { version: BATTLE_SAVE_VERSION, id: battleId, owner: battleOwner, stageId: run.stage.id,
    skinId: battleSkin[0], snapshot: structuredClone(run.snapshot()) };
  const result = await withProfileLock(() => {
    if (battleOwner !== checkpoint.owner || battleId !== checkpoint.id) return;
    const result = profile.change((p) => { p.activeBattle = checkpoint; }, { requireSave: true, ...battleWriteGuard });
    if (result.saved) battleWriteGuard = battleGuard(checkpoint);
    return result;
  });
  if (result?.conflict && battleOwner === checkpoint.owner && battleId === checkpoint.id) showChangedBattle();
  return result;
}

async function discardBattle() {
  if (loading) return;
  const owner = battleOwner;
  const lobbyGuard = recoveryGuard;
  const result = await withProfileLock(() => {
    if (battleOwner !== owner) return;
    const guard = run && battleId ? battleWriteGuard : lobbyGuard;
    if (!guard) return;
    const saved = guard.battleId === null ? { saved: true }
      : profile.change((p) => { delete p.activeBattle; }, { requireSave: true, ...guard });
    if (saved.saved) battleId = undefined;
    return saved;
  });
  if (!result || battleOwner !== owner) return;
  if (result.conflict) return showChangedBattle();
  if (!result.saved) return notify('无法写入存档，请恢复存储权限后重试。');
  endBattle();
}

async function settleBattle() {
  if (settling) return;
  settling = true;
  outcome = true;
  const finished = run;
  let requireSave;
  let reward;
  let result;
  try {
    result = await withProfileLock(() => {
      if (run !== finished) return;
      requireSave = finished.state === 'won' || battleWriteGuard.battleId !== null;
      const saved = profile.change((p) => {
        reward = recordBattle(p, finished.stage, { ...finished, random: seededRandom(finished.random.state()) });
        if (typeof reward === 'string') return reward;
        delete p.activeBattle;
      }, { requireSave, ...battleWriteGuard });
      if (!saved.error && (!requireSave || saved.saved)) battleId = undefined;
      return saved;
    });
  } finally {
    settling = false;
  }
  if (!result || run !== finished) return;
  if (result.conflict) return showChangedBattle();
  if (result.error || (requireSave && !result.saved)) {
    void saveBattleProgress();
    const note = result.error || '无法写入存档。恢复存储权限后可以重试结算。';
    showDialog(modal('战斗尚未结算', `<p class="modal-note">${note}</p>
      <div class="modal-actions"><button class="secondary" data-action="return">返回指挥部</button>
      <button class="primary" data-action="settle-retry">重试结算</button></div>`, { fixed: true, className: 'battle-modal' }), 'settlement-failed');
    return;
  }
  showDialog(resultView(run, reward, profile.data), 'result');
  if (!result.saved) notify('浏览器无法写入存档，进度仅保留在当前页面。');
}

async function launch(stage, recovery) {
  if (loading) return;
  audio.unlock();
  loading = true;
  const owner = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const prepared = await withProfileLock(() => {
    profile.sync();
    const recovered = savedBattle();
    if (!recovery) {
      if (recovered) return { recoverInstead: true };
      if (stage?.difficulty !== MAINLINE_NORMAL || stage.id > profile.data.unlocked) return {};
      if (staminaState(profile.data).amount < STAMINA_BATTLE_COST) return { error: STAMINA_SHORTAGE };
      const [seed] = crypto.getRandomValues(new Uint32Array(1));
      return { battle: new Battle(stage, stats(profile.data), seed), id: owner, guard: battleGuard(profile.data.activeBattle) };
    }
    if (recovered?.id !== recovery.battleId) return { conflict: true };
    const result = profile.change((p) => { p.activeBattle.owner = owner; }, { requireSave: true, ...recovery });
    if (result.conflict) return result;
    if (!result.saved) return { error: '无法写入存档，请恢复存储权限后重试。' };
    return { ...recovered, guard: battleGuard(profile.data.activeBattle) };
  });
  if (!prepared.battle) {
    loading = false;
    if (prepared.conflict) return showChangedBattle();
    if (prepared.error) return notify(prepared.error);
    if (prepared.recoverInstead) endBattle();
    return;
  }
  closeDialog(false);
  arena?.destroy();
  arena = undefined;
  run = prepared.battle;
  stage = run.stage;
  selected = stage.id;
  battleId = prepared.id;
  battleOwner = owner;
  battleWriteGuard = prepared.guard;
  if (recovery) run.resume();
  battleSkin = outfitById.get(prepared.skinId) ?? activeSkin(profile.data);
  rangeSkill = undefined;
  outcome = undefined;
  accumulator = 0;
  damageFilter = 'all';
  damageMarkup = '';
  delete app.dataset.page;
  app.innerHTML = `<main class="combat-main" inert>${battlefield(stage, profile.data)}</main>${deploymentView(stage, profile.data)}
    <div id="dialog-host"></div>`;
  window.scrollTo(0, 0);
  hud = Object.fromEntries(hudIds.map((id) => [id, document.getElementById(id)]));
  syncHUD(true);
  if (!recovery) notice('正在部署防线');
  try {
    const { createArena } = await import('./arena.js');
    const host = document.querySelector('#arena');
    arena = await createArena(host, run, battleSkin, tick, (effect) => {
      if (!profile.data.muted) audio.play(effect);
    });
    host.dataset.renderer = arena.renderer;
    host.dataset.seed = String(run.seed);
    app.querySelector('.deployment-screen').remove();
    app.querySelector('.combat-main').inert = false;
    if (!recovery) notice('第 1 波尸潮');
  } catch (error) {
    console.error(error);
    endBattle();
    notify('初始化战场失败，请刷新页面后重试。');
  } finally {
    loading = false;
  }
  const result = await saveBattleProgress();
  if (result && !result.saved && !result.conflict) notify('暂时无法保存战斗进度。');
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
  saveBattleProgress();
  showDialog(modal('战斗已暂停', `<p class="modal-note">${run.stage.name} · 第 ${run.wave + 1} 波 · ${clock(run.time)}</p>
    <div class="modal-actions"><button class="secondary" data-action="abandon">${icon('back')} 退出行动</button>
    <button class="primary" data-action="resume">${icon('play')} 继续防守</button></div>`), 'pause');
}

function resume() {
  run?.resume();
  saveBattleProgress();
  closeDialog();
}

function choose(id) {
  if (run?.state !== 'selecting') return;
  run.choose(Number(id));
  saveBattleProgress();
  closeDialog(false);
  if (rangeSkill) arena.previewRange(run.weaponSpec(rangeSkill));
  syncHUD(true);
}

function endBattle() {
  clearTimeout(noticeTimer);
  arena?.destroy();
  arena = undefined;
  run = undefined;
  battleId = undefined;
  battleOwner = undefined;
  battleWriteGuard = undefined;
  hud = undefined;
  page = 'campaign';
  profile.sync();
  closeDialog(false);
  renderHome();
  showBattleRecovery();
  window.scrollTo(0, 0);
}

function presentItem(action, id, tab) {
  const item = (action === 'gem' ? profile.data.gems : profile.data.gear).find((entry) => entry.id === id);
  if (item) showDialog(action === 'gem' ? gemDetailView(profile.data, item)
    : itemView(profile.data, item, { selected: tab, manage: action === 'item' }), action);
}

function refreshItem(action, id) {
  const source = modalInvoker?.dataset;
  const tab = app.querySelector('[data-action="item-tab"][aria-pressed="true"]')?.dataset.tab;
  const detailAction = action === 'item' && screen === 'equipped-item' ? screen : action;
  closeDialog(false);
  renderHome(source?.action ?? detailAction, source?.id ?? id);
  presentItem(detailAction, id, tab);
}

function setGemLocked(p, id, locked) {
  if (p.gems.some((gem) => gem.id === id && Boolean(gem.locked) === locked)) return;
  return gemAction(p, 'gem-lock', id);
}

function setBagTab(tab) {
  bagTab = tab;
  bagFilter.slot = 'all';
  bagFilter.quality.clear();
  bagFilter.open = false;
}

function previewFusion(gem, id, filter) {
  const plan = fusionPlan(profile.data, gem, id, filter);
  if (!plan.length) return notify(`需要${gem ? '五颗' : '三件'}同品质、同部位的闲置物品`);
  showFusion(plan, gem, id, filter);
}

function showFusion(plan, gem, id, filter) {
  pendingFusion = { gem, id, filter, plan, preview: new Set(plan.flat().map((item) => item.id)) };
  showDialog(fusionView(plan, gem), 'fusion');
}

function showDialogOverlay(markup) {
  const host = app.querySelector('#dialog-host');
  host.insertAdjacentHTML('beforeend', markup);
  host.lastElementChild.showModal();
}

function closeDialogOverlay(dialog) {
  clearGemPrompt();
  dialog.close();
  dialog.remove();
}

function showOutfits(id = activeSkin(profile.data)[0]) {
  outfitState = { id, filter: 'all' };
  showDialog(outfitRoomView(), 'outfits');
  const dialog = app.querySelector('.outfit-dialog');
  syncOutfitRoom(dialog, profile.data, outfitState);
  revealOutfitTile(dialog);
}

function revealOutfitTile(dialog) {
  const strip = dialog.querySelector('.outfit-strip');
  const selected = strip.querySelector('[aria-pressed="true"]');
  const tile = selected.getBoundingClientRect();
  const viewport = strip.getBoundingClientRect();
  if (tile.left < viewport.left + 8) strip.scrollLeft += tile.left - viewport.left - 8;
  else if (tile.right > viewport.right - 8) strip.scrollLeft += tile.right - viewport.right + 8;
  return selected;
}

async function refreshOutfits(state, button) {
  outfitState = state;
  const dialog = app.querySelector('.outfit-dialog');
  const portrait = dialog.querySelector(`.outfit-scout[data-look="${state.id}"]`);
  // Retain the previous portrait until its replacement is ready to paint.
  await portrait.decode().catch(() => {});
  if (!dialog.isConnected || outfitState !== state) return;
  const hadFocus = document.activeElement === button;
  syncOutfitRoom(dialog, profile.data, state);
  const selected = revealOutfitTile(dialog);
  if (button.disabled && hadFocus) selected.focus({ preventScroll: true });
}

function setOutfitFilterOpen(open) {
  const filter = app.querySelector('#outfit-filters');
  filter.hidden = !open;
  app.querySelector('[data-action="outfit-filter-toggle"]').setAttribute('aria-expanded', String(open));
}

function outfitClick(button) {
  const { action, id } = button.dataset;
  if (action === 'outfit-filter-toggle') setOutfitFilterOpen(button.getAttribute('aria-expanded') === 'false');
  else if (action === 'outfit-filter') {
    const outfits = outfitsFor(id);
    const selected = outfits.find((look) => look.id === outfitState.id) ?? outfits[0];
    setOutfitFilterOpen(false);
    const toggle = app.querySelector('[data-action="outfit-filter-toggle"]');
    toggle.focus({ preventScroll: true });
    void refreshOutfits({ id: selected.id, filter: id }, toggle);
  } else if (action === 'outfit-preview' || action === 'outfit-step') {
    const outfits = outfitsFor(outfitState.filter);
    const index = outfits.findIndex((look) => look.id === outfitState.id);
    const next = action === 'outfit-preview' ? id : outfits[index + Number(id)]?.id;
    if (next && next !== outfitState.id) void refreshOutfits({ ...outfitState, id: next }, button);
  } else if (action === 'outfit-effect') {
    const id = button.closest('dialog').querySelector('.outfit-scout:not([hidden])').dataset.look;
    showDialogOverlay(outfitEffectView(profile.data, id));
  } else if (action === 'outfit-activate' || action === 'outfit-upgrade') {
    if (id !== outfitState.id) return true;
    const activate = action === 'outfit-activate';
    transaction((next) => advanceOutfit(next, id, activate), () => {
      const dialog = button.closest('dialog');
      syncOutfitRoom(dialog, profile.data, outfitState);
      if (button.disabled) dialog.querySelector('.outfit-tile[aria-pressed="true"]').focus({ preventScroll: true });
    }, activate ? '时装已激活' : '时装已升星');
  } else return false;
  return true;
}

function showReroll(p, gem, previous) {
  showDialog(rerollView(p, gem, { mode: rerollMode, skip: skipRerollAnimation, previous }), 'reroll');
}

function revealReroll(message) {
  const dialog = app.querySelector('.reroll-modal');
  const submit = dialog.querySelector('.reroll-submit .reroll-gold');
  const reel = dialog.querySelector('.reroll-reel');
  const [animation] = reel.querySelector('.reroll-track').getAnimations();
  const disabled = submit.disabled;
  const finish = (landed = false) => {
    if (!dialog.isConnected) return;
    reel.classList.remove('is-rolling');
    reel.classList.toggle('is-settled', landed);
    reel.querySelector('.reroll-result').removeAttribute('aria-hidden');
    submit.disabled = disabled;
    if (!disabled && document.activeElement === dialog) submit.focus({ preventScroll: true });
    if (message) notify(message);
  };
  if (animation) {
    submit.disabled = true;
    animation.finished.then(() => finish(true), () => finish());
  } else finish();
}

function returnToShop() {
  const { id, origin } = chestRoom;
  chestRoom = undefined;
  page = 'store';
  closeDialog(false);
  renderHome('shop-draw', id, origin.method);
  window.scrollTo(0, origin.scroll);
}

function finishChestOpening(room) {
  if (!room?.isConnected || !chestRoom.opening) return;
  chestRoom.opening = false;
  const skip = room.querySelector('.chest-skip');
  if (document.activeElement === skip) room.querySelector('h1').focus({ preventScroll: true });
  room.classList.remove('is-opening');
  room.querySelector('.chest-closed').hidden = true;
  skip.hidden = true;
  for (const element of room.querySelectorAll('[inert]')) element.inert = false;
}

async function completeShopAd(button, onComplete) {
  const result = await watchRewardedAd();
  if (result === 'unavailable') notify('视频暂不可播放，请稍后重试');
  if (result === 'completed' && button.isConnected) onComplete();
}

function shopClick(button) {
  const { action, id, method, context, stage } = button.dataset;
  if (!action.startsWith('shop-')) return false;
  const p = profile.data;
  if (action === 'shop-item') showDialog(shopItemView(p, id, context, stage), 'shop-item');
  else if (action === 'shop-use-stamina' && page === 'equipment' && screen === 'shop-item') {
    transaction(useStaminaMaterial, () => {
      closeDialog(false);
      renderHome('shop-item', 'stamina');
    }, '已增加 1 点体力', { requireSave: true });
  }
  else if (action === 'shop-tab') {
    shopTab = id;
    renderHome(action, id);
    window.scrollTo(0, 0);
  } else if (action === 'shop-odds') showDialog(shopOddsView(p, id), action);
  else if (action === 'shop-back' && page === 'chest') returnToShop();
  else if (action === 'shop-skip' && page === 'chest') finishChestOpening(button.closest('.chest-room'));
  else if (action === 'shop-toggle-animation' && page === 'chest') {
    skipChestAnimation = !skipChestAnimation;
    button.setAttribute('aria-pressed', String(skipChestAnimation));
  }
  else if (action === 'shop-reward-gem' && page === 'chest') {
    const reward = chestRoom.rewards.find(({ item }) => item?.id === id);
    if (reward) showDialog(shopGemPeekView(reward.item), 'shop-gem-peek');
  }
  else if (action === 'shop-look') {
    if (Object.hasOwn(chestLooks, id)) {
      changePage('core', 'core-skins');
      showDialog(coreAppearanceView(p), 'core-skins');
    } else {
      changePage('equipment', 'outfits');
      showOutfits(id);
    }
  } else if (action === 'shop-pack' || action === 'shop-offer') {
    const pack = action === 'shop-pack';
    const offer = shopOffers[id];
    const claim = (adCompleted = false) => {
      let quantity;
      transaction((next) => {
        if (pack) return claimLevelPack(next, id);
        quantity = claimShopOffer(next, id, new Date(), adCompleted);
        return quantity;
      }, () => {
        renderHome(pack ? undefined : 'shop-offer', id);
        if (pack) app.querySelector('#shop-label-pack')?.focus({ preventScroll: true });
        notify(pack ? '礼包已发放' : `已领取 ${offer.name || shopItems[offer.item].name} ×${quantity}`);
      }, undefined, { requireSave: true });
    };
    if (!pack && offer?.rewardedAd) void completeShopAd(button, () => claim(true));
    else claim();
  } else if (action === 'shop-draw') {
    const opened = page === 'chest';
    if (opened && chestRoom.opening) return true;
    const origin = opened ? chestRoom.origin : { method, scroll: window.scrollY };
    const rewarded = method === 'video';
    let rewards;
    const draw = () => transaction((next) => {
      rewards = rewarded ? drawRewardedChest(next, id) : drawChest(next, id, method);
      return rewards;
    }, () => {
      const opening = !skipChestAnimation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      chestRoom = { id, rewards, origin, opening };
      if (opened) renderHome(opening ? 'shop-room-heading' : 'shop-draw', id, method);
      else changePage('chest', 'shop-room-heading');
      if (opening) {
        const room = app.querySelector('.chest-room');
        Promise.allSettled(room.getAnimations({ subtree: true }).map((animation) => animation.finished))
          .then(() => finishChestOpening(room));
      }
    }, undefined, rewarded ? { requireSave: true } : undefined);
    if (!rewarded) draw();
    else if (!shopDay(p.shop).draws[id]) void completeShopAd(button, draw);
    else notify('今日视频抽取次数已用完');
  }
  return true;
}

function armoryClick(button) {
  const { action, id, target, index } = button.dataset;
  const p = profile.data;
  const armoryDialog = (title, body, name) => showDialog(modal(title, body, { className: 'armory-modal' }), name);
  if (action === 'rifle-activate') {
    transaction((next) => activateRifleNode(next, Number(id)), () => {
      closeDialog(false);
      renderHome('rifle-node', id);
    }, '研发完成，节点已激活');
    return true;
  }
  if (action === 'rifle-back') {
    changePage('equipment', 'rifle-info');
    return true;
  }
  if (action === 'rifle-overview') {
    showDialog(rifleOverviewView(p), action);
    return true;
  }
  if (action === 'rifle-node') {
    inspectRifleNode(Number(id));
    return true;
  }
  if (action === 'rifle-material') {
    showDialog(shopItemView(p, id), action);
    return true;
  }
  if (action === 'bag-tab' || action === 'empty-slot') {
    setBagTab(action === 'empty-slot' ? 'gear' : id);
    if (action === 'empty-slot') bagFilter.slot = id;
    renderHome('bag-tab', bagTab);
    app.querySelector('.bag-content').scrollTop = 0;
    return true;
  }
  if (action === 'item-tab') {
    for (const option of button.parentElement.children) {
      const active = option === button;
      option.setAttribute('aria-pressed', String(active));
      document.getElementById(option.getAttribute('aria-controls')).hidden = !active;
    }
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
    const batchGems = action === 'batch-fusion' && bagTab === 'gems';
    const filter = batchGems ? { slot: bagFilter.slot, quality: new Set(bagFilter.quality) } : undefined;
    previewFusion(screen === 'gem' || batchGems, id, filter);
    return true;
  }
  if (screen === 'fusion' && action === 'fusion-help') {
    showDialogOverlay(fusionHelpView());
    return true;
  }
  if (screen === 'fusion' && action === 'fusion-gem') {
    const material = fusionMaterials(pendingFusion.plan, true).find(({ item }) => item.id === id);
    if (material) showDialogOverlay(fusionGemView(p, material.item, material.count));
    return true;
  }
  if (screen === 'fusion' && action === 'fusion-lock') {
    if (!pendingFusion.preview.has(id)) return true;
    const { gem, id: anchor, filter } = pendingFusion;
    const scroll = app.querySelector('.fusion-materials').scrollTop;
    const origin = modalInvoker?.dataset;
    transaction((next) => setGemLocked(next, id, true), () => {
      closeDialogOverlay(button.closest('dialog'));
      closeDialog(false);
      renderHome(origin?.action, origin?.id);
      showFusion(fusionPlan(profile.data, gem, anchor, filter), gem, anchor, filter);
      app.querySelector('.fusion-materials').scrollTop = scroll;
    }, '宝石已锁定');
    return true;
  }
  if (screen === 'fusion' && ['confirm-fusion', 'confirm-fusion-rare'].includes(action)) {
    const { gem, id: anchor, filter, plan, preview } = pendingFusion;
    if (action === 'confirm-fusion' && gem && plan.flat().some(isRareGem)) {
      showDialogOverlay(fusionConfirmView());
      return true;
    }
    transaction((next) => fuseItems(next, gem, anchor, preview, filter), () => {
      if (action === 'confirm-fusion-rare') closeDialogOverlay(button.closest('dialog'));
      closeDialog(false);
      renderHome('batch-fusion');
    }, '合成完成');
    return true;
  }
  if (screen === 'reroll' && action === 'reroll-rules') {
    showDialogOverlay(rerollRulesView());
    return true;
  }
  if (screen === 'reroll' && action === 'reroll-material') {
    showDialogOverlay(shopItemView(p, id, 'reroll'));
    return true;
  }
  if (screen === 'reroll' && action === 'reroll-choose') {
    const gem = p.gems.find((item) => item.id === id);
    if (gem) showDialogOverlay(wishListView(gem, undefined, { universal: true }));
    return true;
  }
  if (screen === 'reroll' && action === 'reroll-rule-page') {
    const dialog = button.closest('dialog');
    for (const entry of dialog.querySelectorAll('[data-rule-page]')) entry.hidden = entry.dataset.rulePage !== id;
    for (const pageButton of dialog.querySelectorAll('[data-action="reroll-rule-page"]')) {
      pageButton.setAttribute('aria-pressed', pageButton === button);
    }
    return true;
  }
  if (screen === 'reroll' && action === 'reroll-mode') {
    const gem = p.gems.find((item) => item.id === id);
    if (gem && rerollMode !== button.dataset.mode) {
      rerollMode = button.dataset.mode;
      showReroll(p, gem);
      app.querySelector('.reroll-modes [aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    return true;
  }
  if (screen === 'reroll' && action.startsWith('gem-wishes')) {
    const gem = p.gems.find((item) => item.id === id);
    if (!gem) return true;
    if (action === 'gem-wishes') {
      pendingWishes = new Set(p.gemWishes);
      showDialogOverlay(wishListView(gem, pendingWishes));
    } else if (action === 'gem-wishes-reset') {
      clearGemPrompt();
      pendingWishes.clear();
      const dialog = button.closest('dialog');
      for (const input of dialog.querySelectorAll('[name="gem-wish"]:checked')) input.checked = false;
      dialog.querySelector('.gem-wish-list').scrollTop = 0;
      dialog.querySelector('#gem-wish-count').textContent = '0/20';
    } else if (action === 'gem-wishes-confirm') {
      transaction((next) => { next.gemWishes = [...pendingWishes]; }, () => closeDialogOverlay(button.closest('dialog')));
    }
    return true;
  }
  if (action === 'socket' || action === 'gem-inlay') {
    if (screen === 'gem-replacement') return true;
    const fromGear = action === 'socket';
    const gemId = fromGear ? button.closest('.socket-row').querySelector('.gem-option[aria-pressed="true"]')?.dataset.id : id;
    const gem = p.gems.find((item) => item.id === gemId);
    if (!gem) return true;
    const targets = fromGear ? p.gear.filter((item) => item.id === id) : gemSocketTargets(p, gem);
    const openTarget = targets.find((item) => firstOpenSocket(item) >= 0);
    if (openTarget) {
      transaction((next) => equipmentAction(next, 'socket', openTarget.id, gem.id),
        () => refreshItem(fromGear ? 'item' : 'gem', fromGear ? id : gem.id));
    } else if (targets.length) {
      showDialog(gemDetailView(p, gem, targets), 'gem-replacement');
    }
    return true;
  }
  if (action === 'gem-replace') {
    if (screen !== 'gem-replacement') return true;
    const socket = Number(index);
    const expectedGem = button.dataset.socket;
    transaction((next) => {
      const item = next.gear.find((entry) => entry.id === target);
      if (!item || firstOpenSocket(item) >= 0 || socketIds(item)[socket] !== expectedGem) return '镶嵌状态已变化，请重新选择宝石';
      return equipmentAction(next, 'socket', target, id, socket);
    },
      () => refreshItem('gem', id));
    return true;
  }
  if (['reroll-preview', 'gem-lock', 'gem-reroll', 'gem-reroll-universal', 'gem-refresh', 'gem-remove'].includes(action)) {
    const gem = p.gems.find((item) => item.id === id);
    if (!gem) return true;
    const rolling = action === 'gem-reroll' || action === 'gem-reroll-universal';
    const lock = button.getAttribute('aria-pressed') !== 'true';
    const choice = action === 'gem-reroll-universal'
      ? button.closest('dialog').querySelector('[name="reroll-affix"]:checked')?.value : undefined;
    if (action === 'reroll-preview') {
      rerollMode = 'regular';
      showReroll(p, gem);
    } else transaction((next) => {
      if (action === 'gem-lock') return setGemLocked(next, id, lock);
      if (action === 'gem-remove') {
        const item = next.gear.find((entry) => entry.id === target);
        if (!item || socketIds(item)[index] !== id) return '镶嵌状态已变化，请重新选择宝石';
        return equipmentAction(next, 'unsocket', target, undefined, Number(index));
      }
      return gemAction(next, action, id, choice);
    }, ({ saved }) => {
      const updated = profile.data.gems.find((item) => item.id === id);
      const messages = { 'gem-lock': lock ? '宝石已锁定' : '宝石已解锁', 'gem-reroll': '词条已更新',
        'gem-reroll-universal': '已换成指定词条', 'gem-refresh': '技能词条已更新' };
      const rolled = updated?.affixes[0];
      const matched = (rolling || action === 'gem-refresh') && rolled && profile.data.gemWishes.includes(gemAffixKey(rolled));
      const message = matched ? `洗出关注词条 · ${gemAffixText(rolled)}` : messages[action];
      if (action === 'gem-lock' && target) {
        refreshItem('item', target);
        app.querySelector(`dialog [data-action="gem-lock"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      } else if (rolling) {
        const origin = modalInvoker?.dataset;
        if (action === 'gem-reroll-universal') closeDialogOverlay(button.closest('dialog'));
        closeDialog(false);
        renderHome(origin?.action, origin?.id);
        showReroll(profile.data, updated, gem.affixes[0]);
        revealReroll(saved ? message : undefined);
        return;
      } else {
        refreshItem('gem', id);
      }
      if (message) notify(message);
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
  if (action === 'outfits') {
    showOutfits();
    return true;
  }
  if (action === 'core-skins') {
    showDialog(coreAppearanceView(p), action);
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
      showDialog(coreAppearanceView(profile.data), 'core-skins');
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
    transaction((next) => {
      if (next.loadout !== Number(id)) switchLoadout(next);
    }, () => { closeDialog(false); renderHome('loadouts'); }, '已切换装备方案');
    return true;
  }
  if (action === 'core-info') armoryDialog('核心加成', '<p class="armory-note">每次校准提升对应技能 4% 伤害和全局 1% 暴击伤害。基地中的反应核心设施也会提高全局暴击伤害。</p>', action);
  else if (action === 'rifle-info') {
    changePage('rifle', 'rifle-overview');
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
  profile.sync();
  const url = URL.createObjectURL(new Blob([JSON.stringify(profile.data, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'ashen-front-save.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener('click', (event) => {
  if (screen === 'outfits' && !event.target.closest('.outfit-filter')) setOutfitFilterOpen(false);
  if (!bagFilter.open || event.target.closest('.bag-filter, [data-action="filter-toggle"]')) return;
  bagFilter.open = false;
  app.querySelector('.bag-filter')?.remove();
  app.querySelector('[data-action="filter-toggle"]')?.setAttribute('aria-expanded', 'false');
}, { capture: true });

app.addEventListener('click', (event) => {
  if (event.target.matches('dialog.fusion-gem-overlay, dialog.reroll-overlay, dialog.outfit-effect-modal')) return closeDialogOverlay(event.target);
  if (event.target.matches('dialog.reroll-modal')) return closeDialog();
  if (screen === 'shop-gem-peek' && event.target instanceof HTMLDialogElement) return closeDialog();
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled || transactionPending) return;
  const { action, id } = button.dataset;
  if (action === 'skill-lab') return void launchSkillLab();
  if (action === 'ad-treasure' && page === 'campaign') return showViewingTreasure();
  if (action === 'ad-treasure-watch' && screen === 'ad-treasure') return void completeShopAd(button, () => {
    transaction((p) => {
      const daily = shopDay(p.shop);
      const earned = daily.draws[TREASURE_AD_ID] ?? 0;
      if (earned >= TREASURE_AD_LIMIT) return '今日观影次数已用完';
      daily.draws[TREASURE_AD_ID] = earned + 1;
      p.shop.daily = daily;
    }, showViewingTreasure, '已获得 1 次抽奖机会', { requireSave: true });
  });
  if (action === 'route') return showRoute();
  if (action === 'cycle-stage') {
    selected += Number(id);
    return renderHome(action, id);
  }
  if (action === 'quit-game') return window.chrome?.webview?.postMessage('quit-game');
  if (action === 'base-lab') {
    archiveTab = 'enemies';
    changePage('archive');
    app.querySelector('[data-action="archive-tab"][aria-pressed="true"]').focus({ preventScroll: true });
    return;
  }
  if (['campaign', 'equipment', 'core', 'store', 'research', 'archive'].includes(action)) return changePage(action);
  if (action === 'close') {
    const overlay = button.closest('.fusion-overlay, .reroll-overlay, .outfit-effect-modal');
    if (overlay) return closeDialogOverlay(overlay);
    if (screen === 'rifle-material') return inspectRifleNode(inspectedRifleNode);
    return screen === 'pause' || screen === 'exit' ? resume() : closeDialog();
  }
  if (shopClick(button)) return;
  if (screen === 'outfits' && outfitClick(button)) return;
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
  if (action === 'resume-battle' && screen === 'battle-recovery') return void launch(undefined, recoveryGuard);
  if (action === 'discard-battle' && screen === 'battle-recovery') return discardBattle();
  if (action === 'next') return void launch(stages[run.stage.id]);
  if (action === 'retry') return void launch(run.stage);
  if (action === 'settle-retry' && screen === 'settlement-failed') return settleBattle();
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
  if (action === 'return') return endBattle();
  if (action === 'confirm-exit' && screen === 'exit') return discardBattle();
  if (action === 'abandon') return showDialog(modal('退出当前行动？', `<p class="modal-note">本局的经验和战利品会丢失。</p>
    <div class="modal-actions"><button class="secondary" data-action="resume">继续防守</button><button class="primary" data-action="confirm-exit">确认退出</button></div>`), 'exit');
  if (action === 'speed') {
    const speed = profile.data.speed;
    return transaction((p) => { p.speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; },
      () => { if (button.isConnected) button.textContent = `${profile.data.speed}×`; });
  }
  if (action === 'guide') return guide();
  if (action === 'settings') return settings();
  if (action === 'download-save') return saveDownload();
  if (action === 'reset-save' && screen === 'settings') return confirmResetSave();
  if (action === 'confirm-reset-save' && screen === 'reset-save') {
    return void withProfileLock(() => {
      if (!profile.clearSave()) return notify('无法清除本地存档，请检查浏览器存储权限。');
      window.location.reload();
    });
  }
  if (action === 'sound') {
    const muted = button.getAttribute('aria-checked') === 'true';
    return transaction((p) => { p.muted = muted; }, () => {
      if (!button.isConnected) return;
      button.setAttribute('aria-checked', String(!muted));
      button.previousElementSibling.innerHTML = `${icon(muted ? 'mute' : 'sound')} 战斗音效`;
    });
  }
  if (action === 'default-speed') return transaction((p) => { p.speed = Number(id); }, settings);
  if (action === 'archive-tab') {
    archiveTab = id;
    return renderHome(action, id);
  }
  if (action === 'upgrade') return transaction((p) => research(p, id), () => renderHome(action, id), '设施已升级');
  if (action === 'skin') return transaction((p) => {
    if (!outfitStars(p, id)) return '时装尚未激活';
    if (screen === 'outfits' && outfitState.id !== id) return '请等待时装预览加载';
    p.skin = id;
  }, () => {
    if (screen === 'outfits') {
      const dialog = app.querySelector('.outfit-dialog');
      syncOutfitRoom(dialog, profile.data, outfitState);
      revealOutfitTile(dialog).focus({ preventScroll: true });
      app.querySelector('.scout-hero').src = asset(`scout-${id}.webp`);
      for (const portrait of app.querySelectorAll('.command-avatar img, .navigation [data-action="equipment"] img')) {
        portrait.src = asset(`inventory/skin-${id}.webp`);
      }
    } else {
      closeDialog(false);
      renderHome(action, id);
    }
  }, '时装已更换');
  if (action === 'claim') return transaction((p) => {
    const [, , , stat, total, reward] = progression.achievements.find(([key]) => key === id);
    const value = stat === 'cleared' ? Object.keys(p.cleared).length : p[stat];
    if (p.claimed.includes(id) || value < total) return '领取条件尚未满足';
    p.claimed.push(id);
    p.scrap += reward;
  }, () => renderHome(action, id), '奖励已领取');
  if (action === 'item' || action === 'equipped-item' || action === 'gem') return presentItem(action, id);
  if (action === 'gem-pick') {
    for (const option of button.parentElement.children) option.setAttribute('aria-pressed', String(option === button));
    return;
  }
  if (action === 'confirm-salvage') return showDialog(modal('分解装备？', `<p class="modal-note">分解后可获得合金和强化零件，已镶嵌宝石会退回背包。</p>
    <div class="modal-actions"><button class="secondary" data-action="item" data-id="${id}">取消</button><button class="primary" data-action="salvage" data-id="${id}">确认分解</button></div>`), 'salvage');
  if (['equip', 'salvage', 'unsocket'].includes(action)) {
    return transaction((p) => equipmentAction(p, action, id, undefined, button.dataset.index === undefined ? undefined : Number(button.dataset.index)), () => {
      if (action !== 'salvage') return refreshItem('item', id);
      closeDialog(false);
      renderHome('bag-tab', bagTab);
    }, action === 'unsocket' ? undefined : '仓库已更新');
  }
});

app.addEventListener('cancel', (event) => {
  if (!screen) return;
  event.preventDefault();
  if (event.target.matches('.fusion-overlay, .reroll-overlay, .outfit-effect-modal')) return closeDialogOverlay(event.target);
  if (screen === 'outfits' && !app.querySelector('#outfit-filters').hidden) {
    setOutfitFilterOpen(false);
    return app.querySelector('[data-action="outfit-filter-toggle"]').focus({ preventScroll: true });
  }
  if (screen === 'reset-save') return settings();
  if (screen === 'rifle-material') return inspectRifleNode(inspectedRifleNode);
  if (['choices', 'result', 'settlement-failed', 'battle-recovery'].includes(screen)) return;
  if (screen === 'pause' || screen === 'exit' || screen === 'overview') return resume();
  closeDialog();
}, true);

app.addEventListener('change', (event) => {
  const input = event.target;
  if (screen !== 'reroll') return;
  if (input.name === 'reroll-skip') skipRerollAnimation = input.checked;
  if (input.name === 'reroll-affix') {
    const dialog = input.closest('dialog');
    dialog.querySelector('[data-action="gem-reroll-universal"]').disabled = !input.checked;
  }
  if (input.name !== 'gem-wish') return;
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

window.addEventListener('storage', (event) => {
  if ((event.key !== PROFILE_KEY && event.key !== null) || loading) return;
  const { activeBattle: previousBattle, ...previous } = profile.data;
  if (!profile.sync()) return;
  const { activeBattle, ...current } = profile.data;
  if (run) {
    if (battleId && battleWriteGuard.battleId === battleId &&
        (activeBattle?.id !== battleId || activeBattle?.owner !== battleOwner)) showChangedBattle();
    else if (hud && previous.speed !== current.speed) hud['speed-button'].textContent = `${current.speed}×`;
    return;
  }
  if (screen === 'battle-recovery' && previousBattle?.id !== activeBattle?.id) return endBattle();
  if (!screen && app.dataset.page && page !== 'chest' && !document.querySelector('.rewarded-ad[open]') &&
      JSON.stringify(previous) !== JSON.stringify(current)) renderHome();
});

function saveBeforeLeaving() {
  // A browser can close the document before its queued checkpoint writes.
  void saveBattleProgress().catch(() => {});
}

window.addEventListener('pagehide', saveBeforeLeaving);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveBeforeLeaving();
});

renderHome();
showBattleRecovery();
setInterval(() => {
  const status = app.querySelectorAll('[data-stamina-status]');
  if (status.length) {
    const label = staminaLabel(profile.data);
    for (const element of status) {
      if (element.matches('.command-wallet > span')) element.title = label;
      else if (element.textContent !== label) element.textContent = label;
    }
  }
  const wallet = app.querySelector('[data-stamina-wallet]');
  if (wallet) {
    const { amount, remainingMs } = staminaState(profile.data);
    const value = `${amount.toLocaleString('zh-CN')}/${STAMINA_CAP}`;
    if (wallet.textContent !== value) wallet.textContent = value;
    const countdown = app.querySelector('[data-stamina-recovery]');
    countdown.hidden = remainingMs <= 0;
    if (!countdown.hidden) countdown.textContent = clock(Math.ceil(remainingMs / 1000));
  }
}, 1000);
