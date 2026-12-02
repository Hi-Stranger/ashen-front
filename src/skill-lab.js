import { createArena } from './arena.js';
import { Battle } from './battle.js';
import { DEFENSE, WIDTH, elements, enemies, enemyById, flightHeight, seededRandom, skillById, skills, skillTriggerLine, stages } from './config.js';
import { icon, inventoryArt, modal, skillArt } from './views.js';

const initialSkill = 'ember';
const trainingStage = { ...stages[0], hp: 1, waves: [{}] };
const trainingStats = { health: 0, power: 0, crit: 0, critDamage: 0, cooldown: 0, area: 0, control: 0, skillBonus: {} };
const projectileModes = new Set(['shot', 'blast', 'pierce', 'salvo']);
const countLabels = { arc: '连锁上限', drone: '弹体数量', beam: '贯穿上限' };
const number = new Intl.NumberFormat('zh-CN');

class TrainingBattle extends Battle {
  constructor() {
    super(trainingStage, trainingStats, 42);
    this.edits = {};
    this.enemyId = 'drifter';
    this.targetCount = 3;
    this.moving = false;
    this.automatic = false;
    this.skillId = initialSkill;
    this.resetField();
  }

  weaponSpec(id) {
    const base = skillById[id];
    const edits = this.edits[id];
    if (!edits) return base;
    return { ...base, ...edits, radius: base.radius * (edits.size ?? 1) };
  }

  get skill() { return this.weaponSpec(this.skillId); }
  get weapon() { return this.loadout[this.skillId]; }

  tune(key, value) {
    this.edits[this.skillId] ??= {};
    this.edits[this.skillId][key] = value;
    if (key === 'interval' && this.weapon.cooldown > 0) {
      this.weapon.cooldown = Math.max(0, this.weapon.cooldown + value - this.weapon.cycle);
      this.weapon.cycle = value;
    }
  }

  resetField() {
    this.time = 0;
    this.random = seededRandom(this.seed);
    this.kills = 0;
    this.xp = 0;
    this.lastDamage = 0;
    this.damageBySkill = {};
    this.enemies = [];
    this.projectiles = [];
    this.zones = [];
    this.events = [];
    this.angle = -Math.PI / 2;
    this.loadout = { [this.skillId]: { level: 1, cooldown: 0, cycle: 0, doctrine: '', evolved: false } };
    this.requested = false;
    this.respawnAt = undefined;
    this.placeTargets();
  }

  placeTargets() {
    const halfRow = (this.targetCount - 1) / 2;
    const leadY = Math.max(650, skillTriggerLine(this.skill) + 14 + halfRow * 43);
    for (let i = 0; i < this.targetCount; i++) {
      const offset = i - halfRow;
      const enemy = this.spawn(this.enemyId, WIDTH / 2 + offset * 105, leadY - Math.abs(offset) * 43);
      enemy.y = enemy.previousY = Math.min(DEFENSE - 12, enemy.y + flightHeight(enemy));
    }
  }

  spawn(...args) {
    const enemy = super.spawn(...args);
    enemy.speedScale = Number(this.moving);
    return enemy;
  }

  setMovement(moving) {
    this.moving = moving;
    for (const enemy of this.enemies) enemy.speedScale = Number(moving);
  }

  updateWave() {
    if (this.enemies.length) return;
    this.respawnAt ??= this.time + .8;
    if (this.time >= this.respawnAt) {
      this.placeTargets();
      this.respawnAt = undefined;
    }
  }

  updateEnemies(dt) { super.updateEnemies(dt, false); }

  updateWeapons(dt) {
    super.updateWeapons(dt, this.automatic || this.requested);
    this.requested = false;
  }

  finishStep() {}
}

const field = (key, label, value, min, max, step, unit = '') => `<div class="lab-field">
  <label for="lab-param-${key}">${label}</label><div class="stepper">
    <button type="button" data-step="-1" aria-label="减少${label}">−</button>
    <div class="lab-input"><input id="lab-param-${key}" type="number" inputmode="${step < 1 ? 'decimal' : 'numeric'}" data-parameter="${key}" value="${value}" min="${min}" max="${max}" step="${step}" required>${unit && `<span aria-hidden="true">${unit}</span>`}</div>
    <button type="button" data-step="1" aria-label="增加${label}">+</button>
  </div></div>`;

function parameterFields(skill) {
  return [
    field('size', '技能大小 (%)', Math.round((skill.size ?? 1) * 100), 25, 300, 1, '%'),
    field('damage', '基础伤害', skill.damage, 0, 5000, 1),
    field('interval', '冷却时间 (秒)', skill.interval, .12, 30, .01, 's'),
    projectileModes.has(skill.mode) && skill.id !== 'drop' &&
      field('speed', '飞行速度 (像素/秒)', skill.speed, 60, 4000, 1, 'px/s'),
    skill.duration > 0 &&
      field('duration', skill.id === 'drop' ? '落弹时间 (秒)' : '持续时间 (秒)', skill.duration, .1, 20, .01, 's'),
    skill.count > 1 &&
      field('count', countLabels[skill.id] ?? '穿透上限', skill.count, 1, skill.mode === 'chain' ? 10 : 16, 1),
  ].filter(Boolean).join('');
}

