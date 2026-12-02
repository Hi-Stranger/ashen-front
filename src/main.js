import './style.css';
import './mobile-ui.css';
import './hangar.css';
import './portrait.css';
import './tabletop.css';
import './workshop.css';
import { stages, campaign, progression, skillById } from './config.js';
import { activeSkin, equipmentAction, openProfile, rank, recordBattle, research, stats } from './profile.js';
import { Battle } from './battle.js';
import { gameAudio } from './audio.js';
import { archiveView, battlefield, campaignView, choicesView, clock, commandBackdrop, damageView, deploymentView, equipmentView, header, icon,
  itemView, loadoutView, modal, overviewView, researchView, resultView, routeView } from './views.js';

const app = document.querySelector('#app');
const profile = openProfile();
const audio = gameAudio();
let page = 'campaign';
let selected = profile.data.unlocked;
let archiveTab = 'achievements';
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

function renderHome(focusAction, focusId) {
  const p = profile.data;
  const stage = stages[selected - 1] ?? stages[0];
  const view = {
    campaign: () => campaignView(p, stage),
    equipment: () => equipmentView(p),
    research: () => researchView(p),
    archive: () => archiveView(p, archiveTab),
  };
  app.innerHTML = `${header(page, p)}<main class="base-content page-${page}">${view[page]()}</main>
    <div class="command-backdrop backdrop-${page}" style="--cover: url('${commandBackdrop(page)}')" aria-hidden="true"></div>
    <div id="dialog-host"></div><div class="toast" role="status" hidden></div>`;
  if (focusAction) {
    const buttons = app.querySelectorAll(`[data-action="${focusAction}"]`);
    [...buttons].find((button) => focusId ? button.dataset.id === focusId : !button.classList.contains('brand'))?.focus({ preventScroll: true });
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

function changePage(next) {
  page = next;
  closeDialog(false);
  renderHome(next);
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
  app.innerHTML = `<main class="combat-main" inert>${battlefield(stage, profile.data)}</main>${deploymentView(stage)}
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
  if (item) showDialog(itemView(profile.data, item), action);
}

function guide() {
  showDialog(modal('新兵手册', `<div class="guide-steps">
    <div>${icon('target')}<p><strong>守住防线</strong><span>哨枪会自动攻击，清理所有波次与首领即获胜。</span></p></div>
    <div>${icon('zap')}<p><strong>战中强化</strong><span>升级时点击强化或按 1、2、3。热能对减速目标、电弧对灼烧目标造成额外伤害。</span></p></div>
    <div>${icon('shield')}<p><strong>整备基地</strong><span>回收的装备和晶体可在仓库使用，合金可用于提升基地设施。</span></p></div>
    <div>${icon('pause')}<p><strong>控制战斗</strong><span>按 Esc 暂停或继续。使用左侧倍率按钮切换 1×、1.5×、2×。</span></p></div></div>
    <div class="modal-actions"><button class="primary" data-action="close">明白</button></div>`), 'guide');
}

function settings() {
  const p = profile.data;
  showDialog(modal('游戏设置', `<div class="setting-row"><span>${icon(p.muted ? 'mute' : 'sound')} 战斗音效</span><button class="toggle" data-action="sound" role="switch" aria-label="战斗音效" aria-checked="${!p.muted}"></button></div>
    <div class="setting-row"><span>${icon('clock')} 默认战斗速度</span><div class="speed-options">${[1,1.5,2].map((speed) => `<button class="secondary ${p.speed === speed ? 'current' : ''}" data-action="default-speed" data-id="${speed}" aria-pressed="${p.speed === speed}">${speed}×</button>`).join('')}</div></div>
    <div class="setting-row"><span>${icon('shield')} 本地进度</span><button class="secondary" data-action="download-save">导出存档</button></div>
    <div class="setting-row"><span>${icon('target')} 训练靶场</span><button class="secondary" data-action="skill-lab">技能调试</button></div>
    ${window.chrome?.webview ? `<div class="modal-actions"><button class="secondary" data-action="quit-game">退出游戏</button></div>` : ''}
    <p class="modal-note">进度保存在本机。战斗中途退出时取消本次结算。</p>`), 'settings');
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
  if (['campaign', 'equipment', 'research', 'archive'].includes(action)) return changePage(action);
  if (action === 'close') return screen === 'pause' || screen === 'exit' ? resume() : closeDialog();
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
    if (rank(p) < progression.skins.find(([key]) => key === id)[3]) return '指挥等级不足';
    p.skin = id;
  }, () => renderHome(action, id), '涂装已更换');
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
  if (action === 'confirm-salvage') return showDialog(modal('分解装备？', `<p class="modal-note">分解后装备将折返合金，晶体退回库存。</p>
    <div class="modal-actions"><button class="secondary" data-action="item" data-id="${id}">取消</button><button class="primary" data-action="salvage" data-id="${id}">确认分解</button></div>`), 'salvage');
  if (['equip', 'enhance', 'salvage', 'socket', 'unsocket', 'fuse-gem', 'fuse-gear'].includes(action)) {
    const gem = document.querySelector('.gem-option[aria-pressed="true"]')?.dataset.id;
    return transaction((p) => equipmentAction(p, action, id, gem), () => {
      const reopen = ['equip', 'enhance', 'socket', 'unsocket'].includes(action);
      closeDialog(false);
      renderHome(reopen ? 'item' : 'equipment', reopen ? id : undefined);
      if (reopen) presentItem('item', id);
    }, '仓库已更新');
  }
});

app.addEventListener('cancel', (event) => {
  if (!screen) return;
  event.preventDefault();
  if (screen === 'choices' || screen === 'result') return;
  if (screen === 'pause' || screen === 'exit' || screen === 'overview') return resume();
  closeDialog();
}, true);

document.addEventListener('keydown', (event) => {
  if (event.key === 'F11' && window.chrome?.webview) {
    event.preventDefault();
    if (!event.repeat) window.chrome.webview.postMessage('toggle-fullscreen');
    return;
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