function skillHeader(skill) {
  const element = elements[skill.element];
  return `${skillArt(skill.id)}<div><span class="lab-element" style="color:${element.color}">${element.name} · ${skill.groundOnly ? '仅对地' : '对地及对空'}</span><p>${skill.description}</p></div>`;
}

const toggle = (id, label) => `<div class="lab-check"><span>${label}</span>
  <button class="toggle" id="${id}" role="switch" aria-label="${label}" aria-checked="false"></button></div>`;
const skillTile = (skill) => skillArt(skill.id);
const enemyTile = (enemy) => inventoryArt(`enemy-${enemy.id}`);
const pickerFace = (entry, art) => `${art(entry)}<strong>${entry.name}</strong>`;

export async function openSkillLab(app, skin, onSound, onExit) {
  const run = new TrainingBattle();
  app.innerHTML = `<main class="lab-shell">
    <header class="lab-top">
      <button class="secondary" id="lab-exit">${icon('back')} 返回基地</button>
      <h1>技能调试</h1>
    </header>
    <div class="lab-grid">
      <section class="lab-preview" aria-label="实战预览">
        <div class="lab-screen">
          <div id="arena"></div><div class="arena-edge" aria-hidden="true"></div>
          <div class="lab-screen-tag">${icon('target')} 实战预览</div>
          <p class="lab-loading" role="status">正在部署调试场</p>
        </div>
        <div class="lab-fire-bar">
          <button class="primary" id="lab-fire" aria-disabled="true">${icon('crosshair')} 发射技能</button>
          <span id="lab-ready">部署中</span>
        </div>
      </section>
      <div class="lab-controls">
        <section class="lab-panel" aria-labelledby="lab-skill-title">
          <div class="lab-section-head"><h2 id="lab-skill-title">技能参数</h2><button class="secondary" id="lab-defaults">恢复默认</button></div>
          <button class="picker-face" id="lab-skill" aria-label="选择测试技能" aria-haspopup="dialog">${pickerFace(run.skill, skillTile)}</button>
          <div id="lab-skill-card">${skillHeader(run.skill)}</div>
          <div class="lab-fields" id="lab-parameters">${parameterFields(run.skill)}</div>
          ${toggle('lab-auto', '按冷却自动施放')}
        </section>
        <section class="lab-panel" aria-labelledby="lab-target-title">
          <div class="lab-section-head"><h2 id="lab-target-title">丧尸靶场</h2><button class="secondary" id="lab-reset">重置靶场</button></div>
          <button class="picker-face" id="lab-enemy" aria-label="选择丧尸类型" aria-haspopup="dialog">${pickerFace(enemyById[run.enemyId], enemyTile)}</button>
          <div class="lab-count"><span>目标数量</span><div class="segments" id="lab-count" role="group" aria-label="目标数量">
            ${[1, 2, 3, 4, 5].map((value) => `<button data-count="${value}" aria-pressed="${value === run.targetCount}">${value}</button>`).join('')}
          </div></div>
          ${toggle('lab-move', '丧尸向防线移动')}
        </section>
        <section class="lab-panel" aria-labelledby="lab-result-title">
          <h2 id="lab-result-title">命中记录</h2>
          <dl class="lab-stats">
            <div><dt>最近命中</dt><dd id="lab-hit">—</dd></div>
            <div><dt>累计伤害</dt><dd id="lab-damage">0</dd></div>
            <div><dt>击败数量</dt><dd id="lab-kills">0</dd></div>
          </dl>
        </section>
      </div>
    </div><div id="lab-picker"></div>
  </main>`;
  window.scrollTo(0, 0);
  const get = (id) => app.querySelector('#' + id);
  const fire = get('lab-fire');
  const ready = get('lab-ready');
  const hit = get('lab-hit');
  const damage = get('lab-damage');
  const kills = get('lab-kills');
  const parameters = get('lab-parameters');
  const host = get('arena');
  let accumulator = 0;

  function sync() {
    const { cooldown } = run.weapon;
    const hasTarget = run.hasTarget(run.skill);
    const disabled = run.automatic || cooldown > 0 || !hasTarget || run.requested;
    const state = cooldown > 0 ? `冷却 ${(Math.ceil(cooldown * 10) / 10).toFixed(1)} s`
      : hasTarget ? '可以施放'
      : !run.enemies.length ? '目标补充中'
      : run.skill.groundOnly && enemyById[run.enemyId].airborne ? '请选择地面丧尸' : '目标未进入射程';
    if (ready.textContent !== state) ready.textContent = state;
    fire.setAttribute('aria-disabled', String(disabled));
    hit.textContent = run.lastDamage ? number.format(run.lastDamage) : '—';
    const { boss = 0, other = 0 } = run.damageBySkill[run.skillId] ?? {};
    damage.textContent = number.format(Math.round(boss + other));
    kills.textContent = number.format(run.kills);
  }

  const arena = await createArena(host, run, skin, (dt, updateHUD) => {
    accumulator += dt;
    while (accumulator >= 1 / 60) {
      run.step(1 / 60);
      accumulator -= 1 / 60;
    }
    const latest = run.events.findLast(({ kind }) => kind === 'hit');
    if (latest) run.lastDamage = latest.damage;
    if (updateHUD || latest) sync();
  }, onSound);
  host.dataset.renderer = arena.renderer;
  app.querySelector('.lab-loading').remove();

  function reset(refreshSkill = false) {
    run.resetField();
    arena.resetEffects();
    accumulator = 0;
    if (refreshSkill) {
      get('lab-skill-card').innerHTML = skillHeader(run.skill);
      parameters.innerHTML = parameterFields(run.skill);
    }
    sync();
  }

  get('lab-exit').onclick = () => {
    arena.destroy();
    onExit();
    app.querySelector('[data-action="settings"]').focus({ preventScroll: true });
  };
  get('lab-exit').focus({ preventScroll: true });
  fire.onclick = () => {
    if (fire.getAttribute('aria-disabled') === 'true') return;
    run.requested = true;
    sync();
  };
  function bindPicker(id, title, entries, art, current, select) {
    const trigger = get(id);
    trigger.onclick = () => {
      const host = get('lab-picker');
      host.innerHTML = modal(title, `<div class="picker-grid">${entries.map((entry) =>
        `<button class="picker-tile" data-pick="${entry.id}" aria-pressed="${current() === entry.id}">${pickerFace(entry, art)}</button>`).join('')}</div>
        <div class="modal-actions"><button class="secondary" data-dismiss-picker>取消</button></div>`, { className: 'picker-modal', fixed: true });
      const dialog = host.firstElementChild;
      dialog.addEventListener('close', () => {
        dialog.remove();
        trigger.focus({ preventScroll: true });
      }, { once: true });
      dialog.onclick = ({ target }) => {
        const button = target.closest('button');
        if (!button) return;
        if (button.dataset.pick) {
          const entry = entries.find(({ id }) => id === button.dataset.pick);
          select(entry.id);
          trigger.innerHTML = pickerFace(entry, art);
        }
        dialog.close();
      };
      dialog.showModal();
      dialog.querySelector('[aria-pressed="true"]').focus();
    };
  }
  bindPicker('lab-skill', '选择测试技能', skills, skillTile, () => run.skillId, (id) => { run.skillId = id; reset(true); });
  bindPicker('lab-enemy', '选择丧尸类型', enemies, enemyTile, () => run.enemyId, (id) => { run.enemyId = id; reset(); });
  get('lab-defaults').onclick = () => { delete run.edits[run.skillId]; reset(true); };
  get('lab-reset').onclick = () => reset();
  get('lab-count').onclick = ({ target, currentTarget }) => {
    const choice = target.closest('[data-count]');
    if (!choice || Number(choice.dataset.count) === run.targetCount) return;
    run.targetCount = Number(choice.dataset.count);
    for (const option of currentTarget.children) option.setAttribute('aria-pressed', String(option === choice));
    reset();
  };
  function bindToggle(id, change) {
    get(id).onclick = ({ currentTarget }) => {
      const enabled = currentTarget.getAttribute('aria-checked') === 'false';
      currentTarget.setAttribute('aria-checked', String(enabled));
      change(enabled);
    };
  }
  bindToggle('lab-move', (enabled) => run.setMovement(enabled));
  bindToggle('lab-auto', (enabled) => { run.automatic = enabled; sync(); });
  parameters.onclick = ({ target }) => {
    const button = target.closest('[data-step]');
    if (!button) return;
    const input = button.parentElement.querySelector('input');
    if (Number(button.dataset.step) > 0) input.stepUp();
    else input.stepDown();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  parameters.oninput = ({ target }) => {
    if (!target.validity.valid) return;
    const key = target.dataset.parameter;
    run.tune(key, target.valueAsNumber / (key === 'size' ? 100 : 1));
    sync();
  };
  parameters.addEventListener('focusout', ({ target }) => {
    if (!target.matches('input') || target.validity.valid) return;
    const key = target.dataset.parameter;
    target.value = key === 'size' ? Math.round((run.skill.size ?? 1) * 100) : run.skill[key];
  });
  sync();
}
